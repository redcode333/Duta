// The arithmetic behind scripts/falseAlarms.ts.
export type Outcome = {
  planted: boolean; // a mistake was put into the translation
  delivered: boolean;
  firstCheckFailed: boolean;
  textMs?: number;
  voiceMs?: number;
  readAgain?: boolean; // the original was read a second time
  wordingUnchecked?: boolean; // Groq could not compare the words
};

function timings(values: (number | undefined)[]) {
  const sorted = values.filter((v) => v !== undefined).sort((a, b) => a - b);
  const count = sorted.length;
  if (!count) return { count, median: 0, slowest: 0 };
  const median = (sorted[Math.floor((count - 1) / 2)] + sorted[Math.ceil((count - 1) / 2)]) / 2;
  return { count, median: Math.round(median), slowest: Math.round(sorted[count - 1]) };
}

export function summarize(outcomes: Outcome[]) {
  const correct = outcomes.filter((o) => !o.planted);
  const planted = outcomes.filter((o) => o.planted);
  const arrived = correct.filter((o) => o.delivered);
  return {
    correct: correct.length,
    correctBlocked: correct.length - arrived.length,
    // Delivered, but only after the first check wrongly failed.
    correctRepaired: arrived.filter((o) => o.firstCheckFailed).length,
    planted: planted.length,
    // The wrong translation passed the check and reached the listener.
    plantedMissed: planted.filter((o) => !o.firstCheckFailed && o.delivered).length,
    readAgain: outcomes.filter((o) => o.readAgain).length,
    wordingUnchecked: outcomes.filter((o) => o.wordingUnchecked).length,
    text: timings(arrived.map((o) => o.textMs)),
    voice: timings(arrived.map((o) => o.voiceMs)),
  };
}
