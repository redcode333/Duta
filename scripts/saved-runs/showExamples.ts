// The backup of the crew demo: both of its messages, sent through the live
// backend as a visitor sends them, and saved exactly as they came back. It is
// shown, with its date, when a day's budget is used up. Spends Hedra money.
//   node scripts/saved-runs/showExamples.ts convex/lib/showSaved.json [site|office]
import { ConvexHttpClient } from "convex/browser";
import { anyApi } from "convex/server";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const [outFile, kind = "site"] = process.argv.slice(2);
if (!outFile) throw new Error("usage: showExamples.ts <out.json>");
const url = readFileSync(".env.local", "utf8").match(/^VITE_CONVEX_URL=(\S+)/m)![1];
const client = new ConvexHttpClient(url);
const report = (postId: string) =>
  JSON.parse(execFileSync(process.execPath, ["node_modules/convex/bin/main.js", "run", "groupPosts:report", JSON.stringify({ postId })], { encoding: "utf8" }));

const secrets = Array.from({ length: 7 }, () => randomBytes(32).toString("base64url"));
await client.mutation(anyApi.groups.createSample, { secrets, kind });

// The other group's runs are kept.
const saved: Record<string, object> = JSON.parse(readFileSync(outFile, "utf8"));
for (const step of kind === "office" ? ["office", "officeBreak"] : ["all", "break"]) {
  const postId = await client.mutation(anyApi.show.tell, { secret: secrets[0], step });
  let found;
  do {
    await new Promise((done) => setTimeout(done, 2000));
    found = report(postId);
  } while (found.verdict === "pending");
  const { page } = await client.query(anyApi.groupPosts.feed, { secret: secrets[0], paginationOpts: { numItems: 1, cursor: null } });
  if (page[0].recordedOn) throw new Error("this was itself a saved run: the budget is used up");
  const languages: Record<string, object> = {};
  for (const l of found.languages) {
    const delivered = l.textMs !== null;
    if (delivered === (l.language === found.planted)) throw new Error(`${step}: ${l.language} did not fare as the demo says it does. Nothing saved.`);
    languages[l.language] = { translation: l.translation, back: l.back, delivered, failed: l.failed.map(({ rule, expected, found }: { rule: string; expected: string; found: string }) => ({ rule, expected, found })) };
    console.log(`${delivered ? "ok  " : "HELD"} ${l.language} ${l.translation} | ${l.back}`);
  }
  saved[step] = { said: page[0].text, at: new Date().toISOString().slice(0, 10), languages };
}
writeFileSync(outFile, `${JSON.stringify(saved, null, 1)}\n`);
