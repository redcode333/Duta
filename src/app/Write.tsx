// The first screen: write or say something, see it arrive.
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useCallback, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { change, makeSecret, useStore } from "../group/store";
import { languageName } from "../group/words";
import { MAX_PHOTO_BYTES, PHOTO_TYPES, plainError, useHold, useSender, useSession, type Letter } from "../talk";
import { useExamples } from "./Example";
import { GROUP_EXAMPLE, GroupExample, GroupSent } from "./GroupHear";
import { HearExample, HearNothing, HearSent } from "./Hear";
import { Icon } from "./icons";
import { PEOPLE, To, type Target } from "./To";

const said = (failure: unknown) => (failure instanceof ConvexError ? String(failure.data) : plainError(failure));
const heardNothing = (why: "microphone" | "short") =>
  why === "short" ? "Hold the button while you speak." : "The microphone is not allowed. You can type instead.";

type Turn = { value: Target; groups: string[]; onChange: (t: Target) => void };

function Hold({ busy, talk }: { busy: boolean; talk: ReturnType<typeof useHold> }) {
  return (
    <button type="button" className="talk" data-recording={talk.recording} disabled={busy} {...talk.button}>
      <Icon name="mic" />{talk.recording ? "Let go to send" : "Hold to talk"}
    </button>
  );
}

const Go = ({ disabled }: { disabled: boolean }) => <button className="rnd" aria-label="Send" disabled={disabled}><Icon name="up" size={24} /></button>;

function ToPerson({ letter, photoFirst, running, ...turn }: Turn & { letter: Letter; photoFirst: boolean; running: boolean }) {
  const person = PEOPLE.find((p) => p.letter === letter)!;
  const { code, error: closed } = useSession(letter);
  const send = useSender(code, "a");
  const [mine, setMine] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState<Id<"messages">>();
  const [photo, setPhoto] = useState<File>();
  const [consent, setConsent] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const shown = useExamples(letter, running && !mine);
  const words = mine ? text : shown.example.said.slice(0, shown.typed);
  // No tick, no video: an unticked photo never leaves this device.
  const ticked = consent ? photo : undefined;

  async function post(make: () => Promise<Id<"messages">>) {
    setMine(true);
    setBusy(true);
    setError(undefined);
    try {
      setSent(await make());
    } catch (failure) {
      setError(said(failure));
    }
    setBusy(false);
  }
  const talk = useHold((blob) => void post(() => send.audio(blob, ticked)), useCallback((why) => setError(heardNothing(why)), []));

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          // Sending an example sends all of it, however much was typed.
          const message = mine ? text : shown.example.said;
          setText(message);
          void post(() => send.text(message, ticked));
        }}
      >
        <To {...turn} />
        <textarea
          className="say" aria-label="Your message" placeholder="Say it in English" spellCheck={false} maxLength={1000} value={words}
          onFocus={() => setMine(true)} onChange={(e) => { setMine(true); setText(e.target.value); }}
        />
        <div className="act">
          <Hold busy={!code || busy} talk={talk} />
          <button type="button" className="rnd q" aria-label="Add a photo that speaks" onClick={() => file.current!.click()}><Icon name="photo" size={24} /></button>
          <Go disabled={!code || busy || (mine && !text.trim())} />
        </div>
        <input
          ref={file} type="file" hidden accept={PHOTO_TYPES.join(",")}
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = "";
            if (!picked) return;
            const fits = PHOTO_TYPES.includes(picked.type) && picked.size <= MAX_PHOTO_BYTES;
            setConsent(false);
            setError(fits ? undefined : "The photo must be a jpg, png or webp, 8 MB or smaller.");
            setPhoto(fits ? picked : undefined);
          }}
        />
        {photo ? (
          <div className="photo">
            <label><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />This is me, or I have their permission</label>
            <small>{consent ? "The photo will say your message." : "Not ticked, so no video. Your message still goes as voice."} Your photo is deleted after a day.</small>
            <button type="button" className="link" onClick={() => setPhoto(undefined)}>Remove {photo.name}</button>
          </div>
        ) : photoFirst && (
          <div className="photo">
            <button type="button" className="btn" onClick={() => file.current!.click()}><Icon name="photo" size={20} />Choose a photo</button>
            <small>One face, looking at the camera. Then write what it should say.</small>
          </div>
        )}
        {(error ?? closed) && <p className="problem" role="alert">{error ?? closed}</p>}
        {!mine && (
          <p className="note"><small>
            {shown.example.delivered ? "This is an example." : "This is an example, broken on purpose."} Start typing to write your own.
          </small></p>
        )}
      </form>
      {sent && code ? (
        <HearSent key={sent} person={person} code={code} id={sent} onAnswer={(answer) => { setText(answer); void post(() => send.text(answer, ticked)); }} />
      ) : mine ? (
        <HearNothing person={person} />
      ) : (
        <HearExample person={person} shown={shown} />
      )}
    </>
  );
}

