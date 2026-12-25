// A photographed place with a real phone in it. Whatever is given as the screen
// is laid onto the phone in the photo, and works there.
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

export type Place = "home" | "kitchen" | "site" | "venice" | "lobby";
const PLACES: Place[] = ["home", "venice", "site", "lobby", "kitchen"];

// Where the photo goes, so that it fills the screen and its phone stays whole.
function fit(width: number, height: number) {
  if (width <= 900) {
    const s = (width / 900) * 1.24;
    return { tall: true, s, x: (width - 900 * s) / 2 - 24 * s, y: -405 * s, phone: 0, high: 1150 * s };
  }
  const s = Math.min(Math.max(width / 1760, height / 1100), (height * 1.06) / 1000);
  const x = width - 1760 * s;
  return { tall: false, s, x, y: (height - 1100 * s) / 2, phone: x + 1040 * s, high: height };
}

export function Scene({ place, screen, beside, children }: { place: Place; screen: ReactNode; beside?: ReactNode; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  const [at, setAt] = useState(() => fit(innerWidth, innerHeight));
  // A photo is asked for when its tool is first opened, and kept.
  const [seen, setSeen] = useState<Place[]>([place]);
  if (!seen.includes(place)) setSeen([...seen, place]);
  useLayoutEffect(() => {
    const measure = () => setAt(fit(box.current!.clientWidth, Math.max(innerHeight, 700)));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box.current!);
    addEventListener("resize", measure);
    return () => { watch.disconnect(); removeEventListener("resize", measure); };
  }, []);
  const style = { "--ss": at.s, "--sx": `${at.x}px`, "--sy": `${at.y}px`, "--phone": `${at.phone}px`, "--high": `${at.high}px` } as React.CSSProperties;
  return (
    <section ref={box} className={at.tall ? "stage-tall theatre" : "theatre"} data-place={place} style={style}>
      <div className="view">
        <div className="photo-of">
          {PLACES.filter((p) => seen.includes(p)).map((p) => (
            <img key={p} className={p === place ? "on" : ""} src={`/art/scene-${p}${at.tall ? "-tall" : ""}.webp`} alt="" decoding="async" />
          ))}
          <div className="lit">
            <i className="island" aria-hidden="true" />
            <span className="clock" aria-hidden="true">9:41</span>
            {screen}
          </div>
        </div>
        {beside}
      </div>
      <div className="panel-of">{children}</div>
    </section>
  );
}
