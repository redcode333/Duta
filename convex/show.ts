// Set messages for the app to offer: a first one to try, mistakes to plant and
// an answer. They go through the real pipeline. When today's budget is used up,
// or the models cannot be reached or paid, the saved result of an earlier real
// run is shown in its place, and says so.
import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, type MutationCtx } from "./_generated/server";
import { KEEP_MS } from "./cleanup";
import { photo, send, sessionOf } from "./demo";
import { NOT_ALLOWED } from "./groupAccess";
import { address, newPost, sender, sendTo } from "./groupPosts";
import { takeMessageSlot, takeUploadSlot, takePlaySlot } from "./limits";
import sceneSaved from "./lib/sceneSaved.json";
import crewSaved from "./lib/showSaved.json";
import type { Doc, Id } from "./_generated/dataModel";
import { voice } from "./schema";

type Saved = { on: string; translation: string; back: string; audio?: string; video?: string; words?: { text: string; start: number; end: number }[]; checks: { rule: string; expected: string; found: string; passed: boolean }[] };
// them: the language of the other person. The saved run is for that pair only.
type Step = { side: "a" | "b"; text: string; planted?: string; them: string; saved?: Saved };
type Scene = "heat" | "rent" | "heatAnswer" | "home" | "land" | "homeAnswer";
// Written by scripts/saved-runs/sceneExamples.ts from live runs. Empty until it has been run.
const SCENES = sceneSaved as Partial<Record<Scene, Saved>>;

// Saved from the live site by scripts/saved-runs/appExamples.ts and scripts/saved-runs/toolExamples.ts.
export const STEPS: Record<"send" | "break" | "hour" | "not" | "answer" | Scene, Step> = {
  send: {
    side: "a",
    them: "tl",
    text: "Please don’t wake him after eight.",
    saved: {
      on: "2026-12-24",
      translation: "Pakisuyong huwag siyang gisingin pagkatapos ng 8.",
      back: "Please don't wake him up after 8.",
      audio: "/media/tools/rosa-wake.mp3",
      checks: [
        { rule: "negation", expected: "wake", found: "wake", passed: true },
        { rule: "times", expected: "8:00", found: "8:00", passed: true },
      ],
    },
  },
  break: {
    side: "a",
    them: "tl",
    text: "Give him one tablet, not two.",
    planted: "Give him two tablets, not one.",
    saved: {
      on: "2026-12-24",
      translation: "Bigyan mo siya ng dalawang tableta, hindi isa.",
      back: "Give him two tablets, not one.",
      checks: [{ rule: "numbers", expected: "1, not 2", found: "2, not 1", passed: false }],
    },
  },
  hour: {
    side: "a",
    them: "tl",
    text: "Please don’t wake him after eight.",
    planted: "Please don’t wake him after nine.",
    saved: {
      on: "2026-12-24",
      translation: "Pakisuyong huwag siyang gisingin pagkatapos ng 9.",
      back: "Please don't wake him up after 9.",
      checks: [{ rule: "times", expected: "8:00", found: "9:00", passed: false }],
    },
  },
  not: {
    side: "a",
    them: "tl",
    text: "Don’t open the back door after ten.",
    planted: "Open the back door after ten.",
    // The first message in testdata/five-live-run.json.
    saved: {
      on: "2026-12-25",
      translation: "Buksan ang likod na pinto pagkatapos ng 10.",
      back: "Open the back door after 10.",
      checks: [{ rule: "negation", expected: "open", found: "none", passed: false }],
    },
  },
  answer: {
    side: "b",
    them: "tl",
    text: "Sige po, hindi ko siya gigisingin.",
    // From testdata/rosa-answer-run.json.
    saved: {
      on: "2026-12-25",
      translation: "Alright, I won't wake him up.",
      back: "Sige, hindi ko siya gigisingin.",
      audio: "/media/tools/rosa-answer.mp3",
      checks: [{ rule: "negation", expected: "wake", found: "wake", passed: true }],
    },
  },
  // A tenant and a landlord in Berlin.
  heat: { side: "a", them: "de", text: "The heating is off. Can someone come on Friday before 6 pm?", saved: SCENES.heat },
  rent: { side: "a", them: "de", text: "I will pay 900 euros, not 950.", planted: "I will pay 950 euros, not 900.", saved: SCENES.rent },
  heatAnswer: { side: "b", them: "de", text: "Ja, der Techniker kommt am Freitag um 15 Uhr.", saved: SCENES.heatAnswer },
  // Someone and their grandmother in Mexico City.
  home: { side: "a", them: "es", text: "Grandma, I am coming home on Sunday.", saved: SCENES.home },
  land: { side: "a", them: "es", text: "My flight lands at 7 pm, not 9 pm.", planted: "My flight lands at 9 pm, not 7 pm.", saved: SCENES.land },
  homeAnswer: { side: "b", them: "es", text: "¡Qué alegría! Te espero el domingo con tu sopa favorita.", saved: SCENES.homeAnswer },
};

