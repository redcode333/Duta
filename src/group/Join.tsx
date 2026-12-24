// Where a QR code leads: language first, each in its own words, then a nickname.
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import { plainError } from "../talk";
import { keep, makeSecret } from "./store";
import { LANGS, OWN_NAME, refusal, words, type Lang } from "./words";

const guess = () => LANGS.find((l) => navigator.language.startsWith(l === "tl" ? "fil" : l)) ?? "en";

export function useLanguage(language: Lang) {
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [language]);
}

export function Join({ code }: { code: string }) {
  const preview = useQuery(api.invites.preview, { code });
  const join = useMutation(api.invites.join);
  const [picked, setPicked] = useState<Lang>(guess);
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const language = (preview?.returning?.language as Lang | undefined) ?? picked;
  const t = words(language);
  useLanguage(language);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    const secret = makeSecret();
    try {
      await join({ code, nickname: preview?.returning?.nickname ?? nickname, language, secret });
      keep(secret);
      location.hash = "";
    } catch (failure) {
      setError(refusal(failure instanceof ConvexError ? String(failure.data) : plainError(failure), language));
      setBusy(false);
    }
  }

  return (
    <main className="join">
      <div>
        <p className="logo">DŪTA</p>
        {preview === undefined && <p role="status">{t("loading")}</p>}
        {/* While joining, the used code going dead is not news. */}
        {preview === null && !busy && <p role="alert">{error ?? t("codeGone")}</p>}
        {preview && (
          <form onSubmit={submit}>
            <h1>{t("joinTitle", { name: preview.name })}</h1>
            {preview.returning ? (
              <p>{t("welcomeBack", { name: preview.returning.nickname })}{!preview.returning.keepsPrivate && ` ${t("oldPrivate")}`}</p>
            ) : (
              <>
                <p id="pick">{t("pickLanguage")}</p>
                <div className="tong" role="radiogroup" aria-labelledby="pick">
                  {LANGS.map((l) => (
                    <button type="button" role="radio" aria-checked={l === language} className={l === language ? "on" : ""} key={l} lang={l} onClick={() => setPicked(l)}>
                      {OWN_NAME[l]}
                    </button>
                  ))}
                </div>
                <label htmlFor="nick">{t("nickname")}</label>
                <input className="field" id="nick" value={nickname} maxLength={24} autoComplete="nickname" dir="auto" onChange={(e) => setNickname(e.target.value)} />
              </>
            )}
            {error && <p className="problem" role="alert">{error}</p>}
            <button className="btn" disabled={busy || (!preview.returning && !nickname.trim())}>
              {preview.waits ? t("askToJoin") : t("join")}
            </button>
            <p className="small">{t("noApp")} {t("privacy")}</p>
          </form>
        )}
      </div>
    </main>
  );
}
