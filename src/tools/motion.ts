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
export function layout({ count, width, height, card }: { count: number; width: number; height: number; card: { w: number; h: number } }) {
  const phone = isPhone(width);
  const columns = Math.min(count, phone ? 2 : 5);
  const pad = phone ? 14 : Math.max(28, width * 0.05);
  const gap = phone ? 10 : 18;
  const cell = (width - 2 * pad - gap * (columns - 1)) / columns;
  const scale = Math.min(cell / card.w, phone ? 9 : (height - 300 - gap) / 2 / card.h);
  const rowHeight = card.h * scale + gap;
  const rows = Math.ceil(count / columns);
  const wide = columns * card.w * scale + (columns - 1) * gap;
  return {
    count, width, card, phone, columns, gap, scale, rowHeight,
    height: Math.max(height, 680),
    x: (width - wide) / 2,
    y: phone ? 128 : Math.max(150, (height - rows * rowHeight) / 2 + 14),
    gridHeight: rows * rowHeight,
  };
}

// pos: which card is in front. row, fan, grid: how much of each other view.
export type Pose = { pos: number; row: number; fan: number; grid: number };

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

  const r = pose.row;
  if (r > 0.001) {
    x = mix(x, d * cw * 1.07, r);
    y = mix(y, d * d * 5, r);
    rz = mix(rz, d * 1.2, r);
    ry = mix(ry, -d * 7, r);
    sc = mix(sc, 1 - Math.min(Math.abs(d) * 0.035, 0.2), r);
    o = mix(o, Math.abs(d) > 3.2 ? 1 - (Math.abs(d) - 3.2) : 1, r);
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

  // `height` is at least 680, but the design centres the ring on it either way.
  let X = W * (m ? 0.4 : 0.325) + x;
  let Y = (m ? cw * 0.42 + 172 : g.height * 0.5 + 6) + y;
  const all = pose.grid;
  if (all > 0.001) {
    X = mix(X, g.x + (i % g.columns) * (cw * g.scale + g.gap) + (cw * g.scale) / 2, all);
    Y = mix(Y, g.y + Math.floor(i / g.columns) * g.rowHeight + (ch * g.scale) / 2, all) - Math.sin(all * Math.PI) * 40;
    rz = mix(rz, 0, all);
    ry = mix(ry, 0, all);
    sc = mix(sc, g.scale, all);
    o = mix(o, 1, all);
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
