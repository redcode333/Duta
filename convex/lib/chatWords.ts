// What Dūta says itself inside a chat, in every language it speaks. These
// lines are fixed, so nothing here needs checking when a message is sent.

export const LANGUAGES = ["en", "es", "tl", "ar", "zh", "ko", "hi", "fr", "de", "pt", "ja"] as const;
export type Language = (typeof LANGUAGES)[number];

// Asked before we know the language: each line asks in its own words.
export const CHOOSE = [
  "Dūta",
  "1. English: reply 1",
  "2. Español: responde 2",
  "3. Tagalog: i-reply ang 3",
  "4. العربية: أرسل 4",
  "5. 中文：回复 5",
  "6. 한국어: 6을 보내 주세요",
  "7. हिन्दी: 7 भेजें",
  "8. Français : répondez 8",
  "9. Deutsch: antworte 9",
  "10. Português: responda 10",
  "11. 日本語：11と送ってください",
].join("\n");

type Words = {
  stop: string[];
  help: string[];
  connected: string;
  invite: string; // followed by the link
  help1: string;
  stopped: string;
  notSent: (said: string, cameBack: string) => string;
  notChecked: string;
  halfAsk: (said: string) => string;
  waiting: string;
  kinds: string;
  busy: string;
  tooMany: { minute: string; day: string };
  lost: string;
  notDelivered: string;
  left: string;
};

