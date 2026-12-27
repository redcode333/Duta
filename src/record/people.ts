// Who a video can go to, and the language each speaks. The first choice is a
// guess; once it is changed, this browser remembers it for that person.
import { LANGS, type Lang } from "../group/words";
import type { Letter } from "../shared/talk";

export type Who = "mom" | "grandma" | "colleague" | "landlord" | "friend";
export const PEOPLE: { id: Who; name: string; speaks: Lang; letter?: Letter }[] = [
  { id: "grandma", name: "Grandma", speaks: "es", letter: "grandma" },
  { id: "mom", name: "Mom", speaks: "hi" },
  { id: "colleague", name: "Colleague", speaks: "ar", letter: "crew" },
  { id: "landlord", name: "Landlord", speaks: "de", letter: "landlord" },
  { id: "friend", name: "Friend", speaks: "ja" },
];
export const personOf = (id: Who) => PEOPLE.find((p) => p.id === id)!;

const KEY = "duta-speaks";
const kept = (): Partial<Record<Who, Lang>> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
};
// Never the sender's own language: then there would be nothing to translate.
export function speaks(id: Who, mine: Lang): Lang {
  const known = kept()[id];
  const first = known && LANGS.includes(known) ? known : personOf(id).speaks;
  return first !== mine ? first : mine === "en" ? "es" : "en";
}
export function remember(id: Who, language: Lang) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...kept(), [id]: language }));
  } catch { /* storage may be closed to the page */ }
}

// The sample people have a voice and manners of their own on the server.
export const letterOf = (id: Who, language: Lang): Letter | "someone" => {
  const { letter, speaks: own } = personOf(id);
  return letter && own === language ? letter : "someone";
};
