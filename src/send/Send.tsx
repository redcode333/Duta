// The send screen, from design/Try.dc.html. Everything shown after sending is
// what the backend recorded for that message.
import { useMutation, useQuery } from "convex/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { MAX_PHOTO_BYTES, PHOTO_TYPES, plainError, useHold, useSender } from "../talk";
import { GUESSED, openTime } from "../../convex/halfDay";
import { heldBecause, RULES, timeline } from "../view";
import { Code } from "./Code";
import { WhatsApp } from "./WhatsApp";

const LETTERS = [
  { id: "client", who: "A client", place: "Mexico City, in Spanish", stamp: "/art/st1.webp", phone: "theirs", message: "Delivery is Saturday, not Friday." },
  { id: "nanny", who: "Rosa, the nanny", place: "At home with the baby, in Tagalog", stamp: "/art/st2.webp", phone: "hers", message: "Please don't wake him after eight, even if I call." },
  { id: "crew", who: "The crew", place: "On site, in Arabic", stamp: "/art/st3.webp", phone: "theirs", message: "Wages are paid on Saturday, not Friday." },
] as const;

type Letter = (typeof LETTERS)[number]["id"];

// One session for each letter, kept while this tab is open.
function useSession(letter: Letter) {
  const create = useMutation(api.demo.createSession);
  const [codes, setCodes] = useState<Partial<Record<Letter, string>>>({});
  const [error, setError] = useState<string>();
  const asked = useRef(new Set<Letter>());
  const stored = sessionStorage.getItem(`duta-${letter}`);
  const code = codes[letter] ?? stored ?? undefined;

  useEffect(() => {
    if (code || asked.current.has(letter)) return;
    asked.current.add(letter);
    create({ letter }).then(
      ({ demoCode }) => {
        sessionStorage.setItem(`duta-${letter}`, demoCode);
        setCodes((old) => ({ ...old, [letter]: demoCode }));
      },
      (failure) => {
        asked.current.delete(letter);
        setError(plainError(failure));
      },
    );
  }, [letter, code, create]);

  return { code, error };
}

