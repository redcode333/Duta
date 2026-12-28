// Record a video for someone, see what really happens to it, say yes, and watch
// it arrive on their phone. The phone at the side is their real page, live.
import { ConvexProvider, ConvexReactClient, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { chips, held } from "../app/facts";
import { Qr } from "../group/ui";
import { languageName, LANGS, OWN_NAME, refusal, type Lang } from "../group/words";
import type { Way } from "../landing/Starter";
import { letterFor, phoneLink } from "../shared/chatLetter";
import { MAX_CLIP_BYTES, readClip, type Clip } from "../shared/clip";
import type { Voice } from "../shared/pitch";
import { SendOn } from "../shared/SendOn";
import { MAX_PHOTO_BYTES, PHOTO_TYPES, plainError, useSender, useSession } from "../shared/talk";
import { heldBecause } from "../shared/view";
import { lastVoice, VoicePick } from "../shared/VoicePick";
import { Pic } from "./icons";
import { letterOf, PEOPLE, personOf, type Who } from "./people";
import { stepsOf, type Step } from "./steps";
import { LONGEST_S, useCamera } from "./useCamera";
import "./studio.css";

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL);
const SAMPLE = "I will arrive on Monday.";
const said = (failure: unknown) => (failure instanceof ConvexError ? String(failure.data) : plainError(failure));

type Props = { way: Way; file?: File; who: Who; theirs: Lang; mine: Lang; onWho: (w: Who) => void; onTheirs: (l: Lang) => void; onMine: (l: Lang) => void; onClose: () => void };
export default function Studio(props: Props) {
  return <ConvexProvider client={convex}><Room {...props} /></ConvexProvider>;
}

// A picture made from a file, let go when it changes.
function usePicture(file?: Blob) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!file) return setUrl(undefined);
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);
  return url;
}

