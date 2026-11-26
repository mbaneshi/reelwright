import { defineTool } from "eve/tools";
import { dataRoot as resolveDataRoot, rwEnv } from "@reelwright/media";
import { z } from "zod";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { CarouselOutcome } from "@reelwright/carousel"; // type only: erased, never bundled
import { CAROUSEL, finishMedia } from "../../adapters/media-assets";
import { eveContext } from "../../adapters/context";

// Issue #206 — the carousel producer (#199, packages/carousel) reachable from chat. A spec (a JSON
// file under an allowed root, or inline) in; per language, the slide count, contact sheet, LinkedIn
// PDF and captions.md out, recorded as one content_assets row per render identity (contract rule 7).
// The inline spec is passed through untouched: packages/carousel's schema is the only validator.
//
// The producer runs as a child Bun process (`cli.ts --json`), never imported (#213): eve bundles
// every tool file, and playwright-core — which the producer drives Chrome with — breaks inside that
// bundle, so importing it here stopped eve from starting at all.

const home = () => process.env.HOME || homedir();
const expandHome = (p: string) => (p === "~" ? home() : p.startsWith("~/") ? join(home(), p.slice(2)) : p);
const dataRoot = () => resolveDataRoot();

/** packages/carousel, found the way the Blender client finds its package: an override, then
 *  relative to eve's working directory (apps/agent), then relative to this file when unbundled. */
function carouselRoot(): string | null {
  const here = (() => { try { return dirname(fileURLToPath(import.meta.url)); } catch { return ""; } })();
  const candidates = [
    rwEnv("CAROUSEL_PKG"),
    join(process.cwd(), "../../packages/carousel"),
    join(process.cwd(), "packages/carousel"),
    here && join(here, "../../../../packages/carousel"),
  ];
  const root = candidates.find((d) => d && existsSync(join(d, "cli.ts")));
  return root ? realpathSync(root) : null;
}
const examplesDir = () => join(carouselRoot() ?? "/nonexistent", "examples");
const bunBin = () => process.env.BUN_BIN || [join(home(), ".bun/bin/bun"), "/opt/homebrew/bin/bun"].find(existsSync) || "bun";

/** Runs the producer in its own process and returns its outcome; a spawn problem is a `setup` failure. */
function produce(spec: unknown, force?: boolean): Promise<CarouselOutcome> {
  const root = carouselRoot();
  const setup = (error: string): CarouselOutcome => ({ ok: false, template: "carousel", stage: "setup", retryable: false, error });
  if (!root) return Promise.resolve(setup("Can't find packages/carousel — set REELWRIGHT_CAROUSEL_PKG."));
  return new Promise((done) => {
    const child = spawn(bunBin(), [join(root, "cli.ts"), "--json", "-", ...(force ? ["--force"] : [])],
      { cwd: root, env: process.env, stdio: ["pipe", "pipe", "pipe"] });
    let out = "", err = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), 10 * 60_000);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => { clearTimeout(timer); done(setup(`Couldn't start bun (${bunBin()}): ${e.message}`)); });
    child.on("close", (code) => {
      clearTimeout(timer);
      const line = out.trim().split("\n").pop() ?? "";
      try {
        done(JSON.parse(line) as CarouselOutcome);
      } catch {
        done({ ok: false, template: "carousel", stage: "crashed", retryable: true,
          error: `The carousel process exited (${code}) without an outcome. ${err.trim().split("\n").slice(-5).join(" | ")}` });
      }
    });
    child.stdin.end(JSON.stringify(spec));
  });
}
/** Where a spec file may be read from: the media root and the repo's examples. */
const specRoots = () => [dataRoot(), examplesDir()];

const real = (p: string) => (existsSync(p) ? realpathSync(p) : resolve(p));
const under = (path: string, root: string) => {
  const r = real(root);
  return path === r || path.startsWith(r.endsWith(sep) ? r : r + sep);
};

function readSpec(specPath: string): { spec: unknown } | { error: string } {
  const p = expandHome(specPath.trim());
  if (!isAbsolute(p)) return { error: `spec_path must be absolute or start with ~/ (got "${specPath}").` };
  if (!p.endsWith(".json")) return { error: `spec_path must be a .json file (got "${specPath}").` };
  if (!existsSync(p)) return { error: `No spec file at ${p}.` };
  const path = realpathSync(p); // a symlink can't step outside the roots
  if (!specRoots().some((root) => under(path, root))) {
    return { error: `Refused: spec files are only read from ${specRoots().join(" or ")}; ${p} is outside them.` };
  }
  try {
    return { spec: JSON.parse(readFileSync(path, "utf8")) };
  } catch (e) {
    return { error: `${p} isn't valid JSON: ${(e as Error).message}` };
  }
}

/** Specs name files as `~/…` (the avatar, a video block's `src`); the producer wants absolute paths. */
function withAvatarExpanded(spec: unknown): unknown {
  return JSON.parse(JSON.stringify(spec), (k, v) => ((k === "avatar" || k === "src") && typeof v === "string" ? expandHome(v) : v));
}

const refuse = (error: string) =>
  ({ ok: false as const, template: "carousel", stage: "validate_params" as const, retryable: false, error });

export default defineTool({
  description:
    "Make an Instagram/LinkedIn carousel (English and/or Persian) from a carousel spec: slide PNGs, a LinkedIn document PDF, a contact sheet and captions.md per language. Pass `spec_path` (a .json spec under <data dir>/ or packages/carousel/examples/) or an inline `spec` — exactly one. `force` re-renders a cached carousel. Returns, per language, the slide count and the sheet, PDF and captions paths, plus the content_assets id.",
  inputSchema: z.object({
    spec_path: z.string().optional().describe("A carousel spec JSON file, e.g. <data dir>/content/carousels/my-post.json"),
    spec: z.record(z.string(), z.unknown()).optional().describe("An inline carousel spec (slug, author, langs) — see packages/carousel/spec.ts"),
    force: z.boolean().optional().describe("Re-render even if this exact carousel was made before"),
  }),
  label: {
    start: ({ spec_path, spec }) => `Render carousel ${spec_path ?? (spec as any)?.slug ?? ""}`.trim(),
  },
  async execute({ spec_path, spec, force }, ctx) {
    if (Boolean(spec_path) === Boolean(spec)) return refuse("Pass exactly one of spec_path or spec.");
    let input: unknown = spec;
    if (spec_path) {
      const read = readSpec(spec_path);
      if ("error" in read) return refuse(read.error);
      input = read.spec;
    }

    const r = await produce(withAvatarExpanded(input), force);
    const done = await finishMedia(eveContext(ctx.callId), r, CAROUSEL);
    if (!done.ok) return { ok: false as const, stage: done.stage, error: done.error, retryable: done.retryable };
    if (!r.ok) throw new Error("unreachable"); // finishMedia succeeded, so the render did

    const { info } = r;
    return {
      ok: true as const,
      slug: info.slug,
      cached: done.cached,
      asset_id: done.asset_id,
      asset_created: done.asset_created,
      dir: r.dir,
      langs: Object.fromEntries(info.langs.map((l) => [l, {
        slides: info.slides[l],
        sheet: info.sheets[l],
        linkedin_pdf: info.documents[l],
        captions: info.captions[l],
        ...(info.videos?.[l]?.length && { videos: info.videos[l] }), // animated slides' MP4s (#228)
      }])),
      note: "The fit check is geometry only — look at the sheet before posting.",
    };
  },
});
