// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// Who compares the words: Groq, or Gemini when Groq cannot.
import actionRetrier from "@convex-dev/action-retrier/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import { compareWords } from "./llm";
import schema from "./schema";
import { internal } from "./_generated/api";

const modules = import.meta.glob(["./**/*.{ts,js}", "!./**/*.test.ts"]);
const reply = JSON.stringify({ changes: [{ said: "Lock", cameBack: "Open", label: "opposite" }] });
const texts = { original: "Lock it.", back: "Open it.", sourceLang: "en" };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function ask(groq: number, gemini: number, geminiAllowed = true) {
  vi.stubEnv("GROQ_API_KEY", "test");
  vi.stubEnv("GEMINI_API_KEY", "test");
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    const who = url.includes("groq") ? "groq" : "gemini";
    asked.push(who);
    const status = who === "groq" ? groq : gemini;
    if (status !== 200) return new Response("no", { status });
    return Response.json({ choices: [{ message: { content: reply } }] });
  });
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  actionRetrier.register(t);
  const changes = await t.action(async (ctx) => compareWords(ctx, texts, geminiAllowed));
  return { changes, asked: [...new Set(asked)] };
}

test("Groq answers first", async () => {
  const { changes, asked } = await ask(200, 200);
  expect(changes?.[0].label).toBe("opposite");
  expect(asked).toEqual(["groq"]);
});

test("Gemini checks the words when Groq is down", async () => {
  const { changes, asked } = await ask(429, 200);
  expect(changes?.[0].label).toBe("opposite");
  expect(asked).toEqual(["groq", "gemini"]);
});

test("nothing checked means null, never an empty list", { timeout: 30_000 }, async () => {
  expect((await ask(429, 400)).changes).toBeNull();
});

test("Gemini does not check work it made itself", async () => {
  const { changes, asked } = await ask(429, 200, false);
  expect(changes).toBeNull();
  expect(asked).toEqual(["groq"]);
});
