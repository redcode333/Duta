// A currency counts only when the text names it. Models guess which dirham or
// dollar was meant; code reads the words that were actually there.
import type { Facts } from "./check";

// ISO codes that share a name, and the ways that name is written.
const FAMILIES: { codes: string[]; words: string[] }[] = [
  { codes: ["USD", "AUD", "CAD", "SGD", "HKD", "NZD"], words: ["$", "dollar", "dólar", "dolar", "dolyar", "دولار", "美元", "美金", "달러", "डॉलर"] },
  { codes: ["PHP", "MXN", "COP", "ARS", "CLP"], words: ["₱", "peso", "piso", "بيسو", "比索", "페소", "पेसो"] },
  { codes: ["AED", "MAD"], words: ["dirham", "dírham", "درهم", "دراهم", "迪拉姆", "디르함", "दिरहम"] },
  { codes: ["INR", "PKR", "LKR", "NPR"], words: ["₹", "rupee", "rupia", "rupiya", "روبية", "卢比", "루피", "रुपय", "रुपए", "रुपये"] },
  { codes: ["GBP", "EGP"], words: ["£", "pound", "libra", "جنيه", "英镑", "파운드", "पाउंड"] },
  { codes: ["EUR"], words: ["€", "euro", "يورو", "欧元", "유로", "यूरो"] },
  { codes: ["CNY"], words: ["¥", "yuan", "元", "块", "يوان", "위안", "युआन"] },
  { codes: ["JPY"], words: ["¥", "yen", "日元", "ين", "엔", "येन"] },
  { codes: ["KRW"], words: ["₩", "won", "韩元", "وون", "원", "वॉन"] },
  { codes: ["SAR", "QAR"], words: ["riyal", "rial", "ريال", "里亚尔", "리얄", "रियाल"] },
  { codes: ["KWD", "JOD", "BHD", "IQD"], words: ["dinar", "دينار", "第纳尔", "디나르", "दीनार"] },
  { codes: ["THB"], words: ["฿", "baht", "泰铢", "바트"] },
  { codes: ["MYR"], words: ["ringgit", "林吉特"] },
];

// Words that say whose currency it is.
const COUNTRIES: [string, RegExp][] = [
  ["us", /\bU\.?S\.?(?![A-Za-z])|american|estadounidense|أمريكي|أميركي|미국|अमेरिकी/],
  ["moroccan", /moroccan|marroqu|مغربي|摩洛哥|모로코|मोरक्क/i],
  ["emirati", /emirati|\bUAE\b|emiratí|إماراتي|阿联酋|아랍에미리트/i],
  ["australian", /australian|australiano|澳|호주/i],
  ["canadian", /canadian|canadiense|加拿大|加元|캐나다/i],
  ["mexican", /mexican|mexicano|墨西哥|멕시코/i],
  ["philippine", /philippine|filipino|菲律宾|필리핀/i],
  ["indian", /\bindian\b|\bindio\b|هندي|印度|인도 |भारतीय/i],
  ["british", /british|sterling|británic|إسترليني|영국/i],
  ["egyptian", /egyptian|egipci|مصري|埃及|이집트/i],
  ["saudi", /saudi|saudí|سعودي|沙特|사우디/i],
  ["kuwaiti", /kuwaiti|kuwaití|كويتي|科威特|쿠웨이트/i],
  ["hong kong", /hong kong|港元|港币|홍콩/i],
];

const SYMBOLS: Record<string, string> = { $: "USD", "€": "EUR", "£": "GBP", "¥": "CNY", "₹": "INR", "₱": "PHP" };

function says(text: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Latin words must stand alone, with or without a plural ending.
  const latin = /^\p{Script=Latin}+$/u.test(word);
  return new RegExp(latin ? `(?<!\\p{L})${escaped}(es|s)?(?!\\p{L})` : escaped, "iu").test(text);
}

// The currency as the text names it, or null when it names none.
export function namedCurrency(text: string, currency: string): string | null {
  const given = currency.trim().toUpperCase();
  const code = SYMBOLS[given] ?? given;
  // Written as a code, such as "AED 50".
  if (/^[A-Z]{3}$/.test(code) && new RegExp(`\\b${code}(?![A-Za-z])`).test(text)) return code;
  const family = FAMILIES.find((f) => f.codes.includes(code));
  // A currency we have no words for is kept as it is, so it is still compared.
  if (!family) return code;
  if (!family.words.some((word) => says(text, word))) return null;
  const countries = family.codes.length > 1 ? COUNTRIES.filter(([, seen]) => seen.test(text)).map(([name]) => name) : [];
  return [...countries, family.codes[0]].join(" ");
}

// Money in an unnamed currency is only a number.
export function withSpokenCurrencies(text: string, facts: Facts): Facts {
  const money: Facts["money"] = [];
  const numbers = [...facts.numbers];
  for (const item of facts.money) {
    const currency = namedCurrency(text, item.currency);
    if (currency) money.push({ ...item, currency });
    else if (!numbers.some((n) => n.value === item.amount && n.negated === item.negated)) {
      numbers.push({ value: item.amount, negated: item.negated });
    }
  }
  return { ...facts, money, numbers };
}
