// The guided demo on two screens: three set messages between a visitor and
// Rosa. They go through the real pipeline. When today's budget is used up, the
// saved result of an earlier real run is shown in its place, and says so.
import { ConvexError, v } from "convex/values";
import { mutation, type MutationCtx } from "./_generated/server";
import { KEEP_MS } from "./cleanup";
import { send, sessionOf } from "./demo";
import { takeUploadSlot } from "./limits";
import type { Doc, Id } from "./_generated/dataModel";

type Saved = { on: string; translation: string; back: string; audio?: string; checks: { rule: string; expected: string; found: string; passed: boolean }[] };
type Step = { side: "a" | "b"; text: string; planted?: string; saved?: Saved };

// Saved from the live site by scripts/appExamples.ts and scripts/toolExamples.ts.
export const STEPS: Record<"send" | "break" | "answer", Step> = {
  send: {
    side: "a",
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
    text: "Give him one tablet, not two.",
    planted: "Give him two tablets, not one.",
    saved: {
      on: "2026-12-24",
      translation: "Bigyan mo siya ng dalawang tableta, hindi isa.",
      back: "Give him two tablets, not one.",
      checks: [{ rule: "numbers", expected: "1, not 2", found: "2, not 1", passed: false }],
    },
  },
  answer: { side: "b", text: "Sige po, hindi ko siya gigisingin." },
};

const step = v.union(v.literal("send"), v.literal("break"), v.literal("answer"));

export const run = mutation({
  // recorded: the visitor asked for the saved run, because the live one could
  // not be checked.
  args: { demoCode: v.string(), step, recorded: v.optional(v.boolean()) },
  handler: async (ctx, { demoCode, step, recorded }): Promise<Id<"messages">> => {
    const { side, text, planted, saved } = STEPS[step];
    if (!recorded) {
      try {
        return await send(ctx, demoCode, side, { transcript: text }, { plantedSource: planted, keepPlanted: true });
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
  const listener = (await ctx.db.get("members", toId)) as Doc<"members">;
  const passed = saved.checks.every((c) => c.passed);
  const messageId = await ctx.db.insert("messages", {
    spaceId: sender.spaceId, fromId, toIds: [toId], transcript: text, sourceLang: sender.language,
    stage: passed ? "textDelivered" : "checkFailed", verdict: passed ? "pass" : "fail", wantsVideo: false,
    demoCode, planted: passed ? undefined : true, recordedOn: saved.on,
  });
  const renderId = await ctx.db.insert("renders", {
    messageId, toId, targetLang: listener.language, translation: saved.translation, backTranslation: saved.back,
    costCents: 0, savedAudio: passed ? saved.audio : undefined, ...(passed ? { deliveredAt: Date.now() } : {}),
  });
  for (const c of saved.checks) await ctx.db.insert("checks", { renderId, ...c, note: "" });
  await ctx.db.patch("sessions", session._id, { expiresAt: Date.now() + KEEP_MS });
  return messageId;
}

// The other person's phone has opened. The first screen then says so.
export const phoneHere = mutation({
  args: { demoCode: v.string() },
  handler: async (ctx, { demoCode }) => {
    const session = await sessionOf(ctx, demoCode);
    if (!session.phoneAt) await ctx.db.patch("sessions", session._id, { phoneAt: Date.now() });
    return null;
  },
});
