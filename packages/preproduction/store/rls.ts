import { contentAssets, runs, withDb, writeStatus, type ExecutionContext, type Tx } from "@reelwright/db";
import { and, desc, eq, lt, ne, sql } from "drizzle-orm";
import type { NewDoc, Plan, Run, Store, StoredDoc } from "../types";

// RlsStore — the pre-production store on the enforced boundary (P1.5, #357; the only store since P1.6,
// #366, which deleted the BYPASSRLS DbStore).
// Every read and write runs through withDb(ctx): as app_rls, under RLS, for ctx's user and org.
// There is no org constant and no org filter in the queries — RLS supplies both, so a run or document
// of another org is simply not there (getRun/currentDoc return undefined, updates touch 0 rows), and
// a viewer's writes are refused by the database. Writes are attributed to the caller
// (created_by / actor; runs also initiated_by).
//
// Used by the web dashboard (the signed-in user), eve's tools (eve@system) and the worker CLI
// (worker@system, in the org of whoever queued the run).

type Payload = Omit<StoredDoc, "id" | "kind" | "createdAt"> & { status: string };

const toRun = (r: typeof runs.$inferSelect): Run => ({
  id: r.id, title: r.title, recipe: r.recipe, plan: r.plan as Plan, stage: r.stage,
  status: r.status as Run["status"], error: r.error, createdAt: r.createdAt, updatedAt: r.updatedAt,
});

const toDoc = (r: typeof contentAssets.$inferSelect): StoredDoc => {
  const p = r.payload as Payload;
  return {
    id: r.id, runId: p.runId, stage: p.stage, kind: r.assetType, version: p.version, doc: p.doc,
    selected: p.selected ?? null, approved: Boolean(p.approved), stale: Boolean(p.stale), flags: p.flags ?? [],
    parentIds: p.parentIds ?? [], producedBy: p.producedBy, createdAt: r.createdAt,
  };
};

const notSuperseded = sql`coalesce(${contentAssets.payload}->>'status', 'ok') <> 'superseded'`;
const isCurrent = sql`coalesce(${contentAssets.payload}->>'status', 'ok') not in ('superseded', 'defective')`;
const ofStage = (runId: string, stage: string) =>
  and(sql`${contentAssets.payload}->>'runId' = ${runId}`, sql`${contentAssets.payload}->>'stage' = ${stage}`);
// Ids reach SQL as uuid; a malformed one would raise — treat it as "not found", like a missing row.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class RlsStore implements Store {
  constructor(private readonly ctx: ExecutionContext) {}

  private run<T>(fn: (tx: Tx) => Promise<T>) {
    return withDb(this.ctx, fn);
  }

  async createRun(r: { title: string; recipe: string; plan: Plan }): Promise<Run> {
    const c = this.ctx;
    const [row] = await this.run((tx) => tx.insert(runs).values({
      orgId: c.orgId, title: r.title, recipe: r.recipe, plan: r.plan, stage: r.plan.stages[0]?.key ?? "done", status: "pending",
      createdBy: c.userId, initiatedBy: c.userId, actor: c.actor,
    }).returning());
    return toRun(row!);
  }

  async getRun(id: string) {
    if (!UUID.test(id)) return undefined;
    const [row] = await this.run((tx) => tx.select().from(runs).where(eq(runs.id, id)));
    return row && toRun(row);
  }

  async listRuns() {
    return (await this.run((tx) => tx.select().from(runs).orderBy(desc(runs.updatedAt)))).map(toRun);
  }

  async updateRun(id: string, patch: Partial<Pick<Run, "title" | "stage" | "status" | "error">>) {
    if (!UUID.test(id)) return;
    await this.run((tx) => tx.update(runs).set({ ...patch, updatedAt: new Date() }).where(eq(runs.id, id)));
  }

  async tryLock(id: string) {
    if (!UUID.test(id)) return false;
    const rows = await this.run((tx) => tx.update(runs).set({ status: "running", updatedAt: new Date() })
      .where(and(eq(runs.id, id), ne(runs.status, "running"))).returning({ id: runs.id }));
    return rows.length === 1;
  }

  async tryQueue(id: string) {
    if (!UUID.test(id)) return false;
    const rows = await this.run((tx) => tx.update(runs).set({ status: "pending", error: null, updatedAt: new Date() })
      .where(and(eq(runs.id, id), ne(runs.status, "running"))).returning({ id: runs.id }));
    return rows.length === 1;
  }

  async failIfPending(id: string, error: string) {
    if (!UUID.test(id)) return false;
    const rows = await this.run((tx) => tx.update(runs).set({ status: "failed", error, updatedAt: new Date() })
      .where(and(eq(runs.id, id), eq(runs.status, "pending"))).returning({ id: runs.id }));
    return rows.length === 1;
  }

  async failStaleRunning(cutoff: Date, error: string) {
    const rows = await this.run((tx) => tx.update(runs).set({ status: "failed", error, updatedAt: new Date() })
      .where(and(eq(runs.status, "running"), lt(runs.updatedAt, cutoff))).returning({ id: runs.id }));
    return rows.map((r) => r.id);
  }

  async currentDoc(runId: string, stage: string) {
    if (!UUID.test(runId)) return undefined;
    const [row] = await this.run((tx) => tx.select().from(contentAssets)
      .where(and(ofStage(runId, stage), isCurrent))
      .orderBy(desc(sql`(${contentAssets.payload}->>'version')::int`)).limit(1));
    return row && toDoc(row);
  }

  async insertDoc(d: NewDoc): Promise<StoredDoc> {
    const c = this.ctx;
    return this.run(async (tx) => {
      const [prev] = await tx.select().from(contentAssets)
        .where(ofStage(d.runId, d.stage))
        .orderBy(desc(sql`(${contentAssets.payload}->>'version')::int`)).limit(1);
      await tx.update(contentAssets)
        .set({ payload: sql`${contentAssets.payload} || '{"status":"superseded"}'::jsonb` })
        .where(and(ofStage(d.runId, d.stage), notSuperseded));
      const version = prev ? (prev.payload as Payload).version + 1 : 1;
      const { kind, ...rest } = d;
      const [row] = await tx.insert(contentAssets).values({
        orgId: c.orgId, assetType: kind, payload: { ...rest, version, status: writeStatus() },
        createdBy: c.userId, actor: c.actor,
      }).returning();
      return toDoc(row!);
    });
  }

  async updateDoc(id: string, patch: Partial<Pick<StoredDoc, "selected" | "approved" | "stale">>) {
    if (!UUID.test(id)) return;
    await this.run((tx) => tx.update(contentAssets)
      .set({ payload: sql`${contentAssets.payload} || ${JSON.stringify(patch)}::jsonb` })
      .where(eq(contentAssets.id, id)));
  }
}
