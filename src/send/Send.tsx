// The send screen, from design/Try.dc.html. Everything shown after sending is
// what the backend recorded for that message.
import { useMutation, useQuery } from "convex/react";
import qrcode from "qrcode-generator";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { plainError, useHold, useSender } from "../talk";
import { heldBecause, RULES, timeline } from "../view";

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

function Sent({ demoCode, messageId }: { demoCode: string; messageId: Id<"messages"> }) {
  const found = useQuery(api.demo.getMessage, { demoCode, messageId });
  if (!found) return <p className="lead">On its way.</p>;
  const { message, renders, checks, stageTimes } = found;
  const render = renders[0];
  const held = message.verdict === "fail";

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

function Replies({ demoCode }: { demoCode: string }) {
  const inbox = useQuery(api.demo.getInbox, { demoCode, side: "a" });
  if (!inbox?.length) return null;
  return (
    <section className="replies" aria-live="polite">
      <h2>What came back to you</h2>
      {inbox.map((reply) => (
        <article key={reply.messageId}>
          <p className="duta" dir="auto">{reply.text}</p>
          {reply.audioUrl && <audio controls src={reply.audioUrl} />}
        </article>
      ))}
    </section>
  );
}

function Code({ url }: { url: string }) {
  const image = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(url);
    qr.make();
    return qr.createDataURL(5, 12);
  }, [url]);
  return <img className="qr" src={image} alt="QR code that opens their phone for this session" />;
}

export default function Send() {
  const [picked, setPicked] = useState(0);
  const active = LETTERS[picked];
  const { code, error: sessionError } = useSession(active.id);
  const [text, setText] = useState<string>(active.message);
  const [sent, setSent] = useState<Partial<Record<Letter, Id<"messages">>>>({});
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const send = useSender(code, "a");
  const messageId = sent[active.id];
  const latest = useQuery(api.demo.getMessage, code && messageId ? { demoCode: code, messageId } : "skip");
  const delivered = latest?.message.verdict === "pass";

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
  const talk = useHold((blob) => void post(() => send.audio(blob)), failed);

  const phone = code ? `${location.origin}/phone.html?code=${code}` : undefined;

  return (
    <main className="page">
      <div className="sky">
        <img className="slit" src="/art/slit.webp" alt="" />
        <div className="carry" style={{ transform: `translateX(${delivered ? 70 : 16}%)` }}>
          <div>
            <div className="pigeon" role="img" aria-label="A letter folded into a paper bird" />
          </div>
        </div>
        <a className="home" href="/">
          <img src="/art/word.webp" alt="Dūta, back to the start" />
        </a>
      </div>

      <div className="body">
        <h1>Who needs to understand you?</h1>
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
            <div className="actions">
              <button className="pill go" onClick={() => void post(() => send.text(text))} disabled={!code || sending || !text.trim()}>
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
              <Sent key={messageId} demoCode={code} messageId={messageId} />
            ) : (
              <p className="lead">There is a trap in this letter. Let it go and see who drops it.</p>
            )}
          </section>
        </div>

        {code && <Replies demoCode={code} />}

        <section className="other">
          {phone ? <Code url={phone} /> : <div className="qr">Opening a session</div>}
          <div>
            <h2>Now stand at the other door</h2>
            <p>Scan this and your phone becomes {active.phone}. Hear the letter arrive, answer out loud, and watch your reply fly back here.</p>
          </div>
          {phone && <a className="pill side" href={phone} target="_blank" rel="noopener">See their side</a>}
        </section>
      </div>
    </main>
  );
}
