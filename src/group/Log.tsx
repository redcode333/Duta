// The messages, oldest at the top. Only the sender sees how each language fared.
import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { usePaginatedQuery } from "convex-helpers/react";
import { memo, useEffect, useRef, useState } from "react";
import { VList, type VListHandle } from "virtua";
import { api } from "../../convex/_generated/api";
import { plainError } from "../shared/talk";
import { Ask } from "./Ask";
import { list, type Ctx, type Draft, type Item, type Person } from "./types";
import { Avatar, Icon } from "./ui";
import { languageName, refusal } from "./words";

const player = typeof Audio === "undefined" ? null : new Audio();
const BARS = [5, 9, 14, 8, 18, 12, 6, 15, 20, 11, 7, 16, 10, 5, 13, 18, 9, 6, 12, 7];

function Play({ url, label }: { url: string; label: string }) {
  return (
    <div className="v">
      <button type="button" aria-label={label} onClick={() => { player!.src = url; void player!.play(); }}>
        <Icon name="play" />
      </button>
      <span aria-hidden="true">{BARS.map((h, i) => <i key={i} style={{ height: h }} />)}</span>
    </div>
  );
}

function Fared({ ctx, item, start, onAgain }: { ctx: Ctx; item: Item; start: boolean; onAgain: (languages: string[]) => void }) {
  const { t, lang } = ctx;
  const held = item.lines.filter((l) => l.state === "held" || l.state === "unchecked");
  const [open, setOpen] = useState<boolean>();
  const shown = open ?? (start || held.length > 0);
  const all = item.lines.reduce((n, l) => n + l.people, 0);
  const got = item.lines.reduce((n, l) => n + (l.state === "delivered" ? l.people : 0), 0);
  const fine = item.lines.filter((l) => l.state === "delivered").sort((a, b) => b.people - a.people);
  const count = (n: number) => (n === 1 ? t("onePerson") : t("peopleN", { n }));
  const names = (languages: { language: string }[]) => languages.map((l) => languageName(l.language, lang)).join(", ");
  const sayAgain = useMutation(api.groupPosts.sayAgain);
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);
  // One tap sends it again with the half added, to the held languages only.
  const answer = (text: string) => {
    setBusy(true);
    sayAgain({ secret: ctx.secret, postId: item.id, text }).then(
      () => setProblem(undefined),
      (failure) => {
        setBusy(false);
        setProblem(refusal(failure instanceof ConvexError ? String(failure.data) : plainError(failure), lang));
      },
    );
  };

  return (
    <>
      <button type="button" className="stat" aria-expanded={shown} onClick={() => setOpen(!shown)}>
        <span>{t("deliveredTo", { n: got, all })}</span>
        {held.length > 0 && <b>{t("heldLangs", { languages: names(held) })}</b>}
        <Icon name="down" size={18} />
      </button>
      {shown && (
        <ul className="langs">
          {held.map((l) => (
            <li key={l.language} className="held">
              <b>{languageName(l.language, lang)}</b>
              <span dir="auto">
                {l.state === "unchecked"
                  ? t("unchecked")
                  : l.broke &&
                      !["negation", "respect", "coverage", "language", "reading"].includes(l.broke.rule) &&
                      // "nothing came back as 7" says less than this.
                      l.broke.expected !== "none" &&
                      l.broke.found !== "none"
                    ? t("cameBack", { said: readable(l.broke.expected, lang), found: readable(l.broke.found, lang) })
                    : t("meaningChanged")}
              </span>
              <small>{count(l.people)}</small>
            </li>
          ))}
          {item.half && item.state === "failed" && (
            <li className="act half">
              <span>{t("halfAsk", { time: item.half.said })}</span>
              <button type="button" className="btn" disabled={busy} onClick={() => answer(item.half!.am)}>{t("morning")}</button>
              <button type="button" className="btn" disabled={busy} onClick={() => answer(item.half!.pm)}>{t("afternoon")}</button>
              {problem && <p className="problem" role="alert">{problem}</p>}
            </li>
          )}
          {held.length > 0 && item.state === "failed" && (
            <li className="act">
              <button type="button" className="btn" onClick={() => onAgain(held.map((l) => l.language))}>{t("sayAgain")}</button>
            </li>
          )}
          {fine.map((l) => (
            <li key={l.language} className="got">
              <b>{languageName(l.language, lang)}</b>
              <span lang={l.language} dir="auto">{l.text ?? t("delivered")}</span>
              {l.audioUrl ? (
                <button type="button" className="hear" aria-label={t("playIn", { language: languageName(l.language, lang) })} onClick={() => { player!.src = l.audioUrl!; void player!.play(); }}>
                  <Icon name="play" size={18} />
                </button>
              ) : (
                <i />
              )}
              <small>{l.back ? <span dir="auto">{t("readsBack", { text: l.back })}</span> : null} {l.people > 1 && count(l.people)}</small>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// "06:00" reads as "6 am" to people.
// Times and dates as a person writes them, not as the check stores them.
function readable(value: string, lang: string) {
  if (/^\d{4}-\d\d-\d\d$/.test(value)) {
    return new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(value));
  }
  const time = value.match(/^(\d\d):(\d\d)$/);
  if (!time) return value;
  const hour = Number(time[1]);
  return `${hour % 12 || 12}${time[2] === "00" ? "" : `:${time[2]}`} ${hour < 12 ? "am" : "pm"}`;
}

const Bubble = memo(function Bubble({ ctx, item, start, onDraft }: { ctx: Ctx; item: Item; start: boolean; onDraft: (d: Draft, text?: string) => void }) {
  const { t, lang, me, secret } = ctx;
  const confirm = useMutation(api.groupPosts.confirm);
  const [error, setError] = useState<string>();
  const who = item.from?.nickname ?? "?";
  const names = list(item.with, t, item.withMore);
  const only = !item.private ? null : item.mine ? t("only", { names }) : names ? t("onlyYou", { names }) : t("onlyYouAlone");
  const answer = (yes: boolean, to?: { kind: "everyone" } | { kind: "people"; people: Person["id"][] }) =>
    confirm({ secret, postId: item.id, yes, to }).catch((failure) =>
      setError(refusal(failure instanceof ConvexError ? String(failure.data) : plainError(failure), lang)),
    );
  const marks = (
    <>
      {item.again && <small className="stat plain">{t("againMark", { languages: item.again.map((l) => languageName(l, lang)).join(", ") })}</small>}
      {item.planted && <small className="stat plain">{t("plantedMark", { languages: languageName(item.planted, lang) })}</small>}
    </>
  );
  const body = (
    <div className="b">
      {only && (
        <>
          <span className="only"><Icon name="lock" size={16} />{only}</span>
          <br />
        </>
      )}
      {item.audioUrl && <Play url={item.audioUrl} label={t("play", { name: who })} />}
      <span dir="auto">{item.text || (item.state === "sending" ? t("hearing") : "")}</span>
      {item.original && <p className="orig" lang={item.originalLanguage} dir="auto">{item.original}</p>}
    </div>
  );

  if (!item.mine) {
    const reply = (everyone: boolean) =>
      onDraft({
        replyTo: { id: item.id, names: [who, ...item.with], private: item.private && !everyone },
        aim: everyone ? { kind: "everyone" } : undefined,
      });
    return (
      <article className={item.private ? "m priv" : "m"}>
        <p className="who"><b>{who}</b>, {languageName(item.from?.language ?? "en", lang)}</p>
        <Avatar name={who} />
        {body}
        <div className="meta">
          <button type="button" onClick={() => reply(false)}>{t("reply")}</button>
          {item.private && me.can.messageEveryone && <button type="button" onClick={() => reply(true)}>{t("replyAll")}</button>}
        </div>
      </article>
    );
  }
  return (
    <article className={item.private ? "m mine priv" : "m mine"}>
      {body}
      {item.state === "confirm" && item.heard && (
        <Ask
          ctx={ctx}
          why={item.heard.why}
          name={item.heard.name}
          people={item.heard.people}
          onPeople={(people) => void answer(true, { kind: "people", people: people.map((p) => p.id) })}
          onEveryone={() => void answer(true, { kind: "everyone" })}
          onCancel={() => void answer(false)}
        />
      )}
      {item.state === "sending" && <span className="stat plain" role="status">{item.text ? t("sending") : t("hearing")}</span>}
      {item.lines.length > 0 && item.state !== "sending" && (
        <Fared ctx={ctx} item={item} start={start} onAgain={(languages) => onDraft({ again: { id: item.id, languages } }, item.text)} />
      )}
      {item.state === "failed" && !item.lines.length && <span className="stat plain" role="alert">{item.note ?? t("wrong")}</span>}
      {error && <p className="problem" role="alert">{error}</p>}
      {marks}
    </article>
  );
});

export const Log = memo(function Log({ ctx, onDraft, empty }: { ctx: Ctx; onDraft: (d: Draft, text?: string) => void; empty?: React.ReactNode }) {
  const { t, secret } = ctx;
  const { results, status, loadMore } = usePaginatedQuery(api.groupPosts.feed, { secret }, { initialNumItems: 30 });
  const items = [...results].reverse();
  const last = items.at(-1);
  const ref = useRef<VListHandle>(null);
  const atEnd = useRef(true);
  const lastSeen = useRef<string>(undefined);
  const [said, setSaid] = useState("");

  // Older pages are added above without moving what is being read.
  const shift = lastSeen.current === last?.id;
  useEffect(() => {
    const fresh = lastSeen.current !== undefined && last && lastSeen.current !== last.id;
    if (fresh && !last.mine) setSaid(t("newFrom", { name: last.from?.nickname ?? "", text: last.text }));
    if (last && (atEnd.current || (fresh && last.mine))) {
      // In the try-it group a sent message opens its details, so its top is shown.
      ref.current?.scrollToIndex(items.length - 1, { align: ctx.me.sample && last.mine && last.lines.length ? "start" : "end" });
    }
    lastSeen.current = last?.id;
  }, [results, last?.id]);

  return (
    <section className="log" aria-label={t("messages")}>
      <p className="sr" role="status" aria-live="polite">{said}</p>
      {status === "LoadingFirstPage" ? (
        <div className="state" role="status">{t("loading")}</div>
      ) : !items.length ? (
        <div className="state">
          <p>{t("noMessages")}</p>
          {empty}
        </div>
      ) : (
        <VList
          ref={ref}
          className="vlist"
          style={{ height: "100%" }}
          shift={shift}
          onScroll={(offset) => {
            const list = ref.current!;
            atEnd.current = list.scrollSize - offset - list.viewportSize < 80;
            if (offset < 200 && status === "CanLoadMore") loadMore(30);
          }}
        >
          {items.map((item) => (
            <div className="row" key={item.id}>
              <Bubble ctx={ctx} item={item} start={Boolean(ctx.me.sample) && item.id === last?.id} onDraft={onDraft} />
            </div>
          ))}
        </VList>
      )}
    </section>
  );
});
