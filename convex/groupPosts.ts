// Messages in a group: who one is for, who can see it and how each language
// fared. A person who was not chosen never reads a private message's rows, so
// there is nothing here that could show them one.
import { paginationOptsValidator } from "convex/server";
import { ConvexError, v, type Infer } from "convex/values";
import { mergedStream, stream } from "convex-helpers/server/stream";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { GUESSED, openTime } from "./meaning/halfDay";
import { addressed, type Named } from "./lib/addressed";
import { allowed, member, NOT_ALLOWED, type Caller } from "./groupAccess";
import { deletePost } from "./groupCleanup";
import { checkLanguage, MOST_PEOPLE } from "./groups";
import { may } from "./lib/groupRules";
import { hasBudget, requireBudget, takeMessageSlot, takeUploadSlot } from "./limits";
import { voiceCeilingCents } from "./lib/models";
import { spokenLanguage } from "./meaning/language";
import { startDelivery } from "./pipeline";
import schema from "./schema";
import type { Voice } from "./lib/models";
import { voice } from "./schema";

const MAX_CHARACTERS = 1000;
const MAX_AUDIO_BYTES = 1_000_000;
// What half a minute of speech comes to, for a recording not yet transcribed.
const SPOKEN = "x".repeat(500);

export const audienceArg = v.union(
  v.object({ kind: v.literal("everyone") }),
  v.object({ kind: v.literal("admins") }),
  v.object({ kind: v.literal("language"), language: v.string() }),
  v.object({ kind: v.literal("people"), people: v.array(v.id("people")) }),
);
type Audience = Infer<typeof audienceArg>;

const allKey = (groupId: Id<"groups">) => `all:${groupId}`;
const ownKey = (personId: Id<"people">) => `p:${personId}`;

// From when this person's own rows count: joining, or moving to a new browser.
const ownSince = (person: Doc<"people">) => Math.max(person.joinedAt, person.movedAt ?? 0);

async function activePeople(ctx: QueryCtx, groupId: Id<"groups">) {
  return ctx.db
    .query("people")
    .withIndex("by_groupId_and_status_and_nameKey", (q) => q.eq("groupId", groupId).eq("status", "active"))
    .take(MOST_PEOPLE);
}

const named = (p: Doc<"people">): Named => ({ id: p._id, nickname: p.nickname });

// The chosen people, apart from the sender. Ids from the browser are checked.
async function chosenPeople(ctx: QueryCtx, { person, group }: Caller, to: Audience): Promise<Doc<"people">[]> {
  const inGroup = (status: "active") => ({ groupId: group._id, status });
  let found: (Doc<"people"> | null)[] = [];
  if (to.kind === "people") {
    if (to.people.length > MOST_PEOPLE) throw new ConvexError("Too many people.");
    found = await Promise.all([...new Set(to.people)].map((id) => ctx.db.get("people", id)));
    if (found.some((p) => !p || p.groupId !== group._id || p.status !== "active")) {
      throw new ConvexError("One of those people is no longer in the group.");
    }
  } else if (to.kind === "admins") {
    for (const role of ["owner", "admin"] as const) {
      found.push(
        ...(await ctx.db
          .query("people")
          .withIndex("by_groupId_and_status_and_role", (q) =>
            q.eq("groupId", group._id).eq("status", inGroup("active").status).eq("role", role),
          )
          .take(MOST_PEOPLE)),
      );
    }
  } else if (to.kind === "language") {
    checkLanguage(to.language);
    found = await ctx.db
      .query("people")
      .withIndex("by_groupId_and_status_and_language", (q) =>
        q.eq("groupId", group._id).eq("status", "active").eq("language", to.language),
      )
      .take(MOST_PEOPLE);
  }
  return (found as Doc<"people">[]).filter((p) => p._id !== person._id);
}

// How many of each language a message is for.
async function audienceOf(ctx: QueryCtx, caller: Caller, to: Audience) {
  if (to.kind === "everyone") {
    const counts = { ...caller.group.counts };
    counts[caller.person.language] -= 1;
    if (!counts[caller.person.language]) delete counts[caller.person.language];
    return { chosen: undefined, counts };
  }
  const chosen = await chosenPeople(ctx, caller, to);
  const counts: Record<string, number> = {};
  for (const p of chosen) counts[p.language] = (counts[p.language] ?? 0) + 1;
  return { chosen, counts };
}

