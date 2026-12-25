// The menu opens out of its own button. Radix Dialog keeps the focus inside,
// closes on Escape and gives the focus back.
import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Picture, TOOLS, type Place } from "../tools/catalogue";
import { useSay } from "../tools/say";
import { FILM } from "../shared/film";
import "./frame.css";

const SMALL: Record<Place, string> = {
  send: "Rosa hears it in Tagalog.", group: "Each person in their own language.", talk: "Type it, and your photo says it.", chats: "Your own chats, no new app.",
};
const ITEMS = (["send", "chats", "group", "talk"] as const).map((id) => TOOLS.find((t) => t.id === id)!);
const TURN_MS = 2600;

const Pill = () => {
  const t = useSay();
  return <><span className="lb"><span>{t("Menu")}</span><span>{t("Close")}</span></span><span className="x"><i /><i /></span></>;
};

export function Menu({ open, onOpen, now, onGo, children }: {
  open: boolean;
  onOpen: (open: boolean) => void;
  now?: Place;
  onGo: (to: Place | "tools" | "check") => void;
  // Shown at the bottom of the list.
  children?: ReactNode;
}) {
  const t = useSay();
  const [at, setAt] = useState(0);
  const [resting, setResting] = useState(true);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => { if (open) setAt(Math.max(0, ITEMS.findIndex((tool) => tool.place === now))); }, [open, now]);
  useEffect(() => {
    if (!open || !resting || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const turn = setInterval(() => setAt((i) => (i + 1) % ITEMS.length), TURN_MS);
    return () => clearInterval(turn);
  }, [open, resting]);
  const go = (to: Place | "tools" | "check") => { onOpen(false); onGo(to); };

  return (
    <Dialog.Root open={open} onOpenChange={onOpen}>
      <nav className="menu" aria-label="Main">
        <Dialog.Trigger className="pill" aria-label={t("Menu")}><Pill /></Dialog.Trigger>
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
          <Dialog.Title className="hide">{t("Menu")}</Dialog.Title>
          <Dialog.Close className="pill" aria-label={t("Close")}><Pill /></Dialog.Close>
          <div className="panel">
            <div className="list">
              {ITEMS.map((tool, i) => (
                <button
                  type="button" key={tool.id} ref={(el) => { items.current[i] = el; }} className={i === at ? "it on" : "it"} style={{ "--d": `${0.06 + i * 0.05}s` } as React.CSSProperties}
                  onMouseEnter={() => { setResting(false); setAt(i); }} onMouseLeave={() => setResting(true)}
                  onFocus={() => { setResting(false); setAt(i); }} onBlur={() => setResting(true)}
                  onClick={() => go(tool.place)}
                >
                  <span className="dt thumb" aria-hidden="true"><Picture tool={tool} /></span>
                  <span><b>{t(tool.id === "send" ? "Send a message" : tool.id === "chats" ? "WhatsApp and iMessage" : tool.name)}</b><small>{t(SMALL[tool.place])}</small></span>
                </button>
              ))}
              <div className="foot">
                <button type="button" onClick={() => go("check")}>{t("Catch a wrong word")}</button>
                <button type="button" onClick={() => go("tools")}>{t("Everything Dūta can do")}</button>
                <a href={FILM} target="_blank" rel="noopener">{t("Watch the demo")}</a>
                {children}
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
