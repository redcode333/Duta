import { describe, expect, test } from "vitest";
import original from "./original.json";
import letter from "./originalLetter.json";
import { envelopeStyles } from "./Envelope";
import { envelopeAt, layout, place, spring, step, wrap } from "./motion";

// original.json was written by running the approved design's own code.
test("a spring moves exactly as in the design: fast, no bounce, then still", () => {
  const s = spring(0);
  s.t = 1;
  const xs: number[] = [];
  let n = 0;
  while (step(s, 1 / 120) && n < 400) if (++n % 12 === 0) xs.push(Number(s.x.toFixed(6)));
  expect(xs).toEqual(original.spring.xs);
  expect(Math.max(...xs)).toBeLessThanOrEqual(1);
  // Within a hundredth of its place after 0.8 s.
  expect(xs[7]).toBeGreaterThan(0.99);
});

test("ten cards stand exactly where the design puts them, in every view", () => {
  for (const c of original.cases) {
    const g = layout({ count: 10, width: c.w, height: c.h, card: { w: c.cw, h: c.ch } });
    expect(`${g.gridHeight}px`).toBe(c.gh);
    const cards = Array.from({ length: 10 }, (_, i) => {
      const p = place(i, { pos: c.pos, row: c.row, fan: c.fan, grid: c.grid }, g);
      return [p.transform, p.opacity, p.visibility, p.zIndex, p.shine].join("|");
    });
    expect(cards).toEqual(c.cards);
  }
});

// originalLetter.json came from the landing design's code in the same way.
test("the letter opens exactly as in the design: every card and the envelope, at every stage and size", () => {
  for (const c of letter) {
    const g = layout({ count: 10, width: c.w, height: c.h, card: { w: c.cw, h: c.ch }, hero: { height: c.H, under: 200 } });
    const cards = Array.from({ length: 10 }, (_, i) => {
      const p = place(i, { pos: c.pos, row: 0, fan: c.fan, grid: 0, pack: c.pack, rise: c.rise, env: c.env }, g);
      return [p.transform, p.opacity, p.visibility, p.zIndex].join("|");
    });
    expect(cards).toEqual(c.cards);
    const e = envelopeStyles({ ...envelopeAt(c, g), scale: 1, flap: c.flap, seal: 1 });
    expect([e.whole.transform, e.whole.opacity, e.whole.visibility, e.flap.transform, e.flap.visibility, e.back.transform, e.shade.opacity].join("|")).toBe(c.envelope);
  }
});

test("three cards rise out of the envelope as a hand, all of them seen", () => {
  const g = layout({ count: 3, width: 1440, height: 900, card: { w: 320, h: 291 }, hero: { height: 900, under: 200 } });
  const hand = Array.from({ length: 3 }, (_, i) => place(i, { pos: 0, row: 0, fan: 1, grid: 0, pack: 1, rise: 1, env: 1 }, g));
  expect(hand.map((c) => c.opacity)).toEqual(["1.000", "1.000", "1.000"]);
  expect(new Set(hand.map((c) => c.transform)).size).toBe(3);
});

test("on the landing page no card in sight reaches the panel, and the front one is whole, in a fan or a row", () => {
  for (const [width, side, w] of [[1901, 1433, 356], [1440, 978, 320], [1280, 827, 268], [1024, 676, 270]]) {
    const g = layout({ count: 7, width, height: 900, card: { w, h: w * 0.91 }, hero: { height: 900, under: 280 }, side });
    for (let n = 0; n < 14; n++) {
      const i = n % 7;
      const p = place(i, { pos: 0, row: n < 7 ? 0 : 1, fan: 0, grid: 0 }, g);
      const left = Number(/translate\(([-\d.]+)px/.exec(p.transform)![1]);
      const scale = Number(/scale\(([\d.]+)\)/.exec(p.transform)![1]);
      if (Number(p.opacity) > 0) expect(left + (w * (1 + scale)) / 2).toBeLessThanOrEqual(side + 1);
      if (i === 0) expect(left).toBeGreaterThan(0);
    }
  }
});

describe("fewer cards", () => {
  const at = (count: number, pos: number) => {
    const g = layout({ count, width: 1440, height: 900, card: { w: 320, h: 291 } });
    return Array.from({ length: count }, (_, i) => ({ d: wrap(i - pos, count), ...place(i, { pos, row: 0, fan: 0, grid: 0 }, g) }));
  };

  test("at rest every one of three is fully seen, one in front and one on each side", () => {
    for (const pos of [0, 1, 2, 7, -4]) {
      const cards = at(3, pos);
      expect(cards.map((c) => c.opacity)).toEqual(["1.000", "1.000", "1.000"]);
      expect(cards.map((c) => c.d).sort((a, b) => a - b)).toEqual([-1, 0, 1]);
    }
  });

  test("a card is never seen jumping from one end to the other", () => {
    for (const count of [3, 4, 5, 6, 7, 8, 9, 10]) {
      let before = at(count, 0);
      for (let pos = 0.02; pos < count; pos += 0.02) {
        const now = at(count, pos);
        now.forEach((c, i) => {
          if (Math.abs(c.d - before[i].d) > 1) expect([count, Number(c.opacity) < 0.12]).toEqual([count, true]);
        });
        before = now;
      }
    }
  });
});
