// The top of the landing page: the letter that opens, the header, the giant word,
// the map behind it and the punctuation that falls. Its classes start with z-.
export class Top {
  constructor() { this.el = null; this.root = (n) => { this.el = n; }; this.marks = []; this.tm = 0; this.zz = 0; this.text = []; this.mx = 0; this.my = 0; }
  mount() {
    const r = this.el; if (!r) return;
    const q = (s) => r.querySelector(s);
    this.mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.tall = window.innerHeight > 2200;
    r.classList.toggle('z-tall', this.tall);
    this.n = { intro: q('[data-intro]'), hero: q('[data-hero]'), pin: q('.z-pin'), z: q('[data-z]'), big: q('.z-big'), t: q('[data-tee]'), rain: q('[data-rain]'), map: q('.z-mapbox'), copy: q('.z-copy'), h1: q('[data-h1]'), hd: q('.z-hd'), lang: q('[data-lang]'), chip: q('[data-langbtn]'), menu: q('[data-menu]'), pill: q('[data-menubtn]') };
    this.shotsEl = q('#everything'); this.cream = [q('#when'), q('#honest'), q('#everything')]; this.ptr = { x: 0, y: 0, vx: 0, vy: 0, on: false, t: 0 };
    this.g = this.n.rain.getContext('2d');
    this.still0 = this.tall || this.mq.matches;
    this.drawMap(); this.drawRoutes(); this.glyphs(); this.words('en');
    this.onTap = (e) => {
      const t = e.target.closest('button'), n = this.n;
      const a = e.target.closest('a[href^="#"]');
      if (a && r.contains(a)) { const to = r.querySelector(a.getAttribute('href')); if (to) { e.preventDefault(); this.close(); this.go(to); } return; }
      if (!t || !r.contains(t)) { if (!e.target.closest('.z-morph')) this.close(); return; }
      if (t.dataset.langbtn !== undefined) this.toggle(n.lang, n.chip, n.menu);
      else if (t.dataset.menubtn !== undefined) this.toggle(n.menu, n.pill, n.lang);
      else if (t.dataset.pick) this.pick(t.dataset.pick);
      else if (t.dataset.skip !== undefined) this.finish(true);
      else if (t.dataset.replay !== undefined) this.play();
    };
    this.onKey = (e) => { if (e.key === 'Escape') this.close(); };
    // A phone's address bar changes the height while you scroll: only a new width is a real resize there.
    this.onResize = () => { if (window.innerWidth === this.vw && window.innerWidth < 860) return; this.size(); if (this.still0) this.still(); };
    this.onOver = (e) => { const m = e.target.closest('.z-morph'), hl = m && m.querySelector('.z-hl'); if (!hl) return; const it = e.target.closest('a,button'); if (it) { hl.style.transform = 'translateY(' + it.offsetTop + 'px)'; hl.style.height = it.offsetHeight + 'px'; hl.classList.add('z-on'); } };
    this.onMove = (e) => {
      const b = this.n.pin.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, now = performance.now(), p = this.ptr, dt = Math.max(8, now - p.t);
      if (p.on && dt < 120) { p.vx += ((x - p.x) / dt * 1000 - p.vx) * 0.4; p.vy += ((y - p.y) / dt * 1000 - p.vy) * 0.4; }
      p.x = x; p.y = y; p.t = now; p.on = true;
    };
    this.onLeave = () => { this.ptr.on = false; };
    window.addEventListener('click', this.onTap, true);
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('resize', this.onResize);
    r.addEventListener('pointerover', this.onOver);
    this.n.pin.addEventListener('pointermove', this.onMove, { passive: true });
    this.n.pin.addEventListener('pointerleave', this.onLeave);
    this.size();
    if (document.fonts) Promise.all([['600 40px Inter', 'DŪTA'], ["500 40px 'Noto Naskh Arabic'", '،؟'], ["500 40px 'Noto Sans Devanagari'", '।॥'], ["500 40px 'Noto Sans JP'", '。、「」']].map(([f, s]) => document.fonts.load(f, s).catch(() => 0))).then(() => { this.size(); if (this.still0) this.still(); });
    if (this.tall) { r.classList.add('z-ready'); this.still(); return; }
    this.io = new IntersectionObserver((es) => { this.seen = es[0].isIntersecting; this.run(); }); this.io.observe(this.n.hero);
    if (this.mq.matches || this.seenIt()) this.finish(true); else this.play();
    this.loop();
  }
  unmount() {
    cancelAnimationFrame(this.raf); cancelAnimationFrame(this.sim); clearTimeout(this.t1); clearTimeout(this.t2); if (this.io) this.io.disconnect();
    window.removeEventListener('click', this.onTap, true); window.removeEventListener('keydown', this.onKey); window.removeEventListener('resize', this.onResize);
  }

