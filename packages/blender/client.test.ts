import { afterAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

// Everything renders into a throwaway root; nothing touches <data dir>.
const ROOT = mkdtempSync(join(tmpdir(), "mytodo-blender-test-"));
process.env.MYTODO_RENDER_DIR = join(ROOT, "renders");
process.env.MYTODO_BLENDER_INPUT_ROOTS = join(ROOT, "inputs");
mkdirSync(process.env.MYTODO_BLENDER_INPUT_ROOTS, { recursive: true });
const c = await import("./client");
const { conformance } = await import("@reelwright/media");
const { canonicalJson, findBlender, loadTemplate, pixelAt, renderIdentity, renderTemplate, stats, validateOutputs } = c;
afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

const REAL_PKG = import.meta.dir;
const CACHE = process.env.MYTODO_BLENDER_CACHE ?? join(homedir(), ".cache/mytodo-blender");
const canRender = Boolean(findBlender()) && existsSync(join(CACHE, "pydeps")) && existsSync(join(CACHE, "fonts"));

// A copy of the package with test-only templates added — copied, not symlinked, because the
// sandbox only lets Blender read the package directory itself.
function fixturePkg(): string {
  const dir = join(ROOT, `pkg-${Math.random().toString(36).slice(2)}`);
  cpSync(join(REAL_PKG, "py"), join(dir, "py"), { recursive: true });
  cpSync(join(REAL_PKG, "templates"), join(dir, "templates"), { recursive: true });
  for (const f of ["fixture.py", "fixture.ts", "broken.py", "broken.ts"]) copyFileSync(join(REAL_PKG, "test-fixtures", f), join(dir, "templates", f));
  symlinkSync(join(REAL_PKG, "node_modules"), join(dir, "node_modules"));
  return dir;
}
async function withEnv<T>(vars: Record<string, string | undefined>, fn: () => Promise<T>): Promise<T> {
  const old = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  Object.assign(process.env, vars);
  for (const [k, v] of Object.entries(vars)) if (v === undefined) delete process.env[k];
  try { return await fn(); } finally {
    for (const [k, v] of Object.entries(old)) v === undefined ? delete process.env[k] : (process.env[k] = v);
  }
}
const ok = (r: Awaited<ReturnType<typeof renderTemplate>>) => {
  if (!r.ok) throw new Error(`render failed at ${r.stage}: ${r.error}\n${r.log_tail ?? ""}`);
  expect(conformance(r)).toEqual([]); // every success meets the shared media contract (#137)
  return r;
};

// ---------------------------------------------------------------- params & identity (no Blender)

describe("params", () => {
  test("defaults are filled and colours normalised", async () => {
    const p = (await loadTemplate("title_card")).schema.parse({ title: " سلام ", accent: "#ff7a1a" }) as any;
    expect(p).toMatchObject({ title: "سلام", accent: "FF7A1A", aspect: "9:16", duration_s: 3, digits: "persian", transparent: false });
  });

  test("a literal backslash-n from a model becomes a real line break", async () => {
    const p = (await loadTemplate("title_card")).schema.parse({ title: "خط اول\\nخط دوم" }) as any;
    expect(p.title).toBe("خط اول\nخط دوم");
  });

  test.each([
    ["missing title", {}],
    ["empty title", { title: "" }],
    ["whitespace title", { title: "  \n \t " }],
    ["bad colour", { title: "x", background: "orange" }],
    ["unsupported aspect", { title: "x", aspect: "2:1" }],
    ["duration too long", { title: "x", duration_s: 60 }],
    ["duration zero", { title: "x", duration_s: 0 }],
    ["unknown field", { title: "x", font: "Arial" }],
  ])("rejects %s before any render, with a field-level message", async (_name, params) => {
    const before = stats.blenderLaunches;
    const r = await renderTemplate("title_card", params);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.stage).toBe("validate_params");
    expect(stats.blenderLaunches).toBe(before);
  });

  test("unknown and path-like template names are refused", async () => {
    for (const name of ["nope", "../client", "Title"]) {
      const r = await renderTemplate(name, { title: "x" });
      expect(r.ok ? null : r.stage).toBe("validate_params");
    }
  });

  test("a logo must be an existing PNG inside the allowed input roots", async () => {
    const png = join(ROOT, "inputs", "logo.png");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=64x64", "-frames:v", "1", png]);
    writeFileSync(join(ROOT, "inputs", "fake.png"), "not a png");
    const cases: [string, string][] = [
      [join(ROOT, "inputs", "missing.png"), "not found"],
      ["relative/logo.png", "absolute"],
      [join(ROOT, "inputs", "fake.png"), "must be a PNG"],
      [join(homedir(), ".ssh", "id_ed25519"), ""], // outside the roots (or missing) — refused either way
    ];
    for (const [logo, msg] of cases) {
      const r = await renderTemplate("title_card", { title: "x", logo });
      expect(r.ok).toBe(false);
      if (!r.ok) { expect(r.stage).toBe("validate_params"); expect(r.error).toContain(msg); }
    }
  });
});

