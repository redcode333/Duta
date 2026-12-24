// Model ids, copied from GET https://api.hedra.com/v3/models and from Google's
// model list. The translator and back-translator are different model families.
export const TRANSLATOR = "deepseek-v4.1-flash-1017";
export const BACK_TRANSLATOR = "glm-5.3-flash";
// A third family compares the words of the original and the back-translation.
// Groq, then Gemini, stand in when it cannot.
export const WORD_CHECKER = "nemotron-3.5-super-vl-120b-a12b";
export const GEMINI_MODEL = "gemini-helium";
// Groq reads the original a second time. Its free tier
// allows 100 requests a day for each model, so the next one takes over when one
// is used up. From GET https://api.groq.com/openai/v1/models.
export const GROQ_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"];
export const VOICE_MODEL = "elevenlabs-v3";
// "Sarah", a stock voice listed by GET /v3/models/elevenlabs-v3/voices.
export const DEFAULT_VOICE_ID = "voice_01df7902-ef79-4ac0-8f5a-93beb81e04ca";

// Talking photos. Hedra marks this model deprecated in favour of hedra-avatar,
// which takes the same input.
export const VIDEO_MODEL = "hedra-character-3";
export const VIDEO_PROMPT = "The person looks at the camera and speaks naturally. The camera stays still.";

// The most a voice job can cost: 10 cents per 1,000 characters, plus up to 25
// for a voice from the library.
export const voiceCeilingCents = (text: string) => (text.length / 1000) * 35;

// US dollars per million tokens: [input, output].
const PRICES: Record<string, [number, number]> = {
  "deepseek-v4.1-flash-1017": [0.3, 1.2],
  "glm-5.3-flash": [0.15, 0.5],
  [WORD_CHECKER]: [0.2, 0.5],
};

export function priceCents(model: string, inputTokens: number, outputTokens: number): number {
  const [input, output] = PRICES[model] ?? [3, 15]; // unknown model: assume dear
  return ((inputTokens * input + outputTokens * output) / 1_000_000) * 100;
}

// The most a text call can cost. A token is never shorter than a byte, the
// extra 500 covers what the provider adds around a message, and output is
// bounded by maxTokens.
export function chatCeilingCents(model: string, messages: { content: string }[], maxTokens: number): number {
  const bytes = messages.reduce((total, m) => total + new TextEncoder().encode(m.content).length, 0);
  return priceCents(model, bytes + 500, maxTokens);
}

// GLM cannot turn reasoning off; DeepSeek can, which keeps a message quick.
export function reasoningFor(model: string): "none" | "low" {
  return model.startsWith("glm") ? "low" : "none";
}