  // ---------- the world behind: dots drawn once from a tiny land mask ----------
  drawMap() {
    const M = '176,66,AAAABAAHw////AAAAAAAAAAwAAAAAAAAAADBHwAP//wAAAAADAA//gAcAAAAAAAfme/gB//4AAAAADAk////BgAAADgAAfhn+AH/+AAAAAAgf//////+AAH////8ux4B/+AAAH/AP//////////w//////8Pg/4AAAH/9///////////AH/////6DwHwB4ADz4/3//+//////wH/7P//4AAA4AAAD5////+ED/////4B/j///8A8ACAAAB+f///////9//DAABAB///AP4AAAAATD/////////gCAAAAAf//+B/AAAAGCz/////////gDgAAAAD///9/8AAACwj/////////4A4AAAAAf/////gAABu///////////wIAAAAAD////8AAAAA///////////4AAAAAAAP////HAAAAf//////////8AAAAAAAH////4AAAAH//r9//////+AAAAAAAB////wAAAAB9Pwef//////EAAAAAAAf///4AAAAD4J8Dz//////AAAAAAAAH///8AAAAA8AJ/8//////ggAAAAAAA///+AAAAAPACf/P////+YIAAAAAAAH///gAAAABPgAP//////iOAAAAAAAA///wAAAAA/4AH//////4AAAAAAAAAH//wAAAAAf/zh///////AAAAAAAAAAf/EAAAAAH//////////wAAAAAAAAAL+AgAAAAD////8/////4AAAAAAAAABfAAAAAAB///+/h////8AAAAAAAAAADwAAAAAA////n/h///+AAAAAAAAAAA8AAAAAAP///9/4P+f8AAAAAAAAAAAHiAQAAAD////P8B/D9AAAAAAAAAAAAfgAAAAA////5+APA/AQAAAAAAAAAAAeAAAAAP////eADgD4AAAAAAAAAAAABgAAAAD////8AAYA+AAAAAAAAAAAAAIMAAAA////+YAGABgAAAAAAAAAAAABH+AAAH////+ABACAAAAAAAAAAAAAAD/wAAA/////AAEAAAQAAAAAAAAAAAA//AAACB///wAAAUDAAAAAAAAAAAAAP/4AAAAH//4AAADhwAAAAAAAAAAAAH//AAAAB//4AAAA58AAAAAAAAAAAAB//8AAAAf/8AAAAGOAAAAAAAAAAAAAf//4AAAH//AAAAAxoHwAAAAAAAAAAP///gAAA//gAAAAAAAeAAAAAAAAAAB///4AAAP/4AAAAAoADwAAAAAAAAAAP//+AAAD/+AAAAAAAACAAAAAAAAAAD///AAAAf/wAAAAAAAAAAAAAAAAAAAf//gAAAP/8AAAAAAB5AAAAAAAAAAAH//4AAAD//MAAAAAB+YAAAAAAAAAAAf/+AAAA//DAAAAAA/+AAAAAAAAAAAD//AAAAP/gwAAAAAf/wAAAAAAAAAAA//wAAAB/4cAAAAA//+AAAAAAAAAAAP/gAAAAf+GAAAAAf//wAAAAAAAAAAH/wAAAAH/AAAAAAD//+AAAAAAAAAAB/8AAAAA/wAAAAAA///gAAAAAAAAAAf+AAAAAP4AAAAAAP//4AAAAAAAAAAH/gAAAAB8AAAAAAB+f+AAAAAAAAAAB/wAAAAAYAAAAAAAYD/AAAAAAAAAAA/wAAAAAAAAAAAAAAAPgAAAAAAAAAAP8AAAAAAAAAAAAAAABwAGAAAAAAAAD8AAAAAAAAAAAAAAAAAAAAAAAAAAAA8AAAAAAAAAAAAAAAABAAgAAAAAAAAPAAAAAAAAAAAAAAAAAAAwAAAAAAAADgAAAAAAAAAAAAAAAAAAAAAAAAAAAB4AAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAADgAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'.split(','), GW = +M[0], GH = +M[1], raw = atob(M[2]);
    const c = this.n.map.querySelector('canvas'), dpr = Math.min(1.5, window.devicePixelRatio || 1);
    c.width = 1600 * dpr; c.height = 604 * dpr; const g = c.getContext('2d'); g.scale(dpr, dpr); g.fillStyle = '#f2c792';
    const sx = 1600 / GW, sy = 604 / GH;
    for (let i = 0; i < GW * GH; i++) {
      if (!(raw.charCodeAt(i >> 3) & (128 >> (i & 7)))) continue;
      const x = (i % GW + 0.5) * sx, y = (Math.floor(i / GW) + 0.5) * sy;
      g.beginPath(); g.arc(x, y, 2.1, 0, 6.283); g.fill();
    }
  }
  // Messages in flight between the places on this page.
  drawRoutes() {
    const P = (lat, lon) => [(lon + 180) / 360 * 1600, (78 - lat) / 136 * 604];
    const C = { ny: [40.7, -74, 'NEW YORK'], mx: [19.4, -99.1, ''], pa: [48.9, 2.35, ''], ag: [27.2, 78, ''], ky: [35, 135.8, 'KYOTO'], sz: [22.5, 114, 'SHENZHEN'], mn: [14.6, 121, 'MANILA'], db: [25.2, 55.3, ''], ly: [45.8, 4.8, ''], la: [6.5, 3.4, ''], sp: [-23.5, -46.6, ''] };
    const R = [['ny', 'mx'], ['pa', 'ag'], ['sz', 'ny'], ['db', 'mn'], ['la', 'pa'], ['ky', 'sp'], ['ag', 'ky']];
    let h = '';
    R.forEach(([a, b], i) => {
      const [x1, y1] = P(C[a][0], C[a][1]), [x2, y2] = P(C[b][0], C[b][1]), d = Math.hypot(x2 - x1, y2 - y1), mx = (x1 + x2) / 2, my = (y1 + y2) / 2 - d * 0.28;
      const path = 'M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y2.toFixed(1);
      const dl = (i * 1.7).toFixed(2) + 's', dur = (7.6 + (i % 3) * 1.3).toFixed(1) + 's';
      h += '<path class="z-route" d="' + path + '"/><path class="z-route z-lit" pathLength="1" d="' + path + '" style="animation-delay:' + dl + ';animation-duration:' + dur + '"/>';
      h += '<circle r="3.4" fill="#fdf0dc"><animateMotion dur="' + dur + '" begin="' + dl + '" repeatCount="indefinite" keyPoints="0;1;1" keyTimes="0;.55;1" calcMode="linear" path="' + path + '"/></circle>';
      h += '<circle class="z-city z-ring" cx="' + x2.toFixed(1) + '" cy="' + y2.toFixed(1) + '" r="6" style="animation-delay:' + dl + ';animation-duration:' + dur + '"/>';
    });
    Object.values(C).forEach(([la, lo, name]) => { const [x, y] = P(la, lo); h += '<circle class="z-city" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="2.6"/>' + (name ? '<text class="z-cityname" x="' + (x + 7).toFixed(1) + '" y="' + (y - 6).toFixed(1) + '">' + name + '</text>' : ''); });
    this.n.map.querySelector('svg').innerHTML = h;
  }

