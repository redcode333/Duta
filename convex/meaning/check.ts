// The meaning check. Plain functions: no network and no Convex imports, so the
// same code runs in the backend and in tests.

import { mentions } from "./glossary";
import { GUESSED, leavesHalfOpen, losesHalf, onTwelve, saysHalf } from "./halfDay";
import { isWrittenIn } from "./language";
import { sameName } from "./names";
import { unclearPhrases } from "./phrases";
import { countSentences, shrunken } from "./sentences";

// ---------------------------------------------------------------------------
// Normalizers: turn the different ways of saying a thing into one written form.
// ---------------------------------------------------------------------------

// Words for numbers in English, Spanish, Tagalog and Hindi (basic coverage).
function words(list: string, values: number[]): [string, number][] {
  return list.split(" ").map((word, i) => [word, values[i]]);
}
const upTo = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);
const tensFrom = (start: number) =>
  Array.from({ length: (100 - start) / 10 }, (_, i) => start + i * 10);

const NUMBER_WORDS: Record<string, Map<string, number>> = {
  en: new Map([
    ...words(
      "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen",
      upTo(19),
    ),
    ...words("twenty thirty forty fifty sixty seventy eighty ninety", tensFrom(20)),
    ["hundred", 100],
    ["thousand", 1000],
  ]),
  es: new Map([
    ...words(
      "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve",
      upTo(29),
    ),
    ...words("treinta cuarenta cincuenta sesenta setenta ochenta noventa", tensFrom(30)),
    ["un", 1],
    ["una", 1],
    ["cien", 100],
    ["ciento", 100],
    ["doscientos", 200],
    ["trescientos", 300],
    ["cuatrocientos", 400],
    ["quinientos", 500],
    ["seiscientos", 600],
    ["setecientos", 700],
    ["ochocientos", 800],
    ["novecientos", 900],
    ["mil", 1000],
  ]),
  tl: new Map([
    ...words("isa dalawa tatlo apat lima anim pito walo siyam sampu", upTo(10).slice(1)),
    ...words(
      "labing-isa labindalawa labintatlo labing-apat labinlima labing-anim labimpito labingwalo labinsiyam",
      upTo(19).slice(11),
    ),
    ...words(
      "dalawampu tatlumpu apatnapu limampu animnapu pitumpu walumpu siyamnapu",
      tensFrom(20),
    ),
    ["daan", 100],
    ["raan", 100],
    ["sandaan", 100],
    ["libo", 1000],
  ]),
  hi: new Map([
    ...words(
      "शून्य एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस",
      upTo(30),
    ),
    ...words("चालीस पचास साठ सत्तर अस्सी नब्बे", tensFrom(40)),
    ["पाँच", 5],
    ["छः", 6],
    ["सौ", 100],
    ["हज़ार", 1000],
    ["हजार", 1000],
  ]),
};

// Small joining words that carry no value: "thirty and one", "apat na raan".
const JOINERS: Record<string, string[]> = {
  en: ["and"],
  es: ["y"],
  tl: ["at", "'t", "na"],
  hi: [],
};

// Reads digits or number words. Returns null when the text is not one number.
export function parseNumberWords(text: string, lang: string): number | null {
  const clean = text.normalize("NFC").trim().toLowerCase();
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$|^\d+(\.\d+)?$/.test(clean)) {
    return Number(clean.replace(/,/g, ""));
  }
  const base = lang.split("-")[0];
  const table = NUMBER_WORDS[base];
  if (!table) return null;

  // Keep the hyphen inside Tagalog teens; elsewhere it only joins two words.
  const tokens = clean
    .replace(/'t\b/g, " 't")
    .split(base === "tl" ? /\s+/ : /[\s-]+/)
    .filter(Boolean);

  let total = 0;
  let current = 0;
  let seen = false;
  for (const token of tokens) {
    if (JOINERS[base].includes(token)) continue;
    let value = table.get(token);
    // Tagalog adds "ng" before the next word: "limang daan".
    if (value === undefined && base === "tl" && token.endsWith("ng")) {
      value = table.get(token.slice(0, -2));
    }
    if (value === undefined) return null;

    if (value === 1000) {
      total += (current || 1) * 1000;
      current = 0;
    } else if (value === 100 && current < 100) {
      current = (current || 1) * 100;
    } else {
      // Only "twenty" + "one" style pairs may stack below a hundred.
      const below = current % 100;
      if (below !== 0 && !(below >= 20 && below % 10 === 0 && value < 10)) {
        return null;
      }
      current += value;
    }
    seen = true;
  }
  return seen ? total + current : null;
}

