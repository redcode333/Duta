// Real results for the examples on the site, sent through the live backend as
// anyone's message is, and saved exactly as they came back. Planted mistakes go
// through the same switch as "Break one on purpose". Spends Hedra money.
//   node scripts/saved-runs/toolExamples.ts src/tools/examples.json
import { ConvexHttpClient } from "convex/browser";
import { anyApi } from "convex/server";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const [outFile] = process.argv.slice(2);
if (!outFile) throw new Error("usage: toolExamples.ts <out.json>");
const url = readFileSync(".env.local", "utf8").match(/^VITE_CONVEX_URL=(\S+)/m)![1];
const client = new ConvexHttpClient(url);
const run = (name: string, args: object) => {
  const out = execFileSync(process.execPath, ["node_modules/convex/bin/main.js", "run", name, JSON.stringify(args)], { encoding: "utf8" });
  return out.trim() ? JSON.parse(out) : null;
};

type Line = { translation: string; back: string; delivered: boolean; failed: { rule: string; expected: string; found: string }[] };
type Example = { said: string; planted?: { language: string; source: string }; at: string; languages: Record<string, Line> };

const secrets = Array.from({ length: 7 }, () => randomBytes(32).toString("base64url"));
await client.mutation(anyApi.groups.createSample, { secrets });
const [asha] = secrets;
const people = (await client.query(anyApi.groups.people, { secret: asha, paginationOpts: { numItems: 20, cursor: null } })).page;
// The group just made is the newest one. Only its id is read.
const newest = execFileSync(process.execPath, ["node_modules/convex/bin/main.js", "data", "groups", "--limit", "1", "--order", "desc", "--format", "jsonLines"], { encoding: "utf8" });
const groupId = JSON.parse(newest.trim().split("\n").at(-1)!)._id;

async function send(said: string, to?: string, planted?: { language: string; source: string }): Promise<Example> {
  if (planted) run("groupPosts:plantNext", { groupId, ...planted });
  const person = people.find((p: { language: string }) => p.language === to);
  const audience = to ? { kind: "people", people: [person.id] } : { kind: "everyone" };
  const { sent } = await client.mutation(anyApi.groupPosts.send, { secret: asha, text: said, to: audience, confirmed: true });
  let report;
  do {
    await new Promise((done) => setTimeout(done, 2000));
    report = run("groupPosts:report", { postId: sent });
  } while (report.verdict === "pending");
  const languages: Example["languages"] = {};
  for (const l of report.languages) {
    languages[l.language] = {
      translation: l.translation, back: l.back, delivered: l.textMs !== null,
      failed: l.failed.map(({ rule, expected, found }: Line["failed"][number]) => ({ rule, expected, found })),
    };
    console.log(`${l.textMs === null ? "HELD" : "ok  "} ${l.language} ${said} | ${l.translation} | ${l.back}`);
  }
  return { said, planted, at: new Date().toISOString().slice(0, 10), languages };
}

const wake = "Please don’t wake him after eight.";
const start = "We start at 6 am tomorrow.";
const saved: Record<string, Example | Record<string, Example>> = {
  wake: await send(wake),
  start: await send(start),
  startBroken: await send(start, undefined, { language: "ko", source: "We start at 5 am tomorrow." }),
  pharmacy: await send("The pharmacy closes at 6, not 7.", "tl"),
  tabletBroken: await send("Give him one tablet, not two.", "tl", { language: "tl", source: "Give him two tablets, not one." }),
};
const broken: Record<string, Example> = {};
for (const language of ["tl", "es", "hi", "ar", "ko"]) {
  broken[language] = await send(wake, language, { language, source: "Please don’t wake him after nine." });
}
saved.wakeBroken = broken;
writeFileSync(outFile, JSON.stringify(saved, null, 1) + "\n");
