// Why it is needed. 7,164 dots, one for each language in use, drawn once from
// left to right when they are first seen, and a hundred dots for each share.
const LANGUAGES = 7164, SPOKEN = 7, DRAW_MS = 1500;

export function why(section) {
  const canvas = section.querySelector('canvas'), g = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  section.querySelectorAll('.hund').forEach((box) => {
    const lit = Number(box.dataset.lit);
    box.innerHTML = Array.from({ length: 100 }, (_, i) => `<i style="--k:${i}"${i < lit ? ' class="lit"' : ''}></i>`).join('');
  });
  let columns = 0, size = 0, dpr = 1, done = 0, raf = 0, begun = 0;
  const lit = () => Array.from({ length: SPOKEN }, (_, i) => {
    const rows = Math.ceil(LANGUAGES / columns), x = Math.round(columns * (0.09 + i * 0.137)), y = Math.round(rows * (0.28 + 0.44 * ((i * 0.618) % 1)));
    return y * columns + x;
  });
  const dot = (i, r, color) => {
    g.fillStyle = color; g.beginPath(); g.arc(((i % columns) + 0.5) * size, (Math.floor(i / columns) + 0.5) * size, r, 0, 6.284); g.fill();
  };
  // Column by column, so only what is new is drawn in each frame.
  const draw = (to) => {
    const rows = Math.ceil(LANGUAGES / columns);
    for (let c = done; c < to; c++) for (let y = 0; y < rows; y++) { const i = y * columns + c; if (i < LANGUAGES) dot(i, size * 0.27, 'rgba(242,199,146,.34)'); }
    done = to;
  };
  const finish = () => { for (const i of lit()) { dot(i, size * 1.5, 'rgba(238,127,92,.24)'); dot(i, size * 0.78, '#ee7f5c'); } };
  const fit = () => {
    const width = canvas.clientWidth; if (!width) return;
    // 199 by 36 is exactly 7,164.
    columns = width > 700 ? 199 : 90; size = width / columns; dpr = Math.min(2, window.devicePixelRatio || 1);
    const height = Math.ceil(LANGUAGES / columns) * size;
    canvas.style.height = height + 'px'; canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); done = 0;
    if (begun) { cancelAnimationFrame(raf); draw(columns); finish(); }
  };
  const start = () => {
    begun = performance.now();
    if (calm) { draw(columns); finish(); return; }
    const step = (now) => {
      const p = Math.min(1, (now - begun) / DRAW_MS); draw(Math.ceil(columns * (1 - Math.pow(1 - p, 2))));
      if (p < 1) raf = requestAnimationFrame(step); else finish();
    };
    raf = requestAnimationFrame(step);
  };
  let width = 0;
  new ResizeObserver(() => { if (canvas.clientWidth !== width) { width = canvas.clientWidth; fit(); } }).observe(canvas);
  fit();
  const once = (el, share, then) => new IntersectionObserver(([e], me) => { if (e.isIntersecting) { me.disconnect(); then(); } }, { threshold: share }).observe(el);
  once(canvas, 0.35, start);
  section.querySelectorAll('article').forEach((a) => once(a, 0.4, () => a.classList.add('whyseen')));
}
