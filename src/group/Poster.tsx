// One A4 page to pin up: the group's name, a large code and "Scan to join" in
// every language.
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Qr } from "./ui";
import { LANGS, SCAN, words } from "./words";

export const joinUrl = (code: string) => `${location.origin}/group.html#join=${code}`;

export function Poster({ secret }: { secret: string }) {
  const me = useQuery(api.groups.me, { secret });
  const invite = useQuery(api.invites.current, me?.state === "active" && me.can.invite ? { secret } : "skip");
  const t = words("en");
  return (
    <>
      <div className="noprint">
        <button className="btn q" onClick={() => (location.hash = "")}>{t("close")}</button>
        <button className="btn" disabled={!invite} onClick={() => window.print()}>{t("print")}</button>
      </div>
      <main className="poster">
        <p className="logo">DŪTA</p>
        <h1>{me?.name}</h1>
        {invite && (
          <div className="code">
            <Qr url={joinUrl(invite.code)} label={t("showQr")} />
          </div>
        )}
        {invite === null && <p>{t("noCode")}</p>}
        <ul>
          {LANGS.map((l) => (
            <li key={l} lang={l} dir={l === "ar" ? "rtl" : "ltr"}>{SCAN[l]}</li>
          ))}
        </ul>
      </main>
    </>
  );
}
