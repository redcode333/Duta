// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// Hedra's wallet is empty while our own daily cap is not. A ready-made message
// shows its saved run; anything a visitor wrote is held, and nobody gets it.
import actionRetrier from "@convex-dev/action-retrier/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import workflow from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { STEPS } from "../../convex/show";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");
const facts = { negations: [], numbers: [], money: [], dates: [], times: [], names: [], sentenceCount: 1 };
const asked: string[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  asked.length = 0;
  for (const key of ["HEDRA_API_KEY", "GEMINI_API_KEY", "GROQ_API_KEY"]) vi.stubEnv(key, "test");
  vi.stubEnv("HEDRA_DAILY_CAP_CENTS", "300");
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.includes("hedra")) return Response.json({ code: "INSUFFICIENT_BALANCE" }, { status: 402 });
    asked.push(url.includes("groq") ? "groq" : "gemini");
    return Response.json({ choices: [{ message: { content: JSON.stringify({ facts, translation: "x" }) } }] });
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

async function setUp() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  workflow.register(t);
  actionRetrier.register(t);
  const { demoCode } = await t.mutation(api.demo.createSession, { letter: "nanny" });
  const settled = () => t.finishAllScheduledFunctions(vi.runAllTimers);
  const inbox = () => t.query(api.demo.getInbox, { demoCode, side: "b" });
  return { t, demoCode, settled, inbox, look: async (messageId: Awaited<ReturnType<typeof send>>) => (await t.query(api.demo.getMessage, { demoCode, messageId }))! };
  function send() { return t.mutation(api.show.run, { demoCode, step: "send" }); }
}

for (const step of ["send", "break", "hour", "not", "answer"] as const) {
  test(`"${step}" shows its saved run`, async () => {
    const { t, demoCode, settled, look, inbox } = await setUp();
    const id = await t.mutation(api.show.run, { demoCode, step });
    expect((await look(id)).message.verdict).toBe("pending");
    await settled();
    const { message, renders, checks, stageTimes } = await look(id);
    const { saved } = STEPS[step];
    const arrives = step === "send" || step === "answer";
    expect(message).toMatchObject({ verdict: arrives ? "pass" : "fail", recordedOn: saved!.on });
    expect(message.senderNote).toBeUndefined();
    expect(renders).toMatchObject([{ translation: saved!.translation }]);
    expect(checks).toHaveLength(saved!.checks.length);
    expect(stageTimes).toEqual({});
    expect(await inbox()).toHaveLength(step === "send" ? 1 : 0);
  });
}

test("a visitor's own message is held, never replaced", async () => {
  const { t, demoCode, settled, look, inbox } = await setUp();
  const id = await t.mutation(api.demo.sendText, { demoCode, text: "The key is under the mat." });
  await settled();
  const { message, renders } = await look(id);
  expect(message).toMatchObject({ verdict: "fail", stage: "failed" });
  expect(message.recordedOn).toBeUndefined();
  expect(renders).toEqual([]);
  expect(await inbox()).toEqual([]);
});

test("both group messages show their saved runs, and only the Korean is held", async () => {
  const { t, settled } = await setUp();
  const secrets = ["asha", "rosa", "omar", "mei", "ravi", "minjun", "lucia"].map((n) => (n + "-".repeat(43)).slice(0, 43));
  await t.mutation(api.groups.createSample, { secrets });
  for (const [step, arrived] of [["all", 6], ["break", 5]] as const) {
    await t.mutation(api.show.tell, { secret: secrets[0], step });
    await settled();
    const { page } = await t.query(api.groupPosts.feed, { secret: secrets[0], paginationOpts: { numItems: 5, cursor: null } });
    expect(page[0].recordedOn).toBe("2026-12-25");
    expect(page[0].lines.filter((l) => l.state === "delivered")).toHaveLength(arrived);
    expect(page[0].lines.filter((l) => l.state === "held").map((l) => l.language)).toEqual(step === "break" ? ["ko"] : []);
  }
});

test("a live message someone already has is never replaced", async () => {
  const { t, demoCode, look } = await setUp();
  const id = await t.mutation(api.show.run, { demoCode, step: "send" });
  await t.run(async (ctx) => {
    const { toIds } = (await ctx.db.get("messages", id))!;
    await ctx.db.insert("renders", { messageId: id, toId: toIds[0], targetLang: "tl", translation: "live", backTranslation: "live", costCents: 0, deliveredAt: 1 });
  });
  expect(await t.mutation(internal.show.instead, { messageId: id })).toBe(false);
  expect((await look(id)).renders).toMatchObject([{ translation: "live" }]);
});
