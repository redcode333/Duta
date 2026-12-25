import { GUESSED } from "../../convex/meaning/halfDay";
// What the two screens say about a message, in words a person can read.

const STAGES: Record<string, string> = {
  received: "Received",
  transcribed: "Heard by AssemblyAI",
  translated: "Translated",
  originalRead: "Your facts read",
  backTranslated: "Translated back",
  voiceSubmitted: "Voice started",
  textDelivered: "Checked and delivered",
  checkFailed: "Held by the check",
  readAgain: "Your words read again",
  repaired: "Trying a second translation",
  audioReady: "Voice ready",
  voiceFailed: "No voice this time",
  videoSubmitted: "Video started",
  videoReady: "Video ready",
  videoFailed: "No video this time",
  failed: "Stopped",
};

export function timeline(stageTimes: Record<string, number>) {
  const stages = Object.entries(stageTimes).sort((a, b) => a[1] - b[1]);
  return stages.map(([key, at]) => {
    const again = key.endsWith("Again") && key !== "readAgain";
    const name = again ? key.slice(0, -"Again".length) : key;
    return {
      key,
      label: `${STAGES[name] ?? name}${again ? " (again)" : ""}`,
      seconds: (at - stages[0][1]) / 1000,
    };
  });
}

export const RULES: Record<string, { name: string; broke: string }> = {
  negation: { name: "Every “not”", broke: "A “not” moved" },
  numbers: { name: "Numbers", broke: "A number changed" },
  money: { name: "Money", broke: "An amount of money changed" },
  dates: { name: "Dates", broke: "A date changed" },
  times: { name: "Times", broke: "A time changed" },
  names: { name: "Names", broke: "A name changed" },
  respect: { name: "Politeness", broke: "The politeness is wrong for this person" },
  coverage: { name: "Nothing left out", broke: "Part of the message went missing" },
  language: { name: "Came back in your language", broke: "It did not come back in your language" },
  wording: { name: "The words themselves", broke: "A word changed its meaning" },
  reading: { name: "Your message read the same twice", broke: "Your message could be read in two ways" },
};

export type Check = { rule: string; expected: string; found: string; passed: boolean; notChecked?: boolean; note?: string };

export const heldBecause = (checks: Check[]) =>
  checks
    .filter((c) => !c.passed)
    .map((c) =>
      c.notChecked
        ? "The words could not be checked, so it was held. Please try again."
        : c.note === GUESSED
          ? "A time was given without morning or afternoon, and the translation guessed one."
          : c.rule === "negation"
          ? `A “not” may have moved: your message and what came back do not deny the same thing (“${c.expected}” against “${c.found}”).`
          : `${RULES[c.rule]?.broke ?? c.rule}: you said “${c.expected}”, and it came back as “${c.found}”.`,
    );
