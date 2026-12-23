// Model ids, copied from GET https://api.hedra.com/v3/models and from Google's
// model list. The translator and back-translator are different model families.
export const TRANSLATOR = "deepseek-v4.1-flash-1017";
export const BACK_TRANSLATOR = "glm-5.3-flash";
export const GEMINI_MODEL = "gemini-helium";
export const VOICE_MODEL = "elevenlabs-v3";

// US dollars per million tokens: [input, output].
const PRICES: Record<string, [number, number]> = {
  "deepseek-v4.1-flash-1017": [0.3, 1.2],
  "glm-5.3-flash": [0.15, 0.5],
};

export function priceCents(model: string, inputTokens: number, outputTokens: number): number {
  const [input, output] = PRICES[model] ?? [3, 15]; // unknown model: assume dear
  return ((inputTokens * input + outputTokens * output) / 1_000_000) * 100;
}

// GLM cannot turn reasoning off; DeepSeek can, which keeps a message quick.
export function reasoningFor(model: string): "none" | "low" {
  return model.startsWith("glm") ? "low" : "none";
}
