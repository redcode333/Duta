// Is a text written in the language it is supposed to be in? A cheap test in
// code: the script for languages with their own, and telltale everyday words for
// those written in Latin letters. With no evidence either way, the text passes.

const SCRIPTS: Record<string, RegExp> = {
  ar: /\p{Script=Arabic}/gu,
  zh: /\p{Script=Han}/gu,
  ko: /\p{Script=Hangul}/gu,
  hi: /\p{Script=Devanagari}/gu,
  ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu,
};

// Words common in one of these languages and not in the others.
const WORDS: Record<string, Set<string>> = {
  en: new Set(
    "the is are am be i i'm i'll you your we they he she it it's not don't and of to will now on at for with this that have has please my today tomorrow monday tuesday wednesday thursday friday saturday sunday".split(" "),
  ),
  es: new Set(
    "el la les los las un una es son está estoy que y de del en por para con ahora voy vengo vas tu tus usted mi su se lo le pero hoy mañana lunes martes miércoles jueves viernes sábado domingo".split(" "),
  ),
  tl: new Set(
    "ang ng mga sa ako ikaw ka ko mo siya kami tayo kayo sila hindi po opo na ay ba lang naman ngayon bukas kahapon lunes martes miyerkules huwebes biyernes sabado linggo".split(" "),
  ),
  fr: new Set(
    "le la les un une est sont je tu il elle nous vous ils et de du des en dans on pour avec ne pas que qui se ce cette mon votre vos ton sur au aux demain aujourd'hui lundi mardi mercredi jeudi vendredi samedi dimanche c'est j'ai n'est".split(" "),
  ),
  de: new Set(
    "der das dem ein eine einen ist sind nicht und ich du er sie es wir ihr am zu mit auf für von will bitte heute morgen montag dienstag mittwoch donnerstag freitag samstag sonntag kein keine mein dein um".split(" "),
  ),
  pt: new Set(
    "os uma são está estou não você eu em com de da das dos na ao que por para se tu meu minha seu sua hoje amanhã isso é segunda terça quarta quinta sexta sábado domingo".split(" "),
  ),
};

export function isWrittenIn(text: string, lang: string): boolean {
  const base = lang.split("-")[0];
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (letters === 0) return true;

  const share = (script: RegExp) => (text.match(script)?.length ?? 0) / letters;
  // Chinese and Japanese share characters; only Japanese has kana. A word or two
  // of Japanese may have none.
  const kana = share(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu);
  if (base === "ja" && letters > 6 && kana === 0) return false;
  if (base === "zh" && kana > 0.2) return false;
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

// Which language a message is really in. People who know several do not always
// use the one they chose. The chosen one stands unless the words say otherwise:
// another script, or at least two telltale words of one other language.
export function spokenLanguage(text: string, chosen: string): string {
  const base = chosen.split("-")[0];
  if (isWrittenIn(text, base)) return base;
  const words = text.normalize("NFC").toLowerCase().replace(/’/g, "'").match(/[\p{L}']+/gu) ?? [];
  const latin = Object.entries(WORDS)
    .map(([lang, list]) => ({ lang, count: words.filter((w) => list.has(w)).length }))
    .sort((a, b) => b.count - a.count);
  const script = ["ja", "zh", "ar", "ko", "hi"].find((lang) => isWrittenIn(text, lang));
  if (script) return script;
  return latin[0].count >= 2 && latin[0].count > latin[1].count && isWrittenIn(text, latin[0].lang) ? latin[0].lang : base;
}