const two = (n: number) => String(n).padStart(2, "0");

// Turns "8pm" or "8:00" into "HH:MM". Returns null when it is not a real time.
export function normalizeTime(text: string): string | null {
  const clean = text.trim().toLowerCase().replace(/\./g, "").replace(/\s+/g, "");
  const match = /^(\d{1,2})(?::(\d{2}))?(am|pm)?$/.exec(clean);
  if (!match) return null;
  const [, hourText, minuteText, half] = match;
  if (!half && minuteText === undefined) return null;
  let hour = Number(hourText);
  const minute = Number(minuteText ?? 0);
  if (half) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (half === "pm" ? 12 : 0);
  }
  if (hour > 23 || minute > 59) return null;
  return `${two(hour)}:${two(minute)}`;
}

// Turns a date into "YYYY-MM-DD", or "--MM-DD" when no year was said.
// Returns "ambiguous" when it could mean two days, or cannot be read at all.
export function normalizeDate(text: string): string {
  const clean = text.trim();
  const iso = /^(\d{4}|-)-(\d{2})-(\d{2})$/.exec(clean);
  if (iso) {
    return build(iso[1] === "-" ? null : Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }
  const slash = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?$/.exec(clean);
  if (!slash) return "ambiguous";
  const first = Number(slash[1]);
  const second = Number(slash[2]);
  const year = slash[3] ? Number(slash[3]) : null;
  if (first > 12) return build(year, second, first);
  if (second > 12 || first === second) return build(year, first, second);
  return "ambiguous";
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const NEARBY: Record<string, number> = { yesterday: -1, today: 0, tomorrow: 1 };

// Turns a date as it was said ("saturday", "day 27", "--01-02") into a full
// date, counting from the day the message was sent. Code does the counting so
// that a model never has to.
export function resolveDate(said: string, today: string): string {
  const clean = said.trim().toLowerCase();
  const now = Date.parse(`${today}T00:00:00Z`);
  const from = new Date(now);
  const shift = (days: number) => new Date(now + days * 86_400_000).toISOString().slice(0, 10);

  if (clean in NEARBY) return shift(NEARBY[clean]);

  const past = clean.startsWith("last ");
  const weekday = WEEKDAYS.indexOf(past ? clean.slice(5) : clean);
  if (weekday >= 0) {
    const ahead = (weekday - from.getUTCDay() + 7) % 7;
    return shift(past ? ahead - 7 : ahead);
  }

  // The next time that day of the month comes round.
  const bare = /^day (\d{1,2})$/.exec(clean);
  if (bare) {
    for (let months = 0; months < 3; months++) {
      const first = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months, 1));
      const date = build(first.getUTCFullYear(), first.getUTCMonth() + 1, Number(bare[1]));
      if (date !== "ambiguous" && date >= today) return date;
    }
    return "ambiguous";
  }

  const date = normalizeDate(clean);
  if (!date.startsWith("--")) return date;
  const [month, day] = date.slice(2).split("-").map(Number);
  const thisYear = build(from.getUTCFullYear(), month, day);
  return thisYear !== "ambiguous" && thisYear >= today ? thisYear : build(from.getUTCFullYear() + 1, month, day);
}

