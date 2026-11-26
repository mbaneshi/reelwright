import type { Runner } from "../types";
import { humanRunner } from "./human";
import { llmRunner } from "./llm";
import { toolRunner } from "./tool";

export { buildPrompt, languageInstruction, llmRunner, llmSpec } from "./llm";
export { humanRunner } from "./human";
export { registerToolRunner, toolRunner } from "./tool";

const extra = new Map<string, Runner>();

/** Add a runner type (e.g. "critic-vision") with no change to types.ts or the engine. */
export function registerRunner(type: string, runner: Runner): void {
  extra.set(type, runner);
}

export function defaultRunners(): Record<string, Runner> {
  return { llm: llmRunner(), human: humanRunner, tool: toolRunner, ...Object.fromEntries(extra) };
}
