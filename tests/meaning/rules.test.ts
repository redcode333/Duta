import { describe, expect, test } from "vitest";
import { check, failed, runRules, type Context, type Facts, type Rule } from "../../convex/meaning/check";
import { withSpokenCurrencies } from "../../convex/meaning/currency";
import { agree, pickReading } from "../../convex/meaning/readings";
import { heldReason } from "../../convex/meaning/judge";
import { WORD_CHECKER, BACK_TRANSLATOR, TRANSLATOR } from "../../convex/lib/models";
import { parseWording } from "../../convex/meaning/replies";

const facts: Facts = {
  negations: [],
  numbers: [],
  money: [],
  dates: [],
  times: [],
  names: [],
  sentenceCount: 1,
};
const meant = <T>(value: T) => ({ value, negated: false });
const money = (amount: number, currency: string, negated = false) => ({ amount, currency, negated });

const context: Context = {
  space: "home",
  listenerRole: "adult",
  targetLang: "es",
  sourceLang: "en",
  originalText: "Lock the back door when you leave.",
  backTranslation: "Lock the back door when you leave.",
  glossary: [],
  translationFormal: true,
  wording: [],
};
const rule = (name: Rule, c: Partial<Context>, original = facts, back = facts) =>
  runRules(original, back, { ...context, ...c }).find((r) => r.rule === name)!;

describe("currency is only what the text names", () => {
  const passes = (saidText: string, saidMoney: Facts["money"], backText: string, backMoney: Facts["money"]) => {
    const original = withSpokenCurrencies(saidText, { ...facts, money: saidMoney });
    const back = withSpokenCurrencies(backText, { ...facts, money: backMoney });
    return check(original, back, { ...context, originalText: saidText, backTranslation: backText }).verdict;
  };

  test("a guess about which dirham is ignored", () => {
    expect(passes("Pay 50 dirhams.", [money(50, "MAD")], "Pay 50 dirhams.", [money(50, "AED")])).toBe("pass");
  });
  test("adding a country the sender never said is stopped", () => {
    expect(passes("Pay 50 dirhams.", [money(50, "MAD")], "Pay 50 Moroccan dirhams.", [money(50, "MAD")])).toBe("fail");
  });
  test("a currency nobody named is just a number", () => {
    const read = withSpokenCurrencies("Pay him 50.", { ...facts, money: [money(50, "USD")] });
    expect(read.money).toEqual([]);
    expect(read.numbers).toEqual([meant(50)]);
    expect(passes("Pay him 50.", [money(50, "USD")], "Pay him 50.", [])).toBe("fail");
  });
  test("adding a currency the sender never said is stopped", () => {
    expect(passes("Pay him 50.", [], "Pay him 50 dollars.", [money(50, "USD")])).toBe("fail");
  });
  test("changing the currency is stopped", () => {
    expect(passes("I sent 200 dollars.", [money(200, "USD")], "I sent 200 pesos.", [money(200, "PHP")])).toBe("fail");
  });
  test("a symbol and its word are the same currency", () => {
    expect(passes("I sent $200.", [money(200, "$")], "I sent 200 dollars.", [money(200, "USD")])).toBe("pass");
  });
});

describe("names across scripts", () => {
  const names = (said: string, came: string, targetLang: string) =>
    rule("names", { targetLang }, { ...facts, names: [meant(said)] }, { ...facts, names: [meant(came)] }).passed;

  test.each([
    ["Ana", "Anna", "zh"],
    ["Sara", "Sarah", "hi"],
    ["Carlos", "Karlos", "ko"],
    ["Omar", "Umar", "ar"],
  ])("accepts %s coming back as %s through %s", (said, came, lang) => {
    expect(names(said, came, lang)).toBe(true);
  });
  test.each([
    ["Ana", "Ben", "zh"],
    ["Ana", "Ava", "ko"],
    ["Tom", "Tim", "ar"],
    ["Maria", "Mario", "hi"],
  ])("still stops %s coming back as %s through %s", (said, came, lang) => {
    expect(names(said, came, lang)).toBe(false);
  });
  test("a language in the same script gets no spelling slack", () => {
    expect(names("Ana", "Anna", "es")).toBe(false);
  });
  test("a repair may not bring in a name the sender never said", () => {
    const back = { ...facts, names: [meant("Sam")] };
    expect(rule("names", { repaired: true }, facts, back).passed).toBe(false);
  });
});

