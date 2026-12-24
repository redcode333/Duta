// Run when the site is built (vite.config.ts): the page as HTML, and the letters
// it needs from each of the large fonts.
import { renderToString } from "react-dom/server";
import clips from "../tools/clips.json";
import tools from "../tools/examples.json";
import { Site } from "./Site";
import examples from "./examples.json";

const words = JSON.stringify([clips, tools, examples]);
const letters = (script: RegExp) => [...new Set(words.match(script))].sort().join("");
export const page = () => renderToString(<Site />);
export const fonts = (["Noto Sans SC", "Noto Sans KR", "Noto Sans Arabic"] as const).map((name) => {
  const text = letters(name === "Noto Sans SC" ? /[\p{Script=Han}，。]/gu : name === "Noto Sans KR" ? /\p{Script=Hangul}/gu : /[\p{Script=Arabic}،؟]/gu);
  return `https://fonts.googleapis.com/css2?family=${name.replaceAll(" ", "+")}:wght@400..500&text=${encodeURIComponent(text)}&display=swap`;
});
