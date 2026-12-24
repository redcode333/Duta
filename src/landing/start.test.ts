import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { TOOLS, type Changed } from "../tools/catalogue";
import { BIRD, birdAt, layout } from "../tools/motion";
import { page } from "./drawn";
import words from "./words.json";

const dictionary = words as Record<string, string[]>;

test("every sentence of the first screen and the tools has all four other languages", () => {
  const files = ["landing/Start", "tools/Tools", "tools/Dock", "tools/Side", "tools/Opened"];
  const used = files.flatMap((f) => [...readFileSync(`src/${f}.tsx`, "utf8").matchAll(/\bt\("([^"]+)"\)/g)].map((m) => m[1]));
  for (const tool of TOOLS) {
    used.push(tool.name, tool.line, ...tool.facts);
    for (const c of tool.controls) used.push(c.label, ...(c.kind === "options" ? c.options : []));
    const count = tool.controls.reduce((most, c) => (c.kind === "options" ? c.options.length : most), 1);
    const all: Changed[] = Array.from({ length: count }, (_, option) => ({ option, broken: false }));
    for (const changed of [...all, { option: 0, broken: true }]) for (const box of tool.saw(changed)) used.push(box.label, ...(box.good === undefined ? [] : [box.text as string]));
  }
  expect([...new Set(used)].filter((e) => !dictionary[e])).toEqual([]);
  for (const [english, others] of Object.entries(dictionary)) {
    expect([english, others.length, others.every((o) => o.trim())]).toEqual([english, 4, true]);
  }
});

test("the first words are in the page before any code", () => {
  expect(page()).toContain("Be yourself in another language.");
});

test("every line of the world below has all four other languages", () => {
  const html = readFileSync("index.html", "utf8");
  const code = readFileSync("src/landing/motion.js", "utf8");
  const keys = [...new Set([...html.matchAll(/data-t="([^"]+)"/g)].map((m) => m[1]))];
  expect(keys.length).toBeGreaterThan(80);
  for (const language of ["es", "fr", "hi", "ja"]) {
    const start = code.indexOf(`      ${language}: {`);
    const lines = code.slice(start, code.indexOf("\n      },", start) > 0 ? code.indexOf("\n      },", start) : code.indexOf("y3:", start) + 400);
    expect([language, keys.filter((k) => !new RegExp(`\\b${k}: ["'\u0060]`).test(lines))]).toEqual([language, []]);
  }
  expect(html).not.toMatch(/any language\./i);
});

test("the paper folds behind the cards, flies in front of them, and is gone", () => {
  for (const [width, height] of [[1440, 900], [390, 780]]) {
    const g = layout({ count: 3, width, height, card: { w: width > 900 ? 320 : 218, h: width > 900 ? 292 : 212 }, hero: { height, under: 260 } });
    expect(birdAt(0, g).zIndex).toBeLessThan(20);
    expect(birdAt(BIRD.flies + 0.2, g)).toMatchObject({ seen: true, flying: true, zIndex: 170 });
    expect(birdAt(BIRD.away, g).seen).toBe(false);
    // No jump where the folding ends and the flight begins.
    const at = (time: number) => birdAt(time, g).transform.match(/-?[\d.]+/g)!.slice(0, 2).map(Number);
    const [a, b] = [at(BIRD.flies - 0.008), at(BIRD.flies + 0.008)];
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(2);
  }
});
