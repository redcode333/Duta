// Where every card stands, and how it gets there. Plain springs, no library.
// The numbers are the approved design's; motion.test.ts holds them to it.

// Quick start, no bounce, still in about 0.6 s.
export type Spring = { x: number; v: number; t: number; w: number };
export const spring = (x: number, w = 9): Spring => ({ x, v: 0, t: x, w });
export function step(s: Spring, h: number) {
  s.v += (s.w * s.w * (s.t - s.x) - 2 * s.w * s.v) * h;
  s.x += s.v * h;
  return Math.abs(s.t - s.x) > 0.0006 || Math.abs(s.v) > 0.002;
}

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, m: number) => a + (b - a) * m;

// How far behind the front a card may stand before it comes round to the other
// end: three and a half with ten cards, fewer with few.
const behind = (count: number) => Math.min(3.5, Math.floor((count - 1) / 2) + 0.5);
export const wrap = (d: number, count: number) => ((((d + behind(count)) % count) + count) % count) - behind(count);

export const isPhone = (width: number) => width <= 900;

export type Layout = ReturnType<typeof layout>;
// `hero` is the top of the landing page: how tall it is, and where its words end.
// `side` is where the panel begins: with it, the cards stand in a calm arc to its
// left, in place of the spiral.
export function layout({ count, width, height, card, hero, side }: {
  count: number; width: number; height: number; card: { w: number; h: number }; hero?: { height: number; under: number }; side?: number;
}) {
  const phone = isPhone(width);
  // Two even rows, up to ten.
  const columns = phone ? Math.min(count, 2) : count > 5 ? Math.ceil(count / 2) : count;
  const pad = phone ? 14 : Math.max(28, width * 0.05);
  const gap = phone ? 10 : 18;
  const cell = (width - 2 * pad - gap * (columns - 1)) / columns;
  const rows = Math.ceil(count / columns);
  // On the landing page the rows stand between the words and the bar.
  const room = hero ? (hero.height - hero.under - 104) / rows - gap : (height - 300 - gap) / 2;
  const scale = Math.min(cell / card.w, phone ? 9 : room / card.h);
  const rowHeight = card.h * scale + gap;
  const wide = columns * card.w * scale + (columns - 1) * gap;
  const top = phone ? 128 : Math.max(150, (height - rows * rowHeight) / 2 + 14);
  const letter = Math.min(card.w * 1.72, width * 0.86);
  return {
    side,
    count, width, card, phone, columns, gap, scale, rowHeight,
    // The middle of the front card on the spiral. At least 680 px is allowed for
    // the section, but the design centres the cards on it either way.
    middle: hero
      ? phone ? hero.under + card.w * 0.4 : Math.max(hero.height * 0.5 + 60, side ? hero.under + card.h / 2 : 0)
      : phone ? card.w * 0.42 + 172 : Math.max(height, 680) * 0.5 + 6,
    x: (width - wide) / 2,
    y: hero ? (phone ? Math.max(top, hero.under + 6) : hero.under + 6) : top,
    envelope: { w: letter, h: letter * 0.66, y: Math.min(height, hero?.height ?? height) * 0.56, far: hero?.height ?? height },
    gridHeight: rows * rowHeight,
  };
}

// pos: which card is in front. row, fan, grid: how much of each other view.
// pack: how much the cards are in the envelope, rise: how far they are out of
// it, env: how far it has come up.
export type Pose = { pos: number; row: number; fan: number; grid: number; pack?: number; rise?: number; env?: number };

