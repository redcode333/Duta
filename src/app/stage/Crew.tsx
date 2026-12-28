// A whole group from one screen. The photo's phone is the phone of whoever is
// chosen. Six people are samples; anyone who scans the code is real.
import { useMutation, useQuery } from "convex/react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { joinUrl } from "../../group/Poster";
import { change, makeSecret, useStore } from "../../group/store";
import type { Item } from "../../group/types";
import { Qr } from "../../group/ui";
import { languageName, words, type Lang } from "../../group/words";
import { WORDS } from "../../phone/words";
import { useHold } from "../../shared/talk";
import { readable } from "../facts";
import { Icon } from "../icons";
import { Voice } from "../Voice";
import { savedOn } from "../../shared/saved";
import { said, spent } from "./Pair";
import { bringUp } from "./Scenes";
import { SendOn } from "../../shared/SendOn";
import { voiceIn } from "../../shared/pitch";

// The two sample groups: a building site, and a team lead with six juniors.
// The juniors can answer from here, each in their own language.
type Kind = "site" | "office";
const SITE: Record<string, string | undefined> = { Rosa: "/art/face-rosa.webp", Omar: "/art/face-crew.webp", Mei: undefined, Ravi: "/art/face-verma.webp", "Min-jun": "/art/face-minjun.webp", "Lucía": "/art/face-claire.webp" };
const JUNIORS = ["Yuki", "Diego", "Priya", "Léa", "Joon", "Bruno"];
// Those a visitor meets first, so that they are in sight on a phone too.
const FRONT = ["Priya", "Yuki", "Diego"];
const KINDS: Record<Kind, {
  key: string; faces: Record<string, string | undefined>; all: string; wrong: string; note: string;
  steps: { all: "all" | "office"; wrong: "break" | "officeBreak" }; answers: Record<string, { text: string; means: string }>;
}> = {
  site: {
    key: "duta-crew-stage", faces: SITE, all: "Delivery is Saturday, not Friday.", wrong: "Bring fifteen boxes, not fifty.",
    note: "We swapped fifteen and fifty in the Korean only.", steps: { all: "all", wrong: "break" }, answers: {},
  },
  office: {
    key: "duta-office-stage", faces: Object.fromEntries(JUNIORS.map((n) => [n, `/art/face-${n.normalize("NFD").replace(/[^a-z]/gi, "").toLowerCase()}.webp`])),
    all: "The client call is at 4 pm, not 3 pm. Please bring your slides.", wrong: "The budget is 15,000 dollars, not 50,000.",
    note: "We swapped 15,000 and 50,000 in the Japanese only.", steps: { all: "office", wrong: "officeBreak" },
    answers: {
      Yuki: { text: "わかりました。スライドを持っていきます。", means: "Understood. I’ll bring the slides." },
      Diego: { text: "Perfecto. ¿Llevo también los números de ventas?", means: "Perfect. Should I bring the sales numbers too?" },
    },
  },
};
const PAGE = { numItems: 60, cursor: null };

type Heard = { id: Id<"people">; nickname: string; language: string; real: boolean; face?: string; posts: { at: number; text: string; audioUrl: string | null }[]; now?: Item["lines"][number]; left: boolean };

