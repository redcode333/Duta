// Real results for the landing page, sent through the live backend and saved as
// they came back: the four "make it say the wrong thing" messages, and the five
// conversations with their answers. Spends Hedra money.
//   node scripts/siteExamples.ts src/site/examples.json
import { ConvexHttpClient } from "convex/browser";
import { anyApi } from "convex/server";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";

const [outFile] = process.argv.slice(2);
if (!outFile) throw new Error("usage: siteExamples.ts <out.json>");
const url = readFileSync(".env.local", "utf8").match(/^VITE_CONVEX_URL=(\S+)/m)![1];
const client = new ConvexHttpClient(url);
const convex = async (...args: string[]) =>
  (await promisify(execFile)(process.execPath, ["node_modules/convex/bin/main.js", ...args], { encoding: "utf8" })).stdout.trim();

// The members of the sample group, in the order the server makes them.
const MEMBERS = ["en", "tl", "ar", "zh", "hi", "ko", "es"];
type Failed = { rule: string; expected: string; found: string };

/** Another message settling its cost at the same moment can refuse a send, which then changed nothing. */
async function patiently<T>(send: () => Promise<T>, tries = 5): Promise<T> {
  try {
    return await send();
  } catch (error) {
    if (tries <= 1 || !String(error).includes("OptimisticConcurrencyControlFailure")) throw error;
    await new Promise((done) => setTimeout(done, 1500));
    return patiently(send, tries - 1);
  }
}

async function group() {
  const secrets = MEMBERS.map(() => randomBytes(32).toString("base64url"));
  await client.mutation(anyApi.groups.createSample, { secrets });
  const newest = await convex("data", "groups", "--limit", "1", "--order", "desc", "--format", "jsonLines");
  const groupId = JSON.parse(newest.split("\n").at(-1)!)._id;
  const { page } = await client.query(anyApi.groups.people, { secret: secrets[0], paginationOpts: { numItems: 20, cursor: null } });
  const idOf = (language: string) => page.find((p: { language: string }) => p.language === language).id;
  return async (from: string, to: string, said: string, planted?: string) => {
    if (planted) await convex("run", "groupPosts:plantNext", JSON.stringify({ groupId, language: to, source: planted }));
    const { sent } = await patiently(() => client.mutation(anyApi.groupPosts.send, {
      secret: secrets[MEMBERS.indexOf(from)], text: said, to: { kind: "people", people: [idOf(to)] }, confirmed: true,
    }));
    let report;
    do {
      await new Promise((done) => setTimeout(done, 1500));
      report = JSON.parse(await convex("run", "groupPosts:report", JSON.stringify({ postId: sent })));
    } while (report.verdict === "pending");
    const line = report.languages.find((l: { language: string }) => l.language === to);
    const result = {
      said, planted, at: new Date().toISOString().slice(0, 10), translation: line.translation, back: line.back, delivered: line.textMs !== null,
      failed: line.failed.map(({ rule, expected, found }: Failed) => ({ rule, expected, found })),
    };
    console.log(`${result.delivered ? "ok  " : "HELD"} ${from}>${to} ${said}${planted ? ` [${planted}]` : ""} | ${result.translation} | ${result.back} | ${JSON.stringify(result.failed)}`);
    return result;
  };
}

// "Lock" was dropped: Spanish has one word for lock and close, so the check held
// the right translation about half the time.
const door = "Don’t open the back door after 10.";
const WRONG = ["Open the back door after 10.", "Don’t open the back door after 11.", "Don’t open the front door after 10."];
// The right one is an example only if it gets through every time.
const RIGHT_TIMES = 3;
const TALKS = [
  { language: "zh", said: "Send fifteen boxes, not fifty.", answer: "可以，星期四发货。" },
  { language: "ar", said: "We start at 6 tomorrow, not 7.", answer: "حسنًا، سنكون هناك الساعة 6 صباحًا." },
  { language: "tl", said: "Please don’t wake him after eight.", answer: "Opo, tulog na ang bata." },
  { language: "ko", said: "Breakfast is from 7 to 10.", answer: "네, 8시에 내려갈게요." },
  { language: "es", said: "It leaks under the sink, not behind it.", answer: "Ya lo veo. Tardaré dos horas." },
];
const first = await group();
const second = await group();
// Planted mistakes wait for the next message of their group, so those go one by one.
const [wrong, talks] = await Promise.all([
  (async () => {
    const right = [];
    for (let i = 0; i < RIGHT_TIMES; i++) right.push(await first("en", "es", door));
    const all = [right[0]];
    for (const planted of WRONG) all.push(await first("en", "es", door, planted));
    if (right.some((r) => !r.delivered) || all.slice(1).some((r) => r.delivered)) throw new Error("the four did not come out as the page says");
    return all;
  })(),
  (async () => {
    const all = [];
    for (const { language, said, answer } of TALKS) {
      all.push({ language, sent: await second("en", language, said), reply: await second(language, "en", answer) });
    }
    return all;
  })(),
]);
writeFileSync(outFile, JSON.stringify({ wrong, talks }, null, 1) + "\n");
