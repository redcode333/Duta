// "Everything Dūta can do": the cards on their spiral, the panel, the bar and
// the opened page. Nothing runs here while nothing moves.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Cards } from "./Cards";
import { Dock, type View } from "./Dock";
import { bend } from "./glass";
import { layout, mix, place, spring, step, wrap, type Layout } from "./motion";
import { Opened } from "./Opened";
import { Side } from "./Side";
import { CATEGORIES, TOOLS, type Tool } from "./catalogue";
import { warm } from "./warm";
import "./tools.css";

const TURN_MS = 3600;

export function Tools({ tools = TOOLS, paused = false, onUse }: {
  tools?: Tool[];
  // Something else is open over the section.
  paused?: boolean;
  onUse: (tool: Tool["id"]) => void;
}) {
  const N = tools.length;
  const root = useRef<HTMLElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const skies = useRef<(HTMLDivElement | null)[]>([]);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);

  const [calm] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [front, setFront] = useState(0);
  const [view, setView] = useState<View>(0);
  const [near, setNear] = useState(false);
  const [seen, setSeen] = useState(false);
  const [turning, setTurning] = useState(!calm);
  const [picked, setPicked] = useState<number | null>(null);
  const [opened, setOpened] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const [plain, setPlain] = useState(false);

  // Everything that moves, kept out of React.
  const [m] = useState(() => ({
    pos: spring(0), row: spring(0, 8), fan: spring(1, 6.5), grid: tools.map(() => spring(0, 8)),
    g: null as Layout | null, raf: 0, last: 0, front: 0, view: 0 as View,
    frames: 0, slow: 0, seen: false,
    drag: null as null | { x: number; from: number; last: number; speed: number; id: number }, moved: false, wheel: 0,
  }));

  const draw = useCallback(() => {
    if (!m.g) return;
    cards.current.forEach((card, i) => {
      if (!card) return;
      const p = place(i, { pos: m.pos.x, row: m.row.x, fan: m.fan.x, grid: m.grid[i].x }, m.g!);
      card.style.transform = p.transform;
      (card.children[1].firstChild as HTMLElement).style.transform = p.sheen;
      if (card.style.opacity !== String(Number(p.opacity))) card.style.opacity = p.opacity;
      if (card.style.visibility !== p.visibility) card.style.visibility = p.visibility;
      if (card.style.zIndex !== String(p.zIndex)) card.style.zIndex = String(p.zIndex);
    });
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
    const all = [m.pos, m.row, m.fan, ...m.grid];
    let moving = false;
    for (let i = 0; i < parts; i++) {
      moving = false;
      for (const s of all) moving = step(s, passed / parts) || moving;
    }
    if (!moving) for (const s of all) { s.x = s.t; s.v = 0; }
    draw();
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
    m.g = layout({ count: N, width: root.current.clientWidth, height: innerHeight, card: { w: card.offsetWidth, h: card.offsetHeight } });
    root.current.style.setProperty("--gh", `${m.g.gridHeight}px`);
    draw();
  }, [m, N, draw]);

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

  const show = (v: View) => {
    hands();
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
  };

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
    if (!m.fan.t) return;
    const uncurl = setTimeout(() => {
      m.fan.t = 0;
      if (calm) m.fan.x = 0;
      wake();
    }, calm ? 0 : 260);
    return () => clearTimeout(uncurl);
  }, [m, seen, calm, measure, wake]);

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
    if (!seen) return;
    let undo = () => {};
    const still = setTimeout(() => { undo = warm(root.current!.parentElement!, () => m.raf !== 0); }, 1200);
    return () => {
      clearTimeout(still);
      undo();
    };
  }, [m, seen]);

  // It turns by itself until someone touches it.
  useEffect(() => {
    if (!turning || !seen || paused || opened !== null || view === 2) return;
    const turn = setInterval(() => {
      if (!document.hidden && m.fan.x < 0.05 && !panel.current?.matches(":hover")) turnBy(1);
    }, TURN_MS);
    return () => clearInterval(turn);
  }, [m, turning, seen, paused, opened, view, turnBy]);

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

  const card = useCallback((i: number) => cards.current[i]!, []);
  const bringFront = useCallback((i: number) => {
    if (m.view === 2) return;
    turnTo(i);
    m.pos.x = m.pos.t;
    wake();
  }, [m, turnTo, wake]);
  const closed = useCallback((i: number) => {
    setOpened(null);
    cards.current[i]?.focus({ preventScroll: true });
  }, []);

  const category = picked ?? tools[front].category;
  return (
    <div className="dt">
      <section
        ref={root} id="tools" aria-labelledby="tools-title" className={`${view === 2 ? "grid" : ""}${plain ? " lite" : ""}`}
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
        <div className="sky on" ref={(el) => { skies.current[0] = el; }} />
        <div className="sky" ref={(el) => { skies.current[1] = el; }} />
        <div className="oh">
          <h2 id="tools-title">Everything Dūta can do</h2>
          <div className="word" aria-hidden="true">
            {CATEGORIES.map((name, c) => <span key={name} className={c === tools[front].category ? "on" : ""}>{name}</span>)}
          </div>
        </div>
        <div
          ref={ring} className="orbit" role="group" aria-label="Tools. Use the left and right arrow keys." tabIndex={-1}
          onPointerDown={(e) => {
            if (view === 2 || e.button) return;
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
        <Side tools={tools} front={front} panel={panel} onOpen={() => { hands(); setOpened(front); }} />
        <Dock
          tools={tools} front={front} category={category} view={view} turning={turning} bar={bar} width={width}
          onStep={(by) => { hands(); turnBy(by); }}
          onCategory={(c) => {
            hands();
            if (view === 2) setPicked(c);
            else turnTo(tools.findIndex((t) => t.category === c));
          }}
          onView={show} onStop={hands}
        />
      </section>
      {opened !== null && <Opened tools={tools} first={opened} card={card} onFront={bringFront} onClosed={closed} onUse={onUse} />}
    </div>
  );
}

