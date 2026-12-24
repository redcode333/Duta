// "Half past five" does not say morning or afternoon. A translation that adds
// one ("17:30") has guessed, and both readers may make the same guess, so this
// is read from the words themselves. English only; others match nothing here.
const HALF =
  /(?<!\bi )\b(?:am|pm|a\.m|p\.m|noon|midnight|tonight|midday)\b|\b(?:in the|this|tomorrow|yesterday|every|each|early|late|monday|tuesday|wednesday|thursday|friday|saturday|sunday)[- ](?:morning|afternoon|evening|night)\b|\bat night\b|\d(?:am|pm)\b|\b(?:1[3-9]|2[0-3])(?::[0-5]\d| ?h\b| o['’]?clock)|\b00:[0-5]\d/i;

// Whether the words place a time in one half of the day.
export const saysHalf = (text: string) => HALF.test(text);

// The original leaves the half of the day open: no such words, nor a loose
// "morning" anywhere. The night of "the night shift" is not a time.
// "Good morning" greets; it does not say when.
const GREETING = /\bgood (?:morning|afternoon|evening)\b/gi;
const CLOCK = /\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i;
export const leavesHalfOpen = (text: string) =>
  CLOCK.test(text) && !saysHalf(text) && !/\b(?:morning|afternoon|evening)s?\b/i.test(text.replace(GREETING, ""));

// A 24 hour time as it reads on a twelve hour clock.
export function onTwelve(time: string): string {
  const [hour, minute] = time.split(":");
  return minute === undefined ? time : `${String(Number(hour) % 12 || 12)}:${minute}`;
}
