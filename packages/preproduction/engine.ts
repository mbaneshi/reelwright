import { getKind, validateDoc } from "./kinds";
import { resolvePlan } from "./recipes";
import { defaultRunners } from "./runners";
import type { Gate, Language, PlanOverrides, Run, Runner, Stage, StageInputs, Store, StoredDoc } from "./types";

export type EngineDeps = { store: Store; runners?: Record<string, Runner> };

const runnerFor = (stage: Stage, deps: EngineDeps): Runner => {
  const r = { ...defaultRunners(), ...deps.runners }[stage.runner.type];
  if (!r) throw new Error(`no runner for type "${stage.runner.type}"`);
  return r;
};

/** The value downstream stages read: the picked candidate for fan-out stages. */
const valueOf = (stage: Stage, d: StoredDoc): unknown =>
  stage.fanout ? (d.doc as unknown[])[d.selected ?? 0] : d.doc;

async function docs(run: Run, store: Store): Promise<Record<string, StoredDoc | undefined>> {
  const out: Record<string, StoredDoc | undefined> = {};
  for (const s of run.plan.stages) out[s.key] = await store.currentDoc(run.id, s.key);
  return out;
}

function effectiveGate(run: Run, i: number, ds: Record<string, StoredDoc | undefined>): Gate {
  const prev = i > 0 ? ds[run.plan.stages[i - 1].key] : undefined;
  return prev?.flags.length ? "approve" : run.plan.stages[i].gate;
}

function settled(stage: Stage, d: StoredDoc | undefined, gate: Gate): boolean {
  if (!d || d.stale || d.doc === null) return false;
  if (stage.fanout && d.selected === null) return false;
  if (gate === "approve" && !d.approved) return false;
  return true;
}

function inputsFor(run: Run, stage: Stage, ds: Record<string, StoredDoc | undefined>): StageInputs {
  const byStage: Record<string, unknown> = {};
  const byKind: Record<string, unknown> = {};
  const parentIds: string[] = [];
  for (const key of stage.inputs) {
    const s = run.plan.stages.find((x) => x.key === key)!;
    const d = ds[key];
    if (!d || d.doc === null) throw new Error(`stage "${stage.key}" needs "${key}", which has no document yet`);
    byStage[key] = valueOf(s, d);
    byKind[s.docKind] = byStage[key];
    parentIds.push(d.id);
  }
  return { byStage, byKind, parentIds };
}

async function markStaleAfter(run: Run, stageKey: string, store: Store) {
  const i = run.plan.stages.findIndex((s) => s.key === stageKey);
  for (const s of run.plan.stages.slice(i + 1)) {
    const d = await store.currentDoc(run.id, s.key);
    if (d && !d.stale) await store.updateDoc(d.id, { stale: true });
  }
}

/** Attempts per stage (first try + one retry with validation errors fed back). */
export const MAX_ATTEMPTS = 2;

class StageFailure extends Error {}

async function produceStage(run: Run, stage: Stage, note: string | undefined, deps: EngineDeps) {
  const ds = await docs(run, deps.store);
  const inputs = inputsFor(run, stage, ds);
  const runner = runnerFor(stage, deps);
  let errors: string[] = [];
  let lastRaw: unknown;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const out = await runner.produce(stage, inputs, { note, errors, ...(run.plan.language ? { language: run.plan.language } : {}) });
    const base = { runId: run.id, stage: stage.key, kind: stage.docKind, parentIds: inputs.parentIds, producedBy: out.producedBy, stale: false };
    if (out.raw === null) {
      await deps.store.insertDoc({ ...base, doc: null, selected: null, approved: false, flags: [] });
      await markStaleAfter(run, stage.key, deps.store);
      return;
    }
    lastRaw = out.raw;
    if (stage.fanout) {
      const cands = (out.raw as { candidates?: unknown[] })?.candidates;
      const results = Array.isArray(cands) ? cands.map((c) => validateDoc(stage.docKind, c, inputs.byKind)) : [];
      errors = !Array.isArray(cands)
        ? ['expected an object with a "candidates" array']
        : results.flatMap((r, i) => (r.ok ? [] : r.errors.map((e) => `candidate ${i}: ${e}`)));
      if (Array.isArray(cands) && cands.length !== stage.fanout.n) errors.push(`expected ${stage.fanout.n} candidates, got ${cands.length}`);
      if (!errors.length) {
        const docsOk = results.map((r) => (r as { doc: unknown }).doc);
        const flags = [...new Set(results.flatMap((r) => (r.ok ? r.flags : [])))];
        const selected = stage.fanout.pick === "first" ? 0 : null;
        await deps.store.insertDoc({ ...base, doc: docsOk, selected, approved: false, flags });
        await markStaleAfter(run, stage.key, deps.store);
        return;
      }
    } else {
      const r = validateDoc(stage.docKind, out.raw, inputs.byKind);
      if (r.ok) {
        await deps.store.insertDoc({ ...base, doc: r.doc, selected: null, approved: false, flags: r.flags });
        await markStaleAfter(run, stage.key, deps.store);
        return;
      }
      errors = r.errors;
    }
  }
  throw new StageFailure(`stage "${stage.key}" output failed validation twice: ${errors.join("; ")}\nraw: ${JSON.stringify(lastRaw).slice(0, 2000)}`);
}

