import { ConvexProvider, ConvexReactClient } from "convex/react";
import { Component, StrictMode, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { reactErrors, reportError } from "../sentry";
import App from "./App";
import { Join } from "./Join";
import { Poster } from "./Poster";
import { useStore } from "./store";
import { words, type Lang } from "./words";
import "./group.css";

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL);

const useHash = () =>
  useSyncExternalStore(
    (l) => {
      window.addEventListener("hashchange", l);
      return () => window.removeEventListener("hashchange", l);
    },
    () => location.hash,
  );

function Page() {
  const hash = useHash();
  const store = useStore();
  const join = hash.match(/^#join=(\w+)/)?.[1];
  useEffect(() => {
    if (join) document.title = "Dūta groups: join";
  }, [join]);
  if (join) return <Join code={join} />;
  if (hash === "#poster" && store.current) return <Poster secret={store.current} />;
  return <App tryIt={hash === "#try"} />;
}

// A query that fails shows here rather than leaving a blank page.
class Broken extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch(error: unknown) {
    reportError(error);
  }
  render() {
    if (!this.state.broken) return this.props.children;
    const t = words((document.documentElement.lang || "en") as Lang);
    return (
      <div className="state full" role="alert">
        <p>{t("broken")}</p>
        <button className="btn" onClick={() => location.reload()}>{t("reload")}</button>
      </div>
    );
  }
}

createRoot(document.getElementById("root")!, reactErrors).render(
  <StrictMode>
    <ConvexProvider client={convex}>
      <Broken>
        <Page />
      </Broken>
    </ConvexProvider>
  </StrictMode>,
);
