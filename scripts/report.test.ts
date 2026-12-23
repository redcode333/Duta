import { expect, test } from "vitest";
import { summarize, type Outcome } from "./report";

const outcome = (o: Partial<Outcome>): Outcome => ({ planted: false, delivered: true, firstCheckFailed: false, ...o });

test("counts correct messages blocked and mistakes missed, with their times", () => {
  const summary = summarize([
    outcome({ textMs: 3000, voiceMs: 6000 }),
    outcome({ textMs: 5000, voiceMs: 7000, firstCheckFailed: true }),
    outcome({ textMs: 4000, readAgain: true, wordingUnchecked: true }),
    outcome({ delivered: false, firstCheckFailed: true }),
    outcome({ planted: true, textMs: 100 }), // passed the first check: missed
    outcome({ planted: true, firstCheckFailed: true, textMs: 100 }),
    outcome({ planted: true, firstCheckFailed: true, delivered: false }),
  ]);
  expect(summary).toEqual({
    correct: 4,
    correctBlocked: 1,
    correctRepaired: 1,
    planted: 3,
    plantedMissed: 1,
    readAgain: 1,
    wordingUnchecked: 1,
    text: { count: 3, median: 4000, slowest: 5000 },
    voice: { count: 2, median: 6500, slowest: 7000 },
  });
});

test("has no times when nothing was delivered", () => {
  expect(summarize([outcome({ delivered: false })]).text).toEqual({ count: 0, median: 0, slowest: 0 });
});
