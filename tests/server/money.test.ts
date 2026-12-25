// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// The videos' own daily cap, and that held money comes back whenever Hedra
// certainly did not charge it. Hedra's answers are stubbed here: these failures
// cannot be asked for from the real service.
import actionRetrier from "@convex-dev/action-retrier/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import workflow from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("HEDRA_DAILY_CAP_CENTS", "300");
  vi.stubEnv("HEDRA_API_KEY", "test");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function setUp() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  workflow.register(t);
  actionRetrier.register(t);
  const ids = await t.run(async (ctx) => {
    const file = () => ctx.storage.store(new Blob(["x"]));
    const spaceId = await ctx.db.insert("spaces", { kind: "family", name: "f", channel: "web", dailyVideoBudget: 0 });
    const toId = await ctx.db.insert("members", {
      spaceId, name: "Rosa", language: "es", role: "adult", mixedLanguages: false, city: "x", country: "y",
      voiceConsent: false, photoStorageId: await file(),
    });
    const messageId = await ctx.db.insert("messages", {
      spaceId, fromId: toId, toIds: [toId], transcript: "Hi.", sourceLang: "en", stage: "received",
      verdict: "pass", wantsVideo: true,
    });
    const renderId = await ctx.db.insert("renders", {
      messageId, toId, targetLang: "es", translation: "Hola.", backTranslation: "Hi.",
      audioStorageId: await file(), deliveredAt: Date.now(), costCents: 0,
    });
    return { messageId, toId, renderId };
  });
  const left = () => t.query(internal.limits.left, {});
  const videoLeft = () => t.query(internal.limits.videoLeft, {});
  const render = () => t.run(async (ctx) => (await ctx.db.get("renders", ids.renderId))!);

  return { t, ...ids, left, videoLeft, render };
}

type Answer = [status: number, body: unknown] | "no answer";
// Answers by the first path fragment that fits the address.
function hedraSays(answers: Record<string, Answer>) {
  vi.stubGlobal("fetch", async (url: string) => {
    const [, answer] = Object.entries(answers).find(([path]) => String(url).includes(path))!;
    if (answer === "no answer") throw new Error("timed out");
    return new Response(JSON.stringify(answer[1]), { status: answer[0] });
  });
}
const UPLOADED: Answer = [201, { url: "https://files.test/a" }];
const PRICE: Answer = [200, { cost: 0.1 }];

test("videos have their own daily cap of 120 cents, inside the main one", async () => {
  const { t, renderId, left, videoLeft } = await setUp();
  const { jobId } = (await t.mutation(internal.video.claim, { renderId }))!;
  expect(await videoLeft()).toBe(120);
  expect(await t.mutation(internal.video.hold, { jobId, cents: 100 })).toBe(true);
  expect(await videoLeft()).toBeCloseTo(20);
  expect(await left()).toBeCloseTo(200);
  expect(await t.mutation(internal.video.hold, { jobId, cents: 21 })).toBe(false);
  expect(await left()).toBeCloseTo(200);
});

test("no video is held when the main cap cannot cover it", async () => {
  const { t, renderId, videoLeft } = await setUp();
  const { jobId } = (await t.mutation(internal.video.claim, { renderId }))!;
  await t.mutation(internal.limits.reserve, { cents: 295 });
  expect(await t.mutation(internal.video.hold, { jobId, cents: 10 })).toBe(false);
  expect(await videoLeft()).toBe(120);
});

test("with the video cap used up there is no video, and the voice stays", async () => {
  vi.stubEnv("HEDRA_VIDEO_DAILY_CAP_CENTS", "5");
  const { t, renderId, left, render } = await setUp();
  hedraSays({ "/files": UPLOADED, "/estimate": PRICE });
  await t.action(internal.hedra.startVideo, { renderId });
  expect((await render()).videoError).toBe("No more videos today.");
  expect((await render()).audioStorageId).toBeDefined();
  expect(await left()).toBe(300);
});

test.each([
  ["the upload fails", { "/files": [500, {}] }, 300, 120],
  ["the estimate fails", { "/files": UPLOADED, "/estimate": "no answer" }, 300, 120],
  ["Hedra refuses the job", { "/files": UPLOADED, "/estimate": PRICE, "/models/": [400, {}] }, 300, 120],
  // Unknown whether it was charged, so it stays held.
  ["the submit gets no answer", { "/files": UPLOADED, "/estimate": PRICE, "/models/": "no answer" }, 290, 110],
  ["the submit gets a server error", { "/files": UPLOADED, "/estimate": PRICE, "/models/": [502, {}] }, 290, 110],
] as [string, Record<string, Answer>, number, number][])("held video money when %s", async (_, answers, main, video) => {
  const { t, renderId, left, videoLeft, render } = await setUp();
  hedraSays(answers);
  await t.action(internal.hedra.startVideo, { renderId });
  expect((await render()).videoError).toBeDefined();
  expect(await left()).toBeCloseTo(main);
  expect(await videoLeft()).toBeCloseTo(video);
});

// A video job Hedra accepted, holding 10 cents.
async function running() {
  const made = await setUp();
  const { jobId } = (await made.t.mutation(internal.video.claim, { renderId: made.renderId }))!;
  await made.t.mutation(internal.video.hold, { jobId, cents: 10 });
  await made.t.mutation(internal.video.started, { jobId, hedraJobId: "job_v" });
  const collect = (tries?: number) => made.t.action(internal.hedra.collectVideo, { jobId, tries });
  return { ...made, jobId, collect };
}
const done = { status: "COMPLETED", cost: 0.08, outputs: [{ url: "https://files.test/out" }] };

test("a finished job that cannot be downloaded on the last try still returns what was not charged", async () => {
  const { collect, left, videoLeft, render } = await running();
  hedraSays({ "/jobs/": [200, done], "/out": [500, {}] });
  await collect(40);
  expect((await render()).videoError).toBeDefined();
  expect(await left()).toBeCloseTo(292);
  expect(await videoLeft()).toBeCloseTo(112);
});

test("a job that cannot be read on the last try stays held until Hedra says what it cost", async () => {
  const { collect, left, videoLeft, render } = await running();
  hedraSays({ "/jobs/": "no answer" });
  await collect(40);
  expect((await render()).videoError).toBeDefined();
  expect(await left()).toBeCloseTo(290);
  // The webhook arrives later: it failed and was never charged.
  hedraSays({ "/jobs/": [200, { status: "FAILED" }] });
  await collect();
  await collect();
  expect(await left()).toBeCloseTo(300);
  expect(await videoLeft()).toBeCloseTo(120);
});

test("a voice job that cannot be read still ends, and its hold is settled once known", async () => {
  const { t, messageId, toId, left } = await setUp();
  const held = await t.mutation(internal.limits.reserve, { cents: 5 });
  const draftId = await t.run((ctx) =>
    ctx.db.insert("voiceDrafts", {
      messageId, toId, targetLang: "es", translation: "Hola.", state: "locked", costCents: 0, hedraJobId: "job_a", held,
    }),
  );
  hedraSays({ "/jobs/": "no answer" });
  await t.action(internal.hedra.collectVoice, { draftId, tries: 6 });
  const draft = () => t.run(async (ctx) => (await ctx.db.get("voiceDrafts", draftId))!);
  expect((await draft()).error).toBeDefined();
  expect(await left()).toBeCloseTo(295);
  hedraSays({ "/jobs/": [200, { status: "FAILED" }] });
  await t.action(internal.hedra.collectVoice, { draftId });
  expect(await left()).toBeCloseTo(300);
});
