import type { Lang } from "../group/words";
import { SEND_ON, whatsAppLink } from "./chatLetter";
import { plainError } from "./talk";
import "./chatLetter.css";

export function SendOn({ text, mine, other = true }: { text: string; mine: Lang; other?: boolean }) {
  const say = SEND_ON[mine];
  return (
    <span className="send-on">
      <a href={whatsAppLink(text)} target="_blank" rel="noopener"><img src="/brand/whatsapp.svg" alt="" width="22" height="22" />{say.whatsapp}</a>
      {other && "share" in navigator && (
        // Closing the share sheet is not a fault.
        <button type="button" onClick={() => void navigator.share({ text }).catch((e: Error) => { if (e.name !== "AbortError") plainError(e); })}>{say.other}</button>
      )}
    </span>
  );
}
