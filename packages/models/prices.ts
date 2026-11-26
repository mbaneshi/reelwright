// AvalAI prices in units (≈ USD) per 1M tokens, read from chat.avalai.ir/platform/limits
// (access level 1) on 2026-10-05. Used only for the immediate *estimate* in the spend log; the
// exact cost replaces it once reconcile() reads AvalAI's transaction lookup.
export const PRICES: Record<string, { input: number; output: number }> = {
  "gpt-6-luna": { input: 0.1, output: 0.5 },
  "gemini-3.8-flash": { input: 0.75, output: 3.75 },
  "deepseek-v4.1-flash": { input: 0.15, output: 0.6 },
  "gpt-6.1-sol": { input: 2, output: 10 },
  "gpt-6-sol": { input: 2, output: 10 },
  // Media (#233). gpt-image-2.5: 5 / 30 matches the probe's exact costs (241 in + 343 out =
  // 0.011495; 1,372 out ≈ 0.042225). TTS output is audio tokens, estimated from the WAV length.
  "gpt-image-2.5-flare": { input: 5, output: 30 },
  "gpt-image-2.5-sunburst": { input: 5, output: 30 },
  "gemini-3.1-flash-image": { input: 0.5, output: 3 },
  "gemini-3.8-flash-tts": { input: 0.5, output: 9 },
};

/** Estimated units for one call; null when the model isn't priced here (logged as unknown, never 0). */
export function estimateUnits(model: string, usage: { input?: number; output?: number }): number | null {
  const p = PRICES[model];
  if (!p) return null;
  return ((usage.input ?? 0) * p.input + (usage.output ?? 0) * p.output) / 1_000_000;
}
