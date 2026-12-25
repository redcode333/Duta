import { expect, test } from "vitest";
import tools from "../tools/examples.json";
import saved from "./examples.json";
import { chips, held } from "./facts";

test("the facts the check kept are shown in plain words", () => {
  const [wake, pharmacy] = saved;
  expect(chips(wake.checks)).toEqual([{ text: "“not”", kept: true }, { text: "8:00", kept: true }]);
  expect(chips(pharmacy.checks)).toEqual([{ text: "6:00, not 7:00", kept: true }]);
});

const check = (rule: string, expected: string, found = expected, passed = true) => ({ rule, expected, found, passed });

test("a date is said as a day, and a check with nothing to say is left out", () => {
  expect(chips([check("dates", "2026-12-28"), check("names", "none"), check("coverage", "1"), check("language", "en")])).toEqual([
    { text: "Monday, December 28", kept: true },
  ]);
});

test("what broke is shown as the change the check saw", () => {
  const { failed } = tools.tabletBroken.languages.tl;
  const checks = failed.map((f) => ({ ...f, passed: false }));
  expect(chips(checks)).toEqual([{ text: "1, not 2 → 2, not 1", kept: false }]);
  expect(held(checks)).toBe("Not sent. A number changed.");
});

test("a message held without a failed check still says it was not sent", () => {
  expect(held([])).toBe("Not sent.");
  expect(held([{ rule: "wording", expected: "", found: "", passed: false, notChecked: true }])).toBe("Not sent. The words could not be checked.");
});

test("the labels are read in the sender's own language", () => {
  expect(chips([check("numbers", "15, not 50"), check("dates", "2026-12-26")], "ja").map((c) => c.text)).toEqual(["15, ≠ 50", "12月26日土曜日"]);
  expect(chips([check("negation", "wake")], "fr")[0].text).toBe("“pas”");
});
