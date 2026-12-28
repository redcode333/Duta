// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// Two readings of the original disagree, so a third decides. Gemini gives it,
// and Groq as well when Gemini fails or is late. Nobody waits half a minute.
import actionRetrier from "@convex-dev/action-retrier/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");
const read = (value: number) => ({ negations: [], numbers: [{ value, negated: false }], money: [], dates: [], times: [], names: [], sentenceCount: 1 });
const answer = (value: number) => Response.json({ choices: [{ message: { content: JSON.stringify({ facts: read(value) }) } }] });
// Loading files takes real time, which the pretend clock does not see. So they are
// all loaded before it starts, and each of its steps still waits a little.
const real = globalThis.setTimeout;
const MAIN = "openai/gpt-oss-120b", OTHER = "qwen/qwen3.8-27b";

beforeAll(async () => {
  const files = [modules, actionRetrier.modules, rateLimiter.modules].flatMap((m) => Object.values(m));
  await Promise.allSettled(files.map((load) => load()));
}, 60_000);
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

type Way = { after: number; says?: number };
// The first reading says 1, Groq's says 2. What does the third do?
async function ask({ gemini, groq }: { gemini: Way; groq: Way }) {
  vi.stubEnv("GROQ_API_KEY", "test");
  vi.stubEnv("GEMINI_API_KEY", "test");
  const asked: { who: string; at: number }[] = [];
  const began = Date.now();
  vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
    const { model } = JSON.parse(init.body);
    const who = url.includes("groq") ? model : "gemini";
    asked.push({ who, at: (Date.now() - began) / 1000 });
    if (who === MAIN) return answer(2);
    const { after, says } = who === "gemini" ? gemini : groq;
    await new Promise((done) => setTimeout(done, after * 1000));
    return says === undefined ? new Response("busy", { status: 503 }) : answer(says);
  });
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  actionRetrier.register(t);
  const messageId = await t.run(async (ctx) => {
    const spaceId = await ctx.db.insert("spaces", { kind: "family", name: "f", channel: "web", dailyVideoBudget: 0 });
    const fromId = await ctx.db.insert("members", { spaceId, name: "Ana", language: "en", role: "adult", mixedLanguages: false, city: "x", country: "y", voiceConsent: false });
    return ctx.db.insert("messages", { spaceId, fromId, toIds: [fromId], transcript: "Give him 1 tablet.", sourceLang: "en", stage: "received", verdict: "pending", wantsVideo: false });
  });
  let seconds: number | undefined;
  const reading = t.action(internal.llm.secondReading, { messageId, text: "Give him 1 tablet.", sourceLang: "en", glossary: [], today: "2026-12-25", first: read(1) })
    .then((facts) => { seconds = (Date.now() - began) / 1000; return facts; });
  for (let i = 0; seconds === undefined && i < 240; i++) {
    await new Promise((done) => real(done, i < 4 ? 150 : 5));
    await vi.advanceTimersByTimeAsync(250);
  }
  await vi.runAllTimersAsync();
  return { agreed: (await reading)?.numbers[0].value ?? null, seconds: seconds!, asked };
}

test("Gemini in good time: Groq is not asked a second question", async () => {
  const { agreed, seconds, asked } = await ask({ gemini: { after: 5, says: 1 }, groq: { after: 1, says: 2 } });
  expect(agreed).toBe(1);
  expect(seconds).toBeLessThan(7);
  expect(asked.map((a) => a.who)).toEqual([MAIN, "gemini"]);
});

test("Gemini late: the other Groq family is asked at 7 seconds and its answer counts", async () => {
  const { agreed, seconds, asked } = await ask({ gemini: { after: 19, says: 1 }, groq: { after: 1, says: 2 } });
  expect(agreed).toBe(2);
  expect(seconds).toBeLessThan(10);
  expect(asked.find((a) => a.who === OTHER)!.at).toBeGreaterThanOrEqual(7);
  expect(asked.filter((a) => a.who.startsWith("openai/"))).toHaveLength(1);
});

test("Gemini still counts when it answers first after all", async () => {
  expect(await ask({ gemini: { after: 8, says: 1 }, groq: { after: 5, says: 2 } })).toMatchObject({ agreed: 1 });
});

test("the first usable answer counts even when it agrees with nobody", async () => {
  expect(await ask({ gemini: { after: 19, says: 1 }, groq: { after: 1, says: 7 } })).toMatchObject({ agreed: null });
});

test("nobody answers: no agreement, so the message is held, and soon", async () => {
  const { agreed, seconds } = await ask({ gemini: { after: 1 }, groq: { after: 1 } });
  expect(agreed).toBeNull();
  expect(seconds).toBeLessThan(17);
});
