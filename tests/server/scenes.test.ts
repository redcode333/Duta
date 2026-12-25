// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// The three scenes the app opens with, all the way through the real pipeline
// and the real check. Only the models are stand-ins.
import actionRetrier from "@convex-dev/action-retrier/test";
import rateLimiter from "@convex-dev/rate-limiter/test";
import workflow from "@convex-dev/workflow/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../../convex/_generated/api";
import kept from "../../convex/lib/sceneSaved.json";
import schema from "../../convex/schema";
import { CREW, STEPS } from "../../convex/show";
import { offerFor, PAIR_SCENES } from "../../src/shared/scenes";
import { toWav } from "../../src/shared/clip";
import { standIn } from "./standIns";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");
beforeEach(() => {
  vi.useFakeTimers();
  for (const key of ["HEDRA_API_KEY", "GEMINI_API_KEY", "GROQ_API_KEY"]) vi.stubEnv(key, "test");
  vi.stubEnv("HEDRA_DAILY_CAP_CENTS", "300");
  vi.stubGlobal("fetch", standIn);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

function setUp() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  workflow.register(t);
  actionRetrier.register(t);
  return { t, settled: () => t.finishAllScheduledFunctions(vi.runAllTimers) };
}

for (const scene of PAIR_SCENES) {
  test(`${scene.name}: it arrives in their language, the answer comes back in yours, and the mistake is held`, async () => {
    const { t, settled } = setUp();
    const { demoCode } = await t.mutation(api.demo.createSession, { letter: scene.letter });
    const session = (await t.query(api.demo.getSession, { demoCode }))!;
    expect(session.b).toEqual({ name: scene.name, language: scene.code });
    const inbox = (side: "a" | "b") => t.query(api.demo.getInbox, { demoCode, side });

    await t.mutation(api.show.run, { demoCode, step: scene.steps.say });
    await settled();
    const [arrived] = await inbox("b");
    expect(arrived.original).toBe(scene.say.en);
    // The phone offers the answer that belongs to this message.
    expect(offerFor(arrived.original, scene.code)).toBe(scene);

    await t.mutation(api.show.run, { demoCode, step: scene.steps.answer });
    await settled();
    expect(await inbox("a")).toMatchObject([{ original: scene.answer.text }]);

    const wrong = await t.mutation(api.show.run, { demoCode, step: scene.steps.wrong });
    await settled();
    expect((await t.query(api.demo.getMessage, { demoCode, messageId: wrong }))!.message).toMatchObject({ verdict: "fail", planted: true });
    expect(await inbox("b")).toHaveLength(1);
  });

  test(`${scene.name}: the words on the screen are the ones the server sends`, () => {
    expect(STEPS[scene.steps.say].text).toBe(scene.say.en);
    expect(STEPS[scene.steps.answer].text).toBe(scene.answer.text);
    expect(STEPS[scene.steps.wrong].text).toBe(scene.wrong.text);
    for (const step of Object.values(scene.steps)) expect(STEPS[step].them).toBe(scene.code);
    expect(new Set(Object.values(scene.say)).size).toBe(11);
  });
}

test("the team: six juniors, one language held on purpose, and answers only the lead reads", async () => {
  const { t, settled } = setUp();
  const secrets = ["maya", "yuki", "diego", "priya", "lea", "joon", "bruno"].map((n) => (n + "-".repeat(43)).slice(0, 43));
  await t.mutation(api.groups.createSample, { secrets, kind: "office" });
  const feed = async (secret: string) => (await t.query(api.groupPosts.feed, { secret, paginationOpts: { numItems: 9, cursor: null } })).page;
  const me = (await t.query(api.groups.me, { secret: secrets[0] }))!;
  expect(me).toMatchObject({ name: "Launch team", people: 7, me: { nickname: "Maya", language: "en" } });

  const post = await t.mutation(api.show.tell, { secret: secrets[0], step: "office" });
  await settled();
  expect((await feed(secrets[0]))[0]).toMatchObject({ text: CREW.office.text, state: "done" });
  expect((await feed(secrets[1]))[0].text).toContain("午後4時");

  await t.mutation(api.groupPosts.send, { secret: secrets[1], text: "わかりました。スライドを持っていきます。", to: { kind: "people", people: [me.me!.id] }, replyTo: post });
  await settled();
  expect((await feed(secrets[0]))[0]).toMatchObject({ mine: false, text: "Understood. I’ll bring the slides.", from: { nickname: "Yuki" } });
  expect(await feed(secrets[2])).toHaveLength(1);

  // To one person only: nobody else has it, and nobody is told that it exists.
  const people = (await t.query(api.groups.people, { secret: secrets[0], paginationOpts: { numItems: 9, cursor: null } })).page;
  const before = await Promise.all(secrets.slice(1).map(async (s) => (await feed(s)).length));
  await t.mutation(api.groupPosts.send, { secret: secrets[0], text: "Your promotion is approved. Please keep it between us.", to: { kind: "people", people: [people.find((p) => p.nickname === "Priya")!.id] } });
  await settled();
  const after = await Promise.all(secrets.slice(1).map(async (s) => (await feed(s)).length));
  expect(after.map((n, i) => n - before[i])).toEqual([0, 0, 1, 0, 0, 0]);
  expect((await feed(secrets[3]))[0]).toMatchObject({ private: true, with: [], text: expect.stringContaining("प्रमोशन") });

  await t.mutation(api.show.tell, { secret: secrets[0], step: "officeBreak" });
  await settled();
  const [broken] = await feed(secrets[0]);
  expect(broken.lines.filter((l) => l.state === "held").map((l) => l.language)).toEqual(["ja"]);
  expect(broken.lines.filter((l) => l.state === "delivered")).toHaveLength(5);
});

test("someone who knows more than one language may use any of them", async () => {
  const { t, settled } = setUp();
  const { demoCode } = await t.mutation(api.demo.createSession, { letter: "landlord" });
  const send = async (text: string) => {
    const messageId = await t.mutation(api.demo.sendText, { demoCode, text });
    return async () => (await t.query(api.demo.getMessage, { demoCode, messageId }))!;
  };
  // Chosen: English. Typed: the landlord's own German. It arrives as it was said.
  const german = await send("Ja, der Techniker kommt am Freitag um 15 Uhr.");
  await settled();
  expect(await german()).toMatchObject({ message: { sourceLang: "de", verdict: "pass" }, checks: [], renders: [{ targetLang: "de", translation: "Ja, der Techniker kommt am Freitag um 15 Uhr." }] });
  // Typed: a third language. It is translated from that one.
  expect(await (await send("Mañana no puedo ir a la oficina, voy el lunes."))()).toMatchObject({ message: { sourceLang: "es" } });
});

test("a saved run is only ever one that went as the scene says", () => {
  for (const [step, run] of Object.entries(kept as Record<string, { on: string; checks: { passed: boolean }[] }>)) {
    expect(run.on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(run.checks.every((c) => c.passed)).toBe(!STEPS[step as keyof typeof STEPS].planted);
  }
});

test("thirty seconds from a video fit under the server's limit, and are a real wav", async () => {
  const wav = toWav(new Float32Array(30 * 16_000).fill(0.5));
  expect(wav.size).toBeLessThan(1_000_000);
  const bytes = new DataView(await wav.arrayBuffer());
  expect([bytes.getUint32(0), bytes.getUint32(8), bytes.getUint32(24, true), bytes.getInt16(44, true)]).toEqual([0x52494646, 0x57415645, 16_000, 16383]);
});
