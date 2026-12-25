// Things English says that code reads better than a model does: a time that is
// not one day ("this weekend"), and a "not" that denies a name or a number
// rather than a verb. Other languages match nothing here and are handled as
// they were before.
import type { Facts } from "./check";

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = "january february march april may june july august september october november december".split(" ");

// Ways of saying tonight, including how it comes back from another language.
const TONIGHT = /\btonight\b|\bthis (?:evening|night)\b|\b(?:at night|in the evening) today\b|\btoday (?:at night|in the evening)\b/g;
const SPAN = /\b(this|next|last)(?: coming)? (week[- ]?end|week|month|year)\b/g;
const NEXT_DAY = new RegExp(`\\bnext (${WEEKDAYS.join("|")})\\b`, "g");
const NEXT_ONE = /\b(?:next|following) one\b/g;

// A month with no day beside it. "May" and "march" are also verbs, so they need
// a word such as "in" or "from" before them.
function months(text: string): string[] {
  return MONTHS.filter((month) =>
    [...text.matchAll(new RegExp(`\\b${month}\\b`, "g"))].some(({ index }) => {
      const before = text.slice(0, index);
      if (/\d(?:st|nd|rd|th)?(?: of)? $/.test(before)) return false;
      if (/^,? (?:the )?\d{1,2}(?:st|nd|rd|th)?\b/.test(text.slice(index + month.length))) return false;
      return !["may", "march"].includes(month) || /\b(?:in|from|by|until|since|this|next|last|of|before|after) $/.test(before);
    }),
  );
}

export function unclearPhrases(text: string): string[] {
  const lower = text.toLowerCase();
  const found = [
    ...(lower.match(TONIGHT) ? ["tonight"] : []),
    ...[...lower.matchAll(SPAN)].map(([, which, span]) => `${which} ${span.replace(/week[- ]end/, "weekend")}`),
    ...[...lower.matchAll(NEXT_DAY)].map(([phrase]) => phrase),
    ...(lower.match(NEXT_ONE) ? ["next one"] : []),
    ...months(lower),
  ];
  return [...new Set(found)].sort();
}

const shift = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

// Models list an unclear phrase as a date, or guess a day for it, or leave it
// out. The phrases themselves are compared by the dates rule, so here both the
// entry and the guess are dropped. Takes dates already counted from today.
export function withoutUnclearDates(text: string, today: string, dates: Facts["dates"]): Facts["dates"] {
  const phrases = unclearPhrases(text);
  if (!phrases.length) return dates;
  const rest = text.toLowerCase().replace(TONIGHT, " ").replace(NEXT_DAY, " ");
  const guesses = new Set<string>();
  if (phrases.includes("tonight") && !/\btoday\b/.test(rest)) guesses.add(today);
  WEEKDAYS.forEach((day, weekday) => {
    if (!phrases.includes(`next ${day}`) || new RegExp(`\\b${day}\\b`).test(rest)) return;
    const ahead = (weekday - new Date(`${today}T00:00:00Z`).getUTCDay() + 7) % 7;
    guesses.add(shift(today, ahead)).add(shift(today, ahead + 7));
  });
  // A date written as 3/4 is unclear for another reason, and stays.
  const numbered = /\d{1,2}[/.]\d{1,2}\b/.test(text);
  return dates.filter((d) => !guesses.has(d.value) && (numbered || d.value !== "ambiguous"));
}

const NEGATION = /\b(?:not|no|never|none|nobody|nothing|neither|nor|without)\b|n['’]t\b|\bcannot\b/gi;

// "Call Ben, not Sam": every "not" follows a comma and something in the facts
// is denied, so it is that thing which is denied and no verb.
export function withoutContrastNegations(text: string, facts: Facts): Facts {
  const all = text.match(NEGATION)?.length ?? 0;
  const contrasts = text.match(/[,;–—] *(?:and |but )?not\b/gi)?.length ?? 0;
  const denied = [facts.numbers, facts.money, facts.dates, facts.times, facts.names].some((list) =>
    list.some((item) => item.negated),
  );
  return contrasts > 0 && contrasts === all && denied ? { ...facts, negations: [] } : facts;
}

const HELPER = "(?:can|could|will|would|is|was|does|did|has|had|should|must|may|might)";
const CANNOT = `(?:${HELPER}n['’]t|ca?n['’]t|won['’]t|cannot|${HELPER} not)(?!\\p{L})`;

// "Thomas can't drive you, but Clara can": readers disagree about whether Thomas
// is a denied name. Who can and who can't is written right after each name, so
// it is read from there. Then the same two people changing places is a change.
export function withWhoCannot(text: string, facts: Facts): Facts {
  const stands = (name: string) => {
    const word = `(?<!\\p{L})${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`;
    const cannot = new RegExp(`${word} ${CANNOT}`, "iu").test(text);
    const can = new RegExp(`${word} (?!${CANNOT})${HELPER}(?!\\p{L})`, "iu").test(text);
    // Someone who both can and can't is left to the readers.
    return cannot === can ? undefined : cannot;
  };
  const known = facts.names.map((n) => stands(n.value));
  if (!known.includes(true) || !known.includes(false)) return facts;
  return { ...facts, names: facts.names.map((n, i) => ({ ...n, negated: known[i] ?? n.negated })) };
}

// To drive someone is to take them. "Don't drive" on its own stays as it is.
export function withDrivenPeople(text: string, facts: Facts): Facts {
  if (!/\bdrive (?:you|me|him|her|us|them)\b/i.test(text)) return facts;
  return { ...facts, negations: facts.negations.map((n) => (n.action.trim().toLowerCase() === "drive" ? { ...n, action: "take" } : n)) };
}
