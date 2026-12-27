// The panel beside the cards: who it is for, what they speak, and record.
import type { Lang } from "../group/words";
import { OWN_NAME, LANGS } from "../group/words";
import { PEOPLE, type Who } from "../record/people";
import { Pic } from "../record/icons";
import { useSay } from "../tools/say";

export type Way = "film" | "file" | "type";
type Props = { who: Who; theirs: Lang; mine: Lang; onWho: (w: Who) => void; onTheirs: (l: Lang) => void; onGo: (way: Way) => void };

export function Starter({ who, theirs, mine, onWho, onTheirs, onGo }: Props) {
  const t = useSay();
  return (
    <>
      <h2>{t("Record it once. They see you speak their language.")}</h2>
      <div className="whom">
        <label><small>{t("To")}</small><select value={who} onChange={(e) => onWho(e.target.value as Who)}>{PEOPLE.map((p) => <option key={p.id} value={p.id}>{t(p.name)}</option>)}</select></label>
        <label><small>{t("They speak")}</small><select value={theirs} onChange={(e) => onTheirs(e.target.value as Lang)}>{LANGS.filter((l) => l !== mine).map((l) => <option key={l} value={l}>{OWN_NAME[l]}</option>)}</select></label>
      </div>
      <button type="button" className="gbtn rec" onClick={() => onGo("film")}><i />{t("Record a video")}</button>
      <div className="or"><button type="button" onClick={() => onGo("file")}>{t("Upload a video")}</button><button type="button" onClick={() => onGo("type")}>{t("Type it instead")}</button></div>
      <p className="sure"><Pic name="hand" size={18} />{t("You read it first. Nothing goes without your yes.")}</p>
    </>
  );
}
