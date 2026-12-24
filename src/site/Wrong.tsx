// "Try to make it say the wrong thing." Four real results from the live site
// (scripts/siteExamples.ts): one right translation, and three with a planted mistake.
import { useState } from "react";
import { useSay } from "../tools/say";
import { wrong } from "./examples.json";

// What to press, what happened, and the words of the translation that are wrong.
export const PICKS = [
  { pick: "Leave it right", verdict: "Delivered.", why: "Everything you said is still there." },
  { pick: "Lose the “don’t”", verdict: "Stopped.", why: "“Don’t” went missing. They hear nothing.", mark: "Abra" },
  { pick: "Change the time", verdict: "Stopped.", why: "10 became 11. They hear nothing.", mark: "11" },
  { pick: "Pick the wrong door", verdict: "Stopped.", why: "Back became front. They hear nothing.", mark: "principal" },
];

export function Wrong() {
  const t = useSay();
  // Nothing moves until something has been picked.
  const [{ at, picked }, pick] = useState({ at: 0, picked: false });
  const { verdict, why, mark } = PICKS[at];
  const { said, translation, back, delivered } = wrong[at];
  const [before, after] = mark ? translation.split(mark) : [translation];
  const change = picked ? "ch" : "";
  return (
    <section className="sec" id="wrong" aria-labelledby="wrong-title">
      <h2 id="wrong-title">{t("Try to make it say the wrong thing.")}</h2>
      <p className="ld">{t("Pick a mistake for the translator to make. Dūta reads the translation back and compares it with what you said, before anyone hears a word.")}</p>
      <div className="brk" style={{ "--bk": delivered ? "#cfe6cf" : "#ffc9b6" } as React.CSSProperties}>
        <div className="tri">
          <div className="slab glass"><small>{t("You say")}</small><p lang="en">{said}</p></div>
          <div className="slab glass">
            <small>{t(delivered ? "They hear, in Spanish" : "They would have heard")}</small>
            <p key={at} lang="es" className={change}>{before}{mark && <><mark>{mark}</mark>{after}</>}</p>
          </div>
        </div>
        <div className={delivered ? "vd" : "vd no"} aria-live="polite">
          <span key={at} className={change}><b>{t(verdict)}</b> {t(why)}</span>
          <small>{t("Read back")}: <span lang="en">“{back}”</span></small>
        </div>
        <div className="pick" role="group" aria-label={t("Mistake to make")}>
          {PICKS.map((p, i) => <button type="button" key={p.pick} aria-pressed={i === at} onClick={() => pick({ at: i, picked: true })}>{t(p.pick)}</button>)}
        </div>
      </div>
    </section>
  );
}
