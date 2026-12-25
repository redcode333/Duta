// The guided demo for a whole group: one message from this screen reaches every
// phone in the room, each in its own language. Six people are samples; anyone
// who scans the code is real.
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useEffect, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { change, makeSecret } from "../group/store";
import { joinUrl } from "../group/Poster";
import { Qr } from "../group/ui";
import { languageName } from "../group/words";
import { plainError } from "../talk";
import { Step } from "./Chats";
import { readable } from "./facts";
import { CREW_KEY as KEY, SAVED_ON } from "./Show";
import { Voice } from "./Voice";

const SAMPLES = ["Rosa", "Omar", "Mei", "Ravi", "Min-jun", "Lucía"];
const MOST = 60;
const said = (failure: unknown) => (failure instanceof ConvexError ? String(failure.data) : plainError(failure));

// A new group for each showing, kept while this tab is open.
function useCrew() {
  const create = useMutation(api.groups.createSample);
  const [secret, setSecret] = useState(() => sessionStorage.getItem(KEY) ?? undefined);
  const [error, setError] = useState<string>();
  const asked = useRef(false);
  useEffect(() => {
    if (secret || asked.current) return;
    asked.current = true;
    const secrets = Array.from({ length: SAMPLES.length + 1 }, makeSecret);
    create({ secrets }).then(
      () => {
        sessionStorage.setItem(KEY, secrets[0]);
        change((old) => ({ secrets: [...old.secrets, secrets[0]], current: secrets[0], sample: secrets }));
        setSecret(secrets[0]);
      },
      (failure) => setError(said(failure)),
    );
  }, [secret, create]);
  return { secret, error };
}

type Sent = { id?: Id<"posts">; busy: boolean; error?: string };

