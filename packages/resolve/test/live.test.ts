// Live tests against Resolve 21.1 Free through the bridge. Opt-in: RR_LIVE=1 bun test.
// They run only in the scratch project (rr-scratch-107) and tag each test with its risk class:
// [read-only] [reversible] [destructive] [studio-gated] [modal-hazard] [long-running] [unsupported].
import { beforeAll, describe, expect, test } from "bun:test";
import { bridgeStatus, rr } from "../bridge.ts";
import { FIXTURES } from "../scripts/fixtures.ts";
import { SCRATCH, cleanExports, probe } from "../scripts/lib.ts";

const LIVE = process.env.RR_LIVE === "1";
const LONG = process.env.RR_LONG === "1";

async function lua<T>(body: string, timeoutMs = 60_000): Promise<T> {
  const r = await rr<T>(body, timeoutMs);
  if (!r.ok) throw new Error(String(r.error));
  return r.result;
}

describe.skipIf(!LIVE)("live: Resolve 21.1 Free", () => {
  beforeAll(async () => {
    const s = await bridgeStatus();
    if (!s.alive) throw new Error(`bridge not alive: ${s.reason} ${s.detail ?? ""}`);
    const cur = await lua<string>("return rr.core.project():GetName()");
    if (cur !== SCRATCH) await lua(`return rr.project.load(${JSON.stringify(SCRATCH)}, { apply = true })`);
    cleanExports();
    for (const step of ["reset", "setup"]) {
      const r = await probe(step, {}, 120_000);
      if (!r.ok) throw new Error(`${step}: ${String(r.error)}`);
    }
  }, 180_000);

  test("[read-only] diagnostics.env reports Free 21.1 and the sandbox", async () => {
    const env = await lua<{ resolve: string; studio: boolean; sandbox: Record<string, string>; modules: string[] }>("return rr.diagnostics.env()");
    expect(env.resolve).toBe("21.1.0.17");
    expect(env.studio).toBe(false);
    expect(env.sandbox.require).toBe("nil");
    expect(env.sandbox.dofile).toBe("function");
    expect(env.modules).toContain("inspect");
  });

  test("[read-only] inspect.timeline sees the fixture edit", async () => {
    const t = await lua<{ name: string; width: string; height: string; tracks: { video: { items: unknown[] }[] } }>("return rr.inspect.timeline()");
    expect(t.name).toBe("probe-main");
    expect([t.width, t.height]).toEqual(["1080", "1920"]);
    expect(t.tracks.video[0]!.items.length).toBe(2);
  });

  test("[read-only] inspect.preflight returns findings without changing anything", async () => {
    const before = await lua<string>("return rr.core.timeline():GetCurrentTimecode()");
    const pf = await lua<{ findings: { kind: string }[] }>("return rr.inspect.preflight()");
    expect(pf.findings.some((f) => f.kind === "captions")).toBe(true);
    expect(await lua<string>("return rr.core.timeline():GetCurrentTimecode()")).toBe(before);
  });

  test("[reversible] mutate() without apply only plans", async () => {
    const r = await lua<{ applied: boolean; plan: unknown }>(`return rr.markers.add({ frame = 15, color = "Red", name = "plan-only" }, "timeline", { apply = false })`);
    expect(r.applied).toBe(false);
    expect(await lua<number>("return rr.core.count(rr.core.timeline():GetMarkers())")).toBe(0);
  });

  test("[reversible] markers: add (verified by re-read), then delete needs confirm", async () => {
    const add = await lua<{ verified: boolean }>(`return rr.markers.add({ frame = 15, color = "Red", name = "t", custom = "c1" })`);
    expect(add.verified).toBe(true);
    const refused = await lua<{ refused?: string }>(`return rr.markers.delete_at(15, "timeline", { apply = true })`);
    expect(refused.refused).toMatch(/confirm/);
    const del = await lua<{ verified: boolean }>(`return rr.markers.delete_at(15, "timeline", { apply = true, confirm = true })`);
    expect(del.verified).toBe(true);
  });

  test("[reversible] timeline.duplicate + items.set_properties + timeline.delete", async () => {
    const dup = await lua<{ verified: boolean }>(`return rr.timeline.duplicate("live-dup", { apply = true })`);
    expect(dup.verified).toBe(true);
    await lua(`return rr.timeline.select("live-dup")`);
    const props = await lua<{ verified: boolean; after: { ZoomX: number } }>(`return rr.items.set_properties({ track = "video", index = 1, item = 1 }, { ZoomX = 1.25, ZoomY = 1.25 }, { apply = true })`);
    expect(props.verified).toBe(true);
    const fades = await lua<{ verified: boolean }>(`return rr.items.fades({ track = "video", index = 1, item = 1 }, 6, 9, { apply = true })`);
    expect(fades.verified).toBe(true);
    await lua(`return rr.timeline.select("probe-main")`);
    const del = await lua<{ verified: boolean }>(`return rr.timeline.delete("live-dup", { apply = true, confirm = true })`);
    expect(del.verified).toBe(true);
  });

  test("[reversible] audio.normalize to the YouTube target changes clip gain", async () => {
    await lua(`return rr.timeline.duplicate("live-audio", { apply = true })`);
    await lua(`return rr.timeline.select("live-audio")`);
    const n = await lua<{ verified: boolean }>(`return rr.audio.normalize({ { index = 1, item = 1 } }, "YouTube", { apply = true })`);
    expect(n.verified).toBe(true);
    await lua(`return rr.timeline.select("probe-main")`);
    await lua(`return rr.timeline.delete("live-audio", { apply = true, confirm = true })`);
  });

  test("[reversible] fusion_comp.title_over wires TextPlus over the picture", async () => {
    await lua(`return rr.timeline.duplicate("live-fusion", { apply = true })`);
    await lua(`return rr.timeline.select("live-fusion")`);
    const t = await lua<{ verified: boolean; text: string }>(`local it = rr.items.get({ track = "video", index = 1, item = 1 }); return rr.fusion_comp.title_over(it, { text = "LIVE", size = 0.1, name = "LiveTitle" })`);
    expect(t.verified).toBe(true);
    expect(t.text).toBe("LIVE");
    await lua(`return rr.timeline.select("probe-main")`);
    await lua(`return rr.timeline.delete("live-fusion", { apply = true, confirm = true })`);
  });

  test("[reversible] timeline.export writes OTIO and it re-imports", async () => {
    const path = `${FIXTURES.exportDir}/live.otio`;
    const ex = await lua<{ verified: boolean }>(`return rr.timeline.export(${JSON.stringify(path)}, "otio")`);
    expect(ex.verified).toBe(true);
    const im = await lua<{ verified: boolean }>(`return rr.timeline.import(${JSON.stringify(path)}, "live-imported", { apply = true })`);
    expect(im.verified).toBe(true);
    await lua(`return rr.timeline.delete("live-imported", { apply = true, confirm = true })`);
  });

  test("[unsupported] media_pool import uses the working (deprecated) form; the canonical form returns nothing", async () => {
    const canonical = await lua<number>(`local got = rr.core.media_pool():ImportMedia({ { FilePath = ${JSON.stringify(FIXTURES.tone)} } }); return got and #got or 0`);
    expect(canonical).toBe(0);
    const r = await lua<{ verified: boolean }>(`return rr.media_pool.import({ ${JSON.stringify(FIXTURES.tone)} }, "live-import", { apply = true })`);
    expect(r.verified).toBe(true);
    await lua(`return rr.media_pool.delete_bin("live-import", { apply = true, confirm = true })`);
  });

  test("[modal-hazard] core refuses to touch UIManager", async () => {
    const r = await lua<{ ok: boolean; error: string }>(`return rr.core.call(fusion, "UIManager")`);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/forbidden/);
    expect(await lua<boolean>(`return rr.core.has(fusion, "UIManager")`)).toBe(false);
  });

  test("[studio-gated] Studio-only AI calls return false on Free (no modal)", async () => {
    const r = await lua<boolean>(`return rr.items.get({ track = "video", index = 1, item = 1 }):CreateMagicMask("F")`);
    expect(r).toBe(false);
  });

  test.skipIf(!LONG)("[long-running] render: queue, start, poll until the file exists", async () => {
    const q = await lua<{ verified: boolean; returned: string }>(
      `local t = rr.core.timeline(); return rr.render.queue("mp4", "H264", { SelectAllFrames = false, MarkIn = t:GetStartFrame(), MarkOut = t:GetStartFrame() + 29, TargetDir = ${JSON.stringify(FIXTURES.renderDir)}, CustomName = "live-render" }, { apply = true })`,
    );
    expect(q.verified).toBe(true);
    const id = q.returned;
    await lua(`return rr.render.start(${JSON.stringify(id)})`);
    let st: { status: { JobStatus?: string }; file_exists: boolean } = { status: {}, file_exists: false };
    for (let i = 0; i < 120 && st.status.JobStatus !== "Complete"; i++) {
      await Bun.sleep(500);
      st = await lua(`return rr.render.status(${JSON.stringify(id)})`);
    }
    expect(st.status.JobStatus).toBe("Complete");
    expect(st.file_exists).toBe(true);
    await lua(`return rr.render.clear({ apply = true, confirm = true })`);
  }, 120_000);
});
