import { afterAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { conformance } from "@reelwright/media";
import { coverSize, findPhotocraft, polishImage, PRESETS } from "./photocraft";

// PhotoCraft polish producer (#364). Unit tests run everywhere; the render tests need the
// PhotoCraft CLI (MYTODO_PHOTOCRAFT_BIN or ~/cod/ship/photocraft/target/release/photocraft-cli)
// and skip with a reason without it (CI has none).
const ROOT = mkdtempSync(join(tmpdir(), "mytodo-photocraft-test-"));
const MEDIA = join(ROOT, "media");
mkdirSync(MEDIA);
process.env.MYTODO_PHOTOCRAFT_DIR = join(ROOT, "renders");
process.env.MYTODO_PHOTOCRAFT_INPUT_ROOTS = MEDIA;
afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

const ff = (...a: string[]) => execFileSync("ffmpeg", ["-v", "error", "-y", ...a]);
// A generated still is 1536×1024 (gpt-image landscape): testsrc2 for detail, a flat colour for edges,
// and muted colours for the grade (vibrance lifts muted colours; testsrc2's are already at full).
const STILL = join(MEDIA, "still.png");
const FLAT = join(MEDIA, "flat.png");
const MUTED = join(MEDIA, "muted.png");
ff("-f", "lavfi", "-i", "testsrc2=s=1536x1024", "-frames:v", "1", STILL);
ff("-f", "lavfi", "-i", "color=c=0x3A6EA5:s=1536x1024", "-frames:v", "1", FLAT);
ff("-i", STILL, "-vf", "eq=saturation=0.25", MUTED);

/** RGB bytes of a decoded image. */
const rgb = (path: string) => execFileSync("ffmpeg", ["-v", "error", "-i", path, "-pix_fmt", "rgb24", "-f", "rawvideo", "-"], { maxBuffer: 64 << 20 });

describe("validate_params", () => {
  test("refuses a preset that isn't checked in", async () => {
    const r = await polishImage({ image: STILL, preset: "poster-a0" as any });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.stage).toBe("validate_params");
    expect(r.error).toContain("preset");
    expect(conformance(r)).toEqual([]);
  });

  test("refuses an image outside the input roots", async () => {
    const r = await polishImage({ image: "/etc/hosts", preset: "square" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.stage).toBe("validate_params");
      expect(conformance(r)).toEqual([]);
    }
  });

  test("refuses a file that isn't an image", async () => {
    const txt = join(MEDIA, "notes.png");
    writeFileSync(txt, "not an image");
    const r = await polishImage({ image: txt, preset: "square" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.stage).toBe("validate_params");
  });

  test("refuses an image that would have to be enlarged more than 2×", async () => {
    const tiny = join(MEDIA, "tiny.png");
    ff("-f", "lavfi", "-i", "testsrc2=s=320x240", "-frames:v", "1", tiny);
    const r = await polishImage({ image: tiny, preset: "story" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.stage).toBe("validate_params");
      expect(r.error).toContain("320×240");
    }
  });
});

test("setup failure when the PhotoCraft CLI is missing", async () => {
  const prev = process.env.MYTODO_PHOTOCRAFT_BIN;
  process.env.MYTODO_PHOTOCRAFT_BIN = join(ROOT, "no-such-photocraft-cli");
  try {
    const r = await polishImage({ image: STILL, preset: "square" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.stage).toBe("setup");
      expect(conformance(r)).toEqual([]);
    }
  } finally {
    if (prev === undefined) delete process.env.MYTODO_PHOTOCRAFT_BIN;
    else process.env.MYTODO_PHOTOCRAFT_BIN = prev;
  }
});

test("coverSize: the smallest scale that fills the frame, aspect kept", () => {
  expect(coverSize(1536, 1024, 1080, 1350)).toEqual([2025, 1350]); // the spike's numbers
  expect(coverSize(1024, 1536, 1080, 1920)).toEqual([1280, 1920]);
  expect(coverSize(1920, 1080, 1280, 720)).toEqual([1280, 720]);
  expect(coverSize(1536, 1024, 1080, 1080)).toEqual([1620, 1080]);
});

test("presets: grade only, from the allow-list, flattened last; geometry belongs to ffmpeg", () => {
  expect(Object.keys(PRESETS).sort()).toEqual(["ig-portrait", "square", "story", "thumb-16x9"]);
  for (const [name, p] of Object.entries(PRESETS)) {
    const ids = p.actions.map((a) => a.command);
    // PhotoCraft's image.imageSize leaves light, half-transparent edge rows (#364): never resample in PhotoCraft.
    expect(ids.filter((id) => id.startsWith("image.imageSize") || id.startsWith("image.canvasSize"))).toEqual([]);
    expect(ids.at(-1), name).toBe("layer.flattenImage");
  }
});

const bin = findPhotocraft();
describe.skipIf(!bin)(`renders with PhotoCraft (${bin ?? "not found: build ~/cod/ship/photocraft"})`, () => {
  let first: Awaited<ReturnType<typeof polishImage>>;

  test("ig-portrait: conformant, exact size, opaque", async () => {
    first = await polishImage({ image: STILL, preset: "ig-portrait" });
    if (!first.ok) throw new Error(`${first.stage}: ${first.error}\n${first.log_tail ?? ""}`);
    expect(conformance(first)).toEqual([]);
    const img = first.outputs.find((o) => o.role === "deliverable")!;
    expect([img.width, img.height, img.mime]).toEqual([1080, 1350, "image/png"]);
    expect(first.runtime).toMatch(/^photocraft-cli \S+ \(bin [0-9a-f]{12}\) \+ ffmpeg \S+$/);
    const pix = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=pix_fmt", "-of", "csv=p=0", img.path]).toString().trim();
    expect(pix).toBe("rgb24");
  }, 60_000);

  test("the edges are as clean as the middle (no resample halo)", async () => {
    for (const preset of ["ig-portrait", "thumb-16x9"] as const) {
      const r = await polishImage({ image: FLAT, preset });
      if (!r.ok) throw new Error(`${r.stage}: ${r.error}`);
      const { width: W, height: H, path } = r.outputs[0];
      const b = rgb(path);
      const px = (x: number, y: number) => [...b.subarray((y * W + x) * 3, (y * W + x) * 3 + 3)];
      const centre = px(W >> 1, H >> 1);
      const edges = [0, 1, 2, H - 3, H - 2, H - 1].map((y) => px(W >> 1, y))
        .concat([0, 1, 2, W - 3, W - 2, W - 1].map((x) => px(x, H >> 1)));
      for (const e of edges) for (let c = 0; c < 3; c++) expect(Math.abs(e[c] - centre[c]), `${preset} ${e} vs ${centre}`).toBeLessThanOrEqual(1);
    }
  }, 60_000);

  test("the grade is applied: more saturated than a plain cover crop", async () => {
    const graded = await polishImage({ image: MUTED, preset: "ig-portrait" });
    if (!graded.ok) throw new Error(`${graded.stage}: ${graded.error}`);
    const sat = (path: string) => Number(execFileSync("ffmpeg", ["-v", "error", "-i", path, "-vf",
      "signalstats,metadata=print:key=lavfi.signalstats.SATAVG:file=-", "-f", "null", "-"])
      .toString().match(/SATAVG=([\d.]+)/)![1]);
    const plain = join(ROOT, "plain.png");
    ff("-i", MUTED, "-vf", "scale=2025:1350:flags=lanczos,crop=1080:1350", plain);
    expect(sat(graded.outputs[0].path)).toBeGreaterThan(sat(plain) + 0.5);
  }, 60_000);

  test("a repeat is a cache hit; a forced re-run is byte-identical", async () => {
    if (!first?.ok) throw new Error("needs the first render");
    const again = await polishImage({ image: STILL, preset: "ig-portrait" });
    expect(again.ok && again.cached).toBe(true);
    const bytes = readFileSync(first.outputs[0].path);
    const forced = await polishImage({ image: STILL, preset: "ig-portrait" }, { force: true });
    expect(forced.ok && !forced.cached).toBe(true);
    expect(forced.ok && readFileSync(forced.outputs[0].path).equals(bytes)).toBe(true);
  }, 60_000);
});
