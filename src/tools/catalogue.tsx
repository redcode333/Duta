// The tools that work today: their words, their live picture, and what the check
// saw. Every message shown is a real one, saved from the live site
// (scripts/saved-runs/toolExamples.ts and scripts/saved-runs/siteClip.ts). A tool is added here only
// once it works there.
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import spoken from "../app/examples.json";
import clips from "./clips.json";
import saved from "./examples.json";

export const CATEGORIES = ["Say it", "Be heard", "Understand"] as const;

// What has been changed in an opened tool: which option, and whether it is broken.
export type Changed = { option: number; broken: boolean };
export const UNCHANGED: Changed = { option: 0, broken: false };

export type Control =
  | { kind: "options"; label: string; options: string[] }
  | { kind: "break"; label: string }
  | { kind: "sound"; label: string };

type Box = { label: string; text: ReactNode; good?: boolean };

// The parts of the app a tool can open.
export type Place = "send" | "group" | "talk" | "chats";

export type Tool = {
  id: "say" | "chats" | "send" | "talk" | "group" | "answer" | "check";
  place: Place;
  category: 0 | 1 | 2;
  name: string;
  line: string;
  colors: [string, string, string, string];
  facts: string[];
  picture: (changed: Changed, live: boolean) => ReactNode;
  controls: Control[];
  saw: (changed: Changed) => Box[];
};

const css = (style: Record<string, string>) => style as CSSProperties;
const In = ({ lang, children, className }: { lang: string; children: ReactNode; className?: string }) => (
  <span lang={lang} dir={lang === "ar" ? "rtl" : undefined} className={className}>{children}</span>
);

const NAMES: Record<string, string> = { tl: "Tagalog", es: "Spanish", hi: "Hindi", ar: "Arabic", ko: "Korean", zh: "Chinese" };
const names = (codes: readonly string[]) => codes.map((c) => NAMES[c]);

const TALKS = ["es", "tl", "ar"] as const;

// The clip plays only while its card is in front, and lights each word when the
// clip says it.
function Clip({ lang, live }: { lang: (typeof TALKS)[number]; live: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const line = useRef<HTMLParagraphElement>(null);
  const { words } = clips[lang];
  useEffect(() => {
    const v = video.current!;
    const spans = [...line.current!.children];
    if (!live) return;
    let frame = 0;
    let lit = -1;
    const light = () => {
      const at = v.currentTime * 1000;
      const now = words.reduce((found, w, i) => (at >= w.start && at <= w.end + 120 ? i : found), -1);
      if (now !== lit) {
        spans[lit]?.classList.remove("now");
        spans[now]?.classList.add("now");
        lit = now;
      }
      if (!v.paused) frame = requestAnimationFrame(light);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(light);
    };
    v.addEventListener("play", start);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) v.play().catch(() => {});
    return () => {
      v.removeEventListener("play", start);
      cancelAnimationFrame(frame);
      v.pause();
    };
  }, [live, words]);
  return (
    <>
      <video
        ref={video} src={live ? `/media/tools/monday-${lang}.mp4` : undefined} poster="/art/tool-photo.webp" muted loop playsInline preload="none"
        style={{ inset: 0, width: "100%", height: "100%", objectPosition: "50% 12%" }}
      />
      <div className="shade" />
      <p className="cp" lang={lang} dir={lang === "ar" ? "rtl" : undefined} ref={line}>
        {words.map((w, i) => <b key={i}>{w.text}{i < words.length - 1 ? " " : ""}</b>)}
      </p>
    </>
  );
}

const HEARS = ["tl", "es", "hi", "ar", "ko"] as const;
type Line = { translation: string; back: string };
function wake(c: Changed) {
  const lang = HEARS[c.option];
  const one: Record<string, Line> = c.broken ? saved.wakeBroken[lang].languages : saved.wake.languages;
  return { lang, ...one[lang] };
}

// The part of each saved translation that says when.
export const WHEN = { ar: "6 صباحًا", hi: "6 बजे सुबह", tl: "6 am", ko: "내일 6시", es: "6 de la mañana", zh: "早上6点" };
export const WHEN_BROKEN = "내일 5시";
const AT = [[5, 5], [60, 4], [4, 47], [68, 47], [5, 17.5], [67, 17]];

