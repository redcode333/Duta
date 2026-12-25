// "Tell Ravi the meeting is at 6": who a message says it is for, worked out in
// code. A name found here is only ever offered back to the sender to confirm,
// and a name that cannot be settled is asked about. It never becomes everyone.
import { lookKey } from "./nicknames";
import { soundsLike } from "../meaning/sounds";

export type Named = { id: string; nickname: string };

export type Addressed =
  // Nobody is singled out.
  | { kind: "everyone" }
  | { kind: "confirm"; people: Named[] }
  | { kind: "ask"; why: "unknown" | "two" | "unclear"; heard: string; choices: Named[] };

const PLEASE = "(?:please\\s+|por favor[,\\s]+|paki[- ]?|من فضلك\\s+|请|कृपया\\s+)?";

// What comes before the name, one per way of saying it.
const BEFORE = [
  "tell", "ask", "message", "say to", "only for", "only to", "just for", "for only", "to only",
  "dile a", "diles a", "dígale a", "dile al?", "avisa a", "avísale a", "pregunta a", "pregúntale a", "solo para",
  "sabihin mo kay", "sabihin kay", "sabihin mo sa", "sabihan mo si", "sabihan si", "sabi kay", "tanungin mo si", "para lang kay",
  "قل لـ?", "قولي? لـ?", "أخبر", "اخبر", "فقط لـ?",
  "告诉", "跟", "只给",
].map((words) => new RegExp(`^${PLEASE}${words}\\s*`, "i"));

// Chinese, Korean and Hindi can put the name first.
const AFTER = [
  /^(.{1,24}?)(?:에게|한테|께)(?=\s|,|$)/,
  /^(.{1,24}?)\s+को\s+(?:बताओ|बताएं|बताइए|बता दो|बता देना|कहो|कहिए|बोलो|बोल दो|पूछो)/,
];

// A greeting, or a way of leading up to it, before the part that names someone.
const LEAD = new RegExp(
  "^(?:(?:hey|hi|hello|ok|okay|so|and|please|oye|hola|bueno|uy|hoy|oy|يا|مرحبا|嘿|喂|你好|अरे|सुनो|नमस्ते|야|저기|안녕)(?![\\p{L}\\p{M}])[\\s,،，]*" +
    "|(?:can|could|would|will) you (?:please )?|i (?:want|need) (?:you )?to |(?:just|only|solo|to|for) |this (?:message |one )?is |send (?:this|it) |puedes |podrías |esto es |este mensaje es )",
  "iu",
);
const LET_KNOW = /^let\s+(.{1,60}?)\s+know\b/i;

