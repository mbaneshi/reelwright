import { rwEnv } from "@reelwright/media";
// The job → model table (issue #232, owner decision 2026-10-05). One row per job: an ordered
// provider chain (AvalAI first, the local Ollama model as the fallback) and whether the job is
// critical. Non-critical jobs leave AvalAI at 95% of the monthly budget (spend.ts); critical ones
// keep it until a call actually fails. The claude CLI is not in this table: writer / critic /
// research stages stay on it (packages/preproduction recipes), unchanged.
//
// Override a job's chain without a code change:
//   MYTODO_MODEL_<JOB>="avalai:gemini-3.8-flash,ollama:gemma4:26b"
// (provider before the first colon, the rest is the model id, so Ollama tags keep their colon).

export type Provider = "avalai" | "ollama";
export type ModelRef = { provider: Provider; model: string };
export type Job = {
  /** Ordered: the first that is allowed and answers wins. */
  chain: ModelRef[];
  /** Critical jobs stay on AvalAI past the 95% guard; non-critical ones go local. */
  critical: boolean;
  /** For eve's compaction: the smallest window in the chain, so the fallback never overflows. */
  contextWindowTokens?: number;
};

export const JOBS = {
  // eve's root model: routes each chat message to a tool. Picked by the routing evals (PR #232 body).
  orchestrator: {
    chain: [
      { provider: "avalai", model: "gpt-6-luna" },
      { provider: "ollama", model: "gemma4:26b" },
    ],
    critical: true,
    contextWindowTokens: 262_144, // gemma4:26b (`ollama show`); AvalAI's models are larger
  },
  // Cheap drafts (was gemma4 under d-014 §3): preproduction's `avalai` backend.
  draft: {
    chain: [
      { provider: "avalai", model: "deepseek-v4.1-flash" },
      { provider: "ollama", model: "gemma4:26b" },
    ],
    critical: false,
  },
} satisfies Record<string, Job>;

export type JobName = keyof typeof JOBS;

const PROVIDERS: Provider[] = ["avalai", "ollama"];

export function parseChain(spec: string): ModelRef[] {
  const chain = spec.split(",").map((s) => s.trim()).filter(Boolean).map((item) => {
    const i = item.indexOf(":");
    const provider = item.slice(0, i) as Provider;
    const model = item.slice(i + 1);
    if (i <= 0 || !model || !PROVIDERS.includes(provider)) {
      throw new Error(`bad model chain item "${item}" — expected <${PROVIDERS.join("|")}>:<model>`);
    }
    return { provider, model };
  });
  if (!chain.length) throw new Error("empty model chain");
  return chain;
}

/** The job's row with the env override applied. Throws on an unknown job or a malformed override. */
export function resolveJob(name: string, env: Record<string, string | undefined> = process.env): Job & { name: string } {
  const base = (JOBS as Record<string, Job>)[name];
  if (!base) throw new Error(`unknown model job "${name}" — known: ${Object.keys(JOBS).join(", ")}`);
  const override = rwEnv(`MODEL_${name.toUpperCase()}`, env);
  return { name, ...base, chain: override ? parseChain(override) : base.chain };
}