// Every language is checked and voiced on its own, so the whole cost is known
// before anything starts.
async function notEnough(ctx: MutationCtx, languages: string[], senderLanguage: string, text: string) {
  const voice = voiceCeilingCents(text);
  const cents = languages.reduce((all, l) => all + voice + (l === senderLanguage ? 0 : 1), 0);
  if (await hasBudget(ctx, Math.max(cents, 5))) return null;
  return `Today's demo budget is not enough for ${languages.length} ${languages.length === 1 ? "language" : "languages"}. Nothing was sent.`;
}

// The replied-to message, if the caller can see it.
async function visiblePost(ctx: QueryCtx, caller: Caller, postId: Id<"posts">) {
  const post = await ctx.db.get("posts", postId);
  if (!post || post.groupId !== caller.group._id) return null;
  for (const [key, since] of [
    [allKey(caller.group._id), caller.person.joinedAt],
    [ownKey(caller.person._id), ownSince(caller.person)],
  ] as const) {
    const row = await ctx.db
      .query("feed")
      .withIndex("by_postId_and_key", (q) => q.eq("postId", postId).eq("key", key))
      .first();
    if (row && row.at >= since) return post;
  }
  return null;
}

// Whether the table lets this person send to this audience.
async function mayAddress(ctx: QueryCtx, caller: Caller, to: Audience, replyTo: Doc<"posts"> | null) {
  const { person, group } = caller;
  if (to.kind === "everyone") return may(person.role, "messageEveryone", group.switches);
  if (may(person.role, "messageChosen", group.switches)) return true;
  if (!replyTo || to.kind !== "people" || !may(person.role, "answerAdmin", group.switches)) return false;
  const asked = await ctx.db.get("people", replyTo.fromId);
  const theirs: Id<"people">[] = [replyTo.fromId, ...(replyTo.chosen ?? [])];
  return Boolean(asked && asked.role !== "member" && to.people.every((id) => theirs.includes(id)));
}

// Write down who a message is for, and hand out the rows that let them see it.
export async function address(
  ctx: MutationCtx,
  post: Doc<"posts">,
  chosen: Doc<"people">[] | undefined,
  counts: Record<string, number>,
) {
  const group = (await ctx.db.get("groups", post.groupId))!;
  const own = await ctx.db
    .query("feed")
    .withIndex("by_postId_and_key", (q) => q.eq("postId", post._id))
    .first();
  if (own) await ctx.db.delete("feed", own._id);
  const keys = chosen ? [post.fromId, ...chosen.map((p) => p._id)].map(ownKey) : [allKey(post.groupId)];
  for (const key of keys) await ctx.db.insert("feed", { key, at: post.at, postId: post._id });
  await ctx.db.patch("posts", post._id, {
    to: chosen ? "chosen" : "everyone",
    chosen: chosen?.map((p) => p._id),
    heard: undefined,
    audience: counts,
  });
  await ctx.db.patch("messages", post.messageId, { toIds: Object.keys(counts).map((l) => group.slots[l]) });
}

// A message row and its post. Only the sender can see it until it is addressed.
export async function newPost(
  ctx: MutationCtx,
  { person, group }: Caller,
  content: { transcript: string; audioInStorageId?: Id<"_storage">; voice?: Voice },
  again?: string[],
) {
  const messageId = await ctx.db.insert("messages", {
    ...content,
    spaceId: group.spaceId,
    fromId: person.memberId,
    toIds: [],
    sourceLang: spokenLanguage(content.transcript, person.language),
    stage: "received",
    verdict: "pending",
    wantsVideo: false,
  });
  const at = Date.now();
  const postId = await ctx.db.insert("posts", {
    groupId: group._id,
    messageId,
    fromId: person._id,
    at,
    to: "waiting",
    audience: {},
    again,
  });
  await ctx.db.insert("feed", { key: ownKey(person._id), at, postId });
  return (await ctx.db.get("posts", postId))!;
}

