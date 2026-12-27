// "Everything Dūta can do": the cards on their spiral, the panel, the bar and
// the opened page. Nothing runs here while nothing moves.
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";
import { Cards } from "./Cards";
import { Dock, type View } from "./Dock";
import { drawEnvelope, Envelope } from "./Envelope";
import { bend } from "./glass";
import { BIRD, birdAt, envelopeAt, layout, mix, place, spring, step, wrap, type Layout } from "./motion";
import { Opened } from "./Opened";
import { Side } from "./Side";
import { CATEGORIES, TOOLS, type Place, type Tool } from "./catalogue";
import { useSay } from "./say";
import { warm } from "./warm";
import "./tools.css";

const TURN_MS = 3600;
const FONTS_MS = 500;
// The letter takes this much longer than its cues say, and moves that much softer.
const PACE = 1.5;

// While this class is on the page, a letter is closed or opening and the words
// around it wait. The landing page sets it before any code has loaded.
export const LETTER = "letter";
const onPage = () => document.documentElement.classList;

export type LetterHandle = { again: () => void; open: (tool: Tool["id"]) => void };
export type Hero = {
  // The page's title and what it says.
  words: ReactNode;
  // What stands behind the cards.
  scene?: ReactNode;
  // What stands in the panel beside the cards, in place of the front tool.
  aside?: ReactNode;
  // What is written on the envelope.
  front: ReactNode;
  ref: Ref<LetterHandle>;
};

