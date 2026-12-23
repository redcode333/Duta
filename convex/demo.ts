// The public demo: type a message into a session and watch it travel. There are
// no accounts; knowing the demo code is what lets you in.
import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { takeMessageSlot } from "./limits";
import { startDelivery } from "./pipeline";

const MAX_CHARACTERS = 1000;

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
  args: { demoCode: v.string(), text: v.string() },
  handler: async (ctx, { demoCode, text }): Promise<Id<"messages">> => {
    const transcript = text.trim();
    if (!transcript || transcript.length > MAX_CHARACTERS) {
      throw new ConvexError(`A message needs 1 to ${MAX_CHARACTERS} characters.`);
    }
    return send(ctx, demoCode, "a", { transcript });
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
  args: { demoCode: v.string(), side: v.union(v.literal("a"), v.literal("b")) },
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