async function deliver(ctx: MutationCtx, post: Doc<"posts">) {
  const plant = await ctx.db
    .query("groupPlants")
    .withIndex("by_groupId", (q) => q.eq("groupId", post.groupId))
    .first();
  // A planted mistake is for one message, and only where its language is in it.
  if (plant && post.audience[plant.language]) {
    await ctx.db.patch("messages", post.messageId, { planted: true, plantedLanguage: plant.language });
    await ctx.db.delete("groupPlants", plant._id);
    return startDelivery(ctx, post.messageId, plant.source);
  }
  await startDelivery(ctx, post.messageId);
}

export async function sender(ctx: MutationCtx, secret: string) {
  const caller = await member(ctx, secret);
  if (caller.person.muted) throw new ConvexError("An admin has muted you in this group.");
  return caller;
}

function words(text: string) {
  const transcript = text.trim();
  if (!transcript || transcript.length > MAX_CHARACTERS) {
    throw new ConvexError(`A message needs 1 to ${MAX_CHARACTERS} characters.`);
  }
  return transcript;
}

// The audience asked for; a reply goes to the same people unless told otherwise.
async function asked(ctx: QueryCtx, caller: Caller, to: Audience | undefined, replyTo?: Id<"posts">) {
  const reply = replyTo ? await visiblePost(ctx, caller, replyTo) : null;
  if (replyTo && !reply) throw new ConvexError("That message is not there to reply to.");
  if (to || !reply || reply.to !== "chosen") return { to: to ?? { kind: "everyone" as const }, reply };
  const people = [reply.fromId, ...(reply.chosen ?? [])].filter((id) => id !== caller.person._id);
  return { to: { kind: "people" as const, people }, reply };
}

export async function sendTo(
  ctx: MutationCtx,
  caller: Caller,
  to: Audience,
  content: { transcript: string; audioInStorageId?: Id<"_storage"> },
) {
  const { chosen, counts } = await audienceOf(ctx, caller, to);
  const languages = Object.keys(counts);
  if (!languages.length) throw new ConvexError("Nobody else is there to hear it yet.");
  const short = await notEnough(ctx, languages, caller.person.language, content.transcript || SPOKEN);
  if (short) throw new ConvexError(short);
  const post = await newPost(ctx, caller, content);
  await address(ctx, post, chosen, counts);
  await deliver(ctx, (await ctx.db.get("posts", post._id))!);
  return post._id;
}

export const send = mutation({
  args: {
    secret: v.string(),
    text: v.string(),
    to: v.optional(audienceArg),
    replyTo: v.optional(v.id("posts")),
    // The sender has seen who it is for, and meant everyone.
    confirmed: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const caller = await sender(ctx, args.secret);
    const transcript = words(args.text);
    const { to, reply } = await asked(ctx, caller, args.to, args.replyTo);

    // A name in the words is asked about before anything is sent.
    if (to.kind === "everyone" && !args.confirmed && !reply) {
      const others = (await activePeople(ctx, caller.group._id)).filter((p) => p._id !== caller.person._id);
      const found = addressed(transcript, others.map(named));
      if (found.kind === "confirm") return { confirm: found.people as { id: Id<"people">; nickname: string }[] };
      if (found.kind === "ask") {
        return { ask: { why: found.why, name: found.heard, choices: found.choices as { id: Id<"people">; nickname: string }[] } };
      }
    }
    if (!(await mayAddress(ctx, caller, to, reply))) throw new ConvexError(NOT_ALLOWED);
    await takeMessageSlot(ctx, caller.person._id);
    return { sent: await sendTo(ctx, caller, to, { transcript }) };
  },
});

// In the group to try alone, anyone can watch the check work: one language is
// given a wrong time to translate, and everything after that runs as always.
// The message is marked as planted for its sender.
const SPOILED = { language: "ko", said: "Work starts at 6 am tomorrow.", source: "Work starts at 5 am tomorrow." };

