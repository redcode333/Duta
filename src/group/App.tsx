// The group page: the groups this browser is in, the talk, and the details.
import { useConvexConnectionState, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import { plainError } from "../shared/talk";
import { Composer } from "./Composer";
import { useLanguage } from "./Join";
import { Log } from "./Log";
import { Side, type Tab } from "./Side";
import { change, forget, keep, makeSecret, useStore } from "./store";
import type { Ctx, Draft, Me } from "./types";
import { Avatar, Choice, Icon, Modal } from "./ui";
import { browserLanguage, languageName, LANGS, OWN_NAME, words, type Lang, type T } from "./words";

// In the order the server makes them.
const SAMPLE_NAMES = ["Asha", "Rosa", "Omar", "Mei", "Ravi", "Min-jun", "Lucía"];

function RailItem({ secret, on, onPick, t }: { secret: string; on: boolean; onPick: () => void; t: T }) {
  const me = useQuery(api.groups.me, { secret });
  if (me === null) return null;
  return (
    <li>
      <button className={on ? "on" : ""} aria-current={on || undefined} onClick={onPick}>
        <b><bdi>{me?.name ?? t("loading")}</bdi></b>
        {me?.state === "active" && <small>{t("counts", { people: me.people, languages: me.languages.length })}</small>}
      </button>
    </li>
  );
}

function NewGroup({ open, onClose, t, lang }: { open: boolean; onClose: () => void; t: T; lang: Lang }) {
  const create = useMutation(api.groups.create);
  const [name, setName] = useState("");
  const [nickname, setNickname] = useState("");
  const [language, setLanguage] = useState<Lang>(lang);
  const [error, setError] = useState<string>();
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    const secret = makeSecret();
    try {
      await create({ name, nickname, language, secret });
      keep(secret);
      onClose();
      setName("");
    } catch (failure) {
      setError(failure instanceof ConvexError ? String(failure.data) : plainError(failure));
    }
  }
  const dir = lang === "ar" ? "rtl" : "ltr";
  return (
    <Modal open={open} onClose={onClose} title={t("newGroup")} closeLabel={t("cancel")} dir={dir}>
      <form onSubmit={submit}>
        <label htmlFor="gname">{t("groupName")}</label>
        <input id="gname" className="field" value={name} maxLength={60} dir="auto" onChange={(e) => setName(e.target.value)} />
        <label htmlFor="gnick">{t("yourNickname")}</label>
        <input id="gnick" className="field" value={nickname} maxLength={24} dir="auto" onChange={(e) => setNickname(e.target.value)} />
        <p>{t("speaks")}</p>
        <Choice label={t("speaks")} dir={dir} value={language} onChange={setLanguage} options={LANGS.map((l) => ({ value: l, label: OWN_NAME[l] }))} />
        {error && <p className="problem" role="alert">{error}</p>}
        <p style={{ marginTop: 14 }}>
          <button className="btn" disabled={!name.trim() || !nickname.trim()}>{t("create")}</button>
        </p>
      </form>
    </Modal>
  );
}

// Try it alone: a new group with six sample people.
function useSample(tryIt: boolean) {
  const createSample = useMutation(api.groups.createSample);
  const store = useStore();
  const started = useRef(false);
  const [error, setError] = useState<string>();
  const check = useQuery(api.groups.me, store.sample ? { secret: store.sample[0] } : "skip");
  useEffect(() => {
    if (!tryIt) return;
    // One from before is opened again, unless it has been deleted.
    if (store.sample && check === undefined) return;
    if (store.sample && check) {
      change((old) => ({ ...old, current: old.sample![0] }));
      history.replaceState(null, "", location.pathname);
      return;
    }
    if (started.current) return;
    started.current = true;
    const secrets = SAMPLE_NAMES.map(makeSecret);
    createSample({ secrets }).then(
      () => {
        change((old) => ({ secrets: [...old.secrets, secrets[0]], current: secrets[0], sample: secrets }));
        history.replaceState(null, "", location.pathname);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      },
      (failure) => setError(failure instanceof ConvexError ? String(failure.data) : plainError(failure)),
    );
  }, [tryIt, store.sample, check, createSample]);
  return error;
}

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  const connection = useConvexConnectionState();
  useEffect(() => {
    const set = () => setOnline(navigator.onLine);
    window.addEventListener("online", set);
    window.addEventListener("offline", set);
    return () => {
      window.removeEventListener("online", set);
      window.removeEventListener("offline", set);
    };
  }, []);
  return online && (connection.isWebSocketConnected || !connection.hasEverConnected);
}

