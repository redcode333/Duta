// Run once: asks Gemini today's wording question about the saved texts that
// matter (those once blocked, and the planted mistakes) and keeps the raw
// replies. It goes through the deployment, so no key is read here.
//   node --import ./scripts/tsImports.mjs scripts/label.ts
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { GEMINI_MODEL } from "../convex/models";
import { wordingMessages } from "../convex/prompts";
import { parseWording } from "../convex/replies";
import { read, type Label, type Saved } from "./replay";

const file = new URL("../testdata/wording-labels.json", import.meta.url);
const labels: Label[] = (() => {
  try {
    return read<Label[]>("wording-labels.json");
  } catch {
    return [];
  }
})();
// The wrongly blocked first: a small daily limit may not reach the rest.
const wanted = read<Saved[]>("replies.json")
  .filter((m) => m.run !== null && (m.planted !== null || m.verdictThen === "fail"))
  .sort((a, b) => Number(a.planted !== null) - Number(b.planted !== null));

for (const message of wanted) {
  const back = message.attempts[0].backTranslation;
  if (labels.some((l) => l.original === message.text && l.back === back)) continue;
  const messages = wordingMessages({ original: message.text, back, sourceLang: message.sourceLang });
  for (let attempt = 1; ; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 20_000 * attempt));
    try {
      const out = execFileSync(process.execPath, ["node_modules/convex/bin/main.js", "run", "llm:geminiChat", JSON.stringify({ messages })], { encoding: "utf8" });
      const reply = JSON.parse(out).content as string;
      parseWording(reply);
      labels.push({ original: message.text, back, model: GEMINI_MODEL, reply });
      writeFileSync(file, JSON.stringify(labels, null, 1) + "\n");
      console.log(`${labels.length}. ${message.text}  ->  ${JSON.stringify(parseWording(reply).changes)}`);
      break;
    } catch (error) {
      console.warn(`failed (${attempt}): ${String(error).slice(0, 300)}`);
      if (attempt === 5) throw new Error("Gemini is not answering; run this again later");
    }
  }
}
console.log(`${labels.length} labels for ${wanted.length} messages`);
