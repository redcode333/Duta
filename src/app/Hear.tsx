// The card on the right: what the other person hears, and what the check saw.
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { GUESSED, openTime } from "../../convex/halfDay";
import { languageName, words, type Lang } from "../group/words";
import { WORDS } from "../phone/words";
import { heldBecause, type Check } from "../view";
import { proofOf, type Shown } from "./Example";
import { readable } from "./facts";
import { fill, SAY } from "./say";
import type { Person } from "./To";
import { Voice } from "./Voice";

function Head({ person, mine = "en", held }: { person: Person; mine?: Lang; held?: boolean }) {
  const say = SAY[mine];
  const line = person.name ? (held ? say.would : say.hears) : held ? say.wouldThey : say.hear;
  return <div className="hh"><b>{fill(line, { name: person.name })}</b><small>{languageName(person.code, mine)}</small></div>;
}

// Why it was held, in the sender's language. In English it is said more fully.
function reasons(checks: Check[], mine: Lang) {
  if (mine === "en") return heldBecause(checks);
  const { broke, unchecked } = WORDS[mine];
  return checks.filter((c) => !c.passed).map((c) =>
    c.notChecked ? unchecked : `${broke[c.rule as keyof typeof broke]}${c.rule === "negation" ? "" : `: ${readable(c.expected, mine)} → ${readable(c.found, mine)}`}`);
}

function Words({ person, text, shown = 99 }: { person: Person; text: string; shown?: number }) {
  return (
    <p className="big" lang={person.code} dir={person.code === "ar" ? "rtl" : "ltr"}>
      {text.split(" ").map((w, i) => <span key={i} className={i < shown ? "on" : ""}>{w} </span>)}
    </p>
  );
}

export function Proof({ proof, step = 3, mine = "en" }: { proof: ReturnType<typeof proofOf>; step?: number; mine?: Lang }) {
  return (
    <div className="proof">
      <p>{step > 0 && words(mine)("readsBack", { text: proof.back })}</p>
      <div className="chips">
        {proof.chips.map((c) => <span key={c.text} className={`${step > 1 ? "on" : ""}${c.kept ? "" : " no"}`}>{c.kept ? "✓" : "✕"} {c.text}</span>)}
      </div>
      <p className={proof.delivered ? "res" : "res no"}>{step > 2 && (mine === "en" ? proof.result : proof.delivered ? SAY[mine].checked : WORDS[mine].held)}</p>
    </div>
  );
}

export function HearExample({ person, shown }: { person: Person; shown: Shown }) {
  const { example } = shown;
  return (
    <section className="hear" aria-label="Example">
      <Head person={person} held={shown.proof === 3 && !example.delivered} />
      <Words person={person} text={example.translation} shown={shown.heard} />
      <Voice src={shown.proof === 3 ? example.voice : undefined} />
      <Proof proof={proofOf(example)} step={shown.proof} />
    </section>
  );
}

export function HearNothing({ person, mine }: { person: Person; mine: Lang }) {
  return (
    <section className="hear">
      <Head person={person} mine={mine} />
      <p className="big soft">{SAY[mine].soon}</p>
    </section>
  );
}

export function HearSent({ person, mine, code, id, onAnswer }: { person: Person; mine: Lang; code: string; id: Id<"messages">; onAnswer: (text: string) => void }) {
  const say = SAY[mine];
  const found = useQuery(api.demo.getMessage, { demoCode: code, messageId: id });
  const replies = useQuery(api.demo.getInbox, { demoCode: code, side: "a" });
  const message = found?.message;
  const render = found?.renders[0];
  // Nothing is shown before the check has decided.
  if (!found || !message || message.verdict === "pending") {
    return (
      <section className="hear" aria-live="polite">
        <Head person={person} mine={mine} />
        <p className="big soft">{found?.stageTimes.translated ? say.checking : say.translating}</p>
      </section>
    );
  }
  const delivered = message.verdict === "pass";
  const time = !delivered && found.checks.some((c) => c.note === GUESSED) ? openTime(message.transcript ?? "") : null;
  const why = found.checks.some((c) => !c.passed) ? reasons(found.checks, mine) : message.senderNote ? [mine === "en" ? message.senderNote : WORDS[mine].wrong] : [];
  const [reply] = replies ?? [];
  return (
    <section className="hear" aria-live="polite">
      <Head person={person} mine={mine} held={!delivered} />
      {message.audioInStorageId && message.transcript && <p className="said"><small>{say.said}</small> {message.transcript}</p>}
      {delivered && render?.videoUrl && <video className="clip" src={render.videoUrl} controls playsInline />}
      {render && <Words person={person} text={render.translation} />}
      {delivered && render && <Voice src={render.audioUrl} waiting={render.voiceError ? say.noVoice : say.voice} />}
      {delivered && message.wantsVideo && !render?.videoUrl && !render?.voiceError && (
        <p className="said"><small>
          {!render?.videoError ? say.video
            : mine === "en" && /^(This demo makes|No more videos today)/.test(render.videoError) ? render.videoError : say.noVideo}
        </small></p>
      )}
      {render ? <Proof proof={proofOf({ back: render.backTranslation, checks: found.checks, delivered, mine })} mine={mine} /> : <p className="res no">{WORDS[mine].held}</p>}
      {!delivered && why.map((line) => <p key={line} className="why">{line}</p>)}
      {time && (
        <div className="ask">
          <p>You said {time.said}. Morning or afternoon?</p>
          <button type="button" className="btn" onClick={() => onAnswer(time.am)}>Morning</button>
          <button type="button" className="btn" onClick={() => onAnswer(time.pm)}>Afternoon</button>
        </div>
      )}
      {delivered && person.name && <a className="more" href={`/phone.html?code=${code}`} target="_blank" rel="noopener">{fill(say.open, { name: person.name })}</a>}
      {reply && (
        <div className="reply">
          <small>{person.name ? fill(say.answered, { name: person.name }) : say.theyAnswered}</small>
          <p>{reply.text}</p>
          <Voice src={reply.audioUrl} />
        </div>
      )}
    </section>
  );
}
