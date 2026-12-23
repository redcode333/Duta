import { describe, expect, test } from "vitest";
import {
  check,
  normalizeDate,
  normalizeTime,
  parseNumberWords,
  runRules,
  type Context,
  type Facts,
  type Rule,
} from "./check";

describe("number words", () => {
  test.each([
    ["two", "en", 2],
    ["twenty-four", "en", 24],
    ["five hundred", "en", 500],
    ["one thousand two hundred", "en", 1200],
    ["veintisiete", "es", 27],
    ["treinta y uno", "es", 31],
    ["quinientos", "es", 500],
    ["dalawa", "tl", 2],
    ["dalawampu't apat", "tl", 24],
    ["limang daan", "tl", 500],
    ["दो", "hi", 2],
    ["पच्चीस", "hi", 25],
    ["पाँच सौ", "hi", 500],
    ["1,500", "en", 1500],
  ])("reads %s (%s) as %d", (words, lang, value) => {
    expect(parseNumberWords(words, lang)).toBe(value);
  });

  test("gives up on words that are not one number", () => {
    expect(parseNumberWords("one two", "en")).toBeNull();
    expect(parseNumberWords("several", "en")).toBeNull();
    expect(parseNumberWords("", "en")).toBeNull();
  });
});

describe("clock times", () => {
  test.each([
    ["8pm", "20:00"],
    ["8 AM", "08:00"],
    ["8:30 p.m.", "20:30"],
    ["12am", "00:00"],
    ["12 pm", "12:00"],
    ["20:00", "20:00"],
    ["7:05", "07:05"],
  ])("reads %s as %s", (text, time) => {
    expect(normalizeTime(text)).toBe(time);
  });

  test("gives up on times that cannot exist", () => {
    expect(normalizeTime("25:00")).toBeNull();
    expect(normalizeTime("13pm")).toBeNull();
    expect(normalizeTime("evening")).toBeNull();
  });
});

describe("dates", () => {
  test("keeps an ISO date", () => {
    expect(normalizeDate("2026-12-24")).toBe("2026-12-24");
  });
  test("reads a day above twelve as day first", () => {
    expect(normalizeDate("24/12/2026")).toBe("2026-12-24");
  });
  test("reads a second number above twelve as month first", () => {
    expect(normalizeDate("12/24/2026")).toBe("2026-12-24");
  });
  test("calls 03/04 ambiguous", () => {
    expect(normalizeDate("03/04/2026")).toBe("ambiguous");
    expect(normalizeDate("03/04")).toBe("ambiguous");
  });
  test("accepts 04/04 because both readings agree", () => {
    expect(normalizeDate("04/04/2026")).toBe("2026-04-04");
  });
  test("leaves the year open when none was said", () => {
    expect(normalizeDate("24/12")).toBe("--12-24");
  });
  test("calls a date that cannot exist ambiguous", () => {
    expect(normalizeDate("31/02/2026")).toBe("ambiguous");
  });
});

const nothing: Facts = {
  negations: [],
  numbers: [],
  money: [],
  dates: [],
  times: [],
  names: [],
  formalAddress: null,
  sentenceCount: 1,
};
const said = (facts: Partial<Facts>): Facts => ({ ...nothing, ...facts });

const family: Context = {
  space: "family",
  listenerRole: "adult",
  targetLang: "en",
  glossary: [],
};
const elder: Context = { ...family, listenerRole: "elder", targetLang: "es" };

const not = (action: string) => ({ action, negated: true });
const yes = (action: string) => ({ action, negated: false });
const usd = (amount: number) => ({ amount, currency: "USD" });

function failedRules(a: Partial<Facts>, b: Partial<Facts>, context = family) {
  return check(said(a), said(b), context).failures.map((f) => f.rule);
}

type Case = [string, Partial<Facts>, Partial<Facts>, Rule, Context?];

const caught: Case[] = [
  ["a dropped 'not'", { negations: [not("take pill")] }, { negations: [yes("take pill")] }, "negation"],
  ["a dropped 'not' whose action vanished", { negations: [not("take pill")] }, {}, "negation"],
  ["an added 'not'", { negations: [yes("call doctor")] }, { negations: [not("call doctor")] }, "negation"],
  ["a 'not' that moved to another action", { negations: [not("eat"), yes("drink")] }, { negations: [yes("eat"), not("drink")] }, "negation"],
  ["one of two 'not's lost", { negations: [not("eat"), not("eat")] }, { negations: [not("eat")] }, "negation"],
  ["one pill becoming two", { numbers: [1] }, { numbers: [2] }, "numbers"],
  ["a number going missing", { numbers: [2, 3] }, { numbers: [2] }, "numbers"],
  ["a number being added", { numbers: [] }, { numbers: [2] }, "numbers"],
  ["a repeated number said once", { numbers: [2, 2] }, { numbers: [2, 5] }, "numbers"],
  ["$500 becoming $50", { money: [usd(500)] }, { money: [usd(50)] }, "money"],
  ["euros becoming dollars", { money: [{ amount: 20, currency: "€" }] }, { money: [{ amount: 20, currency: "$" }] }, "money"],
  ["a sum of money going missing", { money: [usd(20)] }, {}, "money"],
  ["the 24th becoming the 27th", { dates: ["2026-12-24"] }, { dates: ["2026-12-27"] }, "dates"],
  ["a date going missing", { dates: ["2026-12-24"] }, {}, "dates"],
  ["an ambiguous 03/04", { dates: ["03/04"] }, { dates: ["03/04"] }, "dates"],
  ["8pm becoming 8am", { times: ["8pm"] }, { times: ["8am"] }, "times"],
  ["20:00 becoming 08:00", { times: ["20:00"] }, { times: ["08:00"] }, "times"],
  ["a time nobody can read", { times: ["evening"] }, { times: ["evening"] }, "times"],
  ["a translated nickname", { names: ["Bunso"] }, { names: ["youngest"] }, "names"],
  ["a swapped name", { names: ["Maria"] }, { names: ["Ana"] }, "names"],
  ["a missing place name", { names: ["Makati"] }, {}, "names"],
  ["tú used for an elder", { formalAddress: true }, { formalAddress: false }, "respect", elder],
  ["unknown formality for an elder", {}, { formalAddress: null }, "respect", elder],
  ["casual Hindi to an elder", {}, { formalAddress: false }, "respect", { ...elder, targetLang: "hi-IN" }],
  ["a dropped sentence", { sentenceCount: 3 }, { sentenceCount: 2 }, "coverage"],
];