// Three things worth trying in the sample group, sent with one tap. Only seen as
// Asha, who speaks English, so the words are English.
function Suggestions({ ctx }: { ctx: Ctx }) {
  const send = useMutation(api.groupPosts.send);
  const spoil = useMutation(api.groupPosts.sendSpoiled);
  const [done, setDone] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const run = (id: string, work: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    work()
      .then(() => setDone((old) => [...old, id]), (failure) => setError(failure instanceof ConvexError ? String(failure.data) : plainError(failure)))
      .finally(() => setBusy(false));
  };
  const found = useQuery(api.groups.people, { secret: ctx.secret, paginationOpts: { numItems: 20, cursor: null } });
  const pick = (name: string) => found?.page.find((p) => p.nickname === name);
  const two = [pick("Ravi"), pick("Mei")].flatMap((p) => (p && !p.you ? [{ id: p.id, nickname: p.nickname }] : []));
  const all = "Work starts at 6 am tomorrow.";
  const some = "The client visits at 3. Please keep this between us.";
  const { secret } = ctx;
  const steps = [
    { id: "all", title: "Tell everyone", what: `“${all}” in six languages`, go: () => send({ secret, text: all, to: { kind: "everyone" }, confirmed: true }) },
    ...(two.length === 2
      ? [{ id: "some", title: "Tell only Ravi and Mei", what: `“${some}”`, go: () => send({ secret, text: some, to: { kind: "people", people: two.map((p) => p.id) } }) }]
      : []),
    { id: "spoil", title: "Break one on purpose", what: "Korean is told 5 am, not 6. Watch it stop.", go: () => spoil({ secret }) },
  ];
  return (
    <div className="tries" role="group" aria-label="Things to try">
      {steps.map((s, i) => (
        <button type="button" key={s.id} disabled={busy} className={done.includes(s.id) ? "done" : ""} onClick={() => run(s.id, s.go)}>
          <b>{done.includes(s.id) ? <Icon name="check" size={16} /> : `${i + 1}.`} {s.title}</b>
          <small>{s.what}</small>
        </button>
      ))}
      {done.includes("some") && <p>Now choose Omar in “See it as” above. The private message is not there.</p>}
      {error && <p className="problem" role="alert">{error}</p>}
    </div>
  );
}

function Talk({ secret, me, t, lang, onBack }: { secret: string; me: Me; t: T; lang: Lang; onBack: () => void }) {
  const dir = lang === "ar" ? "rtl" : "ltr";
  // Kept the same from one keystroke to the next, so the messages are not redrawn.
  const ctx: Ctx = useMemo(() => ({ secret, me, t, lang, dir }), [secret, me, t, lang, dir]);
  const [draft, setDraft] = useState<Draft>({});
  const [text, setText] = useState("");
  const [tab, setTab] = useState<Tab>("people");
  const [side, setSide] = useState(false);
  const store = useStore();
  const online = useOnline();
  const opener = useRef<HTMLElement>(null);
  const show = (next: Tab, from: HTMLElement) => {
    opener.current = from;
    setTab(next);
    setSide(true);
    // Focus moves into the panel where it slides over, and back out on closing.
    setTimeout(() => document.querySelector<HTMLElement>(".side.open [role=tab][data-state=active]")?.focus(), 320);
  };
  const close = useCallback(() => {
    setSide(false);
    opener.current?.focus();
  }, []);
  const take = useCallback((next: Draft, words?: string) => {
    setDraft(next);
    if (words !== undefined) setText(words);
    setTimeout(() => document.querySelector<HTMLInputElement>(".write input")?.focus(), 0);
  }, []);
  const sample = store.sample?.includes(secret) ? store.sample : undefined;
  const suggest = sample?.[0] === secret;

  return (
    <>
      <main className="talk">
        <header className="top">
          <button className="ic phone" aria-label={t("allGroups")} onClick={onBack}><Icon name="back" /></button>
          <div>
            <h1><bdi>{me.name}</bdi></h1>
            <small>{t("counts", { people: me.people, languages: me.languages.length })}</small>
          </div>
          <button className="ic" aria-label={t("showQr")} onClick={(e) => show("invite", e.currentTarget)}><Icon name="qr" /></button>
          <button className="ic" aria-label={t("showPeople")} onClick={(e) => show("people", e.currentTarget)}><Icon name="people" /></button>
        </header>
        {!online && <p className="banner off" role="status">{t("offline")}</p>}
        {sample && (
          <div className="banner">
            <span>{t("seeAs")}</span>
            <Choice
              label={t("seeAs")}
              dir={dir}
              value={secret}
              options={sample.map((s, i) => ({ value: s, label: SAMPLE_NAMES[i] }))}
              onChange={(s) => change((old) => ({ ...old, current: s, secrets: old.secrets.map((x) => (x === secret ? s : x)) }))}
            />
            <span>{t("samples")}</span>
          </div>
        )}
        <Log ctx={ctx} onDraft={take} />
        {suggest && <Suggestions ctx={ctx} />}
        <Composer ctx={ctx} draft={draft} setDraft={setDraft} text={text} setText={setText} />
      </main>
      <Side ctx={ctx} tab={tab} setTab={setTab} open={side} onClose={close} />
    </>
  );
}

