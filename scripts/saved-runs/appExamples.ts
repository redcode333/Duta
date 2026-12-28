// Real results for the messages that type themselves on the app's first screen:
// sent to Rosa through the live site, with her voice. Spends Hedra money.
//   node scripts/saved-runs/appExamples.ts src/app/examples.json public/media/tools
import { ConvexHttpClient } from "convex/browser";
import { anyApi } from "convex/server";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [outFile, audioFolder] = process.argv.slice(2);
if (!audioFolder) throw new Error("usage: appExamples.ts <out.json> <audio folder>");
const url = readFileSync(".env.local", "utf8").match(/^VITE_CONVEX_URL=(\S+)/m)![1];
const client = new ConvexHttpClient(url);
const { demoCode } = await client.mutation(anyApi.demo.createSession, { letter: "nanny" });

const MESSAGES = [
  { id: "wake", text: "Please don’t wake him after eight." },
  { id: "pharmacy", text: "The pharmacy closes at 6, not 7." },
];
const saved = [];
for (const { id, text } of MESSAGES) {
  const args = JSON.stringify({ demoCode, text });
  const out = execFileSync(process.execPath, ["node_modules/convex/bin/main.js", "run", "demo:sendForEvaluation", args], { encoding: "utf8" });
  const messageId = JSON.parse(out);
  let found;
  do {
    await new Promise((done) => setTimeout(done, 1500));
    found = await client.query(anyApi.demo.getMessage, { demoCode, messageId });
  } while (found.message.verdict === "pending" || (found.message.verdict === "pass" && !found.renders[0].audioUrl && !found.renders[0].voiceError));
  const [render] = found.renders;
  if (render.audioUrl) {
    writeFileSync(join(audioFolder, `rosa-${id}.mp3`), Buffer.from(await (await fetch(render.audioUrl)).arrayBuffer()));
  }
  saved.push({
    id, said: text, at: new Date().toISOString().slice(0, 10),
    translation: render.translation, back: render.backTranslation, delivered: found.message.verdict === "pass", voiced: Boolean(render.audioUrl),
    checks: found.checks.map((c: Record<string, unknown>) => ({ rule: c.rule, expected: c.expected, found: c.found, passed: c.passed })),
  });
  console.log(found.message.verdict, text, "|", render.translation, "|", render.backTranslation);
}
writeFileSync(outFile, JSON.stringify(saved, null, 1) + "\n");
