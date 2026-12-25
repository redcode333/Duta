// One other person: talking to them, a photo that talks to them, and mistakes
// that must not reach them. All three share one conversation and one phone.
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { openTime, GUESSED } from "../../../convex/meaning/halfDay";
import { Qr } from "../../group/ui";
import { languageName, refusal, words, type Lang } from "../../group/words";
import { WORDS } from "../../phone/words";
import { MAX_PHOTO_BYTES, PHOTO_TYPES, plainError, useHold, useSender, type Letter } from "../../shared/talk";
import { exampleFor } from "../examples";
import { Icon } from "../icons";
import { fill, SAY } from "../say";
import { Speak, type Pair as Languages } from "../Speak";
import { Voice } from "../Voice";
import { Crossing, theirName, type Way } from "./Crossing";

export type Person = { letter: Letter | "someone"; name: string; code: Lang; face?: string };
const KNOWN: Person[] = [
  { letter: "nanny", name: "Rosa", code: "tl", face: "/art/face-rosa.webp" },
  { letter: "client", name: "Lucía", code: "es", face: "/art/face-claire.webp" },
  { letter: "crew", name: "Omar", code: "ar", face: "/art/face-crew.webp" },
];
// Three languages have a sample person. In the others it is someone you know.
export const personFor = (theirs: Lang): Person => KNOWN.find((p) => p.code === theirs) ?? { letter: "someone", name: "", code: theirs };

const DAY = new Intl.DateTimeFormat("en", { day: "numeric", month: "long", timeZone: "UTC" });
export const savedOn = (on?: string | null) => (on ? `A saved run from ${DAY.format(new Date(on))}. A live one was not possible just now.` : undefined);
// The refusals that only a new day ends. A ready-made message still has something to show.
export const spent = (problem?: string) => /demo budget/i.test(problem ?? "");
export const said = (failure: unknown) => (failure instanceof ConvexError ? String(failure.data) : plainError(failure));

const MISTAKES = [
  { step: "hour", name: "Change the hour", text: "Please don’t wake him after eight." },
  { step: "break", name: "Swap the numbers", text: "Give him one tablet, not two." },
  { step: "not", name: "Lose the “not”", text: "Don’t open the back door after ten." },
] as const;
const FIRST = { talk: "Please don’t wake him after eight.", photo: "I will arrive on Monday." };

// Set when the ready-made message waits for the languages to change.
let readyNext = false;

export type Kind = "talk" | "photo" | "catch";

function useSent(code?: string) {
  const [id, setId] = useState<Id<"messages">>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const found = useQuery(api.demo.getMessage, code && id ? { demoCode: code, messageId: id } : "skip");
  const post = async (work: () => Promise<Id<"messages">>) => {
    // The last result goes first, so a refusal never stands above it.
    setId(undefined);
    setBusy(true);
    setError(undefined);
    try {
      setId(await work());
    } catch (failure) {
      setError(said(failure));
    }
    setBusy(false);
  };
  const clear = () => { setId(undefined); setError(undefined); };
  return { id, busy, error, setError, clear, found, post };
}

type Props = { kind: Kind; title: string; line: string; pair: Languages; choose: (p: Partial<Languages>) => void; person: Person; code?: string; closed?: string; onLive: () => void };

