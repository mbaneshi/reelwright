// Generates the scratch media every probe and live test imports: tiny synthetic clips, so nothing
// from the user's real footage is ever touched. Idempotent; writes outside git.
import { dataRoot as resolveDataRoot } from "@reelwright/media";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// Root per decision D5 / #27: one media root, configurable via MYTODO_DATA_ROOT; RR_FIXTURES overrides
// the whole path. Moved from ~/Movies/resolve-capability-fixtures (kept as a symlink: the scratch Resolve
// project references the clips by absolute path) in #142.
export const DATA_ROOT = resolveDataRoot();
export const FIXTURE_DIR = process.env.RR_FIXTURES ?? join(DATA_ROOT, "sessions", "2026-10-01-resolve-free-discovery");

export const FIXTURES = {
  clipA: join(FIXTURE_DIR, "clip-a-1080x1920-30p-6s.mov"),
  clipB: join(FIXTURE_DIR, "clip-b-1080x1920-30p-4s.mov"),
  /** Same length/fps as clipA, quarter size: a valid proxy for it. */
  clipAProxy: join(FIXTURE_DIR, "proxy", "clip-a-1080x1920-30p-6s.mov"),
  /** Byte-identical copy of clipA under another name: a valid ReplaceClip target. */
  clipACopy: join(FIXTURE_DIR, "clip-a-copy-1080x1920-30p-6s.mov"),
  tone: join(FIXTURE_DIR, "tone-1k-3s.wav"),
  still: join(FIXTURE_DIR, "still-1080x1920.png"),
  srt: join(FIXTURE_DIR, "subs.srt"),
  lut: join(FIXTURE_DIR, "identity-2pt.cube"),
  dctl: join(FIXTURE_DIR, "passthrough.dctl"),
  renderDir: join(FIXTURE_DIR, "renders"),
  exportDir: join(FIXTURE_DIR, "exports"),
} as const;

function ff(args: string[]): void {
  const p = Bun.spawnSync(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", ...args]);
  if (p.exitCode !== 0) throw new Error(`ffmpeg ${args.join(" ")}: ${p.stderr.toString()}`);
}

export function ensureFixtures(): typeof FIXTURES {
  mkdirSync(FIXTURE_DIR, { recursive: true });
  mkdirSync(FIXTURES.renderDir, { recursive: true });
  mkdirSync(FIXTURES.exportDir, { recursive: true });
  const enc = ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest"];
  if (!existsSync(FIXTURES.clipA))
    ff(["-f", "lavfi", "-i", "testsrc2=s=1080x1920:r=30:d=6", "-f", "lavfi", "-i", "sine=f=440:d=6", ...enc, FIXTURES.clipA]);
  if (!existsSync(FIXTURES.clipB))
    ff(["-f", "lavfi", "-i", "smptebars=s=1080x1920:r=30:d=4", "-f", "lavfi", "-i", "sine=f=880:d=4", ...enc, FIXTURES.clipB]);
  mkdirSync(join(FIXTURE_DIR, "proxy"), { recursive: true });
  if (!existsSync(FIXTURES.clipAProxy))
    ff(["-f", "lavfi", "-i", "testsrc2=s=540x960:r=30:d=6", "-f", "lavfi", "-i", "sine=f=440:d=6", ...enc, FIXTURES.clipAProxy]);
  if (!existsSync(FIXTURES.clipACopy)) copyFileSync(FIXTURES.clipA, FIXTURES.clipACopy);
  if (!existsSync(FIXTURES.tone)) ff(["-f", "lavfi", "-i", "sine=f=1000:d=3", FIXTURES.tone]);
  if (!existsSync(FIXTURES.still)) ff(["-f", "lavfi", "-i", "color=c=0x1f6feb:s=1080x1920", "-frames:v", "1", FIXTURES.still]);
  writeFileSync(FIXTURES.srt, "1\n00:00:00,000 --> 00:00:02,000\nhello from #107\n\n2\n00:00:02,500 --> 00:00:04,000\nsecond line\n");
  writeFileSync(
    FIXTURES.lut,
    'TITLE "identity"\nLUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1\n',
  );
  writeFileSync(
    FIXTURES.dctl,
    "__DEVICE__ float3 transform(int p_Width, int p_Height, int p_X, int p_Y, float p_R, float p_G, float p_B)\n{\n    return make_float3(p_R, p_G, p_B);\n}\n",
  );
  return FIXTURES;
}

if (import.meta.main) console.log(ensureFixtures());
