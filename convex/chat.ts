// Dūta inside a chat app: who joined, who they talk to, and what to say back. A
// pair of people is an ordinary two-person session, so sending, checking,
// spending limits and file deletion are the ones the web demo already uses.
// Nothing here knows how a particular app sends anything.
import { GUESSED, openTime } from "./meaning/halfDay";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, query, type MutationCtx } from "./_generated/server";
import { chatApp, type ChatApp } from "./lib/chatApps";
import { CHOOSE, command, LANGUAGES, WORDS, type Language } from "./lib/chatWords";
import { send } from "./demo";
import { requireBudget, takePhoneSlot, takeRegistration } from "./limits";
import { voice } from "./schema";

const HOUR = 60 * 60 * 1000;
export const CODE_MS = 24 * HOUR;
const QUIET_MS = 7 * 24 * HOUR;
const SWEEP = 20;
// No I, O, 0 or 1: the code is sometimes typed by hand.
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const chat = v.object({ spaceId: v.string(), senderId: v.string() });
type Chat = typeof chat.type;
type Link = Doc<"chatLinks">;

async function say(ctx: MutationCtx, to: Chat | undefined, text: string, key: string) {
  if (to) await ctx.scheduler.runAfter(0, internal.photon.say, { chat: to, text, key });
}

async function room(ctx: MutationCtx, code: string) {
  const found = await ctx.db.query("chatRooms").withIndex("by_code", (q) => q.eq("code", code)).unique();
  return found && found.expiresAt > Date.now() ? found : null;
}

const appOf = (link: Link): ChatApp => link.app ?? "whatsapp";
// The same number may be in both apps, as two people would be. WhatsApp's rows
// carry no app, as they did before there was another.
const stored = (app: ChatApp) => (app === "whatsapp" ? undefined : app);
const linkFor = (ctx: MutationCtx, app: ChatApp, handle: string) =>
  ctx.db.query("chatLinks").withIndex("by_phone_and_app", (q) => q.eq("phone", handle).eq("app", stored(app))).unique();

const inRoom = (ctx: MutationCtx, roomId: Id<"chatRooms">) =>
  ctx.db.query("chatLinks").withIndex("by_roomId", (q) => q.eq("roomId", roomId)).take(2);

// Deletes the number, and notes in the room that someone who was there has gone.
async function leave(ctx: MutationCtx, link: Link) {
  if (link.roomId && link.language) await ctx.db.patch("chatRooms", link.roomId, { left: true });
  await ctx.db.delete("chatLinks", link._id);
}

// Before a number is registered: may this visitor, and is the code still good?
// It does not look the number up: the answer must not depend on it.
export const reserve = internalMutation({
  args: { visitor: v.string(), code: v.optional(v.string()) },
  handler: async (ctx, { visitor, code }) => {
    await takeRegistration(ctx, visitor);
    if (code && !(await room(ctx, code))) throw new ConvexError("That invite has expired. Ask for a new one.");
  },
});

// Two people who have not said anything yet: the same shape as a demo session.
async function newRoom(ctx: MutationCtx) {
  const spaceId = await ctx.db.insert("spaces", { kind: "family", name: "Chat", channel: "chat", dailyVideoBudget: 0 });
  const person = { spaceId, language: "en", role: "adult" as const, city: "", country: "", mixedLanguages: false, voiceConsent: false };
  const sideA = await ctx.db.insert("members", { ...person, name: "Sender" });
  const sideB = await ctx.db.insert("members", { ...person, name: "Friend" });
  // Never shown to anyone: it is not the join code.
  const demoCode = crypto.randomUUID().replaceAll("-", "");
  const sessionId = await ctx.db.insert("sessions", { demoCode, sideA, sideB });
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  const code = Array.from(bytes, (b) => LETTERS[b % LETTERS.length]).join("");
  await ctx.db.insert("chatRooms", { code, expiresAt: Date.now() + CODE_MS, sessionId });
  return code;
}

