// The glass envelope: a back with the open flap, and a front with the closed
// one, so that cards can stand between them. The approved design's drawing.
import type { RefObject } from "react";
import { clamp } from "./motion";

// x and y are its middle. flap: 0 closed, 1 open. seal: 1 pressed on, more while it is still coming.
export type EnvelopePose = { x: number; y: number; turn: number; scale: number; seen: boolean; flap: number; seal: number };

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
export function drawEnvelope(back: HTMLElement, front: HTMLElement, pose: EnvelopePose) {
  const s = envelopeStyles(pose);
  set(back, s.whole);
  set(front, s.whole);
  set(front.querySelector(".flp"), s.flap);
  set(back.querySelector(".flb"), s.back);
  set(back.querySelector(".fsh"), s.shade);
  set(front.querySelector(".seal"), s.seal);
}

const FLAP = "M16 221H524Q546 221 532 210L294 13Q270 -7 246 13L8 210Q-6 221 16 221Z";
const Drawing = ({ height, fill, children }: { height: number; fill?: "none"; children: React.ReactNode }) => (
  <svg viewBox={`0 0 540 ${height}`} preserveAspectRatio="none" fill={fill}>{children}</svg>
);

export function Envelope({ back, front, to }: { back: RefObject<HTMLDivElement | null>; front: RefObject<HTMLDivElement | null>; to: string }) {
  return (
    <>
      <div className="ev bk" ref={back} aria-hidden="true">
        <div className="sh" />
        <Drawing height={356}>
          <rect x="0" y="0" width="540" height="356" rx="26" fill="url(#bkp)" />
          <path d="M8 26Q8 8 26 8H514Q532 8 532 26V330Q532 348 514 348H26Q8 348 8 330Z" fill="url(#lin)" />
          <path d="M8 26Q8 8 26 8H514Q532 8 532 26V60H8Z" fill="rgba(60,20,50,.16)" />
        </Drawing>
        <div className="flb">
          <Drawing height={221}>
            <path d={FLAP} fill="url(#bkp)" />
            <path d="M34 221H506L286 33Q270 20 254 33Z" fill="url(#lin)" />
            <path className="fsh" d={FLAP} fill="#3a1f30" opacity="0" />
          </Drawing>
        </div>
      </div>
      <div className="ev ft" ref={front} aria-hidden="true">
        <div className="pk" />
        <Drawing height={356} fill="none">
          <path d="M3 12L253 201Q270 214 287 201L537 12" stroke="#fff" strokeWidth="2.5" />
          <path d="M4 14L253 204Q270 217 287 204L536 14" stroke="rgba(120,70,90,.2)" strokeWidth="1.5" />
          <path d="M8 344L212 176M532 344L328 176" stroke="rgba(120,70,90,.13)" strokeWidth="1.5" />
          <path d="M9 345L213 177M531 345L327 177" stroke="rgba(255,255,255,.7)" strokeWidth="1.5" />
          <path d="M1 12V330Q1 355 26 355H514Q539 355 539 330V12" stroke="rgba(255,255,255,.95)" strokeWidth="2" />
        </Drawing>
        <p className="adr">{to}</p>
        <div className="flp">
          <i />
          <Drawing height={221} fill="none">
            <path d="M16 1H524Q545 1 532 11L294 208Q270 227 246 208L8 11Q-5 1 16 1Z" stroke="#fff" strokeWidth="2.5" />
            <path d="M8 13L246 210Q270 229 294 210L532 13" stroke="rgba(110,60,80,.24)" strokeWidth="2" />
          </Drawing>
          <b className="seal">Dū</b>
        </div>
      </div>
    </>
  );
}

// The shapes and colours every envelope on the page shares.
export const Shapes = () => (
  <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
    <defs>
      <clipPath id="pkc" clipPathUnits="objectBoundingBox"><path d="M0 .03 Q0 0 .02 .015 L.47 .56 Q.5 .6 .53 .56 L.98 .015 Q1 0 1 .03 L1 .925 Q1 1 .95 1 L.05 1 Q0 1 0 .925Z" /></clipPath>
      <clipPath id="flc" clipPathUnits="objectBoundingBox"><path d="M.03 0 L.97 0 Q1.01 0 .985 .05 L.545 .94 Q.5 1.03 .455 .94 L.015 .05 Q-.01 0 .03 0Z" /></clipPath>
      <linearGradient id="lin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f6a68c" /><stop offset=".55" stopColor="#d98bb0" /><stop offset="1" stopColor="#9d8ae0" /></linearGradient>
      <linearGradient id="bkp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#f5e6e4" /></linearGradient>
    </defs>
  </svg>
);
