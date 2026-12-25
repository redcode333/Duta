// Three people to talk to, for someone seeing this for the first time. Used by
// the app and by the phone in the other person's hand.
import type { Lang } from "../group/words";
import type { Letter } from "./talk";

export type Offer = { text: string; means: string };
export type PairScene = {
  id: "landlord" | "grandma";
  letter: Letter;
  name: string;
  code: Lang;
  face: string;
  // The message, its answer and the mistake: ready-made steps of convex/show.ts.
  steps: { say: "heat" | "home"; answer: "heatAnswer" | "homeAnswer"; wrong: "rent" | "land" };
  say: Record<Lang, string>;
  answer: Offer;
  wrong: { text: string; note: string };
};

export const LANDLORD: PairScene = {
  id: "landlord", letter: "landlord", name: "Herr Weber", code: "de", face: "/art/face-weber.webp",
  steps: { say: "heat", answer: "heatAnswer", wrong: "rent" },
  say: {
    en: "The heating is off. Can someone come on Friday before 6 pm?",
    es: "La calefacción no funciona. ¿Puede venir alguien el viernes antes de las 6 de la tarde?",
    tl: "Sira ang heater. May makakapunta ba sa Biyernes bago mag-alas-6 ng gabi?",
    ar: "التدفئة لا تعمل. هل يمكن أن يأتي أحد يوم الجمعة قبل الساعة 6 مساءً؟",
    zh: "暖气坏了。星期五下午6点之前能有人来吗？",
    ko: "난방이 안 됩니다. 금요일 오후 6시 전에 누가 와 주실 수 있나요?",
    hi: "हीटिंग बंद है। क्या कोई शुक्रवार को शाम 6 बजे से पहले आ सकता है?",
    fr: "Le chauffage est en panne. Quelqu’un peut-il venir vendredi avant 18 h ?",
    de: "Die Heizung ist aus. Kann am Freitag vor 18 Uhr jemand kommen?",
    pt: "O aquecimento está desligado. Alguém pode vir na sexta-feira antes das 18h?",
    ja: "暖房が壊れています。金曜日の午後6時より前に誰か来てもらえますか？",
  },
  answer: { text: "Ja, der Techniker kommt am Freitag um 15 Uhr.", means: "Yes, the technician is coming on Friday at 3 pm." },
  wrong: { text: "I will pay 900 euros, not 950.", note: "We made the translator swap 900 and 950." },
};

export const GRANDMA: PairScene = {
  id: "grandma", letter: "grandma", name: "Carmen", code: "es", face: "/art/face-carmen.webp",
  steps: { say: "home", answer: "homeAnswer", wrong: "land" },
  say: {
    en: "Grandma, I am coming home on Sunday.",
    es: "Abuela, vuelvo a casa el domingo.",
    tl: "Lola, uuwi ako sa Linggo.",
    ar: "جدتي، سأعود إلى البيت يوم الأحد.",
    zh: "奶奶，我星期天回家。",
    ko: "할머니, 저 일요일에 집에 가요.",
    hi: "दादी, मैं रविवार को घर आ रहा हूँ।",
    fr: "Mamie, je rentre à la maison dimanche.",
    de: "Oma, ich komme am Sonntag nach Hause.",
    pt: "Vó, vou para casa no domingo.",
    ja: "おばあちゃん、日曜日に家に帰るよ。",
  },
  answer: { text: "¡Qué alegría! Te espero el domingo con tu sopa favorita.", means: "What a joy! I’ll be waiting on Sunday with your favorite soup." },
  wrong: { text: "My flight lands at 7 pm, not 9 pm.", note: "We made the translator swap 7 and 9." },
};

export const PAIR_SCENES = [LANDLORD, GRANDMA];
export type SceneId = PairScene["id"] | "office";

// The answer offered under a ready-made message, in whichever language it was sent.
export const offerFor = (original: string, language: string) =>
  PAIR_SCENES.find((s) => s.code === language && Object.values(s.say).includes(original));
