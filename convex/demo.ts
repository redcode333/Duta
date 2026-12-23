// The public demo: type a message into a session and watch it travel. There are
// no accounts; knowing the demo code is what lets you in.
import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { requireBudget, spend, takeMessageSlot, takeSessionSlot, takeUploadSlot } from "./limits";
import { startDelivery } from "./pipeline";

const MAX_CHARACTERS = 1000;
// Half a minute of speech is far below this. AssemblyAI does not say what a
// transcript cost, so each recording is charged this much against the cap.
const MAX_AUDIO_BYTES = 1_000_000;
const TRANSCRIPTION_CENTS = 3;

const side = v.union(v.literal("a"), v.literal("b"));

// The three letters on the send screen.
const LETTERS = {
  client: { kind: "work", name: "Lucía", language: "es", role: "adult", city: "Mexico City", country: "MX" },
  nanny: { kind: "home", name: "Rosa", language: "tl", role: "helper", city: "Manila", country: "PH" },
  crew: { kind: "work", name: "Omar", language: "ar", role: "worker", city: "Dubai", country: "AE" },
} as const;

// A new pair of people for one visitor. The code is the only way in.
export const createSession = mutation({
  args: { letter: v.union(v.literal("client"), v.literal("nanny"), v.literal("crew")) },
  handler: async (ctx, { letter }) => {
    await takeSessionSlot(ctx);
    const { kind, ...them } = LETTERS[letter];
    const demoCode = crypto.randomUUID().replaceAll("-", "").slice(0, 20);
    const spaceId = await ctx.db.insert("spaces", { kind, name: "Demo", channel: "web", dailyVideoBudget: 0 });
    const person = { spaceId, mixedLanguages: false, voiceConsent: false };
    const sideA = await ctx.db.insert("members", {
      ...person, name: "You", language: "en", role: kind === "work" ? "lead" : "adult", city: "Austin", country: "US",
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
    return { a: await person(session.sideA), b: await person(session.sideB) };
  },
});

async function findSession(ctx: QueryCtx, demoCode: string) {
  const session = await ctx.db
    .query("sessions")
    .withIndex("by_demoCode", (q) => q.eq("demoCode", demoCode))
    .unique();
  if (!session) throw new ConvexError("Unknown demo code.");
  return session;
}

// Side A speaks to side B, or the other way round.
async function send(
  ctx: MutationCtx,
  demoCode: string,
  from: "a" | "b",
  content: { transcript: string; audioInStorageId?: Id<"_storage"> },
  plantedSource?: string,
) {
  const session = await findSession(ctx, demoCode);
  const [fromId, toId] = from === "a" ? [session.sideA, session.sideB] : [session.sideB, session.sideA];
  const sender = await ctx.db.get("members", fromId);
  if (!sender) throw new ConvexError("This demo session is incomplete.");
  await requireBudget(ctx);
  await takeMessageSlot(ctx, demoCode);
  const messageId = await ctx.db.insert("messages", {
    ...content,
    spaceId: sender.spaceId,
    fromId,
    toIds: [toId],
    sourceLang: sender.language.split("-")[0],
    stage: "received",
    verdict: "pending",
    wantsVideo: false,
    demoCode,
  });
  await startDelivery(ctx, messageId, plantedSource);
  return messageId;
}

export const sendText = mutation({
  args: { demoCode: v.string(), side: v.optional(side), text: v.string() },
  handler: async (ctx, args): Promise<Id<"messages">> => {
    const { demoCode, text } = args;
    const transcript = text.trim();
    if (!transcript || transcript.length > MAX_CHARACTERS) {
      throw new ConvexError(`A message needs 1 to ${MAX_CHARACTERS} characters.`);
    }
    return send(ctx, demoCode, args.side ?? "a", { transcript });
  },
});

export const uploadUrl = mutation({
  args: { demoCode: v.string() },
  handler: async (ctx, { demoCode }) => {
    await findSession(ctx, demoCode);
    await takeUploadSlot(ctx, demoCode);
    await requireBudget(ctx);
    return ctx.storage.generateUploadUrl();
  },
});

export const sendAudio = mutation({
  args: { demoCode: v.string(), side, storageId: v.id("_storage") },
  handler: async (ctx, args): Promise<Id<"messages">> => {
    const file = await ctx.db.system.get("_storage", args.storageId);
    if (!file) throw new ConvexError("The recording did not arrive. Please try again.");
    if (file.size > MAX_AUDIO_BYTES) throw new ConvexError("That recording is too long. Keep it under 30 seconds.");
    await spend(ctx, TRANSCRIPTION_CENTS);
    return send(ctx, args.demoCode, args.side, { transcript: "", audioInStorageId: args.storageId });
  },
});

// Used by scripts/falseAlarms.ts only. It is internal: the public cannot plant
// a mistake in anyone's message.
export const sendForEvaluation = internalMutation({
  args: { demoCode: v.string(), text: v.string(), plantedSource: v.optional(v.string()) },
  handler: async (ctx, { demoCode, text, plantedSource }): Promise<Id<"messages">> =>
    send(ctx, demoCode, "a", { transcript: text }, plantedSource),
});

// Side B answering with audio already in storage, used by the smoke script.
export const sendStoredAudio = internalMutation({
  args: { demoCode: v.string(), storageId: v.id("_storage") },
  handler: async (ctx, { demoCode, storageId }): Promise<Id<"messages">> =>
    send(ctx, demoCode, "b", { transcript: "", audioInStorageId: storageId }),
});

async function audioUrl(ctx: QueryCtx, storageId: Id<"_storage"> | undefined) {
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
      renders.push({ ...render, audioUrl: await audioUrl(ctx, render.audioStorageId) });
      checks.push(
        ...(await ctx.db
          .query("checks")
          .withIndex("by_renderId", (q) => q.eq("renderId", render._id))
          .take(20)),
      );
    }
    return { message, renders, checks, stageTimes: stageTimes ?? {} };
  },
});

// What one side has received: only text that passed the check.
export const getInbox = query({
  args: { demoCode: v.string(), side },
  handler: async (ctx, { demoCode, side }) => {
    const session = await findSession(ctx, demoCode);
    const listener = side === "a" ? session.sideA : session.sideB;
    const renders = await ctx.db
      .query("renders")
      .withIndex("by_toId", (q) => q.eq("toId", listener))
      .order("desc")
      .take(50);
    const delivered = renders.filter((r) => r.deliveredAt !== undefined);
    return Promise.all(
      delivered.map(async (r) => ({
        messageId: r.messageId,
        text: r.translation,
        deliveredAt: r.deliveredAt!,
        audioUrl: await audioUrl(ctx, r.audioStorageId),
      })),
    );
  },
});
