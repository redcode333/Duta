// Checks every saved reply again with today's rules. No model is called.
//   npm run replay
import { readFileSync } from "node:fs";
import { failed, type Change, type Facts } from "../convex/meaning/check";
import { judgeAttempt } from "../convex/meaning/judge";
import { FACT_RULES } from "../convex/meaning/readings";
import { parseWording } from "../convex/meaning/replies";

type SavedChange = { said: string; cameBack: string; sameMeaning: boolean };

export type Saved = {
  sentOn: string;
  space: "family" | "home" | "work";
  sourceLang: string;
  text: string;
  planted: string | null;
  glossary: { term: string; keepAs: string }[];
  verdictThen: string;
  originalFacts: Facts;
  secondReading?: Facts | null;
  attempts: {
    targetLang: string;
    listenerRole: "elder" | "adult" | "child" | "helper" | "lead" | "worker";
    translation: string;
    translationFormal: boolean | null;
    backTranslation: string;
    backFacts: Facts;
    wording: SavedChange[] | null;
  }[];
  run: string | null;
};

// The word checker's reply to today's question about one pair of texts.
export type Label = { original: string; back: string; model: string; reply: string };

export const read = <T>(file: string): T => JSON.parse(readFileSync(new URL(`../testdata/${file}`, import.meta.url), "utf8"));

// The replies saved back then only said same or not. Where today's question was
// asked about the same texts, its three-way answer is used instead.
export function wordingFor(message: Saved, labels: Label[]): Change[] | null {
  const attempt = message.attempts[0];
  const asked = labels.find((l) => l.original === message.text && l.back === attempt.backTranslation);
  if (asked) return parseWording(asked.reply).changes;
  return attempt.wording?.map(({ said, cameBack, sameMeaning }) => ({ said, cameBack, label: sameMeaning ? "same" : "different" })) ?? null;
}

// What the check says about the first translation of a saved message.
export function recheck(message: Saved, labels: Label[]) {
  const attempt = message.attempts[0];
  const judge = (originalFacts: Facts, unreadable: boolean) =>
    judgeAttempt({
      originalText: message.text,
      sourceLang: message.sourceLang,
      today: message.sentOn,
      space: message.space,
      glossary: message.glossary,
      ...attempt,
      originalFacts,
      unreadable,
      wording: wordingFor(message, labels),
      repaired: false,
    }).filter(failed);
  const failures = judge(message.originalFacts, false);
  // A fact failed: go by the reading that was settled on then, if there is one.
  if (message.secondReading === undefined || !failures.some((f) => FACT_RULES.includes(f.rule))) return failures;
  return judge(message.secondReading ?? message.originalFacts, message.secondReading === null);
}

// Would the check let this through if the words raised nothing?
export const needsWordCheck = (message: Saved) =>
  !recheck(message, [{ original: message.text, back: message.attempts[0].backTranslation, model: "none", reply: '{"changes":[]}' }]).length;

export function replay(messages: Saved[], labels: Label[]) {
  const run = messages.filter((m) => m.run !== null);
  const results = run.map((message) => ({ message, failures: recheck(message, labels) }));
  const correct = results.filter((r) => r.message.planted === null);
  const passed = correct.filter((r) => r.message.verdictThen === "pass");
  return {
    blockedThen: correct.filter((r) => r.message.verdictThen === "fail"),
    // Only the first translation is judged here, so the ones that needed a
    // second translation back then are counted apart.
    passedThen: passed.filter((r) => r.message.attempts.length === 1),
    repairedThen: passed.filter((r) => r.message.attempts.length > 1),
    planted: results.filter((r) => r.message.planted !== null),
  };
}

if (process.argv[1]?.endsWith("replay.ts")) {
  const messages = read<Saved[]>("replies.json");
  const labels = read<Label[]>("wording-labels.json");
  const pairs = messages.filter((m) => m.run !== null);
  const asked = pairs.filter((m) => labels.some((l) => l.original === m.text && l.back === m.attempts[0].backTranslation));
  console.log(`word checker asked about ${asked.length} of ${pairs.length} saved messages: ${[...new Set(labels.map((l) => l.model))].join(", ")}`);
  for (const [title, used] of [["with the saved wording answers only", []], ["with the new wording labels", labels]] as const) {
    const { blockedThen, passedThen, repairedThen, planted } = replay(messages, [...used]);
    console.log(`\n=== ${title} ===`);
    console.log(`blocked then, pass now: ${blockedThen.filter((r) => !r.failures.length).length} of ${blockedThen.length}`);
    console.log(`passed at once then, still pass: ${passedThen.filter((r) => !r.failures.length).length} of ${passedThen.length}`);
    console.log(`needed a second translation then, first one passes now: ${repairedThen.filter((r) => !r.failures.length).length} of ${repairedThen.length}`);
    console.log(`planted mistakes caught: ${planted.filter((r) => r.failures.length).length} of ${planted.length}`);
    const words = planted.filter((r) => needsWordCheck(r.message));
    console.log(`  caught by code alone: ${planted.length - words.length} of ${planted.length - words.length}`);
    console.log(`  need the word check: ${words.filter((r) => r.failures.length).length} of ${words.length} caught`);
    if (!used.length) continue;
    for (const [name, rows] of [["was blocked", blockedThen], ["planted", planted], ["passed then", passedThen.filter((r) => r.failures.length)]] as const) {
      for (const { message, failures } of rows) {
        const why = failures.map((f) => `${f.rule}: ${f.expected} / ${f.found}`).join("; ");
        console.log(`${name.padEnd(12)} ${failures.length ? "BLOCKED" : "passes "}  ${message.text}${why ? `  [${why}]` : ""}`);
      }
    }
  }
}
