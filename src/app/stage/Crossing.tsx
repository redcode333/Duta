// The way across, as it really happens: a paper bird carries the message from
// one stop to the next, each lit when the server says it was reached.
import { useState } from "react";
import { words, type Lang } from "../../group/words";
import { WORDS } from "../../phone/words";
import { heldBecause, type Check } from "../../shared/view";
import { chips, held, readable } from "../facts";
import { fill, SAY } from "../say";

export type Way = {
  // A real message kept from another day, shown until one is sent.
  kept?: boolean;
  state: "ready" | "going" | "through" | "held";
  times?: Record<string, number>;
  spoken?: boolean;
  back?: string;
  checks?: Check[];
  // It was in their language already: nothing was translated, so nothing was checked.
  asSaid?: string;
  // Said under the result, such as the day a saved run is from.
  note?: string;
};

const STOPS = [
  { key: "transcribed", name: "nHeard", by: "AssemblyAI" },
  { key: "translated", name: "nTranslated", by: "Hedra" },
  { key: "backTranslated", name: "nBack", by: "Hedra" },
  { key: "checked", name: "nChecked", by: "Convex" },
] as const;

function reasons(checks: Check[], mine: Lang) {
  if (mine === "en") return heldBecause(checks);
  const { broke, unchecked } = WORDS[mine];
  return checks.filter((c) => !c.passed).map((c) =>
    c.notChecked ? unchecked : `${broke[c.rule as keyof typeof broke]}${c.rule === "negation" ? "" : `: ${readable(c.expected, mine)} → ${readable(c.found, mine)}`}`);
}

export function Crossing({ way, mine, name }: { way: Way; mine: Lang; name: string }) {
  const say = SAY[mine];
  // Every message sets off from the beginning, not from where the last one ended.
  const [flight, setFlight] = useState({ n: 0, state: way.state });
  if (flight.state !== way.state) setFlight({ n: flight.n + (way.state === "going" ? 1 : 0), state: way.state });
  const times = way.times ?? {};
  const began = times.received;
  const when = (key: string) => (key === "checked" ? (times.textDelivered ?? times.checkFailed) : times[key]);
  const stops = STOPS.filter((s) => s.key !== "transcribed" || way.spoken);
  const over = way.state === "through" || way.state === "held";
  const reached = way.state === "ready" ? -1 : over ? stops.length - 1 : stops.reduce((last, s, i) => (s.key !== "checked" && when(s.key) ? i : last), -1);
  // The last place is the other phone. A held message stays at the check.
  const place = way.state === "ready" ? 0 : (way.state === "through" ? stops.length + 1 : reached + 1 + (over ? 0 : 0.5)) / (stops.length + 1);
  const why = way.state === "held" ? reasons(way.checks ?? [], mine) : [];
  return (
    <div className="across" data-state={way.state} style={{ "--at": place } as React.CSSProperties}>
      <div className="road">
        <i className="line" /><i key={`line ${flight.n}`} className="line done" />
        <span key={`bird ${flight.n}`} className="bird-of" aria-hidden="true"><i /></span>
        <ol style={{ "--n": stops.length + 1 } as React.CSSProperties}>
          {stops.map((s, i) => {
            const at = when(s.key);
            return (
              <li key={s.key} className={i <= reached ? (way.state === "held" && s.key === "checked" ? "no" : "on") : ""}>
                <b>{say[s.name]}</b>
                <small>{at && began ? `${((at - began) / 1000).toFixed(1)} s, ` : ""}{s.by}</small>
              </li>
            );
          })}
          <li className={way.state === "through" ? "on" : ""}><b>{way.state === "held" ? "" : say.nArrived}</b><small>{way.state === "held" ? "" : name}</small></li>
        </ol>
      </div>
      <div className="found" aria-live="polite">
        {way.state === "going" && <p className="wait">{when("translated") ? say.checking : say.translating}</p>}
        {over && (
          <>
            {way.back && !way.asSaid && <p className="back">{words(mine)("readsBack", { text: way.back })}</p>}
            <p className="verdict">
              <strong>{way.state === "through" ? (way.asSaid ?? say.checked) : mine === "en" ? held(way.checks ?? []) : WORDS[mine].held}</strong>
              {chips(way.checks ?? [], mine, !way.kept).map((c) => <span key={c.text} className={c.kept ? "" : "no"}>{c.kept ? "✓" : "✕"} {c.text}</span>)}
            </p>
            {why.length > 0 && chips(way.checks ?? [], mine, !way.kept).length === 0 && why.map((line) => <p key={line} className="why">{line}</p>)}
            {way.note && <p className="wait">{way.note}</p>}
          </>
        )}
      </div>
    </div>
  );
}

export const theirName = (name: string, mine: Lang) => (name ? fill(SAY[mine].hears, { name }) : SAY[mine].hear);