  // ---------- punctuation from many scripts, drifting down like petals ----------
  glyphs() {
    const L = "'Inter', 'Inter Variable', sans-serif", A = "'Noto Naskh Arabic', serif", D = "'Noto Sans Devanagari', sans-serif", J = "'Noto Sans JP', 'Noto Sans CJK JP', sans-serif";
    // [mark, font, 1 = tall enough to topple over when it lands]
    this.G = [['!', L, 1], ['?', L, 1], ['!', L, 1], ['?', L, 1], ['¡', L, 1], ['¿', L, 1], ['‽', L, 1], ['…', L], [',', L], [';', L, 1], [':', L], ['“', L], ['”', L], ['«', L], ['»', L], ['.', L], ['。', J], ['、', J], ['「', J, 1], ['」', J, 1], ['،', A], ['؟', A, 1], ['؛', A], ['।', D, 1], ['॥', D, 1]];
  }
  spawn(y) {
    const [ch, fam, tall] = this.G[Math.floor(Math.random() * this.G.length)], R = Math.random, big = R() < 0.55, z = big ? 0.78 + R() * 0.22 : 0.45 + R() * 0.3, flat = tall && R() < (big ? 0.7 : 0.6), sz = (big ? (flat ? 175 + R() * 105 : 105 + R() * 75) : 32 + R() * 36) * this.s, g = this.g, f = '500 ' + sz.toFixed(1) + 'px ' + fam;
    g.font = f; const t = g.measureText(ch), l = t.actualBoundingBoxLeft, rr = t.actualBoundingBoxRight, up = t.actualBoundingBoxAscent, dn = t.actualBoundingBoxDescent;
    const m = { ch, f, z, w: l + rr, h: up + dn, cx: (rr - l) / 2, cy: (dn - up) / 2, x: R() * this.W, y: 0, vx: 0, vy: 30, r: (R() - 0.5) * 2, v0: (R() - 0.5) * 0.7, sp: 0.42 + R() * 0.34, ph: R() * 6.28, q: R() * 6.28, fx: 1, rest: flat ? (R() < 0.5 ? -1 : 1) * (1.35 + R() * 0.3) : (R() - 0.5) * 0.6, st: 0, age: 0, fade: 1, dim: 1, out: false, a: big ? 0.96 : 0.25 + 0.5 * z, c: this.ink ? this.ink[Math.floor(R() * this.ink.length)] : big ? ['#ee7f5c', '#c4936f', '#8d6c74', '#c4936f'][Math.floor(R() * 4)] : R() < 0.2 ? '#ee7f5c' : '#f6e3c6', lift: big ? R() * 3 : (1 - z) * 22, hop: big ? 1 : 0 };
    m.vr = m.v0; m.y = y === undefined ? -m.h - 10 : y; m.born = this.tm;
    let i = this.marks.length; while (i && this.marks[i - 1].z > z) i--; this.marks.splice(i, 0, m); return m;
  }
  ground(m, a) { return this.H - 5 - m.lift - (Math.abs(Math.sin(a)) * m.w + Math.abs(Math.cos(a)) * m.h) / 2; }
  // Resting marks take turns along the floor instead of heaping up in one place.
  gap() {
    let bx = 0, bd = -1;
    for (let i = 0; i < 9; i++) { const x = 24 + Math.random() * (this.W - 48); let d = 1e9; for (const m of this.marks) if (!m.out) d = Math.min(d, Math.abs(m.x - x)); if (d > bd) { bd = d; bx = x; } }
    return bx;
  }
  tick(dt) {
    const t = (this.tm += dt), M = this.marks, p = this.ptr, pv = Math.hypot(p.vx, p.vy), W = this.W, k1 = Math.min(1, dt * 1.2);
    if ((this.next -= dt) < 0) {
      let f = 0; for (const m of M) if (!m.st) f++;
      if (f < this.maxF) { const m = this.spawn(); m.x = this.gap(); }
      this.next = (this.ink ? 0.35 : this.small ? 1.1 : 0.6) + Math.random() * (this.ink ? 0.4 : 0.8);
    }
    let rest = 0, old = null;
    for (let i = M.length; i--;) {
      const m = M[i]; m.age += dt;
      let under = 0; if (!m.st) for (const b of this.text) if (m.x + m.w / 2 > b[0] && m.x - m.w / 2 < b[2] && m.y + m.h / 2 > b[1] && m.y - m.h / 2 < b[3]) under = 1;
      m.dim += ((under ? (this.ink ? 0.22 : 0.1) : 1) - m.dim) * Math.min(1, dt * 3);
      if (m.out && (m.fade -= dt * 0.4) <= 0) { M.splice(i, 1); continue; }
      if (!m.st) {
        const sw = Math.sin(t * m.sp + m.ph), wind = 0.3 + 0.45 * Math.sin(t * 0.37 - m.x * 0.0019);
        m.vx += ((wind * 14 + sw * 20) * m.z - m.vx) * k1;
        m.vy += (((m.hop ? 58 : 14) + 62 * m.z * m.z + Math.cos(t * m.sp * 2 + m.ph * 2) * 8) - m.vy) * k1;
        m.vr += (m.v0 - m.vr) * k1;
        if (pv > 40) { const d = Math.hypot(m.x - p.x, m.y - p.y); if (d < 150) { const k = (1 - d / 150) * dt * 2.4; m.vx += p.vx * k; m.vy += p.vy * k * 0.6; m.vr += k * (p.vx > 0 ? 6 : -6); } }
        m.x += m.vx * dt; m.y += m.vy * dt; m.r += (m.vr + sw * 0.4) * dt; m.fx = 0.62 + 0.38 * Math.cos(t * m.sp * 1.3 + m.q);
        if (m.x < 14) { m.x = 14; m.vx = 8; } else if (m.x > W - 14) { m.x = W - 14; m.vx = -8; }
        if (m.vy > 0 && m.y >= this.ground(m, m.r)) { m.st = 1; m.tr = m.rest + Math.round((m.r - m.rest) / 6.2832) * 6.2832; }
      } else {
        m.r += (m.tr - m.r) * Math.min(1, dt * 4); m.fx += (1 - m.fx) * Math.min(1, dt * 4); m.y += (this.ground(m, m.r) - m.y) * Math.min(1, dt * 9);
        for (const o of M) if (o !== m && o.st) { const dx = m.x - o.x, g = (m.w + m.h + o.w + o.h) / 4 + 5 - Math.abs(dx); if (g > 0) m.x = Math.max(16, Math.min(W - 16, m.x + (dx < 0 ? -1 : 1) * Math.min(g, 12) * dt * 1.6)); }
        if (pv > 260 && !m.out && Math.hypot(m.x - p.x, m.y - p.y) < 80) { m.st = 0; m.vy = -(90 + Math.random() * 90); m.vx = Math.max(-160, Math.min(160, p.vx * 0.15)); m.vr = (Math.random() - 0.5) * 5; }
        if (!m.out) { rest++; if (!old || m.born < old.born) old = m; }
      }
    }
    if (rest > this.maxR) old.out = true;
    const e = Math.exp(-dt * 7); p.vx *= e; p.vy *= e;
    if (!this.small && !this.ink) {
      const on = p.on && !this.zz, q = Math.min(1, dt * 3); this.mx += ((on ? p.x / W - 0.5 : 0) - this.mx) * q; this.my += ((on ? p.y / this.H - 0.5 : 0) - this.my) * q;
      const k = Math.max(0, 1 - this.zz * 20);
      this.n.map.style.translate = (this.mx * -20).toFixed(1) + 'px ' + (this.my * -12).toFixed(1) + 'px'; this.n.big.style.translate = (this.mx * 14 * k).toFixed(1) + 'px ' + (this.my * 10 * k).toFixed(1) + 'px';
    }
    this.draw();
  }
  draw() {
    const g = this.g, d = this.dpr; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    const z = this.zz, soft = Math.max(0, 1 - z * 2.5);
    if (soft) for (const m of this.marks) { g.setTransform(d, 0, 0, d, m.x * d, m.y * d); g.rotate(m.r); g.scale(m.fx, 1); g.globalAlpha = Math.min(1, m.age) * m.a * m.fade * m.dim * soft; g.fillStyle = m.c; g.font = m.f; g.fillText(m.ch, -m.cx, -m.cy); }
    g.globalAlpha = 1;
    // While it grows, the word is drawn here as outlines, so its edges stay sharp at any size.
    if (z && this.word) {
      const w = this.word, k = Math.exp(z * z * z * Math.log(90)), c = Math.max(0, (z - 0.75) * 4), mix = (a, b) => Math.round(a + (b - a) * c);
      g.setTransform(d * k, 0, 0, d * k, (this.ox - this.ox * k) * d, (this.oy - this.oy * k) * d); g.fillStyle = 'rgb(' + mix(246, 253) + ',' + mix(227, 240) + ',' + mix(198, 220) + ')'; g.font = w.f;
      for (const [ch, x] of w.l) g.fillText(ch, x, w.y);
    }
  }
  // The same weather again at the very end of the page.
  foot(c, box, ink) {
    const f = Object.create(Object.getPrototypeOf(this)); f.G = this.G; f.g = c.getContext('2d'); f.marks = []; f.text = []; f.tm = 0; f.zz = 0; f.ink = ink; f.ptr = { x: 0, y: 0, vx: 0, vy: 0, on: false }; f.still0 = this.still0; f.raining = true; f.next = 0.2;
    f.fit = () => {
      f.W = box.offsetWidth; f.H = box.offsetHeight; f.small = window.innerWidth < 860; f.dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const w = Math.round(f.W * f.dpr), h = Math.round(f.H * f.dpr); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      f.s = f.small ? 0.5 : Math.max(0.7, Math.min(1.3, f.W / 1440)); f.maxR = f.small ? 9 : 16; f.maxF = f.small ? 6 : 10;
      f.text = [...box.querySelectorAll('.cant h2,.cant p')].map((e) => { let x = 0, y = 0, o = e; while (o && o !== box) { x += o.offsetLeft; y += o.offsetTop; o = o.offsetParent; } return [x - 10, y - 8, x + e.offsetWidth + 10, y + e.offsetHeight + 8]; });
      if (f.still0) f.still(); else if (!f.marks.length && f.seen) for (let k = 0; k < (f.small ? 5 : 8); k++) { const m = f.spawn(f.H * (0.42 - k * 0.1)); m.x = f.gap(); m.age = 1; }
    };
    f.fit(); return f;
  }
  run() {
    cancelAnimationFrame(this.sim); if (this.still0 || !this.seen || !this.raining) return;
    let prev = 0; const f = (now) => { const dt = Math.min(0.04, prev ? (now - prev) / 1000 : 0.016); prev = now; this.tick(dt); this.sim = requestAnimationFrame(f); }; this.sim = requestAnimationFrame(f);
  }
  // For views without motion: some already landed, a few caught in the air.
  still() {
    this.marks = []; const W = this.W;
    for (let i = 0; i < this.maxR; i++) { const m = this.spawn(0); m.x = 20 + ((i * 0.618 + 0.13) % 1) * (W - 40); m.st = 1; m.r = m.tr = m.rest; m.y = this.ground(m, m.r); m.age = 9; }
    for (const m of this.marks) m.dim = 1;
    for (let i = 0; i < this.maxF; i++) { const m = this.spawn(this.H * (0.06 + ((i * 0.53) % 1) * 0.8)); m.x = ((i * 0.37 + 0.2) % 1) * W; m.age = 9; if (this.text.some((b) => m.x > b[0] && m.x < b[2] && m.y > b[1] && m.y < b[3])) m.dim = 0; }
    this.draw();
  }