// The group being spoken to: one of this browser's own, or a sample one, made
// when this tool is first opened.
export function useCrew(open: boolean, kind: Kind = "site") {
  const { key: KEY, faces: SAMPLES } = KINDS[kind];
  const create = useMutation(api.groups.createSample);
  const [sample, setSample] = useState(() => sessionStorage.getItem(KEY) ?? undefined);
  const [all, setAll] = useState<string[]>(() => JSON.parse(sessionStorage.getItem(`${KEY}-all`) ?? "[]"));
  const [picked, setPicked] = useState<string>();
  const [error, setError] = useState<string>();
  const [who, setWho] = useState<string>();
  const asked = useRef(false);
  const secret = picked ?? sample;
  useEffect(() => {
    if (!open || secret || asked.current) return;
    asked.current = true;
    const secrets = Array.from({ length: 7 }, makeSecret);
    create({ secrets, kind }).then(
      () => {
        sessionStorage.setItem(KEY, secrets[0]);
        sessionStorage.setItem(`${KEY}-all`, JSON.stringify(secrets));
        setAll(secrets);
        // The group page shows the site crew as each of its people.
        change((old) => ({ ...old, secrets: [...old.secrets, secrets[0]], current: secrets[0], ...(kind === "site" ? { sample: secrets } : {}) }));
        setSample(secrets[0]);
      },
      (failure) => { asked.current = false; setError(said(failure)); },
    );
  }, [open, secret, create, kind, KEY]);

  const found = useQuery(api.groups.me, open && secret ? { secret } : "skip");
  const me = found?.state === "active" ? found : undefined;
  // A sample group is deleted after a week; the next visit makes a new one.
  useEffect(() => {
    if (found !== null || !secret) return;
    if (secret === sample) { sessionStorage.removeItem(KEY); setSample(undefined); asked.current = false; }
    setPicked(undefined);
  }, [found, secret, sample, KEY]);

  const invite = useQuery(api.invites.current, me?.can.invite ? { secret: secret! } : "skip");
  const people = useQuery(api.groups.people, me?.can.seeList ? { secret: secret!, paginationOpts: PAGE } : "skip")?.page ?? [];
  const posts = useQuery(api.groupPosts.feed, me ? { secret: secret!, paginationOpts: { numItems: 20, cursor: null } } : "skip")?.page ?? [];
  const own = posts.filter((p) => p.mine);
  const everyone: Heard[] = people.filter((p) => !p.you).map((p) => {
    const real = !me?.sample || !(p.nickname in SAMPLES);
    const theirs = own.filter((m) => m.at >= p.joinedAt && reached(m, p.nickname)).flatMap((m) => m.lines.filter((l) => l.language === p.language).map((l) => ({ at: m.at, l })));
    return {
      id: p.id, nickname: p.nickname, language: p.language, real, face: real ? undefined : SAMPLES[p.nickname], now: theirs[0]?.l, left: Boolean(own[0] && !reached(own[0], p.nickname)),
      posts: theirs.filter(({ l }) => l.state === "delivered").map(({ at, l }) => ({ at, text: l.text ?? "", audioUrl: l.audioUrl })),
    };
  });
  // Real people first: they are the ones in the room.
  const place = (p: Heard) => (p.real ? -1 : kind === "office" ? FRONT.indexOf(p.nickname) + 1 || 9 : 0);
  everyone.sort((a, b) => place(a) - place(b));
  const held = everyone.find((p) => p.now?.state === "held" || p.now?.state === "unchecked");
  const shown = everyone.find((p) => p.id === who) ?? held ?? everyone[0];
  const again = () => { sessionStorage.removeItem(KEY); setSample(undefined); setPicked(undefined); setWho(undefined); asked.current = false; };
  return { kind, all, secret, sample, me, invite, everyone, posts, shown, error, setPicked, setWho, again };
}
export type Crew = ReturnType<typeof useCrew>;

// Said to only the people chosen for it.
const PRIVATE = "Your promotion is approved. Please keep it between us.";
// Whether a message of the sender's was for this person. Only two names come back.
const reached = (m: Item, nickname: string) => !m.private || m.with.includes(nickname) || m.withMore > 0;

type Sent = { id?: Id<"posts">; busy: boolean; error?: string };

