// The guided demo: this screen is yours, and Rosa's phone is live beside it.
// Scan the code and the phone in your hand is hers too.
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Qr } from "../group/ui";
import { plainError, useSession } from "../talk";
import { timeline } from "../view";
import { Step } from "./Chats";
import { Crew } from "./Crew";
import { proofOf } from "./Example";
import { Proof } from "./Hear";
import { Voice } from "./Voice";

export const CREW_KEY = "duta-crew-demo";
const ROOM = "two-screens";
const KEY = `duta-nanny-en-${ROOM}`;
const DAY = new Intl.DateTimeFormat("en", { day: "numeric", month: "long", timeZone: "UTC" });

export const SAVED_ON = (on: string) => `A saved run from ${DAY.format(new Date(on))}. Today’s live budget is used up.`;

// The stages worth a visitor's time, and who does each.
const LABEL: Record<string, string> = { backTranslated: "Read back", textDelivered: "Checked", checkFailed: "Held", audioReady: "Voice", transcribed: "Heard" };
const WHO: Record<string, string> = {
  translated: "Hedra", backTranslated: "Hedra", textDelivered: "Convex", checkFailed: "Convex", audioReady: "Hedra", transcribed: "AssemblyAI",
};

function Ran({ times, on }: { times: Record<string, number>; on?: string }) {
  if (on) return <p className="ran"><small>{SAVED_ON(on)}</small></p>;
  const ran = timeline(times).filter((s) => s.key in WHO);
  return (
    <ul className="ran" aria-label="What ran, and when">
      {ran.map((s) => <li key={s.key}><small>{LABEL[s.key] ?? s.label}, {WHO[s.key]}</small> <b>{s.seconds.toFixed(1)} s</b></li>)}
    </ul>
  );
}

// One set message, from the press of its button to its verdict.
function useRun(code: string | undefined, step: "send" | "break") {
  const run = useMutation(api.show.run);
  const [id, setId] = useState<Id<"messages">>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const found = useQuery(api.demo.getMessage, code && id ? { demoCode: code, messageId: id } : "skip");
  const go = async (recorded?: boolean) => {
    setBusy(true);
    setError(undefined);
    try {
      setId(await run({ demoCode: code!, step, recorded }));
    } catch (failure) {
      setError(plainError(failure));
    }
    setBusy(false);
  };
  const verdict = found?.message.verdict;
  // Held because a model did not answer, not because of a wrong word.
  const unlucky = verdict === "fail" && (step === "send" || !found!.checks.some((c) => !c.passed && !c.notChecked));
  return { found, go, error, unlucky, waiting: busy || Boolean(id && (!found || verdict === "pending")), done: Boolean(verdict && verdict !== "pending" && !unlucky) };
}

function Result({ run }: { run: ReturnType<typeof useRun> }) {
  const { found, waiting, error, unlucky, go } = run;
  if (error) return <p className="problem" role="alert">{error}</p>;
  if (waiting) return <p className="soon" aria-live="polite">{found?.stageTimes.translated ? "Checking the meaning…" : "Translating…"}</p>;
  if (!found) return null;
  const [render] = found.renders;
  return (
    <div aria-live="polite">
      {render && <Proof proof={proofOf({ back: render.backTranslation, checks: found.checks, delivered: found.message.verdict === "pass" })} />}
      {unlucky ? (
        <p className="again"><small>The check held this one, so it did not arrive.</small> <button type="button" className="link" onClick={() => void go()}>Send it again</button> <button type="button" className="link" onClick={() => void go(true)}>Show a saved run</button></p>
      ) : <Ran times={found.stageTimes} on={found.message.recordedOn} />}
    </div>
  );
}

