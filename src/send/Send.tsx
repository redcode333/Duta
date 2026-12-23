// The send screen, from design/Try.dc.html. The design shows sample results;
// here a result appears only when the backend returns one.
import { useState } from "react";
import { sendLetter, type Outcome } from "./backend";

const LETTERS = [
  { who: "A client", place: "Mexico City, in Spanish", stamp: "/art/st1.webp", phone: "theirs", message: "Delivery is Saturday, not Friday." },
  { who: "Rosa, the nanny", place: "At home with the baby, in Tagalog", stamp: "/art/st2.webp", phone: "hers", message: "Please don't wake him after eight, even if I call." },
  { who: "The crew", place: "On site, in Arabic", stamp: "/art/st3.webp", phone: "theirs", message: "Wages are paid on Saturday, not Friday." },
];

export default function Send() {
  const [picked, setPicked] = useState(0);
  const [outcome, setOutcome] = useState<Outcome>();
  const [sending, setSending] = useState(false);
  const active = LETTERS[picked];
  const delivered = outcome?.kind === "delivered";

  async function send() {
    setSending(true);
    setOutcome(await sendLetter(active.message));
    setSending(false);
  }

  return (
    <main className="page">
      <div className="sky">
        <img className="slit" src="/art/slit.webp" alt="" />
        <div className="carry" style={{ transform: `translateX(${delivered ? 70 : 16}%)` }}>
          <div>
            <div className="pigeon" role="img" aria-label="A letter folded into a paper bird" />
          </div>
        </div>
        <a className="home" href="/">
          <img src="/art/word.webp" alt="Dūta, back to the start" />
        </a>
      </div>

      <div className="body">
        <h1>Who needs to understand you?</h1>
        <div className="cards">
          {LETTERS.map((letter, i) => (
            <button key={letter.who} className="pick" aria-pressed={i === picked} onClick={() => { setPicked(i); setOutcome(undefined); }}>
              <img src={letter.stamp} alt="" />
              <span>
                <span className="who">{letter.who}</span>
                <span className="place">{letter.place}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="pair">
          <section className="letter">
            <h2>Your letter</h2>
            <p>{active.message}</p>
            <div className="actions">
              <button className="pill go" onClick={send} disabled={sending}>{sending ? "On its way" : "Let it go"}</button>
              <button className="own" disabled title="Recording is not connected yet">Say your own</button>
            </div>
          </section>

          <section className="result" aria-live="polite">
            {!outcome && <p className="lead">There is a trap in this letter. Let it go and see who drops it.</p>}
            {outcome?.kind === "not-connected" && <p className="lead">Sending is not connected yet. Nothing was sent.</p>}
            {outcome?.kind === "held" && <p className="lead">Not delivered. {outcome.why}</p>}
            {outcome?.kind === "delivered" && (
              <>
                <p className="label">Dūta delivered</p>
                <p className="duta" dir="auto">{outcome.translation}</p>
                <p className="means">It came back as: {outcome.backTranslation}</p>
              </>
            )}
          </section>
        </div>

        <section className="other">
          <div className="qr">Live session QR</div>
          <div>
            <h2>Now stand at the other door</h2>
            <p>Scan this and your phone becomes {active.phone}. Hear the letter arrive, answer out loud, and watch your reply fly back here.</p>
          </div>
          <a className="pill side" href="/phone.html">See their side</a>
        </section>
      </div>
    </main>
  );
}
