// Counts the sentences of a text from its punctuation, in every language Dūta
// speaks. The models count too, but a model that skips a sentence while reading
// skips it while counting, so this count is the one that can be trusted.

// An end mark, any closing quotes, and whatever follows.
const END = /(?<=[.!?…。！？؟।]["'”’»)]*)\s*(?=[^\s.!?…。！？؟।"'”’»)])/u;
// "Mr. Chen", "No. 12", "a.m." and "J. Smith" do not end a sentence.
const SHORT = /(?:^|\s)(?:mr|mrs|ms|dr|st|no|vs|sr|sra|dra|ud|uds|gng|bb|[ap]\.\s?m|\p{L})\.$/iu;

export function countSentences(text: string): number {
  let count = 0;
  let before = "";
  for (const part of text.trim().split(END)) {
    // 9.30 and 1.200 are one number.
    const inside = /\d\.$/.test(before) && /^\d/.test(part);
    const starts = !before || (!SHORT.test(before.trim()) && !inside);
    if (starts && /[\p{L}\p{N}]/u.test(part)) count++;
    before = part;
  }
  return count;
}
