// Who it is for: the three sample people, and the groups this browser is in.
import * as Select from "@radix-ui/react-select";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Letter } from "../talk";
import { Icon } from "./icons";

export type Target = { kind: "person"; letter: Letter } | { kind: "group"; secret: string } | { kind: "sample" };

export const PEOPLE: { letter: Letter; name: string; speaks: string; code: string; face?: string }[] = [
  { letter: "nanny", name: "Rosa", speaks: "Tagalog", code: "tl", face: "/art/face-rosa.webp" },
  { letter: "client", name: "Lucía", speaks: "Spanish", code: "es" },
  { letter: "crew", name: "Omar", speaks: "Arabic", code: "ar" },
];

const key = (t: Target) => (t.kind === "person" ? `person ${t.letter}` : t.kind === "group" ? `group ${t.secret}` : "sample");
function target(value: string): Target {
  const [kind, rest] = value.split(" ");
  return kind === "person" ? { kind, letter: rest as Letter } : kind === "group" ? { kind, secret: rest } : { kind: "sample" };
}

const Face = ({ src, name }: { src?: string; name: string }) =>
  src ? <img src={src} alt="" /> : <span className="initial" aria-hidden="true">{[...name][0]?.toUpperCase()}</span>;

const Line = ({ face, name, small }: { face?: string; name: string; small: string }) => (
  <span className="who"><Face src={face} name={name} /><span><bdi>{name}</bdi> <small>{small}</small></span></span>
);

function GroupChoice({ secret }: { secret: string }) {
  const me = useQuery(api.groups.me, { secret });
  if (me?.state !== "active") return null;
  return (
    <Select.Item value={key({ kind: "group", secret })} className="choice">
      <Select.ItemText><Line name={me.name} small={`${me.people} people`} /></Select.ItemText>
    </Select.Item>
  );
}

export function To({ value, groups, onChange }: { value: Target; groups: string[]; onChange: (t: Target) => void }) {
  return (
    <Select.Root value={key(value)} onValueChange={(v) => onChange(target(v))}>
      <Select.Trigger className="to" aria-label="Who it is for">
        <Select.Value />
        <Select.Icon><Icon name="down" size={18} /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="choices" position="popper" sideOffset={6} collisionPadding={12}>
          <Select.Viewport>
            <Select.Group>
              <Select.Label>Sample people</Select.Label>
              {PEOPLE.map((p) => (
                <Select.Item key={p.letter} value={key({ kind: "person", letter: p.letter })} className="choice">
                  <Select.ItemText><Line face={p.face} name={p.name} small={p.speaks} /></Select.ItemText>
                </Select.Item>
              ))}
            </Select.Group>
            <Select.Group>
              <Select.Label>{groups.length ? "Your groups" : "Groups"}</Select.Label>
              {groups.map((secret) => <GroupChoice key={secret} secret={secret} />)}
              {!groups.length && (
                <Select.Item value="sample" className="choice">
                  <Select.ItemText><Line face="/art/face-crew.webp" name="Harbour site crew" small="7 people" /></Select.ItemText>
                </Select.Item>
              )}
            </Select.Group>
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
