import { ConvexProvider, ConvexReactClient } from "convex/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { reactErrors } from "../sentry";
import Phone from "./Phone";
import "./phone.css";

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL);

createRoot(document.getElementById("root")!, reactErrors).render(
  <StrictMode>
    <ConvexProvider client={convex}>
      <Phone />
    </ConvexProvider>
  </StrictMode>,
);
