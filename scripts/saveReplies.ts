// Saves every model reply the backend still holds, as test data. The workflow
// journal keeps what each step returned (the parsed reply, not the raw text).
//   npx convex export --path snap.zip, unzip it, then
//   node scripts/saveReplies.ts <unzipped folder> [run log to label from]
import { readFileSync, writeFileSync } from "node:fs";
import { NEW, OLD } from "./cases.ts";

const [dir, log] = process.argv.slice(2);
const read = (table: string): any[] =>
  readFileSync(`${dir}/${table}/documents.jsonl`, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));

const spaces = new Map(read("spaces").map((s) => [s._id, s]));
const glossary = read("glossary");
const workflows = new Map(read("_components/workflow/workflows").map((w) => [w._id, w]));
const steps = read("_components/workflow/steps").sort((a, b) => a.stepNumber - b.stepNumber);

const records = read("messages")
  .sort((a, b) => a._creationTime - b._creationTime)
  .map((message) => {
    const mine = steps.filter((s) => s.workflowId === message.workflowId);
    const returned = (name: string) =>
      mine.filter((s) => s.step.name === name && s.step.runResult?.kind === "success").map((s) => ({
        args: s.step.args,
        value: s.step.runResult.returnValue,
      }));
    const second = returned("llm:secondReading")[0];
    return {
      sentOn: new Date(message._creationTime).toISOString().slice(0, 10),
      space: spaces.get(message.spaceId)?.kind,
      sourceLang: message.sourceLang,
      text: message.transcript,
      planted: workflows.get(message.workflowId)?.args?.plantedSource ?? null,
      glossary: glossary.filter((g) => g.spaceId === message.spaceId).map(({ term, keepAs }) => ({ term, keepAs })),
      verdictThen: message.verdict,
      originalFacts: returned("llm:originalFacts")[0]?.value.value.facts ?? null,
      // Absent: never read again. null: no two readings agreed.
      ...(second ? { secondReading: second.value } : {}),
      attempts: returned("llm:translateAndBack").map(({ args, value }) => ({
        targetLang: args.targetLang,
        listenerRole: args.listenerRole,
        repair: args.repair !== undefined,
        translation: value.translation,
        translationFormal: value.translationFormal,
        backTranslation: value.backTranslation,
        backFacts: value.backFacts,
        wording: value.wording ?? null,
      })),
      run: null as string | null,
    };
  });

// Label the messages of one measurement run, found by their order.
if (log) {
  const lines = readFileSync(log, "utf8").split("\n");
  let section = "";
  const sent: { run: string; text: string; delivered: boolean }[] = [];
  for (const line of lines) {
    const head = /^=== run (\d) of \d, (old|new) set ===/.exec(line);
    if (head) section = `run ${head[1]} ${head[2]}`;
    const row = /^\s*(\d+)\. (?:family|home|work)\s+en-\w\w\s+(\S.*?)\s+text /.exec(line);
    if (row && section) {
      const cases = section.endsWith("old") ? OLD : NEW;
      const text = cases[Number(row[1]) - 1].text;
      sent.push({ run: `${section} ${row[1]}`, text, delivered: !/BLOCKED|blocked/.test(row[2]) });
    }
  }
  const matches = (start: number) =>
    sent.every((s, i) => {
      const r = records[start + i];
      return r && r.text === s.text && (r.verdictThen === "pass") === s.delivered;
    });
  const start = records.findIndex((_, i) => matches(i));
  if (start < 0) {
    const best = records.map((_, i) => ({ i, n: sent.findIndex((s, k) => records[i + k]?.text !== s.text || (records[i + k].verdictThen === "pass") !== s.delivered) })).sort((a, b) => b.n - a.n)[0];
    const s = sent[best.n], r = records[best.i + best.n];
    throw new Error(`run not found: ${sent.length} in log, matched ${best.n}; log ${JSON.stringify(s)} snapshot ${JSON.stringify([r?.text, r?.verdictThen])}`);
  }
  sent.forEach((s, i) => (records[start + i].run = s.run));
}

writeFileSync("testdata/replies.json", "[\n" + records.map((r) => JSON.stringify(r)).join(",\n") + "\n]\n");
console.log(`${records.length} messages, ${records.filter((r) => r.run).length} from the labelled run`);
