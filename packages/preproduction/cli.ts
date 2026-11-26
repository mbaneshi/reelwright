import { rwEnv } from "@reelwright/media";
import { asService, servicePrincipalId } from "@reelwright/db/identity";
const USAGE =
  "usage: cli.ts start [--recipe <name>] <idea…> [--notes <text…>] | advance <runId> [--force] | regenerate <runId> <stage> [note…]" +
  " | pick <runId> <stage> <index> | approve <runId> <stage> | show <runId> <stage> | export <runId> | status <runId> | sweep";

/**
 * The worker's identity (P1.6, #366; P2 #369): worker@system acting in one org, under RLS. The org
 * comes from `--org` (passed by whoever queued the run — the web action or eve tool) or, for a hand-run
 * CLI, from MYTODO_ORG_ID. The principal is MYTODO_WORKER_PRINCIPAL_ID if set, else the worker's own key
 * file (`just keys`) — so a worker spawned by web, which holds no service ids, still knows who it is.
 * The context carries a credential signed with the worker's key, and the human grant (MYTODO_GRANT)
 * when web authorized this run for a person.
 */
export function workerContext(org: string | undefined, cmd: string, runId?: string, env: Record<string, string | undefined> = process.env) {
  const orgId = org ?? rwEnv("ORG_ID", env);
  const userId = servicePrincipalId("worker:preproduction", env.MYTODO_WORKER_PRINCIPAL_ID);
  if (!orgId || !userId) throw new Error("the pre-production worker has no identity: set REELWRIGHT_ORG_ID (or pass --org), and run `just keys` (or set MYTODO_WORKER_PRINCIPAL_ID)");
  const ctx = { orgId, userId, actor: "worker:preproduction", role: "member", source: "worker", requestId: `cli:${cmd}${runId ? `:${runId}` : ""}` } as const;
  return asService(ctx, "worker:preproduction", env.MYTODO_GRANT || undefined);
}

/** Strips a leading `--org <uuid>` (the spawner's org) from argv. */
export function splitOrg(argv: string[]): { org?: string; rest: string[] } {
  if (argv[0] !== "--org") return { rest: argv };
  if (!/^[0-9a-f-]{36}$/i.test(argv[1] ?? "")) throw new Error("--org needs an org id");
  return { org: argv[1], rest: argv.slice(2) };
}

export function parseCli(argv: string[]) {
  const [cmd, ...rest] = argv;
  if (cmd === "sweep" && rest.length === 0) return { cmd } as const;
  if (cmd === "start" && rest.length) {
    // `--recipe <name>` (default instagram_set) picks the recipe; it must lead the idea.
    const recipe = rest[0] === "--recipe" ? rest[1] : "instagram_set";
    const words = rest[0] === "--recipe" ? rest.slice(2) : rest;
    const at = words.indexOf("--notes");
    const idea = (at < 0 ? words : words.slice(0, at)).join(" ");
    const notes = at < 0 ? "" : words.slice(at + 1).join(" ");
    if (recipe && idea) return { cmd, recipe, idea, ...(notes ? { notes } : {}) } as const;
  }
  if (cmd === "advance" && rest[0]) return { cmd, runId: rest[0], force: rest.includes("--force") } as const;
  if (cmd === "regenerate" && rest[0] && rest[1]) {
    const note = rest.slice(2).join(" ");
    return { cmd, runId: rest[0], stage: rest[1], ...(note ? { note } : {}) } as const;
  }
  if (cmd === "pick" && rest[0] && rest[1] && /^\d+$/.test(rest[2] ?? "")) {
    return { cmd, runId: rest[0], stage: rest[1], index: Number(rest[2]) } as const;
  }
  if ((cmd === "approve" || cmd === "show") && rest[0] && rest[1]) return { cmd, runId: rest[0], stage: rest[1] } as const;
  if ((cmd === "status" || cmd === "export") && rest[0]) return { cmd, runId: rest[0] } as const;
  throw new Error(USAGE);
}

