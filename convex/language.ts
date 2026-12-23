// Is a text written in the language it is supposed to be in? A cheap test in
// code: the script for languages with their own, and telltale everyday words for
// those written in Latin letters. With no evidence either way, the text passes.

const SCRIPTS: Record<string, RegExp> = {
  ar: /\p{Script=Arabic}/gu,
  zh: /\p{Script=Han}/gu,
  ko: /\p{Script=Hangul}/gu,
  hi: /\p{Script=Devanagari}/gu,
};

// Words common in one of these languages and not in the others.
const WORDS: Record<string, Set<string>> = {
  en: new Set(
    "the is are am be i i'm i'll you your we they he she it it's not don't and of to will now on at for with this that have has please my today tomorrow monday tuesday wednesday thursday friday saturday sunday".split(" "),
  ),
  es: new Set(
    "el la los las un una es son está estoy que y de del en por para con ahora voy vengo vas tu tus usted mi su se lo le pero hoy mañana lunes martes miércoles jueves viernes sábado domingo".split(" "),
  ),
  tl: new Set(
    "ang ng mga sa ako ikaw ka ko mo siya kami tayo kayo sila hindi po opo na ay ba lang naman ngayon bukas kahapon lunes martes miyerkules huwebes biyernes sabado linggo".split(" "),
  ),
};

export function isWrittenIn(text: string, lang: string): boolean {
  const base = lang.split("-")[0];
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (letters === 0) return true;

  const share = (script: RegExp) => (text.match(script)?.length ?? 0) / letters;
  // Names are often left in Latin letters, so half is enough.
  if (SCRIPTS[base]) return share(SCRIPTS[base]) >= 0.5;
  if (share(/\p{Script=Latin}/gu) < 0.5) return false;

  const own = WORDS[base];
  if (!own) return true;
  const words = text.normalize("NFC").toLowerCase().replace(/’/g, "'").match(/[\p{L}']+/gu) ?? [];
  // Words shared between two lists (lunes, martes) are evidence for both.
  const count = (list: Set<string>) => words.filter((w) => list.has(w)).length;
  const mine = count(own);
  return Object.entries(WORDS).every(([other, list]) => other === base || count(list) <= mine);
}
