import type { z } from "zod";

export type Bilingual = { en: string; fa: string };
export type Gate = "auto" | "notify" | "approve";
/** The language a run writes its human-facing prose in (#391). */
export type Language = "fa" | "en";
export const LANGUAGES: readonly Language[] = ["fa", "en"];

export type LlmRunnerSpec = {
  type: "llm"; prompt: string; promptVersion?: number; backend?: string;
  tools?: string[]; skills?: string[]; timeoutMs?: number;
};
/** Built-in shapes are listed for recipe authoring; any registered runner type is valid (d-014, slice 1). */
export type RunnerSpec = LlmRunnerSpec | { type: "human" } | { type: "tool"; name: string } | { type: string; [k: string]: unknown };

export interface Stage {
  key: string;
  docKind: string;
  inputs: string[]; // stage keys
  runner: RunnerSpec;
  fanout?: { n: number; pick: "human" | "first" };
  /** Maker↔critic loop: when this stage's doc kind returns a reviseNote, regenerate `target` with it and re-run this stage, at most `maxRounds` times. */
  revise?: { target: string; maxRounds: number };
  gate: Gate;
}

export interface Recipe {
  key: string;
  label: string;
  /** Content lane this recipe belongs to (e.g. "istoryforge", d-020); copied onto every run's plan. */
  lane?: string;
  /** Default prose language for this recipe's runs (#391); copied onto the plan. Unset = the prompts' own English. */
  language?: Language;
  stages: Stage[];
}

export interface PlanOverrides {
  skip?: string[];
  runner?: Record<string, RunnerSpec>;
  gate?: Record<string, Gate>;
  insert?: { after: string; stage: Stage }[];
}

export interface Plan {
  recipe: string;
  lane?: string;
  /** Prose language of this run (#391). Missing (runs started before #391, instagram_set) = English, unchanged prompts. */
  language?: Language;
  stages: Stage[];
}

export type RunStatus = "pending" | "running" | "awaiting_approval" | "failed" | "done";

export interface Run {
  id: string;
  title: string;
  recipe: string;
  plan: Plan;
  stage: string;
  status: RunStatus;
  error: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProducedBy {
  runner: string;
  backend?: string;
  model?: string;
  prompt?: string;
}

export interface StoredDoc {
  id: string;
  runId: string;
  stage: string;
  kind: string;
  version: number;
  doc: unknown | null; // null = human placeholder; for fanout stages: unknown[] (candidates)
  selected: number | null;
  approved: boolean;
  stale: boolean;
  flags: string[];
  parentIds: string[];
  producedBy: ProducedBy;
  createdAt: Date;
}

export type NewDoc = Omit<StoredDoc, "id" | "version" | "createdAt">;

export interface Store {
  createRun(r: { title: string; recipe: string; plan: Plan }): Promise<Run>;
  getRun(id: string): Promise<Run | undefined>;
  listRuns(): Promise<Run[]>;
  updateRun(id: string, patch: Partial<Pick<Run, "title" | "stage" | "status" | "error">>): Promise<void>;
  /** Atomically set status=running unless it already is. Returns false if another process holds the run. */
  tryLock(id: string): Promise<boolean>;
  /** Atomically set status=pending (error cleared) unless the run is running. False if running or missing. */
  tryQueue(id: string): Promise<boolean>;
  /** Atomically mark the run failed with this error, but only while it is still pending. False otherwise. */
  failIfPending(id: string, error: string): Promise<boolean>;
  /** Atomically mark every run still `running` whose updatedAt is before `cutoff` as failed with this
   *  error (#296: a process that died mid-stage leaves the row `running` forever). Returns their ids. */
  failStaleRunning(cutoff: Date, error: string): Promise<string[]>;
  /** Latest non-superseded document of a stage. */
  currentDoc(runId: string, stage: string): Promise<StoredDoc | undefined>;
  /** Inserts the next version and marks the previous current version superseded. */
  insertDoc(d: NewDoc): Promise<StoredDoc>;
  updateDoc(id: string, patch: Partial<Pick<StoredDoc, "selected" | "approved" | "stale">>): Promise<void>;
}

export interface StageInputs {
  byStage: Record<string, unknown>;
  byKind: Record<string, unknown>;
  parentIds: string[];
}

export interface RunnerContext {
  note?: string;
  /** The run's prose language (plan.language); unset = no language instruction. */
  language?: Language;
  errors?: string[];
}

export interface RunnerOutput {
  raw: unknown | null; // null => human placeholder
  producedBy: ProducedBy;
}

export interface Runner {
  produce(stage: Stage, inputs: StageInputs, ctx: RunnerContext): Promise<RunnerOutput>;
}

export interface Backend {
  name: string;
  model: string;
  complete(req: { prompt: string; tools: string[]; timeoutMs: number }): Promise<string>;
}

export type KindSchema<T> = z.ZodType<T>;
