import { describe, expect, it } from "vitest";
import { check, type Context, type Facts } from "../../convex/meaning/check";
import { agree, prepare } from "../../convex/meaning/readings";

const today = "2026-12-25";
const facts = (names: [string, boolean][], verbs: string[] = []): Facts => ({
  negations: verbs.map((action) => ({ action, negated: true })),
  numbers: [], money: [], times: [], sentenceCount: 1,
  dates: [], names: names.map(([value, negated]) => ({ value, negated })),
});
function failures(said: string, a: Facts, cameBack: string, b: Facts) {
  const context: Context = {
    space: "family", listenerRole: "adult", targetLang: "fr", sourceLang: "en", glossary: [], translationFormal: null, wording: [],
    originalText: said, backTranslation: cameBack,
  };
  return check(prepare(said, today, a, "en", cameBack), prepare(cameBack, today, b, "en", said), context).failures.map((f) => f.rule);
}

const SAID = "Thomas can't drive you tomorrow, but Clara can.";
// Three readings of the same words that were really made.
const DENIED = facts([["Thomas", true], ["Clara", false]], ["drive"]);
const NOT_DENIED = facts([["Clara", false], ["Thomas", false]], ["drive"]);

describe("one person can't and another can", () => {
  it("arrives however the readers list the two names", () => {
    expect(failures(SAID, DENIED, SAID, NOT_DENIED)).toEqual([]);
    expect(failures(SAID, NOT_DENIED, SAID, DENIED)).toEqual([]);
    expect(agree(DENIED, NOT_DENIED, { originalText: SAID, today, sourceLang: "en", glossary: [] })).toBe(true);
  });
  it("arrives when driving someone comes back as taking them", () => {
    const back = "Thomas can't take you tomorrow, but Clara can.";
    expect(failures(SAID, DENIED, back, facts([["Thomas", false], ["Clara", false]], ["take"]))).toEqual([]);
  });
  it.each([
    ["Clara can drive you tomorrow, but Thomas can't."],
    ["Clara will drive you tomorrow. Thomas will not."],
  ])("arrives said the other way round: %s", (back) => expect(failures(SAID, DENIED, back, NOT_DENIED)).toEqual([]));

  it("is held when the two people are swapped, even if no reader marks a name", () => {
    const swapped = "Clara can't drive you tomorrow, but Thomas can.";
    expect(failures(SAID, NOT_DENIED, swapped, NOT_DENIED)).toEqual(["names"]);
    expect(failures(SAID, DENIED, swapped, DENIED)).toEqual(["names"]);
  });
  it("is held when a name is lost or changed", () => {
    expect(failures(SAID, DENIED, "He can't drive you tomorrow, but Clara can.", facts([["Clara", false]], ["drive"]))).toContain("names");
    expect(failures(SAID, DENIED, "Thomas can't drive you tomorrow, but Maria can.", facts([["Thomas", true], ["Maria", false]], ["drive"]))).toContain("names");
  });
  it("is held when the not is lost", () =>
    expect(failures(SAID, DENIED, "Thomas can drive you tomorrow, and Clara can.", facts([["Thomas", false], ["Clara", false]]))).toContain("names"));
  it("still holds another verb that changed", () =>
    expect(failures("Don't drive tonight.", facts([], ["drive"]), "Don't take tonight.", facts([], ["take"]))).toContain("negation"));
  it("leaves a person who both can and can't to the readers", () => {
    const text = "Thomas can come on Monday. Thomas can't come on Friday, but Clara can.";
    expect(prepare(text, today, DENIED, "en").names).toEqual(DENIED.names);
  });
});

describe("Call Ben, not Sam", () => {
  const said = "Call Ben, not Sam.";
  const meant = facts([["Ben", false], ["Sam", true]]);
  it("arrives", () => expect(failures(said, meant, said, meant)).toEqual([]));
  it("is held when the names are swapped", () =>
    expect(failures(said, meant, "Call Sam, not Ben.", facts([["Sam", false], ["Ben", true]]))).toEqual(["names"]));
  it("is not hidden by a second sentence about who can come", () => {
    const more = " Thomas can't come, but Clara can.";
    const both = (ben: boolean) => facts([["Ben", ben], ["Sam", !ben], ["Thomas", true], ["Clara", false]], ["come"]);
    expect(failures(said + more, both(false), `Call Sam, not Ben.${more}`, both(true))).toEqual(["names"]);
  });
});
