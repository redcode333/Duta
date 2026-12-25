// Every language has every line, with the same blanks as the English.
import { expect, test } from "vitest";
import { LANGUAGES, CHOOSE, WORDS as CHAT } from "../../convex/lib/chatWords";
import { languageName } from "../../convex/meaning/prompts";
import { LANGS, OWN_NAME, SCAN } from "../group/words";
import { WORDS } from "../phone/words";
import { RULES } from "../shared/view";
import { SAY } from "./say";

const blanks = (line: string) => [...line.matchAll(/\{\w+\}/g)].map(String).sort();

test.each(LANGS.map((l) => [l]))("%s", (lang) => {
  for (const [key, line] of Object.entries(SAY[lang])) {
    expect(line.trim(), key).not.toBe("");
    expect([key, blanks(line)]).toEqual([key, blanks(SAY.en[key as keyof typeof SAY.en])]);
    if (lang !== "en") expect(line, key).not.toBe(SAY.en[key as keyof typeof SAY.en]);
  }
  expect(Object.keys(WORDS[lang]).sort()).toEqual(Object.keys(WORDS.es).sort());
  expect(Object.keys(WORDS[lang].broke).sort()).toEqual(Object.keys(RULES).sort());
  expect(OWN_NAME[lang] && SCAN[lang] && CHAT[lang].connected).toBeTruthy();
  // The models are told the language by name, never by its code.
  expect(languageName(lang)).not.toBe(lang);
});

test("the server and the page offer the same languages, and a chat lists them all by number", () => {
  expect(LANGS).toEqual(LANGUAGES);
  expect(CHOOSE.split("\n").slice(1).map((line) => Number(line.split(".")[0]))).toEqual(LANGUAGES.map((_, i) => i + 1));
});
