import { ConvexProvider, ConvexReactClient } from "convex/react";
import { Component, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { reactErrors, reportError } from "../sentry";
import "./frame.css";
import App from "./App";
import "./app.css";

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL);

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
    return (
      <div className="duta broken" role="alert">
        <p>Something went wrong. Please try again.</p>
        <button className="btn" onClick={() => location.reload()}>Reload</button>
      </div>
    );
  }
}

// From the landing page, the writing comes up to meet you.
if (document.referrer === `${location.origin}/`) document.documentElement.classList.add("arriving");

createRoot(document.getElementById("root")!, reactErrors).render(
  <StrictMode>
    <ConvexProvider client={convex}>
      <Broken>
        <App />
      </Broken>
    </ConvexProvider>
  </StrictMode>,
);