function ToGroup({ secret, ...turn }: Turn & { secret?: string }) {
  const me = useQuery(api.groups.me, secret ? { secret } : "skip");
  const createSample = useMutation(api.groups.createSample);
  const sendText = useMutation(api.groupPosts.send);
  const sendAudio = useMutation(api.groupPosts.sendAudio);
  const sayAgain = useMutation(api.groupPosts.sayAgain);
  const uploadUrl = useMutation(api.groupPosts.uploadUrl);
  const box = useRef<HTMLTextAreaElement>(null);
  const [mine, setMine] = useState(false);
  const [text, setText] = useState(GROUP_EXAMPLE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState<Id<"posts">>();
  const [again, setAgain] = useState<{ id: Id<"posts">; languages: string[] }>();
  const [maybe, setMaybe] = useState<string>();

  const active = me?.state === "active" ? me : undefined;
  const stuck = secret !== undefined && me !== undefined && (!active || active.me.muted || !active.can.messageEveryone);

  // The sample group is made when the first message is sent, not before.
  async function mySecret() {
    if (secret) return secret;
    const secrets = Array.from({ length: 7 }, makeSecret);
    await createSample({ secrets });
    change((old) => ({ secrets: [...old.secrets, secrets[0]], current: secrets[0], sample: secrets }));
    return secrets[0];
  }
  async function run(work: (secret: string) => Promise<void>) {
    setMine(true);
    setBusy(true);
    setError(undefined);
    setMaybe(undefined);
    try {
      const own = await mySecret();
      await work(own);
      if (!secret) turn.onChange({ kind: "group", secret: own });
    } catch (failure) {
      setError(said(failure));
    }
    setBusy(false);
  }
  const post = (confirmed?: boolean) =>
    run(async (own) => {
      if (again) {
        setSent(await sayAgain({ secret: own, postId: again.id, text }));
        setAgain(undefined);
        return;
      }
      const result = await sendText({ secret: own, text, to: { kind: "everyone" }, confirmed });
      if (result.sent) setSent(result.sent);
      else setMaybe(result.confirm?.map((p) => p.nickname).join(", ") ?? result.ask?.name ?? "one person");
    });
  const record = (blob: Blob) =>
    run(async (own) => {
      const url = await uploadUrl({ secret: own });
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": blob.type }, body: blob });
      if (!response.ok) throw new Error(`upload failed: ${response.status}`);
      const { storageId } = (await response.json()) as { storageId: Id<"_storage"> };
      setSent(await sendAudio({ secret: own, storageId, to: { kind: "everyone" } }));
    });
  const talk = useHold((blob) => void record(blob), useCallback((why) => setError(heardNothing(why)), []));

  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); void post(); }}>
        <To {...turn} />
        <textarea
          ref={box} className="say" aria-label="Your message" placeholder={`Say it in ${languageName(active?.me.language ?? "en", "en")}`}
          spellCheck={false} maxLength={1000} value={text} dir="auto" disabled={stuck}
          onFocus={() => { if (!mine) setText(""); setMine(true); }}
          onChange={(e) => { setText(e.target.value); setMaybe(undefined); }}
        />
        <div className="act">
          <Hold busy={busy || stuck || Boolean(again)} talk={talk} />
          <Go disabled={busy || stuck || !text.trim()} />
        </div>
        {again && (
          <p className="note"><small>Only for {again.languages.map((l) => languageName(l, "en")).join(", ")}.</small>{" "}
            <button type="button" className="link" onClick={() => setAgain(undefined)}>Send to everyone instead</button>
          </p>
        )}
        {maybe && (
          <div className="ask">
            <p>This looks like it is for {maybe}. Send it to everyone?</p>
            <button type="button" className="btn" onClick={() => void post(true)}>Yes, everyone</button>
            <a className="btn q" href="/group.html">Choose who</a>
          </div>
        )}
        {stuck && <p className="problem">{active ? "Only some people can write to everyone here." : "You are not in this group yet."}</p>}
        {error && <p className="problem" role="alert">{error}</p>}
        <p className="note"><small>{!mine && "This is an example. Start typing to write your own. "}</small>
          <a className="more" href={secret ? "/group.html" : "/group.html#try"} onClick={() => secret && change((old) => ({ ...old, current: secret }))}>Open the whole group</a>
        </p>
      </form>
      {sent && secret ? (
        <GroupSent key={sent} secret={secret} id={sent} onAgain={(languages, words) => { setAgain({ id: sent, languages }); setText(words); box.current?.focus(); }} />
      ) : mine ? (
        <section className="hear"><div className="hh"><b>What everyone hears</b></div><p className="big soft">{busy ? "On its way…" : "Each language appears here once its meaning is checked."}</p></section>
      ) : (
        <GroupExample />
      )}
    </>
  );
}

export function Write({ target, photoFirst, running, onChange }: { target: Target; photoFirst: boolean; running: boolean; onChange: (t: Target) => void }) {
  const groups = useStore().secrets;
  const turn = { value: target, groups, onChange };
  return (
    <div className="duo">
      {target.kind === "person" ? (
        <ToPerson key={target.letter} letter={target.letter} photoFirst={photoFirst} running={running} {...turn} />
      ) : (
        // Kept while the sample group is being made, so its first message stays on screen.
        <ToGroup key={target.kind === "group" && groups.length > 1 ? target.secret : "group"} secret={target.kind === "group" ? target.secret : undefined} {...turn} />
      )}
    </div>
  );
}
