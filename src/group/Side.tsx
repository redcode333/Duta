// The group's details: its people, what each may do, and how to join.
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as Switch from "@radix-ui/react-switch";
import * as Tabs from "@radix-ui/react-tabs";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { memo, useState } from "react";
import { VList } from "virtua";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { mayActOn } from "../../convex/lib/groupRules";
import { plainError } from "../shared/talk";
import { joinUrl } from "./Poster";
import { justMoved, type Ctx } from "./types";
import { Avatar, Choice, Icon, Modal, Qr } from "./ui";
import { changeLine, LANGS, languageName, refusal, SCAN } from "./words";

export type Tab = "people" | "perm" | "invite";

// Runs a change and says what went wrong, in the reader's language.
function useTry(ctx: Ctx) {
  const [error, setError] = useState<string>();
  const run = async (work: () => Promise<unknown>) => {
    setError(undefined);
    try {
      await work();
    } catch (failure) {
      setError(refusal(failure instanceof ConvexError ? String(failure.data) : plainError(failure), ctx.lang));
    }
  };
  return { run, note: error && <p className="problem" role="alert">{error}</p> };
}

type Row = { id: Id<"people">; nickname: string; language: string; role: "owner" | "admin" | "member"; muted: boolean; you: boolean; movedAt: number | null };

function People({ ctx }: { ctx: Ctx }) {
  const { t, lang, me, secret, dir } = ctx;
  const [search, setSearch] = useState("");
  const list = usePaginatedQuery(api.groups.people, me.can.seeList ? { secret, search } : "skip", { initialNumItems: 30 });
  const waiting = useQuery(api.groups.waiting, me.can.admit ? { secret } : "skip");
  const changes = usePaginatedQuery(api.groups.activity, me.can.seeActivity ? { secret } : "skip", { initialNumItems: 10 });
  const admit = useMutation(api.groups.admit);
  const remove = useMutation(api.groups.remove);
  const mute = useMutation(api.groups.mute);
  const setAdmin = useMutation(api.groups.setAdmin);
  const handOver = useMutation(api.groups.handOver);
  const leave = useMutation(api.groups.leave);
  const personal = useMutation(api.invites.personalCode);
  const { run, note } = useTry(ctx);
  const [sure, setSure] = useState<{ title: string; work: () => Promise<unknown> }>();
  const [code, setCode] = useState<string>();

  const item = (label: string, work: () => void, danger?: boolean) => (
    <DropdownMenu.Item className={danger ? "item danger" : "item"} onSelect={work}>{label}</DropdownMenu.Item>
  );
  const options = (p: Row) => {
    const act = mayActOn(me.me.role, p.role, p.you);
    const may = {
      admin: me.can.manageAdmins && !p.you && p.role !== "owner",
      code: me.can.personalCode && (me.me.role === "owner" || p.role === "member" || p.you),
      leave: p.you && me.me.role !== "owner",
    };
    if (!act && !may.admin && !may.code && !may.leave) return null;
    return (
      <DropdownMenu.Root dir={dir}>
        <DropdownMenu.Trigger className="ic" aria-label={t("options", { name: p.nickname })}>
          <Icon name="dots" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content className="menu" align="end">
            {may.admin && item(p.role === "admin" ? t("unAdmin") : t("makeAdmin"), () => void run(() => setAdmin({ secret, personId: p.id, on: p.role !== "admin" })))}
            {may.admin && me.can.handOver && item(t("handOver"), () => setSure({ title: `${t("handOver")}: ${p.nickname}`, work: () => handOver({ secret, personId: p.id }) }))}
            {act && me.can.mute && item(p.muted ? t("unmute") : t("mute"), () => void run(() => mute({ secret, personId: p.id, on: !p.muted })))}
            {may.code && item(t("newCodeFor"), () => void run(async () => setCode(await personal({ secret, personId: p.id }))))}
            {act && me.can.remove && item(t("remove"), () => setSure({ title: `${t("remove")}: ${p.nickname}`, work: () => remove({ secret, personId: p.id }) }), true)}
            {may.leave && item(t("leave"), () => setSure({ title: t("leave"), work: () => leave({ secret }) }), true)}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    );
  };

  return (
    <>
      {me.can.seeList && (
        <label className="search">
          <Icon name="search" size={18} />
          <input placeholder={t("search")} aria-label={t("search")} value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
      )}
      {waiting?.slice(0, 2).map((p) => (
        <div className="wait" key={p.id}>
          <b>{t("wantsToJoin", { name: p.nickname })}</b>
          <br />
          <small>{t("speaksScanned", { language: languageName(p.language, lang) })}</small>
          <div>
            <button className="btn" onClick={() => void run(() => admit({ secret, personId: p.id, yes: true }))}>{t("letIn")}</button>
            <button className="btn q" onClick={() => void run(() => admit({ secret, personId: p.id, yes: false }))}>{t("refuse")}</button>
          </div>
        </div>
      ))}
      {note}
      {!me.can.seeList ? (
        <p className="state">{t("listHidden")}</p>
      ) : list.status === "LoadingFirstPage" ? (
        <p className="state" role="status">{t("loading")}</p>
      ) : !list.results.length ? (
        <p className="state">{t("noOne")}</p>
      ) : (
        <div className="list">
          <VList style={{ height: "100%" }} onScroll={() => list.status === "CanLoadMore" && list.loadMore(30)}>
            {list.results.map((p) => (
              <div className="row" key={p.id}>
                <Avatar name={p.nickname} />
                <span>
                  <b>{p.nickname}</b>
                  <small>{p.you ? `${t("you")}, ` : ""}{languageName(p.language, lang)}{p.muted ? `, ${t("mutedMark")}` : ""}{justMoved(p.movedAt) ? `, ${t("newBrowser")}` : ""}</small>
                </span>
                {p.role !== "member" && <em>{t(p.role)}</em>}
                {options(p)}
              </div>
            ))}
          </VList>
        </div>
      )}
      {me.can.seeActivity && (
        <details>
          <summary>{t("changes")}</summary>
          <ul className="changes">
            {!changes.results.length && <li>{t("noChanges")}</li>}
            {changes.results.map((c) => (
              <li key={c.id}>
                <span>{changeLine(c.who, c.what, c.target ?? undefined, lang)}</span> · {new Date(c.at).toLocaleString(lang, { dateStyle: "short", timeStyle: "short" })}
              </li>
            ))}
          </ul>
          {changes.status === "CanLoadMore" && <button className="btn q" onClick={() => changes.loadMore(20)}>{t("loadMore")}</button>}
        </details>
      )}
      <Modal open={Boolean(sure)} onClose={() => setSure(undefined)} title={sure?.title ?? ""} closeLabel={t("cancel")} dir={dir}>
        <p>{t("sure")}</p>
        <button className="btn" onClick={() => { void run(sure!.work); setSure(undefined); }}>{t("yes")}</button>
      </Modal>
      <Modal open={Boolean(code)} onClose={() => setCode(undefined)} title={t("oneUse")} closeLabel={t("close")} dir={dir}>
        {code && (
          <>
            <div className="qr"><Qr url={joinUrl(code)} label={t("oneUse")} /></div>
            <p>{t("oneUseNote")}</p>
            <button className="btn q" onClick={() => void navigator.clipboard.writeText(joinUrl(code))}>{t("copy")}</button>
          </>
        )}
      </Modal>
    </>
  );
}

