// The hour of a time, listed again as a number, must not hold a correct message.
import { describe, expect, test } from "vitest";
import { type Facts } from "../../convex/meaning/check";
import { judgeAttempt } from "../../convex/meaning/judge";
import { withoutCountedTwice } from "../../convex/meaning/readings";

const none: Facts = { negations: [], numbers: [], money: [], dates: [], times: [], names: [], sentenceCount: 1 };
const n = (...values: number[]) => values.map((value) => ({ value, negated: false }));
const at = (...values: string[]) => values.map((value) => ({ value, negated: false }));

function held(originalText: string, original: Partial<Facts>, backTranslation: string, back: Partial<Facts>, sourceLang = "en") {
  return judgeAttempt({
    originalText, sourceLang, backTranslation,
    today: "2026-12-24", space: "work", listenerRole: "adult", targetLang: "hi", glossary: [],
    translation: "x", translationFormal: true,
    originalFacts: { ...none, ...original }, backFacts: { ...none, ...back },
    wording: [], repaired: false,
  }).filter((r) => !r.passed).map((r) => r.rule).filter((r) => r !== "language");
}

describe("a time that is also listed as a number", () => {
  test("does not hold a correct message, whichever side lists it twice", () => {
    expect(held("We start at 6 am.", { times: at("06:00") }, "We start at six in the morning.", { times: at("06:00"), numbers: n(6) })).toEqual([]);
    expect(held("We start at 6 am.", { times: at("06:00"), numbers: n(6) }, "We start at 6 am.", { times: at("06:00") })).toEqual([]);
    expect(held("Come at 8 pm.", { times: at("20:00") }, "Come at eight at night.", { times: at("20:00"), numbers: n(8) })).toEqual([]);
    expect(held("Empezamos a las 6.", { times: at("06:00") }, "Empezamos a las seis.", { times: at("06:00"), numbers: n(6) }, "es")).toEqual([]);
  });

  test("still holds a changed time, count or amount", () => {
    expect(held("We start at 6 am.", { times: at("06:00") }, "We start at five in the morning.", { times: at("05:00"), numbers: n(5) })).toEqual(["numbers", "times"]);
    expect(held("6 people start at 6 am.", { times: at("06:00"), numbers: n(6) }, "5 people start at 6 am.", { times: at("06:00"), numbers: n(5) })).toEqual(["numbers"]);
    expect(held("6 people start at 6 am.", { times: at("06:00"), numbers: n(6) }, "People start at 6 am.", { times: at("06:00") })).toEqual(["numbers"]);
    expect(held("6 people start at 6 am.", { times: at("06:00"), numbers: n(6) }, "We start at 6 am.", { times: at("06:00"), numbers: n(6) })).toEqual(["numbers"]);
    expect(held("Bring 6 boxes.", { numbers: n(6) }, "Bring the boxes at 6.", { times: at("06:00"), numbers: n(6) })).toEqual(["numbers", "times"]);
  });

  test("still holds a count lost beside a time or date that was not written as that number", () => {
    const tomorrow = { dates: at("tomorrow") };
    expect(held("25 people come tomorrow.", { ...tomorrow, numbers: n(25) }, "People come tomorrow.", tomorrow)).toEqual(["numbers"]);
    expect(held("12 workers start at noon.", { times: at("12:00"), numbers: n(12) }, "Workers start at noon.", { times: at("12:00") })).toEqual(["numbers"]);
    expect(held("2 cranes arrive at 14:00.", { times: at("14:00"), numbers: n(2) }, "Cranes arrive at 14:00.", { times: at("14:00") })).toEqual(["numbers"]);
    expect(held("Workers start at noon.", { times: at("12:00") }, "12 workers start at noon.", { times: at("12:00"), numbers: n(12) })).toEqual(["numbers"]);
  });

  test("drops nothing in a language whose number words cannot be read", () => {
    const facts = { ...none, times: at("06:00"), numbers: n(6) };
    expect(withoutCountedTwice("여섯 명이 6시에 시작해요.", "ko", facts)).toBe(facts);
  });
});
