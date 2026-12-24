// What people upload or hear in the demo is not kept: a session's photos, videos,
// recordings and voices are deleted a day after its last message, and so are
// uploads nothing was made of. The words and the checks stay.
//
// This only sees the app's own file storage. The website's files are in the
// static-hosting component's storage, which app code cannot list or delete.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";

export const KEEP_MS = 24 * 60 * 60 * 1000;
const SESSIONS = 5;
const MESSAGES = 10;
const UPLOADS = 50;

// Several rows may share one file, so it may already be gone.
async function remove(ctx: MutationCtx, id: Id<"_storage"> | undefined) {
  if (id && (await ctx.db.system.get("_storage", id))) await ctx.storage.delete(id);
}

export const run = internalMutation({
  args: {},
  handler: async (ctx) => {
    await ctx.scheduler.runAfter(0, internal.cleanup.expired, {});
    await ctx.scheduler.runAfter(0, internal.cleanup.unused, {});
  },
});

// A few sessions whose day is over.
export const expired = internalMutation({
  args: {},
  handler: async (ctx) => {
    const due = await ctx.db
      .query("sessions")
      // From 0, so that sessions with no date are not read.
      .withIndex("by_expiresAt", (q) => q.gte("expiresAt", 0).lte("expiresAt", Date.now()))
      .take(SESSIONS);
    for (const session of due) {
      await ctx.db.patch("sessions", session._id, { expiresAt: undefined });
      await ctx.scheduler.runAfter(0, internal.cleanup.session, { sessionId: session._id, cursor: null });
    }
    if (due.length === SESSIONS) await ctx.scheduler.runAfter(0, internal.cleanup.expired, {});
  },
});

export const session = internalMutation({
  args: { sessionId: v.id("sessions"), cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { sessionId, cursor }) => {
    const found = await ctx.db.get("sessions", sessionId);
    // A date again means a new message arrived: the session has another day.
    if (!found || found.expiresAt !== undefined) return;
    const page = await ctx.db
      .query("messages")
      .withIndex("by_demoCode", (q) => q.eq("demoCode", found.demoCode))
      .paginate({ numItems: MESSAGES, cursor });
    for (const message of page.page) {
      await remove(ctx, message.photoStorageId);
      await remove(ctx, message.audioInStorageId);
      await ctx.db.patch("messages", message._id, {
        photoStorageId: undefined,
        audioInStorageId: undefined,
        wantsVideo: false,
      });
      const renders = await ctx.db
        .query("renders")
        .withIndex("by_messageId_and_toId", (q) => q.eq("messageId", message._id))
        .take(10);
      for (const render of renders) {
        await remove(ctx, render.audioStorageId);
        await remove(ctx, render.videoStorageId);
        await ctx.db.patch("renders", render._id, { audioStorageId: undefined, videoStorageId: undefined });
      }
      const drafts = await ctx.db
        .query("voiceDrafts")
        .withIndex("by_messageId_and_toId", (q) => q.eq("messageId", message._id))
        .take(20);
      for (const draft of drafts) {
        await remove(ctx, draft.audioStorageId);
        await ctx.db.patch("voiceDrafts", draft._id, { audioStorageId: undefined });
      }
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.cleanup.session, { sessionId, cursor: page.continueCursor });
      return;
    }
    for (const memberId of [found.sideA, found.sideB]) {
      const member = await ctx.db.get("members", memberId);
      if (!member?.photoStorageId) continue;
      await remove(ctx, member.photoStorageId);
      await ctx.db.patch("members", memberId, { photoStorageId: undefined });
    }
  },
});

// Whether any row still points at this file.
async function used(ctx: MutationCtx, id: Id<"_storage">) {
  const rows = [
    () => ctx.db.query("messages").withIndex("by_audioInStorageId", (q) => q.eq("audioInStorageId", id)).first(),
    () => ctx.db.query("messages").withIndex("by_photoStorageId", (q) => q.eq("photoStorageId", id)).first(),
    () => ctx.db.query("renders").withIndex("by_audioStorageId", (q) => q.eq("audioStorageId", id)).first(),
    () => ctx.db.query("renders").withIndex("by_videoStorageId", (q) => q.eq("videoStorageId", id)).first(),
    () => ctx.db.query("voiceDrafts").withIndex("by_audioStorageId", (q) => q.eq("audioStorageId", id)).first(),
    () => ctx.db.query("members").withIndex("by_photoStorageId", (q) => q.eq("photoStorageId", id)).first(),
    () => ctx.db.query("places").withIndex("by_sceneStorageId", (q) => q.eq("sceneStorageId", id)).first(),
    () => ctx.db.query("postcards").withIndex("by_photoStorageId", (q) => q.eq("photoStorageId", id)).first(),
    () => ctx.db.query("postcards").withIndex("by_videoStorageId", (q) => q.eq("videoStorageId", id)).first(),
  ];
  for (const row of rows) if (await row()) return true;
  return false;
}

// Uploads more than a day old that no row points at. Each file is looked at
// once: the next run starts where the last one stopped.
export const unused = internalMutation({
  args: {},
  handler: async (ctx) => {
    const mark = await ctx.db.query("sweeps").first();
    const files = await ctx.db.system
      .query("_storage")
      .withIndex("by_creation_time", (q) =>
        q.gt("_creationTime", mark?.after ?? 0).lt("_creationTime", Date.now() - KEEP_MS),
      )
      .take(UPLOADS);
    const last = files.at(-1);
    if (!last) return;
    for (const file of files) if (!(await used(ctx, file._id))) await ctx.storage.delete(file._id);
    if (mark) await ctx.db.patch("sweeps", mark._id, { after: last._creationTime });
    else await ctx.db.insert("sweeps", { after: last._creationTime });
    if (files.length === UPLOADS) await ctx.scheduler.runAfter(0, internal.cleanup.unused, {});
  },
});

// Run once after this is first deployed, for sessions that have no date yet:
// `npx convex run cleanup:backfill`.
export const backfill = internalMutation({
  args: { cursor: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { cursor }) => {
    const page = await ctx.db.query("sessions").paginate({ numItems: 50, cursor: cursor ?? null });
    for (const found of page.page) {
      if (found.expiresAt !== undefined) continue;
      const latest = await ctx.db
        .query("messages")
        .withIndex("by_demoCode", (q) => q.eq("demoCode", found.demoCode))
        .order("desc")
        .first();
      await ctx.db.patch("sessions", found._id, { expiresAt: (latest ?? found)._creationTime + KEEP_MS });
    }
    if (!page.isDone) await ctx.scheduler.runAfter(0, internal.cleanup.backfill, { cursor: page.continueCursor });
  },
});
