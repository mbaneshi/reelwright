import { afterAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, truncateSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  canonicalJson, conformance, contentAddressedJob, encodeDeliverable, failure, mediaKey, run, validateOutputs,
  type MediaFailure, type MediaSuccess, type OutputExpect,
} from "./index";

// Proof that the contract is runtime-neutral: a tiny producer built only from @reelwright/media and
// ffmpeg — no Blender — that must meet the same contract as the Blender templates. It stays in
// this test file: it adds no capability, only evidence (decision D1, issue #137).
const ROOT = mkdtempSync(join(tmpdir(), "mytodo-media-test-"));
afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

let ffmpegRuns = 0;
const ffmpegVersion = execFileSync("ffmpeg", ["-version"]).toString().match(/ffmpeg version (\S+)/)?.[1] ?? "?";

async function colourClip(params: { colour: string; seconds: number }): Promise<MediaSuccess | MediaFailure> {
  const t0 = Date.now();
  const template = "colour_clip";
  if (!/^[0-9A-F]{6}$/.test(params.colour)) return failure(template, "validate_params", "colour: a 6-digit hex colour");
  const key = mediaKey({ template, version: 1, params, runtime: ffmpegVersion });
  const dir = join(ROOT, template, key);
  const frames = params.seconds * 30;
  const expects: OutputExpect[] = [
    { role: "master", file: "master.mov", width: 320, height: 240, alpha: false, frames, fps: 30, background: { hex: params.colour, tolerance: 2 } },
    { role: "deliverable", file: "deliverable.mp4", width: 320, height: 240, alpha: false, frames, fps: 30, background: { hex: params.colour, tolerance: 8 } },
  ];
  return contentAddressedJob<MediaSuccess>({
    template, key, dir, lockStaleAfterS: 120,
    revalidate: () => validateOutputs(dir, expects),
    produce: async () => {
      ffmpegRuns++;
      const r = await run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `color=c=0x${params.colour}:s=320x240:r=30:d=${params.seconds}`,
        // convert with the BT.709 matrix the file is tagged with (ffmpeg's default is BT.601 —
        // the shared validation caught exactly that drift while this test was being written)
        "-vf", "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd,format=yuv444p12le",
        "-c:v", "prores_ks", "-profile:v", "4", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
        join(dir, "master.mov")], dir, 60_000);
      if (r.code !== 0) return failure(template, "crashed", r.stdout, { key, dir });
      const enc = await encodeDeliverable(join(dir, "master.mov"), join(dir, "deliverable.mp4"), dir);
      if (enc.code !== 0) return failure(template, "encode", enc.stdout, { key, dir });
      const { outputs, checks } = await validateOutputs(dir, expects);
      if (checks.some((c) => !c.ok)) return failure(template, "validate_output", JSON.stringify(checks.filter((c) => !c.ok)), { key, dir });
      return { ok: true, template, template_version: 1, key, cached: false, dir, outputs, runtime: `ffmpeg ${ffmpegVersion}`,
        params, inputs: {}, info: {}, checks, timings: { total: (Date.now() - t0) / 1000 } };
    },
  });
}

describe("contract primitives", () => {
  test("canonical JSON and keys ignore key order and undefined", () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 1, c: 2 }], z: undefined })).toBe('{"a":[2,{"c":2,"d":1}],"b":1}');
    expect(mediaKey({ a: 1, b: 2 })).toBe(mediaKey({ b: 2, a: 1 }));
    expect(mediaKey({ a: 1 })).not.toBe(mediaKey({ a: 2 }));
  });
  test("failures carry retryable by stage", () => {
    expect(failure("x", "timeout", "e").retryable).toBe(true);
    expect(failure("x", "validate_params", "e").retryable).toBe(false);
    expect(conformance(failure("x", "build", "e"))).toEqual([]); // producer-specific stages are allowed
  });
  test("conformance catches what it should", () => {
    const bad: any = { ok: true, template: "t", template_version: 1.5, key: "nothex", cached: false, dir: "/d", outputs: [],
      runtime: "", params: {}, inputs: { x: { sha256: "short", source: "/s" } }, info: {}, checks: [{ name: "c", ok: false }], timings: {} };
    const v = conformance(bad).join(" | ");
    for (const m of ["hex identity", "integer", "runtime", "at least one output", "all checks passing", "by its bytes", "total time"]) expect(v).toContain(m);
  });
});

describe("an ffmpeg-only producer meets the same contract as Blender", () => {
  test("success is conformant, validated on disk, colour within tolerance", async () => {
    const r = await colourClip({ colour: "1E2A44", seconds: 1 });
    if (!r.ok) throw new Error(`${r.stage}: ${r.error}`);
    expect(conformance(r)).toEqual([]);
    expect(r.runtime).toStartWith("ffmpeg ");
    expect(r.outputs.map((o) => [o.role, o.mime, o.frames])).toEqual([["master", "video/quicktime", 30], ["deliverable", "video/mp4", 30]]);
  });
  test("a repeat request is a cache hit — the runtime doesn't run", async () => {
    const a = await colourClip({ colour: "FF7A1A", seconds: 1 });
    const before = ffmpegRuns;
    const b = await colourClip({ colour: "FF7A1A", seconds: 1 });
    expect(b.ok && b.cached).toBe(true);
    expect(ffmpegRuns).toBe(before);
    expect(b.ok && a.ok && b.key === a.key).toBe(true);
  });
  test("damaged files are produced again, not returned", async () => {
    const a = await colourClip({ colour: "28C840", seconds: 1 });
    if (!a.ok) throw new Error(a.error);
    truncateSync(a.outputs[0].path, 500);
    const before = ffmpegRuns;
    const b = await colourClip({ colour: "28C840", seconds: 1 });
    expect(b.ok && !b.cached).toBe(true);
    expect(ffmpegRuns).toBe(before + 1);
  });
  test("refusals are conformant failures", async () => {
    const r = await colourClip({ colour: "orange", seconds: 1 });
    expect(r).toMatchObject({ ok: false, stage: "validate_params", retryable: false });
    expect(conformance(r)).toEqual([]);
  });
});