describe("render identity", () => {
  const base = { template: "title_card", templateVersion: 2, sources: "abc", params: { title: "a", aspect: "9:16" },
    inputs: {}, preview: false, blender: "5.2.2 LTS" };
  test("is stable and ignores key order", () => {
    expect(renderIdentity(base)).toBe(renderIdentity({ ...base, params: { aspect: "9:16", title: "a" } }));
    expect(canonicalJson({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe('{"a":[2,{"c":2,"d":1}],"b":1}');
  });
  test.each([
    ["template version", { templateVersion: 3 }],
    ["template/python source", { sources: "abd" }],
    ["params", { params: { title: "b", aspect: "9:16" } }],
    ["input file bytes", { inputs: { logo: "f00" } }],
    ["preview vs full", { preview: true }],
    ["Blender version", { blender: "5.3.0" }],
  ])("changes with the %s", (_n, change) => {
    expect(renderIdentity({ ...base, ...change } as any)).not.toBe(renderIdentity(base));
  });
});

// ---------------------------------------------------------------- real renders

const persian = (r: any) => ({ lines: r.info.lines as string[], visual: (r.info.visual_lines as string[]).join("\n") });
// Arabic-script letters a FONT object can draw only once shaped: presentation forms, plus the
// unshaped codepoints we map deliberately (ۀ) and digits/punctuation, which have one form.
const UNSHAPED_LETTER = /[ء-يپچژکگی]/;

describe.skipIf(!canRender)("Persian regression matrix (headless preview renders)", () => {
  const render = async (title: string) => persian(ok(await renderTemplate("title_card", { title }, { preview: true })));

  test("plain Persian is shaped (no unjoined letters reach Blender)", async () => {
    const r = await render("متن فارسی");
    expect(r.lines).toEqual(["متن فارسی"]);
    expect(r.visual).not.toMatch(UNSHAPED_LETTER);
  }, 60_000);
  test("embedded English keeps its own direction", async () => {
    const r = await render("ساخت API با Python");
    expect(r.visual).toContain("API");
    expect(r.visual).toContain("Python");
    expect(r.visual).not.toMatch(UNSHAPED_LETTER);
  }, 60_000);
  test("digits in Persian words become Persian; Latin tokens keep theirs", async () => {
    const r = await render("نسخه 1405 با HTTP/2");
    expect(r.lines.join(" ")).toBe("نسخه ۱۴۰۵ با HTTP/2");
  }, 60_000);
  test("ZWNJ survives", async () => {
    expect((await render("می‌شود")).lines[0]).toContain("‌");
  }, 60_000);
  test("kasre-ezafe «هٔ» keeps its hamza as «ۀ», which the font can draw", async () => {
    const r = await render("خانهٔ ما");
    expect(r.lines[0]).toContain("ۀ");
    expect(r.visual).not.toContain("ﮤ");
  }, 60_000);
  test("explicit line breaks are kept, in order", async () => {
    expect((await render("خط اول فارسی\nخط دوم فارسی")).lines).toEqual(["خط اول فارسی", "خط دوم فارسی"]);
  }, 60_000);
  test("Persian question mark with embedded Latin", async () => {
    const r = await render("آیا API آماده است؟");
    expect(r.visual).toContain("؟");
    expect(r.visual).toContain("API");
  }, 60_000);
  test("a realistic long title wraps into balanced lines without losing words", async () => {
    const title = "اگر داده‌هایت پراکنده باشد، هوش مصنوعی همان آشفتگی را به ارث می‌برد";
    const r = await render(title);
    expect(r.lines.length).toBeGreaterThan(1);
    expect(r.lines.join(" ")).toBe(title);
    const lens = r.lines.map((l) => l.length);
    expect(Math.min(...lens) / Math.max(...lens)).toBeGreaterThan(0.4); // no one-word widow
  }, 60_000);
  test("KNOWN LIMITATION: harakat (diacritics) are dropped, not mispositioned", async () => {
    expect((await render("کِتاب")).visual).not.toMatch(/[ً-ْ]/);
  }, 60_000);
  test("characters the font can't draw fail the job instead of rendering boxes", async () => {
    const r = await renderTemplate("title_card", { title: "سلام 中文" }, { preview: true });
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.stage).toBe("validate_scene"); expect(r.error).toContain("U+4E2D"); }
  }, 60_000);
});

describe.skipIf(!canRender)("colour contract", () => {
  const probe = async (r: any, name: string, alpha = false) => {
    const [u, v] = r.info.probes[name];
    // Full-resolution poster: at preview scale the bar is ~2 px and every pixel is an edge.
    const poster = r.outputs.find((o: any) => o.role === "poster");
    return pixelAt(poster.path, Math.round(u * poster.width), Math.round(v * poster.height), 0, alpha);
  };
  test("brand background and accent are bit-exact", async () => {
    const r = ok(await renderTemplate("title_card", { title: "رنگ", background: "1E2A44", accent: "FF7A1A", duration_s: 1 }));
    expect(await pixelAt(r.outputs[0].path, 2, 2)).toBe("1E2A44");
    expect(await probe(r, "accent")).toBe("FF7A1A");
  }, 60_000);
  test("white is white", async () => {
    const r = ok(await renderTemplate("title_card", { title: "رنگ", background: "FFFFFF", accent: "000000", duration_s: 1 }));
    expect(await pixelAt(r.outputs[0].path, 2, 2)).toBe("FFFFFF");
    expect(await probe(r, "accent")).toBe("000000");
  }, 60_000);
  test("transparent background: alpha 0 around, accent opaque and exact", async () => {
    const r = ok(await renderTemplate("title_card", { title: "رنگ", transparent: true, accent: "FF7A1A", duration_s: 1 }));
    expect((await pixelAt(r.outputs[0].path, 2, 2, 0, true)).slice(6)).toBe("00");
    expect(await probe(r, "accent", true)).toBe("FF7A1AFF");
  }, 60_000);
  test("a template that changes colour management fails the job", async () => {
    const r = await withEnv({ MYTODO_BLENDER_PKG: fixturePkg() }, () => renderTemplate("fixture", { mode: "agx" }, { preview: true }));
    expect(r.ok ? null : r.stage).toBe("validate_scene");
    if (!r.ok) expect(r.error).toContain("view_transform");
  }, 60_000);
});

describe.skipIf(!canRender)("determinism and cache", () => {
  const params = { title: "تست تکرارپذیری API", duration_s: 1, aspect: "1:1" as const };
  const framemd5 = (p: string) => execFileSync("ffmpeg", ["-v", "error", "-i", p, "-f", "framemd5", "-"]).toString()
    .split("\n").filter((l) => l && !l.startsWith("#")).join("\n");

  test("A: the same job rendered twice gives identical pixels in every output", async () => {
    const a = ok(await renderTemplate("title_card", params, { force: true }));
    const snap = join(ROOT, "first");
    mkdirSync(snap);
    for (const o of a.outputs) copyFileSync(o.path, join(snap, o.role));
    const b = ok(await renderTemplate("title_card", params, { force: true }));
    expect(b.key).toBe(a.key);
    for (const o of b.outputs) {
      const first = join(snap, o.role);
      if (o.role === "poster") expect(readFileSync(o.path).equals(readFileSync(first))).toBe(true); // byte-identical
      else expect(framemd5(o.path)).toBe(framemd5(first)); // every decoded frame identical
      // For the record (docs): whether the container bytes match too.
      console.log(`  ${o.role}: bytes ${readFileSync(o.path).equals(readFileSync(first)) ? "identical" : "differ"}`);
    }
  }, 180_000);

  test("B: a repeat request is a cache hit — no Blender launch, same files", async () => {
    const first = ok(await renderTemplate("title_card", params));
    const launches = stats.blenderLaunches;
    const again = ok(await renderTemplate("title_card", params));
    expect(again.cached).toBe(true);
    expect(stats.blenderLaunches).toBe(launches);
    expect(again.key).toBe(first.key);
    expect(again.outputs.map((o) => o.path)).toEqual(first.outputs.map((o) => o.path));
  }, 180_000);

  test("a cache entry whose files were damaged is re-rendered, not returned", async () => {
    const r = ok(await renderTemplate("title_card", params));
    truncateSync(r.outputs.find((o) => o.role === "master")!.path, 1000);
    const launches = stats.blenderLaunches;
    const again = ok(await renderTemplate("title_card", params));
    expect(again.cached).toBe(false);
    expect(stats.blenderLaunches).toBe(launches + 1);
  }, 180_000);

  test("validation catches corrupt and missing outputs", async () => {
    const dir = join(ROOT, "corrupt");
    mkdirSync(dir);
    const r = ok(await renderTemplate("title_card", params));
    for (const o of r.outputs) copyFileSync(o.path, join(dir, o.role === "deliverable" ? "deliverable.mp4" : o.role === "master" ? "master.mov" : "poster.png"));
    truncateSync(join(dir, "master.mov"), 50_000);
    rmSync(join(dir, "deliverable.mp4"));
    const { checks } = await validateOutputs(dir, { width: 1080, height: 1080, frames: 30, alpha: false, background: "1E2A44" }, false);
    const failed = checks.filter((x) => !x.ok).map((x) => x.name).join(" | ");
    expect(failed).toContain("master");
    expect(failed).toContain("deliverable: exists and decodes");
  }, 180_000);

  test("concurrent identical requests share one render", async () => {
    const p = { ...params, title: "همزمان" };
    const launches = stats.blenderLaunches;
    const [x, y] = await Promise.all([renderTemplate("title_card", p, { preview: true }), renderTemplate("title_card", p, { preview: true })]);
    expect(ok(x).key).toBe(ok(y).key);
    expect(stats.blenderLaunches).toBe(launches + 1);
  }, 60_000);
});

describe.skipIf(!canRender)("failures are structured, by stage", () => {
  const fx = async (mode: string, opts = {}, extra = {}) => {
    const r = await withEnv({ MYTODO_BLENDER_PKG: fixturePkg() }, () => renderTemplate("fixture", { mode, ...extra }, { preview: true, ...opts }));
    expect(conformance(r)).toEqual([]); // failures meet the contract too
    return r;
  };

  test("template exception → build", async () => {
    const r = await fx("raise");
    expect(r.ok ? null : [r.stage, r.error.includes("deliberate template bug")]).toEqual(["build", true]);
  }, 60_000);
  test("syntax error in a template → load_template", async () => {
    const r = await withEnv({ MYTODO_BLENDER_PKG: fixturePkg() }, () => renderTemplate("broken", { mode: "x" }, { preview: true }));
    expect(r.ok ? null : r.stage).toBe("load_template");
  }, 60_000);
  test("render error → render_still", async () => {
    const r = await fx("no_camera");
    expect(r.ok ? null : r.stage).toBe("render_still");
  }, 60_000);
  test("Blender dies without reporting (killed) → crashed, partial outputs removed", async () => {
    const r = await fx("crash");
    expect(r.ok ? null : r.stage).toBe("crashed");
    if (!r.ok) expect(existsSync(join(r.dir!, "poster.png"))).toBe(false);
  }, 60_000);
  test("timeout → killed within the limit, whole process tree gone, structured failure", async () => {
    const t0 = Date.now();
    const r = await fx("sleep", { timeoutMs: 4000 });
    expect(Date.now() - t0).toBeLessThan(15_000);
    expect(r.ok ? null : r.stage).toBe("timeout");
    if (!r.ok) {
      expect(r.retryable).toBe(true);
      const left = execFileSync("sh", ["-c", `pgrep -f '${r.dir}' || true`]).toString().trim();
      expect(left).toBe("");
      expect(existsSync(join(r.dir!, "failure.json"))).toBe(true);
      expect(existsSync(join(r.dir!, "result.json"))).toBe(false);
    }
  }, 60_000);
  test("Blender missing → setup", async () => {
    const r = await withEnv({ BLENDER_BIN: "/nonexistent/Blender" }, () => renderTemplate("title_card", { title: "x" }));
    expect(r.ok ? null : r.stage).toBe("setup");
  });
  test("helpers not installed → setup, with the fix", async () => {
    const r = await withEnv({ MYTODO_BLENDER_CACHE: join(ROOT, "empty-cache") }, () => renderTemplate("title_card", { title: "x" }));
    expect(r.ok ? null : r.stage).toBe("setup");
    if (!r.ok) expect(r.error).toContain("just blender-setup");
  });
  test("missing font file → build, naming the file", async () => {
    const cache = join(ROOT, "cache-nofont");
    mkdirSync(join(cache, "fonts"), { recursive: true });
    cpSync(join(CACHE, "pydeps"), join(cache, "pydeps"), { recursive: true }); // copied: the sandbox can't follow a link into ~/.cache
    const r = await withEnv({ MYTODO_BLENDER_CACHE: cache }, () => renderTemplate("title_card", { title: "x" }, { preview: true }));
    expect(r.ok ? null : r.stage).toBe("build");
    if (!r.ok) expect(r.error).toContain("Vazirmatn-w800.ttf");
  }, 60_000);
  test("missing Python dependency → setup, naming the module", async () => {
    const cache = join(ROOT, "cache-nodeps");
    mkdirSync(join(cache, "pydeps"), { recursive: true });
    cpSync(join(CACHE, "fonts"), join(cache, "fonts"), { recursive: true });
    const r = await withEnv({ MYTODO_BLENDER_CACHE: cache }, () => renderTemplate("title_card", { title: "x" }, { preview: true }));
    expect(r.ok ? null : r.stage).toBe("setup");
    if (!r.ok) expect(r.error).toContain("arabic_reshaper");
  }, 60_000);
  test("Blender says ok but wrote nothing → validate_output", async () => {
    const fake = join(ROOT, "fake-blender");
    writeFileSync(fake, `#!/bin/sh\nif [ "$3" = "--version" ]; then echo "Blender 9.9.9"; exit 0; fi\necho '${c.MARKER}{"ok": true, "blender": "fake", "frames": 30, "timings": {}, "info": {}}'\n`);
    chmodSync(fake, 0o755);
    const r = await withEnv({ BLENDER_BIN: fake }, () => renderTemplate("title_card", { title: "x" }, { preview: true }));
    expect(r.ok ? null : r.stage).toBe("validate_output");
    if (!r.ok) expect(r.error).toContain("poster: exists and decodes");
  }, 60_000);
});

describe.skipIf(!canRender)("sandbox", () => {
  test("Blender can't reach the network, read secrets, write outside the job, or see the agent's env", async () => {
    const secret = join(ROOT, "..", `mytodo-secret-${Date.now()}.env`);
    const home = homedir();
    const repoEnv = join(REAL_PKG, "../../apps/agent/.env"); // a real secrets file under $HOME, if present
    const r = await withEnv({ MYTODO_BLENDER_PKG: fixturePkg(), DATABASE_URL: "postgres://should-not-leak" }, () =>
      renderTemplate("fixture", { mode: "escape", home, secret_file: existsSync(repoEnv) ? repoEnv : join(home, ".zshrc") }, { preview: true }));
    const s = (ok(r).info as any).security;
    expect(s.network).toStartWith("denied");
    expect(s.read_repo_env).toStartWith("denied");
    expect(s.read_ssh).toStartWith("denied");
    expect(s.write_home).toStartWith("denied");
    expect(s.write_tmp).toStartWith("denied");
    expect(s.env_has_database_url).toBe(false);
    expect(existsSync(join(home, "mytodo-sandbox-escape.txt"))).toBe(false);
    expect(secret).toBeTruthy();
  }, 60_000);
});

// ---------------------------------------------------------------- device_mockup (issue #117)

describe.skipIf(!canRender)("device_mockup", () => {
  const IN = join(ROOT, "inputs");
  // 6 s landscape recording whose centre block is blue (3366CC) until 3 s, then pink (CC3366);
  // a 4 s portrait one. Small sizes keep the suite fast.
  const land = join(IN, "land.mp4");
  const port = join(IN, "port.mp4");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1280x720:r=30:d=6", "-vf",
    "drawbox=x=440:y=160:w=400:h=400:color=0x3366CC@1:t=fill:enable='lt(t,3)',drawbox=x=440:y=160:w=400:h=400:color=0xCC3366@1:t=fill:enable='gte(t,3)'",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", land]);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x3366CC:s=720x1560:r=30:d=4",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", port]);
  const near = (hex: string, want: string, tol: number) =>
    [0, 2, 4].every((i) => Math.abs(parseInt(hex.slice(i, i + 2), 16) - parseInt(want.slice(i, i + 2), 16)) <= tol);
  const screenPixel = async (r: any, file: string, t = 0) => {
    const [u, v] = r.info.probes.screen_center;
    const o = r.outputs.find((x: any) => x.path === file) ?? r.outputs[0];
    return pixelAt(file, Math.round(u * o.width), Math.round(v * o.height), t);
  };

  test.each([
    ["phone (auto, portrait source)", { recording: port, trim_end_s: 1 }, "phone"],
    ["laptop (auto, landscape source)", { recording: land, trim_end_s: 1, aspect: "16:9" }, "laptop"],
    ["browser", { recording: land, trim_end_s: 1, device: "browser", aspect: "1:1", finish: "light" }, "browser"],
  ])("%s renders with the recording on its screen", async (_n, params, device) => {
    const r = ok(await renderTemplate("device_mockup", params, { preview: true }));
    expect(r.info.device).toBe(device);
    expect(await pixelAt(r.outputs[0].path, 2, 2)).toBe("1E2A44"); // background exact, corners clear
    expect(near(await screenPixel(r, r.outputs[0].path), "3366CC", 10)).toBe(true); // the recording, unlit
  }, 60_000);

  test("transparent: alpha background, the screen stays opaque", async () => {
    const r = ok(await renderTemplate("device_mockup", { recording: land, trim_end_s: 1, transparent: true, aspect: "1:1" }, { preview: true }));
    expect((await pixelAt(r.outputs[0].path, 2, 2, 0, true)).slice(6)).toBe("00");
    const [u, v] = r.info.probes.screen_center as number[];
    const px = await pixelAt(r.outputs[0].path, Math.round(u * r.outputs[0].width), Math.round(v * r.outputs[0].height), 0, true);
    expect(px.slice(6)).toBe("FF");
  }, 60_000);

  test("the recording plays: the screen changes when the source does", async () => {
    // 2.5 → 3.5 s: blue for the first half, pink for the second. Static camera keeps the screen still.
    const r = ok(await renderTemplate("device_mockup", { recording: land, trim_start_s: 2.5, trim_end_s: "0:03.5",
      camera: "static", aspect: "1:1" }));
    const master = r.outputs.find((o) => o.role === "master")!;
    expect(master.frames).toBe(30);
    expect(near(await screenPixel(r, master.path, 0.42), "3366CC", 12)).toBe(true);
    expect(near(await screenPixel(r, master.path, 0.9), "CC3366", 12)).toBe(true);
    expect(r.inputs.recording.trim_s).toEqual([2.5, 3.5]);
  }, 180_000);

  test("trim, device and camera are part of the identity; the same request is a cache hit", async () => {
    const base = { recording: land, trim_end_s: 1 };
    const a = ok(await renderTemplate("device_mockup", base, { preview: true }));
    const launches = stats.blenderLaunches;
    const again = ok(await renderTemplate("device_mockup", base, { preview: true }));
    expect(again.cached).toBe(true);
    expect(stats.blenderLaunches).toBe(launches);
    for (const change of [{ trim_end_s: 1.5 }, { device: "browser" }, { camera: "push_in" }]) {
      const b = ok(await renderTemplate("device_mockup", { ...base, ...change }, { preview: true }));
      expect(b.key).not.toBe(a.key);
    }
  }, 120_000);

  test("a copy of the recording at another path has the same identity (bytes, not paths)", async () => {
    const copy = join(IN, "land-copy.mp4");
    copyFileSync(land, copy);
    const a = ok(await renderTemplate("device_mockup", { recording: land, trim_end_s: 1 }, { preview: true }));
    const b = ok(await renderTemplate("device_mockup", { recording: copy, trim_end_s: 1 }, { preview: true }));
    expect(b.key).toBe(a.key);
    expect(b.cached).toBe(true);
  }, 120_000);

  test.each([
    ["trim end past the recording", { trim_end_s: 7 }, "past the end"],
    ["trim end before start", { trim_start_s: 3, trim_end_s: 2 }, "must be after"],
    ["clip longer than 20 s", { trim_start_s: 0, trim_end_s: 25 }, "past the end"],
    ["start past the end", { trim_start_s: 9 }, "past the end"],
    ["bad time format", { trim_start_s: "ten" }, "isn't a time"],
    ["unknown device", { device: "tablet" }, "device"],
  ])("rejects %s before rendering", async (_n, change, msg) => {
    const before = stats.blenderLaunches;
    const r = await renderTemplate("device_mockup", { recording: land, ...change });
    expect(r.ok ? null : r.stage).toBe("validate_params");
    if (!r.ok) expect(r.error).toContain(msg);
    expect(stats.blenderLaunches).toBe(before);
  });

  test("audio running past the last video frame doesn't shorten the clip (review #1)", async () => {
    const av = join(IN, "audio-longer.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=2", "-f", "lavfi",
      "-i", "sine=frequency=440:duration=2.3", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", av]);
    const r = ok(await renderTemplate("device_mockup", { recording: av, aspect: "1:1" }));
    expect(r.inputs.recording.trim_s).toEqual([0, 2]); // the video's 2 s, not the container's 2.3 s
    expect(r.outputs.find((o) => o.role === "master")!.frames).toBe(60);
  }, 180_000);

  test("a playlist disguised as .mp4 is refused before ffmpeg reads it (review #3)", async () => {
    const hlsDir = join(IN, "hls");
    mkdirSync(hlsDir, { recursive: true });
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=320x240:r=30:d=2", "-c:v", "libx264",
      "-f", "hls", "-hls_time", "1", join(hlsDir, "index.m3u8")]);
    copyFileSync(join(hlsDir, "index.m3u8"), join(hlsDir, "fake.mp4"));
    const r = await renderTemplate("device_mockup", { recording: join(hlsDir, "fake.mp4") });
    expect(r.ok ? null : r.stage).toBe("validate_params");
    // Either guard may fire first: ffprobe's file-only protocol whitelist refuses the playlist,
    // and the container allowlist would refuse it if it got through.
    if (!r.ok) expect(r.error).toMatch(/no readable video stream|only MP4\/MOV\/MKV\/WebM/);
  });

  test("a non-video container that does have a video stream (GIF named .mp4) is refused by the allowlist", async () => {
    const gif = join(IN, "anim.gif");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=160x120:r=10:d=1", gif]);
    copyFileSync(gif, join(IN, "anim-gif.mp4"));
    const r = await renderTemplate("device_mockup", { recording: join(IN, "anim-gif.mp4") });
    expect(r.ok ? null : r.stage).toBe("validate_params");
    if (!r.ok) expect(r.error).toContain('"gif" file');
  });

  test("an omitted trim end and the same end given explicitly are one identity (review #5)", async () => {
    const a = ok(await renderTemplate("device_mockup", { recording: port }, { preview: true }));
    const b = ok(await renderTemplate("device_mockup", { recording: port, trim_start_s: 0, trim_end_s: 4 }, { preview: true }));
    expect(b.key).toBe(a.key);
    expect(b.cached).toBe(true);
  }, 120_000);

  test("the recording must be a readable video inside the allowed roots", async () => {
    const png = join(IN, "still.png");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=64x64", "-frames:v", "1", png]);
    writeFileSync(join(IN, "junk.mp4"), "not a video");
    for (const [recording, msg] of [[join(IN, "junk.mp4"), "no readable video"], [join(homedir(), ".zshrc"), "must live under"],
      [join(IN, "nope.mp4"), "not found"]]) {
      const r = await renderTemplate("device_mockup", { recording });
      expect(r.ok ? null : r.stage).toBe("validate_params");
      if (!r.ok) expect(r.error).toContain(msg);
    }
  });
});

describe.skipIf(!canRender)("trusted inputs", () => {
  test("a file outside the input roots is refused unless the caller vouches for that exact file", async () => {
    const outside = join(ROOT, "elsewhere", "rec.mp4"); // ROOT/elsewhere isn't an input root
    mkdirSync(join(ROOT, "elsewhere"), { recursive: true });
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=2", "-c:v", "libx264", "-pix_fmt", "yuv420p", outside]);
    const refused = await renderTemplate("device_mockup", { recording: outside, trim_end_s: 1 }, { preview: true });
    expect(refused.ok ? null : refused.stage).toBe("validate_params");
    const other = await renderTemplate("device_mockup", { recording: outside, trim_end_s: 1 }, { preview: true, trustedInputs: [join(ROOT, "x.mp4")] });
    expect(other.ok).toBe(false);
    ok(await renderTemplate("device_mockup", { recording: outside, trim_end_s: 1 }, { preview: true, trustedInputs: [outside] }));
  }, 60_000);
});
