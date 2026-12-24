// Puts the times AssemblyAI heard onto the words of the checked translation. The
// line shown is always the translation; if what was heard does not match it,
// there are no times and the line is shown whole.

export type Heard = { text: string; start: number; end: number };
export type Timed = Heard;

// Chinese has no spaces, so each character is a piece of its own.
const PIECE = /\p{Script=Han}[^\p{Script=Han}\p{L}\p{N}]*|(?:(?!\p{Script=Han})\S)+\s*/gu;

// Letters and digits only. Arabic vowel marks are optional, so they are dropped.
const plain = (text: string) =>
  text
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[^\p{L}\p{M}\p{N}]/gu, "");

export function timeLine(line: string, heard: Heard[]): Timed[] | null {
  const pieces = line.match(PIECE) ?? [];
  const said = pieces.map(plain);
  const words = heard.filter((w) => plain(w.text));
  if (!words.length || !said.some(Boolean)) return null;

  // For every letter heard, the word it was in.
  const owner: Heard[] = words.flatMap((w) => Array.from(plain(w.text), () => w));
  if (words.map((w) => plain(w.text)).join("") === said.join("")) {
    let at = 0;
    let last = words[0];
    return pieces.map((text, i) => {
      const length = Array.from(said[i]).length;
      const first = length ? owner[at] : last;
      last = length ? owner[at + length - 1] : last;
      at += length;
      return { text, start: first.start, end: last.end };
    });
  }
  // "8" heard where "ocho" was written: still one word for one word.
  const sameShape =
    words.length === pieces.length &&
    words.every((w, i) => plain(w.text) === said[i] || /\p{N}/u.test(plain(w.text) + said[i]));
  return sameShape ? pieces.map((text, i) => ({ text, start: words[i].start, end: words[i].end })) : null;
}
