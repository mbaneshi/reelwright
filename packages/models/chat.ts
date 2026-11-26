import { languageModel, type ModelDeps } from "./model";

export type ChatJsonDeps = ModelDeps;

/**
 * One JSON-mode completion for a job, through the same chain, guard and spend log as eve's model
 * (model.ts). For callers that aren't on the AI SDK, e.g. preproduction's `avalai` backend.
 * Reasoning models (all current AvalAI picks report supports_reasoning) spend output tokens on
 * hidden thinking first, so the output cap is generous (~/aval-ai/MASTERY.md "Reasoning-default
 * models eat your token budget").
 */
export async function chatJson(job: string, prompt: string, opts: { timeoutMs: number; maxOutputTokens?: number }, deps: ChatJsonDeps = {}): Promise<string> {
  const result = await languageModel(job, deps).doGenerate({
    prompt: [{ role: "user", content: [{ type: "text", text: prompt }] }],
    responseFormat: { type: "json" },
    maxOutputTokens: opts.maxOutputTokens ?? 16_384,
    abortSignal: AbortSignal.timeout(opts.timeoutMs),
  } as any);
  return result.content.flatMap((p: any) => (p.type === "text" ? [p.text] : [])).join("");
}
