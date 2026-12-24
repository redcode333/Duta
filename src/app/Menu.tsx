// The menu opens out of its own button. Radix Dialog keeps the focus inside,
// closes on Escape and gives the focus back.
import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useRef, useState } from "react";
import { Picture, TOOLS, type Tool } from "../tools/catalogue";

const SMALL: Record<Tool["id"], string> = {
  send: "Rosa hears it in Tagalog.", group: "Each person in their own language.", talk: "Type it, and your photo says it.",
};
const ITEMS = (["send", "group", "talk"] as const).map((id) => TOOLS.find((t) => t.id === id)!);
const TURN_MS = 2600;

const Pill = () => (
  <><span className="lb"><span>Menu</span><span>Close</span></span><span className="x"><i /><i /></span></>
);

export function Menu({ open, onOpen, now, onGo }: { open: boolean; onOpen: (open: boolean) => void; now: Tool["id"]; onGo: (to: Tool["id"] | "tools") => void }) {
  const [at, setAt] = useState(0);
  const [resting, setResting] = useState(true);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => { if (open) setAt(ITEMS.findIndex((t) => t.id === now)); }, [open, now]);
  useEffect(() => {
    if (!open || !resting || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const turn = setInterval(() => setAt((i) => (i + 1) % ITEMS.length), TURN_MS);
    return () => clearInterval(turn);
  }, [open, resting]);
  const go = (to: Tool["id"] | "tools") => { onOpen(false); onGo(to); };

  return (
    <Dialog.Root open={open} onOpenChange={onOpen}>
      <nav className="menu" aria-label="Main">
        <Dialog.Trigger className="pill" aria-label="Menu"><Pill /></Dialog.Trigger>
      </nav>
      <Dialog.Portal>
        <Dialog.Overlay className="veil" />
        <Dialog.Content
          className="menu open" aria-describedby={undefined}
          onKeyDown={(e) => {
            if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
            e.preventDefault();
            const from = items.current.indexOf(document.activeElement as HTMLButtonElement);
            const next = from < 0 ? (e.key === "ArrowDown" ? 0 : ITEMS.length - 1) : (from + (e.key === "ArrowDown" ? 1 : -1) + ITEMS.length) % ITEMS.length;
            items.current[next]?.focus();
          }}
        >
          <Dialog.Title className="hide">Menu</Dialog.Title>
          <Dialog.Close className="pill" aria-label="Close menu"><Pill /></Dialog.Close>
          <div className="panel">
            <div className="list">
              {ITEMS.map((tool, i) => (
                <button
                  type="button" key={tool.id} ref={(el) => { items.current[i] = el; }} className={i === at ? "it on" : "it"} style={{ "--d": `${0.06 + i * 0.05}s` } as React.CSSProperties}
                  onMouseEnter={() => { setResting(false); setAt(i); }} onMouseLeave={() => setResting(true)}
                  onFocus={() => { setResting(false); setAt(i); }} onBlur={() => setResting(true)}
                  onClick={() => go(tool.id)}
                >
                  <span className="dt thumb" aria-hidden="true"><Picture tool={tool} /></span>
                  <span><b>{tool.name}</b><small>{SMALL[tool.id]}</small></span>
                </button>
              ))}
              <div className="foot">
                <button type="button" onClick={() => go("tools")}>Everything Dūta can do</button>
                <a href="/try.html">Use WhatsApp</a>
              </div>
            </div>
            <div className="stage dt" aria-hidden="true">
              {ITEMS.map((tool, i) => <div key={tool.id} className={i === at ? "on" : ""}><Picture tool={tool} live={open && i === at} /></div>)}
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
