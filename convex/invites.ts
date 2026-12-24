// Joining by QR code. The group has one open code, which can expire, be turned
// off or be replaced. A personal code lets one person in once without waiting.
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { allowed, findPerson, hashSecret, record, target } from "./groupAccess";
import { addPerson, checkLanguage } from "./groups";
import { takeJoinSlot } from "./limits";

const DAY = 24 * 60 * 60 * 1000;
const OPEN_DAYS = 7;
const PERSONAL_MS = DAY;
const GONE = "This code no longer works. Ask an admin for a new one.";

function randomCode() {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => (b % 36).toString(36)).join("");
}

async function openCodes(ctx: QueryCtx, groupId: Id<"groups">) {
  return ctx.db
    .query("invites")
    .withIndex("by_groupId_and_kind_and_off", (q) => q.eq("groupId", groupId).eq("kind", "open").eq("off", false))
    .take(5);
}

export async function makeInvite(
  ctx: MutationCtx,
  groupId: Id<"groups">,
  kind: "open" | "personal",
  forMs: number,
  personId?: Id<"people">,
  own?: boolean,
) {
  const code = randomCode();
  const expiresAt = Date.now() + forMs;
  const inviteId = await ctx.db.insert("invites", { groupId, code, kind, personId, own, expiresAt, off: false });
  // Queries do not read the clock, so a code that has run out is marked off.
  await ctx.scheduler.runAt(expiresAt, internal.invites.expire, { inviteId });
  return code;
}

export const expire = internalMutation({
  args: { inviteId: v.id("invites") },
  handler: async (ctx, { inviteId }) => {
    if (await ctx.db.get("invites", inviteId)) await ctx.db.patch("invites", inviteId, { off: true });
  },
});

// The group's code, for those who may invite.
export const current = query({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const { group } = await allowed(ctx, secret, "invite");
    const [open] = await openCodes(ctx, group._id);
    return open ? { code: open.code, expiresAt: open.expiresAt } : null;
  },
});

// A new code. The old one stops working in the same moment.
export const newCode = mutation({
  args: { secret: v.string(), days: v.optional(v.number()) },
  handler: async (ctx, { secret, days = OPEN_DAYS }) => {
    const caller = await allowed(ctx, secret, "replaceCode");
    if (!(days > 0 && days <= 30)) throw new ConvexError("A code can last 1 to 30 days.");
    const old = await openCodes(ctx, caller.group._id);
    for (const invite of old) await ctx.db.patch("invites", invite._id, { off: true });
    const code = await makeInvite(ctx, caller.group._id, "open", days * DAY);
    await record(ctx, caller, old.length ? "replaced the QR code" : "made a QR code");
    return code;
  },
});

export const turnOff = mutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const caller = await allowed(ctx, secret, "replaceCode");
    for (const invite of await openCodes(ctx, caller.group._id)) await ctx.db.patch("invites", invite._id, { off: true });
    await record(ctx, caller, "turned the QR code off");
  },
});

// For one person: someone new, or someone who has lost their browser.
export const personalCode = mutation({
  args: { secret: v.string(), personId: v.optional(v.id("people")) },
  handler: async (ctx, { secret, personId }) => {
    const caller = await allowed(ctx, secret, "personalCode");
    const person = personId && (await target(ctx, caller, personId));
    // Taking over an admin's or the owner's place is for the owner alone.
    if (person && person.role !== "member" && person._id !== caller.person._id && caller.person.role !== "owner") {
      throw new ConvexError("Only the owner can make a new code for an admin.");
    }
    const code = await makeInvite(ctx, caller.group._id, "personal", PERSONAL_MS, personId, person?._id === caller.person._id);
    await record(ctx, caller, "made a personal code", person?.nickname);
    return code;
  },
});

async function working(ctx: QueryCtx, code: string) {
  const invite = await ctx.db
    .query("invites")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique();
  const group = invite && (await ctx.db.get("groups", invite.groupId));
  return invite && !invite.off && group && !group.deleted ? { invite, group } : null;
}

// What the join page shows before anything is typed.
export const preview = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const found = await working(ctx, code);
    if (!found) return null;
    const { invite, group } = found;
    const person = invite.personId && (await ctx.db.get("people", invite.personId));
    return {
      name: group.name,
      waits: invite.kind === "open" && group.switches.approval,
      // A returning person keeps their nickname and language.
      returning:
        person && person.status === "active"
          ? { nickname: person.nickname, language: person.language, keepsPrivate: invite.own ?? false }
          : null,
    };
  },
});

export const join = mutation({
  args: { code: v.string(), nickname: v.string(), language: v.string(), secret: v.string() },
  handler: async (ctx, { code, secret, nickname, language }) => {
    const secretHash = await hashSecret(secret);
    const found = await working(ctx, code);
    if (!found || found.invite.expiresAt <= Date.now()) throw new ConvexError(GONE);
    const { invite, group } = found;
    if (await findPerson(ctx, secret)) throw new ConvexError("This browser is already in a group with that sign-in.");
    await takeJoinSlot(ctx, group._id);
    if (invite.kind === "personal") await ctx.db.patch("invites", invite._id, { off: true });

    if (invite.personId) {
      const person = await ctx.db.get("people", invite.personId);
      if (!person || person.status !== "active") throw new ConvexError(GONE);
      // Their old browser's secret stops working here.
      // Whoever made the code could use it to become them. So unless they made it
      // themselves, it opens no private message from before.
      await ctx.db.patch("people", person._id, invite.own ? { secretHash } : { secretHash, movedAt: Date.now() });
      return { waiting: false };
    }
    checkLanguage(language);
    const waits = invite.kind === "open" && group.switches.approval;
    await addPerson(ctx, group, {
      nickname,
      language,
      secretHash,
      role: "member",
      status: waits ? "waiting" : "active",
    });
    return { waiting: waits };
  },
});