export function Crew({ onAgain }: { onAgain: () => void }) {
  const { secret, error } = useCrew();
  const me = useQuery(api.groups.me, secret ? { secret } : "skip");
  const invite = useQuery(api.invites.current, secret ? { secret } : "skip");
  const people = useQuery(api.groups.people, secret ? { secret, paginationOpts: { numItems: MOST, cursor: null } } : "skip")?.page ?? [];
  const posts = useQuery(api.groupPosts.feed, secret ? { secret, paginationOpts: { numItems: 20, cursor: null } } : "skip")?.page ?? [];
  const tell = useMutation(api.show.tell);
  const sayAgain = useMutation(api.groupPosts.sayAgain);
  const [all, setAll] = useState<Sent>({ busy: false });
  const [broke, setBroke] = useState<Sent>({ busy: false });
  const [again, setAgain] = useState<Sent>({ busy: false });
  const [copied, setCopied] = useState(false);

  const run = async (set: (s: Sent) => void, work: () => Promise<Id<"posts">>) => {
    set({ busy: true });
    try {
      set({ busy: false, id: await work() });
    } catch (failure) {
      set({ busy: false, error: said(failure) });
    }
  };
  const post = (sent: Sent) => posts.find((p) => p.id === sent.id);
  const over = (sent: Sent) => ["done", "failed"].includes(post(sent)?.state ?? "");
  const own = posts.filter((p) => p.mine);
  const guests = people.filter((p) => !p.you && !SAMPLES.includes(p.nickname));
  // Real people first: they are the ones in the room.
  const wall = [...guests, ...people.filter((p) => SAMPLES.includes(p.nickname))];
  const answer = posts.find((p) => !p.mine);
  const held = post(broke)?.lines.filter((l) => l.state !== "delivered") ?? [];
  const url = invite ? joinUrl(invite.code) : undefined;

  const fared = (sent: Sent) => {
    const found = post(sent);
    if (sent.error) return <p className="problem" role="alert">{sent.error}</p>;
    if (sent.busy || (sent.id && !over(sent))) return <p className="soon" aria-live="polite">On its way. Checking each language on its own…</p>;
    if (!found) return null;
    const good = found.lines.filter((l) => l.state === "delivered");
    const bad = found.lines.filter((l) => l.state !== "delivered");
    return (
      <div aria-live="polite">
        {bad.map((l) => (
          <p key={l.language} className="res no">
            {languageName(l.language, "en")} was held. {l.broke ? `${readable(l.broke.expected)} came back as ${readable(l.broke.found)}.` : "It could not be checked."}
          </p>
        ))}
        {good.length > 0 && <p className="res">{good.length === 1 ? `${languageName(good[0].language, "en")} checked. Delivered.` : `${good.length} languages checked. Delivered.`}</p>}
        {found.recordedOn && <p className="ran"><small>{SAVED_ON(found.recordedOn)}</small></p>}
      </div>
    );
  };

  return (
    <>
      <div>
        <h1>One voice, every phone</h1>
        <p className="lead">You speak to a crew in English. Each phone hears it in its own language, and one wrong translation stops only that one.</p>
        {error && <p className="problem" role="alert">{error}</p>}
        <ol className="steps">
          <Step done={over(all)} now={!over(all)}>
            <b>Tell everyone</b>
            <p>“Delivery is Saturday, not Friday.”</p>
            {!all.id && !all.busy && <button type="button" className="btn" disabled={!me} onClick={() => void run(setAll, () => tell({ secret: secret!, step: "all" }))}>Send to all {people.length > 1 ? people.length - 1 : ""}</button>}
            {fared(all)}
          </Step>
          <Step done={over(broke)} now={over(all) && !over(broke)}>
            <b>Break one language</b>
            <p>You say “Bring <strong>fifteen</strong> boxes, not <strong>fifty</strong>.” We swap the numbers in the Korean only.</p>
            {over(all) && !broke.id && !broke.busy && <button type="button" className="btn" onClick={() => void run(setBroke, () => tell({ secret: secret!, step: "break" }))}>Send it with a mistake</button>}
            {fared(broke)}
          </Step>
          <Step done={over(again)} now={over(broke) && !over(again)}>
            <b>Say it again, only to them</b>
            <p>The others already have it, so they are not disturbed.</p>
            {held.length > 0 && !again.id && !again.busy && (
              <button type="button" className="btn" onClick={() => void run(setAgain, () => sayAgain({ secret: secret!, postId: broke.id!, text: post(broke)!.text }))}>
                Send again to {held.map((l) => languageName(l.language, "en")).join(" and ")}
              </button>
            )}
            {fared(again)}
          </Step>
        </ol>
        {answer && (
          <div className="reply" aria-live="polite">
            <small>{answer.from?.nickname} answered in {languageName(answer.originalLanguage, "en")}</small>
            <p className="big">{answer.text}</p>
            <Voice src={answer.audioUrl} />
          </div>
        )}
        {over(broke) && (
          <div className="next">
            <a className="btn" href="/group.html">Open the whole group</a>
            <button type="button" className="link" onClick={onAgain}>Start again</button>
          </div>
        )}
      </div>
      <div className="room">
        <div className="bring">
          {url ? <Qr url={url} label="Code that joins this group" /> : <span className="blank" />}
          <div>
            <b>{guests.length ? `${guests.length} ${guests.length === 1 ? "phone" : "phones"} joined` : "Bring in real phones"}</b>
            <p><small>Scan with any phone in the room, or send the link. Pick a language, type a name, and it joins the wall below. Any phone can answer.</small></p>
            <button type="button" className="link" disabled={!url} onClick={() => void navigator.clipboard.writeText(url!).then(() => setCopied(true), () => prompt("Join link", url))}>{copied ? "Copied" : "Copy the link"}</button>
          </div>
        </div>
        <ul className="wall" aria-label="What each phone shows">
          {wall.map((p) => {
            // The newest message to their language since they came in.
            const last = own.find((m) => m.at >= p.joinedAt && m.lines.some((l) => l.language === p.language));
            const line = last?.lines.find((l) => l.language === p.language);
            const real = guests.includes(p);
            return (
              <li key={p.id} className={line && line.state !== "sending" && line.state !== "delivered" ? "no" : real ? "real" : ""}>
                <div><b><bdi>{p.nickname}</bdi></b><small>{languageName(p.language, "en")}{real ? ", real phone" : ""}</small></div>
                {!line ? <p className="quiet">Nothing yet</p>
                  : line.state === "sending" ? <p className="quiet">…</p>
                  : line.state === "delivered" ? <p lang={p.language} dir="auto">{line.text}</p>
                  : <p>Nothing arrived</p>}
                {line?.audioUrl && <Voice key={line.audioUrl} src={line.audioUrl} />}
              </li>
            );
          })}
        </ul>
        <p className="note"><small>{SAMPLES.length} of these people are samples. Every message is really translated, checked and spoken.</small></p>
      </div>
    </>
  );
}
