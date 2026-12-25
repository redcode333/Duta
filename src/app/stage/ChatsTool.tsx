// WhatsApp and iMessage: joining, and what the chat looks like.
import { useState } from "react";
import { APP_NAME, type ChatApp } from "../../../convex/lib/chatApps";
import tools from "../../tools/examples.json";
import { APPS, Brand, Join, Joined } from "../Chats";

const [boxes] = tools.talks;

export const firstApp = (): ChatApp => (location.hash.endsWith("imessage") ? "imessage" : "whatsapp");

export function ChatsTool({ title, line, app, setApp }: { title: string; line: string; app: ChatApp; setApp: (app: ChatApp) => void }) {
  const invite = new URLSearchParams(location.search).get("join")?.toUpperCase() ?? undefined;
  const [joined, setJoined] = useState<{ number: string; code: string }>();
  return (
    <div className="tool">
      <h1>{invite ? "You are invited to talk." : title}</h1>
      <p className="sub">{line}</p>
      <div className="desk chats">
        <div className="apps" role="group" aria-label="Your app">
          {APPS.map((one) => (
            <button type="button" key={one} aria-pressed={one === app} onClick={() => { setApp(one); setJoined(undefined); }}><Brand app={one} />{APP_NAME[one]}</button>
          ))}
        </div>
        <div aria-live="polite">
          {joined ? <Joined app={app} {...joined} invited={Boolean(invite)} /> : <Join key={app} app={app} invite={invite} onJoined={setJoined} />}
        </div>
        <p className="wait">To stay in the chat you two already have, write in <a className="text" href="#/try">Try it</a> and tap Send in WhatsApp or iMessage.</p>
        <p className="wait">Dūta deletes your number when you send STOP, or after 7 days without messages. {app === "imessage" ? "Apple" : "WhatsApp"} and Photon, which carries the messages, keep their own copies of the chat.</p>
      </div>
    </div>
  );
}

// One real exchange from the live site, as it reads in the chosen app.
export const ChatScreen = ({ app }: { app: ChatApp }) => (
  <div className={`chat-of ${app}`}>
    <div className="from"><span className="seal"><svg viewBox="0 0 42 34" aria-hidden="true"><path d="M3 30 L21 4 L39 30 Q21 23 3 30Z" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" /></svg></span><div><b>Dūta</b><small>{APP_NAME[app]}</small></div></div>
    <p className="me">{boxes.sent.said}</p>
    <p className="note-of">They read it in Chinese:<br /><span lang="zh">{boxes.sent.translation}</span></p>
    <p className="you">{boxes.reply.translation}<small lang="zh">{boxes.reply.said}</small></p>
    <span className="tag">Example</span>
    <div className="typing" aria-hidden="true"><span>Message</span><i><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg></i></div>
  </div>
);
