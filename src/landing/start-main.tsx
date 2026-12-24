import { hydrateRoot } from "react-dom/client";
import { Start } from "./Start";

// The code has arrived, so the letter no longer needs its way out.
clearTimeout((window as { letterWait?: number }).letterWait);
hydrateRoot(document.getElementById("start")!, <Start />);