export function Tools({ tools = TOOLS, paused = false, hero, onUse }: {
  tools?: Tool[];
  // Something else is open over the section.
  paused?: boolean;
  // The top of the landing page, where the cards come out of a letter.
  hero?: Hero;
  onUse: (place: Place) => void;
}) {
  const N = tools.length;
  const isHero = !!hero;
  const t = useSay();
  const root = useRef<HTMLElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const pocket = useRef<HTMLDivElement>(null);
  const address = useRef<HTMLDivElement>(null);
  const bird = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const skies = useRef<(HTMLDivElement | null)[]>([]);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);

  const [calm] = useState(() => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  // Only read in the browser; the page as it is first sent has no letter in it.
  const [letter, setLetter] = useState(() => !!hero && typeof window !== "undefined" && onPage().contains(LETTER));
  const [front, setFront] = useState(0);
  const [view, setView] = useState<View>(0);
  const [near, setNear] = useState(!!hero);
  const [seen, setSeen] = useState(false);
  const [turning, setTurning] = useState(true);
  const [picked, setPicked] = useState<number | null>(null);
  const [opened, setOpened] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const [plain, setPlain] = useState(false);

  // Everything that moves, kept out of React.
  const [m] = useState(() => ({
    pos: spring(0), row: spring(0, 8), fan: hero ? spring(letter ? 1 : 0, 6.2) : spring(1, 6.5), grid: tools.map(() => spring(0, 8)),
    // The letter: it comes up, turns round, its flap opens, the cards rise, leave it, and it goes.
    env: spring(letter ? 0 : 1, 5.6), flip: spring(letter ? 0 : 1, 6), flap: spring(letter ? 0 : 1, 8), rise: spring(letter ? 0 : 1, 6.4),
    pack: spring(letter ? 1 : 0, 6), gone: spring(letter ? 0 : 1, 4.6), letter, cues: [] as number[], away: false,
    // Seconds since the letter's paper left it, or null while there is none.
    bird: null as number | null,
    g: null as Layout | null, raf: 0, last: 0, front: 0, view: 0 as View,
    frames: 0, slow: 0, seen: false,
    pace: letter ? PACE : 1,
    drag: null as null | { x: number; from: number; last: number; speed: number; id: number }, moved: false, wheel: 0,
  }));

  const draw = useCallback(() => {
    if (!m.g) return;
    cards.current.forEach((card, i) => {
      if (!card) return;
      const p = place(i, { pos: m.pos.x, row: m.row.x, fan: m.fan.x, grid: m.grid[i].x, pack: m.pack.x, rise: m.rise.x, env: m.env.x }, m.g!);
      card.style.transform = p.transform;
      (card.children[1].firstChild as HTMLElement).style.transform = p.sheen;
      if (card.style.opacity !== String(Number(p.opacity))) card.style.opacity = p.opacity;
      // Until the envelope has turned round, nothing in it can be seen.
      const shown = m.flip.x < 0.985 && m.pack.x > 0.5 ? "hidden" : p.visibility;
      if (card.style.visibility !== shown) card.style.visibility = shown;
      if (card.style.zIndex !== String(p.zIndex)) card.style.zIndex = String(p.zIndex);
    });
    if (m.bird !== null && bird.current) {
      const b = birdAt(m.bird, m.g);
      const { style, children } = bird.current;
      style.visibility = b.seen ? "visible" : "hidden";
      style.transform = b.transform;
      style.zIndex = String(b.zIndex);
      const [fold, beat] = children as unknown as HTMLElement[];
      fold.style.visibility = b.seen && !b.flying ? "visible" : "hidden";
      beat.style.visibility = b.seen && b.flying ? "visible" : "hidden";
      (b.flying ? beat : fold).style.transform = b.frame;
    }
    if (!back.current || !pocket.current || !address.current) return;
    const at = envelopeAt({ env: m.env.x, gone: m.gone.x }, m.g);
    if (!at.seen && m.away) return;
    m.away = !at.seen;
    drawEnvelope(back.current, pocket.current, address.current, { ...at, scale: 1, flap: m.flap.x, seal: 1, flip: m.flip.x });
  }, [m]);

  const frame = useCallback((now: number) => {
    const passed = Math.min((now - m.last) / 1000 || 0.016, 0.12);
    const parts = Math.ceil(passed / 0.009);
    m.last = now;
    // A computer that cannot keep up gets plain panels, and the same movement.
    if (m.seen && m.fan.x < 0.5 && m.frames < 60) {
      m.frames++;
      m.slow += passed;
      if (m.frames === 24 && m.slow / 24 > 0.03) setPlain(true);
    }
    const paper = [m.fan, m.env, m.flip, m.flap, m.rise, m.pack, m.gone];
    const all = [m.pos, m.row, ...m.grid];
    let moving = false;
    for (let i = 0; i < parts; i++) {
      moving = false;
      for (const s of all) moving = step(s, passed / parts) || moving;
      for (const s of paper) moving = step(s, passed / parts / m.pace) || moving;
    }
    if (!moving) for (const s of [...all, ...paper]) { s.x = s.t; s.v = 0; }
    if (m.bird !== null) {
      m.bird += passed / PACE;
      moving = true;
    }
    draw();
    if (m.bird !== null && m.bird >= BIRD.away) m.bird = null;
    const n = ((Math.round(m.pos.x) % N) + N) % N;
    if (n !== m.front) {
      m.front = n;
      setFront(n);
    }
    m.raf = moving || m.drag ? requestAnimationFrame(frame) : 0;
  }, [m, N, draw]);

  const wake = useCallback(() => {
    if (m.raf) return;
    m.last = performance.now();
    m.raf = requestAnimationFrame(frame);
  }, [m, frame]);

  const measure = useCallback(() => {
    const [card] = cards.current;
    if (!root.current?.clientWidth || !card) return;
    const words = root.current.querySelector<HTMLElement>(".oh")!;
    m.g = layout({
      count: N, width: root.current.clientWidth, height: innerHeight, // A name that takes two lines makes its own card longer, and moves no other.
      card: { w: card.offsetWidth, h: Math.min(...cards.current.map((c) => c!.offsetHeight)) },
      side: !isHero ? undefined : innerWidth <= 900 ? root.current.clientWidth : panel.current!.offsetLeft - 28,
      hero: isHero ? { height: root.current.clientHeight - parseFloat(getComputedStyle(root.current).getPropertyValue("--under") || "0"), under: words.offsetTop + words.offsetHeight + (innerWidth <= 900 ? 26 : 14) + card.offsetWidth * 0.06 } : undefined,
    });
    const { style } = root.current;
    // How far down the last row ends when all are shown, with room for the bar.
    style.setProperty("--gh", `${m.g.y + m.g.gridHeight + 82}px`);
    style.setProperty("--mid", `${m.g.middle}px`);
    style.setProperty("--ew", `${m.g.envelope.w}px`);
    style.setProperty("--eh", `${m.g.envelope.h}px`);
    style.setProperty("--bw", `${birdAt(0, m.g).size}px`);
    draw();
    root.current.dataset.placed = "";
  }, [m, N, isHero, draw]);

  const turnBy = useCallback((n: number) => {
    m.pos.t = Math.round(m.pos.t) + n;
    if (calm) m.pos.x = m.pos.t;
    wake();
  }, [m, calm, wake]);
  const turnTo = useCallback((i: number) => {
    const d = wrap(i - m.pos.t, N);
    turnBy(Math.round(d > N / 2 ? d - N : d));
  }, [m, N, turnBy]);
  const hands = useCallback(() => setTurning(false), []);

  const show = useCallback((v: View) => {
    m.view = v;
    setView(v);
    setPicked(null);
    if (v < 2) m.row.t = v;
    if (calm) m.row.x = m.row.t;
    // One after another.
    m.grid.forEach((g, i) => {
      setTimeout(() => {
        g.t = v === 2 ? 1 : 0;
        if (calm) g.x = g.t;
        wake();
      }, calm ? 0 : i * 34);
    });
    wake();
  }, [m, calm, wake]);

  // The opening is one movement of about six seconds: each cue only gives the
  // springs a new place to go, so it can be finished or turned round at any moment.
  const cue = useCallback((ms: number, change: () => void) => { m.cues.push(window.setTimeout(() => { change(); wake(); }, ms * PACE)); }, [m, wake]);
  const clear = useCallback(() => { m.cues.forEach(clearTimeout); m.cues = []; }, [m]);
  const over = useCallback(() => { m.letter = false; setLetter(false); }, [m]);
  const finish = useCallback(() => {
    clear();
    m.pace = 1;
    // A bird already in the air flies on; a letter not yet folded is put away.
    if (m.bird !== null && m.bird < BIRD.flies) m.bird = BIRD.away;
    m.env.t = m.flip.t = m.flap.t = m.rise.t = m.gone.t = 1;
    m.pack.t = m.fan.t = 0;
    onPage().remove(LETTER);
    over();
    if (calm) for (const s of [m.env, m.flip, m.flap, m.rise, m.gone, m.pack, m.fan]) s.x = s.t;
    wake();
  }, [m, calm, clear, over, wake]);
  const again = useCallback(() => {
    scrollTo({ top: 0, behavior: "instant" });
    if (calm) return finish();
    clear();
    show(0);
    onPage().add(LETTER);
    m.letter = true;
    m.pace = PACE;
    setLetter(true);
    bird.current?.classList.add("near");
    m.fan.t = 1;
    // Closing is the same film backwards.
    cue(260, () => { m.pack.t = 1; m.gone.t = 0; });
    cue(760, () => { m.rise.t = 0; });
    cue(1150, () => { m.flap.t = 0; });
    cue(1620, () => { m.flip.t = 0; });
    cue(2900, () => { m.flip.t = 1; });
    cue(3560, () => { m.flap.t = 1; });
    cue(3880, () => { m.rise.t = 1; m.bird = 0; });
    cue(4460, () => { m.gone.t = 1; m.pack.t = 0; });
    cue(4760, () => { m.fan.t = 0; });
    cue(4860, () => { onPage().remove(LETTER); over(); });
    wake();
  }, [m, calm, clear, cue, finish, over, show, wake]);

  useLayoutEffect(() => {
    if (!m.letter) return;
    // The pictures of the folding paper are fetched only when a letter plays.
    bird.current?.classList.add("near");
    scrollTo({ top: 0, behavior: "instant" });
    let begun = false;
    const begin = () => {
      if (begun || !m.letter) return;
      begun = true;
      cue(60, () => { m.env.t = 1; });
      cue(1150, () => { m.flip.t = 1; });
      cue(1820, () => { m.flap.t = 1; });
      cue(2140, () => { m.rise.t = 1; m.bird = 0; });
      cue(2720, () => { m.gone.t = 1; m.pack.t = 0; });
      cue(3000, () => { m.fan.t = 0; });
      cue(3080, () => onPage().remove(LETTER));
      cue(3900, over);
    };
    // A font that arrives while the letter moves stops it for a moment, because
    // every word is measured again. So it waits for them, but not for long.
    void document.fonts.ready.then(() => requestAnimationFrame(begin));
    const enough = setTimeout(begin, FONTS_MS);
    return () => {
      begun = true;
      clearTimeout(enough);
      clear();
    };
  }, [m, clear, cue, over]);

  useEffect(() => {
    if (!letter) return;
    const moved = () => { if (onPage().contains(LETTER)) finish(); };
    const key = (e: KeyboardEvent) => {
      if (!onPage().contains(LETTER) || !["Escape", "ArrowDown", " "].includes(e.key)) return;
      e.preventDefault();
      finish();
    };
    addEventListener("wheel", moved, { passive: true });
    addEventListener("touchmove", moved, { passive: true });
    addEventListener("keydown", key);
    return () => {
      removeEventListener("wheel", moved);
      removeEventListener("touchmove", moved);
      removeEventListener("keydown", key);
    };
  }, [letter, finish]);

  useLayoutEffect(() => {
    measure();
    let wait = 0;
    const resized = () => {
      clearTimeout(wait);
      wait = window.setTimeout(() => { measure(); setWidth(innerWidth); }, 80);
    };
    addEventListener("resize", resized);
    // The page's font changes the cards' height once it arrives.
    void document.fonts?.ready.then(resized);
    return () => {
      removeEventListener("resize", resized);
      clearTimeout(wait);
      cancelAnimationFrame(m.raf);
      m.raf = 0;
    };
  }, [m, measure]);

  // Pictures are fetched a screen away; the fan uncurls once a third is seen.
  useEffect(() => {
    const el = root.current!;
    const coming = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "100% 0px" });
    const here = new IntersectionObserver(([e]) => setSeen(e.isIntersecting && e.intersectionRatio > 0.3), { threshold: [0, 0.3, 0.6] });
    coming.observe(el);
    here.observe(el);
    return () => { coming.disconnect(); here.disconnect(); };
  }, []);

  useEffect(() => {
    m.seen = seen;
    if (!seen) return;
    measure();
    if (isHero || !m.fan.t) return;
    const uncurl = setTimeout(() => {
      m.fan.t = 0;
      if (calm) m.fan.x = 0;
      wake();
    }, calm ? 0 : 260);
    return () => clearTimeout(uncurl);
  }, [m, seen, calm, isHero, measure, wake]);

  // The glass is shaped before the section is reached, one piece at a time.
  useEffect(() => {
    if (!near || plain) return;
    const undo: (() => void)[] = [];
    const later = [setTimeout(() => undo.push(bend(panel.current!, 34, 74)), 60), setTimeout(() => undo.push(bend(bar.current!, 22, 46)), 180)];
    return () => {
      later.forEach(clearTimeout);
      undo.forEach((f) => f());
    };
  }, [near, plain, width]);

  // Once the cards are still, an opened tool is prepared, so that it opens at once.
  useEffect(() => {
    if (!seen || letter) return;
    let undo = () => {};
    const still = setTimeout(() => { undo = warm(root.current!.parentElement!, () => m.raf !== 0); }, 1200);
    return () => {
      clearTimeout(still);
      undo();
    };
  }, [m, seen, letter]);

  useEffect(() => { if (calm) setTurning(false); }, [calm]);
  // It turns by itself until someone touches it.
  useEffect(() => {
    if (letter || !turning || !seen || paused || opened !== null || view === 2) return;
    const turn = setInterval(() => {
      if (!document.hidden && m.fan.x < 0.05 && !panel.current?.matches(":hover")) turnBy(1);
    }, TURN_MS);
    return () => clearInterval(turn);
  }, [m, letter, turning, seen, paused, opened, view, turnBy]);

  // There before the code is, and left alone by React after that.
  const [firstSky] = useState(() => {
    const [a, b, c] = tools[0].colors;
    return { "--a": a, "--b": b, "--c": `${c}88` } as CSSProperties;
  });
  // The sky takes the front tool's colours, one layer fading over the other.
  const sky = useRef(0);
  useLayoutEffect(() => {
    sky.current ^= 1;
    const [a, b, c] = tools[front].colors;
    const next = skies.current[sky.current]!;
    next.style.setProperty("--a", a);
    next.style.setProperty("--b", b);
    next.style.setProperty("--c", `${c}88`);
    skies.current.forEach((s, i) => s!.classList.toggle("on", i === sky.current));
  }, [tools, front]);

  // Drag or swipe. Up and down is left to the page.
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const { drag } = m;
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      if (!m.moved && Math.abs(dx) > 6) {
        m.moved = true;
        ring.current!.setPointerCapture(drag.id);
        ring.current!.classList.add("drag");
      }
      if (!m.moved) return;
      drag.speed = mix(drag.speed, e.clientX - drag.last, 0.5);
      drag.last = e.clientX;
      m.pos.t = drag.from - dx / (m.g!.card.w * 0.8);
      wake();
    };
    const drop = () => {
      const { drag } = m;
      if (!drag) return;
      m.drag = null;
      ring.current!.classList.remove("drag");
      if (!m.moved) return;
      m.pos.t = Math.round(m.pos.t - drag.speed / 22);
      wake();
      // The click that ends a drag is not a tap.
      setTimeout(() => { m.moved = false; }, 30);
    };
    const wheel = (e: WheelEvent) => {
      if (m.view === 2 || Math.abs(e.deltaX) < Math.abs(e.deltaY)) return;
      e.preventDefault();
      hands();
      m.wheel += e.deltaX;
      if (Math.abs(m.wheel) > 70) {
        turnBy(Math.sign(m.wheel));
        m.wheel = 0;
      }
    };
    const el = ring.current!;
    addEventListener("pointermove", move);
    addEventListener("pointerup", drop);
    addEventListener("pointercancel", drop);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", drop);
      removeEventListener("pointercancel", drop);
      el.removeEventListener("wheel", wheel);
    };
  }, [m, hands, turnBy, wake]);

  // Other words can be longer or shorter, and move what stands below them.
  useLayoutEffect(measure, [measure, t]);

  const card = useCallback((i: number) => cards.current[i]!, []);
  const bringFront = useCallback((i: number) => {
    if (m.view === 2) return;
    turnTo(i);
    m.pos.x = m.pos.t;
    wake();
  }, [m, turnTo, wake]);
  useImperativeHandle(hero?.ref, () => ({
    again,
    open: (id) => {
      const i = tools.findIndex((tool) => tool.id === id);
      hands();
      bringFront(i);
      setOpened(i);
    },
  }), [tools, again, bringFront, hands]);
  const closed = useCallback((i: number) => {
    setOpened(null);
    cards.current[i]?.focus({ preventScroll: true });
  }, []);

  const category = picked ?? tools[front].category;
  return (
    <div className="dt">
      <section
        ref={root} id="tools" aria-labelledby="tools-title" className={`${hero ? "hero" : ""}${view === 2 ? " grid" : ""}${plain ? " lite" : ""}`}
        onKeyDown={(e) => {
          if (view === 2 || opened !== null || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
          e.preventDefault();
          hands();
          turnBy(e.key === "ArrowRight" ? 1 : -1);
          if ((e.target as HTMLElement).closest(".kc")) {
            setTimeout(() => cards.current[((m.pos.t % N) + N) % N]?.focus({ preventScroll: true }), 260);
          }
        }}
      >
        <div className="sky on" ref={(el) => { skies.current[0] = el; }} style={firstSky} />
        <div className="sky" ref={(el) => { skies.current[1] = el; }} />
        {hero?.scene && <div className={seen && !paused && opened === null ? "scene" : "scene still"} aria-hidden="true">{hero.scene}</div>}
        <div className="oh">
          {hero ? hero.words : (
            <>
              <h2 id="tools-title">Everything Dūta can do</h2>
              <div className="word" aria-hidden="true">
                {CATEGORIES.map((name, c) => <span key={name} className={c === tools[front].category ? "on" : ""}>{name}</span>)}
              </div>
            </>
          )}
        </div>
        <div
          ref={ring} className="orbit" role="group" aria-label={t("Tools. Use the left and right arrow keys.")} tabIndex={-1}
          onPointerDown={(e) => {
            if (view === 2 || e.button || m.letter) return;
            hands();
            m.drag = { x: e.clientX, from: m.pos.t, last: e.clientX, speed: 0, id: e.pointerId };
            m.moved = false;
          }}
          onClick={(e) => {
            const at = (e.target as HTMLElement).closest<HTMLElement>(".kc")?.dataset.card;
            if (at === undefined || m.moved) return;
            hands();
            if (view === 2 || Number(at) === front) setOpened(Number(at));
            else turnTo(Number(at));
          }}
        >
          <Cards tools={tools} refs={cards} front={front} spread={view === 2} near={near} live={seen && opened === null && !paused} dimmed={view === 2 ? picked : null} />
        </div>
        {hero?.aside
          ? <aside ref={panel} className="side glass starter">{hero.aside}</aside>
          : <Side tools={tools} front={front} panel={panel} onOpen={() => { hands(); setOpened(front); }} />}
        <Dock
          tools={tools} front={front} category={category} view={view} turning={turning} bar={bar} width={width}
          onStep={(by) => { hands(); turnBy(by); }}
          onCategory={(c) => {
            hands();
            if (view === 2) setPicked(c);
            else turnTo(tools.findIndex((tool) => tool.category === c));
          }}
          onView={(v) => { hands(); show(v); }} onStop={hands}
        />
        {hero && <Envelope back={back} front={pocket} address={address} words={hero.front} />}
        {hero && <div className="bird" ref={bird} aria-hidden="true"><i className="fold" /><i className="beat" /></div>}
      </section>
      {opened !== null && <Opened tools={tools} first={opened} card={card} onFront={bringFront} onClosed={closed} onUse={onUse} />}
    </div>
  );
}