function build(year: number | null, month: number, day: number): string {
  // With no year, test against a leap year so 29 February stays possible.
  const date = new Date(Date.UTC(year ?? 2000, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return "ambiguous";
  }
  return `${year ?? "-"}-${two(month)}-${two(day)}`;
}


// ---------------------------------------------------------------------------
// The meaning check: compare the facts of the original message with the facts
// of the back-translation. Any rule that fails stops the message.
// ---------------------------------------------------------------------------

// A date, time, number, amount or name, and whether the message denies it:
// in "Saturday, not Friday" Friday is negated.
// The languages parseNumberWords can read number words in.
export const READS_NUMBERS = Object.keys(NUMBER_WORDS);

export type Item<T> = { value: T; negated: boolean };

export type Facts = {
  // action is a short lowercase base verb: "come", "pay", "give".
  negations: { action: string; negated: boolean }[];
  // Only numbers that are not already part of money, a date or a time. In
  // "$50 on the 24th at 8pm" this list is empty.
  numbers: Item<number>[];
  money: { amount: number; currency: string; negated: boolean }[];
  dates: Item<string>[]; // YYYY-MM-DD
  times: Item<string>[]; // HH:MM, 24 hour
  names: Item<string>[]; // people, places and other proper nouns
  sentenceCount: number;
};

export type Space = "family" | "home" | "work";
export type Role = "elder" | "adult" | "child" | "helper" | "lead" | "worker";

export type Context = {
  space: Space;
  listenerRole: Role;
  targetLang: string;
  // The sender's language, and the back-translation that should be in it.
  sourceLang: string;
  backTranslation: string;
  glossary: { term: string; keepAs: string }[];
  // Whether the translation the listener gets uses the polite "you". It is read
  // from the target-language text: a back-translation into a language such as
  // English cannot show it. null means it could not be told.
  translationFormal: boolean | null;
  // What the sender really said, to confirm quotes and names against.
  originalText: string;
  // Words that changed, as listed by a checking model. null: not checked.
  wording: Change[] | null;
  // This is a repaired translation, which may not bring in anything new.
  repaired?: boolean;
};

// "different" is another thing: another colour, object, person or place.
export type Change = { said: string; cameBack: string; label: "opposite" | "different" | "same" };

export type Rule =
  | "negation"
  | "numbers"
  | "money"
  | "dates"
  | "times"
  | "names"
  | "respect"
  | "coverage"
  | "language"
  | "wording"
  | "reading";

export type Result = {
  rule: Rule;
  passed: boolean;
  expected: string;
  found: string;
  note: string;
  // The rule could not be run. That is never a pass: the message is held.
  notChecked?: boolean;
};

// Many languages have one word for "he" and "she", so "him" can only come back
// as "him/her". That is the same person, not a changed word.
const PRONOUNS = new Set(["he", "him", "his", "she", "her", "hers"]);
function eitherPronoun(said: string, cameBack: string) {
  const offered = cameBack.toLowerCase().split(/\s*(?:\/|\bor\b)\s*/);
  return offered.length > 1 && offered.every((w) => PRONOUNS.has(w)) && offered.includes(said.toLowerCase());
}

export const failed = (r: Result) => !r.passed;

// What each space cares about most. These only decide which failures are listed
// first: every failed rule stops the message, in every space. Places are proper
// nouns, so the "names" rule covers them.
export const STRICT_RULES: Record<Space, Rule[]> = {
  family: ["respect", "names"],
  home: ["money", "times", "numbers", "negation"],
  work: ["dates", "money", "names"],
};

// Languages with a polite "you" that an elder should be given. Arabic is not
// one: the ordinary singular "you" is how elders are normally addressed.
const FORMAL_LANGUAGES = ["es", "fr", "de", "ko", "ja", "hi", "tl", "zh", "ta"];

const CURRENCY_SYMBOLS: Record<string, string> = {
  $: "USD",
  "€": "EUR",
  "£": "GBP",
  "¥": "JPY",
  "₹": "INR",
  "₱": "PHP",
};

const plain = (text: string) =>
  text.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

const show = (items: string[]) => items.join(", ") || "none";

// The things meant first, then the things denied: "50, not 15".
function listed(items: Item<string>[]): string {
  const sorted = (negated: boolean) =>
    items.filter((i) => i.negated === negated).map((i) => (negated ? `not ${i.value}` : i.value)).sort();
  return show([...sorted(false), ...sorted(true)]);
}

function result(
  rule: Rule,
  passed: boolean,
  expected: string,
  found: string,
  failNote: string,
): Result {
  return { rule, passed, expected, found, note: passed ? "" : failNote };
}

const SWAPPED = "what is meant and what is denied changed places";

// Both sides must hold the same values, the same number of times, each meant or
// denied as before. Order does not matter.
function sameItems(rule: Rule, a: Item<string>[], b: Item<string>[], failNote: string): Result {
  const expected = listed(a);
  const found = listed(b);
  const values = (items: Item<string>[]) => show(items.map((i) => i.value).sort());
  return result(rule, expected === found, expected, found, values(a) === values(b) ? SWAPPED : failNote);
}

// Readers name these differently for one act of coming to someone.
const SAME_ACTION: Record<string, string> = {
  visit: "come", go: "come", attend: "come",
  "switch off": "turn off", "shut off": "turn off", "power off": "turn off", "turn out": "turn off",
  "switch on": "turn on", "power on": "turn on",
  shut: "close", begin: "start", commence: "start", finish: "end", phone: "call", ring: "call", repair: "fix",
  utilize: "use", utilise: "use", purchase: "buy", speak: "talk",
};

function negation(original: Facts, back: Facts): Result {
  const action = (verb: string) => SAME_ACTION[plain(verb)] ?? plain(verb);
  // Only the verbs that are negated, listed without a "not" of their own.
  const negated = (facts: Facts) =>
    facts.negations.filter((n) => n.negated).map((n) => ({ value: action(n.action), negated: false }));
  const a = negated(original);
  const b = negated(back);
  const note = a.length === b.length ? "a 'not' may have moved" : "a 'not' was lost or added";
  return sameItems("negation", a, b, note);
}

function money(original: Facts, back: Facts): Result {
  const written = (facts: Facts) =>
    facts.money.map(({ amount, currency, negated }) => {
      const code = currency.trim().toUpperCase();
      return { value: `${amount} ${CURRENCY_SYMBOLS[code] ?? code}`, negated };
    });
  return sameItems("money", written(original), written(back), "amount or currency changed");
}

function dates(original: Facts, back: Facts, context: Context): Result {
  // "This weekend" is no one day. It only has to come back as it was said.
  const said = show(unclearPhrases(context.originalText));
  const came = show(unclearPhrases(context.backTranslation));
  if (said !== came) return result("dates", false, said, came, "an unclear date changed");
  const read = (facts: Facts) => facts.dates.map((d) => ({ ...d, value: normalizeDate(d.value) }));
  const a = read(original);
  const b = read(back);
  if ([...a, ...b].some((d) => d.value === "ambiguous")) {
    return result("dates", false, listed(original.dates), listed(back.dates), "date format unclear");
  }
  return sameItems("dates", a, b, "dates changed");
}

function times(original: Facts, back: Facts, context: Context): Result {
  const read = (facts: Facts) =>
    facts.times.map((t) => ({ ...t, value: normalizeTime(t.value) ?? "unclear" }));
  const a = read(original);
  const b = read(back);
  if ([...a, ...b].some((t) => t.value === "unclear")) {
    return result("times", false, listed(original.times), listed(back.times), "time format unclear");
  }
  // Said without morning or afternoon: it must come back just as open, and
  // whichever half a reader guessed does not count.
  if (a.length && context.sourceLang.startsWith("en") && leavesHalfOpen(context.originalText)) {
    const open = (items: Item<string>[]) => items.map((t) => ({ ...t, value: onTwelve(t.value) }));
    if (saysHalf(context.backTranslation)) {
      return result("times", false, listed(open(a)), listed(b), GUESSED);
    }
    return sameItems("times", open(a), open(b), "times changed");
  }
  if (a.length && context.sourceLang.startsWith("en") && losesHalf(context.originalText, context.backTranslation)) {
    const bare = b.map((t) => ({ ...t, value: `${onTwelve(t.value)} am/pm?` }));
    return result("times", false, listed(a), listed(bare), "am or pm was lost");
  }
  return sameItems("times", a, b, "times changed");
}

// Every name in the original, glossary words included, must still be there, and
// be meant or denied as before.
function names(original: Facts, back: Facts, context: Context): Result {
  const forms = (name: string) => {
    const all = [plain(name)];
    for (const { term, keepAs } of context.glossary) {
      if ([plain(term), plain(keepAs)].includes(all[0])) all.push(plain(term), plain(keepAs));
    }
    return all;
  };
  const alike = (accepted: string[], name: string) =>
    accepted.some((a) => sameName(a, plain(name), context.sourceLang, context.targetLang));
  const polarity = (facts: Facts, accepted: string[]) =>
    [...new Set(facts.names.filter((n) => alike(accepted, n.value)).map((n) => n.negated))].sort().join();
  // The second reader may leave a name off its list while the words still carry
  // it. Only where nothing is denied: there, being written is enough.
  const plainly = original.names.every((n) => !n.negated) && back.names.every((n) => !n.negated);
  const changed = original.names.filter(({ value }) => {
    const now = polarity(back, forms(value));
    if (now === "" && plainly && forms(value).some((form) => mentions(context.backTranslation, form))) return false;
    return polarity(original, forms(value)) !== now;
  });
  const gone = changed.some(({ value }) => polarity(back, forms(value)) === "");
  const added = context.repaired
    ? back.names.filter(
        ({ value }) =>
          !original.names.some((n) => alike(forms(n.value), value)) && !mentions(context.originalText, value),
      )
    : [];
  return result(
    "names",
    changed.length === 0 && added.length === 0,
    listed(original.names),
    listed(back.names),
    added.length ? "a name was added" : gone ? "a name is missing or changed" : SWAPPED,
  );
}

function respect(context: Context): Result {
  const formal = context.translationFormal;
  const language = context.targetLang.toLowerCase().split("-")[0];
  const needed = context.listenerRole === "elder" && FORMAL_LANGUAGES.includes(language);
  const passed = !needed || formal === true;
  return result(
    "respect",
    passed,
    needed ? "formal" : "any",
    formal === null ? "unknown" : formal ? "formal" : "informal",
    "an elder must be addressed formally",
  );
}

// The models' counts get one sentence of slack, because they count loosely. The
// count made from the punctuation gets none: no sentence may go missing.
function coverage(original: Facts, back: Facts, context: Context): Result {
  const said = countSentences(context.originalText);
  const came = countSentences(context.backTranslation);
  const missing = came < said;
  const cut = missing ? null : shrunken(context.originalText, context.backTranslation);
  if (cut) return result("coverage", false, cut.said, cut.cameBack, "a sentence came back much shorter than it was said");
  return result(
    "coverage",
    !missing && (original.sentenceCount <= 1 || back.sentenceCount >= original.sentenceCount - 1),
    String(missing ? said : original.sentenceCount),
    String(missing ? came : back.sentenceCount),
    "part of the message is missing",
  );
}

// A back-translation in the wrong language proves nothing.
function language(context: Context): Result {
  const passed = isWrittenIn(context.backTranslation, context.sourceLang);
  return result(
    "language",
    passed,
    context.sourceLang,
    passed ? context.sourceLang : "another language",
    "the back-translation came back in the wrong language, so the meaning could not be proven",
  );
}

// Words the other rules do not cover: lock and open, blue and green. A model
// lists them; code only counts a change whose two quotes are really there.
function wording(context: Context): Result {
  if (context.wording === null) {
    const note = "the words could not be checked, so it was held. Please try again";
    return { rule: "wording", passed: false, notChecked: true, expected: "checked words", found: "not checked", note };
  }
  const quoted = (quote: string, text: string) => plain(quote) !== "" && mentions(text, quote.trim());
  const changes = context.wording.filter(
    (c) =>
      c.label !== "same" &&
      !eitherPronoun(c.said, c.cameBack) &&
      plain(c.said) !== plain(c.cameBack) &&
      quoted(c.said, context.originalText) &&
      quoted(c.cameBack, context.backTranslation),
  );
  return result(
    "wording",
    changes.length === 0,
    show(changes.map((c) => c.said)),
    show(changes.map((c) => c.cameBack)),
    "a word changed its meaning",
  );
}

// Every rule's outcome, passed or not, for the record kept with a message.
export function runRules(original: Facts, back: Facts, context: Context): Result[] {
  return [
    negation(original, back),
    sameItems(
      "numbers",
      original.numbers.map((n) => ({ ...n, value: String(n.value) })),
      back.numbers.map((n) => ({ ...n, value: String(n.value) })),
      "numbers changed",
    ),
    money(original, back),
    dates(original, back, context),
    times(original, back, context),
    names(original, back, context),
    respect(context),
    coverage(original, back, context),
    language(context),
    wording(context),
  ];
}

export function check(
  original: Facts,
  back: Facts,
  context: Context,
): { verdict: "pass" | "fail"; failures: Result[] } {
  const strict = STRICT_RULES[context.space];
  const rank = (r: Result) => (strict.includes(r.rule) ? 0 : 1);
  const failures = runRules(original, back, context)
    .filter(failed)
    .sort((a, b) => rank(a) - rank(b));
  return { verdict: failures.length === 0 ? "pass" : "fail", failures };
}
