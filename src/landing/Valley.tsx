// What stands behind the cards: a valley at first light, and the pigeon coming
// out of the sun with a message. In the air the message turns into the other
// person's language, which is all that Dūta does.
import { useState } from "react";
import examples from "../tools/examples.json";

const { wake, start, pharmacy } = examples;
// Real messages and what Dūta really made of them.
export const CARRIED = [
  { said: wake.said, lang: "es", heard: wake.languages.es.translation },
  { said: start.said, lang: "ko", heard: start.languages.ko.translation },
  { said: pharmacy.said, lang: "tl", heard: pharmacy.languages.tl.translation },
  { said: start.said, lang: "zh", heard: start.languages.zh.translation },
  { said: wake.said, lang: "hi", heard: wake.languages.hi.translation },
  { said: start.said, lang: "ar", heard: start.languages.ar.translation },
];

export function Valley() {
  const [n, setN] = useState(0);
  const { said, lang, heard } = CARRIED[n];
  return (
    <>
      <picture className="vale">
        <source media="(max-width: 900px)" srcSet="/art/valley-tall.webp" />
        <img src="/art/valley.webp" alt="" decoding="async" />
      </picture>
      {/* Each time round it carries the next one. */}
      <div className="courier" onAnimationIteration={(e) => { if (e.target === e.currentTarget) setN((n + 1) % CARRIED.length); }}>
        <div className="wing"><i /></div>
        <p className="tells"><span lang="en" dir="ltr">{said}</span><span lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>{heard} <b>✓</b></span></p>
      </div>
    </>
  );
}