export function place(i: number, pose: Pose, g: Layout) {
  const { phone: m, width: W, count: N } = g;
  const { w: cw, h: ch } = g.card;
  const d = wrap(i - pose.pos, N);
  const R = cw * (m ? 1.18 : 2.25);
  const th = d * (m ? 0.47 : 0.41);
  const z = R * (Math.cos(th) - 1);
  const P = m ? 800 : 1900;
  const s = P / (P - z);

  // The spiral.
  let x = R * Math.sin(th) * s;
  let y = (d >= 0 ? cw * (0.15 * d + 0.022 * d * d) : cw * 0.075 * d) * s * (m ? 0.72 : 1);
  let rz = clamp(d * 3.4, -9, 16);
  let ry = clamp(-th * 16, -26, 20);
  let sc = s;
  let o = d > 3.6 ? 1 - (d - 3.6) / 2.6 : d < -1.9 ? 1 - (-d - 1.9) / 1.4 : 1;

  // The arc: the front card whole, one on each side, and a fainter one behind each.
  const middle = g.side ? g.side / 2 : W * (m ? 0.4 : 0.325);
  if (g.side) {
    const far = Math.abs(d);
    // On a phone the two beside it only show their edges.
    const near = m ? cw * 0.98 : Math.min(cw * 1.05, g.side - middle - cw * 0.5);
    const last = Math.max(near + cw * 0.1, Math.min(cw * 1.7, g.side - middle - cw * 0.45));
    // Without room for a good part of it, the fainter pair is left out.
    const pair = !m && last - near > cw * 0.45;
    x = Math.sign(d) * (far < 1 ? near * far : mix(near, last, Math.min(far - 1, 1)));
    y = d * d * cw * 0.045;
    rz = d * 2;
    ry = -d * 5;
    sc = 1 - Math.min(far, 3) * 0.075;
    o = far <= 1 ? 1 : clamp(pair ? 1.55 - far * 0.55 - Math.max(far - 2, 0) : 1 - (far - 1) * 2, 0, 1);
  }

  const r = pose.row;
  if (r > 0.001) {
    // Beside the panel the row ends where the panel begins.
    const apart = g.side ? Math.min(cw * 1.07, g.side - middle - cw * 0.5) : cw * 1.07;
    const fits = g.side && !m ? Math.max(1, Math.floor((g.side - middle - cw * 0.45) / apart)) : 3.2;
    x = mix(x, d * apart, r);
    y = mix(y, d * d * 5, r);
    rz = mix(rz, d * 1.2, r);
    ry = mix(ry, -d * 7, r);
    sc = mix(sc, 1 - Math.min(Math.abs(d) * 0.035, 0.2), r);
    o = mix(o, Math.abs(d) > fits ? 1 - (Math.abs(d) - fits) * (fits === 3.2 ? 1 : 2) : 1, r);
  }
  // With few cards the two ends are near the front, so a card fades out at one
  // before it comes in at the other.
  if (N < 10) o = Math.min(o, clamp(Math.min(d + behind(N), N - behind(N) - d) * 2, 0, 1));

  // The hand fan, only as it first opens.
  const f = pose.fan;
  if (f > 0.001) {
    const e = d > 5 ? d - N : d;
    x = mix(x, e * cw * 0.13, f);
    y = mix(y, Math.abs(e) * cw * 0.035, f);
    rz = mix(rz, e * 6, f);
    ry = mix(ry, 0, f);
    sc = mix(sc, 0.9, f);
    o = mix(o, Math.abs(e) > 4.5 ? 0 : 1, f);
  }

  let X = middle + x;
  let Y = g.middle + y;
  const all = pose.grid;
  if (all > 0.001) {
    X = mix(X, g.x + (i % g.columns) * (cw * g.scale + g.gap) + (cw * g.scale) / 2, all);
    Y = mix(Y, g.y + Math.floor(i / g.columns) * g.rowHeight + (ch * g.scale) / 2, all) - Math.sin(all * Math.PI) * 40;
    rz = mix(rz, 0, all);
    ry = mix(ry, 0, all);
    sc = mix(sc, g.scale, all);
    o = mix(o, 1, all);
  }

  // In the envelope, and rising out of it like a hand of cards.
  const { pack = 0, rise = 1, env = 1 } = pose;
  if (pack > 0.001) {
    const e = d > 5 ? d - N : d;
    const up = clamp(rise * 1.22 - Math.abs(e) * 0.045, -0.05, 1.1);
    X = mix(X, W / 2 + e * cw * (0.018 + 0.085 * up), pack);
    Y = mix(Y, g.envelope.y + (1 - env) * g.envelope.far * 0.92 - up * ch * (m ? 0.62 : 0.66) + Math.abs(e) * Math.abs(e) * cw * 0.006 * up, pack);
    rz = mix(rz, e * (0.5 + 3.6 * up) - (1 - env) * 7, pack);
    ry = mix(ry, 0, pack);
    sc = mix(sc, 0.9 * (0.94 + 0.06 * env), pack);
    o = mix(o, Math.abs(e) > 4.6 ? 0 : 1, pack);
  }
  o = clamp(o, 0, 1);
  return {
    transform: `translate(${(X - cw / 2).toFixed(2)}px,${(Y - ch / 2).toFixed(2)}px) perspective(900px) rotateZ(${rz.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${sc.toFixed(4)})`,
    opacity: o.toFixed(3),
    visibility: o < 0.02 ? "hidden" : "",
    zIndex: Math.round(100 - Math.abs(d) * 8 - (d > 0 ? 1 : 0)),
    // Percent across the card, as in the design.
    shine: `${(50 + d * 34).toFixed(1)}%`,
    sheen: `translateX(${((-(50 + d * 34) * 160) / 260).toFixed(2)}%)`,
  };
}

