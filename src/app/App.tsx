// The app: one stage. Choosing a tool changes the place, the phone in it and
// what can be done; everything else is one scroll below.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { PAIR_SCENES, type SceneId } from "../shared/scenes";
import { useSession } from "../shared/talk";
import type { Place as Home } from "../tools/catalogue";
import { Tools } from "../tools/Tools";
import { Icon } from "./icons";
import { Menu } from "./Menu";
import { usePair } from "./Speak";
import { BringPhones, CrewScreen, CrewTool, useCrew } from "./stage/Crew";
import { ChatScreen, ChatsTool, firstApp } from "./stage/ChatsTool";
import { HoldIt, PairTool, personFor, TheirScreen } from "./stage/Pair";
import { Scene } from "./stage/Scene";
import { Onward, PickScene, SCENES } from "./stage/Scenes";
import { Mark, TOOLS_HERE, type ToolId } from "./stage/tools";
import "./stage/stage.css";

const FROM_MENU: Record<Home | "check", ToolId> = { send: "talk", group: "group", talk: "photo", chats: "chats", check: "catch" };
const TO_MENU: Record<ToolId, Home | undefined> = { talk: "send", group: "group", photo: "talk", chats: "chats", catch: undefined, try: undefined };
const toolIn = (hash: string): ToolId | "tools" => {
  if (/^#\/two-screens\/crew/.test(hash)) return "group";
  // An invite to a chat, even when the end of its link was lost.
  if (!hash && new URLSearchParams(location.search).has("join")) return "chats";
  const [, name] = hash.match(/^#\/(\w+)/) ?? [];
  return name === "tools" ? "tools" : (TOOLS_HERE.find((t) => t.hash === name)?.id ?? "try");
};

const sceneIn = (): SceneId => SCENES.find((s) => location.hash === `#/try/${s.id}`)?.id ?? "landlord";

export default function App() {
  const [tool, setTool] = useState<ToolId>(() => { const t = toolIn(location.hash); return t === "tools" ? "try" : t; });
  const [menu, setMenu] = useState(false);
  const [below, setBelow] = useState(false);
  const [live, setLive] = useState(false);
  const [app, setApp] = useState(firstApp);
  const [pair, choose] = usePair();
  const [scene, setScene] = useState<SceneId>(sceneIn);
  const here = TOOLS_HERE.find((t) => t.id === tool)!;
  const trying = tool === "try" ? SCENES.find((s) => s.id === scene)! : undefined;
  const one = trying && PAIR_SCENES.find((s) => s.id === scene);

  // Mistakes are planted in English messages to Rosa, whatever is chosen above.
  const catching = tool === "catch";
  const person = one ?? personFor(catching ? "tl" : pair.theirs);
  // Two people who share a language have nothing to carry across.
  const mine = catching || one?.code === pair.mine ? "en" : pair.mine;
  const [round, setRound] = useState(0);
  const { code, error, renew } = useSession(person.letter, mine, person.letter === "someone" ? pair.theirs : undefined, "stage");
  const site = useCrew(tool === "group");
  const office = useCrew(trying?.id === "office", "office");
  const crew = trying ? office : site;
  const crowd = tool === "group" || trying?.id === "office";
  const two = Boolean(one) || tool === "talk" || tool === "photo" || catching;
  const kind = one ? (one.id === "grandma" ? "photo" : "talk") : (tool as "talk");

  const toTools = useCallback(() => {
    history.replaceState(null, "", "#/tools");
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // After the menu has let go of the page.
    requestAnimationFrame(() => document.getElementById("tools")?.scrollIntoView({ behavior: calm ? "auto" : "smooth" }));
  }, []);
  const go = useCallback((to: ToolId, hash = `#/${TOOLS_HERE.find((t) => t.id === to)!.hash}`) => {
    history.replaceState(null, "", hash);
    setTool(to);
    scrollTo(0, 0);
  }, []);
  const pick = (to: SceneId) => { history.replaceState(null, "", `#/try/${to}`); setScene(to); };
  const scenes = trying && <PickScene now={trying.id} onPick={pick} />;
  const fromMenu = (to: Home | "tools" | "check") => (to === "tools" ? toTools() : go(FROM_MENU[to]));

  useEffect(() => {
    const changed = () => { const to = toolIn(location.hash); if (to === "tools") toTools(); else { setApp(firstApp()); if (to === "try") setScene(sceneIn()); go(to, location.hash); } };
    addEventListener("hashchange", changed);
    return () => removeEventListener("hashchange", changed);
  }, [go, toTools]);
  // A link straight to the tools: what is above them is still taking its size.
  useEffect(() => {
    if (toolIn(location.hash) !== "tools") return;
    const hold = new ResizeObserver(() => document.getElementById("tools")!.scrollIntoView());
    const letGo = () => hold.disconnect();
    hold.observe(document.querySelector(".theatre")!);
    for (const touched of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(touched, letGo, { once: true, passive: true });
    const later = setTimeout(letGo, 4000);
    return () => { letGo(); clearTimeout(later); };
  }, []);
  // A new person has not been sent anything.
  useEffect(() => setLive(false), [person.letter, pair.theirs, mine]);
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => setBelow(e.isIntersecting && e.intersectionRatio > 0.4), { threshold: [0, 0.4, 0.6] });
    seen.observe(document.getElementById("tools")!);
    return () => seen.disconnect();
  }, []);

  return (
    <div className={below ? "duta below" : "duta on-stage"}>
      <header><a className="mark" href="/" aria-label="Dūta, the first page">DŪTA</a></header>
      <Menu open={menu} onOpen={setMenu} now={TO_MENU[tool]} onGo={fromMenu} />
      <main>
        <Scene
          place={trying?.place ?? here.place}
          screen={two ? <TheirScreen key={code ?? "none"} kind={kind} code={code} live={live} mine={mine} person={person} scene={one} /> : crowd ? <CrewScreen crew={crew} /> : <ChatScreen app={app} />}
          beside={two ? <HoldIt key={code ?? "none"} code={code} mine={mine} person={person} /> : crowd ? <BringPhones crew={crew} /> : undefined}
        >
          {two ? (
            <PairTool key={`${tool} ${person.letter} ${person.code} ${mine} ${round}`} kind={kind} title={here.title} line={here.line} scene={one} pair={one ? { mine, theirs: one.code } : pair} choose={choose} person={person} code={code} closed={error} onLive={() => setLive(true)} onNew={() => { setLive(false); renew(); setRound((n) => n + 1); }}>{scenes}</PairTool>
          ) : crowd ? (
            <CrewTool key={`${crew.kind} ${crew.secret ?? "new"}`} title={here.title} line={here.line} crew={crew}>{scenes}</CrewTool>
          ) : (
            <ChatsTool title={here.title} line={here.line} app={app} setApp={setApp} />
          )}
          {trying && <Onward onChats={() => go("chats")} />}
          <a className="peek" href="#/tools" onClick={(e) => { e.preventDefault(); toTools(); }}>See everything Dūta can do <Icon name="down" size={18} /></a>
        </Scene>
        <Dock tool={tool} hidden={below} onGo={go} />
        <Tools paused={menu} onUse={fromMenu} />
      </main>
    </div>
  );
}

function Dock({ tool, hidden, onGo }: { tool: ToolId; hidden: boolean; onGo: (to: ToolId) => void }) {
  const bar = useRef<HTMLElement>(null);
  const pill = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const on = bar.current?.querySelector<HTMLElement>("[aria-current=page]");
      if (!on || !pill.current) return;
      pill.current.style.width = `${on.offsetWidth}px`;
      pill.current.style.transform = `translateX(${on.offsetLeft}px)`;
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(bar.current!);
    return () => watch.disconnect();
  }, [tool]);
  return (
    <nav ref={bar} className={hidden ? "switch gone" : "switch"} aria-label="Tools" inert={hidden}>
      <i className="slide" ref={pill} />
      {TOOLS_HERE.map((t) => (
        <button type="button" key={t.id} aria-current={t.id === tool ? "page" : undefined} onClick={() => onGo(t.id)}>
          <Mark>{t.mark}</Mark><span>{t.name}</span>
        </button>
      ))}
    </nav>
  );
}
