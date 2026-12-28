// The message box. Who it is for is always said in words above it, and the box
// changes colour for a private message.
import * as Dialog from "@radix-ui/react-dialog";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useCallback, useState } from "react";
import { VList } from "virtua";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { plainError, useHold } from "../shared/talk";
import { Ask } from "./Ask";
import { justMoved, list, type Aim, type Ctx, type Draft, type Person } from "./types";
import { Avatar, Icon } from "./ui";
import { languageName, refusal } from "./words";
import { voiceIn } from "../shared/pitch";

function Picker({ ctx, aim, onAim, onClose }: { ctx: Ctx; aim: Aim | undefined; onAim: (a: Aim) => void; onClose: () => void }) {
  const { t, lang, me, secret, dir } = ctx;
  const [search, setSearch] = useState("");
  const choices = useQuery(api.groupPosts.choices, me.can.messageChosen ? { secret } : "skip");
  const people = usePaginatedQuery(api.groups.people, me.can.seeList ? { secret, search } : "skip", { initialNumItems: 30 });
  const chosen = aim?.kind === "people" ? aim.people : [];
  const toggle = (p: Person) => {
    const next = chosen.some((c) => c.id === p.id) ? chosen.filter((c) => c.id !== p.id) : [...chosen, p];
    onAim(next.length ? { kind: "people", people: next } : me.can.messageEveryone ? { kind: "everyone" } : { kind: "people", people: [] });
  };
  const chip = (label: string, on: boolean, pick: Aim) => (
    <button type="button" key={label} className={on ? "on" : ""} aria-pressed={on} onClick={() => onAim(pick)}>{label}</button>
  );
  const others = people.results.filter((p) => !p.you);

  return (
    <Dialog.Content className="pick" aria-describedby={undefined} dir={dir} onOpenAutoFocus={(e) => e.preventDefault()}>
      <Dialog.Title className="sr">{t("chooseWho")}</Dialog.Title>
      {me.can.seeList && (
        <label className="search">
          <Icon name="search" size={18} />
          <input autoFocus placeholder={t("search")} aria-label={t("search")} value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
      )}
      <div className="quick">
        {me.can.messageEveryone && chip(t("everyone"), !aim || aim.kind === "everyone", { kind: "everyone" })}
        {me.can.messageChosen && chip(t("admins"), aim?.kind === "admins", { kind: "admins" })}
        {choices?.languages.map((l) =>
          chip(languageName(l.language, lang), aim?.kind === "language" && aim.language === l.language, { kind: "language", language: l.language }),
        )}
      </div>
      {me.can.seeList && (
        <div className="opts">
          {!others.length && people.status !== "LoadingFirstPage" && <p className="state">{t("noOne")}</p>}
          <VList
            style={{ height: "100%" }}
            onScroll={() => people.status === "CanLoadMore" && people.loadMore(30)}
          >
            {others.map((p) => (
              <label className="opt" key={p.id}>
                <input type="checkbox" checked={chosen.some((c) => c.id === p.id)} onChange={() => toggle({ id: p.id, nickname: p.nickname })} />
                <Avatar name={p.nickname} />
                <span><b>{p.nickname}</b><small>{languageName(p.language, lang)}{justMoved(p.movedAt) ? `, ${t("newBrowser")}` : ""}</small></span>
                <i className="ck"><Icon name="check" size={16} /></i>
              </label>
            ))}
          </VList>
        </div>
      )}
      <button type="button" className="btn" onClick={onClose}>{t("done")}</button>
    </Dialog.Content>
  );
}