describe("meaning changes are stopped", () => {
  test.each(caught)("stops %s", (_name, original, back, rule, context) => {
    const result = check(said(original), said(back), context ?? family);
    expect(result.verdict).toBe("fail");
    expect(result.failures.map((f) => f.rule)).toEqual([rule]);
  });
});

type Passing = [string, Partial<Facts>, Partial<Facts>, Context?];

const passing: Passing[] = [
  ["a message with no facts", {}, {}],
  ["a kept 'not', whatever its capitals", { negations: [not("Take pill")] }, { negations: [not("take  pill")] }],
  ["an extra plain action", { negations: [] }, { negations: [yes("call")] }],
  ["the same numbers in another order", { numbers: [2, 5] }, { numbers: [5, 2] }],
  ["a currency written as a symbol", { money: [usd(50)] }, { money: [{ amount: 50, currency: "$" }] }],
  ["the same day written two ways", { dates: ["2026-12-24"] }, { dates: ["24/12/2026"] }],
  ["the same time written two ways", { times: ["20:00"] }, { times: ["8pm"] }],
  ["a kept name", { names: ["Bunso"] }, { names: ["bunso"] }],
  ["a glossary word in its kept form", { names: ["Grandma Rosa"] }, { names: ["Lola Rosa"] }, { ...family, glossary: [{ term: "Grandma Rosa", keepAs: "Lola Rosa" }] }],
  ["a glossary word that was never said", {}, {}, { ...family, glossary: [{ term: "Bunso", keepAs: "Bunso" }] }],
  ["usted for an elder", {}, { formalAddress: true }, elder],
  ["casual speech to an adult", {}, { formalAddress: false }, { ...elder, listenerRole: "adult" }],
  ["an elder hearing English, which has no formal you", {}, { formalAddress: false }, { ...elder, targetLang: "en" }],
  ["one sentence split into two", { sentenceCount: 1 }, { sentenceCount: 2 }],
  [
    "a full message carried over intact",
    { negations: [not("be late")], numbers: [2], money: [usd(500)], dates: ["2026-12-24"], times: ["08:00"], names: ["Ana"], sentenceCount: 3 },
    { negations: [not("be late")], numbers: [2], money: [usd(500)], dates: ["2026-12-24"], times: ["8am"], names: ["Ana"], sentenceCount: 3 },
  ],
];

describe("kept meaning is let through", () => {
  test.each(passing)("passes %s", (_name, original, back, context) => {
    expect(check(said(original), said(back), context ?? family)).toEqual({
      verdict: "pass",
      failures: [],
    });
  });
});

describe("what a failure says", () => {
  test("shows what was expected and what was found", () => {
    const [failure] = check(said({ numbers: [1] }), said({ numbers: [2] }), family).failures;
    expect(failure).toEqual({
      rule: "numbers",
      passed: false,
      expected: "1",
      found: "2",
      note: "numbers changed",
    });
  });

  test("says the date format is unclear", () => {
    const [failure] = check(said({ dates: ["03/04"] }), said({ dates: ["2026-04-03"] }), family).failures;
    expect(failure.note).toBe("date format unclear");
  });

  test("reports every broken rule", () => {
    expect(failedRules({ numbers: [1], sentenceCount: 2 }, { numbers: [2] })).toEqual([
      "numbers",
      "coverage",
    ]);
  });

  test("lists the space's strict rules first", () => {
    const original = { money: [usd(5)], names: ["Ana"] };
    expect(failedRules(original, {}, { ...family, space: "family" })).toEqual(["names", "money"]);
    expect(failedRules(original, {}, { ...family, space: "home" })).toEqual(["money", "names"]);
  });

  test("still stops a non-strict change in every space", () => {
    for (const space of ["family", "home", "work"] as const) {
      expect(check(said({ times: ["20:00"] }), said({ times: ["08:00"] }), { ...family, space }).verdict).toBe("fail");
    }
  });

  test("returns all eight rules when asked for the full record", () => {
    const results = runRules(nothing, nothing, family);
    expect(results.map((r) => r.rule).sort()).toEqual(
      ["coverage", "dates", "money", "names", "negation", "numbers", "respect", "times"],
    );
    expect(results.every((r) => r.passed)).toBe(true);
  });
});