export const sendSpoiled = mutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const caller = await sender(ctx, secret);
    const { group } = caller;
    if (!group.sample || !(await mayAddress(ctx, caller, { kind: "everyone" }, null))) throw new ConvexError(NOT_ALLOWED);
    if (!group.counts[SPOILED.language] || caller.person.language === SPOILED.language) {
      throw new ConvexError("Nobody else is there to hear it yet.");
    }
    await takeMessageSlot(ctx, caller.person._id);
    const { language, source } = SPOILED;
    for (const old of await ctx.db.query("groupPlants").withIndex("by_groupId", (q) => q.eq("groupId", group._id)).take(20)) {
      await ctx.db.delete("groupPlants", old._id);
    }
    await ctx.db.insert("groupPlants", { groupId: group._id, language, source });
    return sendTo(ctx, caller, { kind: "everyone" }, { transcript: SPOILED.said });
  },
});

export const uploadUrl = mutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const { person } = await sender(ctx, secret);
    await takeUploadSlot(ctx, person._id);
    await requireBudget(ctx);
    return ctx.storage.generateUploadUrl();
  },
});

export const sendAudio = mutation({
  args: {
    secret: v.string(),
    storageId: v.id("_storage"),
    to: v.optional(audienceArg),
    replyTo: v.optional(v.id("posts")),
    confirmed: v.optional(v.boolean()),
    voice: v.optional(voice),
  },
  handler: async (ctx, args) => {
    const caller = await sender(ctx, args.secret);
    const file = await ctx.db.system.get("_storage", args.storageId);
    if (!file) throw new ConvexError("The recording did not arrive. Please try again.");
    if (file.size > MAX_AUDIO_BYTES) throw new ConvexError("That recording is too long. Keep it under 30 seconds.");
    const { to, reply } = await asked(ctx, caller, args.to, args.replyTo);
    await takeMessageSlot(ctx, caller.person._id);
    await requireBudget(ctx);
    const content = { transcript: "", audioInStorageId: args.storageId, voice: args.voice };

    // Said to "everyone" by default: the words are listened to for a name first.
    if (to.kind === "everyone" && !args.confirmed && !reply) {
      const { switches } = caller.group;
      if (!may(caller.person.role, "messageEveryone", switches) && !may(caller.person.role, "messageChosen", switches)) {
        throw new ConvexError(NOT_ALLOWED);
      }
      const post = await newPost(ctx, caller, content);
      await startDelivery(ctx, post.messageId);
      return post._id;
    }
    if (!(await mayAddress(ctx, caller, to, reply))) throw new ConvexError(NOT_ALLOWED);
    return sendTo(ctx, caller, to, content);
  },
});

// A transcribed recording: who is it for? false stops the pipeline until the
// sender answers.
export const route = internalMutation({
  args: { messageId: v.id("messages") },
  handler: async (ctx, { messageId }): Promise<boolean> => {
    const post = await ctx.db
      .query("posts")
      .withIndex("by_messageId", (q) => q.eq("messageId", messageId))
      .unique();
    if (!post) return false;
    if (post.to !== "waiting") return true;
    const message = (await ctx.db.get("messages", messageId))!;
    const person = (await ctx.db.get("people", post.fromId))!;
    const group = (await ctx.db.get("groups", post.groupId))!;
    const caller = { person, group };
    if (person.status !== "active" || person.muted || group.deleted) return false;

    const others = (await activePeople(ctx, group._id)).filter((p) => p._id !== person._id);
    let found = addressed(message.transcript, others.map(named));
    // Someone who may not speak to everyone is asked who they meant.
    if (found.kind === "everyone" && !may(person.role, "messageEveryone", group.switches)) {
      found = { kind: "ask", why: "unclear", heard: "", choices: [] };
    }
    if (found.kind !== "everyone") {
      await ctx.db.patch("posts", post._id, {
        to: "confirm",
        heard: {
          why: found.kind === "confirm" ? "confirm" : found.why,
          name: found.kind === "ask" ? found.heard : "",
          people: (found.kind === "confirm" ? found.people : found.choices).map((p) => p.id as Id<"people">),
        },
      });
      return false;
    }
    const { counts } = await audienceOf(ctx, caller, { kind: "everyone" });
    const languages = Object.keys(counts);
    const short = languages.length
      ? await notEnough(ctx, languages, person.language, message.transcript)
      : "Nobody else is there to hear it yet.";
    if (short) {
      await ctx.db.patch("messages", messageId, { verdict: "fail", senderNote: short });
      return false;
    }
    await address(ctx, post, undefined, counts);
    return true;
  },
});

