import { describe, expect, test } from "vitest";
import {
  check,
  normalizeDate,
  normalizeTime,
  parseNumberWords,
  resolveDate,
  runRules,
  type Context,
  type Facts,
  type Rule,
} from "../../convex/meaning/check";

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

// Tests write plain values for things that are meant, and no(...) for things
// that are denied: "Saturday, not Friday" is ["saturday", no("friday")].
type Denied<T> = { denied: T };
const no = <T,>(value: T): Denied<T> => ({ denied: value });
type Item<T> = T | Denied<T>;
type Money = { amount: number; currency: string };
type Said = Partial<{
  negations: Facts["negations"];
  numbers: Item<number>[];
  money: Item<Money>[];
  dates: Item<string>[];
  times: Item<string>[];
  names: Item<string>[];
  sentenceCount: number;
}>;

const open = <T,>(item: Item<T>) => {
  const negated = typeof item === "object" && item !== null && "denied" in item;
  return { value: negated ? (item as Denied<T>).denied : (item as T), negated };
};
const said = (facts: Said): Facts => ({
  negations: facts.negations ?? [],
  numbers: (facts.numbers ?? []).map(open),
  money: (facts.money ?? []).map((m) => {
    const { value, negated } = open(m);
    return { ...value, negated };
  }),
  dates: (facts.dates ?? []).map(open),
  times: (facts.times ?? []).map(open),
  names: (facts.names ?? []).map(open),
  sentenceCount: facts.sentenceCount ?? 1,
});

const family: Context = {
  space: "family",
  listenerRole: "adult",
  targetLang: "en",
  sourceLang: "en",
  backTranslation: "Okay.",
  glossary: [],
  translationFormal: null,
  originalText: "Okay.",
  wording: [],
};
const elder: Context = { ...family, listenerRole: "elder", targetLang: "es" };
const formal: Context = { ...elder, translationFormal: true };
const casual: Context = { ...elder, translationFormal: false };

const not = (action: string) => ({ action, negated: true });
const yes = (action: string) => ({ action, negated: false });
const usd = (amount: number) => ({ amount, currency: "USD" });

function failedRules(a: Said, b: Said, context = family) {
  return check(said(a), said(b), context).failures.map((f) => f.rule);
}

type Case = [string, Said, Said, Rule, Context?];

const caught: Case[] = [
  ["a dropped 'not'", { negations: [not("take")] }, { negations: [yes("take")] }, "negation"],
  ["a dropped 'not' whose action vanished", { negations: [not("take")] }, {}, "negation"],
  ["an added 'not'", { negations: [yes("call")] }, { negations: [not("call")] }, "negation"],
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
  ["tú used for an elder", {}, {}, "respect", casual],
  ["unknown formality for an elder", {}, {}, "respect", elder],
  ["casual Hindi to an elder", {}, {}, "respect", { ...casual, targetLang: "hi-IN" }],
  ["two dropped sentences", { sentenceCount: 4 }, { sentenceCount: 2 }, "coverage"],
  ["everything after the first sentence dropped", { sentenceCount: 3 }, { sentenceCount: 1 }, "coverage"],
];

describe("meaning changes are stopped", () => {
  test.each(caught)("stops %s", (_name, original, back, rule, context) => {
    const result = check(said(original), said(back), context ?? family);
    expect(result.verdict).toBe("fail");
    expect(result.failures.map((f) => f.rule)).toEqual([rule]);
  });
});

type Passing = [string, Said, Said, Context?];

