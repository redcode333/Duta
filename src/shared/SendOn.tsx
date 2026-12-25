import { useState } from "react";
import { Qr } from "../group/ui";
import type { Lang } from "../group/words";
import { messagesLink, onApple, scannable, SEND_ON, whatsAppLink } from "./chatLetter";
import { plainError } from "./talk";
import "./chatLetter.css";

const apple = onApple(navigator.userAgent);
const Logo = ({ app }: { app: string }) => <img src={`/brand/${app}.svg`} alt="" width="22" height="22" />;

// phone: the page is in the hand of the person who sends, so a code to scan with
// another phone is no use there.
export function SendOn({ text, mine, other = true, phone = false }: { text: string; mine: Lang; other?: boolean; phone?: boolean }) {
  const say = SEND_ON[mine];
  const [scan, setScan] = useState(false);
  return (
    <span className="send-on">
      <a href={whatsAppLink(text)} target="_blank" rel="noopener"><Logo app="whatsapp" />{say.whatsapp}</a>
      {apple
        ? <a href={messagesLink(text)}><Logo app="imessage" />iMessage</a>
        : !phone && <button type="button" className="apple" aria-expanded={scan} onClick={() => setScan(!scan)}><Logo app="imessage" />iMessage</button>}
      {other && "share" in navigator && (
        // Closing the share sheet is not a fault.
        <button type="button" onClick={() => void navigator.share({ text }).catch((e: Error) => { if (e.name !== "AbortError") plainError(e); })}>{say.other}</button>
      )}
      {scan && <span className="scan"><Qr url={scannable(text)} label="iMessage" /><small>{say.apple}</small></span>}
    </span>
  );
}
