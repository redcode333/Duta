// Which ready-made voice they hear. It is offered from the pitch of a recording,
// never from a face, and the person can always change it.
import type { Voice } from "./pitch";
import "./voicePick.css";

const KEY = "duta-voice";
export const lastVoice = (): Voice | undefined => {
  try {
    const kept = localStorage.getItem(KEY);
    return kept === "man" || kept === "woman" ? kept : undefined;
  } catch {
    return undefined;
  }
};

export function VoicePick({ value, heard, onChange }: { value?: Voice; heard?: boolean; onChange: (v: Voice) => void }) {
  const pick = (voice: Voice) => {
    try { localStorage.setItem(KEY, voice); } catch { /* storage may be closed to the page */ }
    onChange(voice);
  };
  return (
    <div className="voice-pick" role="radiogroup" aria-label="They hear" lang="en">
      <span>They hear</span>
      {(["man", "woman"] as const).map((v) => (
        <button type="button" role="radio" key={v} aria-checked={v === value} onClick={() => pick(v)}>{v === "man" ? "a man’s voice" : "a woman’s voice"}</button>
      ))}
      {!value ? <small>Choose one ready-made voice.</small> : heard && <small>A ready-made voice, picked from how you sound.</small>}
    </div>
  );
}