function Permissions({ ctx }: { ctx: Ctx }) {
  const { t, me, secret, dir } = ctx;
  const set = useMutation(api.groups.setPermission);
  const drop = useMutation(api.groups.deleteGroup);
  const { run, note } = useTry(ctx);
  const [sure, setSure] = useState(false);
  const locked = !me.can.changePermissions;
  const rows = ["messageEveryone", "messageChosen", "invite", "seeList"] as const;
  const notes = { messageEveryone: t("p_messageEveryoneNote"), seeList: t("p_seeListNote"), messageChosen: "", invite: "" };

  return (
    <>
      <p><small>{t("ownerCan")}</small></p>
      <ul className="perm">
        {rows.map((key) => (
          <li key={key}>
            <span>{t(`p_${key}`)}</span>
            <Choice
              label={t(`p_${key}`)}
              dir={dir}
              disabled={locked}
              value={me.switches[key]}
              options={[{ value: "admins", label: t("admins") }, { value: "everyone", label: t("everyone") }]}
              onChange={(value) => void run(() => set({ secret, key, value }))}
            />
            {notes[key] && <small>{notes[key]}</small>}
          </li>
        ))}
        <li>
          <label htmlFor="approval">{t("p_approval")}</label>
          <Switch.Root id="approval" className="switch" disabled={locked} checked={me.switches.approval} onCheckedChange={(value) => void run(() => set({ secret, key: "approval", value }))}>
            <Switch.Thumb className="knob" />
          </Switch.Root>
        </li>
      </ul>
      {note}
      <h3>{t("nobodyCan")}</h3>
      <p><small>{t("nobodyOpens")}</small></p>
      <p><small>{t("privacy")}</small></p>
      {me.can.deleteGroup && <button className="btn q" style={{ marginTop: 16 }} onClick={() => setSure(true)}>{t("deleteGroup")}</button>}
      <Modal open={sure} onClose={() => setSure(false)} title={t("deleteGroup")} closeLabel={t("cancel")} dir={dir}>
        <p>{t("sure")}</p>
        <button className="btn" onClick={() => void run(() => drop({ secret }))}>{t("yes")}</button>
      </Modal>
    </>
  );
}

