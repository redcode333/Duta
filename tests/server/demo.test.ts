// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// What anyone on the internet can do with the demo, and what stops them.
import actionRetrier from "@convex-dev/action-retrier/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import workflow from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");

beforeEach(() => {
  // The pipeline is started but never run: these tests are about the door.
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

const store = (t: ReturnType<typeof setUp>, blob: Blob) => t.run((ctx) => ctx.storage.store(blob));

test("a new session speaks English to the person picked, under a code nobody can guess", async () => {
  const t = setUp();
  const { demoCode } = await t.mutation(api.demo.createSession, { letter: "nanny" });
  const other = await t.mutation(api.demo.createSession, { letter: "nanny" });
  expect(demoCode).toMatch(/^[0-9a-f]{20}$/);
  expect(other.demoCode).not.toBe(demoCode);
  expect(await t.query(api.demo.getSession, { demoCode })).toEqual({
    a: { name: "You", language: "en" },
    b: { name: "Rosa", language: "tl" },
    phone: false,
    playing: null,
  });
});

test("anyone may write in their own language, to someone who speaks another", async () => {
  const t = setUp();
  const { demoCode } = await t.mutation(api.demo.createSession, { letter: "someone", mine: "ja", theirs: "pt" });
  expect(await t.query(api.demo.getSession, { demoCode })).toEqual({ a: { name: "You", language: "ja" }, b: { name: "", language: "pt" }, phone: false, playing: null });
  const out = await t.mutation(api.demo.sendText, { demoCode, text: "明日の9時に来てください。" });
  const back = await t.mutation(api.demo.sendText, { demoCode, side: "b", text: "Combinado." });
  expect((await t.query(api.demo.getMessage, { demoCode, messageId: out }))!.message.sourceLang).toBe("ja");
  expect((await t.query(api.demo.getMessage, { demoCode, messageId: back }))!.message.sourceLang).toBe("pt");
});

test("Rosa stays Tagalog whatever is asked, and two of one language are turned away", async () => {
  const t = setUp();
  const { demoCode } = await t.mutation(api.demo.createSession, { letter: "nanny", mine: "de", theirs: "fr" });
  expect(await t.query(api.demo.getSession, { demoCode })).toMatchObject({ a: { language: "de" }, b: { name: "Rosa", language: "tl" } });
  await expect(t.mutation(api.demo.createSession, { letter: "nanny", mine: "tl" })).rejects.toThrow(/two different/);
  await expect(t.mutation(api.demo.createSession, { letter: "someone", mine: "fr", theirs: "fr" })).rejects.toThrow(/two different/);
});

test("an unknown code shows nothing", async () => {
  expect(await setUp().query(api.demo.getSession, { demoCode: "nope" })).toBeNull();
});

test("only so many sessions can be opened in an hour", async () => {
  const t = setUp();
  for (let i = 0; i < 200; i++) await t.mutation(api.demo.createSession, { letter: "client" });
  await expect(t.mutation(api.demo.createSession, { letter: "client" })).rejects.toThrow(/busy/i);
});

test("either side can send text, each in their own language", async () => {
  const t = setUp();
  const { demoCode } = await t.mutation(api.demo.createSession, { letter: "client" });
  const out = await t.mutation(api.demo.sendText, { demoCode, text: "Hello." });
  const back = await t.mutation(api.demo.sendText, { demoCode, side: "b", text: "Hola." });
  expect((await t.query(api.demo.getMessage, { demoCode, messageId: out }))?.message.sourceLang).toBe("en");
  const reply = await t.query(api.demo.getMessage, { demoCode, messageId: back });
  expect(reply?.message.sourceLang).toBe("es");
  expect(reply?.stageTimes.received).toBeDefined();
});

test("nothing is sent once today's budget is nearly spent", async () => {
  const t = setUp();
  const { demoCode } = await t.mutation(api.demo.createSession, { letter: "client" });
  await t.mutation(internal.limits.reserve, { cents: 297 });
  await expect(t.mutation(api.demo.sendText, { demoCode, text: "Hi." })).rejects.toThrow(/budget/i);
});

test("a recording is sent, and its transcription is counted against the cap before it is made", async () => {
  const t = setUp();
  const { demoCode } = await t.mutation(api.demo.createSession, { letter: "crew" });
  expect(await t.mutation(api.demo.uploadUrl, { demoCode })).toMatch(/^https?:/);
  const storageId = await store(t, new Blob(["sound"], { type: "audio/webm" }));
  const messageId = await t.mutation(api.demo.sendAudio, { demoCode, side: "b", storageId });
  const sent = await t.query(api.demo.getMessage, { demoCode, messageId });
  expect(sent?.message).toMatchObject({ sourceLang: "ar", transcript: "", audioInStorageId: storageId });
  // Sending only looks at the budget: a write here would make sends at one instant fail.
  expect(await t.query(internal.limits.left, {})).toBeCloseTo(300);
  vi.stubEnv("ASSEMBLYAI_API_KEY", "key");
  const asked = vi.fn(async () => new Response("{}"));
  vi.stubGlobal("fetch", asked);
  await t.action(internal.assemblyai.submit, { messageId });
  expect(await t.query(internal.limits.left, {})).toBeCloseTo(297);
  // With too little left, AssemblyAI is never asked.
  await t.mutation(internal.limits.reserve, { cents: 295 });
  await expect(t.action(internal.assemblyai.submit, { messageId })).rejects.toThrow(/cap/i);
  expect(asked).toHaveBeenCalledTimes(1);
  vi.unstubAllGlobals();
});

test("a recording that is too big is refused", async () => {
  const t = setUp();
  const { demoCode } = await t.mutation(api.demo.createSession, { letter: "crew" });
  const storageId = await store(t, new Blob([new Uint8Array(1_000_001)], { type: "audio/webm" }));
  await expect(t.mutation(api.demo.sendAudio, { demoCode, side: "a", storageId })).rejects.toThrow(/too long/i);
});