export function Composer({ ctx, draft, setDraft, text, setText }: { ctx: Ctx; draft: Draft; setDraft: (d: Draft) => void; text: string; setText: (s: string) => void }) {
  const { t, lang, me, secret } = ctx;
  const send = useMutation(api.groupPosts.send);
  const sendAudio = useMutation(api.groupPosts.sendAudio);
  const uploadUrl = useMutation(api.groupPosts.uploadUrl);
  const sayAgain = useMutation(api.groupPosts.sayAgain);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [asked, setAsked] = useState<{ why: "confirm" | "unknown" | "two" | "unclear"; name: string; people: Person[] }>();

  const { aim, replyTo, again } = draft;
  const reply = replyTo?.private && !aim ? replyTo : undefined;
  const effective: Aim | undefined = aim ?? (reply || !me.can.messageEveryone ? undefined : { kind: "everyone" });
  const nobody = !again && !reply && (!effective || (effective.kind === "people" && !effective.people.length));
  const isPrivate = !again && Boolean(reply || (effective && effective.kind !== "everyone"));
  const stuck = me.me.muted || (!me.can.messageEveryone && !me.can.messageChosen && !replyTo);

  const label = again
    ? again.languages.map((l) => languageName(l, lang)).join(", ")
    : reply
      ? t("only", { names: list(reply.names, t) })
      : !effective
        ? t("chooseWho")
        : effective.kind === "everyone"
          ? t("everyoneN", { n: me.people - 1 })
          : effective.kind === "admins"
            ? t("admins")
            : effective.kind === "language"
              ? t("speakers", { language: languageName(effective.language, lang) })
              : effective.people.length
                ? t("only", { names: list(effective.people.slice(0, 2).map((p) => p.nickname), t, Math.max(0, effective.people.length - 2)) })
                : t("chooseWho");

  const toServer = (a: Aim | undefined) =>
    a?.kind === "people" ? { kind: "people" as const, people: a.people.map((p) => p.id) } : a;
  const fail = (failure: unknown) => setError(refusal(failure instanceof ConvexError ? String(failure.data) : plainError(failure), lang));
  const clear = () => {
    setText("");
    setDraft({});
    setAsked(undefined);
  };

  async function post(to: Aim | undefined, confirmed?: boolean) {
    setBusy(true);
    setError(undefined);
    try {
      if (again) {
        await sayAgain({ secret, postId: again.id, text });
        clear();
      } else {
        const result = await send({ secret, text, to: toServer(to), replyTo: replyTo?.id, confirmed });
        if (result.confirm) setAsked({ why: "confirm", name: "", people: result.confirm });
        else if (result.ask) setAsked({ why: result.ask.why, name: result.ask.name, people: result.ask.choices });
        else clear();
      }
    } catch (failure) {
      fail(failure);
    }
    setBusy(false);
  }

  async function record(blob: Blob) {
    setBusy(true);
    setError(undefined);
    try {
      const url = await uploadUrl({ secret });
      const response = await fetch(url, { method: "POST", headers: { "Content-Type": blob.type }, body: blob });
      if (!response.ok) throw new Error(`upload failed: ${response.status}`);
      const { storageId } = (await response.json()) as { storageId: Id<"_storage"> };
      await sendAudio({ secret, storageId, to: toServer(aim), replyTo: replyTo?.id, voice: await voiceIn(blob) });
      setDraft({});
    } catch (failure) {
      fail(failure);
    }
    setBusy(false);
  }
  const short = useCallback((why: "microphone" | "short") => setError(why === "short" ? t("short") : t("mic")), [t]);
  const talk = useHold((blob) => void record(blob), short);

  return (
    <form
      className={isPrivate ? "compose p" : "compose"}
      onSubmit={(e) => {
        e.preventDefault();
        // With no one chosen, a typed message is still read for a name.
        if (!busy && text.trim() && !stuck) void post(effective && !nobody ? (aim ?? undefined) : undefined);
      }}
    >
      {asked && (
        <Ask
          ctx={ctx}
          {...asked}
          busy={busy}
          onPeople={(people) => void post({ kind: "people", people })}
          onEveryone={() => void post({ kind: "everyone" }, true)}
          onChoose={me.can.messageChosen ? () => { setAsked(undefined); setOpen(true); } : undefined}
          onCancel={() => setAsked(undefined)}
        />
      )}
      {(again || replyTo) && (
        <p className="note plain">
          {again ? t("sayingAgain", { languages: label }) : `${t("reply")}: ${replyTo!.names[0]}`}{" "}
          <button type="button" className="ic" style={{ display: "inline-grid", verticalAlign: "middle" }} aria-label={t("cancel")} onClick={clear}>
            <Icon name="close" size={16} />
          </button>
        </p>
      )}
      {!again && (
        <Dialog.Root open={open} onOpenChange={setOpen} modal={false}>
          <Dialog.Trigger asChild>
            <button type="button" className="to" disabled={!me.can.messageChosen}>
              {isPrivate && <Icon name="lock" size={18} />}
              <span>{t("to")}</span>
              <b>{label}</b>
              {me.can.messageChosen && <Icon name="down" size={18} />}
            </button>
          </Dialog.Trigger>
          <Picker ctx={ctx} aim={effective} onAim={(a) => setDraft({ ...draft, aim: a })} onClose={() => setOpen(false)} />
        </Dialog.Root>
      )}
      {isPrivate && <p className="note">{t("nobodySees")}</p>}
      {stuck && <p className="note plain">{me.me.muted ? t("muted") : t("cannotSend")}</p>}
      {error && <p className="problem" role="alert">{error}</p>}
      {talk.recording && <p className="note plain" role="status">{t("listening")}</p>}
      <div className="write">
        <input
          placeholder={t("write", { language: languageName(me.me.language, lang) })}
          aria-label={t("yourMessage")}
          value={text}
          maxLength={1000}
          dir="auto"
          disabled={stuck}
          onChange={(e) => { setText(e.target.value); setAsked(undefined); }}
        />
        <button type="button" className="round mic" aria-label={t("holdToTalk")} data-recording={talk.recording} disabled={stuck || busy || Boolean(again)} {...talk.button}>
          <Icon name="mic" size={22} />
        </button>
        <button className="round go" aria-label={t("send")} disabled={stuck || busy || !text.trim()}>
          <Icon name="up" size={22} />
        </button>
      </div>
    </form>
  );
}