// The opening letter's envelope: up from below, then down and away.
export function envelopeAt({ env, gone }: { env: number; gone: number }, g: Layout) {
  return {
    x: g.width / 2,
    y: g.envelope.y + (1 - env) * g.envelope.far * 0.92 + gone * g.envelope.far * 0.95,
    turn: (1 - env) * -7 + gone * 5,
    seen: env >= 0.004 && gone <= 0.985,
  };
}

// The closing letter, `inside` from 0 (a hand of cards) to 1 (all put away).
export function packed(i: number, inside: number, { count, width, y, card }: { count: number; width: number; y: number; card: { w: number; h: number } }) {
  const e = i - (count - 1) / 2;
  const u = 1 - clamp(inside * 1.25 - (count - 1 - i) * 0.028, 0, 1);
  const X = width / 2 + e * card.w * (width < 900 ? 0.2 : 0.4) * u + e * card.w * 0.02;
  const Y = y - u * (card.h * 0.98 - Math.abs(e) * Math.abs(e) * card.w * 0.013);
  return `translate(${(X - card.w / 2).toFixed(1)}px,${(Y - card.h / 2).toFixed(1)}px) rotate(${(e * (5.2 * u + 0.4)).toFixed(2)}deg) scale(${(1 - 0.04 * (1 - u)).toFixed(3)})`;
}

// The letter's own paper, in seconds from the moment the cards begin to rise.
// It comes up behind them, folds itself into a bird, and flies away over them.
export const BIRD = { folds: 0.62, flies: 1.3, away: 3.1 };
const FRAMES = 24;
const ease = (p: number) => 1 - (1 - p) ** 3;
export function birdAt(time: number, g: Layout) {
  const size = g.card.w * (g.phone ? 1.08 : 0.94);
  const { x: X, y: Y } = envelopeAt({ env: 1, gone: 0 }, g);
  const top = Math.max(Y - g.card.h * 1.42, size * 0.3);
  const up = ease(clamp(time / 0.95, 0, 1));
  const fold = clamp((time - BIRD.folds) / (BIRD.flies - BIRD.folds), 0, 1);
  const p = clamp((time - BIRD.flies) / (BIRD.away - BIRD.flies), 0, 1);
  // Slow as it takes off, quick as it leaves. One curve: a dip to the left, then up and out.
  const q = p ** 1.6;
  const curve = (a: number, b: number, c: number, d: number) => (1 - q) ** 3 * a + 3 * (1 - q) ** 2 * q * b + 3 * (1 - q) * q * q * c + q ** 3 * d;
  const x = curve(X, X - g.width * (g.phone ? 0.04 : 0.08), X + g.width * 0.18, g.width + size * 0.7);
  const y = curve(Y + (top - Y) * up, top + size * (g.phone ? 0.04 : 0.2), top - size * 0.04, g.phone ? size * 0.1 : -size * 0.3);
  const beat = Math.floor(((time - BIRD.flies) / 0.62) * FRAMES) % FRAMES;
  const cell = p > 0 ? Math.max(beat, 0) : Math.round(fold * (FRAMES - 1));
  return {
    seen: time >= 0 && time < BIRD.away, flying: p > 0, size,
    // Behind the cards until it is above them.
    zIndex: time < 0.78 ? 12 : 170,
    transform: `translate(${(x - size / 2).toFixed(1)}px,${(y - size / 2).toFixed(1)}px) rotate(${(-13 * Math.sin(Math.min(q * 1.5, 1) * Math.PI * 0.62)).toFixed(2)}deg) scale(${(0.86 + 0.14 * up - 0.3 * q).toFixed(3)})`,
    // Which of the 8 by 3 pictures.
    frame: `translate(${-(cell % 8) * 12.5}%,${(-Math.floor(cell / 8) * 100) / 3}%)`,
  };
}
