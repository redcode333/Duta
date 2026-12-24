// "Stop smiling and nodding." Five people, and what Dūta really made of a
// message to each and of their answer (scripts/siteExamples.ts).
import { useEffect, useRef, useState } from "react";
import { useSay } from "../tools/say";
import { talks } from "./examples.json";
import { useNear } from "./near";

// `kept` is what mattered, in the words the translation was read back in.
export const PEOPLE = [
  { name: "Mr Chen", who: "A supplier", speaks: "Speaks Chinese", scene: "venice", face: "chen", kept: "15, not 50" },
  { name: "Site crew", who: "The crew on site", speaks: "Speak Arabic", scene: "site", face: "crew", kept: "6 tomorrow, not at 7" },
  { name: "Rosa", who: "Your child’s nanny", speaks: "Speaks Tagalog", scene: "home", face: "rosa", kept: "don’t, 8" },
  { name: "Min-jun", who: "Tonight’s guest", speaks: "Speaks Korean", scene: "lobby", face: "minjun", kept: "7 to 10" },
  { name: "Luis", who: "The plumber at your door", speaks: "Speaks Spanish", scene: "kitchen", face: "luis", kept: "under, not behind" },
];

const Wave = () => (
  <span className="wv" aria-hidden="true">
    {Array.from({ length: 24 }, (_, i) => (
      <i key={i} style={{ "--h": `${(22 + Math.abs(Math.sin(i * 1.7) * 62 + Math.sin(i * 0.6) * 16)).toFixed(1)}%`, "--t": `-${((i * 0.37) % 1.1).toFixed(2)}s` } as React.CSSProperties} />
    ))}
  </span>
);

export function People() {
  const t = useSay();
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const near = useNear(box);

  // The phone stays in view at every width: its middle is at 1240,520 in the photo.
  useEffect(() => {
    const el = box.current!;
    const fit = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const narrow = w < 760;
      const s = narrow ? Math.max(w / 1000, 0.5) : Math.max(w / 1760, h / 1100);
      const x = (narrow ? w / 2 : Math.max(w * 0.72, 1240 * s - (1760 * s - w))) - 1240 * s;
      const y = (narrow ? h * 0.31 : h * 0.5) - 520 * s;
      el.style.setProperty("--ps", String(s));
      el.style.setProperty("--px", `${Math.min(0, Math.max(w - 1760 * s, x))}px`);
      el.style.setProperty("--py", `${Math.min(0, narrow ? y : Math.max(h - 1100 * s, y))}px`);
    };
    const sized = new ResizeObserver(fit);
    sized.observe(el);
    return () => sized.disconnect();
  }, []);

  return (
    <section className="sec" id="people" aria-labelledby="people-title">
      <h2 id="people-title">{t("Stop smiling and nodding.")}</h2>
      <p className="ld">{t("There is someone you only smile at, because neither of you has the words. Pick them.")}</p>
      <div className="ppl" ref={box}>
        {PEOPLE.map((p, i) => {
          const { language, sent, reply } = talks[i];
          const dir = language === "ar" ? "rtl" : undefined;
          return (
            <div key={p.name} className={i === at ? "plc2 on" : "plc2"} inert={i !== at}>
              <div className="im0">
                {near && <img className="pl" src={`/art/scene-${p.scene}.webp`} alt="" />}
                <div className="psc">
                  <i className="isl" />
                  <div className="hh">{near && <img src={`/art/face-${p.face}.webp`} alt="" />}<div><b>{p.name}</b><small>{t(p.speaks)}</small></div></div>
                  <p className="m1" lang="en">{sent.said}</p>
                  <p className="m2"><Wave /><span lang={language} dir={dir}>{sent.translation}</span></p>
                  <span className="ok" lang="en">✓ {p.kept}</span>
                  <p className="m3" lang="en">{reply.translation}<small lang={language} dir={dir}>{reply.said}</small></p>
                </div>
              </div>
            </div>
          );
        })}
        <div className="who glass" role="group" aria-label={t("Pick someone")}>
          {PEOPLE.map((p, i) => (
            <button type="button" key={p.name} aria-pressed={i === at} onClick={() => setAt(i)}>
              {near ? <img src={`/art/face-${p.face}.webp`} alt="" /> : <i className="noface" />}<span>{t(p.who)}<small>{t(p.speaks)}</small></span>
            </button>
          ))}
        </div>
      </div>
      <p className="real">{t("The people are examples. The messages are real results, saved from this site on 24 December 2026.")}</p>
    </section>
  );
}
