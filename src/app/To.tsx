// Who it is for: someone you know, the sample people, and this browser's groups.
import * as Select from "@radix-ui/react-select";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { languageName, words, type Lang } from "../group/words";
import type { Letter } from "../talk";
import { Icon } from "./icons";
import { SAY } from "./say";

export type Target = { kind: "person"; letter: Letter | "someone" } | { kind: "group"; secret: string } | { kind: "sample" };

export type Person = { letter: Letter | "someone"; name: string; code: Lang; face?: string };

export const PEOPLE: (Person & { letter: Letter })[] = [
  { letter: "nanny", name: "Rosa", code: "tl", face: "/art/face-rosa.webp" },
  { letter: "client", name: "Lucía", code: "es" },
  { letter: "crew", name: "Omar", code: "ar" },
];

const key = (t: Target) => (t.kind === "person" ? `person ${t.letter}` : t.kind === "group" ? `group ${t.secret}` : "sample");
function target(value: string): Target {
  const [kind, rest] = value.split(" ");
  return kind === "person" ? { kind, letter: rest as Letter | "someone" } : kind === "group" ? { kind, secret: rest } : { kind: "sample" };
}

const Face = ({ src, name }: { src?: string; name: string }) =>
  src ? <img src={src} alt="" /> : <span className="initial" aria-hidden="true">{[...name][0]?.toUpperCase()}</span>;

const Line = ({ face, name, small }: { face?: string; name: string; small: string }) => (
  <span className="who"><Face src={face} name={name} /><span><bdi>{name}</bdi> <small>{small}</small></span></span>
);

function GroupChoice({ secret, mine }: { secret: string; mine: Lang }) {
  const me = useQuery(api.groups.me, { secret });
  if (me?.state !== "active") return null;
  return (
    <Select.Item value={key({ kind: "group", secret })} className="choice">
      <Select.ItemText><Line name={me.name} small={words(mine)("peopleN", { n: me.people })} /></Select.ItemText>
    </Select.Item>
  );
}

export function To({ value, groups, mine, theirs, onChange }: { value: Target; groups: string[]; mine: Lang; theirs: Lang; onChange: (t: Target) => void }) {
  const say = SAY[mine];
  return (
    <Select.Root value={key(value)} onValueChange={(v) => onChange(target(v))}>
      <Select.Trigger className="to" aria-label="Who it is for">
        <Select.Value />
        <Select.Icon><Icon name="down" size={18} /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="choices" position="popper" sideOffset={6} collisionPadding={12}>
          <Select.Viewport>
            <Select.Item value="person someone" className="choice">
              <Select.ItemText><Line name={say.someone} small={languageName(theirs, mine)} /></Select.ItemText>
            </Select.Item>
            <Select.Group>
              <Select.Label>{say.samples}</Select.Label>
              {PEOPLE.filter((p) => p.code !== mine).map((p) => (
                <Select.Item key={p.letter} value={key({ kind: "person", letter: p.letter })} className="choice">
                  <Select.ItemText><Line face={p.face} name={p.name} small={languageName(p.code, mine)} /></Select.ItemText>
                </Select.Item>
              ))}
            </Select.Group>
            <Select.Group>
              <Select.Label>{say.groups}</Select.Label>
              {groups.map((secret) => <GroupChoice key={secret} secret={secret} mine={mine} />)}
              {!groups.length && (
                <Select.Item value="sample" className="choice">
                  <Select.ItemText><Line face="/art/face-crew.webp" name="Harbour site crew" small={words(mine)("peopleN", { n: 7 })} /></Select.ItemText>
                </Select.Item>
              )}
            </Select.Group>
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
