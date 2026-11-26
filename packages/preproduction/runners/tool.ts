import type { Runner, RunnerContext, StageInputs } from "../types";

type ToolFn = (inputs: StageInputs, ctx: RunnerContext) => Promise<unknown>;
const tools = new Map<string, ToolFn>();

/** Hosts (eve, scripts) register deterministic producers by name; stages reference them as { type: "tool", name }. */
export function registerToolRunner(name: string, fn: ToolFn): void {
  tools.set(name, fn);
}

export const toolRunner: Runner = {
  async produce(stage, inputs, ctx) {
    const name = (stage.runner as { type: string; name?: unknown }).name;
    if (stage.runner.type !== "tool" || typeof name !== "string") throw new Error(`stage "${stage.key}" is not a tool stage`);
    const fn = tools.get(name);
    if (!fn) throw new Error(`no tool runner registered as "${name}"`);
    return { raw: await fn(inputs, ctx), producedBy: { runner: "tool", model: name } };
  },
};
