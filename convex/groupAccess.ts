// Who is asking. Every group function takes the caller's secret and works out
// the person here; a member id from the browser is only ever a target.
import { ConvexError } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { may, type Action } from "./lib/groupRules";

export const NOT_ALLOWED = "You are not allowed to do that in this group.";
export const REMOVED = "You were removed from this group.";

export async function hashSecret(secret: string): Promise<string> {
  // Long enough to be unguessable: the app makes 43 random characters.
  if (!/^[\w-]{40,100}$/.test(secret)) throw new ConvexError("That sign-in does not work.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function findPerson(ctx: QueryCtx, secret: string) {
  const secretHash = await hashSecret(secret);
  const person = await ctx.db
    .query("people")
    .withIndex("by_secretHash", (q) => q.eq("secretHash", secretHash))
    .unique();
  const group = person && (await ctx.db.get("groups", person.groupId));
  return person && group && !group.deleted ? { person, group } : null;
}

export type Caller = { person: Doc<"people">; group: Doc<"groups"> };

// The caller, if they are in the group now.
export async function member(ctx: QueryCtx, secret: string): Promise<Caller> {
  const found = await findPerson(ctx, secret);
  if (!found) throw new ConvexError("You are not in this group.");
  if (found.person.status === "removed") throw new ConvexError(REMOVED);
  if (found.person.status === "waiting") throw new ConvexError("An admin has not let you in yet.");
  return found;
}

// The caller, if the table says they may.
export async function allowed(ctx: QueryCtx, secret: string, action: Action): Promise<Caller> {
  const found = await member(ctx, secret);
  if (!may(found.person.role, action, found.group.switches)) throw new ConvexError(NOT_ALLOWED);
  return found;
}

// Someone the caller named, who must be in the caller's own group.
export async function target(ctx: QueryCtx, caller: Caller, personId: Id<"people">) {
  const person = await ctx.db.get("people", personId);
  if (!person || person.groupId !== caller.group._id || person.status === "removed") {
    throw new ConvexError("That person is not in this group.");
  }
  return person;
}

export async function record(ctx: MutationCtx, caller: Caller, what: string, who?: string) {
  await ctx.db.insert("activity", { groupId: caller.group._id, who: caller.person.nickname, what, target: who });
}
