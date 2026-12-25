// A group, its people and what each of them may do (groupRules.ts).
import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { LANGUAGES } from "./lib/chatWords";
import { allowed, findPerson, hashSecret, member, record, target, NOT_ALLOWED } from "./groupAccess";
import { DEFAULTS, may, mayActOn, TABLE, type Action } from "./lib/groupRules";
import { makeInvite } from "./invites";
import { takeGroupSlot } from "./limits";
import { lookKey, tidyName, tooAlike } from "./lib/nicknames";

// A safety ceiling, not a design limit: nothing here slows down as it fills.
export const MOST_PEOPLE = 500;

export function checkLanguage(language: string) {
  if (!(LANGUAGES as readonly string[]).includes(language)) throw new ConvexError("That language is not offered yet.");
}

// The two statuses that hold a place and a name.
async function present(ctx: QueryCtx, groupId: Id<"groups">) {
  const rows: Doc<"people">[] = [];
  for (const status of ["active", "waiting"] as const) {
    rows.push(
      ...(await ctx.db
        .query("people")
        .withIndex("by_groupId_and_status_and_nameKey", (q) => q.eq("groupId", groupId).eq("status", status))
        .take(MOST_PEOPLE)),
    );
  }
  return rows;
}

// A new person: the nickname must be free and there must be room.
export async function addPerson(
  ctx: MutationCtx,
  group: Doc<"groups">,
  input: { nickname: string; language: string; secretHash: string; role: Doc<"people">["role"]; status: "waiting" | "active" },
) {
  checkLanguage(input.language);
  const nickname = tidyName(input.nickname);
  if (!nickname) throw new ConvexError("A nickname is 1 to 24 letters or numbers.");
  const others = await present(ctx, group._id);
  if (others.length >= MOST_PEOPLE) throw new ConvexError("This group is full.");
  if (others.some((p) => tooAlike(p.nickname, nickname))) {
    throw new ConvexError("That nickname is taken, or too close to one that is. Try another.");
  }
  const memberId = await ctx.db.insert("members", {
    spaceId: group.spaceId,
    name: nickname,
    language: input.language,
    mixedLanguages: false,
    role: "adult",
    city: "",
    country: "",
    voiceConsent: false,
  });
  const personId = await ctx.db.insert("people", {
    ...input,
    nickname,
    nameKey: lookKey(nickname),
    groupId: group._id,
    memberId,
    muted: false,
    joinedAt: Date.now(),
  });
  if (input.status === "active") await count(ctx, group._id, input.language, 1);
  return personId;
}

export async function count(ctx: MutationCtx, groupId: Id<"groups">, language: string, by: number) {
  const group = (await ctx.db.get("groups", groupId))!;
  const counts = { ...group.counts, [language]: (group.counts[language] ?? 0) + by };
  if (counts[language] <= 0) delete counts[language];
  // A group made before Dūta spoke this language has no slot for it yet.
  const slots = group.slots[language] ? group.slots : { ...group.slots, [language]: await slot(ctx, group.spaceId, language) };
  await ctx.db.patch("groups", groupId, { counts, slots });
}

// One listener stands for everyone in the group who speaks a language.
const slot = (ctx: MutationCtx, spaceId: Id<"spaces">, language: string) =>
  ctx.db.insert("members", {
    spaceId,
    name: language,
    language,
    mixedLanguages: false,
    role: "adult",
    city: "",
    country: "",
    voiceConsent: false,
  });

export async function newGroup(ctx: MutationCtx, name: string) {
  const tidy = name.trim().replace(/\s+/g, " ");
  if (!tidy || tidy.length > 60) throw new ConvexError("A group name is 1 to 60 characters.");
  const spaceId = await ctx.db.insert("spaces", { kind: "work", name: tidy, channel: "group", dailyVideoBudget: 0 });
  const slots: Record<string, Id<"members">> = {};
  for (const language of LANGUAGES) slots[language] = await slot(ctx, spaceId, language);
  const groupId = await ctx.db.insert("groups", { spaceId, name: tidy, switches: DEFAULTS, counts: {}, slots });
  return (await ctx.db.get("groups", groupId))!;
}

export const create = mutation({
  args: { name: v.string(), nickname: v.string(), language: v.string(), secret: v.string() },
  handler: async (ctx, { name, secret, ...person }) => {
    const secretHash = await hashSecret(secret);
    if (await findPerson(ctx, secret)) throw new ConvexError("That sign-in is already in use.");
    await takeGroupSlot(ctx);
    const group = await newGroup(ctx, name);
    await addPerson(ctx, group, { ...person, secretHash, role: "owner", status: "active" });
    return null;
  },
});

