// What a group no longer needs is deleted, a batch at a time.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";

const BATCH = 100;

export const group = internalMutation({
  args: { groupId: v.id("groups") },
  handler: async (ctx, { groupId }) => {
    const rows = [
      ...(await ctx.db.query("people").withIndex("by_groupId_and_status_and_nameKey", (q) => q.eq("groupId", groupId)).take(BATCH)),
      ...(await ctx.db.query("invites").withIndex("by_groupId_and_kind_and_off", (q) => q.eq("groupId", groupId)).take(BATCH)),
      ...(await ctx.db.query("activity").withIndex("by_groupId", (q) => q.eq("groupId", groupId)).take(BATCH)),
    ];
    for (const row of rows) await ctx.db.delete(row._id);
    if (rows.length) await ctx.scheduler.runAfter(0, internal.groupCleanup.group, { groupId });
  },
});
