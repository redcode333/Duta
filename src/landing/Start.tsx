// The first screen: a letter opens, the tools come out of it, and its paper
// folds into the pigeon. Drawn when the site is built, so the words are in the
// page before any code, and taken over by this same code.
import { useCallback, useEffect, useRef, useState } from "react";
import { Shapes } from "../tools/Envelope";
import { Mark } from "../tools/icons";
import { Saying, type Say } from "../tools/say";
import { Tools, type LetterHandle } from "../tools/Tools";
import { Brand, type Place, type Tool } from "../tools/catalogue";
import { Valley } from "./Valley";
import "./start.css";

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

  // The header around this screen is the old page's own, so it tells this one.
  useEffect(() => {
    const speak = async (e: Event) => {
      const to = (e as CustomEvent<string>).detail;
      document.documentElement.lang = to;
      if (to === "en") return setSay({ t: english });
      const { default: words } = await import("./words.json");
      setSay({ t: (line) => (words as Record<string, string[]>)[line]?.[COLUMN[to]] ?? line });
    };
    const again = () => letter.current?.again();
    const arrive = () => {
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
      <div className="start">
        <Shapes />
        <div className="dt"><a className="skip glass" href="/app.html#/try" onClick={leave}>{t("Skip")} <Mark name="right" /></a></div>
        <Tools
          onUse={toApp}
          hero={{
            ref: letter, scene: <Valley />, front: <><p className="to">{t("to anyone, anywhere")}</p><p className="from"><small>{t("From")}</small>{t("you, in your language")}</p></>,
            words: (
              <>
                <h1 id="tools-title">{t("Be yourself in another language.")}</h1>
                <p>{t("Write it, say it or show it. Dūta carries it into their language, and stops it if the meaning changed.")}</p>
                <div className="act">
                <a className="now" href="/app.html#/try" onClick={leave}>{t("Try it now")} <Mark name="right" /></a>
                <a className="inside" href="#inside"><small>{t("Works inside")}</small><Brand app="whatsapp" />WhatsApp<Brand app="imessage" />iMessage</a>
                </div>
              </>
            ),
          }}
        />
      </div>
    </Saying.Provider>
  );
}
