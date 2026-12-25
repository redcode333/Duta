// Handing a checked message to the chat someone already has. Nothing is sent
// from here: WhatsApp, or the phone's own share sheet, opens with the words
// written, and the person picks who gets them.
import { LANGS, type Lang } from "../group/words";

type Lines = { whatsapp: string; other: string; answer: string; into: string; someone: string; apple: string };
export const SEND_ON: Record<Lang, Lines> = {
  en: { whatsapp: "Send in WhatsApp", other: "Another app", answer: "Answer in your language", into: "It goes into the chat you already have. Whoever has the link can read this conversation.", someone: "Start with someone else", apple: "iMessage opens on an iPhone, iPad or Mac. Scan this with one, or open this page there." },
  es: { whatsapp: "Enviar por WhatsApp", other: "Otra app", answer: "Responde en tu idioma", into: "Va al chat que ya tienen. Quien tenga el enlace puede leer esta conversación.", someone: "Empezar con otra persona", apple: "iMessage se abre en un iPhone, iPad o Mac. Escanea esto con uno o abre esta página allí." },
  tl: { whatsapp: "Ipadala sa WhatsApp", other: "Ibang app", answer: "Sumagot sa sarili mong wika", into: "Mapupunta ito sa chat ninyo ngayon. Mababasa ng sinumang may link ang usapang ito.", someone: "Magsimula sa ibang tao", apple: "Sa iPhone, iPad o Mac bumubukas ang iMessage. I-scan ito gamit ang isa, o buksan doon ang pahinang ito." },
  ar: { whatsapp: "إرسال عبر واتساب", other: "تطبيق آخر", answer: "أجب بلغتك", into: "تصل إلى محادثتكما الحالية. يمكن لكل من لديه الرابط قراءة هذه المحادثة.", someone: "ابدأ مع شخص آخر", apple: "يفتح iMessage على iPhone أو iPad أو Mac. امسح هذا الرمز بأحدها، أو افتح هذه الصفحة عليه." },
  zh: { whatsapp: "用 WhatsApp 发送", other: "其他应用", answer: "用你的语言回复", into: "会发到你们已有的聊天里。有链接的人都能看到这段对话。", someone: "和另一个人开始", apple: "iMessage 需要在 iPhone、iPad 或 Mac 上打开。用其中一台扫描此码，或在上面打开本页。" },
  ko: { whatsapp: "WhatsApp으로 보내기", other: "다른 앱", answer: "당신의 언어로 답하기", into: "이미 있는 채팅방으로 갑니다. 링크가 있는 사람은 이 대화를 읽을 수 있습니다.", someone: "다른 사람과 시작하기", apple: "iMessage는 iPhone, iPad, Mac에서 열립니다. 그 기기로 스캔하거나 이 페이지를 여세요." },
  hi: { whatsapp: "WhatsApp पर भेजें", other: "दूसरा ऐप", answer: "अपनी भाषा में जवाब दें", into: "यह आपकी मौजूदा चैट में जाता है। जिसके पास लिंक है, वह यह बातचीत पढ़ सकता है।", someone: "किसी और के साथ शुरू करें", apple: "iMessage iPhone, iPad या Mac पर खुलता है। उनमें से किसी से इसे स्कैन करें, या यह पेज वहाँ खोलें।" },
  fr: { whatsapp: "Envoyer sur WhatsApp", other: "Autre appli", answer: "Répondez dans votre langue", into: "Le message va dans votre discussion habituelle. Toute personne ayant le lien peut lire cette conversation.", someone: "Commencer avec quelqu’un d’autre", apple: "iMessage s’ouvre sur un iPhone, un iPad ou un Mac. Scannez ceci avec l’un d’eux, ou ouvrez-y cette page." },
  de: { whatsapp: "Per WhatsApp senden", other: "Andere App", answer: "Antworten Sie in Ihrer Sprache", into: "Es geht in den Chat, den Sie schon haben. Wer den Link hat, kann dieses Gespräch lesen.", someone: "Mit jemand anderem beginnen", apple: "iMessage öffnet sich auf iPhone, iPad oder Mac. Scannen Sie dies damit, oder öffnen Sie die Seite dort." },
  pt: { whatsapp: "Enviar no WhatsApp", other: "Outro app", answer: "Responda no seu idioma", into: "Vai para a conversa que vocês já têm. Quem tiver o link pode ler esta conversa.", someone: "Começar com outra pessoa", apple: "O iMessage abre em um iPhone, iPad ou Mac. Escaneie isto com um deles ou abra esta página nele." },
  ja: { whatsapp: "WhatsAppで送る", other: "ほかのアプリ", answer: "あなたの言語で返信できます", into: "いつものチャットに届きます。リンクを知っている人はこの会話を読めます。", someone: "別の人と始める", apple: "iMessageはiPhone、iPad、Macで開きます。その端末で読み取るか、このページを開いてください。" },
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

// iMessage does the same: no recipient, so Messages asks. To someone without an
// Apple device it goes out as an ordinary text.
export const messagesLink = (text: string) => `sms:?&body=${encodeURIComponent(text)}`;
export const onApple = (agent: string) => /iPhone|iPad|iPod|Macintosh/.test(agent);

// Too many dots cannot be read from a screen, so a long message gives way to its
// link, which shows the same words.
export const scannable = (text: string) => {
  const whole = messagesLink(text);
  return whole.length <= 600 ? whole : messagesLink(text.split("\n").at(-1)!);
};
