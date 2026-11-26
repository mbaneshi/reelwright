import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModelV4, LanguageModelV4CallOptions, LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { createOllama } from "ollama-ai-provider-v2";
import { AVALAI_BASE_URL, avalaiKey, hasAvalaiKey } from "./avalai";
import { resolveJob, type ModelRef } from "./jobs";
import { estimateUnits } from "./prices";
import { appendRecord, checkGuard, type SpendDeps } from "./spend";

// A LanguageModel that walks a job's chain (jobs.ts): AvalAI first, then local Ollama, and fails
// loudly with every attempt's error when nothing answers. It's a plain provider-authored
// LanguageModel, so eve takes it as `model:` directly (eve docs agent-config.md "Set the model":
// "To call a provider directly … pass a provider-authored LanguageModel") — no defineDynamic,
// whose session/turn selections must be string ids.
//
// A provider counts as failed if the call throws, or — for streams — if the stream errors before
// its first part. Once a stream has started it is passed through as-is (a half-answer can't be
// replayed on another model).

export type ModelDeps = SpendDeps & {
  /** Builds the provider model for one chain item; tests inject fakes. */
  makeModel?: (ref: ModelRef) => LanguageModelV4;
  log?: (msg: string) => void;
};

export function providerModel(ref: ModelRef, env: Record<string, string | undefined> = process.env): LanguageModelV4 {
  if (ref.provider === "avalai") {
    return createOpenAICompatible({ name: "avalai", baseURL: AVALAI_BASE_URL, apiKey: avalaiKey(env), includeUsage: true })
      .chatModel(ref.model) as unknown as LanguageModelV4;
  }
  return createOllama({ baseURL: `${env.OLLAMA_HOST ?? "http://127.0.0.1:11434"}/api` })(ref.model) as unknown as LanguageModelV4;
}

const label = (r: ModelRef) => `${r.provider}:${r.model}`;

function usageOf(u: any): { input?: number; output?: number } {
  return { input: u?.inputTokens?.total ?? undefined, output: u?.outputTokens?.total ?? undefined };
}

function headerOf(headers: Record<string, string | undefined> | undefined, name: string): string | null {
  if (!headers) return null;
  for (const [k, v] of Object.entries(headers)) if (k.toLowerCase() === name && v) return v;
  return null;
}

function logCall(job: string, ref: ModelRef, headers: any, usage: any, deps: ModelDeps, extra: { answered?: string; startedAt?: number } = {}) {
  const u = usageOf(usage);
  const now = (deps.now ?? (() => new Date()))();
  try {
    appendRecord({
      type: "call", ts: now.toISOString(), job, model: ref.model, provider: ref.provider,
      request_id: ref.provider === "avalai" ? headerOf(headers, "avalai-request-id") : null, usage: u,
      // Local Ollama is free; it's logged (#266) so the Spend page shows fallbacks, never billed.
      estimate_units: ref.provider === "avalai" ? estimateUnits(ref.model, u) : 0,
      ...(ref.provider === "ollama" ? { notional: true } : {}),
      ...(extra.answered && extra.answered !== ref.model ? { model_answered: extra.answered } : {}),
      ...(extra.startedAt !== undefined ? { ms: Math.max(0, now.getTime() - extra.startedAt) } : {}),
    }, deps);
  } catch (e) {
    (deps.log ?? console.error)(`[models] spend log write failed: ${(e as Error).message}`);
  }
}

