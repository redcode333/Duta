// Handing a checked message to the chat someone already has. Nothing is sent
// from here: WhatsApp, or the phone's own share sheet, opens with the words
// written, and the person picks who gets them.
import { LANGS, type Lang } from "../group/words";

type Lines = { whatsapp: string; other: string; answer: string; into: string; someone: string };
export const SEND_ON: Record<Lang, Lines> = {
  en: { whatsapp: "Send in WhatsApp", other: "Another app", answer: "Answer in your language", into: "It goes into the chat you already have. Whoever has the link can read this conversation.", someone: "Start with someone else" },
  es: { whatsapp: "Enviar por WhatsApp", other: "Otra app", answer: "Responde en tu idioma", into: "Va al chat que ya tienen. Quien tenga el enlace puede leer esta conversación.", someone: "Empezar con otra persona" },
  tl: { whatsapp: "Ipadala sa WhatsApp", other: "Ibang app", answer: "Sumagot sa sarili mong wika", into: "Mapupunta ito sa chat ninyo ngayon. Mababasa ng sinumang may link ang usapang ito.", someone: "Magsimula sa ibang tao" },
  ar: { whatsapp: "إرسال عبر واتساب", other: "تطبيق آخر", answer: "أجب بلغتك", into: "تصل إلى محادثتكما الحالية. يمكن لكل من لديه الرابط قراءة هذه المحادثة.", someone: "ابدأ مع شخص آخر" },
  zh: { whatsapp: "用 WhatsApp 发送", other: "其他应用", answer: "用你的语言回复", into: "会发到你们已有的聊天里。有链接的人都能看到这段对话。", someone: "和另一个人开始" },
  ko: { whatsapp: "WhatsApp으로 보내기", other: "다른 앱", answer: "당신의 언어로 답하기", into: "이미 있는 채팅방으로 갑니다. 링크가 있는 사람은 이 대화를 읽을 수 있습니다.", someone: "다른 사람과 시작하기" },
  hi: { whatsapp: "WhatsApp पर भेजें", other: "दूसरा ऐप", answer: "अपनी भाषा में जवाब दें", into: "यह आपकी मौजूदा चैट में जाता है। जिसके पास लिंक है, वह यह बातचीत पढ़ सकता है।", someone: "किसी और के साथ शुरू करें" },
  fr: { whatsapp: "Envoyer sur WhatsApp", other: "Autre appli", answer: "Répondez dans votre langue", into: "Le message va dans votre discussion habituelle. Toute personne ayant le lien peut lire cette conversation.", someone: "Commencer avec quelqu’un d’autre" },
  de: { whatsapp: "Per WhatsApp senden", other: "Andere App", answer: "Antworten Sie in Ihrer Sprache", into: "Es geht in den Chat, den Sie schon haben. Wer den Link hat, kann dieses Gespräch lesen.", someone: "Mit jemand anderem beginnen" },
  pt: { whatsapp: "Enviar no WhatsApp", other: "Outro app", answer: "Responda no seu idioma", into: "Vai para a conversa que vocês já têm. Quem tiver o link pode ler esta conversa.", someone: "Começar com outra pessoa" },
  ja: { whatsapp: "WhatsAppで送る", other: "ほかのアプリ", answer: "あなたの言語で返信できます", into: "いつものチャットに届きます。リンクを知っている人はこの会話を読めます。", someone: "別の人と始める" },
};

export const phoneLink = (origin: string, code: string) => `${origin}/phone.html?code=${code}&chat=1`;

// What lands in the other person's chat: the words in their language, then
// where to answer, also in their language.
export function letterFor(translation: string, language: string, link: string) {
  const line = SEND_ON[LANGS.find((l) => l === language) ?? "en"].answer;
  return `${translation}\n\n${line}:\n${link}`;
}

// Without a number, WhatsApp asks who it is for.
export const whatsAppLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
