// "Half past five" does not say morning or afternoon. A translation that adds
// one ("17:30") has guessed, and both readers may make the same guess, so this
// is read from the words themselves. English only; others match nothing here.
const HALF =
  /(?<!\bi )\bam\b(?!\s+i\b)|(?<=(?:\d|clock|past \w+|to \w+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) ?)\bpm\b|\b(?:a\.m|p\.m|noon|midnight|tonight|midday)\b|\b(?:in the|this|tomorrow|yesterday|every|each|early|late|monday|tuesday|wednesday|thursday|friday|saturday|sunday)[- ](?:morning|afternoon|evening|night)\b|\bat night\b|\d(?:am|pm)\b|\b(?:1[3-9]|2[0-3])(?::[0-5]\d| ?h\b| o['’]?clock)|\b00:[0-5]\d/i;

// Whether the words place a time in one half of the day.
export const saysHalf = (text: string) => HALF.test(text);

// The original leaves the half of the day open: no such words, nor a loose
// "morning" anywhere. The night of "the night shift" is not a time.
// "Good morning" greets; it does not say when.
const GREETING = /\bgood (?:morning|afternoon|evening)\b/gi;
const CLOCK = /\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i;
export const leavesHalfOpen = (text: string) =>
  CLOCK.test(text) && !saysHalf(text) && !/\b(?:morning|afternoon|evening)s?\b/i.test(text.replace(GREETING, ""));

// "9 am" was said, and what came back is only "9": it could be either half now.
// "09:00" is how many languages write the morning, so it counts as said.
const SAID = /\d\s?(?:am|pm)\b|\b[ap]\.\s?m\b/i;
const ANY_HALF = /\b(?:mornings?|afternoons?|evenings?|nights?|noon|midday|midnight|dawn)\b|(?<!\d)0\d:[0-5]\d/i;
export const losesHalf = (original: string, back: string) =>
  SAID.test(original) && !saysHalf(back) && !ANY_HALF.test(back);

// A 24 hour time as it reads on a twelve hour clock.
export function onTwelve(time: string): string {
  const [hour, minute] = time.split(":");
  return minute === undefined ? time : `${String(Number(hour) % 12 || 12)}:${minute}`;
}

// Why the check holds a guessed half; the sender is then asked which was meant.
export const GUESSED = "you did not say morning or afternoon, and it was guessed";

const WORDS = "one two three four five six seven eight nine ten eleven twelve".split(" ");
const HOUR = `(?:${WORDS.join("|")}|\\d{1,2})`;
const TIME = new RegExp(
  `(?<![\\p{L}\\p{N}:])(?:(half past|quarter past|quarter to) (${HOUR})|(\\d{1,2}):([0-5]\\d)|(${HOUR}) o['’]?clock|` +
    `(at|by|from|until|till|around|before|after) (${HOUR})(?!:|\\s*o['’]?clock|(?:st|nd|rd|th)\\b))(?![\\p{L}\\p{N}])`,
  "giu",
);
const ANOTHER = new RegExp(`^\\s*(?:to|and|or|till|until|-|–)\\s*(?:at\\s+)?${HOUR}(?![\\p{L}\\p{N}])`, "iu");

// The one time in a message that says no half, and the message with each half
// added. null when there is none, or more than one, or it is twelve.
export function openTime(text: string): { said: string; am: string; pm: string } | null {
  if (!leavesHalfOpen(text)) return null;
  const [match, second] = [...text.matchAll(TIME)];
  if (!match || second) return null;
  const [all, part, partHour, clockHour, minutes, oclock, word, atHour] = match;
  const end = match.index + all.length;
  if (ANOTHER.test(text.slice(end))) return null;
  const read = (h: string) => WORDS.indexOf(h.toLowerCase()) + 1 || Number(h);
  let hour = read(partHour ?? clockHour ?? oclock ?? atHour);
  if (!(hour >= 1 && hour <= 11)) return null;
  let minute = minutes;
  if (part) {
    const kind = part.toLowerCase();
    minute = kind === "half past" ? "30" : kind === "quarter past" ? "15" : "45";
    if (kind === "quarter to") hour = hour - 1 || 12;
  }
  const digits = minute ? `${hour}:${minute}` : String(hour);
  const full = (half: string) => `${text.slice(0, match.index)}${word ? `${word} ` : ""}${digits} ${half}${text.slice(end)}`;
  return { said: word ? all.slice(word.length + 1) : all, am: full("am"), pm: full("pm") };
}
