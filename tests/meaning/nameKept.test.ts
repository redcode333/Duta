// A name the second reader did not list is still there if the words say so.
import { expect, test } from "vitest";
import { type Facts } from "../../convex/meaning/check";
import { judgeAttempt } from "../../convex/meaning/judge";

const none: Facts = { negations: [], numbers: [], money: [], dates: [], times: [], names: [], sentenceCount: 1 };
const name = (value: string, negated = false) => ({ value, negated });
const held = (originalText: string, names: Facts["names"], backTranslation: string, backNames: Facts["names"] = []) =>
  judgeAttempt({
    originalText, sourceLang: "en", backTranslation, today: "2026-12-24", space: "work", listenerRole: "adult",
    targetLang: "es", glossary: [], translation: "x", translationFormal: true,
    originalFacts: { ...none, names }, backFacts: { ...none, names: backNames }, wording: [], repaired: false,
  }).filter((r) => !r.passed).map((r) => r.rule);

test("a name still written in the back-translation is not missing", () => {
  expect(held("Meet me at North Gate.", [name("North Gate")], "Meet me at North Gate.")).toEqual([]);
});

test("a name that is gone, or changed, is still held", () => {
  expect(held("Meet me at North Gate.", [name("North Gate")], "Meet me at the gate.")).toEqual(["names"]);
  expect(held("Ana will drive.", [name("Ana")], "Anabel will drive.")).toEqual(["names"]);
});

test("where a name is denied, only the reading counts", () => {
  expect(held("Give it to Ravi, not Mei.", [name("Ravi"), name("Mei", true)], "Give it to Mei, not Ravi.")).toEqual(["names"]);
});
