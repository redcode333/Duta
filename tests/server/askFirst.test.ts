// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// A message its sender reads first: nothing leaves before their yes.
import actionRetrier from "@convex-dev/action-retrier/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import workflow from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { standIn } from "./standIns";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");
beforeEach(() => {
  vi.useFakeTimers();
  for (const key of ["HEDRA_API_KEY", "GEMINI_API_KEY", "GROQ_API_KEY"]) vi.stubEnv(key, "test");
  vi.stubEnv("HEDRA_DAILY_CAP_CENTS", "300");
  vi.stubGlobal("fetch", standIn);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

async function sent(text = "Grandma, I am coming home on Sunday.") {
  const t = convexTest(schema, modules);
  rateLimiter.register(t); workflow.register(t); actionRetrier.register(t);
  const settled = () => t.finishAllScheduledFunctions(vi.runAllTimers);
  const { demoCode } = await t.mutation(api.demo.createSession, { letter: "grandma" });
  const messageId = await t.mutation(api.demo.sendText, { demoCode, text, askFirst: true });
  await settled();
  const inbox = () => t.query(api.demo.getInbox, { demoCode, side: "b" });
  const look = async () => (await t.query(api.demo.getMessage, { demoCode, messageId }))!;
  const drafts = () => t.run((ctx) => ctx.db.query("voiceDrafts").collect());
  return { t, settled, demoCode, messageId, inbox, look, drafts };
}

test("it is checked and then waits: they have nothing, and its voice is locked", async () => {
  const { inbox, look, drafts } = await sent();
  const { message, renders, stageTimes } = await look();
  expect(message).toMatchObject({ verdict: "pass", stage: "awaitingSender" });
  expect(renders[0].translation).toBeTruthy();
  expect(renders[0].deliveredAt).toBeUndefined();
  expect(renders[0].audioUrl).toBeNull();
  expect(stageTimes.textDelivered).toBeUndefined();
  expect(await inbox()).toEqual([]);
  expect((await drafts()).map((d) => d.state)).toEqual(["locked"]);
});

test("yes delivers it once, however often it is tapped", async () => {
  const { t, settled, demoCode, messageId, inbox, look, drafts } = await sent();
  await t.mutation(api.demo.decide, { demoCode, messageId, send: true });
  const first = (await inbox())[0].deliveredAt;
  await t.mutation(api.demo.decide, { demoCode, messageId, send: true });
  await t.mutation(api.demo.decide, { demoCode, messageId, send: false });
  await settled();
  expect(await inbox()).toMatchObject([{ deliveredAt: first }]);
  expect((await look()).message.verdict).toBe("pass");
  expect((await drafts()).map((d) => d.state)).toEqual(["released"]);
});

test("no means it never arrives, and its voice is thrown away", async () => {
  const { t, settled, demoCode, messageId, inbox, look, drafts } = await sent();
  await t.mutation(api.demo.decide, { demoCode, messageId, send: false });
  await t.mutation(api.demo.decide, { demoCode, messageId, send: true });
  await settled();
  expect(await inbox()).toEqual([]);
  expect((await look()).message).toMatchObject({ verdict: "fail", stage: "withdrawn" });
  expect((await drafts()).map((d) => d.state)).toEqual(["discarded"]);
});

test("another conversation cannot say yes for it, and an ordinary message has nothing to decide", async () => {
  const { t, settled, demoCode, messageId } = await sent();
  const other = await t.mutation(api.demo.createSession, { letter: "client" });
  await expect(t.mutation(api.demo.decide, { demoCode: other.demoCode, messageId, send: true })).rejects.toThrow("no message waiting");
  const plain = await t.mutation(api.demo.sendText, { demoCode, text: "We sign on Thursday." });
  await settled();
  await expect(t.mutation(api.demo.decide, { demoCode, messageId: plain, send: false })).rejects.toThrow("no message waiting");
});

test("the screen beside the sender follows what the other phone plays", async () => {
  const { t, demoCode, messageId } = await sent();
  await t.mutation(api.show.playing, { demoCode, messageId, on: true, at: 1.5 });
  expect((await t.query(api.demo.getSession, { demoCode }))!.playing).toMatchObject({ messageId, on: true, at: 1.5 });
  const other = await t.mutation(api.demo.createSession, { letter: "client" });
  await t.mutation(api.show.playing, { demoCode: other.demoCode, messageId, on: true, at: 1 });
  expect((await t.query(api.demo.getSession, { demoCode: other.demoCode }))!.playing).toBeNull();
});
