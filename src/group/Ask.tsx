// "Only Ravi. Send?" and, when a name will not settle, who is meant.
import type { Person, Ctx } from "./types";
import { list } from "./types";

export function Ask({ ctx, why, name, people, busy, onPeople, onEveryone, onChoose, onCancel }: {
  ctx: Ctx;
  why: "confirm" | "unknown" | "two" | "unclear";
  name: string;
  people: Person[];
  busy?: boolean;
  onPeople: (people: Person[]) => void;
  onEveryone?: () => void;
  onChoose?: () => void;
  onCancel: () => void;
}) {
  const { t, me } = ctx;
  const question =
    why === "confirm"
      ? t("confirmSend", { names: list(people.map((p) => p.nickname), t) })
      : why === "two"
        ? t("askTwo", { name })
        : why === "unknown"
          ? t("askUnknown", { name })
          : t("askUnclear");
  return (
    <div className="ask" role="alertdialog" aria-label={question}>
      <p>{question}</p>
      <div>
        {why === "confirm" ? (
          <button type="button" className="btn" autoFocus disabled={busy} onClick={() => onPeople(people)}>{t("send")}</button>
        ) : (
          people.map((p) => (
            <button type="button" key={p.id} className="btn" disabled={busy} onClick={() => onPeople([p])}>{p.nickname}</button>
          ))
        )}
        {onChoose && <button type="button" className="btn q" onClick={onChoose}>{why === "confirm" ? t("change") : t("chooseWho")}</button>}
        {why !== "confirm" && onEveryone && me.can.messageEveryone && (
          <button type="button" className="btn q" disabled={busy} onClick={onEveryone}>{t("everyone")}</button>
        )}
        <button type="button" className="btn q" onClick={onCancel}>{t("cancel")}</button>
      </div>
    </div>
  );
}