/** Runs stages until a gate, a human stage or the end. Assumes the caller holds the lock. */
async function loop(runId: string, deps: EngineDeps): Promise<Run> {
  const { store } = deps;
  const rounds = new Map<string, number>(); // revision rounds per critic stage, for this advance
  for (;;) {
    const run = (await store.getRun(runId))!;
    const ds = await docs(run, store);
    const i = run.plan.stages.findIndex((s, idx) => !settled(s, ds[s.key], effectiveGate(run, idx, ds)));
    if (i < 0) {
      await store.updateRun(runId, { stage: "done", status: "done", error: null });
      return (await store.getRun(runId))!;
    }
    const stage = run.plan.stages[i];
    const d = ds[stage.key];
    if (d && !d.stale) {
      // produced, waiting on a person (pick, approve, or a human-written stage)
      await store.updateRun(runId, { stage: stage.key, status: "awaiting_approval", error: null });
      return (await store.getRun(runId))!;
    }
    await store.updateRun(runId, { stage: stage.key });
    await produceStage(run, stage, undefined, deps);
    await reviseIfAsked(run, stage, rounds, deps);
  }
}

/** The maker↔critic loop (#177): a critic stage's note regenerates its target, which marks the critic stale so `loop` re-runs it. */
async function reviseIfAsked(run: Run, stage: Stage, rounds: Map<string, number>, deps: EngineDeps): Promise<void> {
  if (!stage.revise) return;
  const d = await deps.store.currentDoc(run.id, stage.key);
  const note = d?.doc != null ? getKind(stage.docKind).reviseNote?.(d.doc) ?? null : null;
  const done = rounds.get(stage.key) ?? 0;
  if (!note || done >= stage.revise.maxRounds) return;
  const target = run.plan.stages.find((s) => s.key === stage.revise!.target)!;
  rounds.set(stage.key, done + 1);
  await deps.store.updateRun(run.id, { stage: target.key });
  await produceStage(run, target, note, deps);
}

async function locked(runId: string, deps: EngineDeps, body: () => Promise<Run>): Promise<Run> {
  if (!(await deps.store.tryLock(runId))) return (await deps.store.getRun(runId))!;
  try {
    return await body();
  } catch (e) {
    await deps.store.updateRun(runId, { status: "failed", error: (e as Error).message });
    return (await deps.store.getRun(runId))!;
  }
}

export async function startRun(
  input: { recipe: string; seed: Record<string, unknown>; overrides?: PlanOverrides; title?: string; /** Overrides the recipe's default prose language (#391). */ language?: Language },
  deps: EngineDeps,
): Promise<Run> {
  const plan = resolvePlan(input.recipe, input.overrides, input.language);
  const seeded: { stage: Stage; doc: unknown }[] = [];
  for (const [key, raw] of Object.entries(input.seed)) {
    const stage = plan.stages.find((s) => s.key === key);
    if (!stage) throw new Error(`seed for unknown stage "${key}"`);
    const r = validateDoc(stage.docKind, raw, {});
    if (!r.ok) throw new Error(`seed "${key}" is invalid: ${r.errors.join("; ")}`);
    seeded.push({ stage, doc: r.doc });
  }
  const ideaText = (seeded.find((s) => s.stage.docKind === "idea")?.doc as { text?: string } | undefined)?.text;
  const title = input.title ?? (ideaText ? ideaText.slice(0, 80) : `${input.recipe} run`);
  const run = await deps.store.createRun({ title, recipe: input.recipe, plan });
  for (const { stage, doc } of seeded) {
    await deps.store.insertDoc({ runId: run.id, stage: stage.key, kind: stage.docKind, doc, selected: null, approved: true, stale: false, flags: [], parentIds: [], producedBy: { runner: "human" } });
  }
  return run;
}

