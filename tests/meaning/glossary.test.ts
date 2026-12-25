import { describe, expect, test } from "vitest";
import { check, type Context, type Facts } from "../../convex/meaning/check";
import { withGlossary } from "../../convex/meaning/glossary";

const facts: Facts = {
  negations: [],
  numbers: [],
  money: [],
  dates: [],
  times: [],
  names: [],
  sentenceCount: 1,
};

const glossary = [{ term: "Bunso", keepAs: "Bunso" }];
const context: Context = {
  space: "family",
  listenerRole: "child",
  targetLang: "es",
  sourceLang: "en",
  backTranslation: "Okay.",
  glossary,
  translationFormal: true,
  originalText: "Okay.",
  wording: [],
};

function verdict(originalText: string, translation: string, names: string[] = [], terms = glossary) {
  const both = withGlossary({
    originalText,
    translation,
    glossary: terms,
    original: { ...facts, names: names.map((value) => ({ value, negated: false })) },
    back: { ...facts, names: names.map((value) => ({ value, negated: false })) },
  });
  return check(both.original, both.back, { ...context, glossary: terms }).verdict;
}

describe("glossary words are checked in the translation itself", () => {
  test("passes when the word is in the translation", () => {
    expect(verdict("Bunso, eat now.", "Bunso, come ya.")).toBe("pass");
  });

  test("fails when the translation changed it, even if both fact lists agree", () => {
    expect(verdict("Bunso, eat now.", "Pequeño, come ya.", ["Bunso"])).toBe("fail");
  });

  test("ignores a word the message never used", () => {
    expect(verdict("Eat now.", "Come ya.")).toBe("pass");
  });

  test("asks for the kept form when it differs from the spoken one", () => {
    const terms = [{ term: "Grandma Rosa", keepAs: "Lola Rosa" }];
    expect(verdict("Call Grandma Rosa.", "Llama a Lola Rosa.", [], terms)).toBe("pass");
    expect(verdict("Call Grandma Rosa.", "Llama a la abuela Rosa.", [], terms)).toBe("fail");
  });

  test("does not mistake part of a longer word for it", () => {
    const terms = [{ term: "Ben", keepAs: "Ben" }];
    expect(verdict("The bench is wet.", "El banco está mojado.", [], terms)).toBe("pass");
  });

  test("finds a word next to another script", () => {
    expect(verdict("Bunso, eat.", "Bunso야, 밥 먹어.")).toBe("pass");
  });
});
