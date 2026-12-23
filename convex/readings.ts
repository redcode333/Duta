// Comparing two readings of the same original. They agree when the meaning
// check itself would find no difference between them.
import { failed, resolveDate, runRules, type Context, type Facts, type Rule } from "./check";
import { withSpokenCurrencies } from "./currency";
import { withoutContrastNegations, withoutUnclearDates } from "./phrases";

// The rules that depend on what was read in the original.
export const FACT_RULES: Rule[] = ["negation", "numbers", "money", "dates", "times", "names", "coverage"];

// The same treatment for every reading: currencies as named, dates counted
// from the day the message was sent, unclear phrases and contrasting "not"s
// read from the text.
export function prepare(text: string, today: string, facts: Facts): Facts {
  const spoken = withSpokenCurrencies(text, facts);
  const dates = spoken.dates.map((d) => ({ ...d, value: resolveDate(d.value, today) }));
  return withoutContrastNegations(text, { ...spoken, dates: withoutUnclearDates(text, today, dates) });
}

export function agree(
  a: Facts,
  b: Facts,
  about: { originalText: string; today: string; glossary: { term: string; keepAs: string }[] },
): boolean {
  // Glossary words are settled by code later, so a reading may list them or not.
  const kept = new Set(about.glossary.flatMap((g) => [g.term, g.keepAs]).map((w) => w.toLowerCase()));
  const ready = (facts: Facts) => {
    const prepared = prepare(about.originalText, about.today, facts);
    return { ...prepared, names: prepared.names.filter((n) => !kept.has(n.value.toLowerCase())) };
  };
  const context: Context = {
    space: "family",
    listenerRole: "adult",
    targetLang: "en",
    sourceLang: "en",
    originalText: about.originalText,
    backTranslation: about.originalText,
    glossary: [],
    translationFormal: true,
    wording: [],
  };
  // Both ways round, because some rules only ask that nothing was lost.
  const same = (x: Facts, y: Facts) =>
    !runRules(x, y, context).some((r) => failed(r) && FACT_RULES.includes(r.rule));
  return same(ready(a), ready(b)) && same(ready(b), ready(a));
}

// The first reading failed and a second was made. A third settles a
// disagreement. null means no two readings agree.
export function pickReading(
  first: Facts,
  second: Facts,
  third: Facts | null,
  same: (a: Facts, b: Facts) => boolean,
): Facts | null {
  if (same(first, second)) return first;
  if (third && same(third, first)) return first;
  if (third && same(third, second)) return second;
  return null;
}