function Room({ way, file, who, theirs, mine, onWho, onTheirs, onMine, onClose }: Props) {
  const person = personOf(who).name;
  const language = languageName(theirs, "en");
  const letter = letterOf(who, theirs);
  const { code, error: closed } = useSession(letter, mine, letter === "someone" ? theirs : undefined, `studio-${who}`);
  const sender = useSender(code, "a");
  const decide = useMutation(api.demo.decide);
  const session = useQuery(api.demo.getSession, code ? { demoCode: code } : "skip");

  const [typing, setTyping] = useState(way === "type");
  const [text, setText] = useState(SAMPLE);
  const [film, setFilm] = useState<Blob>();
  const [clip, setClip] = useState<Clip>();
  const [face, setFace] = useState<File>();
  const [sample, setSample] = useState(false);
  const [allowed, setAllowed] = useState(false);
  // Nobody's voice is guessed from a face: without a recording they choose.
  const [voice, setVoice] = useState<Voice>();
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [id, setId] = useState<Id<"messages">>();
  const [began, setBegan] = useState(0);
  const picker = useRef<HTMLInputElement>(null);

  const take = useCallback(async (picked: Blob) => {
    setError(undefined);
    if (picked.type.startsWith("image/")) {
      if (!PHOTO_TYPES.includes(picked.type) || picked.size > MAX_PHOTO_BYTES) return setError("The photo must be a jpg, png or webp, up to 8 MB.");
      setClip(undefined); setFilm(undefined); setSample(false); setAllowed(false); setTyping(true); setVoice(lastVoice());
      return setFace(picked as File);
    }
    if (picked.size > MAX_CLIP_BYTES) return setError("That video is too big. Keep it under 80 MB.");
    setReading(true);
    try {
      const read = await readClip(picked);
      setFilm(picked); setClip(read); setFace(read.still); setSample(false); setAllowed(false); setTyping(false); setVoice(read.voice ?? lastVoice());
    } catch (failure) {
      console.warn(`video not read: ${String(failure)}`);
      setError("No face or voice could be read from that video. Try a short one of you speaking.");
    }
    setReading(false);
  }, []);
  const camera = useCamera(useCallback((made) => void take(made), [take]));
  const { open: openCamera, close: closeCamera } = camera;
  const useSample = useCallback(() => {
    closeCamera();
    void fetch("/art/tool-photo.webp").then((r) => r.blob()).then((b) => {
      setClip(undefined); setFilm(undefined); setTyping(true); setSample(true); setAllowed(true); setVoice("man");
      setFace(new File([b], "sample.webp", { type: "image/webp" }));
    }).catch(plainError);
  }, [closeCamera]);

  // It opens on what was tapped.
  const first = useRef(false);
  useEffect(() => {
    if (first.current) return;
    first.current = true;
    scrollTo({ top: 0 });
    if (file) void take(file);
    else if (way === "film") void openCamera();
    else useSample();
  }, [way, file, take, openCamera, useSample]);

  // Another person is another conversation.
  useEffect(() => { setId(undefined); setError(undefined); }, [code]);

  const filmed = !typing && Boolean(clip);
  const picture = usePicture(face);
  const replay = usePicture(film);
  const send = async () => {
    if (!code || busy) return;
    setBusy(true); setError(undefined); setId(undefined); setBegan(Date.now());
    const mayUse = allowed ? face : undefined;
    try {
      setId(filmed ? await sender.audio(clip!.sound, mayUse, true, voice) : await sender.text(text, mayUse, true, voice));
    } catch (failure) {
      setError(said(failure));
    }
    setBusy(false);
  };
  const found = useQuery(api.demo.getMessage, code && id ? { demoCode: code, messageId: id } : "skip");
  const message = found?.message;
  const [render] = found?.renders ?? [];
  const verdict = message?.verdict ?? "pending";
  const delivered = Boolean(render?.deliveredAt);
  const waiting = verdict === "pass" && !delivered;
  const withdrawn = Boolean(found?.stageTimes.withdrawn);
  const video = message ? message.wantsVideo : allowed && Boolean(face);
  const voiceDone = Boolean(render?.audioUrl || render?.voiceError);
  const ready = delivered && (video ? Boolean(render?.videoUrl || render?.videoError || render?.voiceError) : voiceDone);
  const working = (busy || Boolean(id)) && !waiting && !ready && verdict !== "fail";
  const composing = !busy && !id;
  const steps = stepsOf({
    times: found?.stageTimes ?? {}, filmed, video, verdict, delivered, ready, name: person, language,
    said: message?.transcript, heard: render?.translation, back: render?.backTranslation,
    voiceFailed: Boolean(render?.voiceError), videoFailed: Boolean(render?.videoError),
  });
  const seconds = useSeconds(working ? began : 0);

  // On a phone the three stand one under the other: what changed is brought up.
  const middle = useRef<HTMLDivElement>(null);
  const place = composing ? "write" : waiting ? "read" : ready ? "done" : verdict === "fail" ? "held" : "going";
  const before = useRef(place);
  useEffect(() => {
    if (before.current === place) return;
    before.current = place;
    if (innerWidth <= 900) middle.current?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [place]);

  const [answering, setAnswering] = useState(false);
  const answer = async (yes: boolean) => {
    if (!code || !id || answering) return;
    setAnswering(true);
    try {
      await decide({ demoCode: code, messageId: id, send: yes });
      if (!yes) change();
    } catch (failure) {
      setError(said(failure));
    }
    setAnswering(false);
  };
  // Their own words come back to be put right, and the same face says them.
  const change = () => { if (message?.transcript) setText(message.transcript); setTyping(true); setId(undefined); };
  const again = () => { setId(undefined); setError(undefined); setClip(undefined); setFilm(undefined); setFace(undefined); setTyping(false); void openCamera(); };
  const problem = error ?? closed ?? (camera.state === "blocked" && !face ? "The camera did not open. Allow it in the browser, upload a video, or use the sample face." : undefined);
  const canSend = Boolean(code) && !busy && !reading && camera.state !== "recording" && Boolean(voice) && (filmed || (typing && text.trim().length > 0));

  return (
    <section className="studio" aria-label="Send a video in their language" onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <button type="button" className="shut" aria-label="Close" onClick={onClose}>✕</button>

      <div className="you pane">
        <div className="lens" data-state={camera.state}>
          <video ref={camera.screen} className="rc-live" muted playsInline autoPlay hidden={camera.state === "off" || camera.state === "blocked"} />
          {camera.state === "off" && (replay && !typing && composing ? <video src={replay} controls playsInline /> : picture && <img src={picture} alt="" />)}
          {camera.state === "asking" && <p className="rc-over">Allow the camera to start</p>}
          {camera.state === "recording" && <span className="count"><i />{Math.max(0, Math.ceil(LONGEST_S - camera.seconds))}</span>}
          {(working || reading) && <div className="glaze"><span className="rc-ring"><Pic name="bird" size={30} /></span><b>{reading ? "Reading your video on this device" : video ? `Teaching this face ${language}` : `Carrying it to ${language}`}</b></div>}
        </div>
        {camera.state === "live" && <button type="button" className="shoot" onClick={camera.start}><i />Record</button>}
        {camera.state === "recording" && <button type="button" className="shoot rc-on" onClick={camera.stop}><i />Stop</button>}
        {camera.state === "off" && composing && !reading && <div className="more"><button type="button" onClick={again}>{film ? "Record again" : "Use my camera"}</button><button type="button" onClick={() => picker.current!.click()}>Upload</button></div>}
        {(camera.state === "live" || camera.state === "blocked") && <div className="more"><button type="button" onClick={() => picker.current!.click()}>Upload</button><button type="button" onClick={useSample}>No camera? Use a sample face</button></div>}
        <input ref={picker} type="file" hidden accept={["video/*", ...PHOTO_TYPES].join(",")} onChange={(e) => { const picked = e.target.files?.[0]; e.target.value = ""; if (picked) { closeCamera(); void take(picked); } }} />
      </div>

      <div className="between pane" ref={middle}>
        {composing ? (
          <form onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <h2>Say it once. {person} hears it in {language}.</h2>
            <div className="whom">
              <label><small>I speak</small><select value={mine} onChange={(e) => onMine(e.target.value as Lang)}>{LANGS.map((l) => <option key={l} value={l}>{OWN_NAME[l]}</option>)}</select></label>
              <label><small>To</small><select value={who} onChange={(e) => onWho(e.target.value as Who)}>{PEOPLE.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
              <label><small>They speak</small><select value={theirs} onChange={(e) => onTheirs(e.target.value as Lang)}>{LANGS.filter((l) => l !== mine).map((l) => <option key={l} value={l}>{OWN_NAME[l]}</option>)}</select></label>
            </div>
            {typing && <textarea aria-label="Your message" lang={mine} dir="auto" value={text} maxLength={1000} spellCheck={false} onChange={(e) => setText(e.target.value)} />}
            {!typing && !clip && <p className="soft">Look at the camera and speak for up to {LONGEST_S} seconds.</p>}
            {face && !sample && <label className="tick"><input type="checkbox" checked={allowed} onChange={(e) => setAllowed(e.target.checked)} /><span>This is me, or they said yes. Hedra gets one still picture and makes a new video of this face speaking {language}.</span></label>}
            {face && !sample && !allowed && <p className="soft">Without the tick they get your message as a voice, and no video.</p>}
            {sample && <p className="soft">A sample face, made by AI. The message, the check and the video are real.</p>}
            {(filmed || typing) && !sample && <VoicePick value={voice} heard={filmed && voice === clip?.voice} onChange={setVoice} />}
            <button className="rc-go" disabled={!canSend}>Translate it <span aria-hidden="true">→</span></button>
            {(filmed || typing) && <p className="soft">You read it before it goes.{filmed && " AssemblyAI hears the recording to write it down. The video itself stays on this device. We delete our copies after a day."}</p>}
            <div className="ahead">
              <h3>What happens then</h3>
              <Steps steps={steps} />
            </div>
          </form>
        ) : (
          <>
            {waiting && (
              <div className="rc-ask" role="group" aria-label="Read it before it goes">
                <h2>Is this what you mean?</h2>
                <p><small>You said</small><span lang={mine} dir="auto">{message!.transcript}</span></p>
                <p><small>{person} will get</small><b lang={theirs} dir="auto">{render.translation}</b></p>
                {render.targetLang !== message!.sourceLang && <p><small>Read back to you</small><span dir="auto">{render.backTranslation}</span></p>}
                <div className="kept">{chips(found!.checks, "en").map((c) => <span key={c.text}>✓ {c.text}</span>)}</div>
                <div className="yes"><button type="button" className="rc-go" disabled={answering} onClick={() => void answer(true)}>Yes, send it to {person}</button><button type="button" className="plain" disabled={answering} onClick={() => void answer(false)}>Change the words</button></div>
              </div>
            )}
            {verdict === "fail" && !withdrawn && (
              <div className="rc-ask">
                <h2>{found!.checks.length ? held(found!.checks) : "Not sent."}</h2>
                {(found!.checks.length ? heldBecause(found!.checks) : [message!.senderNote ?? ""]).map((line) => <p key={line}>{line}</p>)}
                <div className="yes"><button type="button" className="rc-go" onClick={change}>Change the words</button></div>
              </div>
            )}
            {ready && (
              <div className="rc-ask rc-done">
                <h2>{render.videoUrl ? `${person} can watch it now.` : `${person} has it now.`}</h2>
                {render.videoError && <p>The video could not be made, so they have your message as a voice.</p>}
                <SendOn mine={mine} text={letterFor(render.translation, render.targetLang, phoneLink(location.origin, code!))} />
                <button type="button" className="plain" onClick={again}>Record another</button>
              </div>
            )}
            {working && <div className="under-way"><h2>{delivered ? "Making the video" : `Taking it to ${language}`}</h2><b className="clock">{seconds} s</b></div>}
            <Steps steps={steps} from={found?.stageTimes.received} short={waiting || ready} />
          </>
        )}
        {problem && <p className="problem" role="alert">{refusal(problem, mine)}</p>}
        <TheirAnswer code={code} person={person} />
      </div>

      <div className="them pane">
        <p className="rc-tag"><i />{person}’s phone, live</p>
        <div className="hand">{code ? <iframe title={`${person}’s phone, live`} src={`/phone.html?code=${code}&beside=1&show=1`} allow="microphone; autoplay" /> : <span className="glaze"><span className="rc-ring" /></span>}</div>
        {code && (
          <div className="scan" data-here={session?.phone}>
            {!session?.phone && <Qr url={`${location.origin}/phone.html?code=${code}&show=1`} label={`Open ${person}’s phone on a real one`} />}
            <p>{session?.phone ? <><b>A real phone is open.</b> When it plays the video, you see it here.</> : <><b>Hold it yourself.</b> Scan to open {person}’s phone on yours.</>}</p>
          </div>
        )}
      </div>
    </section>
  );
}

// Each thing the server reports, and how long after the start it did.
const Steps = ({ steps, from, short }: { steps: Step[]; from?: number; short?: boolean }) => (
  <ol className="steps" data-short={short} aria-live="polite">
    {steps.map((s) => (
      <li key={s.key} data-state={s.state} title={short ? s.name : undefined}>
        <span className="sign"><Pic name={s.sign} /></span>
        <div><b>{s.name}</b><small>{s.by}{s.at && from ? `, ${((s.at - from) / 1000).toFixed(1)} s` : ""}</small>{s.detail && !short && <em dir="auto">{s.detail}</em>}</div>
      </li>
    ))}
  </ol>
);

function useSeconds(from: number) {
  const [now, setNow] = useState(from);
  useEffect(() => {
    if (!from) return;
    setNow(Date.now());
    const tick = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(tick);
  }, [from]);
  return Math.max(0, Math.round((now - from) / 1000));
}

function TheirAnswer({ code, person }: { code?: string; person: string }) {
  const reply = useQuery(api.demo.getInbox, code ? { demoCode: code, side: "a" } : "skip")?.[0];
  if (!reply) return null;
  return (
    <div className="reply" key={reply.messageId} aria-live="polite">
      <small>{person} answered</small>
      <b dir="auto">{reply.text}</b>
      <span dir="auto">{reply.original}</span>
      {reply.audioUrl && <audio src={reply.audioUrl} controls preload="none" />}
    </div>
  );
}