export default function App({ tryIt }: { tryIt: boolean }) {
  const store = useStore();
  const sampleError = useSample(tryIt);
  const current = store.current ?? store.secrets.at(-1);
  const found = useQuery(api.groups.me, current ? { secret: current } : "skip");
  const [rails, setRails] = useState(false);
  const [making, setMaking] = useState(false);
  const own = found ? (found.state === "active" ? found.me.language : found.language) : undefined;
  const lang = (own ?? localStorage.getItem("duta-language") ?? browserLanguage()) as Lang;
  const t = useMemo(() => words(lang), [lang]);
  useLanguage(lang);
  useEffect(() => {
    if (own) localStorage.setItem("duta-language", own);
  }, [own]);

  // A group that was deleted leaves the list by itself.
  useEffect(() => {
    if (current && found === null) forget(current);
  }, [current, found]);

  const state = (children: React.ReactNode) => (
    <main className="talk">
      <header className="top">
        <button className="ic phone" aria-label={t("allGroups")} onClick={() => setRails(true)}><Icon name="back" /></button>
        <div />
      </header>
      <div className="state">{children}</div>
    </main>
  );

  return (
    <div className={rails ? "app rails" : "app"}>
      <nav className="rail" aria-label={t("groups")}>
        <div className="logo">DŪTA</div>
        <ul>
          {store.secrets.map((secret) => (
            <RailItem key={secret} secret={secret} on={secret === current} t={t} onPick={() => { change((old) => ({ ...old, current: secret })); setRails(false); }} />
          ))}
        </ul>
        <button className="new" onClick={() => setMaking(true)}><Icon name="plus" />{t("newGroup")}</button>
        {found?.state === "active" && (
          <div className="me">
            <Avatar name={found.me.nickname} />
            <span>{found.me.nickname}<small>{t("youSpeak", { language: languageName(found.me.language, lang) })}</small></span>
          </div>
        )}
      </nav>
      {!current ? (
        <main className="talk">
          <div className="state">
            <p role="status">{tryIt && !sampleError ? t("loading") : (sampleError ?? t("noGroups"))}</p>
            {(!tryIt || sampleError) && (
              <>
                <button className="btn" onClick={() => setMaking(true)}>{t("newGroup")}</button>
                <button className="btn q" onClick={() => (location.hash = "#try")}>{t("tryThis")}</button>
              </>
            )}
          </div>
        </main>
      ) : found === undefined ? (
        state(<p role="status">{t("loading")}</p>)
      ) : found === null ? null : found.state === "waiting" ? (
        state(<p role="status">{t("waitingIn", { name: found.name })}</p>)
      ) : found.state === "removed" ? (
        state(
          <>
            <p role="alert">{t("removed", { name: found.name })}</p>
            <button className="btn q" onClick={() => forget(current)}>{t("forget")}</button>
          </>,
        )
      ) : (
        <Talk key={current} secret={current} me={found as Me} t={t} lang={lang} onBack={() => setRails(true)} />
      )}
      <NewGroup open={making} onClose={() => setMaking(false)} t={t} lang={lang} />
    </div>
  );
}
