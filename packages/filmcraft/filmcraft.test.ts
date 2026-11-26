import { afterAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { conformance } from "@reelwright/media";
import { buildOtio, buildScript, findFilmcraft, finishEdit, preparedSize } from "./filmcraft";

// FilmCraft finishing producer (#362). Unit tests run everywhere; the render tests need the
// FilmCraft CLI (MYTODO_FILMCRAFT_BIN or ~/cod/ship/filmcraft/target/release/filmcraft-cli) and
// skip with a reason without it (CI has none).
const ROOT = mkdtempSync(join(tmpdir(), "mytodo-filmcraft-test-"));
const MEDIA = join(ROOT, "media");
mkdirSync(MEDIA);
process.env.MYTODO_FILMCRAFT_DIR = join(ROOT, "renders");
process.env.MYTODO_FILMCRAFT_INPUT_ROOTS = MEDIA;
afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

const ff = (...a: string[]) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a]);
const A = join(MEDIA, "a.mp4");
const B = join(MEDIA, "b.mp4");
ff("-f", "lavfi", "-i", "testsrc2=s=1920x1080:r=30:d=4", "-c:v", "libx264", "-pix_fmt", "yuv420p", A);
ff("-f", "lavfi", "-i", "smptehdbars=s=1920x1080:r=30:d=3", "-c:v", "libx264", "-pix_fmt", "yuv420p", B);

const job = {
  clips: [{ media: A, in_s: 1, out_s: 3 }, { media: B, in_s: 0, out_s: 2 }],
  steps: [
    { op: "trim" as const, clip: 0, edge: "out" as const, frames: 15 },
    { op: "grade" as const, clip: 1, saturation: 0 },
  ],
};

describe("validate_params", () => {
  test("refuses a step that names a clip that isn't there", async () => {
    const r = await finishEdit({ ...job, steps: [{ op: "grade", clip: 5, saturation: 0 }] });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.stage).toBe("validate_params");
    expect(r.error).toContain("clip 5");
    expect(conformance(r)).toEqual([]);
  });

  test("refuses an op outside the allow-list", async () => {
    const r = await finishEdit({ ...job, steps: [{ op: "script", code: "rm -rf" } as any] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.stage).toBe("validate_params");
  });

  test("refuses clips whose prepared sizes differ", async () => {
    const small = join(MEDIA, "small.mp4");
    ff("-f", "lavfi", "-i", "testsrc2=s=1280x720:r=30:d=1", "-c:v", "libx264", "-pix_fmt", "yuv420p", small);
    const r = await finishEdit({ clips: [{ media: A, in_s: 0, out_s: 1 }, { media: small, in_s: 0, out_s: 1 }] });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.stage).toBe("validate_params");
      expect(r.error).toContain("1280×720");
    }
  });

  test("refuses media outside the input roots", async () => {
    const r = await finishEdit({ ...job, clips: [{ media: "/etc/hosts", in_s: 0, out_s: 1 }], steps: [] });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.stage).toBe("validate_params");
      expect(conformance(r)).toEqual([]);
    }
  });
});

test("setup failure when the FilmCraft CLI is missing", async () => {
  const prev = process.env.MYTODO_FILMCRAFT_BIN;
  process.env.MYTODO_FILMCRAFT_BIN = join(ROOT, "no-such-filmcraft-cli");
  try {
    const r = await finishEdit(job);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.stage).toBe("setup");
      expect(conformance(r)).toEqual([]);
    }
  } finally {
    if (prev === undefined) delete process.env.MYTODO_FILMCRAFT_BIN;
    else process.env.MYTODO_FILMCRAFT_BIN = prev;
  }
});

test("preparedSize follows prepareVideo: long side at most 1920, aspect kept, even", () => {
  expect(preparedSize(1280, 720)).toEqual([1280, 720]);
  expect(preparedSize(3840, 2160)).toEqual([1920, 1080]);
  expect(preparedSize(2160, 3840)).toEqual([1080, 1920]);
  expect(preparedSize(2560, 1440)).toEqual([1920, 1080]);
});

test("buildOtio: one video track, whole prepared clips, frame-exact ranges", () => {
  const otio = buildOtio("job", [{ path: "/x/c0.mp4", frames: 60 }, { path: "/x/c1.mp4", frames: 45 }], 30);
  expect(otio.OTIO_SCHEMA).toBe("Timeline.1");
  const track = otio.tracks.children[0];
  expect(track.kind).toBe("Video");
  expect(track.children.map((c: any) => c.source_range.duration.value)).toEqual([60, 45]);
  expect(track.children.map((c: any) => c.source_range.start_time.value)).toEqual([0, 0]);
  expect(track.children[1].media_references.DEFAULT_MEDIA.target_url).toBe("file:///x/c1.mp4");
});