// The two messages whose voices were saved.
const SPOKEN = ["pharmacy", "wake"].map((id) => spoken.find((one) => one.id === id)!);
const WAVE = [38, 72, 54, 96, 44, 82, 100, 60, 88, 40, 70, 92, 50, 78, 34, 64, 90, 46, 74, 56, 84, 42];
type App = "whatsapp" | "imessage";
const PAIRS: [App, App][] = [["whatsapp", "imessage"], ["imessage", "whatsapp"], ["whatsapp", "whatsapp"]];
const APP_NAMES = { whatsapp: "WhatsApp", imessage: "iMessage" };
export const Brand = ({ app }: { app: App }) => <span className="brand"><img src={`/brand/${app}.svg`} alt="" /></span>;
const Chat = ({ app, style, late, children }: { app: App; style: CSSProperties; late?: boolean; children: ReactNode }) => (
  <div className={`cht ${app} pop`} style={{ ...style, ...css({ "--dl": late ? ".35s" : "0s" }) }}>
    <span className="cha"><Brand app={app} />{APP_NAMES[app]}</span>
    <p>{children}</p>
  </div>
);
const WRONG = ["", "Not sent. The “not” is gone.", "Not sent. 10 became 11.", "Not sent. Wrong door."];

export const TOOLS: Tool[] = [
  {
    id: "say", place: "send", category: 0, name: "Say it out loud", line: "You talk. They hear a voice in their language.",
    colors: ["#f3c594", "#ffecd2", "#ee9560", "#c9502c"],
    facts: ["Hold the button and talk", "It plays aloud on their phone", "No app or account for them"],
    picture: (c) => {
      const { said, translation, id } = SPOKEN[c.option];
      return (
        <>
          <div className="bit dk" style={{ left: "24cqw", right: "6cqw", top: "6cqw" }}>{said}</div>
          <img className="face" style={{ position: "absolute", left: "5cqw", top: "37cqw", width: "12cqw", height: "12cqw", boxShadow: "0 0 0 .7cqw #fff" }} src="/art/face-rosa.webp" alt="" />
          <div className="bit pop" style={{ left: "20cqw", right: "6cqw", top: "30cqw" }}>
            <span className="wv">{WAVE.map((h, i) => <i key={i} style={css({ "--h": `${h}%`, "--t": `${-i * 0.13}s` })} />)}</span>
            <In lang="tl">{translation}</In>
          </div>
          <audio src={`/media/tools/rosa-${id}.mp3`} preload="none" />
        </>
      );
    },
    controls: [{ kind: "options", label: "You say", options: ["Pharmacy", "Bedtime"] }, { kind: "sound", label: "Hear what Rosa hears" }],
    saw: (c) => {
      const { said, translation, back } = SPOKEN[c.option];
      return [
        { label: "You said", text: said },
        { label: "Rosa hears", text: <In lang="tl">{translation}</In> },
        { label: "Read back", text: back },
        { label: "Result", text: "Meaning kept. Delivered.", good: true },
      ];
    },
  },
  {
    id: "chats", place: "chats", category: 0, name: "Stay in your chats", line: "Text Dūta in WhatsApp or iMessage. It answers there.",
    colors: ["#e7dcc8", "#fbf6ec", "#b9cfb2", "#5f9a78"],
    facts: ["WhatsApp to iMessage works too", "Texts and voice notes", "Send STOP and your number is deleted"],
    picture: (c) => {
      const { language, sent } = saved.talks[0];
      const [mine, theirs] = PAIRS[c.option];
      return (
        <>
          <Chat app={mine} style={{ left: "6cqw", top: "6cqw", width: "70cqw" }}>{sent.said}</Chat>
          <Chat app={theirs} style={{ right: "6cqw", top: "39cqw", width: "70cqw" }} late><In lang={language}>{sent.translation}</In></Chat>
        </>
      );
    },
    controls: [{ kind: "options", label: "You and they use", options: ["WhatsApp to iMessage", "iMessage to WhatsApp", "WhatsApp to WhatsApp"] }],
    saw: () => {
      const { language, sent } = saved.talks[0];
      return [
        { label: "You text", text: sent.said },
        { label: "They get", text: <In lang={language}>{sent.translation}</In> },
        { label: "Read back", text: sent.back },
        { label: "Result", text: "Meaning kept. Delivered.", good: true },
      ];
    },
  },
  {
    id: "send", place: "send", category: 0, name: "Write a message", line: "They hear it in their language.",
    colors: ["#a9c3dc", "#e6eff8", "#6b97c4", "#2c5687"],
    facts: ["Type in your own language", "Read back and checked first", "Not sent if a number or “not” changed"],
    picture: (c) => {
      const { lang, translation } = wake(c);
      return (
        <>
          <div className="bit dk" style={{ left: "20cqw", right: "6cqw", top: "6cqw" }}>Please don’t wake him after <u>eight</u>.</div>
          {c.broken ? (
            <div style={{ position: "absolute", left: "6cqw", right: "12cqw", top: "28cqw", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "2.5cqw" }}>
              <div className="bit pop" style={{ position: "relative", fontSize: "5cqw" }}><In lang={lang} className="gone">{translation}</In></div>
              <span className="tg no pop" style={css({ position: "relative", "--dl": ".35s" })}>Not sent. Eight became nine.</span>
            </div>
          ) : (
            <>
              <img className="face" style={{ position: "absolute", left: "5cqw", top: "33cqw", width: "12cqw", height: "12cqw", boxShadow: "0 0 0 .7cqw #fff" }} src="/art/face-rosa.webp" alt="" />
              <div className="bit pop" style={{ left: "20cqw", right: "7cqw", top: "29cqw" }}><In lang={lang}>{translation}</In></div>
              <span className="tg ok pop" style={css({ right: "7cqw", bottom: "4cqw", "--dl": ".3s" })}>✓ Meaning checked</span>
            </>
          )}
        </>
      );
    },
    controls: [{ kind: "options", label: "Rosa hears", options: names(HEARS) }, { kind: "break", label: "Break it: turn eight into nine" }],
    saw: (c) => {
      const { lang, translation, back } = wake(c);
      return [
        { label: "You said", text: saved.wake.said },
        { label: c.broken ? "Rosa would hear" : "Rosa hears", text: <In lang={lang}>{translation}</In> },
        { label: "Read back", text: back },
        { label: "Result", text: c.broken ? "Eight became nine. Rosa gets nothing." : "Meaning kept. Delivered.", good: !c.broken },
      ];
    },
  },
  {
    id: "talk", place: "talk", category: 1, name: "Make a photo talk", line: "Type it, and your photo says it.",
    colors: ["#f0b7a0", "#ffe3d5", "#e5825f", "#b8431f"],
    facts: ["One photo, no camera needed", "Each word lights up as it is said", "You confirm it is you, or allowed"],
    picture: (c, live) => <Clip lang={TALKS[c.option]} live={live} />,
    controls: [{ kind: "options", label: "He speaks", options: names(TALKS) }, { kind: "sound", label: "Hear him" }],
    saw: (c) => {
      const lang = TALKS[c.option];
      return [
        { label: "He typed", text: clips[lang].said },
        { label: "They hear", text: <In lang={lang}>{clips[lang].translation}</In> },
        { label: "Read back", text: clips[lang].back },
        { label: "Result", text: "Meaning kept. Sent.", good: true },
      ];
    },
  },
  {
    id: "group", place: "group", category: 1, name: "Tell a group", line: "Say it once. Everyone gets their own language.",
    colors: ["#d9b3ae", "#f8e4dd", "#b0717a", "#6d404e"],
    facts: ["One message, every language", "A wrong one is held, the rest go", "Admins, nicknames, hidden numbers"],
    picture: (c) => (
      <>
        {Object.entries(WHEN).map(([lang, when], i) => {
          const wrong = c.broken && lang === "ko";
          return (
            <span
              key={lang} className="bit pop"
              style={css({
                left: `${AT[i][0]}cqw`, top: `${AT[i][1]}cqw`, padding: "2.2cqw 3.2cqw", fontSize: "4.8cqw", borderRadius: "4cqw", "--dl": `${i * 0.07}s`,
                ...(wrong && { background: "#ffe1d7", color: "#a13413" }),
              })}
            >
              <In lang={lang}>{wrong ? WHEN_BROKEN : when}</In>
            </span>
          );
        })}
        <div className="bit dk" style={{ left: "20cqw", top: "31cqw", width: "60cqw", textAlign: "center", padding: "3cqw 2cqw", fontSize: "6cqw" }}>We start at 6 am</div>
        <span className={`tg ${c.broken ? "no" : "ok"}`} style={{ left: "50%", transform: "translateX(-50%)", bottom: "3.5cqw" }}>
          {c.broken ? "5 sent, Korean held" : "✓ 6 languages checked"}
        </span>
      </>
    ),
    controls: [{ kind: "break", label: "Break one: make the Korean say 5" }],
    saw: (c) => {
      const korean = (c.broken ? saved.startBroken : saved.start).languages.ko;
      return [
        { label: "You said", text: saved.start.said },
        { label: "Korean", text: <In lang="ko">{korean.translation}</In> },
        { label: "Read back", text: korean.back },
        { label: "Result", text: c.broken ? "Korean held. The other five are sent." : "All six are sent.", good: !c.broken },
      ];
    },
  },
  {
    id: "answer", place: "send", category: 2, name: "Hear their answer", line: "They reply in their language. You get it in yours.",
    colors: ["#b9c8a6", "#eaf1dd", "#7f9f74", "#41684a"],
    facts: ["They tap once and talk", "Their own words stay underneath", "Checked on the way back too"],
    picture: (c) => {
      const { language, sent, reply } = saved.talks[c.option];
      return (
        <>
          <div className="bit dk" style={{ left: "26cqw", right: "6cqw", top: "6cqw", fontSize: "4.8cqw" }}>{sent.said}</div>
          <div className="bit pop" style={{ left: "6cqw", right: "16cqw", top: "29cqw", padding: "4.4cqw 5cqw", fontSize: "6cqw" }}>
            {reply.translation}
            <small style={{ marginTop: "2cqw" }}><In lang={language}>{reply.said}</In></small>
          </div>
        </>
      );
    },
    controls: [{ kind: "options", label: "They speak", options: names(saved.talks.map((one) => one.language)) }],
    saw: (c) => {
      const { language, reply } = saved.talks[c.option];
      return [
        { label: "They said", text: <In lang={language}>{reply.said}</In> },
        { label: "You read", text: reply.translation },
        { label: "Read back", text: <In lang={language}>{reply.back}</In> },
        { label: "Result", text: "Meaning kept. Delivered.", good: true },
      ];
    },
  },
  {
    id: "check", place: "send", category: 2, name: "Catch a wrong word", line: "If the meaning changed, it is not sent.",
    colors: ["#ecd29c", "#fdf1d3", "#dba548", "#94631b"],
    facts: ["Every “not”, number and name", "Read back by a second model", "Only you are told, never them"],
    picture: (c) => {
      const { said, back, delivered } = saved.wrong[c.option];
      return (
        <>
          <div className="bit dk" style={{ left: "6cqw", right: "6cqw", top: "6cqw" }}>{said}</div>
          <div style={{ position: "absolute", left: "6cqw", right: "6cqw", top: "31cqw", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "3cqw" }}>
            <div className="bit pop" style={{ position: "relative" }}><span className={delivered ? "" : "gone"}>{back}</span></div>
            <span className={`tg ${delivered ? "ok" : "no"} pop`} style={css({ position: "relative", "--dl": ".3s" })}>{delivered ? "✓ Meaning checked" : WRONG[c.option]}</span>
          </div>
        </>
      );
    },
    controls: [{ kind: "options", label: "Try to break it", options: ["As you said it", "Lose the “not”", "10 becomes 11", "Back becomes front"] }],
    saw: (c) => {
      const { said, translation, back, delivered } = saved.wrong[c.option];
      return [
        { label: "You said", text: said },
        { label: delivered ? "They hear" : "They would hear", text: <In lang="es">{translation}</In> },
        { label: "Read back", text: back },
        { label: "Result", text: delivered ? "Meaning kept. Delivered." : "The meaning changed. They get nothing.", good: delivered },
      ];
    },
  },
];

// A tool's picture, scaled by its own width. `near` is false until the section
// is close, so nothing is fetched for a page nobody has scrolled.
export function Picture({ tool, changed = UNCHANGED, live = false, near = true }: { tool: Tool; changed?: Changed; live?: boolean; near?: boolean }) {
  const [a, b, c, d] = tool.colors;
  return (
    <div className="a" style={css({ "--m1": a, "--m2": b, "--m3": c, "--m4": d })}>
      <div className="bg" />
      {near && tool.picture(changed, live)}
    </div>
  );
}
