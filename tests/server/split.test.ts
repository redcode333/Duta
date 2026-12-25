// @vitest-environment edge-runtime
/// <reference types="vite/client" />
// The three model calls are kept apart, and audio stays locked until the check
// passes.
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { backTranslatorMessages, originalFactsMessages, translatorMessages } from "../../convex/meaning/prompts";
import { parseBackTranslation, parseOriginalFacts, parseTranslation } from "../../convex/meaning/replies";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.{ts,js}");

const facts = {
  negations: [],
  numbers: [],
  money: [],
  dates: [],
  times: [],
  names: [],
  sentenceCount: 1,
};

describe("three separate calls", () => {
  const translator = translatorMessages({
    text: "Dinner is ready.",
    sourceLang: "en",
    targetLang: "es",
    listenerRole: "elder",
    glossary: [],
  });

  test("the translator is asked for a translation and nothing that judges it", () => {
    expect(translator[0].content).not.toMatch(/originalFacts|translationFormal|"negations"/);
    expect(parseTranslation('{"translation":"La cena está lista."}')).toEqual({
      translation: "La cena está lista.",
    });
  });

  test("the facts of the original come from their own call, which sees no translation", () => {
    const [system, user] = originalFactsMessages({ text: "Dinner is ready.", sourceLang: "en" });
    expect(system.content).toContain('"negations"');
    expect(user.content).toBe("Dinner is ready.");
    expect(parseOriginalFacts(JSON.stringify({ facts }))).toEqual({ facts });
  });

  test("the back-translator judges politeness and never sees the original", () => {
    const messages = backTranslatorMessages({ translation: "La cena está lista.", sourceLang: "en", targetLang: "es" });
    expect(messages[0].content).toContain('"youForm"');
    expect(JSON.stringify(messages)).not.toContain("Dinner is ready");
    const reply = { backTranslation: "Dinner is ready.", backFacts: facts, youForm: "none" };
    expect(parseBackTranslation(JSON.stringify(reply)).translationFormal).toBe(true);
    expect(() => parseBackTranslation(JSON.stringify({ ...reply, youForm: "yes" }))).toThrow();
  });
});

async function setUp() {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const spaceId = await ctx.db.insert("spaces", { kind: "family", name: "f", channel: "web", dailyVideoBudget: 0 });
    const person = { spaceId, mixedLanguages: false, city: "x", country: "y", voiceConsent: false };
    const fromId = await ctx.db.insert("members", { ...person, name: "Ana", language: "en", role: "adult" });
    const toId = await ctx.db.insert("members", { ...person, name: "Rosa", language: "es", role: "adult" });
    await ctx.db.insert("sessions", { demoCode: "d", sideA: fromId, sideB: toId });
    const messageId = await ctx.db.insert("messages", {
      spaceId,
      fromId,
      toIds: [toId],
      transcript: "Dinner is ready.",
      sourceLang: "en",
      stage: "received",
      verdict: "pending",
      wantsVideo: false,
      demoCode: "d",
    });
    return { messageId, toId };
  });

  const draft = (translation = "La cena está lista.") =>
    t.mutation(internal.voice.draft, { ...ids, translation, targetLang: "es" });
  const audioArrives = async (draftId: Id<"voiceDrafts">) => {
    const audioStorageId = await t.run((ctx) => ctx.storage.store(new Blob(["sound"])));
    await t.mutation(internal.voice.finished, { draftId, audioStorageId, costCents: 1 });
    return audioStorageId;
  };
  const judge = (draftId: Id<"voiceDrafts">, backTranslation = "Dinner is ready.", more: object = {}) =>
    t.mutation(internal.pipeline.judge, {
      ...ids,
      draftId,
      targetLang: "es",
      translation: "La cena está lista.",
      translationFormal: true,
      originalFacts: facts,
      backTranslation,
      backFacts: facts,
      wording: [],
      repaired: false,
      mayReread: false,
      costCents: 0,
      ...more,
    });
  const stored = (id: Id<"_storage">) => t.run((ctx) => ctx.storage.getUrl(id));
  const seen = async () => {
    const state = await t.query(api.demo.getMessage, { demoCode: "d", messageId: ids.messageId });
    const inbox = await t.query(api.demo.getInbox, { demoCode: "d", side: "b" });
    return { state: state!, inbox, all: JSON.stringify([state, inbox]) };
  };
  return { t, draft, audioArrives, judge, stored, seen };
}

