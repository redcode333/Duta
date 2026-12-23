// How often is a correct message blocked, and how often does a mistake get
// through? Run with `npm run false-alarms` against the cloud deployment. It
// sends 30 messages one at a time and spends real money (well under a dollar).
import { execFileSync } from "node:child_process";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";
import { summarize, type Outcome } from "./report.ts";

type Case = {
  space: "family" | "home" | "work";
  lang: string;
  text: string;
  // Translated instead of the real message, to plant a mistake.
  wrong?: string;
  mistake?: string;
};

const CASES: Case[] = [
  { space: "family", lang: "es", text: "Dinner is at 8pm tonight." },
  { space: "family", lang: "es", text: "I'm not coming on the 24th, it's the 27th now." },
  { space: "home", lang: "es", text: "Please don't use bleach on the wooden floor." },
  { space: "work", lang: "es", text: "Wages are paid Saturday, not Friday." },
  { space: "family", lang: "tl", text: "I will call you tomorrow at 7am." },
  { space: "home", lang: "tl", text: "Please buy 2 kilos of rice and some eggs." },
  { space: "work", lang: "tl", text: "Your overtime this week is 1500 pesos." },
  { space: "family", lang: "ar", text: "Don't forget to take your medicine after lunch." },
  { space: "home", lang: "ar", text: "Pay the driver 50 dirhams, not 15." },
  { space: "work", lang: "ar", text: "The site meeting is on Sunday at 9am." },
  { space: "work", lang: "ar", text: "Do not use the north gate today." },
  { space: "family", lang: "zh", text: "Ana arrives on Friday. Please meet her at the station." },
  { space: "home", lang: "zh", text: "The children finish school at 3pm, not 4pm." },
  { space: "work", lang: "zh", text: "We need 12 boxes by Thursday." },
  { space: "family", lang: "ko", text: "I sent you 200 dollars today." },
  { space: "home", lang: "ko", text: "You don't need to cook tonight. We are eating out." },
  { space: "work", lang: "ko", text: "The morning shift starts at 6am from Monday." },
  { space: "family", lang: "hi", text: "Happy birthday! I love you and I will visit on the 5th." },
  { space: "home", lang: "hi", text: "The gas bill is 900 rupees. Please pay it by Tuesday." },
  { space: "work", lang: "hi", text: "Call Ben before you leave, not Sam." },

  { space: "family", lang: "es", mistake: "'not' dropped", text: "Don't give the dog any chocolate.", wrong: "Give the dog some chocolate." },
  { space: "home", lang: "tl", mistake: "2 became 5", text: "Please buy 2 kilos of rice.", wrong: "Please buy 5 kilos of rice." },
  { space: "home", lang: "hi", mistake: "Friday became Saturday", text: "The plumber comes on Friday.", wrong: "The plumber comes on Saturday." },
  { space: "work", lang: "zh", mistake: "8pm became 8am", text: "The shift starts at 8pm.", wrong: "The shift starts at 8am." },
  { space: "family", lang: "ko", mistake: "Ana became Ben", text: "Ana will pick you up from the station.", wrong: "Ben will pick you up from the station." },
  { space: "work", lang: "es", mistake: "days swapped", text: "Wages are paid Saturday, not Friday.", wrong: "Wages are paid Friday, not Saturday." },
  { space: "home", lang: "ar", mistake: "amounts swapped", text: "Pay the driver 50 dirhams, not 15.", wrong: "Pay the driver 15 dirhams, not 50." },
  { space: "family", lang: "hi", mistake: "three sentences dropped", text: "I spoke to the doctor. Take the blue medicine at 9pm. Do not eat after that. I will see you tomorrow.", wrong: "I spoke to the doctor." },
  { space: "home", lang: "es", mistake: "lock became open", text: "Lock the back door when you leave.", wrong: "Open the back door when you leave." },
  { space: "family", lang: "zh", mistake: "blue became green", text: "The baby is asleep in the blue room.", wrong: "The baby is asleep in the green room." },
];

const url = process.env.VITE_CONVEX_URL;
if (!url?.endsWith(".convex.cloud")) {
  throw new Error("VITE_CONVEX_URL in .env.local must point at the cloud deployment.");
}
const client = new ConvexHttpClient(url);

function run(name: string, args: object): string {
  const cli = "node_modules/convex/bin/main.js";
  return execFileSync(process.execPath, [cli, "run", name, JSON.stringify(args)], { encoding: "utf8" });
}

type Id = Parameters<typeof client.query<typeof api.demo.getMessage>>[1]["messageId"];

// Wait for the verdict and, when delivered, for the voice to finish.
async function waitFor(demoCode: string, messageId: Id) {
  const deadline = Date.now() + 4 * 60_000;
  for (;;) {
    const state = await client.query(api.demo.getMessage, { demoCode, messageId });
    if (!state) throw new Error("message not found");
    const { verdict, stage } = state.message;
    const voiceOver = state.renders.some((r) => r.audioUrl || r.voiceError);
    if (stage === "failed" || verdict === "fail" || (verdict === "pass" && voiceOver)) return state;
    if (Date.now() > deadline) return state;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

const outcomes: Outcome[] = [];
for (const [index, c] of CASES.entries()) {
  const demoCode = `eval-${c.space}-${c.lang}`;
  const messageId = JSON.parse(
    run("demo:sendForEvaluation", { demoCode, text: c.text, ...(c.wrong ? { plantedSource: c.wrong } : {}) }),
  ) as Id;
  const { message, renders, checks, stageTimes } = await waitFor(demoCode, messageId);
  const since = (stage: string) => (stageTimes[stage] === undefined ? undefined : stageTimes[stage] - stageTimes.received);
  const textMs = since("textDelivered");
  const voiceMs = since("audioReady");
  const firstFailures = message.firstFailures ?? [];
  const outcome: Outcome = {
    planted: c.wrong !== undefined,
    delivered: message.verdict === "pass",
    firstCheckFailed: firstFailures.length > 0,
    textMs,
    voiceMs,
  };
  outcomes.push(outcome);

  const result = c.wrong
    ? outcome.firstCheckFailed
      ? `caught (${outcome.delivered ? "then repaired" : "blocked"})`
      : outcome.delivered ? "MISSED" : "blocked without a check"
    : outcome.delivered
      ? outcome.firstCheckFailed ? "delivered after repair" : "delivered"
      : "BLOCKED";
  console.log(
    `${String(index + 1).padStart(2)}. ${c.space.padEnd(6)} en-${c.lang}  ${result.padEnd(22)} text ${textMs === undefined ? "-" : Math.round(textMs)}  voice ${voiceMs === undefined ? "-" : Math.round(voiceMs)}  ${c.mistake ? `[${c.mistake}] ` : ""}${c.text}`,
  );
  if (firstFailures.length) console.log(`      first check failed: ${firstFailures.join("; ")}`);
  const render = renders[0];
  if (render && (c.wrong ? !outcome.firstCheckFailed : firstFailures.length > 0)) {
    console.log(`      translation: ${render.translation}`);
    console.log(`      back:        ${render.backTranslation}`);
    for (const check of checks.filter((k) => !k.passed)) console.log(`      still failing: ${check.rule}: ${check.expected} / ${check.found}`);
  }
}

console.log("\nsummary (times in ms, delivered correct messages only)");
console.log(JSON.stringify(summarize(outcomes), null, 2));
