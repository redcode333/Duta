// The airmail envelope: a back with the open flap, and a front with the closed
// one, so that cards can stand between them. It arrives with its address to the
// reader and turns round once.
import type { ReactNode, RefObject } from "react";
import { clamp } from "./motion";

// x and y are its middle. flap: 0 closed, 1 open. seal: 1 pressed on, more while
// it is still coming. flip: 0 the address is seen, 1 the flap.
export type EnvelopePose = { x: number; y: number; turn: number; scale: number; seen: boolean; flap: number; seal: number; flip?: number };

export function envelopeStyles({ x, y, turn, scale, seen, flap, seal }: EnvelopePose) {
  const c = Math.cos(clamp(flap, 0, 1) * Math.PI);
  return {
    whole: {
      transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) rotate(${turn.toFixed(2)}deg) scale(${scale.toFixed(4)})`,
      opacity: seen ? "1.000" : "0.000", visibility: seen ? "visible" : "hidden",
    },
    flap: { transform: `scaleY(${Math.max(c, 0).toFixed(4)})`, visibility: c <= 0.004 || !seen ? "hidden" : "visible" },
    back: { transform: `scaleY(${Math.max(-c, 0).toFixed(4)})` },
    shade: { opacity: (0.55 * (1 + Math.min(c, 0))).toFixed(3) },
    seal: { transform: `scale(${seal.toFixed(3)})` },
  };
}

const set = (el: Element | null, styles: Record<string, string>) => { if (el) Object.assign((el as HTMLElement).style, styles); };
export function drawEnvelope(back: HTMLElement, front: HTMLElement, address: HTMLElement, pose: EnvelopePose) {
  const s = envelopeStyles(pose);
  const { flip = 1 } = pose;
  const round = (degrees: number) => (flip > 0.999 ? s.whole.transform : `${s.whole.transform} perspective(1500px) rotateY(${degrees.toFixed(2)}deg)`);
  const turned = { ...s.whole, transform: round((flip - 1) * 180), visibility: pose.seen && flip >= 0.5 ? "visible" : "hidden" };
  // It is darkest when it stands on its edge.
  const dusk = { opacity: (0.62 * Math.sin(clamp(flip, 0, 1) * Math.PI)).toFixed(3) };
  set(back, turned);
  set(front, turned);
  set(front.querySelector(".dusk"), dusk);
  set(address, { ...s.whole, transform: round(flip * 180), visibility: pose.seen && flip < 0.5 ? "visible" : "hidden" });
  set(address.querySelector(".dusk"), dusk);
  set(front.querySelector(".flp"), turned.visibility === "hidden" ? { visibility: "hidden" } : s.flap);
  set(back.querySelector(".flb"), s.back);
  set(back.querySelector(".fsh"), s.shade);
  set(front.querySelector(".sl"), { ...s.seal, visibility: turned.visibility, opacity: clamp(1 - pose.flap * 5, 0, 1).toFixed(2) });
}

const WAX = "M82.6,43.0 80.1,52.1 76.0,60.3 71.8,68.6 65.0,74.8 55.7,76.4 47.3,78.2 37.8,85.4 30.0,77.4 22.2,73.1 12.6,69.9 9.5,60.6 4.4,52.5 5.1,43.0 2.5,33.0 11.0,26.2 14.0,17.3 20.3,10.2 29.5,7.4 38.3,4.0 47.7,4.4 56.7,6.8 65.3,10.6 71.8,17.5 75.7,25.8 77.5,34.5Z";
const BIRD = "M3 30 L21 4 L39 30 Q21 23 3 30Z";
const Seal = () => (
  <svg className="seal" viewBox="0 0 86 86">
    <path d={WAX} fill="url(#wax)" />
    <circle cx="43" cy="43" r="27" fill="none" stroke="#7d2512" strokeWidth="2.4" opacity=".55" />
    <circle cx="43" cy="44" r="27" fill="none" stroke="#ffc2a6" strokeWidth="1.2" opacity=".5" />
    <g transform="translate(22 27)" fill="none" strokeLinejoin="round">
      <path d={BIRD} stroke="#7d2512" strokeWidth="3" opacity=".6" />
      <path d={BIRD} transform="translate(0 -1)" stroke="#ffd2bb" strokeWidth="1.6" opacity=".85" />
    </g>
    <ellipse cx="32" cy="26" rx="12" ry="6" fill="#fff" opacity=".22" transform="rotate(-30 32 26)" />
  </svg>
);
const Postmark = () => (
  <svg className="mark" viewBox="0 0 180 80" fill="none" stroke="#2a2226" strokeWidth="2">
    <circle cx="46" cy="40" r="30" /><circle cx="46" cy="40" r="22" strokeWidth="1.2" />
    {[22, 40, 58].map((y) => <path key={y} d={`M84 ${y}q11-8 22 0t22 0t22 0t22 0`} />)}
    <text x="46" y="43" textAnchor="middle" fontSize="9" fontWeight="600" fill="#2a2226" stroke="none">CHECKED</text>
  </svg>
);

export function Envelope({ back, front, address, words }: Record<"back" | "front" | "address", RefObject<HTMLDivElement | null>> & { words: ReactNode }) {
  return (
    <>
      <div className="ev bk" ref={back} aria-hidden="true">
        <div className="sh" />
        <div className="lin" />
        <div className="flb"><i /><b className="fsh" /></div>
      </div>
      <div className="ev ft" ref={front} aria-hidden="true">
        <div className="pk"><svg viewBox="0 0 540 356" preserveAspectRatio="none" fill="none"><path d="M0 356L270 207L540 356" stroke="rgba(110,70,50,.25)" strokeWidth="1.5" /></svg></div>
        <div className="flp"><i /></div>
        <div className="sl"><Seal /></div>
        <b className="dusk" />
      </div>
      <div className="ev ad" ref={address} aria-hidden="true">
        <div className="sh" />
        <div className="rim" />
        {words}
        <Postmark />
        <span className="stm"><img src="/art/st1.webp" alt="" /></span>
        <span className="via">PAR AVION · DŪTA</span>
        <b className="dusk" />
      </div>
    </>
  );
}

// The shapes and colours every envelope on the page shares.
export const Shapes = () => (
  <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
    <defs>
      <radialGradient id="wax" cx="38%" cy="32%" r="75%"><stop offset="0" stopColor="#ff9b78" /><stop offset=".5" stopColor="#d4502f" /><stop offset="1" stopColor="#8e2c18" /></radialGradient>
    </defs>
  </svg>
);