// Words that say a message is not for the whole group.
const PRIVATE = new RegExp(
  [
    "between (?:us|you and me)", "keep (?:it|this) (?:quiet|private|secret)", "(?:don['’]?t|do not) (?:tell|let (?:\\S+ ){1,3}?(?:know|see|hear)|show (?:this|it)(?![\\p{L}]))", "confidential", "in private", "privately", "a secret",
    "entre nosotros", "no (?:le|les|se lo) (?:digas|cuentes)", "en secreto", "confidencial", "en privado",
    "sa atin lang", "h?uwag mong sabihin", "sikreto", "lihim", "kompidensyal",
    "بيننا", "لا تخبر", "سري(?![\\p{L}])", "سرية", "سرًا", "保密", "别告诉", "不要告诉", "私下", "비밀(?!번호)", "말하지 마", "우리끼리", "हमारे बीच", "मत बताना", "किसी को मत", "गुप्त(?![\\p{L}\\p{M}])",
  ].join("|"),
  "iu",
);
// "Omar is at the gate" is about Omar. "Omar the gate is open" may be to him.
const ABOUT = /^['’]s\b|^\s+(?:is|was|will|has|had|can|could|does|did|needs?|wants?|says?|said|went|left|está|estaba|va|tiene|dijo|ay)\b/i;

const EVERYONE = /^(?:everyone|everybody|all|the (?:whole )?(?:team|crew|group)|todos|a todos|lahat|sa lahat|الجميع|للجميع|大家|所有人|모두|다들|सब|सभी)/i;
const SOMEONE = /^(?:him|her|them|me|us|someone|somebody|él|ella|ellos|siya|sila|他|她|他们|उसे|उन्हें|그|그녀)(?![\p{L}])/iu;
const AND = /^\s*(?:,|،|、|and\s|y\s|e\s|at\s|और\s|و\s?|和|与|랑\s?|하고\s?|와\s|과\s)\s*/i;

// Where a name may end. Chinese runs straight on, so any Han character ends one there.
const boundary = (next: string) => !next || !/[\p{L}\p{M}\p{N}]/u.test(next) || /\p{Script=Han}|[은는이가도]/u.test(next);

// The people whose nickname the text starts with: in full, or by the first part
// of a longer one ("Min" for "Min-jun").
function starting(text: string, people: Named[]) {
  const lower = text.toLowerCase();
  const word = lookKey(lower.match(/^[\p{L}\p{M}\p{N}'’]+/u)?.[0] ?? "");
  const found: Named[] = [];
  let length = 0;
  for (const person of people) {
    const name = person.nickname.toLowerCase();
    if (lower.startsWith(name) && boundary(lower.slice(name.length, name.length + 1))) {
      found.push(person);
      length = Math.max(length, name.length);
      continue;
    }
    const first = lookKey(name.split(/[\s-]/)[0]);
    if (word && (word === first || word === lookKey(name))) {
      found.push(person);
      length = Math.max(length, lower.match(/^[\p{L}\p{M}\p{N}'’]+/u)![0].length);
    }
  }
  return { found, length };
}

// A name where one is expected: as written, or else as it sounds in another script.
function namedAt(text: string, people: Named[]) {
  const written = starting(text, people);
  if (written.found.length) return written;
  // Chinese runs straight on, so its names are tried from the shortest up.
  const han = text.match(/^\p{Script=Han}{1,6}/u)?.[0];
  const words = han ? [...han].map((_, i) => han.slice(0, i + 1)) : [text.match(/^[\p{L}\p{M}]+(?:-[\p{L}\p{M}]+)?/u)?.[0] ?? ""];
  for (const word of words) {
    const found = people.filter((p) => soundsLike(word, p.nickname));
    if (found.length) return { found, length: word.length };
  }
  return { found: [], length: 0 };
}

// Everyone is only the answer when nothing in the words suggests otherwise.
export function addressed(said: string, people: Named[]): Addressed {
  const text = said.normalize("NFC").trim();
  const result = readAddress(text, people);
  if (result.kind !== "everyone" || result.said) return result.kind === "everyone" ? { kind: "everyone" } : result;
  const start = withoutLead(text);
  const { found, length } = starting(start, people);
  const toThem = found.length > 0 && !ABOUT.test(start.slice(length));
  if (!toThem && !PRIVATE.test(text)) return { kind: "everyone" };
  return { kind: "ask", why: "unclear", heard: start.slice(0, length), choices: toThem ? found : [] };
}

function withoutLead(text: string) {
  let rest = text;
  for (let i = 0; i < 4 && LEAD.test(rest); i++) rest = rest.replace(LEAD, "").trimStart();
  return rest || text;
}

// said: the words themselves say "everyone".
function readAddress(whole: string, people: Named[]): Exclude<Addressed, { kind: "everyone" }> | { kind: "everyone"; said?: boolean } {
  const text = withoutLead(whole);
  let rest: string | undefined;
  for (const before of BEFORE) {
    const match = text.match(before);
    if (match) {
      rest = text.slice(match[0].length);
      break;
    }
  }
  if (rest === undefined) rest = text.match(LET_KNOW)?.[1];
  if (rest === undefined) {
    for (const after of AFTER) {
      const match = text.match(after);
      if (match) {
        rest = match[1];
        break;
      }
    }
  }

  // No "tell": only "Ravi, ..." at the very start counts, and only for a real name.
  if (rest === undefined) {
    const vocative = text.match(/^([^,，،、:：]{1,24})[,，،、:：]/)?.[1];
    if (!vocative) return { kind: "everyone" };
    if (EVERYONE.test(vocative)) return { kind: "everyone", said: true };
    const { found, length } = namedAt(vocative, people);
    if (!found.length || length < vocative.trim().length) return { kind: "everyone" };
    return found.length === 1 ? { kind: "confirm", people: found } : { kind: "ask", why: "two", heard: vocative, choices: found };
  }

  rest = rest.trim();
  if (EVERYONE.test(rest)) return { kind: "everyone", said: true };
  const heard = rest.split(/[\s,，،、。.!?]/)[0].slice(0, 24);
  if (!rest || SOMEONE.test(rest)) return { kind: "ask", why: "unclear", heard, choices: [] };

  const named: Named[] = [];
  for (;;) {
    const { found, length } = namedAt(rest, people);
    if (found.length > 1) return { kind: "ask", why: "two", heard: rest.slice(0, length), choices: found };
    if (!found.length) break;
    if (!named.some((p) => p.id === found[0].id)) named.push(found[0]);
    rest = rest.slice(length);
    const and = rest.match(AND);
    if (!and) break;
    rest = rest.slice(and[0].length);
  }
  return named.length ? { kind: "confirm", people: named } : { kind: "ask", why: "unknown", heard, choices: [] };
}
