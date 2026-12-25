import { describe, expect, test } from "vitest";
import { check, type Context, type Facts } from "../../convex/meaning/check";
import { backTranslatorMessages } from "../../convex/meaning/prompts";

const facts: Facts = {
  negations: [],
  numbers: [],
  money: [],
  dates: [],
  times: [],
  names: [],
  sentenceCount: 1,
};

// The back-translation must be in the sender's own language.
function failed(sourceLang: string, targetLang: string, backTranslation: string): string[] {
  const context: Context = {
    space: "family",
    listenerRole: "adult",
    sourceLang,
    targetLang,
    backTranslation,
    glossary: [],
    translationFormal: true,
    originalText: backTranslation,
    wording: [],
  };
  return check(facts, facts, context).failures.map((f) => f.rule);
}

describe("es to en: the back-translation must be Spanish", () => {
  test("stops one that stayed in English", () => {
    expect(failed("es", "en", "Grandma, I'm not coming on the 24th, it's now the 27th.")).toEqual(["language"]);
  });
  test("passes Spanish", () => {
    expect(failed("es", "en", "Abuela, no voy el 24, ahora es el 27.")).toEqual([]);
  });
});

describe("ar to en: the back-translation must be Arabic", () => {
  test("stops one that stayed in English", () => {
    expect(failed("ar", "en", "I will come on Saturday, not Friday.")).toEqual(["language"]);
  });
  test("passes Arabic, with a name left in Latin letters", () => {
    expect(failed("ar", "en", "سآتي يوم السبت مع Sam، وليس الجمعة.")).toEqual([]);
  });
});

describe("en to es: the back-translation must be English", () => {
  test("stops one that stayed in Spanish", () => {
    expect(failed("en", "es", "Abuela, no vengo el 24, ahora es el 27.")).toEqual(["language"]);
  });
  test("passes English", () => {
    expect(failed("en", "es", "Grandma, I'm not coming on the 24th, now it's the 27th.")).toEqual([]);
  });
  test("passes a short English reply", () => {
    expect(failed("en", "es", "Okay!")).toEqual([]);
  });
});

describe("the other languages", () => {
  test.each([
    ["tl", "Hindi ako pupunta sa Sabado."],
    ["zh", "我星期六来，不是星期五。"],
    ["ko", "토요일에 올게요, 금요일 말고요."],
    ["hi", "मैं शनिवार को आऊँगा, शुक्रवार को नहीं।"],
    ["fr", "Je viendrai samedi, pas vendredi."],
    ["de", "Ich komme am Samstag, nicht am Freitag."],
    ["pt", "Eu vou no sábado, não na sexta."],
    ["ja", "土曜日に行きます。金曜日ではありません。"],
  ])("passes %s and stops English in its place", (lang, text) => {
    expect(failed(lang, "en", text)).toEqual([]);
    expect(failed(lang, "en", "I will come on Saturday, not Friday.")).toEqual(["language"]);
  });
});

test.each([
  ["es", "en", "Spanish"],
  ["ar", "en", "Arabic"],
  ["en", "es", "English"],
])("the back-translator is told which language to answer in (%s to %s)", (sourceLang, targetLang, name) => {
  const [system] = backTranslatorMessages({ translation: "x", sourceLang, targetLang });
  expect(system.content).toContain(`"backTranslation": string written in ${name}`);
});

// Close languages share words. Each must still be told from its neighbour.
test.each([
  ["es", "Eu não vou na sexta, vou amanhã com você."],
  ["pt", "No voy el viernes, voy mañana con usted."],
  ["fr", "Ich komme nicht am Freitag, sondern morgen mit dir."],
  ["de", "Je ne viens pas vendredi, mais demain avec vous."],
  ["zh", "金曜日ではなく、明日行きます。"],
  ["ja", "我星期五不来，我明天和你一起来。"],
])("%s does not accept its neighbour", (lang, text) => {
  expect(failed(lang, "en", text)).toEqual(["language"]);
});