export function PairTool({ kind, title, line, pair, choose, person, code, closed, onLive }: Props) {
  const mine = kind === "catch" ? "en" : pair.mine;
  const say = SAY[mine];
  const t = words(mine);
  const sender = useSender(code, "a");
  const run = useMutation(api.show.run);
  const { id, busy, error, setError, clear, found, post } = useSent(code);
  const first = kind === "catch" ? "" : mine === "en" ? FIRST[kind] : "";
  const [text, setText] = useState(first);
  const [mistake, setMistake] = useState<(typeof MISTAKES)[number]>(MISTAKES[0]);
  const [photo, setPhoto] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const [sample, setSample] = useState(false);
  const [consent, setConsent] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  // No tick, no video: an unticked photo never leaves this device.
  const ticked = kind === "photo" && consent ? photo : undefined;
  const ready = Boolean(code) && !busy;

  const go = (work: () => Promise<Id<"messages">>) => { onLive(); void post(work); };
  const send = () => {
    if (kind === "catch") return go(() => run({ demoCode: code!, step: mistake.step }));
    if (kind === "talk" && text === FIRST.talk) return go(() => run({ demoCode: code!, step: "send" }));
    return go(() => sender.text(text, ticked));
  };
  const talk = useHold(
    (blob) => go(() => sender.audio(blob, ticked)),
    useCallback((why) => setError(WORDS[mine][why === "short" ? "short" : "mic"]), [mine, setError]),
  );

  function take(picked: File | undefined, made = false) {
    if (!picked) return;
    const fits = PHOTO_TYPES.includes(picked.type) && picked.size <= MAX_PHOTO_BYTES;
    setError(fits ? undefined : say.bad);
    setPhoto(fits ? picked : undefined);
    setPreview((old) => { if (old) URL.revokeObjectURL(old); return fits ? URL.createObjectURL(picked) : undefined; });
    setSample(made);
    // The sample is nobody: there is no one to ask.
    setConsent(made);
  }

  const message = found?.message;
  const [render] = found?.renders ?? [];
  const verdict = message?.verdict;
  const failedOnly = found?.checks.filter((c) => !c.passed) ?? [];
  const example = !id && !busy && kind === "talk" && text === first ? exampleFor(pair.mine, person.letter) : undefined;
  const way: Way = !id && !busy
    ? { state: example ? "through" : "ready", back: example?.back, checks: example?.checks, note: example && "An example. Send your own to see it happen." }
    : {
      state: !found || !verdict || verdict === "pending" ? "going" : verdict === "pass" ? "through" : "held",
      times: found?.stageTimes, spoken: Boolean(message?.audioInStorageId), back: render?.backTranslation, checks: found?.checks,
      note: savedOn(message?.recordedOn),
    };
  const time = verdict === "fail" && failedOnly.some((c) => c.note === GUESSED) ? openTime(message?.transcript ?? "") : null;
  const problem = error ?? closed;
  const stuck = spent(problem) || (message?.stage === "failed" && !found?.checks.length);
  // Its saved run is from English to Tagalog, so any other pair changes first.
  const playReady = () => {
    if (mine !== "en" || person.code !== "tl") {
      readyNext = true;
      return choose({ mine: "en", theirs: "tl" });
    }
    setText(FIRST.talk);
    go(() => run({ demoCode: code!, step: "send", recorded: true }));
  };
  useEffect(() => {
    if (!readyNext || !code || kind === "catch" || mine !== "en" || person.code !== "tl") return;
    // After the page has taken in the new pair.
    const soon = setTimeout(() => { readyNext = false; playReady(); });
    return () => clearTimeout(soon);
  });
  const waiting = verdict === "pass" && message?.wantsVideo && !render?.videoUrl;

  return (
    <div className="tool" lang={mine} dir={mine === "ar" ? "rtl" : undefined}>
      <h1 lang="en" dir="ltr">{title}</h1>
      <p className="sub" lang="en" dir="ltr">{line}</p>
      <form className="desk" onSubmit={(e) => { e.preventDefault(); if (ready && (kind === "catch" || text.trim())) send(); }}>
        {kind === "catch" ? (
          <div className="wrongs" role="radiogroup" aria-label="The mistake to make">
            {MISTAKES.map((m) => <button type="button" role="radio" key={m.step} aria-checked={m === mistake} disabled={busy} onClick={() => { setMistake(m); clear(); }}>{m.name}</button>)}
          </div>
        ) : (
          <div className="tongues">
            <Speak label={say.speak} value={pair.mine} onChange={(l) => choose({ mine: l })} />
            <i aria-hidden="true">{mine === "ar" ? "←" : "→"}</i>
            <Speak label={say.they} value={pair.theirs} onChange={(l) => choose({ theirs: l })} />
          </div>
        )}
        <div className="write">
          {kind === "photo" && (
            <button type="button" className="portrait" aria-label={say.choose} onClick={() => file.current!.click()}>
              {preview ? <img src={preview} alt="" /> : <><Icon name="photo" size={26} /><small>{say.choose}</small></>}
            </button>
          )}
          {kind === "catch" ? <p className="words">{mistake.text}</p> : (
            <textarea
              className="words" aria-label={t("yourMessage")} placeholder={t("write", { language: languageName(mine, mine) })} spellCheck={false} maxLength={1000}
              value={text} onChange={(e) => setText(e.target.value)}
            />
          )}
        </div>
        {kind === "photo" && (
          <div className="under">
            {photo && !sample && <label className="tick"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{say.mine}</label>}
            {photo && !sample && <small>{consent ? say.will : say.wont} {say.day}</small>}
            {sample && <small>A sample face, made by AI. {say.will}</small>}
            {!photo && (
              <button type="button" className="text" lang="en" onClick={() => void fetch("/art/tool-photo.webp").then((r) => r.blob()).then((b) => take(new File([b], "sample.webp", { type: "image/webp" }), true)).catch(plainError)}>
                No photo here? Use a sample face
              </button>
            )}
          </div>
        )}
        <div className="acts">
          {kind !== "catch" && (
            <button type="button" className="hold" data-recording={talk.recording} disabled={!ready} {...talk.button}>
              <Icon name="mic" />{talk.recording ? say.letGo : t("holdToTalk")}
            </button>
          )}
          <button className="send" disabled={!ready || (kind !== "catch" && !text.trim())}>{kind === "catch" ? "Send it with the mistake" : <>{t("send")}<Icon name="up" size={20} /></>}</button>
          <input ref={file} type="file" hidden accept={PHOTO_TYPES.join(",")} onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        {problem && <p className="problem" role="alert">{refusal(problem, mine)}</p>}
        {stuck && kind !== "catch" && <button type="button" className="btn" disabled={busy} onClick={playReady}>{say.ready}</button>}
        <Crossing way={way} mine={mine} name={person.name || languageName(person.code, mine)} />
        {time && (
          <div className="ask">
            <p>You said {time.said}. Morning or afternoon?</p>
            <button type="button" className="btn" onClick={() => { setText(time.am); go(() => sender.text(time.am, ticked)); }}>Morning</button>
            <button type="button" className="btn" onClick={() => { setText(time.pm); go(() => sender.text(time.pm, ticked)); }}>Afternoon</button>
          </div>
        )}
        {waiting && <p className="wait">{render?.videoError ? say.noVideo : say.video}</p>}
        {kind === "catch" && verdict === "fail" && <p className="wait">Look at the phone. Nothing new arrived.</p>}
      </form>
      {kind !== "catch" && <Answer code={code} mine={pair.mine} person={person} fresh={kind === "photo"} />}
    </div>
  );
}

