// The landing page's motion. Positions are
// measured once in measure(); while scrolling only window.scrollY is read.
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import "./landing.css";
import { Top } from "./top.js";

const cell = (i) => "translate(" + -(i % 8) * 12.5 + "%," + -Math.floor(i / 8) * (100 / 3) + "%)";

class Duta {
  constructor(el) {
    this.el = el;
  }
  componentDidMount() {
    this.mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.onMq = () => { cancelAnimationFrame(this.raf); if (this.mq.matches) { this.rest(); this.drawWorld(0); this.flowTick(0, 0, true); } else this.tick(); };
    this.mq.addEventListener('change', this.onMq);
    this.mq.addEventListener('change', () => this.glideScroll());
    this.glideScroll();
    this.last = null;
    this.vel = 0;
    this.setupPage();
    this.setupWorld();
    this.measure();
    this.sizer = new ResizeObserver(() => { cancelAnimationFrame(this.sizing); this.sizing = requestAnimationFrame(() => { this.measure(); if (this.mq.matches) { this.rest(); this.drawWorld(0); this.flowTick(0, 0, true); } }); });
    this.sizer.observe(this.el);
    this.onMq();
    this.setupTop(); this.setupClip();
    // The path the pigeon takes is worked out while nothing else happens, well before it is seen.
    (window.requestIdleCallback || setTimeout)(() => { const F = this.flow, k = this.vw <= 860 ? 1 : 0; if (F && !F.paths[k]) F.paths[k] = this.trace(F.svgs[k]); }, { timeout: 6000 });
    this.onView = () => { if (window.innerHeight !== this.vh) this.measure(); if (this.mq.matches) this.drawWorld(0); };
    window.addEventListener('scroll', this.onView, { passive: true, capture: true });
    window.addEventListener('resize', this.onView);
  }
  componentWillUnmount() {
    cancelAnimationFrame(this.raf); if (this.top) this.top.unmount(); if (this.rain) cancelAnimationFrame(this.rain.sim); if (this.rainSee) this.rainSee.disconnect();
    window.removeEventListener('scroll', this.onView, { capture: true });
    window.removeEventListener('resize', this.onView);
    window.removeEventListener('click', this.onTap, true); if (this.watch) this.watch.disconnect(); if (this.arrival) this.arrival.disconnect(); if (this.sizer) this.sizer.disconnect();
    if (this.mq) this.mq.removeEventListener('change', this.onMq);
  }
  // Soft gliding scroll for a mouse or trackpad on a wide screen. Phones and
  // reduced motion keep the browser's own scrolling.
  glideScroll() {
    const want = !this.mq.matches && window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 861px)').matches;
    if (want && !this.lenis) this.lenis = new Lenis({ autoRaf: true });
    else if (!want && this.lenis) { this.lenis.destroy(); this.lenis = null; }
  }
  rest() {
    if (!this.el) return;
    this.el.querySelectorAll('.w').forEach((w) => { if (!w.dataset.rot) w.style.textShadow = ''; w.style.transform = w.dataset.rot ? 'rotate(' + w.dataset.rot + 'deg)' : 'none'; });
    this.el.querySelectorAll('[data-par],[data-parx]').forEach((p) => { p.style.translate = 'none'; });
    this.el.querySelectorAll('.far-view,.title,.lead,.intro,.bars i').forEach((e) => { e.style.transform = e.style.opacity = e.style.visibility = ''; });
  }
  // Every position is measured once here. While scrolling, only the page's own offset is read.
  measure() {
    const root = this.el; if (!root) return;
    const y = (e) => { let s = 0; while (e && e !== root) { s += e.offsetTop; e = e.offsetParent; } return s; };
    const all = (s) => [...root.querySelectorAll(s)];
    this.rootY = root.getBoundingClientRect().top + window.scrollY;
    this.vw = window.innerWidth; this.vh = window.innerHeight; this.tall = this.vh > 2200; root.classList.toggle('live', !this.tall && !this.mq.matches);
    if (this.w) { this.sizeWorld(); this.w.y = y(this.w.sec); this.w.W = this.w.pin.clientWidth; this.w.cw = this.w.courier.offsetWidth; }
    this.words = all('.w').map((e) => ({ e, y: y(e.parentElement), dx: Number(e.dataset.dx), dy: Number(e.dataset.dy), rot: Number(e.dataset.rot || 0), k: -1 }));
    this.pars = all('[data-par],[data-parx]').map((e) => { const s = e.closest('section') || e; return { e, y: y(s), h: s.offsetHeight, x: Number(e.dataset.parx || 0), v: Number(e.dataset.par || 0), at: null }; });
    if (this.page) this.page.waits.forEach((e) => { e._y = y(e); });
    if (this.flow) { const F = this.flow; F.y = y(F.line); F.W = F.line.offsetWidth; F.H = F.line.offsetHeight; F.bw = F.bird.offsetWidth; F.sig = null; }
    this.sizeFall(y);
    this.words.forEach((w) => { w.e.dataset.g = w.e.textContent; });
    this.slats = all('.bars').map((e) => ({ e, i: [...e.children], y: y(e.parentElement), h: e.parentElement.offsetHeight, up: e.classList.contains('up'), at: null }));
    this.last = null; this.sizeShots();
  }
  // The word that falls: where it leaves its sentence, and the laptop it is carried to.
  sizeFall(y) {
    const root = this.el, q = (s) => root.querySelector(s), box = q('[data-fall]'); if (!box || !this.flow) return;
    const x = (e) => { let s = 0; while (e && e !== root) { s += e.offsetLeft; e = e.offsetParent; } return s; };
    const word = q('.nt'), tag = q('[data-fallen]'), bird = q('[data-catcher]'), lap = this.flow.lap, X = x(box), Y = y(box);
    // The laptop is placed by its middle.
    this.fall = { word, tag, bird, line: q('[data-whole]'), w: box.offsetWidth, bw: bird.offsetWidth, q: this.fall ? this.fall.q : 0, sig: null,
      a: [x(word) + word.offsetWidth / 2 - X, y(word) + word.offsetHeight / 2 - Y], b: [x(lap) - X, y(lap) - Y - lap.offsetHeight * 0.2], mid: y(q('#how')) - Y, from: y(word) - this.vh * 0.6, to: y(lap) - this.vh * 0.5 };
  }
  // It drops as the page is scrolled; a pigeon comes in from the right, takes it, and brings it to the first stop.
  fallTick(top) {
    const f = this.fall; if (!f) return;
    const one = (v) => Math.max(0, Math.min(1, v)), soft = (v) => v * v * (3 - 2 * v), mix = (a, b, k) => a + (b - a) * k;
    const want = this.mq.matches || this.tall ? 0 : one((-top - f.from) / (f.to - f.from));
    f.q += Math.abs(want - f.q) < 0.0006 ? want - f.q : (want - f.q) * 0.14;
    const q = f.q, sig = q.toFixed(4); if (sig === f.sig) return; f.sig = sig;
    const out = q > 0.02 && q < 0.995, CATCH = 0.5, [ax, ay] = f.a, [bx, by] = f.b;
    f.line.classList.toggle('gap', q > 0.02);
    f.tag.style.visibility = out ? 'visible' : 'hidden'; f.bird.style.visibility = q > 0.16 && q < 0.995 ? 'visible' : 'hidden';
    if (!out) return;
    // Where the tag is: straight down with a sway, then along with the bird.
    const cx = f.w > 860 ? f.w * 0.56 : f.w * 0.5, cy = mix(ay, f.mid, 0.62), d = one((q - 0.02) / (CATCH - 0.02)), c = soft(one((q - CATCH) / (1 - CATCH)));
    const at = c > 0 ? [(1 - c) * (1 - c) * cx + 2 * c * (1 - c) * cx * 1.06 + c * c * bx, (1 - c) * (1 - c) * cy + 2 * c * (1 - c) * by * 0.96 + c * c * by] : [mix(ax, cx, d ** 2.6) + Math.sin(d * 9) * 14 * (1 - d), mix(ay, cy, d ** 1.5)];
    const turn = c > 0 ? Math.sin(c * 7) * 7 : Math.sin(d * 8) * 24 * (1 - d * 0.7), end = one((1 - q) / 0.06);
    f.tag.style.transform = 'translate3d(' + at[0].toFixed(1) + 'px,' + at[1].toFixed(1) + 'px,0) rotate(' + turn.toFixed(1) + 'deg)'; f.tag.style.opacity = end.toFixed(2);
    const near = soft(one((q - 0.16) / (CATCH - 0.16))), hold = f.bw * 0.52, sx = f.w + f.bw, sy = cy - f.bw * 1.5;
    const px = c > 0 ? at[0] : mix(sx, cx, near), py = c > 0 ? at[1] - hold : mix(sy, cy - hold, near) + Math.sin(near * Math.PI) * 30;
    // The pictures fly to the right, so it is turned round.
    f.bird.style.transform = 'translate3d(' + (px - f.bw / 2).toFixed(1) + 'px,' + (py - f.bw / 2).toFixed(1) + 'px,0) scaleX(-1) rotate(' + (-8 + 12 * near - 6 * Math.sin(c * Math.PI)).toFixed(1) + 'deg)'; f.bird.style.opacity = end.toFixed(2);
  }
  // Scrolling pulls the camera back out of the valley, then the picture falls into strips.
  pull(top) {
    const vh = this.vh, one = (x) => Math.max(0, Math.min(1, x));
    for (const b of this.slats) {
      const q = one((b.y + top - vh * 0.12) / (vh * 0.86)), z = Math.round(q * 400) / 400;
      if (z === b.at) continue; b.at = z;
      b.i.forEach((e, n) => { const lag = ((n * 37) % 23) / 23 * 0.45 + ((n * 11) % 7) / 7 * 0.1, t = one((z - lag * (b.up ? 1 : 0.9)) / 0.45); e.style.transform = 'scaleY(' + (t * t * (3 - 2 * t)).toFixed(3) + ')'; });
    }
  }
  tick() {
    this.raf = requestAnimationFrame(() => this.tick());
    if (!this.el || !this.words) return;
    const now = performance.now(), top = this.rootY - window.scrollY, vh = this.vh, moved = top !== this.last;
    this.last = top;
    this.pageTick(now, top, moved);
    this.drawWorld(now, top, moved);
    // On the canvas the whole page is one tall frame: show everything settled.
    if (this.tall) { if (!this.still) { this.rest(); this.still = true; } return; }
    this.still = false;
    if (!moved) return;
    this.pull(top); this.shotTick(top);
    for (const w of this.words) {
      const t = Math.max(0, Math.min(1, (vh * 1.04 - w.y - top) / (vh * 0.52))), k = Math.round(Math.pow(1 - t, 2.2) * 1000) / 1000;
      if (k === w.k) continue;
      w.k = k; w.e.classList.toggle('trail', k > 0.004); w.e.style.setProperty('--k', k); w.e.style.transform = 'translate3d(' + (w.dx * k).toFixed(1) + 'px,' + (w.dy * k).toFixed(1) + 'px,0)' + (w.rot ? ' rotate(' + (w.rot * (1 - k)).toFixed(2) + 'deg)' : '');
    }
    for (const p of this.pars) {
      const sy = p.y + top; if (sy > vh * 1.2 || sy + p.h < -vh * 0.2) continue;
      const d = p.y < 5 ? -sy : vh / 2 - (sy + p.h / 2);
      p.e.style.translate = (d * p.x).toFixed(1) + 'px ' + (d * p.v).toFixed(1) + 'px';
    }
  }
  setupWorld() {
    const q = (s) => this.el.querySelector(s), all = (s) => [...this.el.querySelectorAll(s)];
    const sec = q('[data-world]');
    if (!sec) return;
    const w = this.w = { sec, pin: q('[data-pin]'), gl: q('[data-gl]'), poster: q('[data-poster]'), rt: q('[data-routes]'), mons: all('[data-mon]'), stages: all('[data-stage]'), stems: all('.stem'), note: q('[data-stemnote]'), courier: q('[data-courier]'), carried: q('[data-carried]'), rolls: all('.roll'), ready: 0 };
    w.rolls.forEach((r) => {
      if (r.firstChild) return;
      const s = document.createElement('span');
      s.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 20; i++) { const d = document.createElement('span'); d.textContent = String(i % 10); s.appendChild(d); }
      r.appendChild(s);
    });
    const gl = w.ctx = w.gl.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
    if (gl) {
      const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      const pr = w.prog = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision highp float;
uniform vec2 c;uniform float R,h,lat,lon;uniform sampler2D day,night;
const vec3 L=vec3(-.80,.50,.20);
void main(){
  vec2 p=(gl_FragCoord.xy-c)/R;float r=length(p);vec3 l=normalize(L);
  float side=max(0.,dot(p/max(r,.001),normalize(l.xy)));
  float fade=smoothstep(.03,.40,gl_FragCoord.y/h);
  vec3 col=vec3(0.);float a=0.;
  if(r<1.){
    float z=sqrt(1.-r*r);vec3 n=vec3(p,z);float cl=cos(lat),sl=sin(lat);
    float la=asin(clamp(n.y*cl+n.z*sl,-1.,1.));float lo=lon+atan(n.x,n.z*cl-n.y*sl);
    vec2 uv=vec2(fract(lo/6.2831853+.5),.5-la/3.14159265);
    vec3 d=texture2D(day,uv).rgb,k=texture2D(night,uv).rgb;
    float sea=smoothstep(.015,.10,d.b-d.r);float g=dot(d,vec3(.3,.59,.11));
    g=g/(1.+.9*g);vec3 land=mix(vec3(g)*vec3(1.30,.88,.62),d/(1.+1.1*g)*vec3(1.18,.92,.72),.55)*.98+vec3(.030,.014,.012);
    vec3 ocean=vec3(.155,.115,.165)+vec3(.10,.10,.12)*g;
    vec3 s=mix(land,ocean,sea);
    float q=dot(n,l);float lit=smoothstep(-.18,.95,q);
    float glint=pow(max(0.,dot(reflect(-l,n),vec3(0.,0.,1.))),26.)*sea;
    col=s*(.30+1.75*lit*vec3(1.10,.86,.68))+vec3(1.,.62,.34)*glint*.22;
    float city=smoothstep(.17,.55,max(k.r,k.g));
    col*=mix(.40,1.,smoothstep(.30,.50,gl_FragCoord.y/h));col+=vec3(1.,.66,.32)*city*(1.05-.95*lit)*mix(.45,1.,smoothstep(.30,.55,gl_FragCoord.y/h));
    float rim=pow(1.-z,2.6);col+=vec3(1.,.63,.36)*rim*(.16+1.1*max(0.,q+.12));
    a=1.-smoothstep(1.-1.6/R,1.,r);col*=a;
  }
  float o=max(0.,r-1.)*R;float glow=(exp(-o/16.)*.55+exp(-o/80.)*.26)*(.12+.88*side)*step(1.-1.6/R,r)*(1.-a);
  col+=vec3(1.,.62,.36)*glow;a=max(a,glow);
  gl_FragColor=vec4(col*fade,a*fade);
}`));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { w.ctx = null; }
      else {
        gl.useProgram(pr);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'a'), 2, gl.FLOAT, false, 0, 0);
        w.u = {}; ['c', 'R', 'h', 'lat', 'lon', 'day', 'night'].forEach((n) => { w.u[n] = gl.getUniformLocation(pr, n); });
        const maps = () => ['/art/earthday.webp', '/art/earthnight.webp'].forEach((src, i) => {
          this.picture(src, (im) => {
            gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
            [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
            w.ready++; w.poster.style.display = w.ready === 2 ? 'none' : ''; if (this.mq.matches) this.drawWorld(0);
          });
        });
        const near = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { near.disconnect(); maps(); } }, { rootMargin: '150% 0px' }); near.observe(sec);
      }
    }
    this.picture('/art/bird-small.webp', (im) => { w.bird = im; });
  }
  picture(src, done) {
    const plain = () => { const im = new Image(); im.onload = () => done(im); im.src = src; };
    fetch(src).then((r) => { if (!r.ok) throw new Error('no picture'); return r.blob(); }).then((b) => createImageBitmap(b)).then(done).catch(plain);
  }
  sizeWorld() { const w = this.w, H = this.tall ? 760 : Math.max(560, this.vh), track = this.tall ? 760 : Math.round(H * 6.2); if (w.track !== track || w.H !== H) { w.H = H; w.track = track; w.pin.style.height = H + 'px'; w.sec.style.height = track + 'px'; } }
  drawWorld(now, top, moved) {
    const w = this.w;
    if (!w) return;
    if (top === undefined) top = this.rootY - window.scrollY;
    const vh = this.vh, tall = this.tall, still = this.mq.matches, H = w.H, track = w.track, W = w.W;
    const box = { top: top + w.y, bottom: top + w.y + track };
    if (box.bottom < -50 || box.top > vh + 50) return;
    // standing still, thirty drawings a second are plenty
    if (!moved && !still && now - (w.drawn || 0) < 31) return;
    w.drawn = now;
    const clamp = (x) => Math.max(0, Math.min(1, x)), ease = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
    const back = (x) => { x = clamp(x) - 1; return 1 + 2.4 * x * x * x + 1.4 * x * x; };
    let p, intro;
    if (tall) { p = still ? 0.3 : (now / 26000) % 1; intro = clamp(p / 0.06); }
    else { p = clamp(-box.top / (track - H)); intro = clamp((vh - box.top) / vh * 0.9 - 0.25 + p * 6); }
    const f = Math.min(4.999, p * 5), i = Math.floor(f);
    const s = i < 4 ? i + (still && !tall ? (f - i > 0.8 ? 1 : 0) : ease((f - i - 0.56) / 0.44)) : 4;
    const LAT = [-9, -13.1, -34.8, -27, 14], LON = [-97, 2.3, 78, 135.8, 262];
    const j = Math.min(3, Math.floor(s)), t = s - j;
    const lat = LAT[j] + (LAT[j + 1] - LAT[j]) * t, lon = LON[j] + (LON[j + 1] - LON[j]) * t + (s >= 4 && !still ? now / 900 % 360 : 0);
    const R = Math.max(W * 0.47, Math.min(H * 0.72, W * 0.95)), cx = W / 2, topY = H * 0.455, cy = topY + R;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.3);
    const fit = (c) => { const a = Math.round(W * dpr), b = Math.round(H * dpr); if (c.width !== a || c.height !== b) { c.width = a; c.height = b; } };
    const gl = w.ctx, rad = Math.PI / 180;
    const pose = lat.toFixed(2) + lon.toFixed(2) + R + H + W;
    if (gl && w.ready === 2 && pose !== w.pose) {
      w.pose = pose;
      fit(w.gl); gl.viewport(0, 0, w.gl.width, w.gl.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(w.u.c, cx * dpr, (H - cy) * dpr); gl.uniform1f(w.u.R, R * dpr); gl.uniform1f(w.u.h, H * dpr);
      gl.uniform1f(w.u.lat, lat * rad); gl.uniform1f(w.u.lon, ((lon + 180) % 360 - 180) * rad); gl.uniform1i(w.u.day, 0); gl.uniform1i(w.u.night, 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // routes and small pigeons
    fit(w.rt);
    const g = w.rt.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const vec = (la, lo) => [Math.cos(la * rad) * Math.sin(lo * rad), Math.sin(la * rad), Math.cos(la * rad) * Math.cos(lo * rad)];
    const cl = Math.cos(lat * rad), sl = Math.sin(lat * rad), co = Math.cos(lon * rad), so = Math.sin(lon * rad);
    const see = (v, k) => { const x = v[0] * co - v[2] * so, z0 = v[0] * so + v[2] * co, y = v[1] * cl - z0 * sl, z = v[1] * sl + z0 * cl; return [cx + x * R * k, cy - y * R * k, z]; };
    const C = { ny: [40.7, -74], mex: [19.4, -99.1], par: [48.9, 2.3], agr: [27.2, 78], kyo: [35, 135.8], cai: [30, 31.2], lag: [6.5, 3.4], sao: [-23.5, -46.6], man: [14.6, 121], ist: [41, 29], nai: [-1.3, 36.8], syd: [-33.9, 151.2], la: [34, -118.2], seo: [37.6, 127], jkt: [-6.2, 106.8], cpt: [-33.9, 18.4], lim: [-12, -77], sin: [1.35, 103.8] };
    const A = [['ny', 'par'], ['par', 'agr'], ['agr', 'kyo'], ['kyo', 'la'], ['la', 'mex'], ['mex', 'ny'], ['lag', 'par'], ['cai', 'agr'], ['sao', 'lag'], ['nai', 'agr'], ['man', 'kyo'], ['syd', 'man'], ['cpt', 'cai'], ['jkt', 'agr'], ['lim', 'la'], ['sin', 'seo'], ['sao', 'ny'], ['syd', 'la'], ['ist', 'nai'], ['lim', 'cpt']];
    const all = clamp(s - 3), frame = Math.floor(now / 44);
    A.forEach(([a, b], n) => {
      const main = n < 3, on = main ? 1 : 0.42 + 0.5 * all; if (!main && n > 11 && all <= 0) return;
      const u = vec(...C[a]), v = vec(...C[b]), om = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2])));
      const at = (k) => { const m = Math.sin((1 - k) * om) / Math.sin(om), q = Math.sin(k * om) / Math.sin(om); return see([u[0] * m + v[0] * q, u[1] * m + v[1] * q, u[2] * m + v[2] * q], 1 + Math.sin(Math.PI * k) * om * (0.10 + 0.12 * all)); };
      g.strokeStyle = main ? '#ffd9a8' : '#f2c792'; g.lineWidth = main ? 2 : 1.3; g.setLineDash([1, main ? 7 : 6]); g.lineCap = 'round';
      g.beginPath(); let pen = false;
      for (let k = 0; k <= 48; k++) { const P = at(k / 48); const vis = P[2] > -0.02; if (vis) { if (pen) g.lineTo(P[0], P[1]); else g.moveTo(P[0], P[1]); } pen = vis; }
      const shade = (y) => clamp((H * 0.98 - y) / (H * 0.35));
      const mid = at(0.5); g.globalAlpha = on * (0.25 + 0.75 * shade(mid[1])) * (main ? 0.9 : 0.6); g.stroke();
      const cnt = main ? 2 : 1 + (all > 0.3 ? 1 : 0) + (all > 0.7 ? 1 : 0);
      for (let m = 0; m < cnt; m++) {
        const k = still ? 0.5 : ((now / (11000 + n * 640) + n * 0.37 + m * 0.37) % 1), P = at(k), Q = at(Math.min(1, k + 0.01));
        if (P[2] < 0.02 || !w.bird) continue;
        const size = (W < 700 ? 44 : 62) * (0.7 + 0.3 * P[2]), fr = (frame + n * 5 + m * 3) % 24, left = Q[0] < P[0] ? -1 : 1;
        const words = Math.abs(P[0] - cx) < W * 0.34 && P[1] > H * 0.60 && P[1] < H * 0.93 ? 0.12 : 1;
        g.save(); g.globalAlpha = words * on * (0.35 + 0.65 * shade(P[1])) * Math.min(1, k * 12, (1 - k) * 12); g.translate(P[0], P[1] - size * 0.1); g.rotate(Math.max(-0.7, Math.min(0.7, Math.atan2(Q[1] - P[1], Math.abs(Q[0] - P[0]) || 1)))); g.scale(left, 1);
        g.drawImage(w.bird, (fr % 8) * 120, Math.floor(fr / 8) * 120, 120, 120, -size / 2, -size / 2, size, size); g.restore();
      }
    });
    g.setLineDash([]);
    // monuments rise out of their own city
    const spots = [null, C.par, C.agr, C.kyo], grow = [0, 0.405, 0.33, 0.385];
    w.mons.forEach((m) => {
      const n = Number(m.dataset.mon), d = Math.abs(s - n), v = clamp(1 - d * 2.3);
      m.style.visibility = v > 0.001 ? 'visible' : 'hidden';
      if (v <= 0.001) return;
      const P = see(vec(...spots[n]), 1);
      const hh = Math.min(H * grow[n], W * [0, 1.1, 0.66, 0.84][n]);
      const im = m.firstElementChild; if (m._h !== hh) { m._h = hh; m.style.left = '0'; m.style.top = '0'; m.style.height = hh * 1.12 + 'px'; im.style.height = hh + 'px'; im.style.marginTop = hh * 0.12 + 'px'; }
      m.style.transform = 'translate(' + P[0].toFixed(1) + 'px,' + (P[1] - hh * 1.12 + 10).toFixed(1) + 'px) translateX(-50%)';
      im.style.transform = 'translateY(' + ((1 - back(v)) * 104).toFixed(2) + '%)';
      // the landing: rings run out across the ground
      for (let k = 0; k < 3; k++) { const e = clamp(v * 1.5 - k * 0.22); if (e <= 0 || e >= 1.2) continue; g.globalAlpha = Math.pow(1 - e, 1.3) * 0.9; g.strokeStyle = k ? '#f2c792' : '#ff9b78'; g.lineWidth = 2.2 - k * 0.5; g.beginPath(); g.ellipse(P[0], P[1] + 4, hh * (0.25 + 0.62 * e), hh * (0.06 + 0.13 * e), 0, 0, 7); g.stroke(); }
    });
    g.globalAlpha = 1;
    // the courier
    const bump = Math.sin(Math.PI * clamp((s % 1))) * (s < 4 ? 1 : 0), cw = w.cw, enter = clamp(intro * 1.1);
    const small = W < 700;
    const perch = small ? 0.27 : 0.255, start = small ? -0.155 : -0.075, home = start + (perch - start) * clamp(s);
    const bx = cx + W * (home - (s < 1 ? 0.12 : small ? 0.2 : 0.3) * bump) - (1 - ease(enter)) * W * 0.9, by = H * ((small ? 0.17 + 0.10 * clamp(1 - s * 2) : 0.20) + 0.06 * bump) + (still ? 0 : Math.sin(now / 900) * 7);
    w.courier.style.transform = 'translate(' + (bx - cw / 2).toFixed(1) + 'px,' + (by - cw / 2).toFixed(1) + 'px) scale(' + (1 + 0.55 * bump).toFixed(3) + ') rotate(' + (-7 * bump).toFixed(1) + 'deg)';
    const n1 = Math.round(s); if (n1 !== w.said) { w.said = n1; w.carried.textContent = ['not', 'pas', 'नहीं', 'ない', 'not'][n1]; }
    // words
    w.stages.forEach((e) => { const n = Number(e.dataset.stage), d = s - n, v = clamp(1 - Math.abs(d) * 2.6) * (n ? 1 : ease(intro * 1.5)); e.style.opacity = v.toFixed(3); e.style.visibility = v > 0.01 ? 'visible' : 'hidden'; e.style.transform = 'translateY(' + (-d * 130).toFixed(1) + 'px)'; });
    // numbers roll, bars climb
    const n0 = clamp(1 - s * 2.4);
    w.rolls.forEach((r, n) => { const k = still ? 1 : 1 - Math.pow(1 - clamp(intro * 1.25 - n * 0.12), 3); r.firstChild.style.transform = 'translateY(' + (-(Number(r.dataset.digit) + 10) * k).toFixed(3) + 'em)'; });
    const span = small ? 0.74 : 0.50;
    w.stems.forEach((e, n) => {
      const x = cx + W * span * ((Number(e.dataset.year) - 1980) / 44 - 0.5), dx = x - cx, base = cy - Math.sqrt(Math.max(0, R * R - dx * dx));
      const k = (still ? 1 : back(clamp(intro * 2.1 - 0.35 - n * 0.13))) * n0, len = H * 0.285 * Number(e.dataset.val) / 74.1;
      const bar = e.lastElementChild, full = Math.ceil(len * 1.2 + 14), short = full - Math.max(0, len * k + 14); if (e._full !== full) { e._full = full; bar.style.height = full + 'px'; }
      bar.style.clipPath = 'inset(0 0 ' + short.toFixed(1) + 'px 0)'; e.style.transform = 'translate(-50%,' + short.toFixed(1) + 'px)';
      e.style.left = x.toFixed(1) + 'px'; e.style.bottom = (H - base - 12).toFixed(1) + 'px'; e.style.opacity = clamp(k * 1.6).toFixed(2);
    });
    w.note.style.opacity = (n0 * clamp(intro * 2 - 0.6)).toFixed(2);
    w.note.style.left = small ? '22px' : (cx - W * 0.25 - 60).toFixed(0) + 'px'; w.note.style.top = small ? '11%' : '14%';
  }
  static words() {
    return {
      es: { pa1: "La entrega es el sábado,", pa2: "no", pa3: "el viernes.", b1: "Ahora dilo", b2: "a tu manera.", nChats: "WhatsApp e iMessage", i0: "O quédate en", i1: "tus propios chats.", i2: "Escribe a Dūta en WhatsApp o iMessage. La otra persona puede estar en cualquiera de los dos. Cada mensaje se comprueba por el camino.", i3: "Tú, en inglés", i4: "El señor Chen, en chino", i5: "quince", i6: "cincuenta", i7: "Mensaje", nAll: "Todo lo que hace", nFeat: "Qué hace", n0: "Hablar", n1: "Oír", n2: "Grupo", n3: "Foto", n4: "Responder", x0: "Habla o escribe", x0d: "Mantén pulsado el botón y habla en tu idioma. Nada más.", x1: "Lo oyen en el suyo", x1d: "Suena en voz alta en su teléfono. Escanean un código una vez. Sin app, sin cuenta.", x2: "Díselo a todos a la vez", x2d: "Un mensaje, y cada persona lo recibe en su idioma. Si uno sale mal, solo ese se detiene.", x3: "Tu foto lo dice", x3d: "Añade una foto. Te ven decir el mensaje en su idioma, con subtítulos.", x4: "Responden y los entiendes", x4d: "Contestan en su idioma. Lo oyes en el tuyo, con sus propias palabras debajo.", x3s: "Escúchalo decirlo",
        nWhen: 'Para quién', h3: 'Dūta es un mensajero de voz para dos personas que no comparten idioma. Tú hablas en el tuyo. Te oyen en el suyo, pero solo después de comprobar el sentido.', k0: '¿Con quién no puedes hablar aún?', kq: 'Elige a alguien.', ky: 'Tú dices', kh: 'Oyen', kr: 'Sin comprobar, podría llegar como', kc: 'Enviar uno así', z1: 'Hasta el', z2: 'no', z3: 'llega.', zz: 'Habla en tu idioma. Te oyen en el suyo, cuando cada sí, cada no, cada día y cada número se ha comprobado.', k1: 'Un proveedor en Shenzhen', k1l: 'mandarín', k1s: 'Envíe quince cajas, no cincuenta.', k1r: 'Envíe cincuenta cajas.', k2: 'El fontanero en tu puerta', k2l: 'inglés', k2s: 'No abra el agua antes de las seis.', k2r: 'Abra el agua antes de las seis.', k3: 'La niñera, en casa', k3l: 'tagalo', k3s: 'No le des cacahuetes.', k3r: 'Dale cacahuetes.', k4: 'La cuadrilla en la obra', k4l: 'árabe', k4s: 'Se paga el sábado, no el viernes.', k4r: 'Se paga el viernes.', k5: 'El huésped de esta noche', k5l: 'coreano', k5s: 'La entrada es a las tres, no a las dos.', k5r: 'La entrada es a las dos.', k6: 'Un conductor al otro lado de la ciudad', k6l: 'hindi', k6s: 'Venga a las seis, no a las siete.', k6r: 'Venga a las siete.', 
        nHow: 'Cómo funciona', nWorld: 'El viaje', send: 'Enviar un mensaje', two: 'Pruébalo en dos pantallas', langs: 'Leer esta página en',
        h1: 'Dilo una vez.', h2: 'Oirán lo que quisiste decir.', 
        p1: 'Un precio.', p2: 'Una fecha.', p3: 'Una promesa.', p4: 'Dicho en un idioma,', p5: 'oído en otro.', p6: 'Por el camino,', p7: 'una palabra', p8: 'se cae.',
        pb: 'Pierde esa palabra y el camión sale el día equivocado.',
        wn: 'Personas en EE. UU. que hablan otro idioma en casa, en millones', wm: 'millones', w0: 'de hogares en Estados Unidos hablan un idioma distinto del inglés.', w0b: 'Casi uno de cada cuatro.', src: 'Oficina del Censo de EE. UU., 2024',
        w1: '«Mañana no voy». El no llega a salvo a París.', w2: 'La misma carta, el mismo no, ahora en Agra.', w3: 'En Kioto espera hasta el final de la frase. Aun así, llega.', w4a: 'Su idioma.', w4b: 'Cualquier puerta.', w4: 'Por largo que sea el camino, las palabras pequeñas llegan con las demás.',
        f1: 'Así cruza', f2: 'un mensaje', fs: "Un mensajero la recoge, y nada se entrega hasta que cada palabra sigue ahí. Pulsa cualquier parada.",
        s0: 'Tú hablas', s1: 'Se escucha', s2: 'Se traduce', s3: 'Se comprueba', s4: 'Toma voz', s5: 'Lo reciben',
        c0: 'Abre la página y habla. Sin cuenta, sin instalar nada.', c1: 'AssemblyAI convierte tu voz en palabras.', c2: 'Un modelo en Hedra lo pasa a su idioma.', c3: 'Otro modelo lo trae de vuelta y el código compara los hechos.', c4: 'Hedra lo lee en voz alta, en su idioma.', c5: 'Llega a su teléfono, listo para escuchar.', cb: 'Falta el no. Se detiene aquí y solo tú te enteras.',
        base: 'Convex mueve cada paso y mantiene las dos pantallas en directo. Sentry vigila el tiempo.', go: 'Enviarlo', lose: 'Perder el «no»',
               
        m1: 'El', m2: 'mensajero', m3: 'El nombre', m4: 'Dūta es la antigua palabra sánscrita para mensajero: alguien de confianza que recorría un largo camino, se paraba ante una puerta lejana y decía exactamente lo que dijiste.', m5: 'Conoce al tuyo', m6: 'La promesa', m7: 'Antes de entregar tus palabras, Dūta las trae de vuelta a tu idioma y pone las dos versiones lado a lado. Los no, los días, el dinero, los nombres. Si algo cambió por el camino, la carta se queda contigo.', m8: 'En algún lugar sobre el río, ya cerca.',
        o1: 'Solo', o2: 'lo cierto', o3: 'vuela.',
        
        y1: 'Lo que un pájaro de papel no puede', y2: 'Dūta nota cuando falta un hecho. Todavía no oye un chiste que no hizo gracia ni un tono que sonó más frío de lo que querías.', y3: 'En WhatsApp e iMessage lleva cartas entre dos personas, no a grupos enteros. Y cuando no está segura, vuelve a ti antes de llamar a su puerta.', },
      fr: { pa1: "La livraison est samedi,", pa2: "pas", pa3: "vendredi.", b1: "Maintenant, dites-le", b2: "à votre façon.", nChats: "WhatsApp et iMessage", i0: "Ou restez dans", i1: "vos discussions.", i2: "Écrivez à Dūta dans WhatsApp ou iMessage. L’autre peut être dans l’un ou l’autre. Chaque message est vérifié en chemin.", i3: "Vous, en anglais", i4: "M. Chen, en chinois", i5: "quinze", i6: "cinquante", i7: "Message", nAll: "Tout ce qu’elle fait", nFeat: "Ce que ça fait", n0: "Parler", n1: "Entendre", n2: "Groupe", n3: "Photo", n4: "Répondre", x0: "Parlez ou écrivez", x0d: "Maintenez le bouton et parlez votre langue. Rien de plus.", x1: "On l'entend dans la sienne", x1d: "Lu à voix haute sur son téléphone. Un code à scanner, sans appli ni compte.", x2: "Dites-le à tous d’un coup", x2d: "Un message, et chacun le reçoit dans sa langue. Si l’un sort faux, lui seul est retenu.", x3: "Votre photo le dit", x3d: "Ajoutez une photo. On vous voit dire le message dans sa langue, avec des sous-titres.", x4: "On répond, vous comprenez", x4d: "L'autre répond dans sa langue. Vous l'entendez dans la vôtre, avec ses propres mots dessous.", x3s: "Écoutez-le le dire",
        nWhen: 'Pour qui', h3: 'Dūta est une messagerie vocale pour deux personnes qui ne partagent aucune langue. Vous parlez la vôtre. L\'autre vous entend dans la sienne, mais seulement une fois le sens vérifié.', k0: 'À qui ne pouvez-vous pas encore parler ?', kq: 'Choisissez quelqu\'un.', ky: 'Vous dites', kh: 'On entend', kr: 'Sans vérification, cela pourrait donner', kc: 'En envoyer un', z1: 'Même le', z2: 'pas', z3: 'arrive.', zz: 'Parlez votre langue. On vous entend dans la sienne, une fois chaque oui, non, jour et nombre vérifié.', k1: 'Un fournisseur à Shenzhen', k1l: 'mandarin', k1s: 'Envoyez quinze cartons, pas cinquante.', k1r: 'Envoyez cinquante cartons.', k2: 'Le plombier à votre porte', k2l: 'espagnol', k2s: 'N\'ouvrez pas l\'eau avant six heures.', k2r: 'Ouvrez l\'eau avant six heures.', k3: 'La nounou, à la maison', k3l: 'tagalog', k3s: 'Ne lui donnez pas de cacahuètes.', k3r: 'Donnez-lui des cacahuètes.', k4: 'L\'équipe sur le chantier', k4l: 'arabe', k4s: 'La paie tombe samedi, pas vendredi.', k4r: 'La paie tombe vendredi.', k5: 'L\'invité de ce soir', k5l: 'coréen', k5s: 'L\'arrivée est à trois heures, pas à deux.', k5r: 'L\'arrivée est à deux heures.', k6: 'Un chauffeur à l\'autre bout de la ville', k6l: 'hindi', k6s: 'Venez à six heures, pas à sept.', k6r: 'Venez à sept heures.', 
        nHow: 'Comment ça marche', nWorld: 'Le voyage', send: 'Envoyer un message', two: 'Essayer sur deux écrans', langs: 'Lire cette page en',
        h1: 'Dites-le une fois.', h2: 'Ils entendent ce que vous vouliez dire.', 
        p1: 'Un prix.', p2: 'Une date.', p3: 'Une promesse.', p4: 'Dit dans une langue,', p5: 'entendu dans une autre.', p6: 'En chemin,', p7: 'un mot', p8: 'tombe.',
        pb: 'Perdez ce seul mot et le camion part le mauvais jour.',
        wn: 'Personnes aux États-Unis qui parlent une autre langue à la maison, en millions', wm: 'millions', w0: 'de foyers aux États-Unis parlent une autre langue que l\'anglais.', w0b: 'Presque un foyer sur quatre.', src: 'Bureau du recensement américain, 2024',
        w1: '« Je ne viens pas demain. » Le pas arrive intact à Paris.', w2: 'La même lettre, le même mot, maintenant à Agra.', w3: 'À Kyoto, il attend la toute fin de la phrase. Il arrive quand même.', w4a: 'Leur langue.', w4b: 'Toutes les portes.', w4: 'Aussi longue que soit la route, les petits mots arrivent avec les autres.',
        f1: 'Comment', f2: 'il traverse', fs: "Un messager le ramasse, et rien n’est remis tant qu’un seul mot manque. Touchez une étape.",
        s0: 'Vous parlez', s1: 'Écouté', s2: 'Traduit', s3: 'Vérifié', s4: 'Mis en voix', s5: 'Reçu',
        c0: 'Ouvrez la page et parlez. Sans compte, sans rien installer.', c1: 'AssemblyAI transforme votre voix en mots.', c2: 'Un modèle sur Hedra le met dans leur langue.', c3: 'Un autre modèle le ramène, puis le code compare les faits.', c4: 'Hedra le lit à voix haute, dans leur langue.', c5: 'Il arrive sur leur téléphone, prêt à écouter.', cb: 'Le pas a disparu. Tout s\'arrête ici, et vous seul êtes prévenu.',
        base: 'Convex enchaîne chaque étape et garde les deux écrans en direct. Sentry surveille le chrono.', go: 'L\'envoyer', lose: 'Perdre le « pas »',
               
        m1: 'Le', m2: 'messager', m3: 'Le nom', m4: 'Dūta est le vieux mot sanskrit pour messager : une personne de confiance qui faisait une longue route, se tenait devant une porte lointaine et disait exactement ce que vous aviez dit.', m5: 'Rencontrez le vôtre', m6: 'La promesse', m7: 'Avant de livrer vos mots, Dūta les ramène dans votre langue et place les deux versions côte à côte. Les négations, les jours, l\'argent, les noms. Si quelque chose a changé en route, la lettre reste avec vous.', m8: 'Quelque part au-dessus du fleuve, plus très loin.',
        o1: 'Seuls', o2: 'les mots vrais', o3: 'volent.',
        
        y1: 'Ce qu\'un oiseau de papier ne sait pas faire', y2: 'Dūta remarque quand un fait disparaît. Elle n\'entend pas encore une blague qui tombe à plat, ni un ton plus froid que voulu.', y3: 'Dans WhatsApp et iMessage, elle porte des lettres entre deux personnes, pas à des groupes entiers. Et quand elle doute, elle revient vers vous avant de frapper à leur porte.', },
      hi: { pa1: "डिलीवरी शनिवार को है, शुक्रवार को", pa2: "नहीं", pa3: "।", b1: "अब कहिए", b2: "अपने ढंग से।", nChats: "WhatsApp और iMessage", i0: "या अपनी ही", i1: "चैट में रहिए।", i2: "WhatsApp या iMessage में Dūta को लिखिए। दूसरा व्यक्ति इनमें से किसी में भी हो सकता है। रास्ते में हर संदेश जाँचा जाता है।", i3: "आप, अंग्रेज़ी में", i4: "श्री चेन, चीनी में", i5: "पंद्रह", i6: "पचास", i7: "संदेश", nAll: "यह सब कुछ कर सकता है", nFeat: "यह क्या करता है", n0: "बोलना", n1: "सुनना", n2: "समूह", n3: "फ़ोटो", n4: "जवाब", x0: "बोलिए या लिखिए", x0d: "बटन दबाकर अपनी भाषा में बोलिए। बस इतना ही।", x1: "वे अपनी भाषा में सुनते हैं", x1d: "संदेश उनके फ़ोन पर बोलकर सुनाया जाता है। बस एक बार कोड स्कैन। न ऐप, न अकाउंट।", x2: "सबको एक साथ बताइए", x2d: "एक संदेश, और हर किसी को अपनी भाषा में मिलता है। एक गलत निकले तो सिर्फ़ वही रुकता है।", x3: "आपकी फ़ोटो बोलती है", x3d: "एक फ़ोटो जोड़िए। वे आपको अपनी भाषा में बोलते देखते हैं, सबटाइटल के साथ।", x4: "वे जवाब दें, आप समझें", x4d: "वे अपनी भाषा में जवाब देते हैं। आप अपनी में सुनते हैं, नीचे उनके अपने शब्द।", x3s: "उसे बोलते सुनिए",
        nWhen: 'किसके लिए', h3: 'Dūta उन दो लोगों के लिए आवाज़ का संदेशवाहक है जिनकी भाषा एक नहीं। आप अपनी भाषा में बोलते हैं। वे अपनी भाषा में सुनते हैं, पर मतलब की जाँच के बाद ही।', k0: 'आप किससे बात नहीं कर पाते?', kq: 'किसी को चुनिए।', ky: 'आप कहते हैं', kh: 'वे सुनते हैं', kr: 'बिना जाँच के यह पहुँच सकता था', kc: 'ऐसा ही संदेश भेजें', z1: '', z2: 'नहीं', z3: 'भी पहुँचता है।', zz: 'अपनी भाषा में बोलिए। हर हाँ, हर नहीं, हर दिन और हर संख्या की जाँच के बाद वे अपनी भाषा में सुनते हैं।', k1: 'शेनझेन का सप्लायर', k1l: 'मंदारिन', k1s: 'पंद्रह डिब्बे भेजिए, पचास नहीं।', k1r: 'पचास डिब्बे भेजिए।', k2: 'दरवाज़े पर आया प्लंबर', k2l: 'स्पैनिश', k2s: 'छह बजे से पहले पानी मत खोलिए।', k2r: 'छह बजे से पहले पानी खोल दीजिए।', k3: 'घर पर बच्चे की नैनी', k3l: 'टैगालोग', k3s: 'उसे मूँगफली मत देना।', k3r: 'उसे मूँगफली दे देना।', k4: 'साइट पर काम करती टीम', k4l: 'अरबी', k4s: 'मज़दूरी शनिवार को मिलेगी, शुक्रवार को नहीं।', k4r: 'मज़दूरी शुक्रवार को मिलेगी।', k5: 'आज रात का मेहमान', k5l: 'कोरियाई', k5s: 'चेक-इन तीन बजे है, दो बजे नहीं।', k5r: 'चेक-इन दो बजे है।', k6: 'शहर के उस पार ड्राइवर', k6l: 'अंग्रेज़ी', k6s: 'कृपया छह बजे आइए, सात बजे नहीं।', k6r: 'कृपया सात बजे आइए।', 
        nHow: 'कैसे काम करता है', nWorld: 'सफ़र', send: 'संदेश भेजें', two: 'दो स्क्रीन पर आज़माएँ', langs: 'यह पेज पढ़ें',
        h1: 'एक बार कहिए।', h2: 'वे वही सुनेंगे जो आपका मतलब था।', 
        p1: 'एक दाम।', p2: 'एक तारीख़।', p3: 'एक वादा।', p4: 'एक भाषा में कहा,', p5: 'दूसरी में सुना।', p6: 'रास्ते में', p7: 'एक शब्द', p8: 'गिर जाता है।',
        pb: 'वह एक शब्द खोया, और ट्रक ग़लत दिन निकल गया।',
        wn: 'अमेरिका में घर पर दूसरी भाषा बोलने वाले लोग, मिलियन में', wm: 'मिलियन', w0: 'अमेरिकी घरों में अंग्रेज़ी के अलावा दूसरी भाषा बोली जाती है।', w0b: 'लगभग हर चौथा घर।', src: 'अमेरिकी जनगणना ब्यूरो, 2024',
        w1: '“मैं कल नहीं आ रही।” ‘नहीं’ सही-सलामत पेरिस पहुँचा।', w2: 'वही चिट्ठी, वही ‘नहीं’, अब आगरा में।', w3: 'क्योटो में वह वाक्य के बिल्कुल अंत तक रुकता है। फिर भी पहुँचता है।', w4a: 'उनकी भाषा।', w4b: 'कोई भी दरवाज़ा।', w4: 'रास्ता कितना भी लंबा हो, छोटे शब्द भी बाक़ी के साथ पहुँचते हैं।',
        f1: 'संदेश कैसे', f2: 'पार जाता है', fs: "एक दूत उसे उठाता है, और जब तक हर शब्द सलामत न हो, कुछ नहीं पहुँचता। किसी भी पड़ाव को छूकर देखें।",
        s0: 'आप बोलें', s1: 'सुना गया', s2: 'अनुवाद', s3: 'जाँच', s4: 'आवाज़', s5: 'उन्हें मिला',
        c0: 'पेज खोलिए और बोलिए। न खाता, न कोई ऐप।', c1: 'AssemblyAI आपकी आवाज़ को शब्दों में बदलता है।', c2: 'Hedra पर एक मॉडल इसे उनकी भाषा में लाता है।', c3: 'दूसरा मॉडल इसे वापस लाता है, फिर कोड तथ्य मिलाता है।', c4: 'Hedra इसे उनकी भाषा में बोलता है।', c5: 'उनके फ़ोन पर पहुँचा, सुनने के लिए तैयार।', cb: '‘नहीं’ ग़ायब है। संदेश यहीं रुक गया, और सिर्फ़ आपको बताया गया।',
        base: 'Convex हर क़दम चलाता है और दोनों स्क्रीन लाइव रखता है। Sentry समय पर नज़र रखता है।', go: 'भेजिए', lose: '‘नहीं’ गिरा दें',
               
        m1: 'यह है', m2: 'दूत', m3: 'नाम', m4: 'दूत संस्कृत का पुराना शब्द है: वह भरोसेमंद इंसान जो लंबा रास्ता तय करके किसी दूर के दरवाज़े पर खड़ा होता और ठीक वही कहता जो आपने कहा था।', m5: 'अपने दूत से मिलिए', m6: 'वादा', m7: 'आपके शब्द पहुँचाने से पहले Dūta उन्हें आपकी भाषा में वापस लाता है और दोनों को साथ रखता है। ‘नहीं’, दिन, पैसे, नाम। रास्ते में कुछ भी बदला, तो चिट्ठी आपके पास ही रहती है।', m8: 'नदी के ऊपर कहीं, अब ज़्यादा दूर नहीं।',
        o1: 'सिर्फ़', o2: 'सच्चे शब्द', o3: 'उड़ते हैं।',
        
        y1: 'काग़ज़ की चिड़िया क्या नहीं कर सकती', y2: 'कोई तथ्य छूटे तो Dūta पहचान लेता है। पर जो मज़ाक़ जमा नहीं, या जो लहजा ज़्यादा ठंडा लगा, वह अभी नहीं सुन पाता।', y3: 'WhatsApp और iMessage में यह दो लोगों के बीच चिट्ठी ले जाता है, पूरे ग्रुप में नहीं। और जब पक्का न हो, तो उनके दरवाज़े से पहले आपके पास लौटता है।', },
      ja: { pa1: "納品は土曜日です。金曜日では", pa2: "ありません", pa3: "。", b1: "今度は", b2: "あなたの形で。", nChats: "WhatsApp と iMessage", i0: "いつもの", i1: "チャットのままで。", i2: "WhatsApp か iMessage で Dūta に送るだけ。相手はどちらを使っていてもかまいません。すべてのメッセージを途中で確かめます。", i3: "あなた（英語）", i4: "チェンさん（中国語）", i5: "15", i6: "50", i7: "メッセージ", nAll: "できることすべて", nFeat: "できること", n0: "話す", n1: "聞く", n2: "グループ", n3: "写真", n4: "返事", x0: "話しても、打っても", x0d: "ボタンを押して、自分の言葉で話すだけ。", x1: "相手は自分の言葉で聞く", x1d: "相手の電話で読み上げます。コードを一度読みとるだけ。アプリも登録も不要。", x2: "みんなに、一度で", x2d: "一つのメッセージを、それぞれの言語で。間違いが出たら、その一つだけを止めます。", x3: "写真が話す", x3d: "写真を一枚。あなたが相手の言葉で話す姿が、字幕つきで届きます。", x4: "返事もわかる", x4d: "相手は自分の言葉で返事。あなたは自分の言葉で聞き、下に元の言葉も見えます。", x3s: "声を聞く",
        nWhen: 'だれのため', h3: 'Dūta は、同じ言葉を話さない二人のための音声メッセンジャーです。あなたは自分の言葉で話し、相手は自分の言葉で聞きます。届くのは、意味を確かめたあとだけです。', k0: 'まだ話せない相手は、だれですか？', kq: '一人えらんでください。', ky: 'あなたの言葉', kh: '相手に聞こえる言葉', kr: '確かめなければ、こう届くかも', kc: '似たものを送る', z1: '', z2: 'ない', z3: 'も、ちゃんと届く。', zz: '自分の言葉で話してください。はい、いいえ、日付、数字をすべて確かめてから、相手の言葉で届きます。', k1: '深圳の取引先', k1l: '中国語', k1s: '五十箱ではなく、十五箱送ってください。', k1r: '五十箱送ってください。', k2: '玄関に来た配管工', k2l: 'スペイン語', k2s: '六時までは水を出さないでください。', k2r: '六時までに水を出してください。', k3: '家にいるベビーシッター', k3l: 'タガログ語', k3s: 'ピーナッツはあげないでください。', k3r: 'ピーナッツをあげてください。', k4: '現場のみんな', k4l: 'アラビア語', k4s: '給料日は金曜ではなく、土曜です。', k4r: '給料日は金曜です。', k5: '今夜のお客さま', k5l: '韓国語', k5s: 'チェックインは二時ではなく、三時です。', k5r: 'チェックインは二時です。', k6: '町の向こうの運転手', k6l: 'ヒンディー語', k6s: '七時ではなく、六時に来てください。', k6r: '七時に来てください。', 
        nHow: 'しくみ', nWorld: '旅', send: 'メッセージを送る', two: '2つの画面で試す', langs: 'このページを読む',
        h1: '一度、話すだけ。', h2: '伝えたかったことが、そのまま届く。', 
        p1: '値段。', p2: '日付。', p3: '約束。', p4: 'ある言葉で話し、', p5: '別の言葉で聞く。', p6: 'その途中で', p7: 'ひとつの言葉が', p8: '落ちる。',
        pb: 'そのひと言が消えると、トラックは違う日に出てしまう。',
        wn: '家で英語以外を話すアメリカの人々（百万人）', wm: '百万', w0: '世帯が、アメリカの家で英語以外の言葉を話しています。', w0b: 'ほぼ四世帯に一世帯。', src: '米国国勢調査局、2024年',
        w1: '「明日は行かない。」その「ない」は、無事パリに着きました。', w2: '同じ手紙、同じ「ない」が、今度はアグラへ。', w3: '京都では文のいちばん最後まで待ちます。それでも、ちゃんと届く。', w4a: '相手の言葉で。', w4b: 'どんな扉でも。', w4: '道がどれほど長くても、小さな言葉も一緒に届きます。',
        f1: '言葉は', f2: 'こう渡る', fs: "使者がそれを拾い、すべての言葉がそろうまで何も届けません。好きな場所を押してみてください。",
        s0: '話す', s1: '聞きとる', s2: '訳す', s3: '確かめる', s4: '声にする', s5: '届く',
        c0: 'ページを開いて話すだけ。登録もインストールもいりません。', c1: 'AssemblyAI が声を文字にします。', c2: 'Hedra 上のモデルが相手の言葉に訳します。', c3: '別のモデルが元の言葉に戻し、コードが事実を照らし合わせます。', c4: 'Hedra が相手の言葉で読み上げます。', c5: '相手のスマホに届き、すぐ聞けます。', cb: '「ない」が消えています。ここで止まり、あなただけに知らせます。',
        base: 'Convex がすべての段階を動かし、二つの画面をつなぎ続けます。Sentry が時間を見守ります。', go: '送る', lose: '「ない」を落とす',
               
        m1: '言葉の', m2: '使者', m3: '名前', m4: 'Dūta は「使者」を意味する古いサンスクリット語。長い道を歩き、あなたの行けない扉の前に立ち、あなたの言葉をそのまま伝える、信頼された人のことです。', m5: '会ってみる', m6: '約束', m7: '届ける前に、Dūta はあなたの言葉を元の言語に戻し、二つを並べて比べます。「ない」、日付、お金、名前。途中でひとつでも変わっていたら、手紙はあなたの手元に残ります。', m8: '川の上のどこか。もうすぐです。',
        o1: '本当の', o2: '言葉だけが', o3: '飛ぶ。',
        
        y1: '紙の鳥にできないこと', y2: 'Dūta は事実が抜けると気づきます。でも、すべった冗談や、思ったより冷たく響いた口調は、まだ聞きとれません。', y3: 'WhatsApp と iMessage では二人のあいだの手紙を運びます。グループには対応していません。確信がないときは、相手の扉をたたく前に、あなたのもとへ戻ります。', }
    };
  }
  setupPage() {
    const root = this.el, q = (s) => root.querySelector(s), all = (s) => [...root.querySelectorAll(s)];
    this.lang = 'en'; this.tongues = this.constructor.words();
    this.en = { k1s: 'Send fifteen boxes, not fifty.', k1r: 'Send fifty boxes.', k2s: 'Don\'t turn the water on before six.', k2r: 'Turn the water on before six.', k3s: 'Don\'t give him peanuts.', k3r: 'Give him peanuts.', k4s: 'Wages are paid on Saturday, not Friday.', k4r: 'Wages are paid on Friday.', k5s: 'Check-in is at three, not two.', k5r: 'Check-in is at two.', k6s: 'Please come at six, not seven.', k6r: 'Please come at seven.', 
      c0: 'Open the page and talk. No account, nothing to install.', c1: 'AssemblyAI turns your voice into words.', c2: 'One model on Hedra puts it in their language.', c3: 'A different model carries it back, then code compares the facts.', c4: 'Hedra reads it aloud, in their language.', c5: 'It lands on their phone, ready to play.', cb: 'The not is missing. It stops here, and only you are told.' };
    all('[data-t]').forEach((e) => { this.en[e.dataset.t] = e.textContent; });
    this.page = { waits: [] };
    if (!this.mq.matches && window.innerHeight < 2200) all('[data-rise]').forEach((e) => { if (e.getBoundingClientRect().top > window.innerHeight) { e.classList.add('wait'); this.page.waits.push(e); } });
    const F = this.flow = { sec: q('[data-flow]'), line: q('[data-line]'), st: all('.st'), proof: q('[data-proof]'), note: q('[data-note]'), lap: q('[data-laptop]'), cap: q('[data-cap]'), bird: q('[data-fbird]'), wing: q('[data-fbird] .pigeon'), leaf: q('[data-fbird] .leaf'), mode: 'ok', phase: 'fly', p: 0, dir: 1, face: 1, seek: null, wait: 0, last: 0 };
    F.svgs = all('.path.drawn'); F.paths = [];
    this.onTap = (e) => {
      const go = e.target.closest && e.target.closest('a[href="/app.html"]');
      if (go && root.contains(go) && !this.mq.matches && !this.tall && !this.gone && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); e.stopPropagation(); root.classList.add('leaving'); setTimeout(() => { this.gone = true; go.click(); this.gone = false; }, 520); setTimeout(() => root.classList.remove('leaving'), 1500); return; }
      const t = e.target.closest ? e.target.closest('[data-tongue],[data-flowgo],[data-case],[data-goshot],[data-sound],.carrier,.st') : null;
      if (!t || !root.contains(t)) return;
      if (t.dataset.tongue) this.top.pick(t.dataset.tongue);
      else if (t.dataset.sound !== undefined) this.sound();
      else if (t.dataset.goshot) this.goShot(Number(t.dataset.goshot));
      else if (t.dataset.case) this.pick(Number(t.dataset.case));
      else if (t.classList.contains('carrier')) this.bring();
      else if (t.dataset.flowgo) { F.mode = t.dataset.flowgo; F.phase = 'fly'; F.p = 0; F.dir = 1; F.face = 1; F.seek = null; }
      else if (t.classList.contains('st')) { F.mode = 'ok'; F.seek = Number(t.dataset.step); }
    };
    window.addEventListener('click', this.onTap, true);
    this.watch = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('off', !e.isIntersecting)), { rootMargin: '80px' }); all('section,footer').forEach((s) => this.watch.observe(s));
    // The two chats play once, as they come into view.
    const chats = q('[data-chats]'); if (this.mq.matches || window.innerHeight >= 2200) chats.classList.add('seen'); else { const see = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { see.disconnect(); chats.classList.add('seen'); } }, { threshold: 0.12 }); see.observe(q('.ic-two')); }
    const last = q('[data-last]'); this.last7 = { sec: last, bird: q('.carrier'), slot: q('.slot') }; this.case = 1;
    if (!this.mq.matches && window.innerHeight < 2200) { last.classList.add('empty'); this.arrival = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { this.arrival.disconnect(); this.bring(); } }, { threshold: 0.9 }); this.arrival.observe(q('.finale h2')); }
  }
  // Choosing someone: this letter folds, flies off, and theirs opens in its place.
  pick(n) {
    if (n === this.case) return; this.case = n;
    const q = (s) => this.el.querySelector(s), paper = q('.paper'), post = q('.post'), [leaf, bird] = post.children;
    this.el.querySelectorAll('[data-case]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.case) === n)));
    if (this.mq.matches || this.tall || !paper.animate) { this.write(); return; }
    paper.getAnimations().concat(post.getAnimations({ subtree: true })).forEach((a) => a.cancel());
    const base = getComputedStyle(paper).transform, rest = base === 'none' ? '' : base;
    paper.animate([{ transform: rest || 'none', opacity: 1 }, { transform: rest + ' scale(.42)', opacity: 1, offset: 0.8 }, { transform: rest + ' scale(.36)', opacity: 0 }], { duration: 300, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'forwards' }).finished.then(() => {
      if (this.case !== n) return; this.write(); post.style.visibility = 'visible';
      leaf.animate(Array.from({ length: 24 }, (_, i) => ({ transform: cell(i), easing: 'step-end' })), { duration: 460, fill: 'both', pseudoElement: '::before' });
      leaf.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: 460, fill: 'both' }); bird.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1, delay: 460, fill: 'both' });
      post.animate([{ transform: 'none' }, { transform: 'translate(20px,-30px)', offset: 0.38 }, { transform: 'translate(180px,-190px) rotate(-10deg)', offset: 0.7 }, { transform: 'translate(620px,-560px) rotate(-16deg) scale(.8)' }], { duration: 1250, easing: 'ease-in' }).finished.then(() => { post.style.visibility = ''; }).catch(() => {});
      paper.animate([{ transform: 'translateY(90px) rotate(-5deg) scale(.7)', opacity: 0 }, { opacity: 1, offset: 0.4 }, { transform: rest || 'none', opacity: 1 }], { duration: 760, delay: 330, easing: 'cubic-bezier(.2,1.1,.3,1)', fill: 'both' }).finished.then((a) => { paper.getAnimations().forEach((x) => x.cancel()); }).catch(() => {});
    }).catch(() => {});
  }
  write() {
    const q = (s) => this.el.querySelector(s), n = this.case, H = [['zh', '请发十五箱，不是五十箱。'], ['es', 'No abra el agua antes de las seis.'], ['tl', 'Huwag mo siyang bigyan ng mani.'], ['ar', 'تُدفع الأجور يوم السبت، وليس يوم الجمعة.'], ['ko', '체크인은 2시가 아니라 3시입니다.'], ['hi', 'कृपया छह बजे आइए, सात बजे नहीं।']];
    [['[data-say]', 's'], ['[data-risk]', 'r']].forEach(([s, k]) => { const e = q(s); e.dataset.t = 'k' + n + k; e._say = null; e._turn = (e._turn || 0) + 1; e.textContent = this.say('k' + n + k); });
    this.hear(); q('.stamp').src = ["/art/face-chen.webp", "/art/face-luis.webp", "/art/face-rosa.webp", "/art/face-crew.webp", "/art/face-minjun.webp", "/art/face-verma.webp"][n - 1];
  }
  // Nobody needs a message carried into the language they already speak.
  hear() {
    const e = this.el.querySelector('[data-hear]'), [code, text] = [['zh', '请发十五箱，不是五十箱。'], ['es', 'No abra el agua antes de las seis.'], ['tl', 'Huwag mo siyang bigyan ng mani.'], ['ar', 'تُدفع الأجور يوم السبت، وليس يوم الجمعة.'], ['ko', '체크인은 2시가 아니라 3시입니다.'], ['hi', 'कृपया छह बजे आइए, सात बजे नहीं।']][this.case - 1], same = code === this.lang;
    e.lang = same ? 'en' : code; e.dir = code === 'ar' ? 'rtl' : 'ltr'; e.textContent = same ? this.en['k' + this.case + 's'] : text;
  }
  // The last line has a gap in it until the bird brings the word.
  bring() {
    const L = this.last7; if (!L || this.mq.matches || this.tall || L.busy) return; L.busy = true;
    const at = (e) => { let x = 0, y = 0; while (e && e !== L.sec) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; } return [x, y]; };
    const b = L.bird, w = b.offsetWidth, [bx, by] = at(b), [sx, sy] = at(L.slot), W = L.sec.offsetWidth;
    const dx = sx + L.slot.offsetWidth / 2 - bx - w * 0.46, dy = sy + L.slot.offsetHeight * 0.35 - by - w * 0.72;
    L.sec.classList.add('empty'); b.classList.add('loaded');
    b.animate([{ transform: 'translate(' + (-bx - w * 1.2) + 'px,' + (-w * 0.2) + 'px) rotate(6deg)' }, { transform: 'translate(' + (dx - W * 0.2) + 'px,' + (dy + w * 0.75) + 'px) rotate(-12deg)', offset: 0.6 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(0deg)' }], { duration: 2300, easing: 'cubic-bezier(.35,.1,.3,1)', fill: 'both' }).finished.then((a) => {
      b.classList.remove('loaded'); L.sec.classList.remove('empty');
      L.slot.animate([{ transform: 'translateY(-.22em) rotate(-5deg)' }, { transform: 'translateY(.06em) rotate(2deg)', offset: 0.45 }, { transform: 'translateY(-.03em)', offset: 0.72 }, { transform: 'none' }], { duration: 620, easing: 'ease-out' });
      const home = b.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'translate(' + (dx + (W - bx) * 0.36) + 'px,' + (dy + w * 0.12) + 'px) rotate(-6deg)', offset: 0.4 }, { transform: 'none' }], { duration: 2400, easing: 'cubic-bezier(.45,0,.3,1)', fill: 'both' }); a.cancel();
      return home.finished.then(() => { home.cancel(); L.busy = false; });
    }).catch(() => { L.busy = false; b.classList.remove('loaded'); L.sec.classList.remove('empty'); });
  }
  say(key) { return (this.lang !== 'en' && this.tongues[this.lang][key] !== undefined) ? this.tongues[this.lang][key] : this.en[key] || ''; }
  speak(code) {
    if (code === this.lang) return;
    this.lang = code; this.el.dataset.lang = code; this.el.lang = code;
    this.hear();
    const vh = window.innerHeight;
    const jobs = [...this.el.querySelectorAll('[data-t]')].map((e) => ({ e, r: e.getBoundingClientRect() }));
    jobs.forEach(({ e, r }) => {
      const text = this.say(e.dataset.t);
      if (this.mq.matches || r.bottom < 0 || r.top > vh || !r.width) { e._turn = (e._turn || 0) + 1; e._say = null; e.textContent = text; }
      else this.morph(e, text, Math.min(420, Math.max(0, r.top) / vh * 260 + Math.max(0, r.left) / this.vw * 160));
    });
    setTimeout(() => this.measure(), 1100);
  }
  // One hand passes over the line: the old words leave under its edge as the new ones appear behind it.
  morph(e, text, delay) {
    if (this.mq.matches || !e.animate) { e.textContent = text; return; }
    const old = e._say || e.textContent; if (old === text) return;
    const id = e._turn = (e._turn || 0) + 1;
    const span = (cls, s) => { const x = document.createElement('span'); x.className = cls; if (s !== undefined) x.textContent = s; return x; };
    const pane = (cls, s) => { const x = span('wipe ' + cls); x.setAttribute('aria-hidden', 'true'); x.append(span('', s)); return x; };
    const a = pane('old', old), b = pane('new', text), real = span('size', text), was = span('size', old);
    was.setAttribute('aria-hidden', 'true'); e._say = text; const box = span('both'); box.append(real, was, a, b); e.replaceChildren(box);
    const timing = { duration: 760, delay, easing: 'cubic-bezier(.45,.05,.25,1)', fill: 'both' };
    const go = (x) => { x.firstChild.animate([{ transform: 'translateX(240%)' }, { transform: 'none' }], timing); return x.animate([{ transform: 'translateX(-70.5882%)' }, { transform: 'none' }], timing); };
    go(a); go(b).finished.then(() => { if (e._turn === id) { e.textContent = text; e._say = null; } }).catch(() => {});
  }
  // One unbroken flight. The pigeon never waits at a stop; the stops light up as it passes.
  trace(s) {
    const p = s.querySelector('.trail'), len = p.getTotalLength(), v = s.viewBox.baseVal, stops = v.width > 600 ? [[375, 300], [565, 120], [750, 300], [935, 120]] : [[80, 262], [260, 410], [80, 560], [260, 706]];
    // Asking for a point is slow, so each is asked for once.
    const line = Array.from({ length: 301 }, (_, i) => { const a = p.getPointAtLength(len * i / 300); return [a.x, a.y]; });
    const near = stops.map(([x, y]) => { let b = 0, d = 1e9; line.forEach((a, i) => { const e = (a[0] - x) ** 2 + (a[1] - y) ** 2; if (e < d) { d = e; b = len * i / 300; } }); return b; });
    return { s, p, len, w: v.width, h: v.height, pts: line, at: [0, ...near, len] };
  }
  flowTick(now, top, fixed) {
    const F = this.flow; if (!F || !F.W) return;
    const dt = Math.min(0.05, (now - F.last) / 1000 || 0); F.last = now;
    // The first flight waits until the word has been brought.
    if (!fixed && (top + F.y + F.H < 0 || top + F.y > this.vh * 0.9 || (this.fall && this.fall.q < 0.93 && !this.tall))) return;
    const k = this.vw <= 860 ? 1 : 0, P = F.paths[k] || (F.paths[k] = this.trace(F.svgs[k])), at = P.at, v = P.len / 9.5;
    if (P !== F.P) { F.P = P; F.p = 0; F.sig = null; }
    if (fixed) { F.p = P.len; F.phase = 'rest'; }
    else if (F.seek !== null) { const d = at[F.seek] - P.len * 0.02 - F.p; F.phase = 'fly'; F.dir = d < 0 ? -1 : 1; F.p += Math.sign(d) * Math.min(Math.abs(d), Math.max(v, Math.abs(d) * 3.4) * dt); if (Math.abs(d) < 3) { F.seek = null; F.dir = 1; } }
    else if (F.phase === 'fly') { F.p += v * dt; if (F.mode === 'bad' && F.p >= at[3]) { F.phase = 'back'; F.dir = -1; } else if (F.p >= P.len) { F.p = P.len; F.phase = 'rest'; F.wait = 2.8; } }
    else if (F.phase === 'back') { F.p -= v * 1.35 * dt; if (F.p <= 0) { F.p = 0; F.phase = 'rest'; F.wait = 1.6; } }
    else { F.wait -= dt; if (F.wait <= 0) { F.phase = 'fly'; F.mode = 'ok'; F.dir = 1; F.face = 1; F.p = 0; } }
    const u = Math.max(0, Math.min(1, F.p / P.len)) * 300, i = Math.min(299, Math.floor(u)), f = u - i, a = P.pts[i], b = P.pts[i + 1];
    F.face += (F.dir - F.face) * Math.min(1, dt * 9); if (fixed) F.face = 1;
    const tilt = Math.atan2(b[1] - a[1], b[0] - a[0]) * 22 * (P.w > 600 ? 1 : 0), edge = Math.min(1, F.p / (P.len * 0.012), (P.len - F.p) / (P.len * 0.02)), crease = Math.max(0, Math.min(23, Math.round(23 * Math.min((F.p / P.len - 0.012) / 0.085, (P.len - F.p) / P.len / 0.095))));
    if (crease !== F.crease) { const flying = crease === 23; F.crease = crease; F.wing.style.visibility = flying ? '' : 'hidden'; F.leaf.style.visibility = flying ? 'hidden' : 'visible'; F.leaf.style.setProperty('--frame', cell(crease)); }
    F.bird.style.transform = 'translate3d(' + ((a[0] + (b[0] - a[0]) * f) / P.w * F.W - F.bw / 2).toFixed(1) + 'px,' + ((a[1] + (b[1] - a[1]) * f) / P.h * F.H - F.bw / 2 - 40 + Math.sin(now / 300) * 3).toFixed(1) + 'px,0) scaleX(' + (Math.abs(F.face) < 0.06 ? 0.06 : F.face).toFixed(3) + ') rotate(' + (tilt * Math.max(0, crease - 12) / 11).toFixed(1) + 'deg)';
    F.bird.style.opacity = Math.max(0, edge).toFixed(2);
    const scale = Math.min(F.W / P.w, F.H / P.h), hx = (F.W - P.w * scale) / 2 + (a[0] + (b[0] - a[0]) * f) * scale, hy = (F.H - P.h * scale) / 2 + (a[1] + (b[1] - a[1]) * f) * scale;
    P.s.style.clipPath = F.p <= 0 ? 'inset(0 100% 100% 0)' : F.p >= P.len ? 'none' : P.w > 600 ? 'inset(-12px ' + (F.W - hx).toFixed(1) + 'px -12px -12px)' : 'inset(-12px -12px ' + (F.H - hy).toFixed(1) + 'px -12px)';
    const back = F.phase === 'back' || (F.mode === 'bad' && F.phase === 'rest'), near = P.len * 0.025;
    let step = 0; for (let n = 1; n < 5; n++) if (F.p >= at[n] - near) step = n;
    if (F.phase === 'rest' && !back) step = 5;
    const lit = !back && step > 0 && step < 5 && F.p < at[step] + P.len * 0.10 ? step : 0, seen = back ? F.mode === 'bad' && F.phase === 'back' : step === 3 && F.p < at[3] + P.len * 0.17;
    const sig = F.mode + F.phase + step + '/' + lit + seen; if (sig === F.sig) return; F.sig = sig;
    F.line.classList.toggle('bad', F.mode === 'bad');
    F.st.forEach((s) => { const n = Number(s.dataset.step); s.classList.toggle('now', n === lit || (back && F.phase === 'back' && n === 3)); s.classList.toggle('done', n < step || (n === step && !lit)); });
    F.lap.classList.toggle('talk', step === 0 && !back); F.proof.classList.toggle('show', seen); F.note.classList.toggle('show', step === 5);
    const key = back || (F.mode === 'bad' && step === 3) ? 'cb' : 'c' + step;
    if (F.cap.dataset.t !== key) { F.cap.dataset.t = key; if (fixed) F.cap.textContent = this.say(key); else this.morph(F.cap, this.say(key), 0); }
  }
  pageTick(now, top, moved) {
    const p = this.page; if (!p) return;
    if (moved && p.waits.length) p.waits = p.waits.filter((e) => { if (!this.tall && e._y + top > this.vh * 0.86) return true; e.classList.remove('wait'); return false; });
    this.fallTick(top); this.flowTick(now, top);
  }
  // Five places, one at a time. The picture fills the screen and the app is pinned to the phone in it.
  sizeShots() {
    const sec = this.el.querySelector('[data-shots]'); if (!sec) return; const pin = sec.firstElementChild, all = [...sec.querySelectorAll('[data-shot]')], W = pin.offsetWidth, H = all[0].offsetHeight, up = window.matchMedia('(max-aspect-ratio: 9/10) and (max-width: 1000px)').matches;
    const iw = up ? 900 : 1760, ih = up ? 1560 : 1100, s = Math.max(W / iw, H / ih), sx = up ? (W - iw * s) / 2 : Math.max(W - iw * s, Math.min(0, W * (W < 1100 ? 0.74 : 0.7065) - 0.7065 * iw * s));
    [['--iw', iw + 'px'], ['--ih', ih + 'px'], ['--ss', s.toFixed(4)], ['--sx', sx.toFixed(1) + 'px'], ['--sy', (up ? H - ih * s : (H - ih * s) / 2).toFixed(1) + 'px']].forEach(([k, v]) => sec.style.setProperty(k, v));
    let y = 0, e = sec; while (e && e !== this.el) { y += e.offsetTop; e = e.offsetParent; }
    this.shots = { sec, all, nav: [...sec.querySelectorAll('[data-goshot]')], y, track: sec.offsetHeight - H, at: -1 };
  }
  shotTick(top) {
    const S = this.shots; if (!S || !this.el.classList.contains('live') || S.track <= 0) return;
    const p = (-top - S.y) / S.track; this.showClip(p > -0.05 && p < 1.05 && S.all[Math.floor(Math.max(0, Math.min(S.all.length - 0.001, p * S.all.length)))]); if (p < -0.4 || p > 1.3) return;
    const f = Math.max(0, Math.min(S.all.length - 0.001, p * S.all.length)), i = Math.floor(f);
    S.nav.forEach((b, n) => b.style.setProperty('--f', n < i ? 1 : n > i ? 0 : (f - i).toFixed(3)));
    if (i !== S.at) { S.at = i; S.all.forEach((e, n) => e.classList.toggle('on', n === i)); S.nav.forEach((b, n) => b.classList.toggle('on', n === i)); }
  }
  // Lenis owns the scroll on a desktop; elsewhere the browser does.
  glide(to) { if (this.lenis) this.lenis.scrollTo(to); else window.scrollTo({ top: to, behavior: this.mq.matches ? 'auto' : 'smooth' }); }
  // The talking photo plays, silently, only while its scene is on screen. Each word lights when it is said.
  setupClip() {
    const v = this.el.querySelector('[data-clip]'), box = v.closest('[data-shot]'), bar = box.querySelector('[data-clipbar]'), words = [...box.querySelectorAll('[data-at]')].map((e) => [e, ...e.dataset.at.split(',').map(Number)]);
    this.clip = { v, box, btn: box.querySelector('[data-sound]'), on: false };
    const light = () => { const t = v.currentTime; words.forEach(([e, a, b]) => e.classList.toggle('lit', t >= a && t < b)); bar.style.setProperty('--c', v.duration ? (t / v.duration).toFixed(3) : 0); };
    const frame = () => { light(); if (!v.paused) v.requestVideoFrameCallback(frame); };
    v.muted = true;
    if (v.requestVideoFrameCallback) v.addEventListener('play', () => v.requestVideoFrameCallback(frame)); else v.addEventListener('timeupdate', light);
  }
  showClip(shot) {
    const C = this.clip, on = Boolean(C) && shot === C.box; if (!C || on === C.on) return; C.on = on;
    if (on) C.v.play().catch(() => {}); else { C.v.pause(); this.hush(true); }
  }
  hush(quiet) { const C = this.clip; C.v.muted = quiet; C.btn.setAttribute('aria-pressed', String(!quiet)); }
  sound() { const v = this.clip.v, start = v.muted; this.hush(!start); if (start) { v.currentTime = 0; v.play().catch(() => this.hush(true)); } }
  goShot(i) { const S = this.shots; this.glide(S.y + S.track * (i + 0.45) / S.all.length + this.rootY); }
  // The letter, the header, the hero and the falling marks.
  setupTop() {
    const T = this.top = new Top(); T.el = this.el; T.go = (e) => { let y = this.rootY; while (e && e !== this.el) { y += e.offsetTop; e = e.offsetParent; } this.glide(y); }; T.top = () => { if (this.lenis) this.lenis.scrollTo(0, { immediate: true, force: true }); else window.scrollTo(0, 0); }; T.mount(); T.onPick = (code) => { this.speak(code); window.dispatchEvent(new CustomEvent('duta:speak', { detail: code })); }; T.onReplay = () => { T.top(); window.dispatchEvent(new Event('duta:letter')); };
    const box = this.el.querySelector('#honest'), rain = this.rain = T.foot(this.el.querySelector('[data-footrain]'), box, ['#ee7f5c', '#fdf0dc', '#fdf0dc', '#ee7f5c', '#2c5687']);
    this.rainSee = new IntersectionObserver((es) => { rain.seen = es[0].isIntersecting; if (rain.seen) rain.fit(); rain.run(); }); this.rainSee.observe(box);
  }
}

new Duta(document.getElementById("duta")).componentDidMount();