export function CrewTool({ title, line, crew, children }: { title?: string; line?: string; crew: Crew; children?: ReactNode }) {
  const { all: ALL, wrong: BREAK, note, steps, answers } = KINDS[crew.kind];
  const { secret, me, everyone, posts, shown, setWho } = crew;
  const store = useStore();
  const tell = useMutation(api.show.tell);
  const sendText = useMutation(api.groupPosts.send);
  const sendAudio = useMutation(api.groupPosts.sendAudio);
  const sayAgain = useMutation(api.groupPosts.sayAgain);
  const uploadUrl = useMutation(api.groupPosts.uploadUrl);
  const [text, setText] = useState(ALL);
  const [sent, setSent] = useState<Sent>({ busy: false });
  const [broken, setBroken] = useState(false);
  const [maybe, setMaybe] = useState<string>();
  // Unset: for everyone. Otherwise only for these people.
  const [some, setSome] = useState<Id<"people">[]>();
  const [replying, setReplying] = useState<{ name: string; id?: Id<"posts">; error?: string }>();
  // The lead is never sent an answer that was held, so it is looked up as its sender.
  const theirs = useQuery(api.groupPosts.feed, replying?.id ? { secret: crew.all[JUNIORS.indexOf(replying.name) + 1], paginationOpts: { numItems: 9, cursor: null } } : "skip");
  const problem = replying?.error ?? (theirs?.page.find((p) => p.id === replying?.id)?.state === "failed" ? `${replying!.name}’s answer was held by the check. Nothing arrived.` : undefined);
  const mine = (me?.me.language ?? "en") as Lang;
  const stuck = me && (me.me.muted || !me.can.messageEveryone);
  const ready = Boolean(me) && !sent.busy && !stuck;

  const run = async (work: () => Promise<Id<"posts"> | undefined>, all = !some) => {
    setSent({ busy: true });
    setMaybe(undefined);
    setWho(all ? undefined : some?.[0]);
    try {
      setSent({ busy: false, id: await work() });
    } catch (failure) {
      setSent({ busy: false, error: said(failure) });
    }
  };
  const picked = everyone.filter((p) => some?.includes(p.id));
  const to = some ? { kind: "people" as const, people: picked.map((p) => p.id) } : { kind: "everyone" as const };
  const aim = (only: boolean) => {
    const first = everyone.find((p) => !p.real) ?? everyone[0];
    setSome(only && first ? [first.id] : undefined);
    setWho(only ? first?.id : undefined);
    setText((old) => (only ? (old === ALL || old === BREAK ? PRIVATE : old) : old === PRIVATE ? ALL : old));
    setSent({ busy: false });
    setBroken(false);
  };
  const send = (confirmed?: boolean) => run(async () => {
    setBroken(false);
    if (me?.sample && !some && text === ALL) return tell({ secret: secret!, step: steps.all });
    const result = await sendText({ secret: secret!, text, to, confirmed });
    if (!result.sent) setMaybe(result.confirm?.map((p) => p.nickname).join(", ") ?? result.ask?.name ?? "one person");
    return result.sent;
  });
  const talk = useHold(
    (blob) => void run(async () => {
      setBroken(false);
      const response = await fetch(await uploadUrl({ secret: secret! }), { method: "POST", headers: { "Content-Type": blob.type }, body: blob });
      if (!response.ok) throw new Error(`upload failed: ${response.status}`);
      const { storageId } = (await response.json()) as { storageId: Id<"_storage"> };
      return sendAudio({ secret: secret!, storageId, to, voice: await voiceIn(blob) });
    }),
    useCallback((why) => setSent({ busy: false, error: WORDS.en[why === "short" ? "short" : "mic"] }), []),
  );

  const post = posts.find((p) => p.id === sent.id);
  const choosing = Boolean(some) && !sent.busy && !sent.id;
  const going = sent.busy || post?.state === "sending";
  const bad = post?.lines.filter((l) => l.state === "held" || l.state === "unchecked") ?? [];
  const good = post?.lines.filter((l) => l.state === "delivered") ?? [];
  const over = post && post.state !== "sending" && post.state !== "confirm";
  const answer = posts.find((p) => !p.mine);
  // Those whose phone has the ready-made message, and who have not answered it.
  const offers = over && !broken && post.text === ALL
    ? Object.entries(answers).filter(([name]) => !posts.some((p) => !p.mine && p.at > post.at && p.from?.nickname === name) && good.some((l) => l.language === everyone.find((p) => p.nickname === name)?.language))
    : [];
  const reply = async (name: string) => {
    setReplying({ name });
    try {
      const own = crew.all[JUNIORS.indexOf(name) + 1];
      const result = await sendText({ secret: own, text: answers[name].text, to: { kind: "people", people: [me!.me.id] }, replyTo: post!.id });
      setReplying({ name, id: result.sent });
      setWho(everyone.find((p) => p.nickname === name)?.id);
    } catch (failure) {
      setReplying({ name, error: said(failure) });
    }
  };
  const names = bad.map((l) => languageName(l.language, "en")).join(" and ");

  return (
    <div className="tool" data-live={sent.busy || Boolean(sent.id)}>
      {children ?? <><h1>{title}</h1><p className="sub">{line}</p></>}
      <form className="desk" onSubmit={(e) => { e.preventDefault(); if (ready && text.trim()) void send(); }}>
        <div className="tongues">
          {crew.kind === "site" && store.secrets.length > 1 ? (
            <label className="speak pick"><small>To</small>
              <select value={secret} onChange={(e) => crew.setPicked(e.target.value)}>{store.secrets.map((s) => <Name key={s} secret={s} />)}</select>
            </label>
          ) : crew.kind === "office" ? (
            <div className="wrongs" role="radiogroup" aria-label="Who hears it">
              <button type="button" role="radio" aria-checked={!some} disabled={!me || sent.busy} onClick={() => aim(false)}>Everyone</button>
              <button type="button" role="radio" aria-checked={Boolean(some)} disabled={!me || sent.busy} onClick={() => aim(true)}>Only some</button>
            </div>
          ) : <span className="speak"><small>To</small> <bdi>{me?.name ?? "…"}</bdi></span>}
          <a className="text" href="/group.html" onClick={() => secret && change((old) => ({ ...old, current: secret }))}>Open group</a>
        </div>
        <ul className="crowd" aria-label="Everyone in the group">
          {everyone.map((p) => {
            const chosen = some?.includes(p.id);
            const state = p.now && !p.left && post?.lines.some((l) => l.language === p.language) ? p.now.state : undefined;
            return (
              <li key={p.id}>
                <button type="button" aria-pressed={p.id === shown?.id} data-state={state} data-out={some ? !chosen : undefined} onClick={() => { setWho(p.id); if (choosing) setSome((old) => (chosen ? old!.filter((id) => id !== p.id) : [...old!, p.id])); }}>
                  {p.face ? <img src={p.face} alt="" /> : <span className="initial" aria-hidden="true">{[...p.nickname][0]?.toUpperCase()}</span>}
                  <b><bdi>{p.nickname}</bdi></b><small>{languageName(p.language, "en")}</small>
                </button>
              </li>
            );
          })}
        </ul>
        {some && <p className="wait">{choosing ? "Tap who may hear it. Nobody else can open it, not even an admin." : <>Only {picked.map((p) => p.nickname).join(", ")} got it. Tap anyone else and look at their phone. <button type="button" className="text" onClick={() => setSent({ busy: false })}>Choose again</button></>}</p>}
        <div className="write">
          <textarea className="words" aria-label="Your message" placeholder={words(mine)("write", { language: languageName(mine, mine) })} spellCheck={false} maxLength={1000} dir="auto" disabled={stuck} value={text} onChange={(e) => { setText(e.target.value); setMaybe(undefined); }} />
        </div>
        <div className="acts">
          <button type="button" className="hold" data-recording={talk.recording} disabled={!ready} {...talk.button}><Icon name="mic" />{talk.recording ? "Let go to send" : "Hold to talk"}</button>
          <button className="send" disabled={!ready || !text.trim() || picked.length < (some ? 1 : 0)}>{!some ? "Send to all" : picked.length === 1 ? `Send to ${picked[0].nickname}` : `Send to ${picked.length}`}<Icon name="up" size={20} /></button>
          {me?.sample && <button type="button" className="text" disabled={!ready} onClick={() => { aim(false); setText(BREAK); void run(async () => { setBroken(true); return tell({ secret: secret!, step: steps.wrong }); }, true); }}>Break one on purpose</button>}
        </div>
        {(sent.error ?? crew.error) && <p className="problem" role="alert">{sent.error ?? crew.error}</p>}
        {me?.sample && spent(sent.error) && <button type="button" className="btn" disabled={!ready} onClick={() => { setText(ALL); void run(async () => { setBroken(false); return tell({ secret: secret!, step: steps.all }); }); }}>Play the ready-made one</button>}
        {stuck && <p className="problem">Only some people can write to everyone here.</p>}
        {maybe && (
          <div className="ask">
            <p>This looks like it is for {maybe}. Send it to everyone?</p>
            <button type="button" className="btn" onClick={() => void send(true)}>Yes, everyone</button>
            <a className="btn q" href="/group.html">Choose who</a>
          </div>
        )}
        <div className="found" aria-live="polite">
          {going && <p className="wait">On its way. Each language is checked on its own…</p>}
          {post?.state === "confirm" && <p className="wait">This may be for one person. Nothing was sent. <a href="/group.html">Choose who it is for</a></p>}
          {over && (
            <>
              {broken && <p className="wait">{note}</p>}
              {good.length > 0 && <p className="verdict"><strong className="ok">{good.length === 1 ? `${languageName(good[0].language, "en")} checked. Delivered.` : `${good.length} languages checked. Delivered.`}</strong></p>}
              {bad.map((l) => <p key={l.language} className="verdict"><strong className="no">{languageName(l.language, "en")} was held.</strong><span className="no">✕ {l.broke ? `${readable(l.broke.expected)} → ${readable(l.broke.found)}` : "could not be checked"}</span></p>)}
              {post.recordedOn && <p className="wait">{savedOn(post.recordedOn)}</p>}
              {bad.length > 0 && <button type="button" className="btn" onClick={() => void run(async () => { setBroken(false); return sayAgain({ secret: secret!, postId: post.id, text: post.text }); })}>Say it again, only in {names}</button>}
            </>
          )}
        </div>
        {offers.map(([name, a]) => (
          <button type="button" className="reply" ref={bringUp} key={name} disabled={replying?.name === name && !problem} onClick={() => void reply(name)}>
            <img src={everyone.find((p) => p.nickname === name)?.face} alt="" />
            <span><small>{replying?.name === name && !problem ? `${name} is answering…` : `Tap to answer as ${name}`}</small><b lang={everyone.find((p) => p.nickname === name)?.language}>{a.text}</b></span>
          </button>
        ))}
        {problem && <p className="problem" role="alert">{problem}</p>}
      </form>
      {answer && !broken && (
        <aside className="came" ref={crew.kind === "office" ? bringUp : undefined} key={answer.id} aria-live="polite">
          <div>
            <small>{answer.from?.nickname} answered in {languageName(answer.originalLanguage, "en")}</small>
            <p className="big" dir="auto">{answer.text}</p>
            {crew.kind === "office" && <p className="kept"><b>Meaning checked</b></p>}
          </div>
          <Voice src={answer.audioUrl} />
        </aside>
      )}
    </div>
  );
}

