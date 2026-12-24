// The glass panel beside the cards: what the front tool does.
import { useEffect, useState, type RefObject } from "react";
import { Tick } from "./icons";
import { CATEGORIES, type Tool } from "./catalogue";

export function Side({ tools, front, panel, onOpen }: { tools: Tool[]; front: number; panel: RefObject<HTMLElement | null>; onOpen: () => void }) {
  // The words leave, change, and come back.
  const [shown, setShown] = useState(front);
  useEffect(() => {
    const change = setTimeout(() => setShown(front), 140);
    return () => clearTimeout(change);
  }, [front]);
  const out = shown === front ? "swap" : "swap out";
  const tool = tools[shown];
  return (
    <aside
      ref={panel} className="side glass"
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--mx", `${e.clientX - box.left}px`);
        e.currentTarget.style.setProperty("--my", `${e.clientY - box.top}px`);
      }}
    >
      <div className="top"><span className="cat">{CATEGORIES[tool.category]}</span><span className="no">{shown + 1} of {tools.length}</span></div>
      <h2 className={out}>{tool.name}</h2>
      <p className={`${out} ln`}>{tool.line}</p>
      <ul className={`ft ${out}`}>{tool.facts.map((fact) => <li key={fact}><Tick />{fact}</li>)}</ul>
      <button type="button" className="gbtn" aria-label={`Open ${tools[front].name}`} onClick={onOpen}>Open</button>
    </aside>
  );
}
