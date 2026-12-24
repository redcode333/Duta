// The landing page. It is drawn once when the site is built, so every word is
// in the page before any code has loaded, and taken over by this same code.
import { useCallback, useEffect, useRef, useState } from "react";
import { Menu } from "../app/Menu";
import "../app/frame.css";
import { Mark } from "../tools/icons";
import { Shapes } from "../tools/Envelope";
import { Saying, type Say } from "../tools/say";
import { Tools, type LetterHandle } from "../tools/Tools";
import type { Tool } from "../tools/catalogue";
import { Arrive } from "./Arrive";
import { Closing } from "./Closing";
import { People } from "./People";
import { Wrong } from "./Wrong";
import "./site.css";

const LANGUAGES = [["en", "English"], ["es", "Español"], ["fr", "Français"], ["hi", "हिन्दी"], ["ja", "日本語"]] as const;
type Code = (typeof LANGUAGES)[number][0];
const COLUMN = { es: 0, fr: 1, hi: 2, ja: 3 } as const;
const english: Say = (words) => words;

const PLACES: Record<Tool["id"], string> = { send: "send", group: "group", talk: "photo" };
const toApp = (tool: Tool["id"]) => { location.href = `/app.html#/${PLACES[tool]}`; };

// A link to a tool opens it. Links to sections of the page before this one still arrive.
const TOOL_LINKS: Record<string, Tool["id"]> = { send: "send", group: "group", talk: "talk", photo: "talk" };
const OLD_LINKS: Record<string, string> = { everything: "tools", features: "tools", messenger: "tools", how: "wrong", when: "people", world: "people", wx: "arrive", honest: "limits" };

const FACTS = [
  ["It misses tone", "A joke can land flat, and a kind sentence can come out colder than you meant."],
  ["It stops some good messages", "In our last test it held 6 of 60 that were fine. When it isn’t sure, it asks you, not them."],
  ["It still gets a few wrong", "Of the 54 it delivered in that test, 2 had a wrong phrase. We list them in the project log."],
  ["It speaks seven languages", "English, Spanish, Tagalog, Arabic, Chinese, Korean and Hindi."],
];

export function Site() {
  const [code, setCode] = useState<Code>("en");
  const [say, setSay] = useState<{ t: Say }>({ t: english });
  const [menu, setMenu] = useState(false);
  const [below, setBelow] = useState(false);
  const letter = useRef<LetterHandle>(null);
  const { t } = say;

  const speak = async (to: Code) => {
    if (to === "en") setSay({ t: english });
    else {
      const { default: words } = await import("./words.json");
      if (to === "ja" && !document.getElementById("noto-jp")) {
        const font = Object.assign(document.createElement("link"), { id: "noto-jp", rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400..600&display=swap" });
        document.head.append(font);
      }
      setSay({ t: (e) => (words as Record<string, string[]>)[e]?.[COLUMN[to]] ?? e });
    }
    setCode(to);
    document.documentElement.lang = to;
  };

  useEffect(() => {
    const arrive = () => {
      const name = location.hash.replace(/^#\/?/, "");
      if (TOOL_LINKS[name]) letter.current?.open(TOOL_LINKS[name]);
      else if (OLD_LINKS[name]) document.getElementById(OLD_LINKS[name])?.scrollIntoView();
    };
    arrive();
    addEventListener("hashchange", arrive);
    const top = document.getElementById("tools")!;
    const past = new IntersectionObserver(([e]) => setBelow(!e.isIntersecting), { rootMargin: "-90px 0px 0px" });
    past.observe(top);
    return () => {
      removeEventListener("hashchange", arrive);
      past.disconnect();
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

  const languages = (
    <select className="lang" aria-label={t("Language")} value={code} onChange={(e) => void speak(e.target.value as Code)}>
      {LANGUAGES.map(([c, name]) => <option key={c} value={c} lang={c}>{name}</option>)}
    </select>
  );
  return (
    <Saying.Provider value={t}>
      <div className={`duta site${below ? " sc" : ""}`}>
        <Shapes />
        <div className="dt"><a className="skip glass" href="/app.html#/send" onClick={leave}>{t("Skip")} <Mark name="right" /></a></div>
        <header>
          <a className="mark" href="#tools" aria-label={t("Dūta, home")}>DŪTA</a>
          {languages}
          <a className="opn" href="/app.html#/send" onClick={leave}>{t("Open Dūta")}</a>
        </header>
        <Menu open={menu} onOpen={setMenu} now="send" onGo={(to) => (to === "tools" ? document.getElementById("tools")!.scrollIntoView() : toApp(to))}>
          {languages}
        </Menu>
        <main className="dt">
          <Tools
            paused={menu} onUse={toApp}
            hero={{
              ref: letter, to: t("To someone who says it differently"),
              words: (
                <>
                  <h1 id="tools-title">{t("Be yourself in another language.")}</h1>
                  <p>{t("Write it, say it or show it. Dūta carries it into their language, and stops it if the meaning changed.")}</p>
                </>
              ),
            }}
          />
          <Wrong />
          <People />
          <Arrive />
          <section className="sec" id="limits" aria-labelledby="limits-title">
            <h2 id="limits-title">{t("What it can’t do yet.")}</h2>
            <div className="fct">{FACTS.map(([name, words]) => <div key={name}><b>{t(name)}</b><p>{t(words)}</p></div>)}</div>
          </section>
          <Closing onOpen={leave} onAgain={() => letter.current?.again()} />
        </main>
      </div>
    </Saying.Provider>
  );
}
