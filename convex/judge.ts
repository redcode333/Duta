// The verdict on one translation, from what the models said. No network and no
// database, so the backend and scripts/replay.ts run the very same code.
import { runRules, type Change, type Facts, type Result, type Role, type Space } from "./check";
import { withGlossary } from "./glossary";
import { prepare } from "./readings";

export type Attempt = {
  originalText: string;
  sourceLang: string;
  // The day the message was sent. Both sides count from it.
  today: string;
  space: Space;
  listenerRole: Role;
  targetLang: string;
  glossary: { term: string; keepAs: string }[];
  translation: string;
  translationFormal: boolean | null;
  originalFacts: Facts;
  backTranslation: string;
  backFacts: Facts;
  wording: Change[] | null;
  repaired: boolean;
  // No two readers agreed on what the original says.
  unreadable?: boolean;
};

// What the sender is told about one rule that held the message.
export const heldReason = (r: Result) =>
  r.notChecked ? r.note : `${r.note} (you said: ${r.expected}; came back as: ${r.found})`;

export function judgeAttempt(a: Attempt): Result[] {
  const both = withGlossary({
    originalText: a.originalText,
    translation: a.translation,
    glossary: a.glossary,
    original: a.originalFacts,
    back: a.backFacts,
  });
  const results = runRules(
    prepare(a.originalText, a.today, both.original, a.sourceLang, a.backTranslation),
    prepare(a.backTranslation, a.today, both.back, a.sourceLang, a.originalText),
    a,
  );
  if (a.unreadable) {
    results.push({
      rule: "reading",
      passed: false,
      expected: "two readings that agree",
      found: "three different readings",
      note: "what the message says could not be agreed on",
    });
  }
  return results;
}
