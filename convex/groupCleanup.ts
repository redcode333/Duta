// What a group no longer needs is deleted, a batch at a time: a message's files
// after a day, its words and checks after seven.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";

const BATCH = 100;
const POSTS = 10;
export const FILES_MS = 24 * 60 * 60 * 1000;
export const WORDS_MS = 7 * FILES_MS;

async function remove(ctx: MutationCtx, id: Id<"_storage"> | undefined) {
  if (id && (await ctx.db.system.get("_storage", id))) await ctx.storage.delete(id);
}

async function deleteFiles(ctx: MutationCtx, post: Doc<"posts">) {
  const message = await ctx.db.get("messages", post.messageId);
  if (!message) return;
  await remove(ctx, message.audioInStorageId);
  await ctx.db.patch("messages", message._id, { audioInStorageId: undefined });
  const renders = await ctx.db
    .query("renders")
    .withIndex("by_messageId_and_toId", (q) => q.eq("messageId", message._id))
    .take(10);
  for (const render of renders) {
    await remove(ctx, render.audioStorageId);
    await ctx.db.patch("renders", render._id, { audioStorageId: undefined });
  }
  const drafts = await ctx.db
    .query("voiceDrafts")
    .withIndex("by_messageId_and_toId", (q) => q.eq("messageId", message._id))
    .take(40);
  for (const draft of drafts) {
    await remove(ctx, draft.audioStorageId);
    await ctx.db.patch("voiceDrafts", draft._id, { audioStorageId: undefined });
  }
}

// Everything about one message.
export async function deletePost(ctx: MutationCtx, post: Doc<"posts">) {
  await deleteFiles(ctx, post);
  const renders = await ctx.db
    .query("renders")
    .withIndex("by_messageId_and_toId", (q) => q.eq("messageId", post.messageId))
    .take(10);
  for (const render of renders) {
    const checks = await ctx.db
      .query("checks")
      .withIndex("by_renderId", (q) => q.eq("renderId", render._id))
      .take(20);
    for (const check of checks) await ctx.db.delete("checks", check._id);
    await ctx.db.delete("renders", render._id);
  }
  const drafts = await ctx.db
    .query("voiceDrafts")
    .withIndex("by_messageId_and_toId", (q) => q.eq("messageId", post.messageId))
    .take(40);
  for (const draft of drafts) await ctx.db.delete("voiceDrafts", draft._id);
  // One row for everyone, or one for each chosen person: never more than the ceiling.
  const rows = await ctx.db
    .query("feed")
    .withIndex("by_postId_and_key", (q) => q.eq("postId", post._id))
    .take(501);
  for (const row of rows) await ctx.db.delete("feed", row._id);
  if (await ctx.db.get("messages", post.messageId)) await ctx.db.delete("messages", post.messageId);
  await ctx.db.delete("posts", post._id);
}

export const old = internalMutation({
  args: {},
  handler: async (ctx) => {
    const stale = await ctx.db
      .query("posts")
      .withIndex("by_filesGone_and_at", (q) => q.eq("filesGone", undefined).lt("at", Date.now() - FILES_MS))
      .take(POSTS);
    for (const post of stale) {
      await deleteFiles(ctx, post);
      await ctx.db.patch("posts", post._id, { filesGone: true });
    }
    const gone = await ctx.db
      .query("posts")
      .withIndex("by_at", (q) => q.lt("at", Date.now() - WORDS_MS))
      .take(POSTS);
    for (const post of gone) await deletePost(ctx, post);
    if (stale.length === POSTS || gone.length === POSTS) await ctx.scheduler.runAfter(0, internal.groupCleanup.old, {});
  },
});

// A sample group goes seven days after its last message. Its messages are
// deleted at that age anyway, so what is left is people nobody will come back to.
export const samples = internalMutation({
  args: { cursor: v.optional(v.string()) },
  handler: async (ctx, { cursor }) => {
    const before = Date.now() - WORDS_MS;
    const found = await ctx.db
      .query("groups")
      .withIndex("by_sample", (q) => q.eq("sample", true))
      .paginate({ numItems: 20, cursor: cursor ?? null });
    for (const sample of found.page) {
      if (sample.deleted || sample._creationTime > before) continue;
      const last = await ctx.db
        .query("posts")
        .withIndex("by_groupId", (q) => q.eq("groupId", sample._id))
        .order("desc")
        .first();
      if (last && last.at > before) continue;
      await ctx.db.patch("groups", sample._id, { deleted: true });
      await ctx.scheduler.runAfter(0, internal.groupCleanup.group, { groupId: sample._id });
    }
    if (!found.isDone) await ctx.scheduler.runAfter(0, internal.groupCleanup.samples, { cursor: found.continueCursor });
  },
});

// A deleted group, in batches, and at last the group itself.
export const group = internalMutation({
  args: { groupId: v.id("groups") },
  handler: async (ctx, { groupId }) => {
    const found = await ctx.db.get("groups", groupId);
    if (!found) return;
    const posts = await ctx.db
      .query("posts")
      .withIndex("by_groupId", (q) => q.eq("groupId", groupId))
      .take(POSTS);
    for (const post of posts) await deletePost(ctx, post);
    const people = await ctx.db
      .query("people")
      .withIndex("by_groupId_and_status_and_nameKey", (q) => q.eq("groupId", groupId))
      .take(BATCH);
    for (const person of people) {
      if (await ctx.db.get("members", person.memberId)) await ctx.db.delete("members", person.memberId);
      await ctx.db.delete("people", person._id);
    }
    const rows = [
      ...(await ctx.db.query("invites").withIndex("by_groupId_and_kind_and_off", (q) => q.eq("groupId", groupId)).take(BATCH)),
      ...(await ctx.db.query("activity").withIndex("by_groupId", (q) => q.eq("groupId", groupId)).take(BATCH)),
      ...(await ctx.db.query("groupPlants").withIndex("by_groupId", (q) => q.eq("groupId", groupId)).take(BATCH)),
    ];
    for (const row of rows) await ctx.db.delete(row._id);
    if (posts.length || people.length || rows.length) {
      await ctx.scheduler.runAfter(0, internal.groupCleanup.group, { groupId });
      return;
    }
    for (const memberId of Object.values(found.slots)) {
      if (await ctx.db.get("members", memberId)) await ctx.db.delete("members", memberId);
    }
    await ctx.db.delete("spaces", found.spaceId);
    await ctx.db.delete("groups", groupId);
  },
});