const SAMPLES = [
  ["Rosa", "tl"],
  ["Omar", "ar"],
  ["Mei", "zh"],
  ["Ravi", "hi"],
  ["Min-jun", "ko"],
  ["Lucía", "es"],
] as const;
// A team lead and six juniors in six countries.
const JUNIORS = [
  ["Yuki", "ja"],
  ["Diego", "es"],
  ["Priya", "hi"],
  ["Léa", "fr"],
  ["Joon", "ko"],
  ["Bruno", "pt"],
] as const;
const SAMPLE_GROUPS = {
  site: { name: "Harbour site crew", owner: "Asha", people: SAMPLES },
  office: { name: "Launch team", owner: "Maya", people: JUNIORS },
};

// A group to try alone: the visitor and six sample people, one for each of the
// other languages. The browser holds all seven secrets, to see it as each.
export const createSample = mutation({
  args: { secrets: v.array(v.string()), kind: v.optional(v.union(v.literal("site"), v.literal("office"))) },
  handler: async (ctx, { secrets, kind = "site" }) => {
    const { name, owner, people } = SAMPLE_GROUPS[kind];
    if (secrets.length !== people.length + 1 || new Set(secrets).size !== secrets.length) {
      throw new ConvexError("That did not work. Please reload and try again.");
    }
    const hashes = await Promise.all(secrets.map(hashSecret));
    for (const secret of secrets) {
      if (await findPerson(ctx, secret)) throw new ConvexError("That sign-in is already in use.");
    }
    await takeGroupSlot(ctx);
    let group = await newGroup(ctx, name);
    // Open, so that the visitor's own phone gets straight in and can answer.
    await ctx.db.patch("groups", group._id, {
      sample: true,
      switches: { ...DEFAULTS, messageEveryone: "everyone", approval: false },
    });
    group = (await ctx.db.get("groups", group._id))!;
    await addPerson(ctx, group, { nickname: owner, language: "en", secretHash: hashes[0], role: "owner", status: "active" });
    for (const [i, [nickname, language]] of people.entries()) {
      group = (await ctx.db.get("groups", group._id))!;
      const role = language === "hi" || language === "zh" ? "admin" : "member";
      await addPerson(ctx, group, { nickname, language, secretHash: hashes[i + 1], role, status: "active" });
    }
    await makeInvite(ctx, group._id, "open", 24 * 60 * 60 * 1000);
    return null;
  },
});

// Who the caller is here. null: the secret belongs to nobody.
export const me = query({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const found = await findPerson(ctx, secret);
    if (!found) return null;
    const { person, group } = found;
    // Someone who is out, or not yet in, learns the group's name and no more:
    // their own language is theirs, to say it in.
    if (person.status !== "active") {
      return { state: person.status, name: group.name, language: person.language, me: undefined, can: undefined };
    }
    const can = Object.fromEntries(
      (Object.keys(TABLE) as Action[]).map((action) => [action, may(person.role, action, group.switches)]),
    ) as Record<Action, boolean>;
    const counts = Object.entries(group.counts);
    return {
      state: "active" as const,
      name: group.name,
      sample: group.sample ?? false,
      people: counts.reduce((all, [, n]) => all + n, 0),
      languages: counts.map(([language, n]) => ({ language, people: n })),
      switches: group.switches,
      me: {
        id: person._id,
        nickname: person.nickname,
        language: person.language,
        role: person.role,
        muted: person.muted,
      },
      can,
    };
  },
});

const card = (p: Doc<"people">, meId: Id<"people">) => ({
  id: p._id,
  nickname: p.nickname,
  language: p.language,
  role: p.role,
  muted: p.muted,
  you: p._id === meId,
  movedAt: p.movedAt ?? null,
  joinedAt: p.joinedAt,
});

// People in the group, a page at a time, optionally by the start of a nickname.
export const people = query({
  args: { secret: v.string(), search: v.optional(v.string()), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { secret, search, paginationOpts }) => {
    const { person, group } = await allowed(ctx, secret, "seeList");
    const start = lookKey(search ?? "");
    const found = await ctx.db
      .query("people")
      .withIndex("by_groupId_and_status_and_nameKey", (q) => {
        const active = q.eq("groupId", group._id).eq("status", "active");
        return start ? active.gte("nameKey", start).lt("nameKey", start + "￿") : active;
      })
      .paginate(paginationOpts);
    return { ...found, page: found.page.map((p) => card(p, person._id)) };
  },
});

export const waiting = query({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const { group } = await allowed(ctx, secret, "admit");
    const rows = await ctx.db
      .query("people")
      .withIndex("by_groupId_and_status_and_nameKey", (q) => q.eq("groupId", group._id).eq("status", "waiting"))
      .take(50);
    return rows.map((p) => ({ id: p._id, nickname: p.nickname, language: p.language }));
  },
});