async function ownPost(ctx: QueryCtx, caller: Caller, postId: Id<"posts">) {
  const post = await ctx.db.get("posts", postId);
  if (!post || post.fromId !== caller.person._id || (post.to !== "everyone" && post.at < ownSince(caller.person))) throw new ConvexError("That message is not yours.");
  return post;
}

// The sender's answer to "Only Ravi. Send?"
export const confirm = mutation({
  args: { secret: v.string(), postId: v.id("posts"), yes: v.boolean(), to: v.optional(audienceArg) },
  handler: async (ctx, args) => {
    const caller = await sender(ctx, args.secret);
    const post = await ownPost(ctx, caller, args.postId);
    if (post.to !== "confirm") return;
    if (!args.yes) return deletePost(ctx, post);
    const to: Audience | undefined =
      args.to ?? (post.heard?.why === "confirm" ? { kind: "people", people: post.heard.people } : undefined);
    // Without a name that settled, the sender has to say who: never a guess.
    if (!to) throw new ConvexError("Choose who this is for.");
    if (!(await mayAddress(ctx, caller, to, null))) throw new ConvexError(NOT_ALLOWED);
    const { chosen, counts } = await audienceOf(ctx, caller, to);
    const languages = Object.keys(counts);
    if (!languages.length) throw new ConvexError("Nobody else is there to hear it yet.");
    const message = (await ctx.db.get("messages", post.messageId))!;
    const short = await notEnough(ctx, languages, caller.person.language, message.transcript);
    if (short) throw new ConvexError(short);
    await address(ctx, post, chosen, counts);
    await deliver(ctx, (await ctx.db.get("posts", post._id))!);
  },
});

async function renderFor(ctx: QueryCtx, messageId: Id<"messages">, toId: Id<"members">) {
  return ctx.db
    .query("renders")
    .withIndex("by_messageId_and_toId", (q) => q.eq("messageId", messageId).eq("toId", toId))
    .unique();
}

// The failure to tell the sender about: one that can say what became what, if any.
export function shownFailure<C extends { passed: boolean; notChecked?: boolean; expected: string; found: string }>(checks: C[]) {
  const failed = checks.filter((c) => !c.passed && !c.notChecked);
  return failed.find((c) => c.expected !== "none" && c.found !== "none") ?? failed[0];
}

// How each language of a message fared. Only its sender is ever told.
async function linesOf(ctx: QueryCtx, group: Doc<"groups">, post: Doc<"posts">, message: Doc<"messages">) {
  const lines = [];
  for (const [language, people] of Object.entries(post.audience)) {
    const render = await renderFor(ctx, message._id, group.slots[language]);
    let state: "sending" | "delivered" | "held" | "unchecked" = "sending";
    let broke: { rule: string; expected: string; found: string } | undefined;
    let guessed = false;
    if (render?.deliveredAt !== undefined) state = "delivered";
    else if (message.verdict !== "pending") {
      const checks = render
        ? await ctx.db.query("checks").withIndex("by_renderId", (q) => q.eq("renderId", render._id)).take(20)
        : [];
      const failed = shownFailure(checks);
      state = failed ? "held" : "unchecked";
      if (failed) broke = { rule: failed.rule, expected: failed.expected, found: failed.found };
      guessed = checks.some((c) => !c.passed && c.note === GUESSED);
    }
    const got = state === "delivered" ? render! : undefined;
    lines.push({
      language,
      people,
      state,
      broke,
      guessed,
      text: got?.translation ?? null,
      // The same words, translated back: what the check compared.
      back: got && got.targetLang !== message.sourceLang ? got.backTranslation : null,
      audioUrl: got ? await url(ctx, got.audioStorageId) : null,
    });
  }
  return lines;
}

