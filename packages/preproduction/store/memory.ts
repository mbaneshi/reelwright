import type { NewDoc, Plan, Run, Store, StoredDoc } from "../types";

export class MemoryStore implements Store {
  runs = new Map<string, Run>();
  docs: (StoredDoc & { superseded: boolean })[] = [];
  private seq = 0;
  private id = () => `m${++this.seq}`;

  async createRun(r: { title: string; recipe: string; plan: Plan }): Promise<Run> {
    const now = new Date();
    const run: Run = { id: this.id(), title: r.title, recipe: r.recipe, plan: r.plan, stage: r.plan.stages[0]?.key ?? "done", status: "pending", error: null, createdAt: now, updatedAt: now };
    this.runs.set(run.id, run);
    return structuredClone(run);
  }

  async getRun(id: string) {
    const r = this.runs.get(id);
    return r && structuredClone(r);
  }

  async listRuns() {
    return [...this.runs.values()].sort((a, b) => +b.updatedAt - +a.updatedAt).map((r) => structuredClone(r));
  }

  async updateRun(id: string, patch: Partial<Pick<Run, "title" | "stage" | "status" | "error">>) {
    const r = this.runs.get(id);
    if (r) Object.assign(r, patch, { updatedAt: new Date() });
  }

  async tryLock(id: string) {
    const r = this.runs.get(id);
    if (!r || r.status === "running") return false;
    Object.assign(r, { status: "running", updatedAt: new Date() }); // as RlsStore.tryLock does
    return true;
  }

  async tryQueue(id: string) {
    const r = this.runs.get(id);
    if (!r || r.status === "running") return false;
    Object.assign(r, { status: "pending", error: null, updatedAt: new Date() });
    return true;
  }

  async failStaleRunning(cutoff: Date, error: string) {
    const ids: string[] = [];
    for (const r of this.runs.values()) {
      if (r.status === "running" && +r.updatedAt < +cutoff) {
        Object.assign(r, { status: "failed", error, updatedAt: new Date() });
        ids.push(r.id);
      }
    }
    return ids;
  }

  async failIfPending(id: string, error: string) {
    const r = this.runs.get(id);
    if (!r || r.status !== "pending") return false;
    Object.assign(r, { status: "failed", error, updatedAt: new Date() });
    return true;
  }

  async currentDoc(runId: string, stage: string) {
    const d = this.docs.filter((x) => x.runId === runId && x.stage === stage && !x.superseded).at(-1);
    if (!d) return undefined;
    const { superseded, ...rest } = d;
    return structuredClone(rest);
  }

  async insertDoc(d: NewDoc): Promise<StoredDoc> {
    const prev = this.docs.filter((x) => x.runId === d.runId && x.stage === d.stage);
    for (const p of prev) p.superseded = true;
    const doc = { ...structuredClone(d), id: this.id(), version: prev.length + 1, createdAt: new Date(), superseded: false };
    this.docs.push(doc);
    const { superseded, ...rest } = doc;
    return structuredClone(rest);
  }

  async updateDoc(id: string, patch: Partial<Pick<StoredDoc, "selected" | "approved" | "stale">>) {
    const d = this.docs.find((x) => x.id === id);
    if (d) Object.assign(d, patch);
  }
}
