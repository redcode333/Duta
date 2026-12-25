// Stand-ins for the models, for the ready-made scenes: every text has the
// translation a good model gives, and the facts that are really in it. The
// check itself is the real one.
type Facts = Record<string, unknown[]>;
const none = { negations: [], numbers: [], money: [], dates: [], times: [], names: [] };
const day = (value: string) => ({ dates: [{ value, negated: false }] });
const euros = (yes: number, no: number, currency = "EUR") => ({ money: [{ amount: yes, currency, negated: false }, { amount: no, currency, negated: true }] });
const hours = (yes: string, no: string) => ({ times: [{ value: yes, negated: false }, { value: no, negated: true }] });
type Line = { said: string; facts?: Facts; in: Record<string, string> };

export const LINES: Line[] = [
  { said: "The heating is off. Can someone come on Friday before 6 pm?", facts: { ...day("friday"), times: [{ value: "18:00", negated: false }] }, in: { de: "Die Heizung ist aus. Kann am Freitag vor 18 Uhr jemand kommen?" } },
  { said: "I will pay 900 euros, not 950.", facts: euros(900, 950), in: { de: "Ich zahle 900 Euro, nicht 950." } },
  { said: "I will pay 950 euros, not 900.", facts: euros(950, 900), in: { de: "Ich zahle 950 Euro, nicht 900." } },
  { said: "Yes, the technician is coming on Friday at 3 pm.", facts: { ...day("friday"), times: [{ value: "15:00", negated: false }] }, in: { de: "Ja, der Techniker kommt am Freitag um 15 Uhr." } },
  { said: "Grandma, I am coming home on Sunday.", facts: day("sunday"), in: { es: "Abuela, llego a casa el domingo." } },
  { said: "My flight lands at 7 pm, not 9 pm.", facts: hours("19:00", "21:00"), in: { es: "Mi vuelo aterriza a las 7 de la tarde, no a las 9 de la noche." } },
  { said: "My flight lands at 9 pm, not 7 pm.", facts: hours("21:00", "19:00"), in: { es: "Mi vuelo aterriza a las 9 de la noche, no a las 7 de la tarde." } },
  { said: "What a joy! I’ll be waiting for you on Sunday with your favorite soup.", facts: day("sunday"), in: { es: "¡Qué alegría! Te espero el domingo con tu sopa favorita." } },
  {
    said: "The client call is at 4 pm, not 3 pm. Please bring your slides.", facts: hours("16:00", "15:00"),
    in: {
      ja: "クライアントとの電話は午後3時ではなく午後4時です。スライドを持ってきてください。", es: "La llamada con el cliente es a las 4 de la tarde, no a las 3. Por favor, traigan sus diapositivas.",
      hi: "क्लाइंट कॉल शाम 4 बजे है, दोपहर 3 बजे नहीं। कृपया अपनी स्लाइड्स लाएँ।", fr: "L’appel avec le client est à 16 h, pas à 15 h. Apportez vos diapositives, s’il vous plaît.",
      ko: "고객 통화는 오후 3시가 아니라 오후 4시입니다. 슬라이드를 가져와 주세요.", pt: "A ligação com o cliente é às 16h, não às 15h. Por favor, tragam seus slides.",
    },
  },
  {
    said: "The budget is 15,000 dollars, not 50,000.", facts: euros(15000, 50000, "USD"),
    in: { es: "El presupuesto es de 15 000 dólares, no de 50 000.", hi: "बजट 15,000 डॉलर है, 50,000 नहीं।", fr: "Le budget est de 15 000 dollars, pas 50 000.", ko: "예산은 50,000달러가 아니라 15,000달러입니다.", pt: "O orçamento é de 15.000 dólares, não 50.000." },
  },
  { said: "The budget is 50,000 dollars, not 15,000.", facts: euros(50000, 15000, "USD"), in: { ja: "予算は15,000ドルではなく50,000ドルです。" } },
  { said: "Your promotion is approved. Please keep it between us.", in: { hi: "आपका प्रमोशन मंज़ूर हो गया है। कृपया इसे हमारे बीच रखें।" } },
  { said: "Understood. I’ll bring the slides.", in: { ja: "わかりました。スライドを持っていきます。" } },
  { said: "Perfect. Should I bring the sales numbers too?", in: { es: "Perfecto. ¿Llevo también los números de ventas?" } },
];

export async function standIn(url: string, init?: RequestInit): Promise<Response> {
  // No voice here: what is said must arrive without it.
  if (!url.includes("chat/completions")) return Response.json({ error: "no voice in tests" }, { status: 400 });
  const { messages } = JSON.parse(String(init!.body)) as { messages: { content: string }[] };
  const [system, user] = [messages[0].content, messages[1].content];
  const text = user.match(/<message>\n([\s\S]*?)\n<\/message>/)?.[1] ?? user;
  const line = LINES.find((l) => l.said === text || Object.values(l.in).includes(text));
  const facts = { ...none, ...line?.facts, sentenceCount: (text.match(/[.?!。？！।]+/g) ?? [1]).length };
  const answer = system.startsWith("You compare") ? { changes: [] }
    : system.startsWith("You write down") ? { facts }
      : !line ? {}
        : system.includes('"backTranslation"') ? { backTranslation: line.said === text ? Object.values(line.in)[0] : line.said, backFacts: facts, youForm: "polite" }
          : { translation: line.said === text ? line.in[LANGUAGE[system.match(/ into ([A-Za-z ]+)\. The/)![1]]] : line.said };
  return Response.json({ choices: [{ message: { content: JSON.stringify(answer) } }] });
}
const LANGUAGE: Record<string, string> = { Spanish: "es", Korean: "ko", Hindi: "hi", French: "fr", German: "de", "Brazilian Portuguese": "pt", Japanese: "ja" };