// What came back from the other phone. fresh: only what came while this tool is
// open, not the answer to something said in another.
function Answer({ code, mine, person, fresh }: { code?: string; mine: Lang; person: Person; fresh: boolean }) {
  const replies = useQuery(api.demo.getInbox, code ? { demoCode: code, side: "a" } : "skip");
  const before = useRef<number>(undefined);
  if (replies && before.current === undefined) before.current = replies.length;
  const reply = replies?.[0];
  if (!reply || (fresh && replies.length <= before.current!)) return null;
  const say = SAY[mine];
  return (
    <aside className="came" key={reply.messageId} aria-live="polite">
      <div>
        <small>{person.name ? fill(say.answered, { name: person.name }) : say.theyAnswered}</small>
        <p className="big">{reply.text}</p>
        <p><small lang={person.code} dir="auto">{reply.original}</small></p>
      </div>
      <Voice src={reply.audioUrl} waiting={say.voice} />
    </aside>
  );
}

// The phone in the photo: theirs, live. Before anything is sent it shows what a
// real earlier message looked like there.
export function TheirScreen({ kind, code, live, mine, person }: { kind: Kind; code?: string; live: boolean; mine: Lang; person: Person }) {
  const example = live || kind !== "talk" ? undefined : exampleFor(mine, person.letter);
  const shown = !live && kind === "photo" ? "film" : example ? "letter" : "live";
  return (
    <>
      {code && <iframe className={shown === "live" ? "" : "aside"} tabIndex={shown === "live" ? undefined : -1} title={`${theirName(person.name, "en")}, live`} src={`/phone.html?code=${code}&show=1&beside=1`} allow="microphone; autoplay" />}
      {shown === "film" && <video src="/media/photo.mp4" poster="/art/photo-poster.webp" muted loop playsInline autoPlay={!matchMedia("(prefers-reduced-motion: reduce)").matches} aria-label="An example: a photo speaking Spanish" />}
      {shown === "letter" && example && (
        <div className="sample">
          <div className="from">{person.face ? <img src={person.face} alt="" /> : <span>{person.name[0]}</span>}<b>{person.name}</b></div>
          <div className="letter"><p lang={person.code} dir="auto">{example.translation}</p>{example.voice && <Voice src={example.voice} />}</div>
        </div>
      )}
      {shown !== "live" && <span className="tag">Example</span>}
    </>
  );
}

export function HoldIt({ code, mine, person }: { code?: string; mine: Lang; person: Person }) {
  const here = useQuery(api.demo.getSession, code ? { demoCode: code } : "skip")?.phone;
  const [copied, setCopied] = useState(false);
  if (!code) return null;
  const t = words(mine);
  const url = `${location.origin}/phone.html?code=${code}&show=1`;
  const name = mine !== "en" ? theirName(person.name, mine) : person.name ? (here ? `Your phone is ${person.name}’s` : `Make your phone ${person.name}’s`) : "Send it to their phone";
  return (
    <div className="hold-it" data-here={here} lang={mine} dir={mine === "ar" ? "rtl" : undefined}>
      <Qr url={url} label={t("showQr")} />
      <div>
        <b>{here && <Icon name="tick" size={18} />}{name}</b>
        <p>{mine === "en" && person.name ? "Scan it. Both phones stay in step, and either can answer." : fill(SAY[mine].note, { language: languageName(person.code, mine) })}</p>
        <button type="button" className="text" onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true), () => prompt(SAY[mine].link, url))}>{copied ? t("copied") : SAY[mine].link}</button>
      </div>
    </div>
  );
}
