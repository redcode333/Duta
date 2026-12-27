// What really happens to a message, one line for each thing the server reports.
import type { Sign } from "./icons";

export type Step = { key: string; sign: Sign; name: string; by: string; at?: number; state: "done" | "now" | "next" | "no"; detail?: string };
type Seen = {
  times: Record<string, number>;
  filmed: boolean; // a recording, not typed words
  video: boolean; // a face was sent, so a video is made
  verdict: "pending" | "pass" | "fail";
  delivered: boolean;
  said?: string; heard?: string; back?: string;
  voiceFailed?: boolean; videoFailed?: boolean; ready: boolean;
  name: string; language: string;
};

export function stepsOf(s: Seen): Step[] {
  const { times } = s;
  const held = s.verdict === "fail";
  const rows: (Omit<Step, "state"> & { failed?: boolean })[] = [
    ...(s.filmed ? [{ key: "heard", sign: "ear" as const, name: "Your voice is written down", by: "AssemblyAI", at: times.transcribed, detail: s.said }] : []),
    { key: "translated", sign: "translate", name: `Translated to ${s.language}`, by: "Hedra", at: times.translated, detail: s.heard },
    { key: "back", sign: "back", name: "Another model reads it back", by: "Hedra", at: times.backTranslated, detail: s.back },
    { key: "checked", sign: "check", name: held ? "The meaning changed" : "Numbers, names and every “not” compared", by: "Convex", at: times.awaitingSender ?? times.checkFailed ?? times.textDelivered, failed: held && !times.withdrawn },
    { key: "you", sign: "hand", name: "You say yes", by: "You", at: s.delivered ? times.textDelivered : undefined },
    { key: "voice", sign: "voice", name: s.voiceFailed ? "No voice this time" : "The voice is recorded", by: "Hedra", at: s.delivered ? (times.audioReady ?? times.voiceFailed) : undefined, failed: s.voiceFailed },
    ...(s.video ? [{ key: "video", sign: "film" as const, name: s.videoFailed || s.voiceFailed ? "No video this time" : "The new video is made", by: "Hedra", at: times.videoReady ?? times.videoFailed, failed: s.videoFailed || s.voiceFailed }] : []),
    { key: "there", sign: "bird", name: `On ${s.name}’s phone`, by: "Convex, live", at: s.ready ? (times.videoReady ?? times.videoFailed ?? times.audioReady ?? times.voiceFailed ?? times.textDelivered) : undefined },
  ];
  // The first thing not yet reported is what is happening now. After a held or
  // withdrawn message nothing is.
  let waiting = !held;
  return rows.map(({ failed, ...row }) => {
    if (failed) return { ...row, state: "no" };
    if (row.at) return { ...row, state: "done" };
    if (!waiting) return { ...row, state: "next" };
    waiting = false;
    return { ...row, state: "now" };
  });
}
