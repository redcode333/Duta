// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// The guided demo: the real pipeline when there is budget, a labelled saved run
// when there is none, and never a wrong message on the second phone.
import actionRetrier from "@convex-dev/action-retrier/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import workflow from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { existsSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import five from "../../testdata/five-live-run.json";
import answered from "../../testdata/rosa-answer-run.json";
import tools from "../../src/tools/examples.json";
import saved from "../../src/app/examples.json";
import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { STEPS } from "../../convex/show";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

async function setUp(cents: string) {
  vi.stubEnv("HEDRA_DAILY_CAP_CENTS", cents);
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  workflow.register(t);
  actionRetrier.register(t);
  const { demoCode } = await t.mutation(api.demo.createSession, { letter: "nanny" });
  const look = async (step: "send" | "break" | "answer", recorded?: boolean) => {
    const messageId = await t.mutation(api.show.run, { demoCode, step, recorded });
    return (await t.query(api.demo.getMessage, { demoCode, messageId }))!;
  };
  return { t, demoCode, look, inbox: (side: "a" | "b") => t.query(api.demo.getInbox, { demoCode, side }) };
}

test("with budget, the steps go through the real pipeline", async () => {
  const { look, inbox } = await setUp("300");
  const sent = await look("send");
  expect(sent.message).toMatchObject({ transcript: STEPS.send.text, verdict: "pending", sourceLang: "en" });
  expect(sent.message.recordedOn).toBeUndefined();
  expect((await look("break")).message).toMatchObject({ planted: true, verdict: "pending" });
  expect((await look("answer")).message.sourceLang).toBe("tl");
  expect(await inbox("b")).toEqual([]);
});

test("without budget, a saved run is shown and says which day it is from", async () => {
  const { look, inbox } = await setUp("1");
  const sent = await look("send");
  expect(sent.message).toMatchObject({ verdict: "pass", recordedOn: "2026-12-24" });
  expect(await inbox("b")).toMatchObject([{ text: STEPS.send.saved!.translation, audioUrl: "/media/tools/rosa-wake.mp3" }]);
  const broken = await look("break");
  expect(broken.message).toMatchObject({ verdict: "fail", recordedOn: "2026-12-24", planted: true });
  // The broken one never reaches the second phone.
  expect(await inbox("b")).toHaveLength(1);
  expect((await look("answer")).message).toMatchObject({ verdict: "pass", recordedOn: "2026-12-25", sourceLang: "tl" });
  expect(await inbox("a")).toMatchObject([{ text: STEPS.answer.saved!.translation, recordedOn: "2026-12-25", audioUrl: "/media/tools/rosa-answer.mp3" }]);
});

test("a pair the saved runs were not made in is refused, not shown another's", async () => {
  const { t } = await setUp("1");
  const { demoCode } = await t.mutation(api.demo.createSession, { letter: "nanny", mine: "fr" });
  await expect(t.mutation(api.show.run, { demoCode, step: "answer" })).rejects.toThrow(/budget/);
});

test("the saved run can be asked for, and is not free to repeat for ever", async () => {
  const { look } = await setUp("300");
  expect((await look("send", true)).message.recordedOn).toBe("2026-12-24");
  await expect((async () => { for (let i = 0; i < 25; i++) await look("send", true); })()).rejects.toThrow(/wait/i);
});

test("the first screen learns that the phone has opened", async () => {
  const { t, demoCode } = await setUp("300");
  expect((await t.query(api.demo.getSession, { demoCode }))!.phone).toBe(false);
  await t.mutation(api.show.phoneHere, { demoCode });
  expect((await t.query(api.demo.getSession, { demoCode }))!.phone).toBe(true);
  await expect(t.mutation(api.show.phoneHere, { demoCode: "nope" })).rejects.toThrow(/unknown/i);
});

test("what is shown as saved is what was really saved", () => {
  const [wake] = saved;
  expect(STEPS.send.saved).toMatchObject({ on: wake.at, translation: wake.translation, back: wake.back });
  for (const c of STEPS.send.saved!.checks) expect(wake.checks).toContainEqual(c);
  const { tl } = tools.tabletBroken.languages;
  expect(STEPS.break).toMatchObject({ text: tools.tabletBroken.said, planted: tools.tabletBroken.planted.source });
  expect(STEPS.break.saved).toMatchObject({ on: tools.tabletBroken.at, translation: tl.translation, back: tl.back });
  expect(tl.failed).toContainEqual({ rule: "numbers", expected: "1, not 2", found: "2, not 1" });
  const [not] = five;
  expect(not).toMatchObject({ sent: "not", verdict: "fail" });
  expect(STEPS.not.saved).toMatchObject({ on: not.at.slice(0, 10), translation: not.translation, back: not.back });
  expect(not.failed).toContainEqual({ rule: "negation", expected: "open", found: "none" });
  expect(answered).toMatchObject({ verdict: "pass", text: STEPS.answer.text });
  expect(STEPS.answer.saved).toMatchObject({ on: answered.at.slice(0, 10), translation: answered.translation, back: answered.back });
  for (const c of STEPS.answer.saved!.checks) expect(answered.checks).toContainEqual(c);
  expect(existsSync(`public${STEPS.answer.saved!.audio}`)).toBe(true);
  expect(existsSync(`public${STEPS.send.saved!.audio}`)).toBe(true);
});
