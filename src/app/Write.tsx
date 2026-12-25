// The first screen: write or say something, see it arrive.
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useCallback, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { change, makeSecret, useStore } from "../group/store";
import { Qr } from "../group/ui";
import { languageName, refusal, words as groupWords, type Lang } from "../group/words";
import { WORDS } from "../phone/words";
import { MAX_PHOTO_BYTES, PHOTO_TYPES, plainError, useHold, useSender, useSession, type Letter } from "../talk";
import { useExamples } from "./Example";
import { GROUP_EXAMPLE, GroupExample, GroupSent } from "./GroupHear";
import { HearExample, HearNothing, HearSent } from "./Hear";
import { Icon } from "./icons";
import { fill, SAY } from "./say";
import { Speak, usePair, type Pair } from "./Speak";
import { PEOPLE, To, type Person, type Target } from "./To";

const said = (failure: unknown) => (failure instanceof ConvexError ? String(failure.data) : plainError(failure));
const heardNothing = (why: "microphone" | "short", mine: Lang = "en") => WORDS[mine][why === "short" ? "short" : "mic"];

type Turn = { value: Target; groups: string[]; mine: Lang; theirs: Lang; onChange: (t: Target) => void };

function Hold({ busy, talk, mine = "en" }: { busy: boolean; talk: ReturnType<typeof useHold>; mine?: Lang }) {
  return (
    <button type="button" className="talk" data-recording={talk.recording} disabled={busy} {...talk.button}>
      <Icon name="mic" />{talk.recording ? SAY[mine].letGo : groupWords(mine)("holdToTalk")}
    </button>
  );
}

const Go = ({ disabled, label = "Send" }: { disabled: boolean; label?: string }) => <button className="rnd" aria-label={label} disabled={disabled}><Icon name="up" size={24} /></button>;

// Someone you know opens this on their own phone. It is all they need.
function TheirPhone({ code, mine, theirs }: { code: string; mine: Lang; theirs: Lang }) {
  const [copied, setCopied] = useState(false);
  const url = `${location.origin}/phone.html?code=${code}`;
  const t = groupWords(mine);
  return (
    <div className="their">
      <Qr url={url} label={t("showQr")} />
      <div>
        <p><small>{fill(SAY[mine].note, { language: languageName(theirs, mine) })}</small></p>
        <button
          type="button" className="btn q"
          onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => prompt(SAY[mine].link, url))}
        >
          {copied ? t("copied") : SAY[mine].link}
        </button>
      </div>
    </div>
  );
}

function ToPerson({ letter, photoFirst, running, onPair, ...turn }: Turn & { letter: Letter | "someone"; photoFirst: boolean; running: boolean; onPair: (p: Partial<Pair>) => void }) {
  const { mine: lang, theirs } = turn;
  const say = SAY[lang];
  const t = groupWords(lang);
  const person: Person = PEOPLE.find((p) => p.letter === letter) ?? { letter, name: "", code: theirs };
  const { code, error: closed } = useSession(letter, lang, theirs);
  // The examples were sent in English, so only an English writer is shown them.
  const examples = lang === "en" && letter !== "someone";
  const send = useSender(code, "a");
  const [mine, setMine] = useState(!examples);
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
      setError(refusal(said(failure), lang));
    }
    setBusy(false);
  }
  const talk = useHold((blob) => void post(() => send.audio(blob, ticked)), useCallback((why) => setError(heardNothing(why, lang)), [lang]));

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
        <div className="who-to">
          <To {...turn} />
          <span className={letter === "someone" ? "two" : undefined}>
            <Speak label={say.speak} value={lang} onChange={(mine) => onPair({ mine })} />
            {letter === "someone" && <><i aria-hidden="true">{lang === "ar" ? "←" : "→"}</i><Speak label={say.they} value={theirs} onChange={(theirs) => onPair({ theirs })} /></>}
          </span>
        </div>
        <textarea
          className="say" aria-label={t("yourMessage")} placeholder={t("write", { language: languageName(lang, lang) })} spellCheck={false} maxLength={1000} value={words}
          onFocus={() => setMine(true)} onChange={(e) => { setMine(true); setText(e.target.value); }}
        />
        <div className="act">
          <Hold busy={!code || busy} talk={talk} mine={lang} />
          <button type="button" className="rnd q" aria-label={say.photo} onClick={() => file.current!.click()}><Icon name="photo" size={24} /></button>
          <Go disabled={!code || busy || (mine && !text.trim())} label={t("send")} />
        </div>
        <input
          ref={file} type="file" hidden accept={PHOTO_TYPES.join(",")}
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = "";
            if (!picked) return;
            const fits = PHOTO_TYPES.includes(picked.type) && picked.size <= MAX_PHOTO_BYTES;
            setConsent(false);
            setError(fits ? undefined : say.bad);
            setPhoto(fits ? picked : undefined);
          }}
        />
        {photo ? (
          <div className="photo">
            <label><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{say.mine}</label>
            <small>{consent ? say.will : say.wont} {say.day}</small>
            <button type="button" className="link" onClick={() => setPhoto(undefined)}>{fill(say.drop, { name: photo.name })}</button>
          </div>
        ) : photoFirst && (
          <div className="photo">
            <button type="button" className="btn" onClick={() => file.current!.click()}><Icon name="photo" size={20} />{say.choose}</button>
            <small>{say.face}</small>
          </div>
        )}
        {(error ?? closed) && <p className="problem" role="alert">{error ?? refusal(closed!, lang)}</p>}
        {letter === "someone" && code && <TheirPhone key={code} code={code} mine={lang} theirs={theirs} />}
        {!mine && (
          <p className="note"><small>
            {shown.example.delivered ? "This is an example." : "This is an example, broken on purpose."} Start typing to write your own.
          </small></p>
        )}
      </form>
      {sent && code ? (
        <HearSent key={sent} person={person} mine={lang} code={code} id={sent} onAnswer={(answer) => { setText(answer); void post(() => send.text(answer, ticked)); }} />
      ) : mine ? (
        <HearNothing person={person} mine={lang} />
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
  const [pair, choose] = usePair();
  const { mine, theirs } = pair;
  // Rosa speaks Tagalog. Someone who does too writes to someone they know.
  const letter = target.kind !== "person" ? undefined : PEOPLE.some((p) => p.letter === target.letter && p.code === mine) ? "someone" : target.letter;
  const turn = { value: letter ? { kind: "person" as const, letter } : target, groups, mine, theirs, onChange };
  return (
    <div className="duo" lang={letter && mine} dir={letter && mine === "ar" ? "rtl" : undefined}>
      {letter ? (
        <ToPerson key={`${letter} ${mine} ${letter === "someone" ? theirs : ""}`} letter={letter} onPair={choose} photoFirst={photoFirst} running={running} {...turn} />
      ) : (
        // Kept while the sample group is being made, so its first message stays on screen.
        <ToGroup key={target.kind === "group" && groups.length > 1 ? target.secret : "group"} secret={target.kind === "group" ? target.secret : undefined} {...turn} />
      )}
    </div>
  );
}
