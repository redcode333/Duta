import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { TOOLS, UNCHANGED, type Changed } from "../tools/catalogue";
import { page } from "./drawn";
import { talks, wrong } from "./examples.json";
import { PEOPLE } from "./People";
import words from "./words.json";
import { PICKS } from "./Wrong";

const dictionary = words as Record<string, string[]>;

test("the right translation was delivered and each planted mistake was held, for the reason the page gives", () => {
  expect(wrong.map((w) => w.delivered)).toEqual([true, false, false, false]);
  expect(PICKS.map((p) => p.verdict)).toEqual(["Delivered.", "Stopped.", "Stopped.", "Stopped."]);
  const found = wrong.map((w) => (w.failed as { rule: string; expected: string; found: string }[]).map((f) => `${f.rule}: ${f.expected} > ${f.found}`));
  expect(found[1]).toContain("wording: Don’t open > Open");
  expect(found[2]).toContain("times: 10:00 > 11:00");
  expect(found[3]).toContain("wording: back door > front door");
  PICKS.forEach(({ mark }, i) => { if (mark) expect(wrong[i].translation.split(mark)).toHaveLength(2); });
});

test("every conversation was delivered both ways, and what the page says was kept was read back", () => {
  talks.forEach(({ sent, reply }, i) => {
    expect([sent.delivered, reply.delivered]).toEqual([true, true]);
    const kept = PEOPLE[i].kept.match(/\d+|not|don’t|under|behind/g)!;
    for (const word of kept) expect(sent.back.replaceAll("'", "’").toLowerCase()).toContain(word);
  });
});

test("the numbers on the page are those of the last test in hackathon.md, in every language", () => {
  const [, kept, right, wrongOnes, held] = readFileSync("hackathon.md", "utf8").match(/^\| C, .*?\| (\d+) of (\d+) \| \*\*(\d+)\*\* \| (\d+) \|/m)!;
  const all = Object.entries(dictionary);
  const [stops, stopsIn] = all.find(([e]) => e.startsWith("In our last test"))!;
  const [errs, errsIn] = all.find(([e]) => e.startsWith("Of the 54"))!;
  for (const line of [stops, ...stopsIn]) expect(line.match(/\d+/g)!.sort()).toEqual([held, right].sort());
  for (const line of [errs, ...errsIn]) expect(line.match(/\d+/g)!.sort()).toEqual([kept, wrongOnes].sort());
});

test("every sentence on the page and around the tools has all four other languages", () => {
  const files = ["site/Site", "site/Wrong", "site/People", "site/Arrive", "site/Closing", "app/Menu", "tools/Tools", "tools/Dock", "tools/Side", "tools/Opened"];
  const used = files.flatMap((f) => [...readFileSync(`src/${f}.tsx`, "utf8").matchAll(/\bt\("([^"]+)"\)/g)].map((m) => m[1]));
  const options: Changed[] = [UNCHANGED, { option: 0, broken: true }];
  for (const tool of TOOLS) {
    used.push(tool.name, tool.line, ...tool.facts);
    for (const c of tool.controls) used.push(c.label, ...(c.kind === "options" ? c.options : []));
    for (const changed of options) for (const box of tool.saw(changed)) used.push(box.label, ...(box.good === undefined ? [] : [box.text as string]));
  }
  for (const p of PICKS) used.push(p.pick, p.verdict, p.why);
  for (const p of PEOPLE) used.push(p.who, p.speaks);
  expect(used.length).toBeGreaterThan(90);
  expect([...new Set(used)].filter((e) => !dictionary[e])).toEqual([]);
  // The page as it is built is in English, and every line of it comes from the list or from a saved result.
  for (const [english, others] of Object.entries(dictionary)) {
    expect([english, others.length, others.every((o) => o.trim())]).toEqual([english, 4, true]);
  }
});

test("the words are in the page before any code, and nothing is named that is not proven", () => {
  const html = page().replaceAll("<!-- -->", "").replaceAll("&#x27;", "'");
  for (const line of ["Be yourself in another language.", "Try to make it say the wrong thing.", "Stop smiling and nodding.", "They don’t install anything.", "What it can’t do yet.", "Say what you meant to say."]) expect(html).toContain(line);
  expect(html + JSON.stringify(words)).not.toMatch(/whatsapp|imessage|any language|own voice/i);
});
