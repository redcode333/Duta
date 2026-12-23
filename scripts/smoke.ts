// Sends real messages through the cloud deployment and prints what happened.
// Run with `npm run smoke`. It spends a few cents on the Hedra wallet.
import { execFileSync } from "node:child_process";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";

const url = process.env.VITE_CONVEX_URL;
if (!url?.endsWith(".convex.cloud")) {
  throw new Error("VITE_CONVEX_URL in .env.local must point at the cloud deployment.");
}
const client = new ConvexHttpClient(url);

type Id = Parameters<typeof client.query<typeof api.demo.getMessage>>[1]["messageId"];

async function waitFor(demoCode: string, messageId: Id) {
  const deadline = Date.now() + 4 * 60_000;
  while (Date.now() < deadline) {
    const state = await client.query(api.demo.getMessage, { demoCode, messageId });
    if (!state) throw new Error("message not found");
    const { verdict, stage } = state.message;
    const voiceOver = state.renders.some((r) => r.audioUrl || r.voiceError);
    if (stage === "failed" || verdict === "fail" || (verdict === "pass" && voiceOver)) {
      return state;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("gave up waiting after 4 minutes");
}

function report(title: string, state: Awaited<ReturnType<typeof waitFor>>) {
  const { message, renders, checks, stageTimes } = state;
  console.log(`\n=== ${title} ===`);
  console.log(`message id:       ${message._id}`);
  console.log(`original:         ${message.transcript || "(nothing transcribed)"}`);
  console.log(`verdict:          ${message.verdict}   final stage: ${message.stage}`);
  if (message.senderNote) console.log(`sender is told:   ${message.senderNote}`);
  for (const render of renders) {
    console.log(`translation:      ${render.translation}`);
    console.log(`back-translation: ${render.backTranslation}`);
    console.log("checks:");
    for (const c of checks.filter((c) => c.renderId === render._id)) {
      console.log(`  ${c.passed ? "pass" : c.notChecked ? "n/a " : "FAIL"}  ${c.rule.padEnd(9)} expected: ${c.expected}  found: ${c.found}  ${c.note}`);
    }
    console.log(`hedra job id:     ${render.hedraJobId ?? "none"}`);
    console.log(`audio:            ${render.audioUrl ? "saved in Convex storage" : (render.voiceError ?? "none")}`);
    console.log(`cost:             ${render.costCents.toFixed(4)} cents`);
  }
  console.log("stage times (ms since received):");
  for (const [stage, at] of Object.entries(stageTimes).sort((a, b) => a[1] - b[1])) {
    console.log(`  ${stage.padEnd(15)} ${Math.round(at - stageTimes.received)}`);
  }
}

async function sendText(title: string, demoCode: string, text: string) {
  const messageId = await client.mutation(api.demo.sendText, { demoCode, text });
  const state = await waitFor(demoCode, messageId);
  report(title, state);
  return { messageId, state };
}

// Runs an internal function with the logged-in Convex CLI.
function run(name: string, args: object): string {
  const cli = "node_modules/convex/bin/main.js";
  return execFileSync(process.execPath, [cli, "run", name, JSON.stringify(args)], { encoding: "utf8" });
}

const family = await sendText(
  "1. family, en to es",
  "family-es",
  "Abuela, I'm not coming on the 24th, it's the 27th now.",
);

await sendText("2. work, en to ar", "work-ar", "Wages paid Saturday, not Friday");

// Transcription needs real speech: send the Spanish audio from message 1 back.
const spoken = family.state.renders[0]?.audioStorageId;
if (spoken) {
  const messageId = JSON.parse(run("demo:sendStoredAudio", { demoCode: "family-es", storageId: spoken })) as Id;
  report("3. audio, es to en (AssemblyAI)", await waitFor("family-es", messageId));
} else {
  console.log("\n=== 3. audio skipped: message 1 produced no audio ===");
}
