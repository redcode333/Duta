// An opened tool. The card's own picture grows into the page while the rest
// blurs; Escape or the cross puts it back.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Mark } from "./icons";
import { CATEGORIES, Picture, UNCHANGED, type Place, type Tool } from "./catalogue";
import { useSay } from "./say";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// The stage's picture, moved so that it covers `from`.
function over(stage: HTMLElement, from: DOMRect) {
  const inner = stage.querySelector(".a")!.getBoundingClientRect();
  const outer = stage.getBoundingClientRect();
  const k = from.width / inner.width;
  return `translate(${from.left - outer.left - (inner.left - outer.left) * k}px,${from.top - outer.top - (inner.top - outer.top) * k}px) scale(${k})`;
}

function Page({ tools, at, start, stage, onShut, onPick, onUse }: {
  tools: Tool[];
  at: number;
  start: DOMRect;
  stage: React.RefObject<HTMLDivElement | null>;
  onShut: () => void;
  onPick: (at: number, from: DOMRect) => void;
  onUse: (place: Place) => void;
}) {
  const tool = tools[at];
  const t = useSay();
  const [changed, setChanged] = useState(UNCHANGED);
  const [sound, setSound] = useState(false);
  // The small pictures wait until the big one has landed.
  const [landed, setLanded] = useState(false);

  useLayoutEffect(() => {
    const fly = stage.current!.animate([{ transform: over(stage.current!, start) }, { transform: "none" }], {
      duration: calm() ? 1 : 620, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards",
    });
    const wait = setTimeout(() => setLanded(true), 700);
    return () => {
      clearTimeout(wait);
      fly.cancel();
    };
  }, [stage, start]);

  // The clip is a new element after each change, so its sound is set again.
  useEffect(() => {
    const clip = stage.current?.querySelector<HTMLMediaElement>("video,audio");
    if (!clip) return;
    clip.muted = !sound;
    if (!sound) return clip.localName === "audio" ? clip.pause() : undefined;
    const done = () => setSound(false);
    clip.addEventListener("ended", done);
    clip.currentTime = 0;
    clip.play().catch(done);
    return () => clip.removeEventListener("ended", done);
  }, [stage, sound, changed.option]);

  const others = Array.from({ length: Math.min(3, tools.length - 1) }, (_, n) => (at + n + 1) % tools.length);
  return (
    <div className="sw">
      <div className="shd">
        <span>{t(CATEGORIES[tool.category])} <small>{t("Example")}</small></span>
        <button type="button" className="cls glass" aria-label={t("Close")} autoFocus onClick={onShut}><Mark name="close" /></button>
      </div>
      <div className="frame glass" ref={stage}>
        {/* A change draws the picture afresh, so its parts come in again. */}
        <Picture key={`${changed.option}-${changed.broken}`} tool={tool} changed={changed} live />
      </div>
      <div className="inf">
        <h2 id="opened-tool">{t(tool.name)}</h2>
        <p>{t(tool.line)}</p>
        <div className="ctl">
          {tool.controls.map((c) =>
            c.kind === "options" ? (
              <div role="group" aria-label={t(c.label)} key={c.label}>
                <span className="lb2">{t(c.label)}</span>
                <div className="sg">
                  {c.options.map((name, i) => (
                    <button type="button" key={name} aria-pressed={i === changed.option} onClick={() => setChanged({ ...changed, option: i })}>{t(name)}</button>
                  ))}
                </div>
              </div>
            ) : c.kind === "break" ? (
              <button type="button" key={c.label} className="swt" role="switch" aria-checked={changed.broken} onClick={() => setChanged({ ...changed, broken: !changed.broken })}>
                <i />{t(c.label)}
              </button>
            ) : (
              <button type="button" key={c.label} className="swt" role="switch" aria-checked={sound} onClick={() => setSound(!sound)}><i />{t(c.label)}</button>
            ),
          )}
        </div>
        <button type="button" className="gbtn try" onClick={() => onUse(tool.place)}>{t("Use it now")}</button>
        <div className="rel">
          {others.map((j) => (
            <button type="button" className="glass" key={tools[j].id} onClick={(e) => onPick(j, e.currentTarget.querySelector(".a")!.getBoundingClientRect())}>
              <Picture tool={tools[j]} near={landed} /><span>{t(tools[j].name)}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="prf" aria-live="polite">
        {tool.saw(changed).map((box) => (
          <div key={box.label}><small>{t(box.label)}</small><p className={box.good === undefined ? "" : box.good ? "g" : "r"}>{typeof box.text === "string" ? t(box.text) : box.text}</p></div>
        ))}
      </div>
    </div>
  );
}

export function Opened({ tools, first, card, onFront, onClosed, onUse }: {
  tools: Tool[];
  first: number;
  // The card on the spiral for a tool: its picture is away while it is open.
  card: (at: number) => HTMLElement;
  onFront: (at: number) => void;
  onClosed: (at: number) => void;
  onUse: (place: Place) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const shutting = useRef(false);
  const [now, setNow] = useState(() => ({ at: first, start: card(first).querySelector(".a")!.getBoundingClientRect() }));

  useLayoutEffect(() => {
    const el = dialog.current!;
    if (!el.open) el.showModal();
    const page = document.documentElement;
    const before = page.style.overflow;
    page.style.overflow = "hidden";
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => el.classList.add("in")); });
    return () => {
      cancelAnimationFrame(frame);
      page.style.overflow = before;
    };
  }, []);

  useLayoutEffect(() => {
    const picture = card(now.at).querySelector<HTMLElement>(".a")!;
    picture.style.visibility = "hidden";
    return () => { picture.style.visibility = ""; };
  }, [card, now.at]);

  const shut = useCallback((then?: () => void) => {
    if (shutting.current) return;
    shutting.current = true;
    const el = dialog.current!;
    el.classList.remove("in");
    el.scrollTop = 0;
    const end = () => {
      el.close();
      onClosed(now.at);
      then?.();
    };
    if (then) return void setTimeout(end, 60);
    const to = over(stage.current!, card(now.at).querySelector(".a")!.getBoundingClientRect());
    void stage.current!
      .animate([{ transform: "none" }, { transform: to }], { duration: calm() ? 1 : 420, easing: "cubic-bezier(.4,0,.1,1)", fill: "both" })
      .finished.then(end, end);
  }, [card, now.at, onClosed]);

  return (
    <dialog ref={dialog} className="see" aria-labelledby="opened-tool" onCancel={(e) => { e.preventDefault(); shut(); }}>
      <Page
        key={now.at} tools={tools} at={now.at} start={now.start} stage={stage}
        onShut={() => shut()}
        onPick={(at, start) => {
          onFront(at);
          dialog.current!.scrollTop = 0;
          setNow({ at, start });
        }}
        onUse={(place) => shut(() => onUse(place))}
      />
    </dialog>
  );
}