const step = v.union(...(Object.keys(STEPS) as (keyof typeof STEPS)[]).map((s) => v.literal(s)));

export const run = mutation({
  // recorded: the visitor asked for the saved run, because the live one could
  // not be checked.
  args: { demoCode: v.string(), step, recorded: v.optional(v.boolean()), photo: v.optional(photo), voice: v.optional(voice) },
  handler: async (ctx, { demoCode, step, recorded, photo, voice }): Promise<Id<"messages">> => {
    const { side, text, planted, them, saved: kept } = STEPS[step];
    // A saved run is from English to one language. Any other pair is live only.
    const pair = await sessionOf(ctx, demoCode);
    const [a, b] = await Promise.all([ctx.db.get("members", pair.sideA), ctx.db.get("members", pair.sideB)]);
    if (side === "a" && a?.language !== "en") throw new ConvexError("This one is in English.");
    const saved = a?.language === "en" && b?.language === them ? kept : undefined;
    if (!recorded) {
      try {
        const messageId = await send(ctx, demoCode, side, { transcript: text }, { given: photo, voice, plantedSource: planted, keepPlanted: true });
        await ctx.db.patch("messages", messageId, { ready: step });
        return messageId;
      } catch (refused) {
        // Only a limit is answered with the saved run. Anything else is a fault.
        if (!(refused instanceof ConvexError) || !saved) throw refused;
      }
    }
    if (!saved) throw new ConvexError("There is no saved run of this one.");
    return await replay(ctx, demoCode, side, text, saved);
  },
});

async function replay(ctx: MutationCtx, demoCode: string, side: "a" | "b", text: string, saved: Saved) {
  const session = await sessionOf(ctx, demoCode);
  await takeUploadSlot(ctx, demoCode);
  const [fromId, toId] = side === "a" ? [session.sideA, session.sideB] : [session.sideB, session.sideA];
  const sender = (await ctx.db.get("members", fromId)) as Doc<"members">;
  const messageId = await ctx.db.insert("messages", {
    spaceId: sender.spaceId, fromId, toIds: [toId], transcript: text, sourceLang: sender.language,
    stage: "received", verdict: "pending", wantsVideo: false, demoCode,
  });
  await fill(ctx, messageId, toId, saved);
  await ctx.db.patch("sessions", session._id, { expiresAt: Date.now() + KEEP_MS });
  return messageId;
}

// Give a message the saved result, marked with the day it is from.
async function fill(ctx: MutationCtx, messageId: Id<"messages">, toId: Id<"members">, saved: Saved) {
  const listener = (await ctx.db.get("members", toId)) as Doc<"members">;
  const passed = saved.checks.every((c) => c.passed);
  await ctx.db.patch("messages", messageId, {
    stage: passed ? "textDelivered" : "checkFailed", verdict: passed ? "pass" : "fail",
    planted: passed ? undefined : true, recordedOn: saved.on,
  });
  const renderId = await ctx.db.insert("renders", {
    messageId, toId, targetLang: listener.language, translation: saved.translation, backTranslation: saved.back,
    costCents: 0, ...(passed ? { savedAudio: saved.audio, savedVideo: saved.video, words: saved.words } : {}), ...(passed ? { deliveredAt: Date.now() } : {}),
  });
  for (const c of saved.checks) await ctx.db.insert("checks", { renderId, ...c, note: "" });
}

// A ready-made message broke before it could be checked: the wallet is empty, or
// the models cannot be reached. Its saved run takes its place. Never when
// someone already has the live one. false when there is nothing to show.
export const instead = internalMutation({
  args: { messageId: v.id("messages") },
  handler: async (ctx, { messageId }): Promise<boolean> => {
    const message = await ctx.db.get("messages", messageId);
    if (!message?.ready || message.verdict !== "pending") return false;
    const renders = await ctx.db.query("renders").withIndex("by_messageId_and_toId", (q) => q.eq("messageId", messageId)).take(20);
    if (renders.some((r) => r.deliveredAt !== undefined)) return false;
    const post = await ctx.db.query("posts").withIndex("by_messageId", (q) => q.eq("messageId", messageId)).unique();
    const crew = post ? SAVED[message.ready as keyof typeof CREW] : undefined;
    const step = post ? undefined : STEPS[message.ready as keyof typeof STEPS];
    const one = step?.saved;
    const listener = one && (await ctx.db.get("members", message.toIds[0]));
    const pair = [message.sourceLang, listener?.language];
    if (!crew && !(one && pair.includes("en") && pair.includes(step!.them))) return false;
    for (const render of renders) {
      const checks = await ctx.db.query("checks").withIndex("by_renderId", (q) => q.eq("renderId", render._id)).take(20);
      for (const check of checks) await ctx.db.delete("checks", check._id);
      await ctx.db.delete("renders", render._id);
    }
    if (one) await fill(ctx, messageId, message.toIds[0], one);
    else if (crew) await fillCrew(ctx, post!, crew);
    return true;
  },
});