function Invite({ ctx }: { ctx: Ctx }) {
  const { t, lang, me, secret, dir } = ctx;
  const current = useQuery(api.invites.current, me.can.invite ? { secret } : "skip");
  const replace = useMutation(api.invites.newCode);
  const off = useMutation(api.invites.turnOff);
  const personal = useMutation(api.invites.personalCode);
  const { run, note } = useTry(ctx);
  const [copied, setCopied] = useState(false);
  const [one, setOne] = useState<string>();

  if (!me.can.invite) return <p className="state">{t("cannotInvite")}</p>;
  if (current === undefined) return <p className="state" role="status">{t("loading")}</p>;
  return (
    <>
      {current ? (
        <>
          <div className="qr"><Qr url={joinUrl(current.code)} label={`${t("showQr")}: ${me.name}`} /></div>
          <p className="cap">{t("joinTitle", { name: me.name })}</p>
          <p>
            <small>
              {t("worksUntil", { date: new Date(current.expiresAt).toLocaleDateString(lang, { day: "numeric", month: "long" }) })} {me.switches.approval && t("newWait")}
            </small>
          </p>
        </>
      ) : (
        <p className="state">{t("noCode")}</p>
      )}
      <div className="stack">
        {current && <button className="btn" onClick={() => (location.hash = "#poster")}>{t("poster")}</button>}
        {current && (
          <button className="btn q" onClick={() => void run(async () => { await navigator.clipboard.writeText(joinUrl(current.code)); setCopied(true); })}>
            {copied ? t("copied") : t("copy")}
          </button>
        )}
        {me.can.replaceCode && <button className="btn q" onClick={() => { setCopied(false); void run(() => replace({ secret })); }}>{current ? t("replace") : t("makeCode")}</button>}
        {me.can.replaceCode && current && <button className="btn q" onClick={() => void run(() => off({ secret }))}>{t("turnOff")}</button>}
        {me.can.personalCode && <button className="btn q" onClick={() => void run(async () => setOne(await personal({ secret })))}>{t("oneUse")}</button>}
      </div>
      {note}
      <div className="tongues">
        {LANGS.filter((l) => l !== "en").map((l) => <span key={l} lang={l} dir={l === "ar" ? "rtl" : "ltr"}>{SCAN[l]}</span>)}
      </div>
      <Modal open={Boolean(one)} onClose={() => setOne(undefined)} title={t("oneUse")} closeLabel={t("close")} dir={dir}>
        {one && (
          <>
            <div className="qr"><Qr url={joinUrl(one)} label={t("oneUse")} /></div>
            <p>{t("oneUseNote")}</p>
            <button className="btn q" onClick={() => void navigator.clipboard.writeText(joinUrl(one))}>{t("copy")}</button>
          </>
        )}
      </Modal>
    </>
  );
}

export const Side = memo(function Side({ ctx, tab, setTab, open, onClose }: { ctx: Ctx; tab: Tab; setTab: (t: Tab) => void; open: boolean; onClose: () => void }) {
  const { t, dir } = ctx;
  return (
    <aside className={open ? "side open" : "side"} aria-label={t("people")} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <Tabs.Root value={tab} onValueChange={(v) => setTab(v as Tab)} dir={dir} style={{ display: "contents" }}>
        <Tabs.List className="tabs">
          <Tabs.Trigger value="people">{t("people")}</Tabs.Trigger>
          <Tabs.Trigger value="perm">{t("permissions")}</Tabs.Trigger>
          <Tabs.Trigger value="invite">{t("invite")}</Tabs.Trigger>
          <button className="ic close" aria-label={t("close")} onClick={onClose}><Icon name="close" /></button>
        </Tabs.List>
        <Tabs.Content value="people" className="pane col"><People ctx={ctx} /></Tabs.Content>
        <Tabs.Content value="perm" className="pane"><Permissions ctx={ctx} /></Tabs.Content>
        <Tabs.Content value="invite" className="pane"><Invite ctx={ctx} /></Tabs.Content>
      </Tabs.Root>
    </aside>
  );
});
