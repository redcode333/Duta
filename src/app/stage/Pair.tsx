// One other person: talking to them, a photo that talks to them, and mistakes
// that must not reach them. All three share one conversation and one phone.
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { openTime, GUESSED } from "../../../convex/meaning/halfDay";
import { Qr } from "../../group/ui";
import { languageName, refusal, words, type Lang } from "../../group/words";
import { WORDS } from "../../phone/words";
import { MAX_PHOTO_BYTES, PHOTO_TYPES, plainError, useHold, useSender, type Letter } from "../../shared/talk";
import { savedOn } from "../../shared/saved";
import { letterFor, phoneLink, SEND_ON } from "../../shared/chatLetter";
import { SendOn } from "../../shared/SendOn";
import { MAX_CLIP_BYTES, readClip, type Clip } from "../../shared/clip";
import type { PairScene } from "../../shared/scenes";
import sceneSaved from "../../../convex/lib/sceneSaved.json";
import type { Check } from "../../shared/view";
import { chips } from "../facts";
import { exampleFor, type Example } from "../examples";
import { Icon } from "../icons";
import { fill, SAY } from "../say";
import { Speak, type Pair as Languages } from "../Speak";
import { Voice } from "../Voice";
import { Crossing, theirName, type Way } from "./Crossing";
import { bringUp } from "./Scenes";
import type { Voice as Sounds } from "../../shared/pitch";
import { lastVoice, VoicePick } from "../../shared/VoicePick";

export type Person = { letter: Letter | "someone"; name: string; code: Lang; face?: string };
const KNOWN: Person[] = [
  { letter: "nanny", name: "Rosa", code: "tl", face: "/art/face-rosa.webp" },
  { letter: "client", name: "Lucía", code: "es", face: "/art/face-claire.webp" },
  { letter: "crew", name: "Omar", code: "ar", face: "/art/face-crew.webp" },
];
// Three languages have a sample person. In the others it is someone you know.
export const personFor = (theirs: Lang): Person => KNOWN.find((p) => p.code === theirs) ?? { letter: "someone", name: "", code: theirs };

// The refusals that only a new day ends. A ready-made message still has something to show.
export const spent = (problem?: string) => /demo budget/i.test(problem ?? "");
export const said = (failure: unknown) => (failure instanceof ConvexError ? String(failure.data) : plainError(failure));

const MISTAKES = [
  { step: "hour", name: "Change the hour", text: "Please don’t wake him after eight." },
  { step: "break", name: "Swap the numbers", text: "Give him one tablet, not two." },
  { step: "not", name: "Lose the “not”", text: "Don’t open the back door after ten." },
] as const;
const FIRST = { talk: "Please don’t wake him after eight.", photo: "I will arrive on Monday." };

// What a scene looked like the last time it was really run, once that is saved.
const SAVED = sceneSaved as Partial<Record<string, { translation: string; back: string; audio?: string; video?: string; checks: Check[] }>>;
export function sceneExample(scene: PairScene, mine: Lang): (Example & { video?: string }) | undefined {
  const run = mine === "en" ? SAVED[scene.steps.say] : undefined;
  return run && { ...run, said: scene.say.en, voice: run.audio };
}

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

type Props = { kind: Kind; title?: string; line?: string; scene?: PairScene; children?: ReactNode; pair: Languages; choose: (p: Partial<Languages>) => void; person: Person; code?: string; closed?: string; onLive: () => void; onNew: () => void };

