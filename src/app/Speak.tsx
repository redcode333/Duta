// Which language I speak, and which someone I know speaks. This browser
// remembers both.
import * as Select from "@radix-ui/react-select";
import { useState } from "react";
import { LANGS, OWN_NAME, type Lang } from "../group/words";
import { Icon } from "./icons";

export type Pair = { mine: Lang; theirs: Lang };

const KEY = "duta-languages";
const isLang = (l: unknown): l is Lang => LANGS.includes(l as Lang);

function kept(): Pair {
  try {
    const { mine, theirs } = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (isLang(mine) && isLang(theirs) && mine !== theirs) return { mine, theirs };
  } catch {
    // Storage may be closed to the page. It then starts afresh each time.
  }
  return { mine: "en", theirs: "tl" };
}

// Two people who share a language need no letter carried: choosing the other's
// language swaps the two.
export function usePair() {
  const [pair, setPair] = useState(kept);
  const choose = (change: Partial<Pair>) =>
    setPair((old) => {
      const next = { ...old, ...change };
      if (next.mine === next.theirs) Object.assign(next, change.mine ? { theirs: old.mine } : { mine: old.theirs });
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch { /* as above */ }
      return next;
    });
  return [pair, choose] as const;
}

export function Speak({ label, value, without, onChange }: { label: string; value: Lang; without?: Lang; onChange: (l: Lang) => void }) {
  return (
    <Select.Root value={value} onValueChange={(l) => onChange(l as Lang)}>
      <Select.Trigger className="speak" aria-label={label}>
        <small>{label}</small> <Select.Value />
        <Select.Icon><Icon name="down" size={18} /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="choices" position="popper" sideOffset={6} collisionPadding={12}>
          <Select.Viewport>
            {LANGS.filter((l) => l !== without).map((l) => (
              <Select.Item key={l} value={l} className="choice"><Select.ItemText><span lang={l}>{OWN_NAME[l]}</span></Select.ItemText></Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
