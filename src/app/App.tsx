// The app: writing first, everything else one scroll below or in the menu.
import { useCallback, useEffect, useState } from "react";
import { useStore } from "../group/store";
import type { Place as Home } from "../tools/catalogue";
import { Tools } from "../tools/Tools";
import { Chats } from "./Chats";
import { Icon } from "./icons";
import { Menu } from "./Menu";
import { Show } from "./Show";
import type { Target } from "./To";
import { Write } from "./Write";

type Place = Home | "tools" | "show";
const placeIn = (hash: string): Place => {
  if (/^#\/(two-screens|judges)/.test(hash)) return "show";
  const [, name] = hash.match(/^#\/(\w+)/) ?? [];
  return name === "group" || name === "tools" || name === "chats" ? name : name === "photo" ? "talk" : "send";
};
const HASH: Record<Place, string> = { send: "#/send", group: "#/group", talk: "#/photo", chats: "#/chats", tools: "#/tools", show: "#/two-screens" };
const ROSA: Target = { kind: "person", letter: "nanny" };

export default function App() {
  const store = useStore();
  const group = (): Target => {
    const secret = store.current ?? store.secrets.at(-1);
    return secret ? { kind: "group", secret } : { kind: "sample" };
  };
  const [place, setPlace] = useState<Place>(() => placeIn(location.hash));
  const [target, setTarget] = useState<Target>(() => (place === "group" ? group() : ROSA));
  const [menu, setMenu] = useState(false);
  const [below, setBelow] = useState(false);

  const go = useCallback((to: Place) => {
    history.replaceState(null, "", HASH[to]);
    setPlace(to);
    if (to === "tools") {
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      // After the menu has let go of the page.
      requestAnimationFrame(() => document.getElementById("tools")?.scrollIntoView({ behavior: calm ? "auto" : "smooth" }));
      return;
    }
    if (to === "chats" || to === "show") return scrollTo(0, 0);
    if (to === "group") setTarget(group());
    else setTarget((old) => (old.kind === "person" ? old : ROSA));
    scrollTo(0, 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);

  useEffect(() => {
    const changed = () => go(placeIn(location.hash));
    addEventListener("hashchange", changed);
    return () => removeEventListener("hashchange", changed);
  }, [go]);
  useEffect(() => { if (place === "tools") go("tools"); /* once, for a link straight there */ }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const tools = document.getElementById("tools")!;
    const seen = new IntersectionObserver(([e]) => setBelow(e.isIntersecting && e.intersectionRatio > 0.4), { threshold: [0, 0.4, 0.6] });
    seen.observe(tools);
    return () => seen.disconnect();
  }, []);

  return (
    <div className={below ? "duta below" : "duta"}>
      <header><a className="mark" href="/" aria-label="Dūta, the first page">DŪTA</a></header>
      <Menu open={menu} onOpen={setMenu} now={place === "show" ? undefined : place === "chats" ? "chats" : target.kind !== "person" ? "group" : place === "talk" ? "talk" : "send"} onGo={go} />
      <main>
        <div className="first">
          {place === "chats" ? <Chats /> : place === "show" ? <Show onGo={go} /> : <Write
            target={target} photoFirst={place === "talk"} running={!below && !menu}
            onChange={(t) => { setTarget(t); const to = t.kind === "person" ? "send" : "group"; setPlace(to); history.replaceState(null, "", HASH[to]); }}
          />}
          <a className="peek" href="#/tools" onClick={(e) => { e.preventDefault(); go("tools"); }}>See everything Dūta can do <Icon name="down" size={18} /></a>
        </div>
        <Tools paused={menu} onUse={go} />
      </main>
    </div>
  );
}