// The message being sent again must be one with a language that did not get it.
export const sayAgain = mutation({
  args: { secret: v.string(), postId: v.id("posts"), text: v.string() },
  handler: async (ctx, args) => {
    const caller = await sender(ctx, args.secret);
    const post = await ownPost(ctx, caller, args.postId);
    const message = (await ctx.db.get("messages", post.messageId))!;
    if (post.to === "waiting" || post.to === "confirm" || message.verdict !== "fail") {
      throw new ConvexError("Nothing was held.");
    }
    const held = (await linesOf(ctx, caller.group, post, message))
      .filter((l) => l.state !== "delivered")
      .map((l) => l.language);
    if (!held.length) throw new ConvexError("Nothing was held.");
    const transcript = words(args.text);

    let chosen: Doc<"people">[] | undefined;
    const counts: Record<string, number> = {};
    if (post.to === "chosen") {
      const before = await Promise.all((post.chosen ?? []).map((id) => ctx.db.get("people", id)));
      chosen = before.filter((p): p is Doc<"people"> => p?.status === "active" && held.includes(p.language));
      for (const p of chosen) counts[p.language] = (counts[p.language] ?? 0) + 1;
    } else {
      const everyone = (await audienceOf(ctx, caller, { kind: "everyone" })).counts;
      for (const language of held) if (everyone[language]) counts[language] = everyone[language];
    }
    const languages = Object.keys(counts);
    if (!languages.length) throw new ConvexError("Nobody is left to hear it.");
    const to: Audience = chosen ? { kind: "people", people: chosen.map((p) => p._id) } : { kind: "everyone" };
    if (!(await mayAddress(ctx, caller, to, post))) throw new ConvexError(NOT_ALLOWED);
    await takeMessageSlot(ctx, caller.person._id);
    const short = await notEnough(ctx, languages, caller.person.language, transcript);
    if (short) throw new ConvexError(short);
    const next = await newPost(ctx, caller, { transcript }, languages);
    await address(ctx, next, chosen, counts);
    await deliver(ctx, (await ctx.db.get("posts", next._id))!);
    return next._id;
  },
});

async function url(ctx: QueryCtx, storageId: Id<"_storage"> | undefined) {
  return storageId ? await ctx.storage.getUrl(storageId) : null;
}

// One message as this person may see it, or null if they may not yet, or ever.
async function view(ctx: QueryCtx, { person, group }: Caller, postId: Id<"posts">) {
  const post = await ctx.db.get("posts", postId);
  const message = post && (await ctx.db.get("messages", post.messageId));
  if (!post || !message) return null;
  const mine = post.fromId === person._id;
  const render = mine ? null : await renderFor(ctx, message._id, group.slots[person.language]);
  // What did not pass in this person's language does not exist for them.
  if (!mine && render?.deliveredAt === undefined) return null;
  const from = await ctx.db.get("people", post.fromId);
  const others = (post.chosen ?? []).filter((id) => id !== person._id);
  const names = [];
  for (const id of others.slice(0, 2)) names.push((await ctx.db.get("people", id))?.nickname ?? "?");

  const heard = [];
  if (mine && post.heard) {
    for (const id of post.heard.people.slice(0, 8)) {
      const p = await ctx.db.get("people", id);
      if (p?.status === "active") heard.push({ id, nickname: p.nickname });
    }
  }
  const lines = mine && post.to !== "waiting" && post.to !== "confirm" ? await linesOf(ctx, group, post, message) : [];
  return {
    id: post._id,
    at: post.at,
    mine,
    from: from && { id: from._id, nickname: from.nickname, language: from.language },
    private: post.to === "chosen",
    with: names,
    withMore: Math.max(0, others.length - names.length),
    again: post.again ?? null,
    text: mine ? message.transcript : render!.translation,
    original: !mine && render!.translation !== message.transcript ? message.transcript : null,
    originalLanguage: message.sourceLang,
    // The sender's own recording for those who speak their language.
    audioUrl:
      mine || render!.targetLang === message.sourceLang
        ? ((await url(ctx, message.audioInStorageId)) ?? (await url(ctx, render?.audioStorageId)))
        : await url(ctx, render!.audioStorageId),
    state:
      mine && post.to === "confirm"
        ? ("confirm" as const)
        : message.verdict === "pending"
          ? ("sending" as const)
          : message.verdict === "pass"
            ? ("done" as const)
            : ("failed" as const),
    heard: mine && post.to === "confirm" ? { why: post.heard!.why, name: post.heard!.name, people: heard } : null,
    note: mine && message.verdict === "fail" ? (message.senderNote ?? null) : null,
    planted: mine ? (message.plantedLanguage ?? null) : null,
    recordedOn: message.recordedOn ?? null,
    lines,
    // A held time that said no half of the day: the sender is asked which.
    half: lines.some((l) => l.guessed) ? openTime(message.transcript) : null,
  };
}

