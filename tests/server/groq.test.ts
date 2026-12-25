// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// Our daily Groq limit counts questions. A model that refuses because its own
// day is used up must not use up ours.
import rateLimiter from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import { internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");
const facts = { negations: [], numbers: [], money: [], dates: [], times: [], names: [], sentenceCount: 1 };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("moving on to the next model costs one call of the daily limit, not two", async () => {
  vi.stubEnv("GROQ_API_KEY", "test");
  vi.stubEnv("GROQ_DAILY_CAP_CALLS", "2");
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    const { model } = JSON.parse(init.body);
    asked.push(model);
    // The first model has used up its day.
    if (model === "openai/gpt-oss-120b") return new Response("used up", { status: 429 });
    return Response.json({ choices: [{ message: { content: JSON.stringify({ facts }) } }] });
  });
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  const messageId = await t.run(async (ctx) => {
    const spaceId = await ctx.db.insert("spaces", { kind: "family", name: "f", channel: "web", dailyVideoBudget: 0 });
    const fromId = await ctx.db.insert("members", {
      spaceId, name: "Ana", language: "en", role: "adult", mixedLanguages: false, city: "x", country: "y", voiceConsent: false,
    });
    return ctx.db.insert("messages", {
      spaceId, fromId, toIds: [fromId], transcript: "Hi.", sourceLang: "en", stage: "received", verdict: "pending", wantsVideo: false,
    });
  });
  const ask = () =>
    t.action(internal.llm.secondReading, { messageId, text: "Hi.", sourceLang: "en", glossary: [], today: "2026-12-23", first: facts });

  await ask();
  await ask();
  expect(asked.filter((model) => model === "openai/gpt-oss-20b")).toHaveLength(2);
});
