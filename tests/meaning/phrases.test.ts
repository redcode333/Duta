// Dates that cannot be pinned to a day, and a "not" that denies a name.
import { describe, expect, test } from "vitest";
import { check, type Context, type Facts } from "../../convex/meaning/check";
import { unclearPhrases } from "../../convex/meaning/phrases";
import { agree, prepare } from "../../convex/meaning/readings";

const TODAY = "2026-12-23";
const none: Facts = { negations: [], numbers: [], money: [], dates: [], times: [], names: [], sentenceCount: 1 };
const date = (value: string, negated = false) => ({ value, negated });

function verdict(said: string, saidFacts: Partial<Facts>, came: string, cameFacts: Partial<Facts>) {
  const context: Context = {
    space: "family", listenerRole: "adult", targetLang: "es", sourceLang: "en", glossary: [],
    translationFormal: true, wording: [], originalText: said, backTranslation: came,
  };
  const ready = (text: string, facts: Partial<Facts>) => prepare(text, TODAY, { ...none, ...facts });
  return check(ready(said, saidFacts), ready(came, cameFacts), context).failures.map((f) => f.rule);
}

describe("unclear date phrases are read in code", () => {
  test.each([
    ["Get some rest this weekend.", ["this weekend"]],
    ["I can't visit this Sunday, maybe next one.", ["next one"]],
    ["Maybe next Sunday.", ["next sunday"]],
    ["Your salary rises from January.", ["january"]],
    ["Eat without me tonight.", ["tonight"]],
    ["Dinner is at 8 at night today.", ["tonight"]],
    ["Your overtime this week is 1500 pesos.", ["this week"]],
    ["Come on 5 January.", []],
    ["Come on January 5th.", []],
    ["You may leave early.", []],
  ])("%s", (text, phrases) => {
    expect(unclearPhrases(text)).toEqual(phrases);
  });

  test("the same phrase on both sides passes, whatever each model listed", () => {
    expect(verdict("Rest this weekend.", {}, "Rest well this weekend.", { dates: [date("this weekend")] })).toEqual([]);
    expect(verdict("It is 4000 from January.", { dates: [date("january")] }, "From January it is 4000.", {})).toEqual([]);
    expect(verdict("Eat without me tonight.", { dates: [date("today")] }, "Eat without me tonight.", { dates: [date("tonight")] })).toEqual([]);
    expect(
      verdict("Not this Sunday, maybe next one.", { dates: [date("next one"), date("sunday", true)] }, "Not this Sunday, maybe the next one.", { dates: [date("sunday", true), date("next one")] }),
    ).toEqual([]);
  });

  test.each([
    ["this weekend", "next weekend"],
    ["next Sunday", "next Monday"],
    ["in January", "in June"],
    ["tonight", "tomorrow night"],
    ["this week", "next week"],
  ])("a changed phrase is blocked: %s / %s", (a, b) => {
    expect(verdict(`Come ${a}.`, {}, `Come ${b}.`, {})).toContain("dates");
  });

  test("a lost phrase is blocked", () => {
    expect(verdict("Come this weekend.", {}, "Come.", {})).toContain("dates");
  });

  test("a real date change beside the same phrase is still blocked", () => {
    expect(
      verdict("Tonight pack for Friday.", { dates: [date("today"), date("friday")] }, "Tonight pack for Monday.", { dates: [date("today"), date("monday")] }),
    ).toEqual(["dates"]);
  });

  test("today is kept when the text says today as well", () => {
    expect(
      verdict("Pay today, call tonight.", { dates: [date("today")] }, "Pay tomorrow, call tonight.", { dates: [date("tomorrow")] }),
    ).toEqual(["dates"]);
  });

  test("two readers that differ only over an unclear phrase agree", () => {
    const about = { originalText: "It rises from January.", today: TODAY, glossary: [] };
    expect(agree({ ...none, dates: [date("january")] }, none, about)).toBe(true);
  });
});

describe("a name is denied, not the verb", () => {
  const sam = { names: [{ value: "Ben", negated: false }, { value: "Sam", negated: true }] };
  const said = "Call Ben before you leave, not Sam.";
  const came = "Call Ben before leaving, not Sam.";
  const call = [{ action: "call", negated: true }];

  test("a reader that also negates the verb does not block it", () => {
    expect(verdict(said, sam, came, { ...sam, negations: call })).toEqual([]);
    expect(verdict(said, { ...sam, negations: call }, came, sam)).toEqual([]);
  });

  test("a real 'not' in the same message is still compared", () => {
    expect(verdict("Don't call Ben, not Sam.", { ...sam, negations: call }, "Call Ben, not Sam.", sam)).toContain("negation");
  });

  test("swapped names are still blocked", () => {
    const swapped = { names: [{ value: "Ben", negated: true }, { value: "Sam", negated: false }] };
    expect(verdict(said, sam, "Call Sam before leaving, not Ben.", swapped)).toEqual(["names"]);
  });

  test("visiting and coming are one action", () => {
    expect(
      verdict("I can't visit.", { negations: [{ action: "come", negated: true }] }, "I can't visit you.", { negations: [{ action: "visit", negated: true }] }),
    ).toEqual([]);
  });
});
