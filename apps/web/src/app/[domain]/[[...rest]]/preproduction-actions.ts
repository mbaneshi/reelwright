"use server";

import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { ExecutionContext } from "@reelwright/db";
import { mintGrant } from "@reelwright/db/identity";
import { RlsStore, approve, edit, pick, seedStage, startRun, type Store } from "@reelwright/preproduction";
import { parseNewRunForm } from "./preproduction-forms";
import { requireExecutionContext } from "@/lib/auth/context";
import { engineError, fmt } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";

// P1.5 (#357): every action works through RlsStore(ctx) — withDb as app_rls, under RLS, attributed to
// the signed-in user. Another org's run is "no such run"; a viewer's pick/approve/edit is refused by
// the database. The worker spawned below runs as worker@system in the same org (P1.6).

// next dev runs with cwd = apps/web; the CLI lives in the workspace package.
const CLI = resolve(process.cwd(), "../../packages/preproduction/cli.ts");

// The worker acts as worker@system in the caller's org (P1.6, #366): --org comes from the verified
// context, never from request input. P2 (#369): it also gets a human grant, signed by web, naming the
// worker and bound to this run (MYTODO_GRANT, in the environment — never argv, so not visible in ps).
// The worker knows its own identity from its key file; web holds no service ids.
async function spawnCli(store: Store, ctx: ExecutionContext, args: string[], runId?: string) {
  let grant: string | undefined;
  try {
    grant = await mintGrant(ctx, "preproduction", runId);
  } catch (e) {
    console.warn(`[p2-shadow] NO-GRANT actor=user could not sign a grant for the worker: ${(e as Error).message}`);
  }
  const env = grant ? { ...process.env, MYTODO_GRANT: grant } : process.env;
  const child = spawn("bun", ["run", CLI, "--org", ctx.orgId, ...args], { detached: true, stdio: "ignore", env });
  child.on("error", (e) => {
    console.error(`[preproduction] could not start CLI: ${e.message}`);
    // Without this the run would sit "pending" forever; surface the failure so Retry appears.
    if (runId) store.updateRun(runId, { status: "failed", error: `could not start the pre-production worker: ${e.message}` }).catch((err) => console.error(`[preproduction] could not record spawn failure: ${(err as Error).message}`));
  });
  child.unref();
}

// Mark the run pending so the page's AutoRefresh polls until the CLI moves it on. Messages are in
// the UI language (#391); the cause from the database stays as it came.
async function queue(store: Store, runId: string): Promise<string | undefined> {
  const { t } = await getI18n();
  try {
    if (await store.tryQueue(runId)) return undefined;
    if (!(await store.getRun(runId))) return t.errors.noSuchRun;
    return t.errors.runBusy;
  } catch (e) {
    return /uuid/i.test((e as Error).message) ? t.errors.noSuchRun : fmt(t.errors.queueFailed, { msg: (e as Error).message });
  }
}

// The engine throws English messages; the ones a person can hit from the UI are mapped (#391).
async function localized(e: unknown): Promise<{ error: string }> {
  const { t } = await getI18n();
  return { error: engineError(t, (e as Error).message) };
}

export async function createRun(fd: FormData) {
  const ctx = await requireExecutionContext();
  const store = new RlsStore(ctx);
  const { recipe, idea, notes, gates } = parseNewRunForm(fd);
  // seedStage throws on an unknown recipe, so a forged form field can't start anything.
  const run = await startRun({ recipe, seed: { [seedStage(recipe)]: { text: idea, ...(notes ? { notes } : {}) } }, overrides: { gate: gates } }, { store });
  await spawnCli(store, ctx, ["advance", run.id], run.id);
  redirect(`/content/runs/${run.id}`);
}

export async function kickAdvance(runId: string): Promise<{ error?: string }> {
  const ctx = await requireExecutionContext();
  return advanceAs(new RlsStore(ctx), ctx, runId);
}

async function advanceAs(store: Store, ctx: ExecutionContext, runId: string): Promise<{ error?: string }> {
  const err = await queue(store, runId);
  if (err) return { error: err };
  await spawnCli(store, ctx, ["advance", runId], runId);
  revalidatePath(`/content/runs/${runId}`);
  return {};
}

// pick/approve/edit throw while the run is busy; surface that as a message, not an unhandled error.
export async function pickCandidate(runId: string, stage: string, index: number): Promise<{ error?: string }> {
  const ctx = await requireExecutionContext();
  const store = new RlsStore(ctx);
  try {
    await pick(runId, stage, index, { store });
  } catch (e) {
    return localized(e);
  }
  return advanceAs(store, ctx, runId);
}

export async function approveStage(runId: string, stage: string): Promise<{ error?: string }> {
  const ctx = await requireExecutionContext();
  const store = new RlsStore(ctx);
  try {
    await approve(runId, stage, { store });
  } catch (e) {
    return localized(e);
  }
  return advanceAs(store, ctx, runId);
}

export async function regenerateStage(runId: string, stage: string, note: string): Promise<{ error?: string }> {
  const ctx = await requireExecutionContext();
  const store = new RlsStore(ctx);
  const err = await queue(store, runId);
  if (err) return { error: err };
  await spawnCli(store, ctx, ["regenerate", runId, stage, ...(note.trim() ? [note.trim()] : [])], runId);
  revalidatePath(`/content/runs/${runId}`);
  return {};
}

export async function saveEdit(runId: string, stage: string, json: string): Promise<{ error?: string }> {
  const ctx = await requireExecutionContext();
  const store = new RlsStore(ctx);
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { error: (await getI18n()).t.errors.invalidJson };
  }
  try {
    await edit(runId, stage, raw, { store });
  } catch (e) {
    return localized(e);
  }
  return advanceAs(store, ctx, runId);
}
