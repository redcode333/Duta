// The other person's phone: what passed the check arrives here and is read
// aloud, and they can answer in their own language.
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { savedOn } from "../shared/saved";
import { SendOn } from "../shared/SendOn";
import { offerFor } from "../shared/scenes";
import { plainError, useHold, useSender } from "../shared/talk";
import { VideoLetter } from "./VideoLetter";
import { WORDS, type Language } from "./words";

function Mine({ demoCode, messageId, language }: { demoCode: string; messageId: Id<"messages">; language: Language }) {
  const found = useQuery(api.demo.getMessage, { demoCode, messageId });
  const words = WORDS[language];
  const verdict = found?.message.verdict ?? "pending";
  const broken = found?.checks.filter((c) => !c.passed) ?? [];
  return (
    <div className="mine" role="status" data-verdict={verdict}>
      {found?.message.transcript && <p dir="auto" className="said">{found.message.transcript}</p>}
      <p>{verdict === "pending" ? words.sending : verdict === "pass" ? words.delivered : words.held}</p>
      {found?.message.recordedOn && <p lang="en" dir="ltr">{savedOn(found.message.recordedOn)}</p>}
      {verdict === "pass" && asked.has("chat") && found?.renders[0] && <SendOn phone mine={language} text={found.renders[0].translation} />}
      {verdict === "fail" &&
        broken.map((c) => (
          <p key={c._id}>
            {c.notChecked ? words.unchecked : (words.broke as Record<string, string>)[c.rule]}
            {!c.notChecked && c.rule !== "negation" && <span dir="auto"> ({c.expected} → {c.found})</span>}
          </p>
        ))}
      {verdict === "fail" && !broken.length && <p>{words.wrong}</p>}
    </div>
  );
}

// In the guided demo the phone offers an answer, for a visitor who does not
// speak Tagalog. The English under it is only for them.
const OFFERED = { to: "Please don’t wake him after eight.", text: "Sige po, hindi ko siya gigisingin.", means: "Okay, I won’t wake him." };
const asked = new URLSearchParams(location.search);

function Talking({ demoCode, language }: { demoCode: string; language: Language }) {
  const words = WORDS[language];
  const inbox = useQuery(api.demo.getInbox, { demoCode, side: "b" });
  const send = useSender(demoCode, "b");
  const show = useMutation(api.show.run);
  // The phone in the hand says what it plays; the copy beside the first screen follows it.
  const copy = asked.has("beside");
  const moved = useMutation(api.show.playing);
  const playing = useQuery(api.demo.getSession, copy ? { demoCode } : "skip")?.playing;
  // Two copies of this phone may be open. Once either has answered, neither offers.
  const answers = useQuery(api.demo.getInbox, asked.has("show") ? { demoCode, side: "a" } : "skip");
  const [text, setText] = useState("");
  const [mine, setMine] = useState<Id<"messages">>();
  const [error, setError] = useState<string>();
  const [sound, setSound] = useState(false);
  // Phones only let a page make noise after a tap, so one player is kept and
  // unlocked by the first tap.
  const player = useRef(new Audio());
  const played = useRef(new Set<string>());

  const play = useCallback((url: string) => {
    player.current.src = url;
    player.current.play().catch(() => setSound(false));
  }, []);

  const newest = inbox?.[0];
  const scene = newest && offerFor(newest.original, language);
  const offered = scene ? { ...scene.answer, step: scene.steps.answer } : language === "tl" && newest?.original === OFFERED.to ? { ...OFFERED, step: "answer" as const } : undefined;
  useEffect(() => {
    if (!sound || !newest?.audioUrl || played.current.has(newest.messageId)) return;
    played.current.add(newest.messageId);
    play(newest.audioUrl);
  }, [sound, newest?.messageId, newest?.audioUrl, play]);

  async function post(make: () => Promise<Id<"messages">>) {
    setError(undefined);
    try {
      setMine(await make());
      setText("");
    } catch (failure) {
      const message = plainError(failure);
      setError(failure instanceof ConvexError ? message : words.wrong);
    }
  }

  const failed = useCallback((why: "microphone" | "short") => setError(why === "short" ? words.short : words.mic), [words]);
  const talk = useHold((blob) => void post(() => send.audio(blob)), failed);

  return (
    <>
      <div className="letters" aria-live="polite">
        {!sound && <button className="sound" onClick={() => setSound(true)}>{words.sound}</button>}
        {inbox && !inbox.length && <p className="card">{words.empty}</p>}
        {inbox?.map((letter) => (
          <article key={letter.messageId} className="card">
            {letter.videoUrl ? (
              <VideoLetter
                src={letter.videoUrl}
                line={letter.text}
                original={letter.original}
                words={letter.words}
                onPlay={() => player.current.pause()}
                onMove={copy ? undefined : (on, at) => void moved({ demoCode, messageId: letter.messageId, on, at }).catch(() => {})}
                follow={copy && playing?.messageId === letter.messageId ? playing : null}
              />
            ) : (
              <>
                <p dir="auto">{letter.text}</p>
                {letter.audioUrl && <button onClick={() => play(letter.audioUrl!)}>▶ {words.play}</button>}
                {letter.makingVideo && <p className="making">{words.video}</p>}
              </>
            )}
          </article>
        ))}
      </div>

      <div className="answer">
        {mine && <Mine demoCode={demoCode} messageId={mine} language={language} />}
        {error && <p className="problem" role="alert">{error}</p>}
        {asked.has("show") && offered && !mine && answers?.length === 0 && (
          <button className="offer" onClick={() => void post(() => show({ demoCode, step: offered.step }))}>
            {offered.text}<small lang="en">{offered.means} Tap to answer.</small>
          </button>
        )}
        <button className="mic" data-recording={talk.recording} aria-label={words.hold} {...talk.button}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
        </button>
        <p className="hint">{talk.recording ? words.listening : words.hold}</p>
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) void post(() => send.text(text)); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={words.type} aria-label={words.type} maxLength={1000} dir="auto" />
          <button disabled={!text.trim()}>{words.send}</button>
        </form>
      </div>
    </>
  );
}

export default function Phone() {
  const demoCode = new URLSearchParams(location.search).get("code") ?? "";
  const session = useQuery(api.demo.getSession, demoCode ? { demoCode } : "skip");
  const language = session?.b?.language as Language | undefined;
  const known = language && language in WORDS;
  // The copy beside the first screen is not a phone in somebody's hand.
  const arrive = useMutation(api.show.phoneHere);
  const found = Boolean(session);
  useEffect(() => {
    if (found && !asked.has("beside")) void arrive({ demoCode }).catch(() => {});
  }, [found, arrive, demoCode]);

  useEffect(() => {
    if (!known) return;
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [known, language]);

  return (
    <main className={asked.has("beside") ? "page beside" : "page"}>
      <header>
        <a className="logo" href="/" aria-label="Dūta, back to the start">DŪTA</a>
      </header>
      {!demoCode || session === null ? (
        <div className="letters">
          <p className="card">This phone needs a session. <a href="/app.html#/send">Open the send screen</a> and scan its code.</p>
        </div>
      ) : (
        known && <Talking demoCode={demoCode} language={language} />
      )}
    </main>
  );
}