export const admit = mutation({
  args: { secret: v.string(), personId: v.id("people"), yes: v.boolean() },
  handler: async (ctx, { secret, personId, yes }) => {
    const caller = await allowed(ctx, secret, "admit");
    const person = await target(ctx, caller, personId);
    if (person.status !== "waiting") return;
    // Messages from before this moment are not theirs.
    await ctx.db.patch("people", personId, yes ? { status: "active", joinedAt: Date.now() } : { status: "removed" });
    if (yes) await count(ctx, person.groupId, person.language, 1);
    await record(ctx, caller, yes ? "let in" : "refused", person.nickname);
  },
});

async function actOn(ctx: MutationCtx, secret: string, action: "remove" | "mute", personId: Id<"people">) {
  const caller = await allowed(ctx, secret, action);
  const person = await target(ctx, caller, personId);
  if (!mayActOn(caller.person.role, person.role, person._id === caller.person._id)) {
    throw new ConvexError(NOT_ALLOWED);
  }
  return { caller, person };
}

async function takeOut(ctx: MutationCtx, person: Doc<"people">) {
  await ctx.db.patch("people", person._id, { status: "removed", role: "member" });
  if (person.status === "active") await count(ctx, person.groupId, person.language, -1);
}

export const remove = mutation({
  args: { secret: v.string(), personId: v.id("people") },
  handler: async (ctx, { secret, personId }) => {
    const { caller, person } = await actOn(ctx, secret, "remove", personId);
    await takeOut(ctx, person);
    await record(ctx, caller, "removed", person.nickname);
  },
});

export const mute = mutation({
  args: { secret: v.string(), personId: v.id("people"), on: v.boolean() },
  handler: async (ctx, { secret, personId, on }) => {
    const { caller, person } = await actOn(ctx, secret, "mute", personId);
    await ctx.db.patch("people", personId, { muted: on });
    await record(ctx, caller, on ? "muted" : "unmuted", person.nickname);
  },
});

export const setAdmin = mutation({
  args: { secret: v.string(), personId: v.id("people"), on: v.boolean() },
  handler: async (ctx, { secret, personId, on }) => {
    const caller = await allowed(ctx, secret, "manageAdmins");
    const person = await target(ctx, caller, personId);
    if (person.role === "owner" || person.status !== "active") throw new ConvexError(NOT_ALLOWED);
    await ctx.db.patch("people", personId, { role: on ? "admin" : "member" });
    await record(ctx, caller, on ? "made an admin" : "removed as admin", person.nickname);
  },
});

export const handOver = mutation({
  args: { secret: v.string(), personId: v.id("people") },
  handler: async (ctx, { secret, personId }) => {
    const caller = await allowed(ctx, secret, "handOver");
    const person = await target(ctx, caller, personId);
    if (person._id === caller.person._id || person.status !== "active") throw new ConvexError(NOT_ALLOWED);
    await ctx.db.patch("people", personId, { role: "owner", muted: false });
    await ctx.db.patch("people", caller.person._id, { role: "admin" });
    await record(ctx, caller, "handed the group to", person.nickname);
  },
});

export const leave = mutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const caller = await member(ctx, secret);
    if (caller.person.role === "owner") {
      throw new ConvexError("Hand the group to someone else before you leave.");
    }
    await takeOut(ctx, caller.person);
    await record(ctx, caller, "left");
  },
});

const SWITCHES = v.union(
  v.literal("messageEveryone"),
  v.literal("messageChosen"),
  v.literal("invite"),
  v.literal("seeList"),
  v.literal("approval"),
);

export const setPermission = mutation({
  args: { secret: v.string(), key: SWITCHES, value: v.union(v.literal("admins"), v.literal("everyone"), v.boolean()) },
  handler: async (ctx, { secret, key, value }) => {
    const caller = await allowed(ctx, secret, "changePermissions");
    if ((key === "approval") !== (typeof value === "boolean")) throw new ConvexError("That is not a choice.");
    await ctx.db.patch("groups", caller.group._id, { switches: { ...caller.group.switches, [key]: value } });
    await record(ctx, caller, `set ${key} to ${value}`);
  },
});

// Gone for everyone at once; the rows follow in batches.
export const deleteGroup = mutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const { group } = await allowed(ctx, secret, "deleteGroup");
    await ctx.db.patch("groups", group._id, { deleted: true });
    await ctx.scheduler.runAfter(0, internal.groupCleanup.group, { groupId: group._id });
  },
});

export const activity = query({
  args: { secret: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { secret, paginationOpts }) => {
    const { group } = await allowed(ctx, secret, "seeActivity");
    const found = await ctx.db
      .query("activity")
      .withIndex("by_groupId", (q) => q.eq("groupId", group._id))
      .order("desc")
      .paginate(paginationOpts);
    return {
      ...found,
      page: found.page.map((a) => ({ id: a._id, at: a._creationTime, who: a.who, what: a.what, target: a.target })),
    };
  },
});
