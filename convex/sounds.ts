// "रवि" and "Ravi" are one name. Each script is read into rough Latin sounds and
// only the consonants are compared, so a likeness found here is a guess: it is
// offered back to the sender, and never acted on.
import { pinyin } from "pinyin-pro";

const table = (pairs: string) => new Map(pairs.split(" ").map((p) => [p[0], p.slice(1)] as const));

const DEVANAGARI = table(
  "कk खk गk घk ङn चj छj जj झj ञn टd ठd डd ढd णn तd थd दd धd नn पp फf बb भb मm यy रr लr वv शs षs सs हh " +
    "अa आa इi ईi उu ऊu एi ऐi ओu औu ाa िi ीi ुu ूu ेi ैi ोu ौu ंn ँn",
);
const ARABIC = table("اa أa إa آa عa بb تd ثd جj حh خk دd ذd رr زs سs شs صs ضd طd ظs غk فf قk كk لr مm نn هh ةa ىa پp ڤv");
const HANGUL_FIRST = "k k n d d r m b b s s - j j j k d b h".split(" ");
const HANGUL_MIDDLE = "a ai ia iai u i iu ii u ua uai ui iu u uu ui ui iu u ui i".split(" ");
const HANGUL_LAST = "- k k ks n nj n d r rk rm rb rs rd rb r m b bs s s n j j k d b -".split(" ");

export function scriptOf(word: string) {
  return /\p{Script=Devanagari}/u.test(word)
    ? "devanagari"
    : /\p{Script=Arabic}/u.test(word)
      ? "arabic"
      : /\p{Script=Hangul}/u.test(word)
        ? "hangul"
        : /\p{Script=Han}/u.test(word)
          ? "han"
          : "latin";
}

function latin(word: string): string {
  switch (scriptOf(word)) {
    case "devanagari":
      // A dot under ja makes it the z sound.
      return [...word.normalize("NFD").replace(/ज़/g, "स")].map((c) => DEVANAGARI.get(c) ?? "").join("");
    case "arabic":
      // waw and ya are consonants at the start of a word and vowels inside it.
      return [...word.normalize("NFC")].map((c, i) => (c === "و" ? (i ? "u" : "w") : c === "ي" ? (i ? "i" : "y") : (ARABIC.get(c) ?? ""))).join("");
    case "hangul":
      return [...word.normalize("NFC")]
        .map((c) => {
          const at = c.charCodeAt(0) - 0xac00;
          if (at < 0 || at > 11171) return "";
          return (HANGUL_FIRST[Math.floor(at / 588)] + HANGUL_MIDDLE[Math.floor(at / 28) % 21] + HANGUL_LAST[at % 28]).replace(/-/g, "");
        })
        .join("");
    case "han":
      return pinyin(word, { toneType: "none", type: "array" })
        .map((s) => s.replace(/^(zh|ch|q)/, "j").replace(/^x/, "s").replace(/^y(?=i)/, ""))
        .join("");
    default:
      return word;
  }
}

function key(word: string) {
  const s = latin(word)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .replace(/ph/g, "f")
    .replace(/sh/g, "s")
    .replace(/ch/g, "j")
    .replace(/th/g, "d")
    .replace(/[kg]h/g, "k")
    .replace(/ng/g, "n")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/x/g, "ks")
    .replace(/[cqg]/g, "k")
    .replace(/t/g, "d")
    .replace(/z/g, "s")
    .replace(/[pfvw]/g, "b")
    .replace(/l/g, "r")
    .replace(/(?<=.)h/g, "")
    .replace(/(?<=.)y/g, "i")
    .replace(/e/g, "i")
    .replace(/o/g, "u")
    .replace(/(.)\1+/g, "$1");
  const consonants = (/^[aiu]/.test(s) ? "a" : "") + s.replace(/[aiu]/g, "").replace(/(.)\1+/g, "$1");
  return { consonants, vowels: s.replace(/[^aiu]/g, "").replace(/(.)\1+/g, "$1") };
}

// Whether two words in different scripts could be one name.
export function soundsLike(said: string, name: string): boolean {
  if (scriptOf(said) === scriptOf(name)) return false;
  const [a, b] = [key(said), key(name)];
  if (!a.consonants || a.consonants !== b.consonants) return false;
  // One consonant is too little to go on by itself: the vowels must agree too.
  return a.consonants.length >= 2 || a.vowels === b.vowels;
}