describe("audio is locked until the check passes", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  test("nothing can read audio that arrives before the verdict", async () => {
    const { draft, audioArrives, seen } = await setUp();
    const audio = await audioArrives(await draft());
    const { state, inbox, all } = await seen();
    expect(state.renders).toEqual([]);
    expect(inbox).toEqual([]);
    expect(all).not.toContain(audio);
  });

  test("a pass releases the audio together with the text", async () => {
    const { draft, audioArrives, judge, seen } = await setUp();
    const draftId = await draft();
    await audioArrives(draftId);
    expect((await judge(draftId)).failures).toEqual([]);
    const { inbox } = await seen();
    expect(inbox[0].text).toBe("La cena está lista.");
    expect(inbox[0].audioUrl).toBeTruthy();
  });

  test("audio arriving after a pass is attached then", async () => {
    const { draft, audioArrives, judge, seen } = await setUp();
    const draftId = await draft();
    await judge(draftId);
    expect((await seen()).inbox[0].audioUrl).toBeNull();
    await audioArrives(draftId);
    expect((await seen()).inbox[0].audioUrl).toBeTruthy();
  });

  test("a failed check deletes the audio", async () => {
    const { draft, audioArrives, judge, stored, seen } = await setUp();
    const draftId = await draft();
    const audio = await audioArrives(draftId);
    expect((await judge(draftId, "La cena está lista.")).failures.map((f) => f.rule)).toEqual(["language"]);
    expect(await stored(audio)).toBeNull();
    const { state, inbox } = await seen();
    expect(state.renders[0].audioUrl).toBeNull();
    expect(inbox).toEqual([]);
  });

  test("audio that arrives after a failed check is thrown away", async () => {
    const { draft, audioArrives, judge, stored } = await setUp();
    const draftId = await draft();
    await judge(draftId, "La cena está lista.");
    expect(await stored(await audioArrives(draftId))).toBeNull();
  });

  test("a message whose words could not be checked is held", async () => {
    const { draft, judge, seen } = await setUp();
    const { failures } = await judge(await draft(), undefined, { wording: null });
    expect(failures.map((f) => f.rule)).toEqual(["wording"]);
    const { state, inbox } = await seen();
    expect(inbox).toEqual([]);
    expect(state.checks.find((c) => c.rule === "wording")).toMatchObject({ passed: false, notChecked: true });
  });

  test("a fact failure is read again before anything is saved or deleted", async () => {
    const { draft, audioArrives, judge, stored, seen } = await setUp();
    const draftId = await draft();
    const audio = await audioArrives(draftId);
    const backFacts = { ...facts, numbers: [{ value: 5, negated: false }] };
    expect(await judge(draftId, undefined, { backFacts, mayReread: true })).toMatchObject({ reread: true });
    expect((await seen()).state.renders).toEqual([]);
    expect(await stored(audio)).toBeTruthy();
  });

  test("a failure that a second reading cannot change is judged at once", async () => {
    const { draft, judge } = await setUp();
    const outcome = await judge(await draft(), "La cena está lista.", { mayReread: true });
    expect(outcome).toMatchObject({ reread: false });
    expect(outcome.failures.map((f) => f.rule)).toEqual(["language"]);
  });

  test("an original that no two readers agree on is blocked", async () => {
    const { draft, judge, seen } = await setUp();
    const outcome = await judge(await draft(), undefined, { unreadable: true });
    expect(outcome.failures.map((f) => f.rule)).toEqual(["reading"]);
    expect((await seen()).inbox).toEqual([]);
  });

  test("a repaired translation throws away the earlier audio", async () => {
    const { draft, audioArrives, judge, stored, seen } = await setUp();
    const first = await draft("La cena esta.");
    const firstAudio = await audioArrives(first);
    const second = await draft();
    expect(await stored(firstAudio)).toBeNull();
    const secondAudio = await audioArrives(second);
    await judge(second);
    expect(await stored(secondAudio)).toBeTruthy();
    expect((await seen()).state.renders[0].audioStorageId).toBe(secondAudio);
  });
});
