// What the app shows before you send anything: real results from the live site.
import type { Lang } from "../group/words";
import type { Letter } from "../shared/talk";
import tools from "../tools/examples.json";
import type { Check } from "../shared/view";
import saved from "./examples.json";

export type Example = { said: string; translation: string; back: string; checks: Check[]; voice?: string };

const [wake] = saved;
const { es, ar } = tools.wake.languages;
// The other two were checked in the same way; only what broke was kept.
const kept = wake.checks as Check[];
const EXAMPLES: Partial<Record<Letter, Example>> = {
  nanny: { ...wake, checks: kept, voice: "/media/tools/rosa-wake.mp3" },
  client: { said: tools.wake.said, ...es, checks: [] },
  crew: { said: tools.wake.said, ...ar, checks: [] },
};

// They were sent in English, so only an English writer is shown them.
export const exampleFor = (mine: Lang, letter: Letter | "someone") => (mine === "en" && letter !== "someone" ? EXAMPLES[letter] : undefined);