test("buildScript: trims remove frames from the named edge (ripple), grades go through lumetri", () => {
  const lines = buildScript({
    otio: "/j/timeline.otio", out: "/j/video.mp4", otioOut: "/j/edit.otio", clipIds: [5, 6], size: [1280, 720],
    steps: [
      { op: "trim", clip: 0, edge: "out", frames: 15 },
      { op: "trim", clip: 1, edge: "in", frames: 4 },
      { op: "grade", clip: 1, saturation: 0, contrast: 10 },
    ],
  }).trim().split("\n").map((l) => JSON.parse(l));
  expect(lines.map((l) => l.id)).toEqual([
    "file.import", "sequence.open", "sequence.settings",
    "timeline.trim", "timeline.trim",
    "effects.apply", "effects.setParam", "effects.setParam",
    "sequence.inspect", "file.exportMedia", "file.exportOtio",
  ]);
  // OTIO import makes a 1920×1080 sequence whatever the media is; the job sets it to the clips' size
  expect(lines[2].params).toEqual({ width: 1280, height: 720, fps: 30 });
  expect(lines[3].params).toEqual({ clip: 5, edge: "out", mode: "ripple", deltaFrames: -15 });
  expect(lines[4].params).toEqual({ clip: 6, edge: "in", mode: "ripple", deltaFrames: 4 });
  expect(lines[5].params).toEqual({ clips: [6], effect: "lumetri" });
  expect(lines.slice(6, 8).map((l) => [l.params.param, l.params.value])).toEqual([["contrast", 10], ["saturation", 0]]);
  expect(lines[9].params).toMatchObject({ path: "/j/video.mp4", wait: true, format: "h264" });
});

const bin = findFilmcraft();
describe.skipIf(!bin)(`renders with FilmCraft (${bin ?? "not found: build ~/cod/ship/filmcraft"})`, () => {
  let first: Awaited<ReturnType<typeof finishEdit>>;

  test("a trimmed, graded edit: conformant, frame-exact, OTIO out", async () => {
    first = await finishEdit(job);
    if (!first.ok) throw new Error(`${first.stage}: ${first.error}\n${first.log_tail ?? ""}`);
    expect(conformance(first)).toEqual([]);
    const video = first.outputs.find((o) => o.role === "deliverable")!;
    // 60 + 60 frames prepared, minus the 15-frame trim on clip 0
    expect([video.width, video.height, video.fps, video.frames]).toEqual([1920, 1080, 30, 105]);
    expect(first.runtime).toMatch(/^filmcraft-cli \S+ \(bin [0-9a-f]{12}\)/);
    const otio = JSON.parse(readFileSync(first.info.timeline_otio as string, "utf8"));
    const durations = otio.tracks.children.find((t: any) => t.kind === "Video").children
      .filter((c: any) => c.OTIO_SCHEMA.startsWith("Clip")).map((c: any) => c.source_range.duration.value);
    expect(durations).toEqual([45, 60]);
  }, 120_000);

  test("the grade lands on clip 1 only", () => {
    if (!first?.ok) throw new Error("needs the first render");
    const sat = (t: number) => Number(execFileSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", first.ok ? first.outputs[0].path : "",
      "-frames:v", "1", "-vf", "signalstats,metadata=print:key=lavfi.signalstats.SATAVG:file=-", "-f", "null", "-"])
      .toString().match(/SATAVG=([\d.]+)/)![1]);
    expect(sat(0.5)).toBeGreaterThan(10);
    expect(sat(3)).toBeLessThan(1);
  });

  test("a repeat is a cache hit; a forced re-run is byte-identical", async () => {
    if (!first?.ok) throw new Error("needs the first render");
    const again = await finishEdit(job);
    expect(again.ok && again.cached).toBe(true);
    const bytes = readFileSync(first.outputs[0].path);
    const forced = await finishEdit(job, { force: true });
    expect(forced.ok && !forced.cached).toBe(true);
    expect(forced.ok && readFileSync(forced.outputs[0].path).equals(bytes)).toBe(true);
    expect(existsSync(join(first.dir, "result.json"))).toBe(true);
  }, 180_000);
});
