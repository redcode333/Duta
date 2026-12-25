// Comparing two readings of the same original. They agree when the meaning
// check itself would find no difference between them.
import { failed, parseNumberWords, READS_NUMBERS, resolveDate, runRules, type Context, type Facts, type Rule } from "./check";
import { withSpokenCurrencies } from "./currency";
import { withDrivenPeople, withoutContrastNegations, withoutUnclearDates, withWhoCannot } from "./phrases";

// The rules that depend on what was read in the original.
export const FACT_RULES: Rule[] = ["negation", "numbers", "money", "dates", "times", "names", "coverage"];

// How often each number is written in a text, as digits or in words.
function written(text: string, lang: string) {
  const counts = new Map<number, number>();
  const tokens = text.toLowerCase().match(/\d+(?:,\d{3})*(?:\.\d+)?|[\p{L}\p{M}'’-]+/gu) ?? [];
  for (let i = 0; i < tokens.length; ) {
    // The longest run that is one number: "two hundred and five" is not a 2.
    let size = Math.min(6, tokens.length - i);
    let value: number | null = null;
    for (; size > 0; size--) {
      value = parseNumberWords(tokens.slice(i, i + size).join(" "), lang);
      if (value !== null) break;
    }
    if (value !== null) counts.set(value, (counts.get(value) ?? 0) + 1);
    i += Math.max(size, 1);
  }
  return counts;
}

// A reader may list the 6 of "six in the morning" as a time and again as a
// number. A number is dropped only when every place it is written is already
// taken by a time, a date or an amount, so in "6 people at 6 am" one 6 stays.
// The other text (the back-translation, or the original) must also write it as
// often: "25 people come tomorrow" delivered as "People come tomorrow" has lost
// its 25, even though tomorrow is the 25th.
// Where the number words of a language cannot be read, nothing is dropped.
export function withoutCountedTwice(text: string, lang: string, facts: Facts, other = text): Facts {
  if (!facts.numbers.length || !READS_NUMBERS.includes(lang.split("-")[0])) return facts;
  const counts = written(text, lang);
  const elsewhere = written(other, lang);
  const taken = (n: number) =>
    facts.times.filter(({ value }) => {
      const hour = Number(/^(\d{1,2}):/.exec(value)?.[1] ?? NaN);
      return n === hour || (hour > 12 && n === hour - 12) || (hour === 0 && n === 12);
    }).length +
    facts.dates.filter(({ value }) => Number(/-(\d{2})$/.exec(value)?.[1] ?? NaN) === n).length +
    facts.money.filter(({ amount }) => amount === n).length;
  const numbers = facts.numbers.filter(({ value }) => {
    const places = counts.get(value) ?? 0;
    return !(places > 0 && taken(value) >= places && (elsewhere.get(value) ?? 0) >= places);
  });
  return numbers.length === facts.numbers.length ? facts : { ...facts, numbers };
}

const MONTH = "january|february|march|april|may|june|july|august|september|october|november|december";
const WHEN = `(?:(?:${MONTH}) \\d{1,2}(?:st|nd|rd|th)?|(?:the )?\\d{1,2}(?:st|nd|rd|th)?(?: (?:of )?(?:${MONTH}))?|sunday|monday|tuesday|wednesday|thursday|friday|saturday|today|tomorrow)`;
const MOVED = /\b(?:mov|chang|shift|postpon|reschedul|transferr?|brought forward|push|goe?s|went)/i;
const FROM_TO = new RegExp(`\\bfrom (${WHEN}) (?:on )?to (${WHEN})\\b`, "i");
const TO_FROM = new RegExp(`\\bto (${WHEN}),? (?:instead of )?from (${WHEN})\\b`, "i");

// A date as written, "14 January" or "the 21st", in the form resolveDate takes.
function dayOf(written: string, other: string): string {
  const day = /\d{1,2}/.exec(written)?.[0];
  if (!day) return written.toLowerCase();
  // In "from 14 to 21 January" the month belongs to both.
  const month = new RegExp(MONTH, "i").exec(written)?.[0] ?? new RegExp(MONTH, "i").exec(other)?.[0];
  if (!month) return `day ${day}`;
  return `--${String(MONTH.split("|").indexOf(month.toLowerCase()) + 1).padStart(2, "0")}-${day.padStart(2, "0")}`;
}

// "Moves from the 14th to the 21st": which is the old day and which the new is
// read from the words. Readers mark the old one as denied, or the new, or
// neither, and disagree about one and the same sentence.
function withMove(text: string, today: string, dates: Facts["dates"]): Facts["dates"] {
  if (!MOVED.test(text)) return dates;
  const forward = FROM_TO.exec(text);
  const backward = forward ? null : TO_FROM.exec(text);
  const [old, next] = forward ? [forward[1], forward[2]] : backward ? [backward[2], backward[1]] : [];
  if (!old || !next) return dates;
  const was = resolveDate(dayOf(old, next), today);
  const is = resolveDate(dayOf(next, old), today);
  if (was === "ambiguous" || is === "ambiguous" || was === is) return dates;
  // A "not" on the new day is a real contradiction and stays.
  const denied = new RegExp(`\\bnot (?:on |until )?${WHEN}`, "i").test(text);
  if (denied) return dates;
  return [...dates.filter((d) => d.value !== was && d.value !== is), { value: was, negated: true }, { value: is, negated: false }];
}

const DAY = /\b(today|tomorrow|yesterday|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/gi;

// A reader may leave "today" out of "good work today". A day that is plainly
// written counts as read, and one said twice counts once. A day after "last",
// "next" or a "not" needs more than its name, so it is left to the reader.
function saidOnce(text: string, today: string, dates: Facts["dates"]): Facts["dates"] {
  const all = [...dates];
  for (const { 0: day, index } of text.matchAll(DAY)) {
    if (/\b(?:last|next|not|never|no|nor)\b[^.,;:!?]{0,12}$/i.test(text.slice(Math.max(0, index - 20), index))) continue;
    const value = resolveDate(day, today);
    if (!all.some((d) => d.value === value)) all.push({ value, negated: false });
  }
  return all.filter((d, i) => all.findIndex((o) => o.value === d.value && o.negated === d.negated) === i);
}

// The same treatment for every reading: currencies as named, dates counted
// from the day the message was sent, unclear phrases and contrasting "not"s
// read from the text.
export function prepare(text: string, today: string, facts: Facts, lang = "", other = text): Facts {
  const spoken = withSpokenCurrencies(text, facts);
  const read = spoken.dates.map((d) => ({ ...d, value: resolveDate(d.value, today) }));
  const dates = withMove(text, today, saidOnce(text, today, read));
  const once = withoutCountedTwice(text, lang, { ...spoken, dates }, other);
  const people = withDrivenPeople(text, withWhoCannot(text, once));
  return withoutContrastNegations(text, { ...people, dates: withoutUnclearDates(text, today, dates) });
}

export function agree(
  a: Facts,
  b: Facts,
  about: { originalText: string; today: string; sourceLang?: string; glossary: { term: string; keepAs: string }[] },
): boolean {
  // Glossary words are settled by code later, so a reading may list them or not.
  const kept = new Set(about.glossary.flatMap((g) => [g.term, g.keepAs]).map((w) => w.toLowerCase()));
  const ready = (facts: Facts) => {
    const prepared = prepare(about.originalText, about.today, facts, about.sourceLang);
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
