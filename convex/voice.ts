// Database side of the voice job. The calls to Hedra are in hedra.ts.
//
// Audio is started as soon as there is a translation, to save time, and kept in
// voiceDrafts where nobody can read it. A passing check releases it; a failing
// check or a repaired translation deletes it.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { held, settleBudget } from "./limits";
import { DEFAULT_VOICE_ID, VOICES } from "./lib/models";
import { stamp } from "./lib/stages";
import { workflow, type WorkflowId } from "./workflow";

export const voiceEvent = (draftId: string) => `voice:${draftId}`;

export async function discard(ctx: MutationCtx, draft: Doc<"voiceDrafts">) {
  if (draft.state === "discarded") return;
  if (draft.audioStorageId) await ctx.storage.delete(draft.audioStorageId);
  await ctx.db.patch("voiceDrafts", draft._id, { state: "discarded", audioStorageId: undefined });
}

export async function discardAll(ctx: MutationCtx, messageId: Id<"messages">, toId?: Id<"members">) {
  const drafts = await ctx.db
    .query("voiceDrafts")
    .withIndex("by_messageId_and_toId", (q) =>
      toId ? q.eq("messageId", messageId).eq("toId", toId) : q.eq("messageId", messageId),
    )
    .take(20);
  for (const draft of drafts) {
    if (draft.state === "locked") await discard(ctx, draft);
  }
}

// Move a released draft's outcome onto the render, once there is one.
async function attach(ctx: MutationCtx, draftId: Id<"voiceDrafts">) {
  const draft = await ctx.db.get("voiceDrafts", draftId);
  if (draft?.state !== "released" || !draft.renderId) return;
  if (!draft.audioStorageId && !draft.error) return;
  const render = await ctx.db.get("renders", draft.renderId);
  if (!render || render.audioStorageId || render.voiceError) return;
  await ctx.db.patch("renders", render._id, {
    ...(draft.audioStorageId ? { audioStorageId: draft.audioStorageId } : { voiceError: draft.error }),
    hedraJobId: draft.hedraJobId,
    costCents: render.costCents + draft.costCents,
  });
  await stamp(ctx, draft.messageId, draft.audioStorageId ? "audioReady" : "voiceFailed");
  const message = await ctx.db.get("messages", draft.messageId);
  // Scheduled, so neither the text nor the voice waits for the video.
  if (message?.wantsVideo && draft.audioStorageId) {
    await ctx.scheduler.runAfter(0, internal.hedra.startVideo, { renderId: render._id });
  }
  // The run of a message its sender had to approve ended at the check.
  if (!message?.workflowId || message.askFirst) return;
  await workflow.sendEvent(ctx, {
    name: voiceEvent(draftId),
    workflowId: message.workflowId as WorkflowId,
    ...(draft.audioStorageId ? { value: null } : { error: draft.error ?? "voice failed" }),
  });
}

// The check passed: the listener may now have the audio.
export async function release(ctx: MutationCtx, draftId: Id<"voiceDrafts">, renderId: Id<"renders">) {
  await ctx.db.patch("voiceDrafts", draftId, { state: "released", renderId });
  await attach(ctx, draftId);
}

export const draft = internalMutation({
  args: {
    messageId: v.id("messages"),
    toId: v.id("members"),
    targetLang: v.string(),
    translation: v.string(),
  },
  handler: async (ctx, args): Promise<Id<"voiceDrafts">> => {
    // A new translation makes any earlier audio wrong.
    await discardAll(ctx, args.messageId, args.toId);
    const draftId = await ctx.db.insert("voiceDrafts", { ...args, state: "locked", costCents: 0 });
    await stamp(ctx, args.messageId, "translated");
    return draftId;
  },
});

export const job = internalQuery({
  args: { draftId: v.id("voiceDrafts") },
  handler: async (ctx, { draftId }) => {
    const draft = await ctx.db.get("voiceDrafts", draftId);
    if (!draft) throw new Error("no such draft");
    const message = await ctx.db.get("messages", draft.messageId);
    const sender = message && (await ctx.db.get("members", message.fromId));
    if (!message || !sender) throw new Error("draft has no message or sender");
    const route = await ctx.db
      .query("routes")
      .withIndex("by_sourceLang_and_targetLang", (q) =>
        q.eq("sourceLang", message.sourceLang).eq("targetLang", draft.targetLang),
      )
      .unique();
    const sounds = message.voice ?? sender.sounds;
    return {
      text: draft.translation,
      language: draft.targetLang.split("-")[0],
      // A person's own voice is used only if they agreed to it.
      voiceId: (sender.voiceConsent && sender.voiceId) || (sounds && VOICES[sounds][0]) || route?.voiceId || DEFAULT_VOICE_ID,
      hedraJobId: draft.hedraJobId,
      discarded: draft.state === "discarded",
      settled: draft.audioStorageId !== undefined || draft.error !== undefined,
      // Money is still held: what the job cost is not yet known.
      holding: draft.held !== undefined,
    };
  },
});

export const draftForJob = internalQuery({
  args: { hedraJobId: v.string() },
  handler: async (ctx, { hedraJobId }) => {
    const found = await ctx.db
      .query("voiceDrafts")
      .withIndex("by_hedraJobId", (q) => q.eq("hedraJobId", hedraJobId))
      .unique();
    return found?._id ?? null;
  },
});

export const started = internalMutation({
  args: { draftId: v.id("voiceDrafts"), hedraJobId: v.string(), held },
  handler: async (ctx, { draftId, hedraJobId, held }) => {
    const found = await ctx.db.get("voiceDrafts", draftId);
    if (!found) return;
    await ctx.db.patch("voiceDrafts", draftId, { hedraJobId, held });
    await stamp(ctx, found.messageId, "voiceSubmitted");
  },
});

// Save the outcome of a job once. Audio for a discarded draft is deleted.
export const finished = internalMutation({
  args: {
    draftId: v.id("voiceDrafts"),
    audioStorageId: v.optional(v.id("_storage")),
    costCents: v.number(),
    error: v.optional(v.string()),
    // The job's final charge, once that is known.
    chargedCents: v.optional(v.number()),
  },
  handler: async (ctx, { draftId, audioStorageId, costCents, error, chargedCents }) => {
    const found = await ctx.db.get("voiceDrafts", draftId);
    // Cleared as it is settled, so a second report returns nothing more.
    if (found?.held && chargedCents !== undefined) {
      await settleBudget(ctx, found.held, chargedCents);
      await ctx.db.patch("voiceDrafts", draftId, { held: undefined });
    }
    const late = !found || found.state === "discarded" || found.audioStorageId || found.error;
    if (late) {
      if (audioStorageId) await ctx.storage.delete(audioStorageId);
      if (found?.state === "discarded") await ctx.db.patch("voiceDrafts", draftId, { costCents });
      return;
    }
    await ctx.db.patch("voiceDrafts", draftId, {
      ...(audioStorageId ? { audioStorageId } : { error: error ?? "voice failed" }),
      costCents,
    });
    await attach(ctx, draftId);
  },
});
