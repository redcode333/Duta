// The end of the page: the cards go back in, the flap folds, and it is sealed.
// Scrolling up opens it again.
import { useEffect, useRef } from "react";
import { Picture, TOOLS } from "../tools/catalogue";
import { drawEnvelope, Envelope } from "../tools/Envelope";
import { clamp, packed, spring, step } from "../tools/motion";
import { useSay } from "../tools/say";
import { useNear } from "./near";

// The seal starts off the paper, a quarter larger.
const LIFTED = 1.25;

export function Closing({ onOpen, onAgain }: { onOpen: (e: React.MouseEvent<HTMLAnchorElement>) => void; onAgain: () => void }) {
  const t = useSay();
  const box = useRef<HTMLElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const front = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const near = useNear(box);

  useEffect(() => {
    const el = box.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const [inside, shut, press] = [spring(0, 5.2), spring(0, 7), spring(LIFTED, 15)];
    const all = [inside, shut, press];
    let size = { width: 0, height: 0, card: { w: 0, h: 0 } };
    let frame = 0;
    let last = 0;
    let cues: number[] = [];

    const draw = () => {
      const { width, height, card } = size;
      const y = height * 0.655;
      cards.current.forEach((c, i) => { c!.style.transform = packed(i, inside.x, { count: TOOLS.length, width, y, card }); });
      drawEnvelope(back.current!, front.current!, {
        x: width / 2, y: y + card.h * 0.12, turn: 0, scale: 1 - 0.02 * Math.sin(clamp(press.x - 1, 0, 0.25) * 4 * Math.PI), seen: true, flap: 1 - shut.x, seal: press.x,
      });
    };
    const run = (now: number) => {
      const passed = Math.min((now - last) / 1000 || 0.016, 0.12);
      const parts = Math.ceil(passed / 0.009);
      last = now;
      let moving = false;
      for (let i = 0; i < parts; i++) {
        moving = false;
        for (const s of all) moving = step(s, passed / parts) || moving;
      }
      draw();
      frame = moving ? requestAnimationFrame(run) : 0;
    };
    const wake = () => {
      if (calm) for (const s of all) s.x = s.t;
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(run);
    };
    const measure = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      const letter = Math.min(width * 0.86, 540, height * 0.72);
      const w = letter * 0.54;
      size = { width, height, card: { w, h: w * 0.77 } };
      el.style.setProperty("--ew", `${letter}px`);
      el.style.setProperty("--eh", `${letter * 0.66}px`);
      el.style.setProperty("--fw", `${w}px`);
      draw();
      el.dataset.placed = "";
    };
    const cue = (ms: number, change: () => void) => cues.push(window.setTimeout(() => { change(); wake(); }, calm ? 0 : ms));

    const seen = new IntersectionObserver(([e]) => {
      cues.forEach(clearTimeout);
      cues = [];
      if (e.intersectionRatio > 0.62) {
        inside.t = 1;
        cue(620, () => { shut.t = 1; });
        cue(1050, () => { press.t = 1; });
      } else if (e.intersectionRatio < 0.5) {
        press.t = LIFTED;
        shut.t = 0;
        cue(180, () => { inside.t = 0; });
      }
      wake();
    }, { threshold: [0, 0.3, 0.5, 0.62, 0.8] });
    const sized = new ResizeObserver(measure);
    sized.observe(el);
    seen.observe(el);
    return () => {
      sized.disconnect();
      seen.disconnect();
      cues.forEach(clearTimeout);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section className="cls2" id="end" ref={box} aria-labelledby="end-title">
      <div className="tx">
        <h2 id="end-title">{t("Say what you meant to say.")}</h2>
        <a className="gbtn" href="/app.html#/send" onClick={onOpen}>{t("Open Dūta")}</a>
      </div>
      <div className="fkw" aria-hidden="true">
        {TOOLS.map((tool, i) => <div className="fk" key={tool.id} ref={(el) => { cards.current[i] = el; }} style={{ zIndex: 20 + i }}><Picture tool={tool} near={near} /></div>)}
      </div>
      <Envelope back={back} front={front} to={t("To someone who says it differently")} />
      <footer className="end2">
        <span className="dd">Dūta, <i lang="sa" style={{ fontStyle: "normal" }}>दूत</i>{t(", is Sanskrit for messenger.")}</span>
        <span><button type="button" onClick={onAgain}>{t("Open the letter again")}</button><a href="https://github.com/redcode333/Duta">{t("See the code")}</a></span>
      </footer>
    </section>
  );
}
