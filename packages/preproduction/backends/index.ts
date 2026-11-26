import type { Backend } from "../types";
import { avalai } from "./avalai";
import { claudeCli } from "./claude-cli";
import { ollama } from "./ollama";

const registry = new Map<string, Backend>();

export function registerBackend(b: Backend): void {
  registry.set(b.name, b);
}

export function getBackend(name: string): Backend {
  const b = registry.get(name);
  if (!b) throw new Error(`unknown LLM backend "${name}"`);
  return b;
}

registerBackend(claudeCli());
registerBackend(ollama());
registerBackend(avalai());
