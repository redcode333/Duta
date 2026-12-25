// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// A demo session's files go a day after its last message, and so do uploads
// nothing was ever made of.
import actionRetrier from "@convex-dev/action-retrier/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import workflow from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import crons from "../../convex/crons";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");
const HOUR = 3_600_000;

beforeEach(() => {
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
  const store = (type: string) => t.run((ctx) => ctx.storage.store(new Blob(["x"], { type })));
  const exists = (id: Id<"_storage">) => t.run(async (ctx) => (await ctx.db.system.get("_storage", id)) !== null);
  // Only the cleanup itself is run; the pipeline stays unstarted.
  const sweep = async () => {
    await t.mutation(internal.cleanup.run, {});
    for (let i = 0; i < 20; i++) {
      vi.advanceTimersByTime(1);
      await t.finishInProgressScheduledFunctions();
    }
  };
  return { t, store, exists, sweep };
}

// A session with a photo message, its voice, its video and a recorded reply.
async function talk(at: ReturnType<typeof setUp>) {
  const { t, store } = at;
  const { demoCode } = await t.mutation(api.demo.createSession, { letter: "client" });
  const photo = await store("image/jpeg");
  const messageId = await t.mutation(api.demo.sendText, {
    demoCode, text: "Hi.", photo: { storageId: photo, consent: true },
  });
  const recording = await store("audio/webm");
  const replyId = await t.mutation(api.demo.sendAudio, { demoCode, side: "b", storageId: recording });
  const voice = await store("audio/mpeg");
  const video = await store("video/mp4");
  await t.run(async (ctx) => {
    const toId = (await ctx.db.get("messages", messageId))!.toIds[0];
    await ctx.db.insert("renders", {
      messageId, toId, targetLang: "es", translation: "Hola.", backTranslation: "Hi.",
      audioStorageId: voice, videoStorageId: video, deliveredAt: Date.now(), costCents: 0,
    });
    await ctx.db.insert("voiceDrafts", {
      messageId, toId, targetLang: "es", translation: "Hola.", state: "released", audioStorageId: voice, costCents: 0,
    });
  });
  return { demoCode, messageId, replyId, files: [photo, recording, voice, video] };
}

test("a session's files are deleted a day after its last message, and the fields cleared", async () => {
  const at = setUp();
  const { demoCode, messageId, replyId, files } = await talk(at);
  vi.advanceTimersByTime(23 * HOUR);
  await at.sweep();
  for (const file of files) expect(await at.exists(file)).toBe(true);

  vi.advanceTimersByTime(2 * HOUR);
  await at.sweep();
  for (const file of files) expect(await at.exists(file)).toBe(false);
  const sent = (await at.t.query(api.demo.getMessage, { demoCode, messageId }))!;
  expect(sent.renders[0]).toMatchObject({ audioUrl: null, videoUrl: null, translation: "Hola." });
  expect(sent.message).toMatchObject({ wantsVideo: false });
  expect(sent.message.photoStorageId).toBeUndefined();
  const reply = (await at.t.query(api.demo.getMessage, { demoCode, messageId: replyId }))!;
  expect(reply.message.audioInStorageId).toBeUndefined();
  const left = await at.t.run(async (ctx) => ({
    member: await ctx.db.get("members", sent.message.fromId),
    draft: await ctx.db.query("voiceDrafts").first(),
  }));
  expect(left.member!.photoStorageId).toBeUndefined();
  expect(left.draft!.audioStorageId).toBeUndefined();
});

test("a new message gives the whole session another day", async () => {
  const at = setUp();
  const { demoCode, files } = await talk(at);
  vi.advanceTimersByTime(20 * HOUR);
  await at.t.mutation(api.demo.sendText, { demoCode, text: "Still here." });
  vi.advanceTimersByTime(20 * HOUR);
  await at.sweep();
  for (const file of files) expect(await at.exists(file)).toBe(true);
});

test("an upload nothing was made of is deleted after a day", async () => {
  const at = setUp();
  const orphan = await at.store("image/jpeg");
  vi.advanceTimersByTime(23 * HOUR);
  await at.sweep();
  expect(await at.exists(orphan)).toBe(true);
  vi.advanceTimersByTime(2 * HOUR);
  await at.sweep();
  expect(await at.exists(orphan)).toBe(false);
});

test("many sessions and uploads are worked through in batches", async () => {
  const at = setUp();
  const talks = [];
  for (let i = 0; i < 8; i++) talks.push(await talk(at));
  const orphans = [];
  for (let i = 0; i < 60; i++) orphans.push(await at.store("audio/webm"));
  vi.advanceTimersByTime(25 * HOUR);
  await at.sweep();
  for (const file of [...talks.flatMap((x) => x.files), ...orphans]) expect(await at.exists(file)).toBe(false);
});

test("sessions from before the cleanup get a date from their last message", async () => {
  const at = setUp();
  const { files } = await talk(at);
  await at.t.run(async (ctx) => {
    const session = (await ctx.db.query("sessions").first())!;
    await ctx.db.patch("sessions", session._id, { expiresAt: undefined });
  });
  await at.t.mutation(internal.cleanup.backfill, {});
  vi.advanceTimersByTime(25 * HOUR);
  await at.sweep();
  for (const file of files) expect(await at.exists(file)).toBe(false);
});

test("the cleanup runs on a cron", () => {
  expect(Object.values(crons.crons).map((c) => c.name)).toContain("cleanup:run");
});