function Name({ secret }: { secret: string }) {
  const me = useQuery(api.groups.me, { secret });
  return me?.state === "active" ? <option value={secret}>{me.name}, {me.people} people</option> : null;
}

// The chosen person's phone, as they would see it.
export function CrewScreen({ crew }: { crew: Crew }) {
  const { shown } = crew;
  // A junior's phone is read with the junior's own secret: what is shown is all they can open.
  const own = crew.kind === "office" && shown && !shown.real ? crew.all[JUNIORS.indexOf(shown.nickname) + 1] : undefined;
  const theirs = useQuery(api.groupPosts.feed, own ? { secret: own, paginationOpts: { numItems: 9, cursor: null } } : "skip")?.page.filter((p) => !p.mine);
  if (!shown) return <div className="sample" />;
  const stopped = shown.now?.state === "held" || shown.now?.state === "unchecked";
  return (
    <div className="sample" key={shown.id}>
      <div className="from">{shown.face ? <img src={shown.face} alt="" /> : <span>{[...shown.nickname][0]?.toUpperCase()}</span>}<div><b><bdi>{shown.nickname}</bdi></b><small>{languageName(shown.language, "en")}</small></div></div>
      {shown.now?.state === "sending" && !shown.left && <p className="quiet">…</p>}
      {(own ? (theirs ?? []) : shown.posts).slice(0, 3).map((p) => (
        <div className="letter" key={p.at}>{"private" in p && Boolean(p.private) && <small>Only for you</small>}<p lang={shown.language} dir="auto">{p.text}</p>{p.audioUrl && <Voice src={p.audioUrl} />}</div>
      ))}
      {!(own ? theirs : shown.posts)?.length && (!shown.now || shown.left) && <p className="quiet" lang={shown.language}>{WORDS[shown.language as Lang].empty}</p>}
      {shown.left && <span className="tag no">The last one was not for {shown.nickname}. It is not here.</span>}
      {stopped && !shown.left && <span className="tag no">The last one was held. It is not here.</span>}
    </div>
  );
}

export function BringPhones({ crew }: { crew: Crew }) {
  const [copied, setCopied] = useState(false);
  const { invite, everyone, me } = crew;
  if (!invite) return null;
  const url = joinUrl(invite.code);
  const real = me?.sample ? everyone.filter((p) => p.real).length : 0;
  return (
    <div className="hold-it" data-here={real > 0}>
      <Qr url={url} label="Code that joins this group" />
      <div>
        <b>{real ? <><Icon name="tick" size={18} /> {real} {real === 1 ? "phone" : "phones"} joined</> : crew.kind === "office" ? "Bring your own team" : "Bring your own crew"}</b>
        <p>Scan, pick a nickname and a language, and you are in. No number is asked for.</p>
        <button type="button" className="text" onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true), () => prompt("Join link", url))}>{copied ? "Copied" : "Copy the link"}</button>
        <SendOn mine="en" other={false} text={`Join “${me?.name ?? "our group"}”. Everyone writes in their own language:\n${url}`} />
      </div>
    </div>
  );
}