/** The chain items this call may use, in order, after the budget guard and the key check. */
async function allowedChain(jobName: string, deps: ModelDeps): Promise<{ chain: ModelRef[]; skipped: string[] }> {
  const job = resolveJob(jobName, deps.env);
  const skipped: string[] = [];
  let guard: boolean | undefined;
  const chain: ModelRef[] = [];
  for (const ref of job.chain) {
    if (ref.provider === "avalai") {
      if (!hasAvalaiKey(deps.env ?? process.env)) { skipped.push(`${label(ref)}: AVALAI_API_KEY is not set`); continue; }
      guard ??= (await checkGuard(job, deps)).allowAvalai;
      if (!guard) { skipped.push(`${label(ref)}: monthly budget ≥95%, non-critical job routed locally`); continue; }
    }
    chain.push(ref);
  }
  for (const s of skipped) (deps.log ?? console.error)(`[models] ${jobName}: skipped ${s}`);
  return { chain, skipped };
}

function failLoudly(jobName: string, skipped: string[], errors: string[]): never {
  throw new Error(`model job "${jobName}": no provider answered — ${[...skipped, ...errors].join("; ") || "empty chain"}`);
}

export function languageModel(jobName: string, deps: ModelDeps = {}): LanguageModelV4 {
  const job = resolveJob(jobName, deps.env); // validates the job and any override up front
  const make = deps.makeModel ?? ((ref: ModelRef) => providerModel(ref, deps.env));
  return {
    specificationVersion: "v4",
    provider: "mytodo-chain",
    modelId: `${jobName}(${job.chain.map(label).join(" → ")})`,
    supportedUrls: {},

    async doGenerate(options: LanguageModelV4CallOptions) {
      const { chain, skipped } = await allowedChain(jobName, deps);
      const errors: string[] = [];
      for (const ref of chain) {
        try {
          const startedAt = Date.now();
          const result = await make(ref).doGenerate(options);
          logCall(jobName, ref, (result as any).response?.headers, result.usage, deps,
            { answered: (result as any).response?.modelId, startedAt });
          return result;
        } catch (e) {
          errors.push(`${label(ref)}: ${(e as Error).message}`);
          (deps.log ?? console.error)(`[models] ${jobName}: ${label(ref)} failed, trying next — ${(e as Error).message}`);
        }
      }
      return failLoudly(jobName, skipped, errors);
    },

    async doStream(options: LanguageModelV4CallOptions) {
      const { chain, skipped } = await allowedChain(jobName, deps);
      const errors: string[] = [];
      for (const ref of chain) {
        try {
          const startedAt = Date.now();
          let answered: string | undefined;
          const result = await make(ref).doStream(options);
          const reader = result.stream.getReader();
          const head = await reader.read();
          if (!head.done && (head.value as any)?.type === "error") throw toError((head.value as any).error);
          const headers = (result as any).response?.headers;
          const stream = new ReadableStream<LanguageModelV4StreamPart>({
            start(controller) {
              if (!head.done) {
                if ((head.value as any)?.type === "response-metadata") answered ??= (head.value as any).modelId;
                if ((head.value as any)?.type === "finish") logCall(jobName, ref, headers, (head.value as any).usage, deps, { answered, startedAt });
                controller.enqueue(head.value);
              }
            },
            async pull(controller) {
              const { value, done } = await reader.read();
              if (done) return controller.close();
              if ((value as any)?.type === "response-metadata") answered ??= (value as any).modelId;
              if ((value as any)?.type === "finish") logCall(jobName, ref, headers, (value as any).usage, deps, { answered, startedAt });
              controller.enqueue(value);
            },
            cancel(reason) { return reader.cancel(reason); },
          });
          return { ...result, stream };
        } catch (e) {
          errors.push(`${label(ref)}: ${(e as Error).message}`);
          (deps.log ?? console.error)(`[models] ${jobName}: ${label(ref)} failed, trying next — ${(e as Error).message}`);
        }
      }
      return failLoudly(jobName, skipped, errors);
    },
  };
}

function toError(e: unknown): Error {
  return e instanceof Error ? e : new Error(typeof e === "string" ? e : JSON.stringify(e));
}

/** The context window to declare to eve for a job (smallest in the chain). */
export function contextWindowTokens(jobName: string): number | undefined {
  return resolveJob(jobName).contextWindowTokens;
}
