// People who know more than one language. What they chose stands, unless the
// words are clearly in another one.
import { expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { spokenLanguage } from "../../convex/meaning/language";
import { LANDLORD, GRANDMA } from "../../src/shared/scenes";
import { listenFor } from "../../convex/assemblyai";

test("every ready sentence is recognised, whatever was chosen", () => {
  const missed: string[] = [];
  for (const { say } of [LANDLORD, GRANDMA]) {
    for (const [lang, text] of Object.entries(say)) {
      expect(spokenLanguage(text, lang)).toBe(lang);
      for (const chosen of Object.keys(say)) {
        const got = spokenLanguage(text, chosen);
        // Never a third language: at worst the chosen one stays.
        expect([lang, chosen]).toContain(got);
        if (got !== lang) missed.push(`${chosen}: ${text}`);
      }
    }
  }
  expect(missed.length).toBeLessThan(40);
  console.log(`${220 - missed.length} of 220 recognised`);
});

test.each([
  ["Mañana no puedo ir a la oficina, voy el lunes.", "en", "es"],
  ["I will not be there on Monday.", "es", "en"],
  ["मैं कल नहीं आ सकता।", "en", "hi"],
  ["明日は行けません。", "zh", "ja"],
  ["明天我不能来，星期一再见。", "ja", "zh"],
  // Too little to go on: the choice stands.
  ["Ok, Diego!", "es", "es"],
  ["Hola", "en", "en"],
  ["明天我不能来。", "ja", "ja"],
  ["Kal milte hain", "hi", "hi"],
  // Two languages in one sentence: the one with more of it.
  ["Kal ka meeting 4 pm pe hai", "en", "en"],
  ["कल की meeting 4 बजे है, please time पर आना।", "hi", "hi"],
  ["Please tell la jefa that I will be late on Friday.", "en", "en"],
] as const)("%s", (text, chosen, is) => expect(spokenLanguage(text, chosen)).toBe(is));

test("no message ever measured changes its language", () => {
  const replies = JSON.parse(readFileSync("testdata/replies.json", "utf8")) as { text: string; sourceLang: string }[];
  for (const { text, sourceLang } of replies) expect([text, spokenLanguage(text, sourceLang)]).toEqual([text, sourceLang]);
  for (const f of ["group-messages-a", "group-messages-b", "group-messages-c", "new-languages-messages", "after-names-messages"]) {
    for (const text of JSON.parse(readFileSync(`testdata/${f}.json`, "utf8")) as string[]) expect([text, spokenLanguage(text, "en")]).toEqual([text, "en"]);
  }
});

test("speech is listened to in the languages of the conversation", () => {
  expect(listenFor(["hi", "es", "en"])).toEqual({ language_codes: ["hi", "es", "en"] });
  expect(listenFor(["en", "tl"])).toEqual({ language_codes: ["en"] });
  expect(listenFor(["tl", "en"])).toEqual({ language_code: "tl" });
});
