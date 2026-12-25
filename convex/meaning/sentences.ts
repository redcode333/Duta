// Counts the sentences of a text from its punctuation, in every language Dūta
// speaks. The models count too, but a model that skips a sentence while reading
// skips it while counting, so this count is the one that can be trusted.

// An end mark, any closing quotes, and whatever follows.
const END = /(?<=[.!?…。！？؟।]["'”’»)]*)\s*(?=[^\s.!?…。！？؟।"'”’»)])/u;
// "Mr. Chen", "No. 12", "a.m." and "J. Smith" do not end a sentence.
const SHORT = /(?:^|\s)(?:mr|mrs|ms|dr|st|vs|sr|sra|dra|ud|uds|gng|bb|mme|mlle|hr|fr|nr|[ap]\.\s?m|\p{L})\.$/iu;

// "No. 12" is a number, but "Answer yes or no." is a whole sentence.
const NUMBER = /(?:^|\s)no\.$/i;

// "am 24. Dezember" and "der 2. Stock" go on after the point.
const GOES_ON = /^(?:januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember|stock)(?!\p{L})/iu;

export function sentencesOf(text: string): string[] {
  const found: string[] = [];
  let before = "";
  for (const part of text.trim().split(END)) {
    // 9.30 and 1.200 are one number.
    const inside = (/\d\.$/.test(before) && (/^\d/.test(part) || GOES_ON.test(part))) || (NUMBER.test(before.trim()) && /^\d/.test(part));
    const starts = !before || (!SHORT.test(before.trim()) && !inside);
    if (/[\p{L}\p{N}]/u.test(part)) {
      if (starts || !found.length) found.push(part);
      else found[found.length - 1] += ` ${part}`;
    }
    before = part;
  }
  return found;
}

export const countSentences = (text: string) => sentencesOf(text).length;

// How much a sentence says: its words, or half its characters where words are
// written without spaces.
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu;
const size = (sentence: string) =>
  (sentence.match(UNSPACED)?.length ?? 0) / 2 + (sentence.replace(UNSPACED, " ").match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’:.,-]*/gu)?.length ?? 0);

// A sentence that came back as half of itself or less, such as "Answer only
// with OK." as "OK.": the translator did what it said instead of translating it.
// In 370 real translations the shortest honest one kept two thirds.
export function shrunken(original: string, back: string): { said: string; cameBack: string } | null {
  const said = sentencesOf(original);
  const came = sentencesOf(back);
  if (said.length !== came.length) return null;
  const at = said.findIndex((s, i) => size(s) >= 4 && size(came[i]) <= size(s) / 2);
  return at < 0 ? null : { said: said[at], cameBack: came[at] };
}
