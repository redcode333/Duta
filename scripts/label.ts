// Asks the word checker on Hedra today's question about every saved pair of
// texts, and keeps the raw replies. It goes through the deployment, so no key
// is read here. Safe to run again: pairs already asked are skipped.
//   node --import ./scripts/tsImports.mjs scripts/label.ts
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { read, type Label, type Saved } from "./replay";

const file = new URL("../testdata/wording-labels.json", import.meta.url);
const labels: Label[] = (() => {
  try {
    return read<Label[]>("wording-labels.json");
  } catch {
    return [];
  }
})();
let cents = 0;

for (const message of read<Saved[]>("replies.json").filter((m) => m.run !== null)) {
  const back = message.attempts[0].backTranslation;
  if (labels.some((l) => l.original === message.text && l.back === back)) continue;
  const args = { original: message.text, back, sourceLang: message.sourceLang };
  try {
    const out = execFileSync(process.execPath, ["node_modules/convex/bin/main.js", "run", "llm:wordReply", JSON.stringify(args)], { encoding: "utf8" });
    const { reply, model, costCents } = JSON.parse(out) as { reply: string; model: string; costCents: number };
    cents += costCents;
    labels.push({ original: message.text, back, model, reply });
    writeFileSync(file, JSON.stringify(labels, null, 1) + "\n");
    console.log(`${labels.length}. ${message.text}`);
  } catch (error) {
    console.warn(`failed: ${message.text}: ${String(error).slice(0, 200)}`);
  }
}
console.log(`${labels.length} labels, ${cents.toFixed(3)} cents this time`);
