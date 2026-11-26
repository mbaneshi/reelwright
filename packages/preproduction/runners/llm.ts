import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { getBackend } from "../backends";
import { extractJson } from "../json";
import { getKind } from "../kinds";
import { loadSkill } from "../skills";
import type { Backend, Language, Runner, RunnerContext, Stage, StageInputs } from "../types";

// Plain path join (no `new URL(dir, import.meta.url)`): Turbopack (next dev) tries to bundle that form and fails.

function loadPrompt(name: string, version: number): string {
  const promptsDir = join(dirname(fileURLToPath(import.meta.url)), "..", "prompts");
  return readFileSync(join(promptsDir, `${name}.v${version}.md`), "utf8");
}

export const llmSpec = z.object({
  type: z.literal("llm"), prompt: z.string(), promptVersion: z.number().int().optional(), backend: z.string().optional(),
  tools: z.array(z.string()).optional(), skills: z.array(z.string()).optional(), timeoutMs: z.number().optional(),
});

function specOf(stage: Stage) {
  const r = llmSpec.safeParse(stage.runner);
  if (!r.success) throw new Error(`stage "${stage.key}" is not an llm stage`);
  return r.data;
}

const LANGUAGE_NAMES: Record<Language, string> = { fa: "Persian (Farsi)", en: "English" };

/** The run-level language rule (#391), added to every prompt of a run whose plan names a language. */
export function languageInstruction(language: Language): string {
  const name = LANGUAGE_NAMES[language];
  return [
    `## Language\nWrite every human-facing prose field (titles, descriptions, reasons, notes, findings, summaries, captions, jobs, hypotheses) in ${name}, natively, not as a translation.`,
    "Keep these exactly as they are, never translated: JSON keys; enum values and ids (narrative jobs, beat types, claim kinds, verdicts, flags, b1/c1/s1); citations, URLs, the original titles of papers and sources, author names, quotes from a source, and numbers.",
    "A field that names its own language (an `en` / `fa` pair) is written in that language: `en` stays English, `fa` stays Persian.",
  ].join("\n");
}

export function buildPrompt(stage: Stage, inputs: StageInputs, ctx: RunnerContext): string {
  const spec = specOf(stage);
  const kind = getKind(stage.docKind);
  const target = stage.fanout ? z.object({ candidates: z.array(kind.schema).length(stage.fanout.n) }) : kind.schema;
  const parts = [
    loadPrompt(spec.prompt, spec.promptVersion ?? 1).trim(),
    ...(spec.skills ?? []).map((name) => `## Skill: ${name}\n${loadSkill(name)}`),
    `## Inputs\n${JSON.stringify(inputs.byStage, null, 1)}`,
  ];
  if (stage.fanout) parts.push(`## Candidates\nReturn exactly ${stage.fanout.n} distinct candidates in "candidates".`);
  if (ctx.note) parts.push(`## Revision note from the creator\n${ctx.note}`);
  if (ctx.language) parts.push(languageInstruction(ctx.language));
  if (ctx.errors?.length) parts.push(`## Your previous output failed validation. Fix every one of these:\n- ${ctx.errors.join("\n- ")}`);
  parts.push(`## Output\nReturn ONLY one JSON value matching this JSON Schema, with no prose:\n${JSON.stringify(z.toJSONSchema(target), null, 1)}`);
  return parts.join("\n\n");
}

export function llmRunner(opts: { backendFor?: (name: string) => Backend } = {}): Runner {
  const backendFor = opts.backendFor ?? getBackend;
  return {
    async produce(stage, inputs, ctx) {
      const spec = specOf(stage);
      const backend = backendFor(spec.backend ?? "claude");
      const text = await backend.complete({ prompt: buildPrompt(stage, inputs, ctx), tools: spec.tools ?? [], timeoutMs: spec.timeoutMs ?? 300_000 });
      return {
        raw: extractJson(text),
        producedBy: { runner: "llm", backend: backend.name, model: backend.model, prompt: `${spec.prompt}.v${spec.promptVersion ?? 1}` },
      };
    },
  };
}