// The caller's messages, newest first: what was for everyone since they joined,
// merged with what was for them by name. There is no third source.
export const feed = query({
  args: { secret: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { secret, paginationOpts }) => {
    const caller = await member(ctx, secret);
    const rows = (key: string, since: number) =>
      stream(ctx.db, schema)
        .query("feed")
        .withIndex("by_key_and_at", (q) => q.eq("key", key).gte("at", since))
        .order("desc");
    const found = await mergedStream(
      [rows(allKey(caller.group._id), caller.person.joinedAt), rows(ownKey(caller.person._id), ownSince(caller.person))],
      ["at"],
    ).paginate(paginationOpts);
    const page = [];
    for (const row of found.page) {
      const seen = await view(ctx, caller, row.postId);
      if (seen) page.push(seen);
    }
    return { ...found, page };
  },
});

// The quick choices above the message box.
export const choices = query({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    const { person, group } = await allowed(ctx, secret, "messageChosen");
    return {
      languages: Object.entries(group.counts)
        .map(([language, n]) => ({ language, people: n - (language === person.language ? 1 : 0) }))
        .filter((l) => l.people > 0),
    };
  },
});

// Internal only: the next message in this group that includes `language` is
// translated from `source` for that language, to see the check hold it.
export const plantNext = internalMutation({
  args: { groupId: v.id("groups"), language: v.string(), source: v.string() },
  handler: async (ctx, args) => {
    checkLanguage(args.language);
    await ctx.db.insert("groupPlants", args);
  },
});

// Times and cost of one message, for the log.
export const report = internalQuery({
  args: { postId: v.id("posts") },
  handler: async (ctx, { postId }) => {
    const post = (await ctx.db.get("posts", postId))!;
    const message = (await ctx.db.get("messages", post.messageId))!;
    const received = message.stageTimes?.received ?? post.at;
    const renders = await ctx.db
      .query("renders")
      .withIndex("by_messageId_and_toId", (q) => q.eq("messageId", post.messageId))
      .take(10);
    return {
      messageId: message._id,
      verdict: message.verdict,
      planted: message.plantedLanguage ?? null,
      note: message.senderNote ?? null,
      languages: await Promise.all(
        renders.map(async (r) => {
          // The audio file is stored the moment the voice is ready.
          const file = r.audioStorageId ? await ctx.db.system.get("_storage", r.audioStorageId) : null;
          const checks = await ctx.db.query("checks").withIndex("by_renderId", (q) => q.eq("renderId", r._id)).take(20);
          return {
            language: r.targetLang,
            textMs: r.deliveredAt === undefined ? null : r.deliveredAt - received,
            voiceMs: file ? Math.round(file._creationTime - received) : null,
            audio: r.audioStorageId !== undefined,
            voiceError: r.voiceError ?? null,
            failed: checks.filter((c) => !c.passed).map((c) => ({ rule: c.rule, expected: c.expected, found: c.found, note: c.note })),
            translation: r.translation,
            back: r.backTranslation,
            cents: r.costCents,
            job: r.hedraJobId ?? null,
          };
        }),
      ),
      audioMs: message.stageTimes?.audioReady ? message.stageTimes.audioReady - received : null,
      cents: renders.reduce((all, r) => all + r.costCents, 0),
    };
  },
});
