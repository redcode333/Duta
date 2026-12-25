// Glossary words are looked for in the text itself, so the result does not
// depend on either model listing them as names.
import type { Facts } from "./check";

type Term = { term: string; keepAs: string };

// Is the word in the text, not merely part of a longer Latin-script word?
export function mentions(text: string, word: string): boolean {
  const escaped = word.normalize("NFC").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<!\\p{Script=Latin})${escaped}(?!\\p{Script=Latin})`, "iu").test(text.normalize("NFC"));
}

export function withGlossary(input: {
  originalText: string;
  translation: string;
  glossary: Term[];
  original: Facts;
  back: Facts;
}): { original: Facts; back: Facts } {
  const { originalText, translation, glossary } = input;
  const listed = new Set(glossary.flatMap((g) => [g.term, g.keepAs]).map((w) => w.toLowerCase()));
  const others = (facts: Facts) => facts.names.filter((n) => !listed.has(n.value.toLowerCase()));
  // Whether it was denied is still the model's reading; code only settles
  // whether the word is there.
  const entry = (facts: Facts, g: Term, value: string) => ({
    value,
    negated: facts.names.some(
      (n) => n.negated && [g.term, g.keepAs].some((w) => w.toLowerCase() === n.value.toLowerCase()),
    ),
  });

  const said = glossary.filter((g) => mentions(originalText, g.term) || mentions(originalText, g.keepAs));
  const kept = said.filter((g) => mentions(translation, g.keepAs));

  return {
    original: { ...input.original, names: [...others(input.original), ...said.map((g) => entry(input.original, g, g.term))] },
    back: { ...input.back, names: [...others(input.back), ...kept.map((g) => entry(input.back, g, g.keepAs))] },
  };
}
