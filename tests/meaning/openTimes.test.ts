// Times said without a half of the day, days a reader left out, and two names
// for one action. The messages are the ones sent live on 24 December 2026.
import { describe, expect, test } from "vitest";
import type { Facts } from "../../convex/meaning/check";
import { leavesHalfOpen, openTime, saysHalf } from "../../convex/meaning/halfDay";
import { judgeAttempt } from "../../convex/meaning/judge";

const none: Facts = { negations: [], numbers: [], money: [], dates: [], times: [], names: [], sentenceCount: 1 };
const items = (...values: string[]) => values.map((value) => ({ value, negated: false }));
const not = (action: string) => ({ negations: [{ action, negated: true }] });

function held(originalText: string, original: Partial<Facts>, backTranslation: string, back: Partial<Facts>) {
  return judgeAttempt({
    originalText, backTranslation, sourceLang: "en",
    today: "2026-12-24", space: "work", listenerRole: "adult", targetLang: "es", glossary: [],
    translation: "x", translationFormal: true,
    originalFacts: { ...none, ...original }, backFacts: { ...none, ...back },
    wording: [], repaired: false,
  }).filter((r) => !r.passed).map((r) => r.rule);
}

const SHIFT = "The night shift ends at half past five tomorrow.";
const tomorrow = { dates: items("tomorrow") };

test("a guessed morning or afternoon is held, even when both readers guess alike", () => {
  for (const back of ["The night shift ends at 17:30 tomorrow.", "The night shift ends tomorrow at 5:30 pm.", "The night shift ends at 5:30 in the afternoon tomorrow."]) {
    expect(held(SHIFT, { ...tomorrow, times: items("17:30") }, back, { ...tomorrow, times: items("17:30") })).toEqual(["times"]);
  }
  expect(held("The client visits at 3.", { times: items("15:00") }, "The client will visit at 15:00.", { times: items("15:00") })).toEqual(["times"]);
});

test("a time that stays open passes, whichever half each reader guessed", () => {
  expect(held(SHIFT, { ...tomorrow, times: items("17:30") }, "The night shift ends at 5:30 tomorrow.", { ...tomorrow, times: items("05:30") })).toEqual([]);
  expect(held(SHIFT, { ...tomorrow, times: items("05:30") }, "The night shift ends at 6:30 tomorrow.", { ...tomorrow, times: items("06:30") })).toEqual(["times"]);
});

test("a time that was said in full is compared in full", () => {
  expect(held("We start at 6 am.", { times: items("06:00") }, "We start at 6 in the evening.", { times: items("18:00") })).toEqual(["times"]);
  expect(held("Lunch is at 1 pm.", { times: items("13:00") }, "Lunch is at 13:00.", { times: items("13:00") })).toEqual([]);
  expect(held("Come tomorrow morning at 8.", { ...tomorrow, times: items("08:00") }, "Come tomorrow at 8 am.", { ...tomorrow, times: items("08:00") })).toEqual([]);
});

test("which words place a time", () => {
  expect(leavesHalfOpen(SHIFT)).toBe(true);
  for (const text of ["at 5pm", "at 5 p.m.", "at noon", "Monday evening at 7", "at 9 at night", "at 17:30", "8 in the morning"]) expect([text, saysHalf(text)]).toEqual([text, true]);
  for (const text of ["I am here at 3", "13 people at 3", "on the 14th at 3"]) expect([text, leavesHalfOpen(text)]).toEqual([text, true]);
});

test("a greeting does not say which half a time is in", () => {
  for (const text of ["Good morning, the client visits at 3.", "Good evening all. We meet at 5."]) expect([text, leavesHalfOpen(text)]).toEqual([text, true]);
  expect(leavesHalfOpen("Good morning. Come at 8 in the morning.")).toBe(false);
});

test("a day one reader left out is read from the words", () => {
  const thanks = "Good work today, everyone.";
  expect(held(thanks, {}, "Today everyone did good work.", { dates: items("today") })).toEqual([]);
  expect(held(thanks, { dates: items("today") }, "Good work, everyone.", {})).toEqual(["dates"]);
  expect(held("Come on Friday.", { dates: items("friday") }, "Come on Saturday.", {})).toEqual(["dates"]);
  expect(held("Wages are paid Saturday, not Friday.", { dates: [{ value: "saturday", negated: false }, { value: "friday", negated: true }] }, "Wages are paid Friday, not Saturday.", { dates: [{ value: "friday", negated: false }, { value: "saturday", negated: true }] })).toEqual(["dates"]);
});

test("two names for one action are one action, and opposites are not", () => {
  expect(held("Don't switch off the pump.", not("switch off"), "Do not turn off the pump.", not("turn off"))).toEqual([]);
  expect(held("Don't switch off the pump.", not("switch off"), "Do not turn on the pump.", not("turn on"))).toEqual(["negation"]);
  expect(held("Don't switch off the pump.", not("switch off"), "Turn off the pump.", {})).toEqual(["negation"]);
});

describe("the question for a time with no half of the day", () => {
  test("says the time back and offers both", () => {
    expect(openTime("The night shift ends at half past five tomorrow.")).toEqual({ said: "half past five", am: "The night shift ends at 5:30 am tomorrow.", pm: "The night shift ends at 5:30 pm tomorrow." });
    expect(openTime("The client visits at 3.")).toEqual({ said: "3", am: "The client visits at 3 am.", pm: "The client visits at 3 pm." });
    expect(openTime("Come at quarter to six")?.pm).toBe("Come at 5:45 pm");
    expect(openTime("We leave at five o'clock.")?.am).toBe("We leave at 5 am.");
    expect(openTime("Meet at 7:15 by the gate.")?.pm).toBe("Meet at 7:15 pm by the gate.");
  });

  test("offers nothing when it cannot be sure which time is meant", () => {
    for (const text of ["Work from 3 to 5.", "Come at 3 or at 4.", "Lunch is at 12.", "Come at 3 pm.", "Bring 3 boxes."]) expect([text, openTime(text)]).toEqual([text, null]);
  });
});

test("a date that moves is read from the words, whatever each reader denied", () => {
  const said = "The inspection moves from 14 January to 21 January.";
  const read = (first: boolean, second: boolean) => ({ dates: [{ value: "--01-14", negated: first }, { value: "--01-21", negated: second }] });
  const same = "The inspection was moved from January 14 to January 21.";
  for (const [a, b] of [[read(false, true), read(true, false)], [read(false, false), read(true, false)], [read(true, false), read(false, false)]]) {
    expect(held(said, a, same, b)).toEqual([]);
  }
  expect(held(said, read(true, false), "The inspection was moved to January 21 from January 14.", read(false, false))).toEqual([]);
  // The two swapped, one changed, or a real contradiction.
  expect(held(said, read(false, false), "The inspection was moved from January 21 to January 14.", read(false, false))).toEqual(["dates"]);
  expect(held(said, read(false, true), "The inspection was moved from January 14 to January 22.", { dates: [{ value: "--01-14", negated: true }, { value: "--01-22", negated: false }] })).toEqual(["dates"]);
  expect(held(said, read(false, true), "The inspection is moved from January 14 to January 21, not January 21.", { dates: [...read(false, false).dates, { value: "--01-21", negated: true }] })).toEqual(["dates"]);
});

test("the am of a question and a PM who is a person are not times", () => {
  expect(leavesHalfOpen("Am I needed at 3?")).toBe(true);
  expect(leavesHalfOpen("The PM comes at 3.")).toBe(true);
  expect(saysHalf("Come at 3 PM.")).toBe(true);
  expect(saysHalf("Come at half past three pm.")).toBe(true);
});
