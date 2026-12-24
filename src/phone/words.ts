// The phone speaks the other person's language.
export const WORDS = {
  es: {
    empty: "Todavía no ha llegado ninguna carta.", hold: "Mantén y habla", listening: "Te escucho. Suelta para enviar",
    type: "O escribe tu respuesta", send: "Enviar", play: "Escuchar", sound: "Activar el sonido",
    sending: "En camino…", delivered: "Entregado. Todo se comprobó.", held: "No se entregó. Se quedó contigo.",
    mic: "El micrófono no está permitido. Puedes escribir.", short: "Mantén el botón mientras hablas.",
    wrong: "Algo salió mal. Inténtalo otra vez.", unchecked: "No se pudieron comprobar las palabras. Inténtalo otra vez.",
    video: "Preparando el video…",
    broke: { negation: "Se movió un «no»", numbers: "Cambió un número", money: "Cambió una cantidad de dinero", dates: "Cambió una fecha", times: "Cambió una hora", names: "Cambió un nombre", respect: "El trato no era el adecuado", coverage: "Faltaba parte del mensaje", language: "No volvió en tu idioma", wording: "Una palabra cambió de sentido", reading: "Tu mensaje se podía leer de dos formas" },
  },
  tl: {
    empty: "Wala pang dumating na sulat.", hold: "Pindutin at magsalita", listening: "Nakikinig. Bitawan para ipadala",
    type: "O isulat ang sagot mo", send: "Ipadala", play: "Pakinggan", sound: "Buksan ang tunog",
    sending: "Ipinapadala…", delivered: "Naihatid. Nasuri ang lahat.", held: "Hindi naihatid. Nanatili sa iyo.",
    mic: "Hindi pinayagan ang mikropono. Puwede kang mag-type.", short: "Pindutin nang matagal habang nagsasalita.",
    wrong: "May nangyaring mali. Pakisubukan ulit.", unchecked: "Hindi nasuri ang mga salita. Pakisubukan ulit.",
    video: "Ginagawa ang video…",
    broke: { negation: "Nalipat ang isang “hindi”", numbers: "Nagbago ang isang numero", money: "Nagbago ang halaga ng pera", dates: "Nagbago ang petsa", times: "Nagbago ang oras", names: "Nagbago ang pangalan", respect: "Hindi tama ang paggalang", coverage: "May nawalang bahagi ng mensahe", language: "Hindi bumalik sa wika mo", wording: "Nagbago ang kahulugan ng isang salita", reading: "Dalawa ang puwedeng basa sa mensahe mo" },
  },
  ar: {
    empty: "لم تصل أي رسالة بعد.", hold: "اضغط مطولاً وتكلم", listening: "أستمع. ارفع إصبعك للإرسال",
    type: "أو اكتب ردك", send: "إرسال", play: "استمع", sound: "شغّل الصوت",
    sending: "في الطريق…", delivered: "تم التسليم. تم التحقق من كل شيء.", held: "لم تُسلَّم. بقيت عندك.",
    mic: "الميكروفون غير مسموح. يمكنك الكتابة.", short: "استمر في الضغط أثناء الكلام.",
    wrong: "حدث خطأ. حاول مرة أخرى.", unchecked: "تعذر التحقق من الكلمات. حاول مرة أخرى.",
    video: "جارٍ إعداد الفيديو…",
    broke: { negation: "تغيّر موضع النفي", numbers: "تغيّر رقم", money: "تغيّر مبلغ من المال", dates: "تغيّر تاريخ", times: "تغيّر وقت", names: "تغيّر اسم", respect: "صيغة الخطاب غير مناسبة", coverage: "سقط جزء من الرسالة", language: "لم تعد بلغتك", wording: "تغيّر معنى كلمة", reading: "يمكن قراءة رسالتك بطريقتين" },
  },
} as const;

export type Language = keyof typeof WORDS;
