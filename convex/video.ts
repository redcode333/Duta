// Database side of the talking photo. The calls to Hedra are in hedra.ts.
//
// A video is made only from audio the check has released, only when the sender
// agreed to their photo being used, and nothing waits for it.
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery } from "./_generated/server";
import { settleBudget, takeVideoBudget } from "./limits";
import { stamp } from "./lib/stages";

export const VIDEOS_PER_SESSION = 3;
export const NO_MORE_VIDEOS = "No more videos today.";

// Take the one video this render may have, or say why there is none.
export const claim = internalMutation({
  args: { renderId: v.id("renders") },
  handler: async (ctx, { renderId }) => {
    const render = await ctx.db.get("renders", renderId);
    if (!render?.deliveredAt || !render.audioStorageId) return null;
    const message = await ctx.db.get("messages", render.messageId);
    if (!message?.wantsVideo) return null;
    const sender = await ctx.db.get("members", message.fromId);
    if (!sender?.photoStorageId) return null;
    const taken = await ctx.db
      .query("videoJobs")
      .withIndex("by_renderId", (q) => q.eq("renderId", renderId))
      .first();
    if (taken) return null;

    const { demoCode } = message;
    if (demoCode) {
      const made = await ctx.db
        .query("videoJobs")
        .withIndex("by_demoCode", (q) => q.eq("demoCode", demoCode))
        .take(VIDEOS_PER_SESSION);
      if (made.length === VIDEOS_PER_SESSION) {
        await ctx.db.patch("renders", renderId, {
          videoError: `This demo makes ${VIDEOS_PER_SESSION} videos per session.`,
        });
        return null;
      }
    }
    const resolution = message.videoResolution ?? "540p";
    const jobId = await ctx.db.insert("videoJobs", { renderId, demoCode, resolution });
    return {
      jobId,
      resolution,
      photoStorageId: sender.photoStorageId,
      audioStorageId: render.audioStorageId,
    };
  },
});

export const job = internalQuery({
  args: { jobId: v.id("videoJobs") },
  handler: async (ctx, { jobId }) => {
    const found = await ctx.db.get("videoJobs", jobId);
    const render = found && (await ctx.db.get("renders", found.renderId));
    if (!found || !render) return null;
    return {
      hedraJobId: found.hedraJobId,
      settled: render.videoStorageId !== undefined || render.videoError !== undefined,
      // Money is still held: what the job cost is not yet known.
      holding: found.held !== undefined,
    };
  },
});

export const jobForHedra = internalQuery({
  args: { hedraJobId: v.string() },
  handler: async (ctx, { hedraJobId }): Promise<Id<"videoJobs"> | null> => {
    const found = await ctx.db
      .query("videoJobs")
      .withIndex("by_hedraJobId", (q) => q.eq("hedraJobId", hedraJobId))
      .unique();
    return found?._id ?? null;
  },
});

// Held on the job before Hedra is asked, so every way of ending can find it.
// false when today's videos are used up.
export const hold = internalMutation({
  args: { jobId: v.id("videoJobs"), cents: v.number() },
  handler: async (ctx, { jobId, cents }): Promise<boolean> => {
    const held = await takeVideoBudget(ctx, cents);
    if (!held) return false;
    await ctx.db.patch("videoJobs", jobId, { held });
    return true;
  },
});

export const started = internalMutation({
  args: { jobId: v.id("videoJobs"), hedraJobId: v.string() },
  handler: async (ctx, { jobId, hedraJobId }) => {
    const found = await ctx.db.get("videoJobs", jobId);
    const render = found && (await ctx.db.get("renders", found.renderId));
    if (!render) return;
    await ctx.db.patch("videoJobs", jobId, { hedraJobId });
    await stamp(ctx, render.messageId, "videoSubmitted");
  },
});

// Save the outcome of a job once, and return what it did not spend.
export const finished = internalMutation({
  args: {
    jobId: v.id("videoJobs"),
    videoStorageId: v.optional(v.id("_storage")),
    costCents: v.number(),
    error: v.optional(v.string()),
    chargedCents: v.optional(v.number()),
  },
  handler: async (ctx, { jobId, videoStorageId, costCents, error, chargedCents }) => {
    const found = await ctx.db.get("videoJobs", jobId);
    if (found?.held && chargedCents !== undefined) {
      await settleBudget(ctx, found.held, chargedCents);
      await ctx.db.patch("videoJobs", jobId, { held: undefined });
    }
    const render = found && (await ctx.db.get("renders", found.renderId));
    if (!found || !render || render.videoStorageId || render.videoError) {
      if (videoStorageId) await ctx.storage.delete(videoStorageId);
      return;
    }
    await ctx.db.patch("renders", render._id, {
      ...(videoStorageId ? { videoStorageId } : { videoError: error ?? "video failed" }),
      videoCents: costCents,
      videoMs: Math.round(Date.now() - found._creationTime),
      costCents: render.costCents + costCents,
    });
    await stamp(ctx, render.messageId, videoStorageId ? "videoReady" : "videoFailed");
  },
});

export const awaitWords = internalMutation({
  args: { jobId: v.id("videoJobs"), token: v.string() },
  handler: async (ctx, { jobId, token }) => {
    const found = await ctx.db.get("videoJobs", jobId);
    const render = found && (await ctx.db.get("renders", found.renderId));
    if (!render?.audioStorageId) return null;
    await ctx.db.patch("videoJobs", jobId, { wordsToken: token });
    return {
      url: await ctx.storage.getUrl(render.audioStorageId),
      language: render.targetLang.split("-")[0],
    };
  },
});

export const wordsToken = internalQuery({
  args: { jobId: v.string() },
  handler: async (ctx, args) => {
    const jobId = ctx.db.normalizeId("videoJobs", args.jobId);
    const found = jobId && (await ctx.db.get("videoJobs", jobId));
    return found?.wordsToken ? { jobId: found._id, token: found.wordsToken } : null;
  },
});

export const saveWords = internalMutation({
  args: {
    jobId: v.id("videoJobs"),
    token: v.string(),
    words: v.array(v.object({ text: v.string(), start: v.number(), end: v.number() })),
  },
  handler: async (ctx, { jobId, token, words }) => {
    const found = await ctx.db.get("videoJobs", jobId);
    if (found?.wordsToken !== token) return;
    await ctx.db.patch("videoJobs", jobId, { wordsToken: undefined });
    if (words.length) await ctx.db.patch("renders", found.renderId, { words });
  },
});