function Demo({ onAgain, onGo }: { onAgain: () => void; onGo: (to: "send" | "group" | "chats") => void }) {
  const { code, error } = useSession("nanny", "en", undefined, ROOM);
  const session = useQuery(api.demo.getSession, code ? { demoCode: code } : "skip");
  const replies = useQuery(api.demo.getInbox, code ? { demoCode: code, side: "a" } : "skip");
  const send = useRun(code, "send");
  const broke = useRun(code, "break");
  const [copied, setCopied] = useState(false);
  const reply = replies?.[0];
  const phone = `/phone.html?code=${code}&show=1`;
  const url = `${location.origin}${phone}`;
  return (
    <>
      <div>
        <h1>See it on two screens</h1>
        <p className="lead">You write in English. Rosa hears Tagalog. Three steps, about a minute, nothing to sign up for.</p>
        {error && <p className="problem" role="alert">{error}</p>}
        <ol className="steps">
          <Step done={send.done} now={!send.done}>
            <b>Send it</b>
            <p>“Please don’t wake him after eight.”</p>
            {!send.found && !send.waiting && <button type="button" className="btn" disabled={!code} onClick={() => void send.go()}>Send to Rosa</button>}
            <Result run={send} />
          </Step>
          <Step done={broke.done} now={send.done && !broke.done}>
            <b>Now let it go wrong</b>
            <p>You say “Give him <strong>one</strong> tablet, not <strong>two</strong>.” We make the translator swap them.</p>
            {send.done && !broke.found && !broke.waiting && <button type="button" className="btn" onClick={() => void broke.go()}>Send the broken one</button>}
            <Result run={broke} />
            {broke.done && <p className="soon">Look at Rosa’s phone. Nothing arrived.</p>}
          </Step>
          <Step done={Boolean(reply)} now={broke.done && !reply}>
            <b>Answer from her phone</b>
            <p>Tap the answer on Rosa’s phone, or hold the button and speak Tagalog. It comes back here in English.</p>
            {send.done && !reply && <button type="button" className="link toher" onClick={() => document.querySelector(".handset")!.scrollIntoView({ block: "center" })}>Go to her phone</button>}
            {reply && (
              <div aria-live="polite">
                <p className="big">{reply.text}</p>
                <p><small lang="tl">{reply.original}</small></p>
                <Voice src={reply.audioUrl} waiting="Making the voice…" />
              </div>
            )}
          </Step>
        </ol>
        {reply && (
          <div className="next">
            <button type="button" className="btn" onClick={() => onGo("send")}>Write your own</button>
            <button type="button" className="btn q" onClick={() => onGo("group")}>Tell a whole crew</button>
            <button type="button" className="btn q" onClick={() => onGo("chats")}>Use WhatsApp</button>
            <button type="button" className="link" onClick={onAgain}>Start again</button>
          </div>
        )}
      </div>
      <div className="side">
        <figure>
          <div className="handset">{code && <iframe title="Rosa’s phone, live" src={`${phone}&beside=1`} allow="microphone; autoplay" />}</div>
          <figcaption><small>Rosa’s phone, live</small></figcaption>
        </figure>
        <div className="scan" data-here={session?.phone}>
          {code && <Qr url={url} label="Code that opens Rosa’s phone on yours" />}
          <b>{session?.phone ? "Your phone is Rosa’s now" : "Hold it yourself"}</b>
          <p><small>{session?.phone ? "Both show the same moment. Turn the sound on there." : "Scan with your phone’s camera. It becomes Rosa’s, and both stay in step."}</small></p>
          <button type="button" className="link" disabled={!code} onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true), () => prompt("Rosa’s phone", url))}>{copied ? "Copied" : "Copy the link instead"}</button>
        </div>
      </div>
    </>
  );
}

export function Show({ onGo }: { onGo: (to: "send" | "group" | "chats") => void }) {
  const [crew, setCrew] = useState(() => location.hash.endsWith("/crew"));
  const [round, setRound] = useState(0);
  const again = () => { sessionStorage.removeItem(crew ? CREW_KEY : KEY); setRound((n) => n + 1); scrollTo(0, 0); };
  const pick = (to: boolean) => { setCrew(to); history.replaceState(null, "", to ? "#/two-screens/crew" : "#/two-screens"); scrollTo(0, 0); };
  return (
    <div className={crew ? "show crew" : "show"}>
      <div className="which" role="group" aria-label="Who you are talking to">
        <button type="button" aria-pressed={!crew} onClick={() => pick(false)}>One person</button>
        <button type="button" aria-pressed={crew} onClick={() => pick(true)}>A whole group</button>
      </div>
      {crew ? <Crew key={`crew ${round}`} onAgain={again} /> : <Demo key={round} onAgain={again} onGo={(to) => (to === "group" ? pick(true) : onGo(to))} />}
    </div>
  );
}