export function advance(runId: string, deps: EngineDeps): Promise<Run> {
  return locked(runId, deps, () => loop(runId, deps));
}

export async function regenerate(runId: string, stageKey: string, note: string | undefined, deps: EngineDeps): Promise<Run> {
  const known = await deps.store.getRun(runId);
  if (!known) throw new Error(`no run ${runId}`);
  if (!known.plan.stages.some((s) => s.key === stageKey)) throw new Error(`run has no stage "${stageKey}"`);
  return locked(runId, deps, async () => {
    const run = (await deps.store.getRun(runId))!;
    const stage = run.plan.stages.find((s) => s.key === stageKey);
    if (!stage) throw new Error(`run has no stage "${stageKey}"`);
    await deps.store.updateRun(runId, { stage: stageKey });
    await produceStage(run, stage, note, deps);
    return loop(runId, deps);
  });
}

async function current(runId: string, stageKey: string, deps: EngineDeps) {
  const run = await deps.store.getRun(runId);
  if (!run) throw new Error(`no run ${runId}`);
  const stage = run.plan.stages.find((s) => s.key === stageKey);
  if (!stage) throw new Error(`run has no stage "${stageKey}"`);
  if (run.status === "running") throw new Error("run is busy; try again when the current stage finishes");
  const d = await deps.store.currentDoc(runId, stageKey);
  return { run, stage, d };
}

/** Choosing a candidate is also approving it. */
export async function pick(runId: string, stageKey: string, index: number, deps: EngineDeps): Promise<void> {
  const { run, stage, d } = await current(runId, stageKey, deps);
  if (!stage.fanout || !d || d.doc === null) throw new Error(`stage "${stageKey}" has nothing to pick from`);
  if (!Number.isInteger(index) || index < 0 || index >= (d.doc as unknown[]).length) throw new Error(`no candidate ${index} in "${stageKey}"`);
  await deps.store.updateDoc(d.id, { selected: index, approved: true });
  await markStaleAfter(run, stageKey, deps.store);
}

export async function approve(runId: string, stageKey: string, deps: EngineDeps): Promise<void> {
  const { d } = await current(runId, stageKey, deps);
  if (!d || d.doc === null) throw new Error(`stage "${stageKey}" has no document to approve`);
  await deps.store.updateDoc(d.id, { approved: true });
}

/** A person's own version of a stage: validated, approved, and invalidates everything downstream. */
export async function edit(runId: string, stageKey: string, raw: unknown, deps: EngineDeps): Promise<void> {
  const { run, stage, d } = await current(runId, stageKey, deps);
  const ds = await docs(run, deps.store);
  const inputs = inputsFor(run, stage, ds);
  const r = validateDoc(stage.docKind, raw, inputs.byKind);
  if (!r.ok) throw new Error(`edit rejected: ${r.errors.join("; ")}`);
  await deps.store.insertDoc({
    runId, stage: stageKey, kind: stage.docKind,
    doc: stage.fanout ? [r.doc] : r.doc, selected: stage.fanout ? 0 : null,
    approved: true, stale: false, flags: r.flags, parentIds: inputs.parentIds ?? d?.parentIds ?? [],
    producedBy: { runner: "human" },
  });
  await markStaleAfter(run, stageKey, deps.store);
}

export async function stageView(runId: string, deps: EngineDeps) {
  const run = await deps.store.getRun(runId);
  if (!run) throw new Error(`no run ${runId}`);
  const ds = await docs(run, deps.store);
  return {
    run,
    stages: run.plan.stages.map((stage, i) => {
      const gate = effectiveGate(run, i, ds);
      return { stage, doc: ds[stage.key], gate, settled: settled(stage, ds[stage.key], gate) };
    }),
  };
}
