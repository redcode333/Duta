import { expect, test } from "vitest";
import { heldBecause, timeline } from "./view";

test("stages are listed in the order they happened, in seconds from the start", () => {
  expect(timeline({ textDelivered: 4_500, received: 1_000, translatedAgain: 3_000, translated: 2_000 })).toEqual([
    { key: "received", label: "Received", seconds: 0 },
    { key: "translated", label: "Translated", seconds: 1 },
    { key: "translatedAgain", label: "Translated (again)", seconds: 2 },
    { key: "textDelivered", label: "Checked and delivered", seconds: 3.5 },
  ]);
});

const check = { expected: "25 December", found: "26 December", passed: false };

test("a held message says which fact broke, in plain words", () => {
  expect(heldBecause([{ ...check, rule: "dates" }, { ...check, rule: "money", passed: true }])).toEqual([
    "A date changed: you said “25 December”, and it came back as “26 December”.",
  ]);
});

test("a moved not is not put in the sender's mouth", () => {
  const moved = { rule: "negation", expected: "come", found: "go out", passed: false };
  expect(heldBecause([moved])).toEqual([
    "A “not” may have moved: your message and what came back do not deny the same thing (“come” against “go out”).",
  ]);
});

test("words nobody could check are not reported as a changed fact", () => {
  expect(heldBecause([{ ...check, rule: "wording", notChecked: true }])).toEqual([
    "The words could not be checked, so it was held. Please try again.",
  ]);
});
