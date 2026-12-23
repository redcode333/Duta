import { ConvexProvider, ConvexReactClient } from "convex/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { reactErrors } from "../sentry";
import Send from "./Send";
import "./send.css";

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL);

createRoot(document.getElementById("root")!, reactErrors).render(
  <StrictMode>
    <ConvexProvider client={convex}>
      <Send />
    </ConvexProvider>
  </StrictMode>,
);