export const WORDS: Record<Language, Words> = {
  en: {
    stop: ["stop"],
    help: ["help"],
    connected: "You are connected. Send a text or a voice note.",
    invite: "Ready. Send this link to the other person:",
    help1: "Dūta carries your texts and voice notes into the other person's language, only if the meaning survives a check. Send STOP to leave and have your number deleted from Dūta.",
    stopped: "You have left Dūta. We delete your number from Dūta.",
    notSent: (said, back) => `Not sent. ${said} came back as ${back}. Say it again?`,
    notChecked: "Not sent: it could not be checked. Say it again?",
    halfAsk: (said) => `Not sent. You said ${said}. Morning or afternoon? Send it again with am or pm.`,
    waiting: "The other person has not joined yet, so nothing was sent.",
    kinds: "Only text and voice notes can be sent.",
    busy: "Too many messages or today's budget is used up. Please try again later.",
    tooMany: {
      minute: "Too many messages. This one was not sent. Try again in a minute.",
      day: "Too many messages. This one was not sent. Try again tomorrow.",
    },
    lost: "Your voice note did not arrive. Please send it again.",
    notDelivered: "Not delivered. Please send it again.",
    left: "The other person has left, so nothing was sent.",
  },
  es: {
    stop: ["parar", "alto"],
    help: ["ayuda"],
    connected: "Ya estás conectado. Envía un texto o una nota de voz.",
    invite: "Listo. Envía este enlace a la otra persona:",
    help1: "Dūta lleva tus textos y notas de voz al idioma de la otra persona, solo si el significado pasa una revisión. Envía PARAR para salir; Dūta borrará el número de tu teléfono.",
    stopped: "Has salido de Dūta. Borramos de Dūta el número de tu teléfono.",
    notSent: (said, back) => `No enviado. ${said} volvió como ${back}. ¿Lo dices otra vez?`,
    notChecked: "No enviado: no se pudo revisar. ¿Lo dices otra vez?",
    halfAsk: (said) => `No enviado. Dijiste «${said}». ¿Por la mañana o por la tarde? Envíalo otra vez con am o pm.`,
    waiting: "La otra persona todavía no se ha unido, así que no se envió nada.",
    kinds: "Solo se pueden enviar textos y notas de voz.",
    busy: "Demasiados mensajes o se agotó el presupuesto de hoy. Inténtalo más tarde.",
    tooMany: {
      minute: "Demasiados mensajes. Este no se envió. Inténtalo de nuevo en un minuto.",
      day: "Demasiados mensajes. Este no se envió. Inténtalo de nuevo mañana.",
    },
    lost: "Tu nota de voz no llegó. Envíala otra vez, por favor.",
    notDelivered: "No se entregó. Envíalo otra vez, por favor.",
    left: "La otra persona se ha ido, así que no se envió nada.",
  },
  tl: {
    stop: ["tigil", "hinto"],
    help: ["tulong"],
    connected: "Konektado na kayo. Magpadala ng text o voice note.",
    invite: "Handa na. Ipadala ang link na ito sa kausap mo:",
    help1: "Dinadala ng Dūta ang iyong text at voice note sa wika ng kausap, kung pumasa lang sa pagsusuri ang kahulugan. I-send ang TIGIL para umalis at burahin ang numero mo sa Dūta.",
    stopped: "Umalis ka na sa Dūta. Binubura namin ang numero mo sa Dūta.",
    notSent: (said, back) => `Hindi naipadala. Ang sinabi mong ${said} ay naging ${back} nang isalin pabalik. Pakiulit?`,
    notChecked: "Hindi naipadala: hindi ito masuri. Pakiulit?",
    halfAsk: (said) => `Hindi naipadala. Sinabi mong “${said}”. Umaga o hapon? Ipadala ulit na may am o pm.`,
    waiting: "Hindi pa sumasali ang kausap mo, kaya walang naipadala.",
    kinds: "Text at voice note lang ang maipapadala.",
    busy: "Masyadong maraming mensahe o ubos na ang budget ngayong araw. Subukan ulit mamaya.",
    tooMany: {
      minute: "Masyadong maraming mensahe. Hindi naipadala ang isang ito. Subukan ulit pagkalipas ng isang minuto.",
      day: "Masyadong maraming mensahe. Hindi naipadala ang isang ito. Subukan ulit bukas.",
    },
    lost: "Hindi dumating ang voice note mo. Pakipadala ulit.",
    notDelivered: "Hindi naihatid. Pakipadala ulit.",
    left: "Umalis na ang kausap mo, kaya walang naipadala.",
  },
  ar: {
    stop: ["توقف", "قف"],
    help: ["مساعدة"],
    connected: "أنتما متصلان الآن. أرسل رسالة نصية أو صوتية.",
    invite: "جاهز. أرسل هذا الرابط إلى الشخص الآخر:",
    help1: "تنقل Dūta رسائلك النصية والصوتية إلى لغة الشخص الآخر، فقط إذا اجتاز المعنى الفحص. أرسل «توقف» للخروج وحذف رقمك من Dūta.",
    stopped: "لقد خرجت من Dūta. نحن نحذف رقمك من Dūta.",
    notSent: (said, back) => `لم تُرسل. ${said} عادت بصيغة ${back}. هل تعيدها؟`,
    notChecked: "لم تُرسل: تعذر فحصها. هل تعيدها؟",
    halfAsk: (said) => `لم تُرسل. قلت «${said}». صباحًا أم بعد الظهر؟ أرسلها مرة أخرى مع am أو pm.`,
    waiting: "لم ينضم الشخص الآخر بعد، لذلك لم يُرسل شيء.",
    kinds: "يمكن إرسال النصوص والرسائل الصوتية فقط.",
    busy: "رسائل كثيرة جدًا أو انتهت ميزانية اليوم. حاول لاحقًا.",
    tooMany: {
      minute: "رسائل كثيرة جدًا. لم تُرسل هذه الرسالة. حاول مرة أخرى بعد دقيقة.",
      day: "رسائل كثيرة جدًا. لم تُرسل هذه الرسالة. حاول مرة أخرى غدًا.",
    },
    lost: "لم تصل رسالتك الصوتية. أرسلها مرة أخرى من فضلك.",
    notDelivered: "لم يتم التسليم. أرسلها مرة أخرى من فضلك.",
    left: "غادر الشخص الآخر، لذلك لم يُرسل شيء.",
  },
  zh: {
    stop: ["停止", "退订"],
    help: ["帮助"],
    connected: "你们已经连接。发送文字或语音消息即可。",
    invite: "准备好了。把这个链接发给对方：",
    help1: "Dūta 把你的文字和语音翻成对方的语言，意思经检查无误后才会发送。发送“停止”即可退出，并从 Dūta 删除你的号码。",
    stopped: "你已退出 Dūta。我们从 Dūta 删除你的号码。",
    notSent: (said, back) => `未发送。“${said}”回译成了“${back}”。请再说一遍？`,
    notChecked: "未发送：无法检查。请再说一遍？",
    halfAsk: (said) => `未发送。你说的是“${said}”。是上午还是下午？请加上 am 或 pm 再发一次。`,
    waiting: "对方还没有加入，所以什么都没有发送。",
    kinds: "只能发送文字和语音消息。",
    busy: "消息太多或今天的额度已用完，请稍后再试。",
    tooMany: {
      minute: "消息太多。这一条没有发送。请一分钟后再试。",
      day: "消息太多。这一条没有发送。请明天再试。",
    },
    lost: "你的语音消息没有送到。请重新发送。",
    notDelivered: "未送达。请重新发送。",
    left: "对方已经退出，所以什么都没有发送。",
  },
  ko: {
    stop: ["중지", "정지"],
    help: ["도움말", "도움"],
    connected: "연결되었습니다. 문자나 음성 메시지를 보내세요.",
    invite: "준비됐습니다. 이 링크를 상대방에게 보내세요:",
    help1: "Dūta는 문자와 음성 메시지를 상대방의 언어로 옮기며, 뜻이 검사를 통과할 때만 보냅니다. ‘중지’를 보내면 나가고 Dūta에서 회원님의 전화번호를 삭제합니다.",
    stopped: "Dūta에서 나갔습니다. Dūta에서 회원님의 전화번호를 삭제합니다.",
    notSent: (said, back) => `보내지 않았습니다. ${said}이(가) ${back}(으)로 돌아왔습니다. 다시 말해 주시겠어요?`,
    notChecked: "보내지 않았습니다: 검사할 수 없었습니다. 다시 말해 주시겠어요?",
    halfAsk: (said) => `보내지 않았습니다. “${said}”라고 하셨습니다. 오전인가요, 오후인가요? am 또는 pm을 붙여 다시 보내 주세요.`,
    waiting: "상대방이 아직 참여하지 않아 아무것도 보내지 않았습니다.",
    kinds: "문자와 음성 메시지만 보낼 수 있습니다.",
    busy: "메시지가 너무 많거나 오늘 예산을 다 썼습니다. 나중에 다시 시도하세요.",
    tooMany: {
      minute: "메시지가 너무 많습니다. 이 메시지는 보내지 않았습니다. 1분 뒤에 다시 시도하세요.",
      day: "메시지가 너무 많습니다. 이 메시지는 보내지 않았습니다. 내일 다시 시도하세요.",
    },
    lost: "음성 메시지가 도착하지 않았습니다. 다시 보내 주세요.",
    notDelivered: "전달되지 않았습니다. 다시 보내 주세요.",
    left: "상대방이 나갔기 때문에 아무것도 보내지 않았습니다.",
  },
  hi: {
    stop: ["रोकें", "स्टॉप"],
    help: ["मदद"],
    connected: "आप जुड़ गए हैं। टेक्स्ट या वॉइस नोट भेजें।",
    invite: "तैयार। यह लिंक दूसरे व्यक्ति को भेजें:",
    help1: "Dūta आपके टेक्स्ट और वॉइस नोट दूसरे व्यक्ति की भाषा में पहुँचाता है, तभी जब अर्थ जाँच में सही निकले। छोड़ने और Dūta से अपना नंबर मिटाने के लिए ‘रोकें’ भेजें।",
    stopped: "आपने Dūta छोड़ दिया है। हम Dūta से आपका नंबर मिटा रहे हैं।",
    notSent: (said, back) => `नहीं भेजा गया। ${said} लौटकर ${back} बन गया। फिर से कहेंगे?`,
    notChecked: "नहीं भेजा गया: जाँच नहीं हो सकी। फिर से कहेंगे?",
    halfAsk: (said) => `नहीं भेजा गया। आपने “${said}” कहा। सुबह या दोपहर? am या pm जोड़कर फिर भेजें।`,
    waiting: "दूसरा व्यक्ति अभी नहीं जुड़ा है, इसलिए कुछ नहीं भेजा गया।",
    kinds: "सिर्फ़ टेक्स्ट और वॉइस नोट भेजे जा सकते हैं।",
    busy: "बहुत ज़्यादा संदेश या आज का बजट ख़त्म। बाद में कोशिश करें।",
    tooMany: {
      minute: "बहुत ज़्यादा संदेश। यह वाला नहीं भेजा गया। एक मिनट बाद फिर कोशिश करें।",
      day: "बहुत ज़्यादा संदेश। यह वाला नहीं भेजा गया। कल फिर कोशिश करें।",
    },
    lost: "आपका वॉइस नोट नहीं पहुँचा। कृपया फिर से भेजें।",
    notDelivered: "संदेश नहीं पहुँचा। कृपया फिर से भेजें।",
    left: "दूसरा व्यक्ति जा चुका है, इसलिए कुछ नहीं भेजा गया।",
  },
  fr: {
    stop: ["arrêter", "arrêt"],
    help: ["aide"],
    connected: "Vous êtes connectés. Envoyez un texte ou un message vocal.",
    invite: "C’est prêt. Envoyez ce lien à l’autre personne :",
    help1: "Dūta porte vos textes et messages vocaux dans la langue de l’autre personne, seulement si le sens passe une vérification. Envoyez ARRÊTER pour partir et faire supprimer votre numéro de Dūta.",
    stopped: "Vous avez quitté Dūta. Nous supprimons votre numéro de Dūta.",
    notSent: (said, back) => `Non envoyé. ${said} est revenu en ${back}. Vous le redites ?`,
    notChecked: "Non envoyé : la vérification n’a pas pu se faire. Vous le redites ?",
    halfAsk: (said) => `Non envoyé. Vous avez dit « ${said} ». Matin ou après-midi ? Renvoyez-le avec am ou pm.`,
    waiting: "L’autre personne n’est pas encore là, donc rien n’a été envoyé.",
    kinds: "Seuls les textes et les messages vocaux peuvent être envoyés.",
    busy: "Trop de messages, ou le budget du jour est épuisé. Réessayez plus tard.",
    tooMany: {
      minute: "Trop de messages. Celui-ci n’a pas été envoyé. Réessayez dans une minute.",
      day: "Trop de messages. Celui-ci n’a pas été envoyé. Réessayez demain.",
    },
    lost: "Votre message vocal n’est pas arrivé. Renvoyez-le, s’il vous plaît.",
    notDelivered: "Non remis. Renvoyez-le, s’il vous plaît.",
    left: "L’autre personne est partie, donc rien n’a été envoyé.",
  },
  de: {
    stop: ["stopp", "ende"],
    help: ["hilfe"],
    connected: "Ihr seid verbunden. Schick einen Text oder eine Sprachnachricht.",
    invite: "Fertig. Schick diesen Link an die andere Person:",
    help1: "Dūta bringt deine Texte und Sprachnachrichten in die Sprache der anderen Person, aber nur, wenn die Bedeutung eine Prüfung besteht. Sende STOPP, um zu gehen und deine Nummer bei Dūta löschen zu lassen.",
    stopped: "Du hast Dūta verlassen. Wir löschen deine Nummer bei Dūta.",
    notSent: (said, back) => `Nicht gesendet. ${said} kam als ${back} zurück. Sagst du es noch einmal?`,
    notChecked: "Nicht gesendet: Es konnte nicht geprüft werden. Sagst du es noch einmal?",
    halfAsk: (said) => `Nicht gesendet. Du hast „${said}“ gesagt. Vormittag oder Nachmittag? Sende es noch einmal mit am oder pm.`,
    waiting: "Die andere Person ist noch nicht dabei, deshalb wurde nichts gesendet.",
    kinds: "Es können nur Texte und Sprachnachrichten gesendet werden.",
    busy: "Zu viele Nachrichten, oder das heutige Budget ist aufgebraucht. Bitte versuche es später.",
    tooMany: {
      minute: "Zu viele Nachrichten. Diese wurde nicht gesendet. Versuche es in einer Minute noch einmal.",
      day: "Zu viele Nachrichten. Diese wurde nicht gesendet. Versuche es morgen noch einmal.",
    },
    lost: "Deine Sprachnachricht ist nicht angekommen. Bitte schick sie noch einmal.",
    notDelivered: "Nicht zugestellt. Bitte schick es noch einmal.",
    left: "Die andere Person ist gegangen, deshalb wurde nichts gesendet.",
  },
  pt: {
    stop: ["sair", "pare"],
    help: ["ajuda"],
    connected: "Vocês estão conectados. Envie um texto ou uma mensagem de voz.",
    invite: "Pronto. Envie este link para a outra pessoa:",
    help1: "A Dūta leva seus textos e mensagens de voz para o idioma da outra pessoa, só se o sentido passar por uma conferência. Envie SAIR para sair e apagar seu número da Dūta.",
    stopped: "Você saiu da Dūta. Estamos apagando seu número da Dūta.",
    notSent: (said, back) => `Não enviado. ${said} voltou como ${back}. Pode dizer de novo?`,
    notChecked: "Não enviado: não foi possível conferir. Pode dizer de novo?",
    halfAsk: (said) => `Não enviado. Você disse “${said}”. Manhã ou tarde? Envie de novo com am ou pm.`,
    waiting: "A outra pessoa ainda não entrou, então nada foi enviado.",
    kinds: "Só é possível enviar textos e mensagens de voz.",
    busy: "Mensagens demais, ou o orçamento de hoje acabou. Tente mais tarde.",
    tooMany: {
      minute: "Mensagens demais. Esta não foi enviada. Tente de novo em um minuto.",
      day: "Mensagens demais. Esta não foi enviada. Tente de novo amanhã.",
    },
    lost: "Sua mensagem de voz não chegou. Envie de novo, por favor.",
    notDelivered: "Não foi entregue. Envie de novo, por favor.",
    left: "A outra pessoa saiu, então nada foi enviado.",
  },
  ja: {
    stop: ["停止", "やめる"],
    help: ["ヘルプ"],
    connected: "つながりました。文字か音声メッセージを送ってください。",
    invite: "準備ができました。このリンクを相手に送ってください：",
    help1: "Dūtaは文字と音声を相手の言語に訳し、意味の確認に通ったときだけ届けます。「停止」と送ると終了し、Dūtaからあなたの番号を消します。",
    stopped: "Dūtaを終了しました。Dūtaからあなたの番号を消します。",
    notSent: (said, back) => `送信していません。${said}が${back}になって戻りました。もう一度言ってもらえますか？`,
    notChecked: "送信していません。確認できませんでした。もう一度言ってもらえますか？",
    halfAsk: (said) => `送信していません。「${said}」とのことですが、午前ですか、午後ですか？amかpmを付けてもう一度送ってください。`,
    waiting: "相手がまだ参加していないため、何も送信していません。",
    kinds: "送れるのは文字と音声メッセージだけです。",
    busy: "メッセージが多すぎるか、今日の予算を使い切りました。あとでお試しください。",
    tooMany: {
      minute: "メッセージが多すぎます。この分は送信していません。1分後にお試しください。",
      day: "メッセージが多すぎます。この分は送信していません。明日お試しください。",
    },
    lost: "音声メッセージが届きませんでした。もう一度送ってください。",
    notDelivered: "届きませんでした。もう一度送ってください。",
    left: "相手が退出したため、何も送信していません。",
  },
};

// STOP and HELP, in English or the person's own language, as the whole message.
export function command(text: string, language?: Language): "stop" | "help" | null {
  const word = text.trim().toLowerCase().replace(/[\p{P}\p{S}]+$/u, "").trim();
  const lists = language ? [WORDS.en, WORDS[language]] : Object.values(WORDS);
  if (lists.some((w) => w.stop.includes(word))) return "stop";
  if (lists.some((w) => w.help.includes(word))) return "help";
  return null;
}