export function PairTool({ kind, title, line, scene, children, pair, choose, person, code, closed, onLive, onNew }: Props) {
  const mine = kind === "catch" ? "en" : pair.mine;
  const say = SAY[mine];
  const t = words(mine);
  const sender = useSender(code, "a");
  const run = useMutation(api.show.run);
  const { id, busy, error, setError, clear, found, post } = useSent(code);
  const answer = useSent(code);
  const first = scene ? scene.say[mine] : kind === "catch" ? "" : mine === "en" ? FIRST[kind] : "";
  const [text, setText] = useState(first);
  const [planted, setPlanted] = useState(false);
  const [clip, setClip] = useState<Clip>();
  const [reading, setReading] = useState(false);
  const [mistake, setMistake] = useState<(typeof MISTAKES)[number]>(MISTAKES[0]);
  const [photo, setPhoto] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const [sample, setSample] = useState(false);
  const [consent, setConsent] = useState(false);
  const [voice, setVoice] = useState<Sounds>();
  const file = useRef<HTMLInputElement>(null);
  // No tick, no video: an unticked photo never leaves this device.
  const ticked = kind === "photo" && consent ? photo : undefined;
  const ready = Boolean(code) && !busy && !reading;

  const go = (work: () => Promise<Id<"messages">>, wrong = false) => { onLive(); setPlanted(wrong); void post(work); };
  // Without a photo when there is no budget to take one: the saved run needs none.
  const runScene = async (recorded?: boolean) => {
    const photo = recorded ? undefined : await sender.photo(ticked).catch(() => undefined);
    return run({ demoCode: code!, step: scene!.steps.say, recorded, photo, voice: photo && voice });
  };
  const send = () => {
    if (clip) return go(() => sender.audio(clip.sound, ticked, false, voice));
    if (scene && mine === "en" && text === scene.say.en) return go(() => runScene());
    if (kind === "catch") return go(() => run({ demoCode: code!, step: mistake.step }));
    if (kind === "talk" && !scene && text === FIRST.talk) return go(() => run({ demoCode: code!, step: "send" }));
    return go(() => sender.text(text, ticked, false, ticked && voice));
  };
  const talk = useHold(
    (blob) => go(() => sender.audio(blob, ticked)),
    useCallback((why) => setError(WORDS[mine][why === "short" ? "short" : "mic"]), [mine, setError]),
  );

  function take(picked: File | undefined, made = false) {
    if (!picked) return;
    setClip(undefined);
    if (picked.type.startsWith("video/")) return void takeClip(picked);
    const fits = PHOTO_TYPES.includes(picked.type) && picked.size <= MAX_PHOTO_BYTES;
    setError(fits ? undefined : say.bad);
    setPhoto(fits ? picked : undefined);
    setPreview((old) => { if (old) URL.revokeObjectURL(old); return fits ? URL.createObjectURL(picked) : undefined; });
    setSample(made);
    setVoice(made ? "man" : lastVoice());
    // The sample is nobody: there is no one to ask.
    setConsent(made);
  }

  const sampleFace = () => fetch("/art/tool-photo.webp").then((r) => r.blob()).then((b) => take(new File([b], "sample.webp", { type: "image/webp" }), true)).catch(plainError);
  // A scene is ready to send as it opens; your own face is one tap away.
  const opened = useRef(false);
  useEffect(() => {
    if (!scene || kind !== "photo" || opened.current) return;
    opened.current = true;
    void sampleFace();
  });

  async function takeClip(picked: File) {
    if (picked.size > MAX_CLIP_BYTES) return setError("That video is too big. Keep it under 80 MB.");
    setError(undefined);
    setReading(true);
    try {
      const read = await readClip(picked);
      take(read.still);
      setClip(read);
      setVoice(read.voice ?? lastVoice());
    } catch (failure) {
      console.warn(`video not read: ${String(failure)}`);
      setError("No face or voice could be read from that video. Try a short mp4 of you speaking.");
    }
    setReading(false);
  }

  const message = found?.message;
  const [render] = found?.renders ?? [];
  const verdict = message?.verdict;
  const failedOnly = found?.checks.filter((c) => !c.passed) ?? [];
  const example = id || busy || text !== first ? undefined : scene ? sceneExample(scene, mine) : kind === "talk" ? exampleFor(pair.mine, person.letter) : undefined;
  const way: Way = !id && !busy
    ? { state: example ? "through" : "ready", back: example?.back, checks: example?.checks, kept: Boolean(example), note: example && "An example. Send your own to see it happen." }
    : {
      state: !found || !verdict || verdict === "pending" ? "going" : verdict === "pass" ? "through" : "held",
      times: found?.stageTimes, spoken: Boolean(message?.audioInStorageId), back: render?.backTranslation, checks: found?.checks,
      note: savedOn(message?.recordedOn) ?? (render && message && message.sourceLang !== mine && message.sourceLang !== render.targetLang ? fill(say.spoke, { language: languageName(message.sourceLang, mine) }) : undefined),
      asSaid: render && message?.sourceLang === render.targetLang ? fill(say.asSaid, { language: languageName(render.targetLang, mine) }) : undefined,
    };
  const time = verdict === "fail" && failedOnly.some((c) => c.note === GUESSED) ? openTime(message?.transcript ?? "") : null;
  const problem = error ?? closed;
  const stuck = spent(problem) || (message?.stage === "failed" && !found?.checks.length);
  // Its saved run is from English to Tagalog, so any other pair changes first.
  const playReady = () => {
    if (scene) { setText(scene.say.en); return go(() => runScene(true)); }
    if (mine !== "en" || person.code !== "tl") {
      readyNext = true;
      return choose({ mine: "en", theirs: "tl" });
    }
    setText(FIRST.talk);
    go(() => run({ demoCode: code!, step: "send", recorded: true }));
  };
  useEffect(() => {
    if (scene || !readyNext || !code || kind === "catch" || mine !== "en" || person.code !== "tl") return;
    // After the page has taken in the new pair.
    const soon = setTimeout(() => { readyNext = false; playReady(); });
    return () => clearTimeout(soon);
  });
  // The answer of the sample person, to the ready-made message only.
  const newest = useQuery(api.demo.getInbox, scene && code ? { demoCode: code, side: "a" } : "skip")?.[0];
  const here = newest && message && newest.deliveredAt > message._creationTime;
  const offer = scene && verdict === "pass" && !planted && !here && message?.transcript === scene.say[mine] ? scene.answer : undefined;
  const answered = answer.found?.message.verdict;
  const answering = answer.busy || answered === "pending";
  const waiting = verdict === "pass" && message?.wantsVideo && !render?.videoUrl;

  return (
    <div className="tool" data-live={busy || Boolean(id)} lang={mine} dir={mine === "ar" ? "rtl" : undefined}>
      {children ?? <><h1 lang="en" dir="ltr">{title}</h1><p className="sub" lang="en" dir="ltr">{line}</p></>}
      <form className="desk" onSubmit={(e) => { e.preventDefault(); if (ready && (kind === "catch" || clip || text.trim())) send(); }}>
        {kind === "catch" ? (
          <div className="wrongs" role="radiogroup" aria-label="The mistake to make">
            {MISTAKES.map((m) => <button type="button" role="radio" key={m.step} aria-checked={m === mistake} disabled={busy} onClick={() => { setMistake(m); clear(); }}>{m.name}</button>)}
          </div>
        ) : (
          <div className="tongues">
            <Speak label={say.speak} value={pair.mine} without={scene?.code} onChange={(l) => choose({ mine: l })} />
            <i aria-hidden="true">{mine === "ar" ? "←" : "→"}</i>
            {scene
              ? <span className="speak"><small>{person.name}</small> <span>{languageName(person.code, mine)}</span></span>
              : <Speak label={say.they} value={pair.theirs} onChange={(l) => choose({ theirs: l })} />}
          </div>
        )}
        <div className="write">
          {kind === "photo" && (
            <button type="button" className="portrait" aria-label={say.choose} onClick={() => file.current!.click()}>
              {preview ? <img src={preview} alt="" /> : <><Icon name="photo" size={26} /><small>{say.choose}</small></>}
            </button>
          )}
          {kind === "catch" ? <p className="words">{mistake.text}</p> : clip ? (
            <p className="words" lang="en">What you say in the video, {Math.round(clip.seconds)} s{clip.cut ? " (the first 30)" : ""} <button type="button" className="text" onClick={() => setClip(undefined)}>Type instead</button></p>
          ) : (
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
            {sample && <small>{scene ? <>A sample face, made by AI. <button type="button" className="text" lang="en" onClick={() => file.current!.click()}>Use your own photo or video</button></> : <>A sample face, made by AI. {say.will}</>}</small>}
            {photo && !sample && consent && <VoicePick value={voice} heard={Boolean(clip) && voice === clip?.voice} onChange={setVoice} />}
            {reading && <small lang="en">Reading your video. It stays on this device…</small>}
            {clip && <small lang="en">One still and your voice are sent, not the video. They get a new video, in a ready-made voice.</small>}
            {!photo && !reading && (
              <button type="button" className="text" lang="en" onClick={() => void sampleFace()}>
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
          <button className="send" disabled={!ready || (Boolean(ticked) && !voice) || (kind !== "catch" && !clip && !text.trim())}>{kind === "catch" ? "Send it with the mistake" : <>{t("send")}<Icon name="up" size={20} /></>}</button>
          {scene && mine === "en" && <button type="button" className="text" disabled={!ready} onClick={() => { setClip(undefined); setText(scene.wrong.text); go(() => run({ demoCode: code!, step: scene.steps.wrong }), true); }}>Make it go wrong</button>}
          <input ref={file} type="file" hidden accept={[...PHOTO_TYPES, "video/mp4", "video/quicktime", "video/webm"].join(",")} onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        {problem && <p className="problem" role="alert">{refusal(problem, mine)}</p>}
        {stuck && kind !== "catch" && (!scene || (mine === "en" && SAVED[scene.steps.say])) && <button type="button" className="btn" disabled={busy} onClick={playReady}>{say.ready}</button>}
        <Crossing way={way} mine={mine} name={person.name || languageName(person.code, mine)} />
        {time && (
          <div className="ask">
            <p>You said {time.said}. Morning or afternoon?</p>
            <button type="button" className="btn" onClick={() => { setText(time.am); go(() => sender.text(time.am, ticked)); }}>Morning</button>
            <button type="button" className="btn" onClick={() => { setText(time.pm); go(() => sender.text(time.pm, ticked)); }}>Afternoon</button>
          </div>
        )}
        {waiting && <p className="wait">{render?.videoError ? say.noVideo : say.video}</p>}
        {(kind === "catch" || planted) && verdict === "fail" && <p className="wait">{planted && scene ? `${scene.wrong.note} ` : ""}Look at the phone. Nothing new arrived.</p>}
        {offer && answered !== "fail" && (
          <button type="button" className="reply" ref={bringUp} disabled={answering} onClick={() => void answer.post(() => run({ demoCode: code!, step: scene!.steps.answer }))}>
            <img src={person.face} alt="" />
            <span><small lang="en">{answering ? `${person.name} is answering…` : `Tap to answer as ${person.name}`}</small><b lang={person.code}>{offer.text}</b></span>
          </button>
        )}
        {code && render && verdict === "pass" && kind !== "catch" && !planted && (
          <div className="hand-on">
            <SendOn mine={mine} text={letterFor(render.translation, render.targetLang, phoneLink(location.origin, code))} />
            <small>{SEND_ON[mine].into} <button type="button" className="text" onClick={onNew}>{SEND_ON[mine].someone}</button></small>
          </div>
        )}
        {(answer.error || answered === "fail") && <p className="problem" role="alert">{answer.error ? refusal(answer.error, mine) : "The answer was held by the check. Nothing arrived."}</p>}
      </form>
      {kind !== "catch" && !planted && <Answer code={code} mine={pair.mine} person={person} fresh={kind === "photo" && !scene} up={Boolean(scene)} />}
    </div>
  );
}

// What came back from the other phone. fresh: only what came while this tool is
// open, not the answer to something said in another.
function Answer({ code, mine, person, fresh, up }: { code?: string; mine: Lang; person: Person; fresh: boolean; up: boolean }) {
  const replies = useQuery(api.demo.getInbox, code ? { demoCode: code, side: "a" } : "skip");
  const before = useRef<number>(undefined);
  if (replies && before.current === undefined) before.current = replies.length;
  const reply = replies?.[0];
  const checked = useQuery(api.demo.getMessage, code && reply ? { demoCode: code, messageId: reply.messageId } : "skip");
  if (!reply || (fresh && replies.length <= before.current!)) return null;
  const say = SAY[mine];
  return (
    <aside className="came" ref={up ? bringUp : undefined} key={reply.messageId} aria-live="polite">
      <div>
        <small>{person.name ? fill(say.answered, { name: person.name }) : say.theyAnswered}</small>
        <p className="big">{reply.text}</p>
        <p><small lang={person.code} dir="auto">{reply.original}</small></p>
        {checked && <p className="kept"><b>{say.checked.split(".")[0]}</b>{chips(checked.checks, mine).map((c) => <span key={c.text}>✓ {c.text}</span>)}</p>}
        {reply.recordedOn && <p><small lang="en">{savedOn(reply.recordedOn)}</small></p>}
      </div>
      <Voice src={reply.audioUrl} waiting={say.voice} />
    </aside>
  );
}

// The phone in the photo: theirs, live. Before anything is sent it shows what a
// real earlier message looked like there.
export function TheirScreen({ kind, code, live, mine, person, scene }: { kind: Kind; code?: string; live: boolean; mine: Lang; person: Person; scene?: PairScene }) {
  const run = scene && sceneExample(scene, mine);
  const example = live || kind !== "talk" ? undefined : (run ?? exampleFor(mine, person.letter));
  const shown = !live && kind === "photo" ? "film" : example ? "letter" : "live";
  return (
    <>
      {code && <iframe className={shown === "live" ? "" : "aside"} tabIndex={shown === "live" ? undefined : -1} title={`${theirName(person.name, "en")}, live`} src={`/phone.html?code=${code}&show=1&beside=1`} allow="microphone; autoplay" />}
      {shown === "film" && <video src={run?.video ?? "/media/photo.mp4"} poster={run?.video ? undefined : "/art/photo-poster.webp"} muted loop playsInline autoPlay={!matchMedia("(prefers-reduced-motion: reduce)").matches} aria-label="An example: a photo speaking Spanish" />}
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
