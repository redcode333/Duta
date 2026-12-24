// The tools that work today: their words, their live picture, and what the check
// saw. Every message shown is a real one, saved from the live site
// (scripts/toolExamples.ts and scripts/siteClip.ts). A tool is added here only
// once it works there.
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import clips from "./clips.json";
import saved from "./examples.json";

export const CATEGORIES = ["Be heard", "Say it", "Understand"] as const;

// What has been changed in an opened tool: which option, and whether it is broken.
export type Changed = { option: number; broken: boolean };
export const UNCHANGED: Changed = { option: 0, broken: false };

export type Control =
  | { kind: "options"; label: string; options: string[] }
  | { kind: "break"; label: string }
  | { kind: "sound"; label: string };

type Box = { label: string; text: ReactNode; good?: boolean };

export type Tool = {
  id: "talk" | "send" | "group";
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

export const TOOLS: Tool[] = [
  {
    id: "talk", category: 0, name: "Make a photo talk", line: "Type it, and your photo says it.",
    colors: ["#f3bfcb", "#ffe3e6", "#e58ba4", "#c45c80"],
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
    id: "send", category: 1, name: "Send a message", line: "They hear it in their language.",
    colors: ["#bcd8f0", "#e4f1ff", "#7fb0e6", "#4a78c4"],
    facts: ["Talk or type in your language", "Read back and checked first", "Not sent if a number or “not” changed"],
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
    id: "group", category: 1, name: "Tell a group", line: "Say it once. Everyone gets their own language.",
    colors: ["#cbc2f4", "#ece6ff", "#9a86e8", "#6a55c0"],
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
