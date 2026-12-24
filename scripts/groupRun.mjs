// Sends a list of messages to a sample group on the live backend, one at a time,
// to all six languages, and saves how each language fared.
//   node scripts/groupRun.mjs testdata/group-messages-a.json testdata/group-run-a.json [most cents to spend]
import { ConvexHttpClient } from "convex/browser";
import { anyApi } from "convex/server";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const [listFile, outFile, cap = "60"] = process.argv.slice(2);
const url = readFileSync(".env.local", "utf8").match(/^VITE_CONVEX_URL=(\S+)/m)[1];
const client = new ConvexHttpClient(url);
const run = (name, args) =>
  JSON.parse(execFileSync(process.execPath, ["node_modules/convex/bin/main.js", "run", name, JSON.stringify(args)]).toString());
const left = () => run("limits:left", {});

const secrets = Array.from({ length: 7 }, () => randomBytes(32).toString("base64url"));
await client.mutation(anyApi.groups.createSample, { secrets });
const before = left();
const rows = [];
// The dearest message so far; the next one is not sent if it could pass the cap.
let spent = 0;
let dearest = 6;
for (const text of JSON.parse(readFileSync(listFile, "utf8"))) {
  if (spent + dearest > Number(cap)) {
    console.log(`Stopped before message ${rows.length + 1}: ${spent.toFixed(2)} of ${cap} cents spent.`);
    break;
  }
  const { sent } = await client.mutation(anyApi.groupPosts.send, { secret: secrets[0], text, confirmed: true });
  const from = Date.now();
  let report;
  do {
    await new Promise((done) => setTimeout(done, 3000));
    report = run("groupPosts:report", { postId: sent });
  } while (
    Date.now() - from < 180_000 &&
    (report.verdict === "pending" || report.languages.length < 6 || report.languages.some((l) => l.textMs !== null && !l.audio && !l.voiceError))
  );
  const now = before - left();
  dearest = Math.max(dearest, now - spent);
  spent = now;
  rows.push({ text, postId: sent, ...report });
  writeFileSync(outFile, JSON.stringify(rows, null, 1));
  console.log(`${rows.length}. ${text}`);
  for (const l of report.languages) {
    const why = l.failed.map((f) => `${f.rule}: ${f.expected} / ${f.found}`).join("; ");
    console.log(`   ${l.language} ${l.textMs === null ? "HELD" : "ok  "} text ${l.textMs ?? "-"} voice ${l.voiceMs ?? "-"}${why ? `  [${why}]  back: ${l.back}` : ""}`);
  }
}
const after = left();
console.log(`Hedra cents: ${(before - after).toFixed(2)} spent, ${after.toFixed(2)} left today`);
