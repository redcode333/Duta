// The glass bar at the bottom: kinds of tool, back and forward, stop, and views.
import { useLayoutEffect, useRef, type RefObject } from "react";
import { Mark } from "./icons";
import { CATEGORIES, type Tool } from "./catalogue";

export type View = 0 | 1 | 2;
const VIEWS = [["Spiral", "spiral"], ["Row", "row"], ["All at once", "grid"]] as const;

export function Dock({ tools, front, category, view, turning, bar, width, onStep, onCategory, onView, onStop }: {
  tools: Tool[];
  front: number;
  category: number;
  view: View;
  turning: boolean;
  bar: RefObject<HTMLDivElement | null>;
  width: number;
  onStep: (by: 1 | -1) => void;
  onCategory: (category: number) => void;
  onView: (view: View) => void;
  onStop: () => void;
}) {
  const pill = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const tab = bar.current?.querySelector<HTMLElement>(`[data-category="${category}"]`);
    if (!tab || !pill.current) return;
    pill.current.style.width = `${tab.offsetWidth}px`;
    pill.current.style.transform = `translateX(${tab.offsetLeft}px)`;
  }, [bar, category, width]);
  return (
    <div ref={bar} className="dock glass">
      <i className="pl" ref={pill} />
      {CATEGORIES.map((name, c) => tools.some((t) => t.category === c) && (
        <button type="button" key={name} data-category={c} aria-pressed={c === category} onClick={() => onCategory(c)}>{name}</button>
      ))}
      <hr />
      <button type="button" className="ib nv" aria-label="Previous tool" onClick={() => onStep(-1)}><Mark name="left" /></button>
      <span className="ct">{front + 1} / {tools.length}</span>
      <button type="button" className="ib nv" aria-label="Next tool" onClick={() => onStep(1)}><Mark name="right" /></button>
      {turning && <button type="button" className="ib nv ps" aria-label="Stop turning by itself" onClick={onStop}><Mark name="pause" /></button>}
      <hr />
      {VIEWS.map(([name, mark], v) => (
        <button type="button" key={name} className={v === 1 ? "ib vw rw" : "ib vw"} aria-label={name} aria-pressed={v === view} onClick={() => onView(v as View)}>
          <Mark name={mark} />
        </button>
      ))}
    </div>
  );
}
