// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// When a talking photo may be made, and that the voice never depends on it.
import actionRetrier from "@convex-dev/action-retrier/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import workflow from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");

beforeEach(() => {
  // Scheduled functions are recorded, never run: no service is called.
  vi.useFakeTimers();
  vi.stubEnv("HEDRA_DAILY_CAP_CENTS", "300");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

function setUp() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  workflow.register(t);
  actionRetrier.register(t);
  return t;
}
type T = ReturnType<typeof setUp>;

const store = (t: T, type: string, bytes = 100) =>
  t.run((ctx) => ctx.storage.store(new Blob([new Uint8Array(bytes)], { type })));

async function send(t: T, demoCode: string, consent: boolean | null) {
  const photo = consent === null ? undefined : { storageId: await store(t, "image/jpeg"), consent };
  return t.mutation(api.demo.sendText, { demoCode, text: "We sign on Thursday.", photo });
}

// A message as far as its locked audio: translated and voiced, not yet judged.
async function voiced(t: T, consent: boolean | null = true, demoCode?: string) {
  demoCode ??= (await t.mutation(api.demo.createSession, { letter: "client" })).demoCode;
  const messageId = await send(t, demoCode, consent);
  const toId = await t.run(async (ctx) => (await ctx.db.get("messages", messageId))!.toIds[0]);
  const draftId: Id<"voiceDrafts"> = await t.mutation(internal.voice.draft, {
    messageId, toId, targetLang: "es", translation: "Firmamos el jueves.",
  });
  const audioStorageId = await store(t, "audio/mpeg");
  await t.mutation(internal.voice.finished, { draftId, audioStorageId, costCents: 1 });
  return { demoCode, messageId, toId, draftId };
}

// The check passed: what pipeline.judge does for a passing attempt.
async function pass(t: T, at: Awaited<ReturnType<typeof voiced>>): Promise<Id<"renders">> {
  const renderId = await t.run((ctx) =>
    ctx.db.insert("renders", {
      messageId: at.messageId, toId: at.toId, targetLang: "es", translation: "Firmamos el jueves.",
      backTranslation: "We sign on Thursday.", deliveredAt: Date.now(), costCents: 0,
    }),
  );
  const { release } = await import("../../convex/voice");
  await t.run((ctx) => release(ctx, at.draftId, renderId));
  return renderId;
}

const videosScheduled = (t: T) =>
  t.run(async (ctx) =>
    (await ctx.db.system.query("_scheduled_functions").collect()).filter((f) => f.name.includes("startVideo")).length,
  );
const claim = (t: T, renderId: Id<"renders">) => t.mutation(internal.video.claim, { renderId });

test("no video before the check passes", async () => {
  const t = setUp();
  const at = await voiced(t);
  expect(await videosScheduled(t)).toBe(0);
  const renderId = await t.run((ctx) =>
    ctx.db.insert("renders", {
      messageId: at.messageId, toId: at.toId, targetLang: "es", translation: "Firmamos el jueves.",
      backTranslation: "We sign on Thursday.", audioStorageId: undefined, costCents: 0,
    }),
  );
  expect(await claim(t, renderId)).toBeNull();
});

test("a passed check with its audio starts one video", async () => {
  const t = setUp();
  const renderId = await pass(t, await voiced(t));
  expect(await videosScheduled(t)).toBe(1);
  expect(await claim(t, renderId)).toMatchObject({ resolution: "540p" });
  expect(await claim(t, renderId)).toBeNull();
});

test.each([["no tick", false], ["no photo", null]] as const)("no video without consent: %s", async (_, consent) => {
  const t = setUp();
  const at = await voiced(t, consent);
  const renderId = await pass(t, at);
  expect(await videosScheduled(t)).toBe(0);
  expect(await claim(t, renderId)).toBeNull();
  const found = await t.query(api.demo.getMessage, { demoCode: at.demoCode, messageId: at.messageId });
  expect(found!.message.wantsVideo).toBe(false);
  const sender = await t.run(async (ctx) => ctx.db.get("members", found!.message.fromId));
  expect(sender!.photoStorageId).toBeUndefined();
});

test("a photo of the wrong type or over 8 MB is refused", async () => {
  const t = setUp();
  const { demoCode } = await t.mutation(api.demo.createSession, { letter: "client" });
  const sendWith = (storageId: Id<"_storage">) =>
    t.mutation(api.demo.sendText, { demoCode, text: "Hi.", photo: { storageId, consent: true } });
  await expect(sendWith(await store(t, "image/gif"))).rejects.toThrow(/jpg, png or webp/i);
  await expect(sendWith(await store(t, "image/png", 8 * 1024 * 1024 + 1))).rejects.toThrow(/8 MB/);
});

test("voice is still delivered when the video fails, and the hold is returned", async () => {
  const t = setUp();
  const at = await voiced(t);
  const renderId = await pass(t, at);
  const job = (await claim(t, renderId))!;
  expect(await t.mutation(internal.video.hold, { jobId: job.jobId, cents: 20 })).toBe(true);
  await t.mutation(internal.video.started, { jobId: job.jobId, hedraJobId: "job_x" });
  await t.mutation(internal.video.finished, { jobId: job.jobId, costCents: 0, chargedCents: 0, error: "video job FAILED" });
  const inbox = await t.query(api.demo.getInbox, { demoCode: at.demoCode, side: "b" });
  expect(inbox[0]).toMatchObject({ text: "Firmamos el jueves.", videoUrl: null, makingVideo: false });
  expect(inbox[0].audioUrl).toMatch(/^https?:/);
  expect(await t.query(internal.limits.left, {})).toBeCloseTo(300);
});

test("a finished video reaches the phone with its cost, time and original words", async () => {
  const t = setUp();
  const at = await voiced(t);
  const job = (await claim(t, await pass(t, at)))!;
  vi.advanceTimersByTime(45_000);
  const videoStorageId = await store(t, "video/mp4");
  await t.mutation(internal.video.finished, { jobId: job.jobId, videoStorageId, costCents: 7.5 });
  const [letter] = await t.query(api.demo.getInbox, { demoCode: at.demoCode, side: "b" });
  expect(letter).toMatchObject({ original: "We sign on Thursday.", words: null });
  expect(letter.videoUrl).toMatch(/^https?:/);
  const found = await t.query(api.demo.getMessage, { demoCode: at.demoCode, messageId: at.messageId });
  expect(found!.renders[0]).toMatchObject({ videoCents: 7.5, videoMs: 45_000 });
});

test("a session gets 3 videos, then voice only", async () => {
  const t = setUp();
  let demoCode: string | undefined;
  for (let i = 0; i < 4; i++) {
    const at = await voiced(t, true, demoCode);
    demoCode = at.demoCode;
    const renderId = await pass(t, at);
    const job = await claim(t, renderId);
    if (i < 3) expect(job).not.toBeNull();
    else {
      expect(job).toBeNull();
      const render = await t.run((ctx) => ctx.db.get("renders", renderId));
      expect(render!.videoError).toMatch(/3 videos/);
      expect(render!.audioStorageId).toBeDefined();
    }
  }
});