describe("politeness to an elder", () => {
  const elder = (targetLang: string) =>
    rule("respect", { listenerRole: "elder", targetLang, translationFormal: false }).passed;

  test("the ordinary Arabic you is not rude", () => expect(elder("ar")).toBe(true));
  test("the familiar Spanish you still is", () => expect(elder("es")).toBe(false));
});

test("the word checker is a third model family", () => {
  const family = (model: string) => model.split("-")[0];
  expect(new Set([TRANSLATOR, BACK_TRANSLATOR, WORD_CHECKER].map(family)).size).toBe(3);
});

describe("changed words", () => {
  const came = "Open the back door when you leave.";
  const change = { said: "Lock", cameBack: "Open", label: "opposite" as const };
  const wording = (c: Partial<Context>) => rule("wording", { backTranslation: came, ...c });

  test("a real change blocks", () => {
    expect(wording({ wording: [change] })).toMatchObject({ passed: false, expected: "Lock", found: "Open" });
  });
  test("a different thing blocks", () => {
    expect(wording({ wording: [{ ...change, label: "different" }] }).passed).toBe(false);
  });
  test("the same meaning passes", () => {
    expect(wording({ wording: [{ ...change, label: "same" }] }).passed).toBe(true);
  });
  test("a quote that is not in its text is ignored", () => {
    expect(wording({ wording: [{ ...change, said: "Close" }] }).passed).toBe(true);
    expect(wording({ wording: [{ ...change, cameBack: "Break" }] }).passed).toBe(true);
  });
  test("holds the message when nothing could check the words", () => {
    const result = wording({ wording: null });
    expect(result).toMatchObject({ passed: false, notChecked: true });
    expect(failed(result)).toBe(true);
    expect(heldReason(result)).toBe("the words could not be checked, so it was held. Please try again");
  });
  test("a pronoun that comes back as either one is not a change", () => {
    const either = { said: "him", cameBack: "him/her", label: "different" as const };
    const texts = { originalText: "Wake him.", backTranslation: "Wake him/her." };
    expect(wording({ ...texts, wording: [either] }).passed).toBe(true);
    const swapped = { said: "him", cameBack: "her", label: "different" as const };
    expect(wording({ originalText: "Wake him.", backTranslation: "Wake her.", wording: [swapped] }).passed).toBe(false);
  });
  test("says which words changed", () => {
    expect(heldReason(wording({ wording: [change] }))).toBe("a word changed its meaning (you said: Lock; came back as: Open)");
  });
  test("reads a dropped or added word, which quotes nothing on one side", () => {
    const dropped = { said: "not", cameBack: "", label: "opposite" };
    expect(parseWording(JSON.stringify({ changes: [dropped] })).changes[0].cameBack).toBe("");
  });
  test("reads the reply and rejects a half one", () => {
    const sent = (label: string) => JSON.stringify({ changes: [{ said: "Lock", cameBack: "Open", label }] });
    expect(parseWording(sent("opposite")).changes[0].label).toBe("opposite");
    expect(parseWording(sent("different thing")).changes[0].label).toBe("different");
    expect(parseWording(sent("same meaning")).changes[0].label).toBe("same");
    expect(() => parseWording(sent("similar"))).toThrow();
    expect(() => parseWording('{"changes":[{"said":"Lock","cameBack":"Open"}]}')).toThrow();
  });
});

describe("a second and third reading of the original", () => {
  const about = { originalText: "Wages paid Saturday, not Friday", today: "2026-12-23", glossary: [] };
  const right = { ...facts, dates: [meant("saturday"), { value: "friday", negated: true }] };
  const swapped = { ...facts, dates: [meant("friday"), { value: "saturday", negated: true }] };
  const other = { ...facts, dates: [meant("saturday")] };
  const same = (a: Facts, b: Facts) => agree(a, b, about);

  test("readings agree when they say the same thing in other words", () => {
    const written = { ...facts, dates: [meant("2026-12-26"), { value: "2026-12-25", negated: true }] };
    expect(same(right, written)).toBe(true);
    expect(same(right, swapped)).toBe(false);
    expect(same(right, other)).toBe(false);
    expect(same(other, right)).toBe(false);
  });
  test("the reading two of them share wins", () => {
    expect(pickReading(swapped, right, right, same)).toBe(right);
    expect(pickReading(right, swapped, right, same)).toBe(right);
  });
  test("nothing is chosen when no two agree", () => {
    expect(pickReading(swapped, right, other, same)).toBeNull();
    expect(pickReading(swapped, right, null, same)).toBeNull();
  });
});
