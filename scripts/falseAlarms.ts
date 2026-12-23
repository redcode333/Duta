// How often is a correct message blocked, and how often does a mistake get
// through? Run with `npm run false-alarms` against the cloud deployment. It
// sends both sets in scripts/cases.ts three times, one message at a time: 180
// messages, spending a little over a dollar. `-- 1` runs them once, and
// `-- 1 new` runs one set once. The fresh set runs only when named:
// `-- 1 fresh`.
import { execFileSync } from "node:child_process";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";
import { FRESH, NEW, OLD } from "./cases.ts";
import { summarize, type Outcome } from "./report.ts";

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
    // A dropped connection must not end a half-hour run.
    const state = await client.query(api.demo.getMessage, { demoCode, messageId }).catch((error) => {
      if (Date.now() > deadline) throw error;
      return undefined;
    });
    if (state === undefined) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      continue;
    }
    if (!state) throw new Error("message not found");
    const { verdict, stage } = state.message;
    const voiceOver = state.renders.some((r) => r.audioUrl || r.voiceError);
    if (stage === "failed" || verdict === "fail" || (verdict === "pass" && voiceOver)) return state;
    if (Date.now() > deadline) return state;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

const runs = Number(process.argv[2] ?? 3);
const only = process.argv[3]; // "old", "new" or "fresh"
const all: { set: string; outcome: Outcome }[] = [];
for (let round = 1; round <= runs; round++) {
for (const [set, cases] of Object.entries({ old: OLD, new: NEW, fresh: FRESH }).filter(([name]) => (only ? name === only : name !== "fresh"))) {
console.log(`\n=== run ${round} of ${runs}, ${set} set ===`);
for (const [index, c] of cases.entries()) {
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
    readAgain: stageTimes.readAgain !== undefined,
    wordingUnchecked: checks.some((k) => k.rule === "wording" && k.notChecked),
  };
  all.push({ set, outcome });

  const result = c.wrong
    ? outcome.firstCheckFailed
      ? `caught (${outcome.delivered ? "then repaired" : "blocked"})`
      : outcome.delivered ? "MISSED" : "blocked without a check"
    : outcome.delivered
      ? outcome.firstCheckFailed ? "delivered after repair" : "delivered"
      : "BLOCKED";
  const marks = [outcome.readAgain ? "reread" : "", outcome.wordingUnchecked ? "wording not checked" : ""].filter(Boolean);
  console.log(
    `${String(index + 1).padStart(2)}. ${c.space.padEnd(6)} en-${c.lang}  ${result.padEnd(22)} text ${textMs === undefined ? "-" : Math.round(textMs)}  voice ${voiceMs === undefined ? "-" : Math.round(voiceMs)}  ${c.mistake ? `[${c.mistake}] ` : ""}${c.text}${marks.length ? `  (${marks.join(", ")})` : ""}`,
  );
  if (firstFailures.length) console.log(`      first check failed: ${firstFailures.join("; ")}`);
  const render = renders[0];
  if (message.senderNote) console.log(`      sender told: ${message.senderNote}`);
  if (render && (c.wrong ? !outcome.firstCheckFailed : firstFailures.length > 0)) {
    console.log(`      translation: ${render.translation}`);
    console.log(`      back:        ${render.backTranslation}`);
    for (const check of checks.filter((k) => !k.passed && !k.notChecked)) console.log(`      still failing: ${check.rule}: ${check.expected} / ${check.found}`);
  }
}

}
console.log(`\nafter run ${round}, times in ms, delivered correct messages only`);
for (const set of new Set(all.map((o) => o.set))) {
  console.log(set, JSON.stringify(summarize(all.filter((o) => o.set === set).map((o) => o.outcome))));
}
console.log("all", JSON.stringify(summarize(all.map((o) => o.outcome))));
}
