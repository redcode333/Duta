// The public demo: type a message into a session and watch it travel. There are
// no accounts; knowing the demo code is what lets you in.
import type { ChatApp } from "./lib/chatApps";
import { LANGUAGES } from "./lib/chatWords";
import { ConvexError, v } from "convex/values";
import { KEEP_MS } from "./cleanup";
import type { Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { requireBudget, takeMessageSlot, takeSessionSlot, takeUploadSlot } from "./limits";
import { spokenLanguage } from "./meaning/language";
import type { Voice } from "./lib/models";
import { stamp } from "./lib/stages";
import { startDelivery } from "./pipeline";
import { voice } from "./schema";
import { discardAll, release } from "./voice";

const MAX_CHARACTERS = 1000;
// Half a minute of speech is far below this. AssemblyAI does not say what a
// transcript cost, so each recording is charged a fixed amount against the cap.
const MAX_AUDIO_BYTES = 1_000_000;

const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

const side = v.union(v.literal("a"), v.literal("b"));
// A photo to make talk, and the sender's tick: theirs, or used with permission.
export const photo = v.object({ storageId: v.id("_storage"), consent: v.boolean() });
type Photo = typeof photo.type;

// The sample people, and a place for someone the visitor knows.
const LETTERS = {
  client: { kind: "work", name: "Lucía", language: "es", role: "adult", city: "Mexico City", country: "MX" },
  nanny: { kind: "home", name: "Rosa", language: "tl", role: "helper", city: "Manila", country: "PH" },
  crew: { kind: "work", name: "Omar", language: "ar", role: "worker", city: "Dubai", country: "AE", sounds: "man" },
  landlord: { kind: "work", name: "Herr Weber", language: "de", role: "adult", city: "Berlin", country: "DE", sounds: "man" },
  grandma: { kind: "home", name: "Carmen", language: "es", role: "adult", city: "Mexico City", country: "MX" },
  someone: { kind: "work", name: "", language: "es", role: "adult", city: "", country: "" },
} as const;

const language = v.union(...LANGUAGES.map((l) => v.literal(l)));

// A new pair of people for one visitor. The code is the only way in.
export const createSession = mutation({
  args: {
    letter: v.union(...(Object.keys(LETTERS) as (keyof typeof LETTERS)[]).map((l) => v.literal(l))),
    mine: v.optional(language),
    // Only for someone the visitor knows: the sample people have their own.
    theirs: v.optional(language),
  },
  handler: async (ctx, { letter, mine = "en", theirs }) => {
    const { kind, ...sample } = LETTERS[letter];
    const them = letter === "someone" && theirs ? { ...sample, language: theirs } : sample;
    if (them.language === mine) throw new ConvexError("Choose two different languages.");
    await takeSessionSlot(ctx);
    const demoCode = crypto.randomUUID().replaceAll("-", "").slice(0, 20);
    const spaceId = await ctx.db.insert("spaces", { kind, name: "Demo", channel: "web", dailyVideoBudget: 0 });
    const person = { spaceId, mixedLanguages: false, voiceConsent: false };
    const sideA = await ctx.db.insert("members", {
      ...person, name: "You", language: mine, role: kind === "work" ? "lead" : "adult", city: "", country: "",
    });
    const sideB = await ctx.db.insert("members", { ...person, ...them });
    await ctx.db.insert("sessions", { demoCode, sideA, sideB });
    return { demoCode };
  },
});

export const getSession = query({
  args: { demoCode: v.string() },
  handler: async (ctx, { demoCode }) => {
    const session = await ctx.db
      .query("sessions")
      .withIndex("by_demoCode", (q) => q.eq("demoCode", demoCode))
      .unique();
    if (!session) return null;
    const person = async (id: Id<"members">) => {
      const member = await ctx.db.get("members", id);
      return member && { name: member.name, language: member.language };
    };
    return { a: await person(session.sideA), b: await person(session.sideB), phone: session.phoneAt !== undefined, playing: session.playing ?? null };
  },
});

export async function sessionOf(ctx: QueryCtx, demoCode: string) {
  const session = await ctx.db
    .query("sessions")
    .withIndex("by_demoCode", (q) => q.eq("demoCode", demoCode))
    .unique();
  if (!session) throw new ConvexError("Unknown demo code.");
  return session;
}

// No tick, no video: without it the photo is not even attached to the sender.
async function attachPhoto(ctx: MutationCtx, memberId: Id<"members">, given: Photo | undefined) {
  if (!given?.consent) return false;
  const file = await ctx.db.system.get("_storage", given.storageId);
  if (!file) throw new ConvexError("The photo did not arrive. Please try again.");
  if (!PHOTO_TYPES.includes(file.contentType ?? "")) throw new ConvexError("The photo must be a jpg, png or webp.");
  if (file.size > MAX_PHOTO_BYTES) throw new ConvexError("The photo must be 8 MB or smaller.");
  await ctx.db.patch("members", memberId, { photoStorageId: given.storageId });
  return true;
}

// Side A speaks to side B, or the other way round.
export async function send(
  ctx: MutationCtx,
  demoCode: string,
  from: "a" | "b",
  content: { transcript: string; audioInStorageId?: Id<"_storage"> },
  { given, askFirst, voice, plantedSource, keepPlanted, videoResolution, channel }:
    { given?: Photo; askFirst?: boolean; voice?: Voice; plantedSource?: string; keepPlanted?: boolean; videoResolution?: "720p"; channel?: ChatApp } = {},
) {
  const session = await sessionOf(ctx, demoCode);
  const [fromId, toId] = from === "a" ? [session.sideA, session.sideB] : [session.sideB, session.sideA];
  const sender = await ctx.db.get("members", fromId);
  if (!sender) throw new ConvexError("This demo session is incomplete.");
  await requireBudget(ctx);
  await takeMessageSlot(ctx, demoCode);
  const wantsVideo = await attachPhoto(ctx, fromId, given);
  // In a chat or the guided demo a planted mistake is meant to be held, so it is
  // not repaired.
  const held = Boolean((channel || keepPlanted) && plantedSource);
  const messageId = await ctx.db.insert("messages", {
    ...content,
    spaceId: sender.spaceId,
    fromId,
    toIds: [toId],
    sourceLang: spokenLanguage(content.transcript, sender.language),
    stage: "received",
    verdict: "pending",
    wantsVideo,
    askFirst: askFirst || undefined,
    voice,
    photoStorageId: wantsVideo ? given?.storageId : undefined,
    videoResolution,
    demoCode,
    channel,
    planted: held || undefined,
  });
  // Every message gives the session's files another day.
  await ctx.db.patch("sessions", session._id, { expiresAt: Date.now() + KEEP_MS });
  await startDelivery(ctx, messageId, plantedSource, held);
  return messageId;
}

export const sendText = mutation({
  args: { demoCode: v.string(), side: v.optional(side), text: v.string(), photo: v.optional(photo), askFirst: v.optional(v.boolean()), voice: v.optional(voice) },
  handler: async (ctx, args): Promise<Id<"messages">> => {
    const { demoCode, text } = args;
    const transcript = text.trim();
    if (!transcript || transcript.length > MAX_CHARACTERS) {
      throw new ConvexError(`A message needs 1 to ${MAX_CHARACTERS} characters.`);
    }
    return send(ctx, demoCode, args.side ?? "a", { transcript }, { given: args.photo, askFirst: args.askFirst, voice: args.voice });
  },
});

export const uploadUrl = mutation({
  args: { demoCode: v.string() },
  handler: async (ctx, { demoCode }) => {
    await sessionOf(ctx, demoCode);
    await takeUploadSlot(ctx, demoCode);
    await requireBudget(ctx);
    return ctx.storage.generateUploadUrl();
  },
});

export const sendAudio = mutation({
  args: { demoCode: v.string(), side, storageId: v.id("_storage"), photo: v.optional(photo), askFirst: v.optional(v.boolean()), voice: v.optional(voice) },
  handler: async (ctx, args): Promise<Id<"messages">> => {
    const file = await ctx.db.system.get("_storage", args.storageId);
    if (!file) throw new ConvexError("The recording did not arrive. Please try again.");
    if (file.size > MAX_AUDIO_BYTES) throw new ConvexError("That recording is too long. Keep it under 30 seconds.");
    const content = { transcript: "", audioInStorageId: args.storageId };
    return send(ctx, args.demoCode, args.side, content, { given: args.photo, askFirst: args.askFirst, voice: args.voice });
  },
});

// The last word is the sender's. The check has passed and nothing has arrived:
// they send it, or they do not and the voice made for it is deleted.
export const decide = mutation({
  args: { demoCode: v.string(), messageId: v.id("messages"), send: v.boolean() },
  handler: async (ctx, { demoCode, messageId, send }) => {
    const message = await ctx.db.get("messages", messageId);
    if (!message?.askFirst || message.demoCode !== demoCode) throw new ConvexError("There is no message waiting for you.");
    // A second tap changes nothing.
    if (message.verdict !== "pass") return null;
    const render = await ctx.db
      .query("renders")
      .withIndex("by_messageId_and_toId", (q) => q.eq("messageId", messageId).eq("toId", message.toIds[0]))
      .unique();
    if (!render || render.deliveredAt) return null;
    if (!send) {
      await discardAll(ctx, messageId);
      await ctx.db.patch("messages", messageId, { verdict: "fail", senderNote: "You did not send it." });
      await stamp(ctx, messageId, "withdrawn");
      return null;
    }
    await ctx.db.patch("renders", render._id, { deliveredAt: Date.now() });
    await stamp(ctx, messageId, "textDelivered");
    const drafts = await ctx.db
      .query("voiceDrafts")
      .withIndex("by_messageId_and_toId", (q) => q.eq("messageId", messageId).eq("toId", render.toId))
      .take(20);
    const ready = drafts.find((d) => d.state === "locked");
    if (ready) await release(ctx, ready._id, render._id);
    return null;
  },
});

// Used by scripts/falseAlarms.ts only. It is internal: the public cannot plant
// a mistake in anyone's message.
export const sendForEvaluation = internalMutation({
  args: { demoCode: v.string(), text: v.string(), plantedSource: v.optional(v.string()) },
  handler: async (ctx, { demoCode, text, plantedSource }): Promise<Id<"messages">> =>
    send(ctx, demoCode, "a", { transcript: text }, { plantedSource }),
});

// The website clip, made by scripts/saved-runs/siteClip.ts: the same path as anyone's
// message, with the video at 720p.
export const sendForSite = internalMutation({
  args: { demoCode: v.string(), text: v.string(), photoStorageId: v.id("_storage") },
  handler: async (ctx, { demoCode, text, photoStorageId }): Promise<Id<"messages">> =>
    send(ctx, demoCode, "a", { transcript: text }, {
      given: { storageId: photoStorageId, consent: true },
      videoResolution: "720p",
    }),
});

// Side B answering with audio already in storage, used by the smoke script.
export const sendStoredAudio = internalMutation({
  args: { demoCode: v.string(), storageId: v.id("_storage") },
  handler: async (ctx, { demoCode, storageId }): Promise<Id<"messages">> =>
    send(ctx, demoCode, "b", { transcript: "", audioInStorageId: storageId }),
});

async function fileUrl(ctx: QueryCtx, storageId: Id<"_storage"> | undefined) {
  return storageId ? await ctx.storage.getUrl(storageId) : null;
}

// Everything about one message, for the sender and for showing how it was
// checked. It includes translations that failed, so it is not the inbox.
export const getMessage = query({
  args: { demoCode: v.string(), messageId: v.id("messages") },
  handler: async (ctx, { demoCode, messageId }) => {
    const found = await ctx.db.get("messages", messageId);
    if (!found || found.demoCode !== demoCode) return null;
    const { transcribeToken: _secret, stageTimes, ...message } = found;
    const rows = await ctx.db
      .query("renders")
      .withIndex("by_messageId_and_toId", (q) => q.eq("messageId", messageId))
      .take(10);
    const renders = [];
    const checks = [];
    for (const render of rows) {
      renders.push({
        ...render,
        audioUrl: render.savedAudio ?? (await fileUrl(ctx, render.audioStorageId)),
        videoUrl: render.savedVideo ?? (await fileUrl(ctx, render.videoStorageId)),
      });
      checks.push(
        ...(await ctx.db
          .query("checks")
          .withIndex("by_renderId", (q) => q.eq("renderId", render._id))
          .take(20)),
      );
    }
    return { message, renders, checks, stageTimes: found.recordedOn ? {} : (stageTimes ?? {}) };
  },
});

// What one side has received: only text that passed the check.
export const getInbox = query({
  args: { demoCode: v.string(), side },
  handler: async (ctx, { demoCode, side }) => {
    const session = await sessionOf(ctx, demoCode);
    const listener = side === "a" ? session.sideA : session.sideB;
    const renders = await ctx.db
      .query("renders")
      .withIndex("by_toId", (q) => q.eq("toId", listener))
      .order("desc")
      .take(50);
    const delivered = renders.filter((r) => r.deliveredAt !== undefined);
    return Promise.all(
      delivered.map(async (r) => {
        const message = await ctx.db.get("messages", r.messageId);
        return {
          messageId: r.messageId,
          text: r.translation,
          original: message?.transcript ?? "",
          deliveredAt: r.deliveredAt!,
          audioUrl: r.savedAudio ?? (await fileUrl(ctx, r.audioStorageId)),
          videoUrl: r.savedVideo ?? (await fileUrl(ctx, r.videoStorageId)),
          makingVideo: Boolean(message?.wantsVideo && !r.savedVideo && !r.videoStorageId && !r.videoError && !r.voiceError),
          words: r.words ?? null,
          recordedOn: message?.recordedOn ?? null,
        };
      }),
    );
  },
});