function Sent({ demoCode, messageId, onAnswer }: { demoCode: string; messageId: Id<"messages">; onAnswer: (text: string) => void }) {
  const found = useQuery(api.demo.getMessage, { demoCode, messageId });
  if (!found) return <p className="lead">On its way.</p>;
  const { message, renders, checks, stageTimes } = found;
  const render = renders[0];
  const held = message.verdict === "fail";
  const time = held && checks.some((c) => c.note === GUESSED) ? openTime(message.transcript ?? "") : null;

  return (
    <>
      <p className="lead">
        {message.verdict === "pending" && "On its way."}
        {message.verdict === "pass" && "Delivered. Every check passed."}
        {held && "Not delivered. It stayed with you."}
      </p>
      {held &&
        (checks.some((c) => !c.passed) ? heldBecause(checks) : [message.senderNote ?? ""]).map((why) => (
          <p key={why} className="broke">{why}</p>
        ))}
      {time && (
        <>
          <p>You said {time.said}. Morning or afternoon?</p>
          <button className="pill" onClick={() => onAnswer(time.am)}>Morning</button>{" "}
          <button className="pill" onClick={() => onAnswer(time.pm)}>Afternoon</button>
        </>
      )}

      <ol className="stages" aria-label="Stages, in seconds since it was sent">
        {timeline(stageTimes).map((stage) => (
          <li key={stage.key}>
            <span>{stage.label}</span>
            <span>{stage.seconds.toFixed(1)} s</span>
          </li>
        ))}
      </ol>

      {message.audioInStorageId && message.transcript && (
        <>
          <p className="label">You said</p>
          <p className="means">{message.transcript}</p>
        </>
      )}
      {render && (
        <>
          <p className="label">{held ? "The translation that was held" : "They received"}</p>
          <p className="duta" dir="auto">{render.translation}</p>
          {render.audioUrl && <audio controls src={render.audioUrl} />}
          {!held && message.wantsVideo && <VideoDetails render={render} />}
          <p className="label">It came back as</p>
          <p className="means">{render.backTranslation}</p>
          <ul className="checks" aria-label="Checks">
            {checks.map((c) => (
              <li key={c._id} data-passed={c.passed}>
                <span>{c.passed ? "✓" : "✕"}</span> {RULES[c.rule]?.name ?? c.rule}
                {!c.passed && <small>{c.notChecked ? "could not be checked" : `${c.expected} → ${c.found}`}</small>}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

// What the video cost and how long it took, as the backend recorded it.
function VideoDetails({ render }: { render: { videoUrl: string | null; videoError?: string; voiceError?: string; videoCents?: number; videoMs?: number } }) {
  const figures =
    render.videoMs !== undefined && render.videoCents !== undefined
      ? `${(render.videoMs / 1000).toFixed(1)} s, ${render.videoCents.toFixed(1)}¢`
      : undefined;
  if (render.videoUrl) {
    return (
      <>
        <video controls playsInline src={render.videoUrl} />
        <p className="means">Video made in {figures}.</p>
      </>
    );
  }
  if (render.videoError) {
    // The two limits are told as they are; other failures are not for reading.
    const limit = /^(This demo makes|No more videos today)/.test(render.videoError);
    return (
      <p className="means">
        {limit ? render.videoError : "No video this time."} The voice and text still arrived.
        {figures && Boolean(render.videoCents) && ` Spent ${figures}.`}
      </p>
    );
  }
  if (render.voiceError) return null;
  return <p className="means">Making the video. The text and voice do not wait for it.</p>;
}

function Replies({ demoCode }: { demoCode: string }) {
  const inbox = useQuery(api.demo.getInbox, { demoCode, side: "a" });
  if (!inbox?.length) return null;
  return (
    <section className="replies" aria-live="polite">
      <h2>What came back to you</h2>
      {inbox.map((reply) => (
        <article key={reply.messageId}>
          <p className="duta" dir="auto">{reply.text}</p>
          {reply.original && <p className="means" dir="auto">{reply.original}</p>}
          {reply.audioUrl && <audio controls src={reply.audioUrl} />}
        </article>
      ))}
    </section>
  );
}

export default function Send() {
  const [picked, setPicked] = useState(0);
  const active = LETTERS[picked];
  const { code, error: sessionError } = useSession(active.id);
  const [text, setText] = useState<string>(active.message);
  const [sent, setSent] = useState<Partial<Record<Letter, Id<"messages">>>>({});
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const [photo, setPhoto] = useState<File>();
  const [consent, setConsent] = useState(false);
  const send = useSender(code, "a");
  // No tick, no video: an unticked photo never leaves this device.
  const ticked = consent ? photo : undefined;
  const messageId = sent[active.id];

  async function post(make: () => Promise<Id<"messages">>) {
    setSending(true);
    setError(undefined);
    try {
      const id = await make();
      setSent((old) => ({ ...old, [active.id]: id }));
    } catch (failure) {
      setError(plainError(failure));
    }
    setSending(false);
  }

  const failed = useCallback((why: "microphone" | "short") => {
    setError(why === "short" ? "Hold the button while you speak." : "The microphone is not allowed. You can type instead.");
  }, []);
  const talk = useHold((blob) => void post(() => send.audio(blob, ticked)), failed);

  function choose(file: File | undefined) {
    setConsent(false);
    const fits = !file || (PHOTO_TYPES.includes(file.type) && file.size <= MAX_PHOTO_BYTES);
    setError(fits ? undefined : "The photo must be a jpg, png or webp, 8 MB or smaller.");
    setPhoto(fits ? file : undefined);
  }

  const phone = code ? `${location.origin}/phone.html?code=${code}` : undefined;
  // Someone following an invite came to join, so that is shown first.
  const invite = new URLSearchParams(location.search).get("join") ?? undefined;

  return (
    <main className="page">
      <header>
        <a className="logo" href="/" aria-label="Dūta, back to the start">DŪTA</a>
      </header>

      <div className="body">
        <h1>Who needs to understand you?</h1>
        {invite && <WhatsApp invite={invite} />}
        <section className="group">
          <div>
            <h2>One voice, a whole crew</h2>
            <p>Open a group with six sample people in six languages. Speak once and each of them hears it in their own.</p>
          </div>
          <a className="pill" href="/group.html#try">Try a group</a>
        </section>
        <div className="cards">
          {LETTERS.map((letter, i) => (
            <button key={letter.who} className="pick" aria-pressed={i === picked} onClick={() => { setPicked(i); setText(letter.message); setError(undefined); }}>
              <img src={letter.stamp} alt="" />
              <span>
                <span className="who">{letter.who}</span>
                <span className="place">{letter.place}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="pair">
          <section className="letter">
            <h2><label htmlFor="letter">Your letter, in English</label></h2>
            <textarea id="letter" value={text} maxLength={1000} rows={4} onChange={(e) => setText(e.target.value)} />
            <div className="photo">
              <label htmlFor="photo">Add one photo and it will speak your letter</label>
              <input id="photo" type="file" accept={PHOTO_TYPES.join(",")} onChange={(e) => choose(e.target.files?.[0])} />
              <label className="tick">
                <input type="checkbox" checked={consent} disabled={!photo} onChange={(e) => setConsent(e.target.checked)} />
                This is me, or I have their permission
              </label>
              <small>Your photo is deleted after a day.</small>
              {photo && !consent && <p>Not ticked, so no video. Your letter still goes as voice.</p>}
            </div>
            <div className="actions">
              <button className="pill" onClick={() => void post(() => send.text(text, ticked))} disabled={!code || sending || !text.trim()}>
                {sending ? "On its way" : "Let it go"}
              </button>
              <button className="own" data-recording={talk.recording} disabled={!code || sending} {...talk.button}>
                {talk.recording ? "Listening. Let go to send" : "Hold to talk"}
              </button>
            </div>
            {(error ?? sessionError) && <p className="problem" role="alert">{error ?? sessionError}</p>}
          </section>

          <section className="result" aria-live="polite">
            {code && messageId ? (
              <Sent key={messageId} demoCode={code} messageId={messageId} onAnswer={(answer) => void post(() => send.text(answer, ticked))} />
            ) : (
              <p className="lead">There is a trap in this letter. Let it go and see who drops it.</p>
            )}
          </section>
        </div>

        {code && <Replies demoCode={code} />}

        <section className="other">
          {phone ? <Code url={phone} label="QR code that opens their phone for this session" /> : <div className="qr">Opening a session</div>}
          <div>
            <h2>Now stand at the other door</h2>
            <p>Scan this and your phone becomes {active.phone}. Hear the letter arrive, answer out loud, and watch your reply fly back here.</p>
          </div>
          {phone && <a className="pill" href={phone} target="_blank" rel="noopener">See their side</a>}
        </section>

        {!invite && <WhatsApp />}
      </div>
    </main>
  );
}