// The app has given this number a line. Nothing is sent: the person texts first.
// A number already here is left exactly as it is, since anyone can type any
// number into the page. Only a message from that number changes it.
export const registered = internalMutation({
  args: { app: chatApp, handle: v.string(), assignmentId: v.string(), line: v.string(), code: v.optional(v.string()) },
  handler: async (ctx, { app, handle, assignmentId, line, code }) => {
    if (!(await linkFor(ctx, app, handle))) {
      await ctx.db.insert("chatLinks", { app: stored(app), phone: handle, assignmentId, line, heard: false, lastInboundAt: Date.now() });
    }
    return code ?? (await newRoom(ctx));
  },
});

async function partnerOf(ctx: MutationCtx, link: Link) {
  if (!link.roomId) return null;
  return (await inRoom(ctx, link.roomId)).find((other) => other._id !== link._id && other.language) ?? null;
}

async function member(ctx: MutationCtx, link: Link) {
  const found = link.roomId && (await ctx.db.get("chatRooms", link.roomId));
  const session = found && (await ctx.db.get("sessions", found.sessionId));
  if (!found || !session) throw new Error("this chat has no session");
  return { session, found, memberId: link.side === "b" ? session.sideB : session.sideA };
}

async function enterRoom(ctx: MutationCtx, link: Link, code: string, key: string) {
  const found = await room(ctx, code);
  if (!found) return say(ctx, link.chat, "That code has expired or is not right. Get a new one on the Dūta page.", key);
  const others = (await inRoom(ctx, found._id)).filter((other) => other._id !== link._id);
  if (others.length > 1) return say(ctx, link.chat, "That code already has two people.", key);
  if (link.roomId !== found._id) {
    const side = others[0]?.side === "a" ? "b" : "a";
    await ctx.db.patch("chatLinks", link._id, { roomId: found._id, side, language: undefined });
  }
  return say(ctx, link.chat, CHOOSE, key);
}

async function chooseLanguage(ctx: MutationCtx, link: Link, language: Language, key: string) {
  await ctx.db.patch("chatLinks", link._id, { language });
  const { memberId } = await member(ctx, link);
  await ctx.db.patch("members", memberId, { language });
  const partner = await partnerOf(ctx, link);
  if (partner?.language) {
    await ctx.db.patch("chatRooms", link.roomId!, { left: undefined });
    await say(ctx, link.chat, WORDS[language].connected, key);
    await say(ctx, partner.chat, WORDS[partner.language as Language].connected, `${key}-other`);
    return;
  }
  const found = (await ctx.db.get("chatRooms", link.roomId!))!;
  const url = `${process.env.CONVEX_SITE_URL}/app.html?join=${found.code}#/chats`;
  await say(ctx, link.chat, `${WORDS[language].invite}\n${url}`, key);
}

// Sends one message through the pipeline, or says why it could not.
async function post(
  ctx: MutationCtx,
  link: Link,
  content: { transcript: string; audioInStorageId?: Id<"_storage"> },
  key: string,
) {
  const { session, found } = await member(ctx, link);
  const side = link.side ?? "a";
  const plantedSource = side === "a" ? found.plant : undefined;
  try {
    await send(ctx, session.demoCode, side, content, { channel: appOf(link), plantedSource });
    // One message, and the switch is off again.
    if (plantedSource) await ctx.db.patch("chatRooms", found._id, { plant: undefined });
  } catch (error) {
    if (!(error instanceof ConvexError)) throw error;
    await say(ctx, link.chat, WORDS[link.language as Language].busy, key);
  }
}

