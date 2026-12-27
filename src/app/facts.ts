// What the check compared, as the short labels under a message.
import { RULES, type Check } from "../shared/view";

const SHOWN = ["negation", "numbers", "money", "dates", "times", "names"];

// "2026-12-26, not 2026-12-25" as a reader of that language would see it.
export const readable = (value: string, lang = "en", dated = true) => {
  const day = new Intl.DateTimeFormat(lang, { weekday: "long", ...(dated && { month: "long", day: "numeric" }), timeZone: "UTC" });
  const own = lang === "en" ? value : value.replace(/\bnot (?=\S)/g, "≠ ").replace(/^none$/, "–");
  return own.replace(/\d{4}-\d{2}-\d{2}/g, (date) => day.format(new Date(date)));
};
// The "not" of each language Dūta speaks.
const NOT: Record<string, string> = { en: "not", es: "no", tl: "hindi", ar: "لا", zh: "不", ko: "안", hi: "नहीं", fr: "pas", de: "nicht", pt: "não", ja: "ない" };

// `dated` is off for a kept example: the day it was made has passed, its weekday has not.
export function chips(checks: Check[], lang = "en", dated = true) {
  const plain = (value: string) => readable(value, lang, dated);
  const not = `“${NOT[lang]}”`;
  const facts = checks.filter((c) => SHOWN.includes(c.rule));
  const broken = facts.filter((c) => !c.passed && !c.notChecked);
  if (broken.length) {
    return broken.map((c) => ({ text: c.rule === "negation" ? not : `${plain(c.expected)} → ${plain(c.found)}`, kept: false }));
  }
  return facts
    .filter((c) => c.passed && c.expected !== "none")
    .map((c) => ({ text: c.rule === "negation" ? not : plain(c.expected), kept: true }));
}

export function held(checks: Check[]) {
  const first = checks.find((c) => !c.passed);
  if (!first) return "Not sent.";
  return first.notChecked ? "Not sent. The words could not be checked." : `Not sent. ${RULES[first.rule]?.broke ?? "The meaning changed"}.`;
}
