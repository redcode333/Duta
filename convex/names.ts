// A name that has been through another script can come back spelled another
// way: Ana, 安娜, Anna. Only spellings that sound alike are accepted.
const SCRIPTS: Record<string, string> = { ar: "arabic", zh: "han", ko: "hangul", hi: "devanagari", ja: "kana" };

const base = (lang: string) => lang.toLowerCase().split("-")[0];
const script = (lang: string) => SCRIPTS[base(lang)] ?? "latin";

function sound(name: string, via: string): string {
  let s = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ph/g, "f")
    .replace(/c(?!h)|q/g, "k")
    .replace(/y/g, "i");
  // Arabic writes no difference between o and u, e and i, or p and b.
  if (via === "ar") s = s.replace(/o/g, "u").replace(/e/g, "i").replace(/p/g, "b");
  // Japanese writes no difference between l and r, b and v, or s and th.
  if (via === "ja") s = s.replace(/l/g, "r").replace(/v/g, "b").replace(/th/g, "s");
  return s.replace(/(.)\1+/g, "$1").replace(/([aeiou])h\b/g, "$1");
}

export function sameName(a: string, b: string, sourceLang: string, targetLang: string): boolean {
  if (a === b) return true;
  if (script(sourceLang) === script(targetLang)) return false;
  return sound(a, base(targetLang)) === sound(b, base(targetLang));
}