// One delivery from a chat app. It only ever writes and schedules, so the app is
// answered at once.
export const inbound = internalMutation({
  args: {
    eventId: v.string(),
    app: chatApp,
    handle: v.string(),
    chat,
    kind: v.union(v.literal("text"), v.literal("voice"), v.literal("other")),
    text: v.optional(v.string()),
    attachmentId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const seen = await ctx.db
      .query("chatDeliveries")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .first();
    if (seen) return;
    // A number nobody registered on the site is not answered.
    const link = await linkFor(ctx, args.app, args.handle);
    if (!link) return;
    await ctx.db.insert("chatDeliveries", { eventId: args.eventId });
    await ctx.db.patch("chatLinks", link._id, { chat: args.chat, heard: true, lastInboundAt: Date.now() });
    link.chat = args.chat;
    const key = args.eventId;
    const language = link.language as Language | undefined;
    const words = WORDS[language ?? "en"];
    const text = args.text?.trim() ?? "";

    const asked = command(text, language);
    if (asked === "stop") {
      await leave(ctx, link);
      await ctx.scheduler.runAfter(0, internal.photon.goodbye, {
        app: args.app, chat: args.chat, text: words.stopped, key, assignmentId: link.assignmentId,
      });
      return;
    }
    const over = await takePhoneSlot(ctx, link._id);
    if (over) {
      // Said once: again only after the limit has passed and been hit anew.
      if ((link.toldLimitUntil ?? 0) > Date.now()) return;
      await ctx.db.patch("chatLinks", link._id, { toldLimitUntil: Date.now() + over.retryAfter });
      return say(ctx, link.chat, words.tooMany[over.wait], key);
    }
    if (asked === "help") return say(ctx, link.chat, words.help1, key);
    const code = /^d[uū]ta[\s-]*([a-z0-9]{6})$/i.exec(text)?.[1].toUpperCase();
    if (code) return enterRoom(ctx, link, code, key);
    if (!link.roomId) return say(ctx, link.chat, "Send the code from the Dūta page to start: DUTA and six letters.", key);
    if (!language) {
      const chosen = LANGUAGES[Number(text) - 1];
      return chosen ? chooseLanguage(ctx, link, chosen, key) : say(ctx, link.chat, CHOOSE, key);
    }
    if (!(await partnerOf(ctx, link))) {
      const current = await ctx.db.get("chatRooms", link.roomId);
      return say(ctx, link.chat, current?.left ? words.left : words.waiting, key);
    }
    if (args.kind === "text" && text && text.length <= 1000) return post(ctx, link, { transcript: text }, key);
    if (args.kind === "voice" && args.attachmentId) {
      await ctx.scheduler.runAfter(0, internal.chatAudio.hear, {
        app: args.app, linkId: link._id, attachmentId: args.attachmentId, key,
      });
      return;
    }
    return say(ctx, link.chat, words.kinds, key);
  },
});

// A voice note, now that its audio is in storage.
export const spoken = internalMutation({
  args: { linkId: v.id("chatLinks"), storageId: v.id("_storage"), key: v.string(), voice: v.optional(voice) },
  handler: async (ctx, { linkId, storageId, key, voice }) => {
    const link = await ctx.db.get("chatLinks", linkId);
    const file = await ctx.db.system.get("_storage", storageId);
    // They left while it was being fetched, or it is too long.
    if (!link?.language || !file || file.size > 1_000_000) {
      if (file) await ctx.storage.delete(storageId);
      if (link?.language) await say(ctx, link.chat, WORDS[link.language as Language].kinds, key);
      return;
    }
    try {
      await requireBudget(ctx);
    } catch (error) {
      if (!(error instanceof ConvexError)) throw error;
      await ctx.storage.delete(storageId);
      return say(ctx, link.chat, WORDS[link.language as Language].busy, key);
    }
    // Kept for what they type afterwards: it is said in the same voice.
    if (voice) await ctx.db.patch("members", (await member(ctx, link)).memberId, { sounds: voice });
    await post(ctx, link, { transcript: "", audioInStorageId: storageId }, key);
  },
});

