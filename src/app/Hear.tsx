// The card on the right: what the other person hears, and what the check saw.
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { GUESSED, openTime } from "../../convex/halfDay";
import { heldBecause } from "../view";
import { proofOf, type Shown } from "./Example";
import type { PEOPLE } from "./To";
import { Voice } from "./Voice";

type Person = (typeof PEOPLE)[number];

const Head = ({ person, held }: { person: Person; held?: boolean }) => (
  <div className="hh"><b>{held ? `What ${person.name} would have heard` : `What ${person.name} hears`}</b><small>{person.speaks}</small></div>
);

function Words({ person, text, shown = 99 }: { person: Person; text: string; shown?: number }) {
  return (
    <p className="big" lang={person.code} dir={person.code === "ar" ? "rtl" : undefined}>
      {text.split(" ").map((w, i) => <span key={i} className={i < shown ? "on" : ""}>{w} </span>)}
    </p>
  );
}

function Proof({ proof, step = 3 }: { proof: ReturnType<typeof proofOf>; step?: number }) {
  return (
    <div className="proof">
      <p>{step > 0 && `Read back: “${proof.back}”`}</p>
      <div className="chips">
        {proof.chips.map((c) => <span key={c.text} className={`${step > 1 ? "on" : ""}${c.kept ? "" : " no"}`}>{c.kept ? "✓" : "✕"} {c.text}</span>)}
      </div>
      <p className={proof.delivered ? "res" : "res no"}>{step > 2 && proof.result}</p>
    </div>
  );
}

export function HearExample({ person, shown }: { person: Person; shown: Shown }) {
  const { example } = shown;
  return (
    <section className="hear" aria-label="Example">
      <Head person={person} />
      <Words person={person} text={example.translation} shown={shown.heard} />
      <Voice src={shown.proof === 3 ? example.voice : undefined} />
      <Proof proof={proofOf(example)} step={shown.proof} />
    </section>
  );
}

export function HearNothing({ person }: { person: Person }) {
  return (
    <section className="hear">
      <Head person={person} />
      <p className="big soft">It appears here once the meaning is checked.</p>
    </section>
  );
}

export function HearSent({ person, code, id, onAnswer }: { person: Person; code: string; id: Id<"messages">; onAnswer: (text: string) => void }) {
  const found = useQuery(api.demo.getMessage, { demoCode: code, messageId: id });
  const replies = useQuery(api.demo.getInbox, { demoCode: code, side: "a" });
  const message = found?.message;
  const render = found?.renders[0];
  // Nothing is shown before the check has decided.
  if (!found || !message || message.verdict === "pending") {
    return (
      <section className="hear" aria-live="polite">
        <Head person={person} />
        <p className="big soft">{found?.stageTimes.translated ? "Checking the meaning…" : "Translating…"}</p>
      </section>
    );
  }
  const delivered = message.verdict === "pass";
  const time = !delivered && found.checks.some((c) => c.note === GUESSED) ? openTime(message.transcript ?? "") : null;
  const why = found.checks.some((c) => !c.passed) ? heldBecause(found.checks) : message.senderNote ? [message.senderNote] : [];
  const [reply] = replies ?? [];
  return (
    <section className="hear" aria-live="polite">
      <Head person={person} held={!delivered} />
      {message.audioInStorageId && message.transcript && <p className="said"><small>You said</small> {message.transcript}</p>}
      {delivered && render?.videoUrl && <video className="clip" src={render.videoUrl} controls playsInline />}
      {render && <Words person={person} text={render.translation} />}
      {delivered && render && <Voice src={render.audioUrl} waiting={render.voiceError ? "No voice this time. The words arrived." : "Making the voice…"} />}
      {delivered && message.wantsVideo && !render?.videoUrl && !render?.voiceError && (
        <p className="said"><small>
          {!render?.videoError ? "Making the video. The words and voice did not wait for it."
            : /^(This demo makes|No more videos today)/.test(render.videoError) ? render.videoError : "No video this time. The words and voice still arrived."}
        </small></p>
      )}
      {render ? <Proof proof={proofOf({ back: render.backTranslation, checks: found.checks, delivered })} /> : <p className="res no">Not sent.</p>}
      {!delivered && why.map((line) => <p key={line} className="why">{line}</p>)}
      {time && (
        <div className="ask">
          <p>You said {time.said}. Morning or afternoon?</p>
          <button type="button" className="btn" onClick={() => onAnswer(time.am)}>Morning</button>
          <button type="button" className="btn" onClick={() => onAnswer(time.pm)}>Afternoon</button>
        </div>
      )}
      {delivered && <a className="more" href={`/phone.html?code=${code}`} target="_blank" rel="noopener">Open {person.name}’s phone and answer</a>}
      {reply && (
        <div className="reply">
          <small>{person.name} answered</small>
          <p>{reply.text}</p>
          <Voice src={reply.audioUrl} />
        </div>
      )}
    </section>
  );
}