// The other person's phone has opened. The first screen then says so.
export const phoneHere = mutation({
  args: { demoCode: v.string() },
  handler: async (ctx, { demoCode }) => {
    const session = await sessionOf(ctx, demoCode);
    if (!session.phoneAt) await ctx.db.patch("sessions", session._id, { phoneAt: Date.now() });
    return null;
  },
});

// The other phone plays or stops a video. A copy of its screen follows.
export const playing = mutation({
  args: { demoCode: v.string(), messageId: v.id("messages"), on: v.boolean(), at: v.number() },
  handler: async (ctx, { demoCode, messageId, on, at }) => {
    const session = await sessionOf(ctx, demoCode);
    const message = await ctx.db.get("messages", messageId);
    if (message?.demoCode !== demoCode || !(await takePlaySlot(ctx, demoCode))) return null;
    await ctx.db.patch("sessions", session._id, { playing: { messageId, on, at: Math.max(0, at), since: Date.now() } });
    return null;
  },
});

// To a crew. In the second message the Korean is translated from the numbers
// the wrong way round.
export const CREW = {
  all: { text: "Delivery is Saturday, not Friday.", planted: undefined },
  break: { text: "Bring fifteen boxes, not fifty.", planted: { language: "ko", source: "Bring fifty boxes, not fifteen." } },
  // To the juniors in the office. Here it is the Japanese that goes wrong.
  office: { text: "The client call is at 4 pm, not 3 pm. Please bring your slides.", planted: undefined },
  officeBreak: { text: "The budget is 15,000 dollars, not 50,000.", planted: { language: "ja", source: "The budget is 50,000 dollars, not 15,000." } },
};

type Line = { translation: string; back: string; delivered: boolean; failed: { rule: string; expected: string; found: string }[] };
type SavedRun = { said: string; at: string; languages: Record<string, Line> };
// Written by scripts/saved-runs/showExamples.ts from a live run. Empty until it has been run.
const SAVED = crewSaved as Partial<Record<keyof typeof CREW, SavedRun>>;

export const tell = mutation({
  args: { secret: v.string(), step: v.union(v.literal("all"), v.literal("break"), v.literal("office"), v.literal("officeBreak")) },
  handler: async (ctx, { secret, step }): Promise<Id<"posts">> => {
    const caller = await sender(ctx, secret);
    const { group } = caller;
    // Only in the group made for trying, and only from the person who made it.
    if (!group.sample || caller.person.role !== "owner") throw new ConvexError(NOT_ALLOWED);
    const { text, planted } = CREW[step];
    const clear = async () => {
      const old = await ctx.db.query("groupPlants").withIndex("by_groupId", (q) => q.eq("groupId", group._id)).take(20);
      for (const plant of old) await ctx.db.delete("groupPlants", plant._id);
    };
    await clear();
    if (planted) await ctx.db.insert("groupPlants", { groupId: group._id, ...planted });
    try {
      await takeMessageSlot(ctx, caller.person._id);
      const postId = await sendTo(ctx, caller, { kind: "everyone" }, { transcript: text });
      const { messageId } = (await ctx.db.get("posts", postId))!;
      await ctx.db.patch("messages", messageId, { ready: step });
      return postId;
    } catch (refused) {
      await clear();
      const saved = SAVED[step];
      if (!(refused instanceof ConvexError) || !saved) throw refused;
      return await replayCrew(ctx, caller, saved);
    }
  },
});

async function replayCrew(ctx: MutationCtx, caller: Awaited<ReturnType<typeof sender>>, saved: SavedRun) {
  const { group } = caller;
  await takeUploadSlot(ctx, caller.person._id);
  // Someone may have joined in a language the saved run does not have.
  const languages = Object.entries(saved.languages).filter(([l]) => group.counts[l]);
  const post = await newPost(ctx, caller, { transcript: saved.said });
  await address(ctx, post, undefined, Object.fromEntries(languages.map(([l]) => [l, group.counts[l]])));
  await fillCrew(ctx, (await ctx.db.get("posts", post._id))!, saved);
  return post._id;
}

async function fillCrew(ctx: MutationCtx, post: Doc<"posts">, saved: SavedRun) {
  const group = (await ctx.db.get("groups", post.groupId))!;
  const languages = Object.entries(saved.languages).filter(([l]) => post.audience[l]);
  const wrong = languages.find(([, l]) => !l.delivered);
  await ctx.db.patch("messages", post.messageId, {
    stage: wrong ? "checkFailed" : "textDelivered", verdict: wrong ? "fail" : "pass", recordedOn: saved.at,
    ...(wrong ? { planted: true, plantedLanguage: wrong[0] } : {}),
  });
  for (const [language, l] of languages) {
    const renderId = await ctx.db.insert("renders", {
      messageId: post.messageId, toId: group.slots[language], targetLang: language, translation: l.translation, backTranslation: l.back,
      costCents: 0, ...(l.delivered ? { deliveredAt: Date.now() } : {}),
    });
    for (const f of l.failed) await ctx.db.insert("checks", { renderId, ...f, passed: false, note: "" });
  }
}
