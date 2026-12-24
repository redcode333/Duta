// Joining Dūta inside WhatsApp. The number typed here is told which number to
// text; nothing is sent to it until it does.
import { useAction } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { plainError } from "../talk";
import { Code } from "./Code";

// Only what this browser says it is, to slow down one person registering many.
function visitor() {
  const stored = localStorage.getItem("duta-visitor");
  if (stored) return stored;
  const made = crypto.randomUUID();
  localStorage.setItem("duta-visitor", made);
  return made;
}

export function WhatsApp({ invite }: { invite?: string }) {
  const join = useAction(api.photon.join);
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [full, setFull] = useState(false);
  const [joined, setJoined] = useState<{ number: string; code: string }>();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const result = await join({ phone, consent, visitor: visitor(), code: invite });
      if (result.full) setFull(true);
      else setJoined(result);
    } catch (failure) {
      setError(plainError(failure));
    }
    setBusy(false);
  }

  const link = joined && `https://wa.me/${joined.number.slice(1)}?text=${encodeURIComponent(`DUTA ${joined.code}`)}`;

  return (
    <section className="other whatsapp">
      {link && <Code url={link} label="QR code that opens WhatsApp with your join code typed" />}
      <div>
        <h2>{invite ? "You are invited to talk in WhatsApp" : "Or talk inside WhatsApp"}</h2>
        {!joined && !full && (
          <form onSubmit={submit}>
            <p>Text or send a voice note in your language. It arrives in theirs, only if the meaning survives the check.</p>
            <label htmlFor="phone">Your WhatsApp number, with country code</label>
            <input id="phone" type="tel" autoComplete="tel" placeholder="+91 98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <label className="tick">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              This is my number, and Dūta may text me here
            </label>
            <button className="pill side" disabled={busy || !consent || !phone.trim()}>
              {busy ? "One moment" : "Get my number to text"}
            </button>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
        {full && (
          <p>WhatsApp is full right now. The web version works the same way. <a href="/try.html">Use the web version</a></p>
        )}
        {joined && (
          <>
            <p>From your WhatsApp, send <strong>DUTA {joined.code}</strong> to <strong>{joined.number}</strong>. On a computer, scan the code with your phone.</p>
            <p><a className="pill side" href={link} target="_blank" rel="noopener">Open WhatsApp</a></p>
            {!invite && (
              <p>For the other person, within 24 hours: <a href={`/try.html?join=${joined.code}`}>{`${location.origin}/try.html?join=${joined.code}`}</a></p>
            )}
          </>
        )}
        <p className="small">
          We delete your number from Dūta when you send STOP, or after 7 days without messages. WhatsApp and Photon keep their own copies of the chat.
        </p>
      </div>
    </section>
  );
}
