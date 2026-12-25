import { describe, expect, test } from "vitest";
import { parseBackTranslation, parseOriginalFacts, parseTranslation } from "../../convex/meaning/replies";

const facts = {
  negations: [{ action: "Come", negated: true }],
  numbers: [],
  money: [],
  dates: [{ value: "2026-12-24", negated: true }],
  times: [],
  names: [],
  sentenceCount: 1,
};
const translation = { translation: "No voy el 24." };
const original = { facts };
const back = { backTranslation: "I am not coming on the 24th.", backFacts: facts, youForm: "polite" };

describe("replies from the models", () => {
  test("reads a good translation", () => {
    expect(parseTranslation(JSON.stringify(translation))).toEqual(translation);
  });

  test("reads a reply wrapped in a code fence", () => {
    const fenced = "```json\n" + JSON.stringify(translation) + "\n```";
    expect(parseTranslation(fenced).translation).toBe("No voy el 24.");
  });

  test.each([
    ["not JSON", "Sure! Here you go."],
    ["no translation", JSON.stringify({ translation: "  " })],
  ])("rejects a translation that is %s", (_name, reply) => {
    expect(() => parseTranslation(reply)).toThrow();
  });

  const wrong = (changed: object) => JSON.stringify({ facts: { ...facts, ...changed } });

  test.each([
    ["no facts", JSON.stringify({})],
    ["a number written as text", wrong({ numbers: [{ value: "2", negated: false }] })],
    ["a missing list", wrong({ names: undefined })],
    ["a date that does not say if it is denied", wrong({ dates: [{ value: "friday" }] })],
    ["a negation without a verb", wrong({ negations: [{ negated: true }] })],
    ["money without a currency", wrong({ money: [{ amount: 5, negated: false }] })],
    ["no sentence count", wrong({ sentenceCount: null })],
  ])("rejects %s", (_name, reply) => {
    expect(() => parseOriginalFacts(reply)).toThrow();
  });

  test("reads facts sent without the wrapper, as the model sometimes does", () => {
    expect(parseOriginalFacts(JSON.stringify(facts))).toEqual(original);
  });

  test("drops extra fields the model added", () => {
    const reply = { facts: { ...facts, mood: "happy" }, comment: "ok" };
    expect(parseOriginalFacts(JSON.stringify(reply))).toEqual(original);
  });
});

describe("replies from the back-translator", () => {
  // The model reports which "you" it sees; code decides whether that is polite.
  test.each([
    ["polite", true],
    ["none", true],
    ["familiar", false],
    ["unsure", null],
  ])("reads a %s form as formal: %s", (youForm, formal) => {
    expect(parseBackTranslation(JSON.stringify({ ...back, youForm })).translationFormal).toBe(formal);
  });

  test("rejects a form it does not know", () => {
    expect(() => parseBackTranslation(JSON.stringify({ ...back, youForm: "casual-ish" }))).toThrow();
  });

  test("reads a good reply", () => {
    const { youForm: _form, ...rest } = back;
    expect(parseBackTranslation(JSON.stringify(back))).toEqual({ ...rest, translationFormal: true });
  });

  test("rejects a reply with no back-translation", () => {
    expect(() => parseBackTranslation(JSON.stringify({ backFacts: facts }))).toThrow();
  });
});