const passing: Passing[] = [
  ["a message with no facts", {}, {}],
  ["a kept 'not', whatever its capitals", { negations: [not("Take")] }, { negations: [not("take ")] }],
  ["an extra plain action", { negations: [] }, { negations: [yes("call")] }],
  ["the same numbers in another order", { numbers: [2, 5] }, { numbers: [5, 2] }],
  ["a currency written as a symbol", { money: [usd(50)] }, { money: [{ amount: 50, currency: "$" }] }],
  ["the same day written two ways", { dates: ["2026-12-24"] }, { dates: ["24/12/2026"] }],
  ["the same time written two ways", { times: ["20:00"] }, { times: ["8pm"] }],
  ["a kept name", { names: ["Bunso"] }, { names: ["bunso"] }],
  ["a glossary word in its kept form", { names: ["Grandma Rosa"] }, { names: ["Lola Rosa"] }, { ...family, glossary: [{ term: "Grandma Rosa", keepAs: "Lola Rosa" }] }],
  ["a glossary word that was never said", {}, {}, { ...family, glossary: [{ term: "Bunso", keepAs: "Bunso" }] }],
  ["usted for an elder", {}, {}, formal],
  ["casual speech to an adult", {}, {}, { ...casual, listenerRole: "adult" }],
  ["an elder hearing English, which has no formal you", {}, {}, { ...casual, targetLang: "en" }],
  ["two sentences joined into one", { sentenceCount: 2 }, { sentenceCount: 1 }],
  ["a one-sentence message whatever the count says", { sentenceCount: 1 }, { sentenceCount: 0 }],
  ["one sentence split into two", { sentenceCount: 1 }, { sentenceCount: 2 }],
  [
    "a full message carried over intact",
    { negations: [not("come")], numbers: [2], money: [usd(500)], dates: ["2026-12-24"], times: ["08:00"], names: ["Ana"], sentenceCount: 3 },
    { negations: [not("come")], numbers: [2], money: [usd(500)], dates: ["2026-12-24"], times: ["8am"], names: ["Ana"], sentenceCount: 3 },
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
    expect(failedRules({ numbers: [1], sentenceCount: 3 }, { numbers: [2] })).toEqual([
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

  test("returns all ten rules when asked for the full record", () => {
    const results = runRules(said({}), said({}), family);
    expect(results.map((r) => r.rule).sort()).toEqual(
      ["coverage", "dates", "language", "money", "names", "negation", "numbers", "respect", "times", "wording"],
    );
    expect(results.every((r) => r.passed)).toBe(true);
  });
});

describe("what a 'not' failure says", () => {
  const note = (a: Said, b: Said) =>
    check(said(a), said(b), family).failures[0].note;

  test("says it may have moved when the count matches but the verb does not", () => {
    expect(note({ negations: [not("come")] }, { negations: [not("pay")] })).toBe("a 'not' may have moved");
  });

  test("says it was lost or added when the count differs", () => {
    expect(note({ negations: [not("come")] }, {})).toBe("a 'not' was lost or added");
  });
});

describe("numbers inside money, dates and times", () => {
  // "$50 on the 24th at 8pm": none of the three belongs in numbers.
  const original: Said = {
    numbers: [],
    money: [usd(50)],
    dates: ["2026-12-24"],
    times: ["20:00"],
  };

  test("passes when neither side lists them as numbers", () => {
    expect(check(said(original), said({ ...original, times: ["8pm"] }), family).verdict).toBe("pass");
  });

  test("still catches a changed amount with numbers empty", () => {
    expect(failedRules(original, { ...original, money: [usd(5)] })).toEqual(["money"]);
  });

  test("stops a side that repeats them as numbers", () => {
    expect(failedRules(original, { ...original, numbers: [50, 24, 8] })).toEqual(["numbers"]);
  });
});

// Honest translations that reword a message. Each failure here is a false alarm.
const paraphrases: Passing[] = [
  [
    "'I'm not coming on the 24th, it's the 27th' said as one sentence",
    { negations: [not("come")], dates: ["2026-12-24", "2026-12-27"], sentenceCount: 2 },
    { negations: [not("come")], dates: ["2026-12-27", "2026-12-24"], sentenceCount: 1 },
  ],
  [
    "'Please don't forget the two pills at 8' reworded",
    { negations: [not("forget")], numbers: [2], times: ["08:00"] },
    { negations: [yes("remember"), not("Forget")], numbers: [2], times: ["8am"] },
  ],
  [
    "'Wages are paid Saturday, not Friday' with the days swapped round",
    { negations: [not("pay")], dates: ["2026-12-26", "2026-12-25"] },
    { negations: [not("pay")], dates: ["2026-12-25", "2026-12-26"] },
  ],
  [
    "'$50 for the taxi' with the currency spelled as a symbol",
    { money: [usd(50)], sentenceCount: 2 },
    { money: [{ amount: 50, currency: "$" }], sentenceCount: 3 },
  ],
  [
    "'Ana and Ben will meet you in Makati' with the names reordered",
    { names: ["Ana", "Ben", "Makati"] },
    { names: ["Makati", "ben", "Ana", "Ana"] },
  ],
  [
    "a long message tightened by one sentence",
    { numbers: [3], sentenceCount: 4 },
    { numbers: [3], sentenceCount: 3 },
  ],
];

describe("paraphrases are let through", () => {
  test.each(paraphrases)("passes %s", (_name, original, back) => {
    expect(check(said(original), said(back), family)).toEqual({ verdict: "pass", failures: [] });
  });
});

// 2026-12-23 is a Wednesday.
describe("dates as they were said are worked out in code", () => {
  test.each([
    ["saturday", "2026-12-26"],
    ["Friday", "2026-12-25"],
    ["wednesday", "2026-12-23"],
    ["last friday", "2026-12-18"],
    ["today", "2026-12-23"],
    ["tomorrow", "2026-12-24"],
    ["yesterday", "2026-12-22"],
    ["day 27", "2026-12-27"],
    ["day 5", "2027-01-05"],
    ["--01-02", "2027-01-02"],
    ["24/12", "2026-12-24"],
    ["2026-03-01", "2026-03-01"],
  ])("reads %s as %s", (said, date) => {
    expect(resolveDate(said, "2026-12-23")).toBe(date);
  });

  test("keeps unclear dates unclear", () => {
    expect(resolveDate("03/04", "2026-12-23")).toBe("ambiguous");
    expect(resolveDate("day 32", "2026-12-23")).toBe("ambiguous");
    expect(resolveDate("soon", "2026-12-23")).toBe("ambiguous");
  });

  test("skips months that have no such day", () => {
    expect(resolveDate("day 31", "2027-02-10")).toBe("2027-03-31");
  });
});

type Swap = [string, Said, Said, Rule];

const swapped: Swap[] = [
  ["'Saturday, not Friday' turned into 'Friday, not Saturday'",
    { dates: ["2026-12-26", no("2026-12-25")] }, { dates: ["2026-12-25", no("2026-12-26")] }, "dates"],
  ["'the 24th, not the 27th' swapped",
    { dates: ["2026-12-24", no("2026-12-27")] }, { dates: [no("2026-12-24"), "2026-12-27"] }, "dates"],
  ["'pay 50, not 15' swapped, as money",
    { money: [usd(50), no(usd(15))] }, { money: [no(usd(50)), usd(15)] }, "money"],
  ["'pay 50, not 15' swapped, as plain numbers",
    { numbers: [50, no(15)] }, { numbers: [15, no(50)] }, "numbers"],
  ["'at 8, not at 9' swapped",
    { times: ["08:00", no("09:00")] }, { times: ["09:00", no("08:00")] }, "times"],
  ["'ask Ana, not Ben' swapped",
    { names: ["Ana", no("Ben")] }, { names: ["Ben", no("Ana")] }, "names"],
  ["a denial that was dropped", { dates: [no("2026-12-25")] }, { dates: ["2026-12-25"] }, "dates"],
  ["a name both meant and denied", { names: ["Ana"] }, { names: ["Ana", no("Ana")] }, "names"],
];

describe("what is meant and what is denied must not trade places", () => {
  test.each(swapped)("stops %s", (_name, original, back, rule) => {
    expect(failedRules(original, back)).toEqual([rule]);
  });

  test("says that meant and denied were swapped", () => {
    const [failure] = check(said({ numbers: [50, no(15)] }), said({ numbers: [15, no(50)] }), family).failures;
    expect(failure).toMatchObject({ expected: "50, not 15", found: "15, not 50", note: "what is meant and what is denied changed places" });
  });
});

const rewordings: Passing[] = [
  ["'Not Friday, Saturday' for 'Saturday, not Friday'",
    { dates: ["2026-12-26", no("2026-12-25")] }, { dates: [no("2026-12-25"), "2026-12-26"] }],
  ["'on the 27th rather than the 24th'",
    { dates: [no("2026-12-24"), "2026-12-27"] }, { dates: ["2026-12-27", no("24/12/2026")] }],
  ["'don't pay 15, pay 50'",
    { money: [usd(50), no(usd(15))] }, { money: [no({ amount: 15, currency: "$" }), usd(50)] }],
  ["'not 9pm, 8pm'", { times: ["20:00", no("21:00")] }, { times: [no("9pm"), "8pm"] }],
  ["'not Ben, ask Ana'", { names: ["Ana", no("Ben")] }, { names: [no("ben"), "ana"] }],
];

describe("honest rewordings keep their polarity", () => {
  test.each(rewordings)("passes %s", (_name, original, back) => {
    expect(check(said(original), said(back), family)).toEqual({ verdict: "pass", failures: [] });
  });
});