if (import.meta.main) {
  let args: ReturnType<typeof parseCli>;
  let org: string | undefined;
  try {
    const split = splitOrg(process.argv.slice(2));
    org = split.org;
    args = parseCli(split.rest);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(2);
  }
  const runId = "runId" in args ? args.runId : undefined;
  try {
    const { RlsStore, advance, approve, pick, regenerate, seedStage, stageView, startRun } = await import("./index");
    const store = new RlsStore(workerContext(org, args.cmd, runId));
    const deps = { store };
    // #296: every CLI start first recovers runs a dead process left `running` (best effort: a sweep
    // failure must never block the command itself).
    const { sweepStaleRuns } = await import("./sweep");
    const swept = await sweepStaleRuns(store).catch((e) => { console.error(`sweep skipped: ${(e as Error).message}`); return [] as string[]; });
    if (swept.length) console.error(`marked ${swept.length} interrupted run(s) failed: ${swept.join(", ")}`);
    if (args.cmd === "sweep") {
      console.log(swept.length ? `swept ${swept.length}: ${swept.join(", ")}` : "nothing to sweep");
    } else if (args.cmd === "start") {
      const idea = { text: args.idea, ...("notes" in args && args.notes ? { notes: args.notes } : {}) };
      // seedStage throws on an unknown recipe, before anything is written.
      const run = await startRun({ recipe: args.recipe, seed: { [seedStage(args.recipe)]: idea } }, deps);
      console.log(run.id);
    } else if (args.cmd === "advance") {
      // --force recovers a run left "running" by a crashed process
      if (args.force) {
        if (!(await store.getRun(args.runId))) throw new Error(`no run ${args.runId}`);
        await store.updateRun(args.runId, { status: "pending" });
      }
      const r = await advance(args.runId, deps);
      console.log(`${r.stage} ${r.status}${r.error ? `: ${r.error}` : ""}`);
    } else if (args.cmd === "regenerate") {
      const r = await regenerate(args.runId, args.stage, args.note, deps);
      console.log(`${r.stage} ${r.status}${r.error ? `: ${r.error}` : ""}`);
    } else if (args.cmd === "pick" || args.cmd === "approve") {
      // A human decision at a gate, then continue the run to its next gate.
      if (args.cmd === "pick") await pick(args.runId, args.stage, args.index, deps);
      else await approve(args.runId, args.stage, deps);
      const r = await advance(args.runId, deps);
      console.log(`${r.stage} ${r.status}${r.error ? `: ${r.error}` : ""}`);
    } else if (args.cmd === "show") {
      const d = await store.currentDoc(args.runId, args.stage);
      if (!d) throw new Error(`stage "${args.stage}" has no document yet`);
      console.log(JSON.stringify({ version: d.version, selected: d.selected, approved: d.approved, stale: d.stale, flags: d.flags, doc: d.doc }, null, 2));
    } else if (args.cmd === "export") {
      const { renderRunMarkdown } = await import("./export");
      const v = await stageView(args.runId, deps);
      console.log(renderRunMarkdown({
        run: v.run,
        stages: v.stages.map((s) => ({ key: s.stage.key, fanout: Boolean(s.stage.fanout), doc: s.doc && { doc: s.doc.doc, selected: s.doc.selected, version: s.doc.version } })),
      }));
    } else {
      const v = await stageView(args.runId, deps);
      console.log(`${v.run.title} — ${v.run.stage} ${v.run.status}`);
      for (const s of v.stages) console.log(`  ${s.settled ? "✓" : "·"} ${s.stage.key} (${s.gate})${s.doc?.stale ? " stale" : ""}`);
    }
  } catch (e) {
    console.error(`error: ${(e as Error).message}`);
    process.exitCode = 1;
    // Best effort: a crash before the lock must not leave the run "pending" forever — but only a run
    // that is still pending is marked failed, so a typo can never clobber a healthy or running run (#160).
    if (runId && args.cmd !== "status" && args.cmd !== "show" && args.cmd !== "export") {
      try {
        const { RlsStore } = await import("./index");
        await new RlsStore(workerContext(org, args.cmd, runId)).failIfPending(runId, (e as Error).message);
      } catch {}
    }
  } finally {
    try {
      const { endWithDb } = await import("@reelwright/db");
      await endWithDb();
    } catch {}
  }
}
