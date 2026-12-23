// The meaning check. Plain functions: no network and no Convex imports, so the
// same code runs in the backend and in tests.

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

function build(year: number | null, month: number, day: number): string {
  // With no year, test against a leap year so 29 February stays possible.
  const date = new Date(Date.UTC(year ?? 2000, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return "ambiguous";
  }
  return `${year ?? "-"}-${two(month)}-${two(day)}`;
}