// The pipeline is done with a message that came from a chat. Passed: it goes to
// the other person. Held: only the sender hears, and hears what changed.
export const report = internalMutation({
  args: { messageId: v.id("messages") },
  handler: async (ctx, { messageId }) => {
    const message = await ctx.db.get("messages", messageId);
    if (!message?.channel || !message.demoCode) return;
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_demoCode", (q) => q.eq("demoCode", message.demoCode!))
      .unique();
    const found =
      session && (await ctx.db.query("chatRooms").withIndex("by_sessionId", (q) => q.eq("sessionId", session._id)).unique());
    if (!session || !found) return;
    const links = await inRoom(ctx, found._id);
    const side = message.fromId === session.sideA ? "a" : "b";
    const sender = links.find((l) => l.side === side);
    const listener = links.find((l) => l.side !== side && l.language);
    const render = await ctx.db
      .query("renders")
      .withIndex("by_messageId_and_toId", (q) => q.eq("messageId", messageId))
      .first();

    if (message.verdict === "pass" && render?.deliveredAt !== undefined && listener?.chat) {
      await ctx.scheduler.runAfter(0, internal.chatAudio.deliver, {
        app: appOf(listener),
        chat: listener.chat,
        renderId: render._id,
        tell: sender?.chat && { chat: sender.chat, language: sender.language ?? "en" },
      });
      return;
    }
    // Delivered in the database, but nobody left to receive it.
    const words = WORDS[(sender?.language ?? "en") as Language];
    if (message.verdict === "pass") {
      return say(ctx, sender?.chat, found.left ? words.left : words.waiting, `held-${messageId}`);
    }
    const failed = render
      ? (await ctx.db.query("checks").withIndex("by_renderId", (q) => q.eq("renderId", render._id)).take(20)).filter(
          (c) => !c.passed && !c.notChecked,
        )
      : [];
    const [broken] = failed;
    // A time whose half of the day was guessed is asked about, not only refused.
    const time = failed.some((c) => c.note === GUESSED) ? openTime(message.transcript ?? "") : null;
    const text = time ? words.halfAsk(time.said) : broken ? words.notSent(broken.expected, broken.found) : words.notChecked;
    await say(ctx, sender?.chat, text, `held-${messageId}`);
  },
});

export const outgoing = internalQuery({
  args: { renderId: v.id("renders") },
  handler: async (ctx, { renderId }) => {
    const render = await ctx.db.get("renders", renderId);
    const message = render && (await ctx.db.get("messages", render.messageId));
    if (!render?.deliveredAt || !message) return null;
    return {
      translation: render.translation,
      original: message.transcript,
      audioUrl: render.audioStorageId ? await ctx.storage.getUrl(render.audioStorageId) : null,
    };
  },
});

// Frees places: numbers quiet for a week, and numbers registered a day ago that
// never texted. The number is deleted here; the app's place is released after.
export const sweep = internalMutation({
  args: {},
  handler: async (ctx) => {
    const due = [];
    for (const [heard, age] of [[false, CODE_MS], [true, QUIET_MS]] as const) {
      due.push(
        ...(await ctx.db
          .query("chatLinks")
          .withIndex("by_heard_and_lastInboundAt", (q) => q.eq("heard", heard).lt("lastInboundAt", Date.now() - age))
          .take(SWEEP)),
      );
    }
    for (const link of due) {
      await leave(ctx, link);
      await ctx.scheduler.runAfter(0, internal.photon.release, { app: appOf(link), assignmentId: link.assignmentId });
    }
    const old = await ctx.db
      .query("chatDeliveries")
      .withIndex("by_creation_time", (q) => q.lt("_creationTime", Date.now() - QUIET_MS))
      .take(100);
    for (const row of old) await ctx.db.delete("chatDeliveries", row._id);
    if (due.length >= SWEEP || old.length === 100) await ctx.scheduler.runAfter(0, internal.chat.sweep, {});
  },
});

// For the planted-mistake test only, and internal: the public cannot call it.
// The next message from the first person in this room is replaced by
// `plantedSource` before translation and checked against what they really sent,
// with no repair. Then the switch is off.
export const plantNext = internalMutation({
  args: { code: v.string(), plantedSource: v.string() },
  handler: async (ctx, { code, plantedSource }) => {
    const found = await ctx.db.query("chatRooms").withIndex("by_code", (q) => q.eq("code", code)).unique();
    if (!found) throw new ConvexError("No such code.");
    await ctx.db.patch("chatRooms", found._id, { plant: plantedSource });
  },
});

export const voiceSender = internalQuery({
  args: { linkId: v.id("chatLinks") },
  handler: async (ctx, { linkId }) => {
    const link = await ctx.db.get("chatLinks", linkId);
    return link?.chat ? { chat: link.chat, language: (link.language ?? "en") as Language } : null;
  },
});

// How far a pair has come, for the page the code was made on. The code is all it
// takes, and all it gives is a count: no number, name or language.
export const progress = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const found = await ctx.db.query("chatRooms").withIndex("by_code", (q) => q.eq("code", code)).unique();
    if (!found) return null;
    const links = await ctx.db.query("chatLinks").withIndex("by_roomId", (q) => q.eq("roomId", found._id)).take(2);
    return { ready: links.filter((link) => link.language).length };
  },
});
