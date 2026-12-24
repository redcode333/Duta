// The saved replies, checked again: what was wrongly blocked now passes, and no
// planted mistake gets through.
import { expect, test } from "vitest";
import { FRESH, NEW, OLD } from "./cases";
import { needsWordCheck, read, replay, type Label, type Saved } from "./replay";

const labels = read<Label[]>("wording-labels.json");
const { blockedThen, passedThen, repairedThen, planted } = replay(read<Saved[]>("replies.json"), labels);
const stopped = (rows: typeof planted) => rows.filter((r) => r.failures.length).map((r) => r.message.text);

// The word checker still calls "proud of you" and "proud" different.
test("of the 12 once blocked, 11 now pass", () => {
  expect(blockedThen).toHaveLength(12);
  expect(stopped(blockedThen)).toEqual(["I'm proud of you. Get some rest this weekend."]);
});

test("the messages that passed at once then still pass", () => {
  expect(passedThen).toHaveLength(56);
  expect(repairedThen).toHaveLength(4);
  expect(stopped(repairedThen)).toEqual([]);
  expect(stopped(passedThen)).toEqual([]);
});

test("all 30 planted mistakes are still caught", () => {
  expect(planted).toHaveLength(30);
  expect(stopped(planted)).toHaveLength(30);
});

// "Dad sold the car" is one: the word Dad is written, so no name is missing.
test("the 10 that only the word check can catch are caught", () => {
  const words = planted.filter((r) => needsWordCheck(r.message));
  expect(words).toHaveLength(10);
  expect(stopped(words)).toHaveLength(10);
});

test("the fresh set has its own messages", () => {
  expect(FRESH.filter((c) => !c.wrong)).toHaveLength(20);
  expect(FRESH.filter((c) => c.wrong)).toHaveLength(10);
  const used = new Set([...OLD, ...NEW].map((c) => c.text));
  expect(FRESH.filter((c) => used.has(c.text))).toEqual([]);
});
