import { describe, expect, test } from "vitest";
import { parseBackTranslation, parseTranslation } from "./replies";

const facts = {
  negations: [{ action: "Come", negated: true }],
  numbers: [],
  money: [],
  dates: ["2026-12-24"],
  times: [],
  names: [],
  sentenceCount: 1,
};
const translation = { translation: "No voy el 24.", originalFacts: facts, translationFormal: true };
const back = { backTranslation: "I am not coming on the 24th.", backFacts: facts };

describe("replies from the translator", () => {
  test("reads a good reply", () => {
    expect(parseTranslation(JSON.stringify(translation))).toEqual(translation);
  });

  test("reads a reply wrapped in a code fence", () => {
    const fenced = "```json\n" + JSON.stringify(translation) + "\n```";
    expect(parseTranslation(fenced).translation).toBe("No voy el 24.");
  });

  test.each([
    ["not JSON", "Sure! Here you go."],
    ["no translation", JSON.stringify({ ...translation, translation: "  " })],
    ["no facts", JSON.stringify({ translation: "hola", translationFormal: null })],
    ["formality that is not a yes or no", JSON.stringify({ ...translation, translationFormal: "yes" })],
    ["a number written as text", JSON.stringify({ ...translation, originalFacts: { ...facts, numbers: ["2"] } })],
    ["a missing list", JSON.stringify({ ...translation, originalFacts: { ...facts, names: undefined } })],
    ["a negation without a verb", JSON.stringify({ ...translation, originalFacts: { ...facts, negations: [{ negated: true }] } })],
    ["money without a currency", JSON.stringify({ ...translation, originalFacts: { ...facts, money: [{ amount: 5 }] } })],
    ["no sentence count", JSON.stringify({ ...translation, originalFacts: { ...facts, sentenceCount: null } })],
  ])("rejects %s", (_name, reply) => {
    expect(() => parseTranslation(reply)).toThrow();
  });

  test("drops extra fields the model added", () => {
    const reply = { ...translation, originalFacts: { ...facts, mood: "happy" }, comment: "ok" };
    expect(parseTranslation(JSON.stringify(reply))).toEqual(translation);
  });
});

describe("replies from the back-translator", () => {
  test("reads a good reply", () => {
    expect(parseBackTranslation(JSON.stringify(back))).toEqual(back);
  });

  test("rejects a reply with no back-translation", () => {
    expect(() => parseBackTranslation(JSON.stringify({ backFacts: facts }))).toThrow();
  });
});
