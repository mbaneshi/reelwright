import { chatJson, resolveJob } from "@reelwright/models";
import type { Backend } from "../types";

/**
 * AvalAI drafts (issue #232; replaces gemma4-as-default from d-014 §3). Walks the `draft` job's
 * chain from @reelwright/models — AvalAI first, local Ollama when AvalAI fails or the monthly budget is
 * at 95% — and logs spend. No tool use, so stages that need web research stay on the claude
 * backend (same rule as ollama.ts).
 */
export function avalai(opts: { job?: string; complete?: typeof chatJson } = {}): Backend {
  const job = opts.job ?? "draft";
  const complete = opts.complete ?? chatJson;
  return {
    name: "avalai",
    get model() {
      return resolveJob(job).chain.map((r) => `${r.provider}:${r.model}`).join(" → ");
    },
    async complete({ prompt, tools, timeoutMs }) {
      if (tools.length) throw new Error(`avalai backend cannot use tools (${tools.join(", ")}); use the claude backend for this stage`);
      return complete(job, prompt, { timeoutMs });
    },
  };
}
