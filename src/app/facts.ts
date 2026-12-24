// What the check compared, as the short labels under a message.
import { RULES, type Check } from "../view";

const SHOWN = ["negation", "numbers", "money", "dates", "times", "names"];

const day = new Intl.DateTimeFormat("en", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
const plain = (value: string) => value.replace(/\d{4}-\d{2}-\d{2}/g, (date) => day.format(new Date(date)));

export function chips(checks: Check[]) {
  const facts = checks.filter((c) => SHOWN.includes(c.rule));
  const broken = facts.filter((c) => !c.passed && !c.notChecked);
  if (broken.length) {
    return broken.map((c) => ({ text: c.rule === "negation" ? "“not”" : `${plain(c.expected)} → ${plain(c.found)}`, kept: false }));
  }
  return facts
    .filter((c) => c.passed && c.expected !== "none")
    .map((c) => ({ text: c.rule === "negation" ? "“not”" : plain(c.expected), kept: true }));
}

export function held(checks: Check[]) {
  const first = checks.find((c) => !c.passed);
  if (!first) return "Not sent.";
  return first.notChecked ? "Not sent. The words could not be checked." : `Not sent. ${RULES[first.rule]?.broke ?? "The meaning changed"}.`;
}
