import { defineEvalConfig } from "eve/evals";

// Deterministic evals only (no judge model). Run: `pnpm --filter agent eval` with AVALAI_API_KEY in
// the environment (Ollama is only the fallback). Pick a model: MYTODO_MODEL_ORCHESTRATOR=avalai:<id>,ollama:gemma4:26b
export default defineEvalConfig({ timeoutMs: 180_000 });
