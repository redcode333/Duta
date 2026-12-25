// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// Who compares the words: a third model on Hedra, then Groq, then Gemini.
import actionRetrier from "@convex-dev/action-retrier/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import { compareWords } from "../../convex/llm";
import schema from "../../convex/schema";
import { internal } from "../../convex/_generated/api";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");
const reply = JSON.stringify({ changes: [{ said: "Lock", cameBack: "Open", label: "opposite" }] });
const texts = { original: "Lock it.", back: "Open it.", sourceLang: "en" };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function ask(status: Partial<Record<"hedra" | "groq" | "gemini", number>>, geminiAllowed = true) {
  vi.stubEnv("HEDRA_API_KEY", "test");
  vi.stubEnv("HEDRA_DAILY_CAP_CENTS", "300");
  vi.stubEnv("GROQ_API_KEY", "test");
  vi.stubEnv("GEMINI_API_KEY", "test");
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    const who = url.includes("hedra") ? "hedra" : url.includes("groq") ? "groq" : "gemini";
    asked.push(who);
    if ((status[who] ?? 200) !== 200) return new Response("no", { status: status[who] });
    return Response.json({ choices: [{ message: { content: reply } }], usage: { prompt_tokens: 500, completion_tokens: 100 } });
  });
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  actionRetrier.register(t);
  const result = await t.action(async (ctx) => compareWords(ctx, texts, geminiAllowed));
  const left = await t.query(internal.limits.left, {});
  return { ...result, asked: [...new Set(asked)], spent: 300 - left };
}

test("the third model on Hedra is asked first, and its cost is counted", async () => {
  const { changes, asked, costCents, spent } = await ask({});
  expect(changes?.[0].label).toBe("opposite");
  expect(asked).toEqual(["hedra"]);
  expect(costCents).toBeCloseTo(0.015);
  expect(spent).toBeCloseTo(0.015);
});

test("Groq is the first backup", async () => {
  expect((await ask({ hedra: 500 })).asked).toEqual(["hedra", "groq"]);
});

test("Gemini is the second backup", async () => {
  const { changes, asked } = await ask({ hedra: 500, groq: 429 });
  expect(changes?.[0].label).toBe("opposite");
  expect(asked).toEqual(["hedra", "groq", "gemini"]);
});

test("nothing checked means null, never an empty list", { timeout: 30_000 }, async () => {
  expect((await ask({ hedra: 500, groq: 429, gemini: 400 })).changes).toBeNull();
});

test("Gemini does not check work it made itself", async () => {
  const { changes, asked } = await ask({ hedra: 500, groq: 429 }, false);
  expect(changes).toBeNull();
  expect(asked).toEqual(["hedra", "groq"]);
});

test("a daily limit of zero means no calls at all", async () => {
  vi.stubEnv("GROQ_DAILY_CAP_CALLS", "0");
  vi.stubEnv("GEMINI_DAILY_CAP_CALLS", "0");
  expect((await ask({ hedra: 500 })).asked).toEqual(["hedra"]);
}, 30_000);
