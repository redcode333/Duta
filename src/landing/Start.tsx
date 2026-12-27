// The first screen: a letter opens, the tools come out of it, and its paper
// folds into the pigeon. Drawn when the site is built, so the words are in the
// page before any code, and taken over by this same code.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { LANGS, type Lang } from "../group/words";
import { remember, speaks, type Who } from "../record/people";
import { MAX_CLIP_BYTES } from "../shared/clip";
import { Starter, type Way } from "./Starter";
import { Shapes } from "../tools/Envelope";
import { Mark } from "../tools/icons";
import { Saying, type Say } from "../tools/say";
import { Tools, type LetterHandle } from "../tools/Tools";
import { Brand, type Place, type Tool } from "../tools/catalogue";
import { Valley } from "./Valley";
import "../record/studio.css";
import "./start.css";

// Fetched when it is first wanted: the page itself needs none of it.
const load = () => import("../record/Studio");
const Studio = lazy(load);

const COLUMN: Record<string, number> = { es: 0, fr: 1, hi: 2, ja: 3 };
const english: Say = (words) => words;
const PLACES: Record<Place, string> = { send: "send", group: "group", talk: "photo", chats: "chats" };
const toApp = (place: Place) => { location.href = `/app.html#/${PLACES[place]}`; };
// A link to a tool opens it.
const TOOL_LINKS: Record<string, Tool["id"]> = { say: "say", chats: "chats", whatsapp: "chats", imessage: "chats", send: "send", photo: "talk", talk: "talk", group: "group", answer: "answer", check: "check" };

export function Start() {
  const [say, setSay] = useState<{ t: Say }>({ t: english });
  const letter = useRef<LetterHandle>(null);
  const { t } = say;

  // Who the video is for, and what they speak.
  const [mine, setMine] = useState<Lang>("en");
  const [who, setWho] = useState<Who>("grandma");
  const [theirs, setTheirs] = useState<Lang>("es");
  const [studio, setStudio] = useState<{ way: Way; file?: File }>();
  const picker = useRef<HTMLInputElement>(null);
  const toWho = (next: Who) => { setWho(next); setTheirs(speaks(next, mine)); };
  const toTheirs = (next: Lang) => { setTheirs(next); remember(who, next); };
  const toMine = (next: Lang) => { setMine(next); if (next === theirs) setTheirs(speaks(who, next)); };
  const go = (way: Way) => {
    if (way === "file") { void load(); return picker.current!.click(); }
    setStudio({ way });
  };
  useEffect(() => { setTheirs(speaks("grandma", "en")); }, []);

  // The header around this screen is the old page's own, so it tells this one.
  useEffect(() => {
    const speak = async (e: Event) => {
      const to = (e as CustomEvent<string>).detail;
      document.documentElement.lang = to;
      if (LANGS.includes(to as Lang)) { setMine(to as Lang); setTheirs((now) => (now === to ? speaks(who, to as Lang) : now)); }
      if (to === "en") return setSay({ t: english });
      const { default: words } = await import("./words.json");
      setSay({ t: (line) => (words as Record<string, string[]>)[line]?.[COLUMN[to]] ?? line });
    };
    const again = () => letter.current?.again();
    const arrive = () => {
      // A link that opens the recorder, for a message or a review.
      if (location.hash === "#record") return setStudio({ way: "film" });
      if (location.hash === "#try") return setStudio({ way: "type" });
      const tool = TOOL_LINKS[location.hash.replace(/^#\/?/, "")];
      if (tool) letter.current?.open(tool);
    };
    arrive();
    addEventListener("duta:speak", speak);
    addEventListener("duta:letter", again);
    addEventListener("hashchange", arrive);
    return () => {
      removeEventListener("duta:speak", speak);
      removeEventListener("duta:letter", again);
      removeEventListener("hashchange", arrive);
    };
  }, []);

  // Skip goes straight to writing, and the page leaves as it does.
  const leave = useCallback((e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();
    const { href } = e.currentTarget;
    document.documentElement.classList.add("leaving");
    setTimeout(() => { location.href = href; }, 240);
  }, []);
  // Coming back with the browser's button shows the page as it was left.
  useEffect(() => {
    const back = () => document.documentElement.classList.remove("leaving");
    addEventListener("pageshow", back);
    return () => removeEventListener("pageshow", back);
  }, []);

  return (
    <Saying.Provider value={t}>
      <div className={studio ? "start filming" : "start"}>
        <Shapes />
        <div className="dt"><a className="skip glass" href="/app.html#/try" onClick={leave}>{t("Skip")} <Mark name="right" /></a></div>
        <input ref={picker} type="file" hidden accept="video/*,image/jpeg,image/png,image/webp" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file && file.size <= MAX_CLIP_BYTES) setStudio({ way: "file", file }); }} />
        <Tools
          paused={Boolean(studio)}
          onUse={toApp}
          hero={{
            ref: letter, scene: <Valley />, aside: <Starter who={who} theirs={theirs} mine={mine} onWho={toWho} onTheirs={toTheirs} onGo={go} />, front: <><p className="to">{t("to anyone, anywhere")}</p><p className="from"><small>{t("From")}</small>{t("you, in your language")}</p></>,
            words: (
              <>
                <h1 id="tools-title">{t("Be yourself in another language.")}</h1>
                <p>{t("Write it, say it or show it. Dūta carries it into their language, and stops it if the meaning changed.")}</p>
                <div className="act">
                <a className="now" href="#record" onClick={(e) => { e.preventDefault(); go("film"); }}>{t("Record a video")} <Mark name="right" /></a>
                <a className="inside" href="#inside"><small>{t("Works inside")}</small><Brand app="whatsapp" />WhatsApp<Brand app="imessage" />iMessage</a>
                </div>
              </>
            ),
          }}
        />
        {studio && <Suspense fallback={null}><Studio {...studio} who={who} theirs={theirs} mine={mine} onWho={toWho} onTheirs={toTheirs} onMine={toMine} onClose={() => { setStudio(undefined); if (location.hash) history.replaceState(null, "", location.pathname); }} /></Suspense>}
      </div>
    </Saying.Provider>
  );
}
