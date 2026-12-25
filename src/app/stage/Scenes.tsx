// The first thing in the app: three people anyone can talk to at once. Each is
// the real tool, with a message already written.
import { GRANDMA, LANDLORD, type SceneId } from "../../shared/scenes";
import { APPS, Brand } from "../Chats";
import { APP_NAME } from "../../../convex/lib/chatApps";
import type { Place } from "./Scene";

export const SCENES: { id: SceneId; place: Place; name: string; what: string; faces: string[] }[] = [
  { id: "landlord", place: "lobby", name: "Your landlord", what: "Speaks German", faces: [LANDLORD.face] },
  { id: "office", place: "kitchen", name: "Your team", what: "6 juniors, 6 languages", faces: ["/art/face-yuki.webp", "/art/face-diego.webp", "/art/face-lea.webp"] },
  { id: "grandma", place: "home", name: "Your grandma", what: "Spanish, by video", faces: [GRANDMA.face] },
];

export function PickScene({ now, onPick }: { now: SceneId; onPick: (to: SceneId) => void }) {
  return (
    <div lang="en" dir="ltr">
      <h1>Say it in your language. They get it in theirs.</h1>
      <div className="scenes" role="group" aria-label="Who to talk to">
        {SCENES.map((s) => (
          <button type="button" key={s.id} aria-pressed={s.id === now} onClick={() => onPick(s.id)}>
            <span className="faces" data-n={s.faces.length}>{s.faces.map((f) => <img key={f} src={f} alt="" width="56" height="56" />)}</span>
            <span><b>{s.name}</b><small>{s.what}</small></span>
          </button>
        ))}
      </div>
    </div>
  );
}

// What just came is brought clear of the bar at the bottom of the screen.
export const bringUp = (came: HTMLElement | null) =>
  came?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });

// The other way in: texting Dūta itself, with no browser after the first time.
export const Onward = ({ onChats }: { onChats: () => void }) => (
  <button type="button" className="onward" lang="en" dir="ltr" onClick={onChats}>
    {APPS.map((app) => <Brand key={app} app={app} />)}
    <span>Or text Dūta itself, in {APPS.map((app) => APP_NAME[app]).join(" or ")}</span>
  </button>
);
