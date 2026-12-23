// The saved replies, checked again: what was wrongly blocked now passes, and no
// planted mistake gets through.
import { expect, test } from "vitest";
import { FRESH, NEW, OLD } from "./cases";
import { read, replay, type Label, type Saved } from "./replay";

const labels = read<Label[]>("wording-labels.json");
const { blockedThen, passedThen, repairedThen, planted } = replay(read<Saved[]>("replies.json"), labels);
const stopped = (rows: typeof planted) => rows.filter((r) => r.failures.length).map((r) => r.message.text);

const labelled = (r: (typeof planted)[number]) =>
  labels.some((l) => l.original === r.message.text && l.back === r.message.attempts[0].backTranslation);

// Six still wait for the wording model to be asked about them again. Nothing
// else may block one of the twelve.
test("of the 12 once blocked, only unlabelled wording still blocks any", () => {
  expect(blockedThen).toHaveLength(12);
  const still = blockedThen.filter((r) => r.failures.length);
  expect(still.length).toBeLessThanOrEqual(6);
  for (const r of still) {
    expect(labelled(r)).toBe(false);
    expect(r.failures.map((f) => f.rule)).toEqual(["wording"]);
  }
});

test("the messages that passed at once then still pass", () => {
  expect(passedThen).toHaveLength(56);
  expect(repairedThen).toHaveLength(4);
  expect(stopped(passedThen)).toEqual([]);
});

test("all 30 planted mistakes are still caught", () => {
  expect(planted).toHaveLength(30);
  expect(stopped(planted)).toHaveLength(30);
});

test("the fresh set has its own messages", () => {
  expect(FRESH.filter((c) => !c.wrong)).toHaveLength(20);
  expect(FRESH.filter((c) => c.wrong)).toHaveLength(10);
  const used = new Set([...OLD, ...NEW].map((c) => c.text));
  expect(FRESH.filter((c) => used.has(c.text))).toEqual([]);
});
