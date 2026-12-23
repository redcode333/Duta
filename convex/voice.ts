// Database side of the voice job. The calls to Hedra are in hedra.ts.
import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { DEFAULT_VOICE_ID } from "./models";
import { workflow, type WorkflowId } from "./workflow";

export const voiceEvent = (renderId: string) => `voice:${renderId}`;

export const job = internalQuery({
  args: { renderId: v.id("renders") },
  handler: async (ctx, { renderId }) => {
    const render = await ctx.db.get("renders", renderId);
    if (!render) throw new Error("no such render");
    const message = await ctx.db.get("messages", render.messageId);
    const sender = message && (await ctx.db.get("members", message.fromId));
    if (!message || !sender) throw new Error("render has no message or sender");
    const route = await ctx.db
      .query("routes")
      .withIndex("by_sourceLang_and_targetLang", (q) =>
        q.eq("sourceLang", message.sourceLang).eq("targetLang", render.targetLang),
      )
      .unique();
    return {
      text: render.translation,
      language: render.targetLang.split("-")[0],
      // A person's own voice is used only if they agreed to it.
      voiceId: (sender.voiceConsent && sender.voiceId) || route?.voiceId || DEFAULT_VOICE_ID,
      hedraJobId: render.hedraJobId,
      done: render.audioStorageId !== undefined,
    };
  },
});

export const renderForJob = internalQuery({
  args: { hedraJobId: v.string() },
  handler: async (ctx, { hedraJobId }) => {
    const render = await ctx.db
      .query("renders")
      .withIndex("by_hedraJobId", (q) => q.eq("hedraJobId", hedraJobId))
      .unique();
    return render?._id ?? null;
  },
});

export const started = internalMutation({
  args: { renderId: v.id("renders"), hedraJobId: v.string() },
  handler: async (ctx, { renderId, hedraJobId }) => {
    await ctx.db.patch("renders", renderId, { hedraJobId });
  },
});

// Save the outcome once and wake the workflow. Repeated calls do nothing.
export const finished = internalMutation({
  args: {
    renderId: v.id("renders"),
    audioStorageId: v.optional(v.id("_storage")),
    costCents: v.number(),
    error: v.optional(v.string()),
  },
  handler: async (ctx, { renderId, audioStorageId, costCents, error }) => {
    const render = await ctx.db.get("renders", renderId);
    if (!render || render.audioStorageId || render.voiceError) {
      if (audioStorageId) await ctx.storage.delete(audioStorageId);
      return;
    }
    await ctx.db.patch("renders", renderId, {
      ...(audioStorageId ? { audioStorageId } : { voiceError: error ?? "voice failed" }),
      costCents: render.costCents + costCents,
    });
    const message = await ctx.db.get("messages", render.messageId);
    if (!message?.workflowId) return;
    await workflow.sendEvent(ctx, {
      name: voiceEvent(renderId),
      workflowId: message.workflowId as WorkflowId,
      ...(audioStorageId ? { value: null } : { error: error ?? "voice failed" }),
    });
  },
});
