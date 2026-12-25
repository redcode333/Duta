// Joining Dūta inside WhatsApp or iMessage. What is typed here is told which
// number to text; nothing is sent to it until it does.
import { useAction, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { APP_NAME, type ChatApp } from "../../convex/chatApps";
import { Code } from "../send/Code";
import { plainError } from "../talk";
import { Icon } from "./icons";

const APPS = Object.keys(APP_NAME) as ChatApp[];
const Brand = ({ app }: { app: ChatApp }) => <span className="brand"><img src={`/brand/${app}.svg`} alt="" /></span>;

// Only what this browser says it is, to slow down one person registering many.
function visitor() {
  const stored = localStorage.getItem("duta-visitor");
  if (stored) return stored;
  const made = crypto.randomUUID();
  localStorage.setItem("duta-visitor", made);
  return made;
}

// Opens the app with the code already typed.
const opens = (app: ChatApp, number: string, text: string) =>
  app === "whatsapp" ? `https://wa.me/${number.slice(1)}?text=${encodeURIComponent(text)}` : `sms:${number}?&body=${encodeURIComponent(text)}`;

function Join({ app, invite, onJoined }: { app: ChatApp; invite?: string; onJoined: (joined: { number: string; code: string }) => void }) {
  const join = useAction(api.photon.join);
  const [handle, setHandle] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [full, setFull] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const result = await join({ app, handle, consent, visitor: visitor(), code: invite });
      if (result.full) setFull(true);
      else onJoined(result);
    } catch (failure) {
      setError(plainError(failure));
    }
    setBusy(false);
  }
  if (full) return <p className="problem" role="alert">All places in {APP_NAME[app]} are taken right now. Try the other app, or <a href="#/send">write here instead</a>.</p>;
  return (
    <form className="joining" onSubmit={submit}>
      <label htmlFor="handle">{app === "whatsapp" ? "Your WhatsApp number, with country code" : "The number or Apple email your iMessages come from"}</label>
      <input
        id="handle" type={app === "whatsapp" ? "tel" : "text"} inputMode={app === "whatsapp" ? "tel" : "email"} autoComplete={app === "whatsapp" ? "tel" : "on"} autoCapitalize="none"
        placeholder={app === "whatsapp" ? "+1 415 555 0100" : "+1 415 555 0100 or name@icloud.com"} value={handle} onChange={(e) => setHandle(e.target.value)}
      />
      <label className="tick"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />This is mine, and Dūta may text me here</label>
      <button className="btn" disabled={busy || !consent || !handle.trim()}>{busy ? "One moment" : "Get my number to text"}</button>
      {error && <p className="problem" role="alert">{error}</p>}
    </form>
  );
}

function Copy({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className="btn q" onClick={() => void navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); })}>
      {copied ? "Copied" : "Copy the link"}
    </button>
  );
}

export const Step = ({ done, now, children }: { done: boolean; now: boolean; children: React.ReactNode }) => (
  <li className={done ? "done" : now ? "now" : ""}><i aria-hidden="true">{done && <Icon name="tick" size={18} />}</i><div>{children}</div></li>
);

// Live: each step is ticked when it has really happened.
function Joined({ app, number, code, invited }: { app: ChatApp; number: string; code: string; invited: boolean }) {
  const ready = useQuery(api.chat.progress, { code })?.ready ?? 0;
  const link = opens(app, number, `DUTA ${code}`);
  const share = `${location.origin}/app.html?join=${code}#/chats`;
  const mine = ready > (invited ? 1 : 0);
  return (
    <ol className="steps">
      <Step done={mine} now={!mine}>
        <b>Text Dūta the code</b>
        <p>Send <strong>DUTA {code}</strong> to <strong className="num">{number}</strong>, then choose your language.</p>
        {!mine && (
          <div className="open">
            <a className="btn" href={link} target={app === "whatsapp" ? "_blank" : undefined} rel="noopener">Open {APP_NAME[app]}</a>
            <span><Code url={link} label={`Code that opens ${APP_NAME[app]} with the message typed`} /><small>On a computer, scan it with your phone.</small></span>
          </div>
        )}
      </Step>
      {!invited && (
        <Step done={ready > 1} now={mine && ready < 2}>
          <b>Invite the other person</b>
          <p>They can use WhatsApp or iMessage. The link works for 24 hours.</p>
          {ready < 2 && <div className="open"><Copy text={share} /></div>}
        </Step>
      )}
      <Step done={ready > 1} now={false}>
        <b>{ready > 1 ? "You are connected" : "Then just talk"}</b>
        <p>Text or send a voice note in your language. It arrives in theirs, only if the meaning survived the check.</p>
      </Step>
    </ol>
  );
}

export function Chats() {
  const invite = new URLSearchParams(location.search).get("join")?.toUpperCase() ?? undefined;
  const [app, setApp] = useState<ChatApp>(() => (location.hash.endsWith("imessage") ? "imessage" : "whatsapp"));
  const [joined, setJoined] = useState<{ number: string; code: string }>();
  return (
    <div className="duo chats">
      <div>
        <h1>{invite ? "You are invited to talk" : "Stay in your own chats"}</h1>
        <p className="lead">Dūta works inside WhatsApp and iMessage. You can be in one and they can be in the other.</p>
        <div className="apps" role="group" aria-label="Your app">
          {APPS.map((one) => (
            <button type="button" key={one} aria-pressed={one === app} onClick={() => { setApp(one); setJoined(undefined); }}><Brand app={one} />{APP_NAME[one]}</button>
          ))}
        </div>
        <p className="note"><small>Dūta deletes your number when you send STOP, or after 7 days without messages. {app === "imessage" ? "Apple" : "WhatsApp"} and Photon, which carries the messages, keep their own copies of the chat.</small></p>
      </div>
      <section className="hear" aria-live="polite">
        {joined ? <Joined app={app} {...joined} invited={Boolean(invite)} /> : <Join key={app} app={app} invite={invite} onJoined={setJoined} />}
      </section>
    </div>
  );
}