  // ---------- sizes and header panels ----------
  size() {
    const n = this.n; if (!n) return;
    n.lang.style.setProperty('--cw', n.chip.offsetWidth + 'px'); n.menu.querySelector('.z-morph').style.setProperty('--pw', n.pill.offsetWidth + 'px');
    this.heroY = n.hero.getBoundingClientRect().top + window.scrollY;
    this.vw = window.innerWidth; this.small = this.vw < 860;
    const t = n.t, big = n.big, c = n.rain;
    this.ox = big.offsetLeft + t.offsetLeft + t.offsetWidth / 2 + this.stem(t); this.oy = big.offsetTop + t.offsetTop + t.offsetHeight * 0.62;
    const cs = getComputedStyle(big), f = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; this.g.font = f;
    const mt = this.g.measureText('T'), up = mt.fontBoundingBoxAscent, dn = mt.fontBoundingBoxDescent;
    this.word = { f, y: big.offsetTop + (big.offsetHeight + up - dn) / 2, l: [...big.children].map((e) => [e.textContent, big.offsetLeft + e.offsetLeft]) };
    this.W = n.pin.offsetWidth; this.H = n.pin.offsetHeight; this.track = n.hero.offsetHeight - this.H;
    this.dpr = Math.min(this.small ? 1.5 : 2, window.devicePixelRatio || 1);
    const w = Math.round(this.W * this.dpr), h = Math.round(this.H * this.dpr); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.s = this.small ? Math.min(0.62, this.H / 1250) : Math.max(0.7, Math.min(1.4, this.W / 1440, this.H / 860)); this.maxR = Math.max(6, Math.min(20, Math.round(this.W / 96))); this.maxF = this.small ? 7 : 13; this.texts();
  }
  // Where the words are, so a passing mark goes faint behind them and never reads as a typo.
  texts() { this.text = [...this.el.querySelectorAll('.z-h1 .z-ln, .z-side p, .z-cta')].map((e) => { let x = 0, y = 0, o = e; while (o && o !== this.n.pin) { x += o.offsetLeft; y += o.offsetTop; o = o.offsetParent; } return [x - 14, y - 10, x + e.offsetWidth + 14, y + e.offsetHeight + 6]; }); }
  stem(t) {
    try {
      const cs = getComputedStyle(t), w = Math.ceil(t.offsetWidth), h = Math.ceil(t.offsetHeight), c = document.createElement('canvas'); c.width = w * 2; c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true }); g.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily; g.textBaseline = 'middle'; g.fillText('T', w / 2, h / 2);
      const row = g.getImageData(0, Math.round(h * 0.6), c.width, 1).data; let best = 0, bs = -1, run = 0, st = 0;
      for (let x = 0; x < c.width; x++) { if (row[x * 4 + 3] > 128) { if (!run) st = x; run++; if (run > best) { best = run; bs = st; } } else run = 0; }
      // the glyph starts at the left of its box, so measure the stem from there (tracking included)
      return bs < 0 ? 0 : (bs + best / 2 - w / 2) - w / 2;
    } catch (e) { return 0; }
  }
  toggle(box, btn, other) {
    const open = !box.classList.contains('z-open'); this.close();
    box.classList.toggle('z-open', open); btn.setAttribute('aria-expanded', String(open));
    if (box === this.n.lang) box.classList.add('z-used');
  }
  close() { const n = this.n; n.lang.classList.remove('z-open'); n.menu.classList.remove('z-open'); n.chip.setAttribute('aria-expanded', 'false'); n.pill.setAttribute('aria-expanded', 'false'); this.el.querySelectorAll('.z-hl').forEach((h) => h.classList.remove('z-on')); }
  words(code) {
    const W = {
      en: ["Talk in your language.", "They hear it in theirs.", "Dūta is a voice messenger that translates, checks that nothing changed, then plays your message on their phone. No app. No account.", "Send a message", "See what it does"],
      es: ["Habla en tu idioma.", "Te oyen en el suyo.", "Dūta es un mensajero de voz que traduce, comprueba que nada cambió y reproduce tu mensaje en su teléfono. Sin app. Sin cuenta.", "Enviar mensaje", "Ver qué hace"],
      fr: ["Parlez votre langue.", "On vous entend dans la sienne.", "Dūta est une messagerie vocale qui traduit, vérifie que rien n'a changé, puis lit votre message sur l'autre téléphone. Sans appli. Sans compte.", "Envoyer un message", "Voir ce qu'elle fait"],
      hi: ["अपनी भाषा में बोलिए।", "वे अपनी भाषा में सुनेंगे।", "Dūta आवाज़ वाला मैसेंजर है। यह अनुवाद करता है, जाँचता है कि कुछ बदला नहीं, फिर उनके फ़ोन पर सुनाता है। न ऐप, न अकाउंट।", "संदेश भेजें", "देखें यह क्या करता है"],
      ja: ["あなたの言葉で話す。", "相手の言葉で届く。", "Dūta は音声メッセンジャー。訳して、意味が変わっていないか確かめ、相手の電話で再生します。アプリも登録も不要。", "メッセージを送る", "できることを見る"]
    }[code];
    let i = 0; const ln = (s, m) => '<span class="z-ln' + m + '" aria-hidden="true">' + s.split(' ').map((w) => '<span class="z-w" style="--i:' + (i++) + '">' + w + '</span>').join(' ') + '</span>';
    const h = this.n.h1; h.innerHTML = ln(W[0], '') + ln(W[1], ' z-m'); h.setAttribute('aria-label', W[0] + ' ' + W[1]);
    const T = { side: W[2], send: W[3], demo: W[4] }; this.el.querySelectorAll('[data-w]').forEach((e) => { e.textContent = T[e.dataset.w]; });
    this.n.copy.lang = code; this.texts();
  }
  pick(code) {
    const r = this.el; r.querySelectorAll('[data-pick]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pick === code)));
    r.querySelector('[data-code]').textContent = code.toUpperCase(); this.words(code);
    clearTimeout(this.t2); this.t2 = setTimeout(() => this.close(), 380); if (this.onPick) this.onPick(code);
  }

  // ---------- the letter intro ----------
  play() {
    const i = this.n.intro, r = this.el; clearTimeout(this.t1);
    i.classList.remove('z-run', 'z-out', 'z-gone'); r.classList.remove('z-ready'); void i.offsetWidth; i.classList.add('z-run');
    this.top();
    this.t1 = setTimeout(() => this.finish(false), 9650);
  }
  // The letter plays once per visit. After that the page opens straight away, and the menu can replay it.
  seenIt() { try { const seen = sessionStorage.getItem('letter'); sessionStorage.setItem('letter', '1'); return Boolean(seen) || window.location.hash.length > 1; } catch { return false; } }
  finish(now) {
    const i = this.n.intro; clearTimeout(this.t1);
    if (now) i.classList.add('z-gone'); else { i.classList.add('z-out'); this.t1 = setTimeout(() => i.classList.add('z-gone'), 1150); }
    this.el.classList.add('z-ready'); this.size();
    if (this.still0) { this.still(); return; }
    if (!this.raining) { this.raining = true; this.next = 0.4; for (let k = 0; k < (this.small ? 6 : 11); k++) { const m = this.spawn(this.H * (0.6 - k * 0.13)); m.x = this.gap(); } this.run(); }
  }
  // Scrolling: the word grows from the stem of its T until the screen is cream.
  loop() {
    const step = () => {
      this.raf = requestAnimationFrame(step);
      const n = this.n, top = this.heroY - window.scrollY; if (top === this.last || !this.track) return; this.last = top;
      const p = this.still0 ? 0 : Math.max(0, Math.min(1, -top / this.track)), z = Math.max(0, Math.min(1, (p - 0.04) / 0.74));
      this.zz = z;
      const past = top < -n.hero.offsetHeight + 60 || this.shotsEl.getBoundingClientRect().top < 42, under = past ? this.cream.findIndex((c) => { const b = c.getBoundingClientRect(); return b.top < 42 && b.bottom > 42; }) : -1;
      n.hd.classList.toggle('z-past', past); n.hd.classList.toggle('z-sand', under === 1); n.hd.classList.toggle('z-light', past ? under >= 0 : p > 0.73);
      n.hd.classList.toggle('z-mid', z > 0.5 && p <= 0.73);
      n.z.style.visibility = z ? 'hidden' : ''; if (z && !this.raining) this.draw();
      n.map.style.transform = z ? 'scale(' + (1 + 0.5 * z).toFixed(4) + ')' : ''; n.map.style.opacity = (1 - z * 0.8).toFixed(2);
      const f = Math.max(0, 1 - p * 4.5);
      n.copy.style.opacity = f.toFixed(2); n.copy.style.transform = p ? 'translateY(' + (-p * 260).toFixed(1) + 'px)' : ''; n.copy.style.visibility = f ? '' : 'hidden';
    };
    step();
  }
}
