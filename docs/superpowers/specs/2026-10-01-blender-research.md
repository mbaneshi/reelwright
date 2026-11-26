# Blender for autonomous content production — research (issue #111)

Date 2026-10-01 · Blender 5.2.2 LTS on an M4 Max · companion docs:
[capability map](2026-10-01-blender-capability-map.md) ·
[content products](2026-10-01-blender-content-products.md) ·
[architecture proposal](2026-10-01-blender-architecture-proposal.md) ·
[first vertical slice](2026-10-01-blender-first-vertical-slice.md) ·
[what we discovered](2026-10-01-blender-discoveries.md)

Evidence labels: **VERIFIED-HERE** = run on this machine · **VERIFIED** = read in source code or
official Blender docs · **UNVERIFIED** = README/marketing claim only · **FALSE** = contradicted.
Research was done by three parallel agents that cloned repos and read implementation files, plus
direct tests; their scratch scripts are not kept.

## 1. The agentic-Blender ecosystem

| Project | What it actually is | GUI needed? | Headless? | Licence / health | Verdict |
|---|---|---|---|---|---|
| **Blender Lab MCP** (projects.blender.org/lab/blender_mcp) — the official one, and the "connector for Claude" Anthropic announced 2026-04-28 | stdio MCP → TCP :9876 → add-on on Blender's main thread. 31 tools: `execute_blender_code`, scene/datablock summaries, **offline** Python-API + manual search, thumbnail/viewport renders | No — FALSE that it needs the GUI: `blender --background --command blender_mcp` and `*_for_cli` tools run `blender -b` subprocesses and read a `__BLMCP_RESULT__` JSON marker (VERIFIED) | Yes (no async responses) | GPL-3.0, last commit 2026-09-29, Blender ≥ 5.1 | **Use for interactive template authoring.** Its own page warns it "will execute LLM generated code in Blender without any guards"; `weak_sandbox.py` says it "isn't really a sandbox" (VERIFIED) |
| **ahujasid/blender-mcp** (now `mcp-for-blender` 2.1.3; the "1.6.x" pin elsewhere is stale) | FastMCP → add-on socket :9876; 41 tools incl. `execute_blender_code`, Poly Haven / Sketchfab, Rodin / Hunyuan3D / Tripo generation | **Yes** — add-on refuses `-b` (VERIFIED) | No | MIT, active; telemetry to Supabase on by default; premium upsell | Interactive only; not for production |
| RFingAdam/mcp-blender | 218 tools (count VERIFIED), GN, baking, MSFS export, ComfyUI / TripoSR / SF3D wiring | Effectively yes (`bpy.app.timers` don't fire under `-b`) | No | AGPL-3.0 + CLA, 16★ | Mine its ComfyUI workflow JSONs; don't depend on it |
| Gaius114/blender-claude-mcp | HTTP :8765 with unauthenticated `exec()` | Yes | No | MIT, abandoned since 2026-05-19 | Ignore |
| PoBruno/mcp-blender-agent | TS MCP, 216 tools, `serve_blocking()` pumps timers under `-b`; render-based `vision_contact_sheet` | No | Yes | MIT, quiet since 2026-07 | Borrow the multi-angle contact-sheet vision gate |
| 3D-Agent (devtalk thread 44260) | LangGraph perceive→reason→act→verify; Gemini vision, Claude planning, GPT code; viewport screenshots | Yes | No | **Closed, paid** product | Idea only. Blender's own Brecht steers AI toward explaining errors and tedious automation, not content generation |
| **Formula to Nodes** 2.1.0 (extensions.blender.org) | Text formula → Geometry Nodes; MCP server forwards to the Blender Lab add-on | — | Its `compiler.py` is pure Python and `build.py` plain `bpy` → callable inside `blender -b` without any MCP (VERIFIED from the zip) | GPL-3.0, Blender ≥ 5.2 | **Best find for LLM-authored Geometry Nodes** |
| renezander030/blender-cli | Node CLI: `--background --python … --python-exit-code 1`, JSON result, SHA-256 of outputs, pre-render lint | No | Yes | MIT, 5★ | Copy the pattern (we did), not the dependency |

Other findings: ComfyUI↔Blender bridge alexisrolland/ComfyUI-Blender is active and supports Blender 5
(metadata VERIFIED). Local image→3D on Apple Silicon exists (TRELLIS.2, Hunyuan3D, SF3D via
Bingeljell/image-to-3dlab; ~3.5 min/mesh on M4 Pro reported — UNVERIFIED); Hunyuan3D's licence has
territory restrictions — check before commercial use.

**Conclusion:** every MCP server here runs LLM-written code with no real guard, and the ones that
need the GUI can't be production components at all. Production rendering needs no MCP: a
`blender -b` subprocess fed a JSON job and returning a marker line is exactly the pattern Blender's
own server uses for its CLI tools.

## 2. Persian / RTL text

- **Blender has no complex-script shaping in 3D text, and none is coming.** UI-only HarfBuzz PRs
  !104662 and !150170 both closed unmerged (the latter withdrawn 2026-09-11); tracking task #100207
  archived 2026-09-24; Arabic/Persian bugs closed as "Blender does not support complex text
  shaping" (VERIFIED, projects.blender.org).
- **Pre-shaping works** (VERIFIED-HERE): `arabic-reshaper` → `python-bidi.get_display` → FONT
  curve body. Joining, ZWNJ, گ چ پ ژ ک ی, Persian digits, embedded Latin all correct.
- **Multi-line** (VERIFIED-HERE): wrap in *logical* order measuring each shaped candidate line in
  Blender, then bidi **per line**. Letting Blender wrap a bidi'd paragraph puts the last words first.
- **Limits** (VERIFIED-HERE): harakat are deleted by default; keeping them makes marks advance like
  letters and break spacing. Kasre-ezafe «هٔ» loses its hamza → normalise to precomposed «ۀ»; its
  isolated presentation form U+FBA4 has no glyph in Vazirmatn → map back to U+06C0. No GPOS kerning
  or contextual `.long` forms. Vazirmatn maps 213 of 832 presentation-form codepoints.
- **Variable fonts:** a FONT object always renders the default instance (wght 400) — there is no
  axis API (VERIFIED-HERE). Fix: static instances via `fontTools.varLib.instancer` with overlap
  removal (VERIFIED-HERE).
- **Robust future path** (prototype VERIFIED-HERE): shape with **uharfbuzz** (real GSUB/GPOS, weight
  via `set_variations`), draw glyphs with a fontTools `BasePen` into Bézier splines. Gives harakat,
  weights, kerning and per-glyph animation keyed by `cluster`. Gotchas: HarfBuzz does no bidi
  (itemise runs first or "API" becomes "IPA"); variable-font outlines overlap and leave seams
  unless instanced with overlap removal.
- SVG import is a detour (`bpy.ops.import_curve.svg` ignores `<text>`), and browser-rendered PNG
  planes give perfect type with no 3D at all.

## 3. Blender as a headless renderer (5.x specifics)

- Process-per-render is cheap: cold `blender -b --factory-startup` simple EEVEE render 0.6–0.9 s
  wall; a 90-frame 1080×1920 title card renders in ~12.5 s (VERIFIED-HERE). A warm pool or the
  `bpy` 5.2.2 wheel (cp313 arm64, 245 MB) isn't worth it yet.
- EEVEE works under `-b` on macOS/Metal; Cycles sees "Apple M4 Max (GPU - 32 cores) METAL"
  (VERIFIED-HERE).
- **Always pass `--python-exit-code 1`** — otherwise a Python exception exits 0 (VERIFIED-HERE).
  Also `--factory-startup` and `--offline-mode`. Use absolute output paths.
- **Video output, 5.x:** set `image_settings.media_type = 'VIDEO'` *before* `file_format`, and
  `color_mode = 'RGBA'` only *after* `ffmpeg.codec`. ProRes 4444 with real alpha
  (`yuva444p12le`) VERIFIED-HERE.
- **Exact colours:** view transform `Standard` (AgX default turned FF7A1A into D37A3C),
  `dither_intensity = 0`, emission shader or world background, and convert hex → scene-linear
  before writing a socket (VERIFIED-HERE: bit-exact).
- **Determinism:** two renders → identical pixels; file hashes differ only by PNG metadata stamps
  (date, render time) — turn the stamps off (VERIFIED-HERE).
- **5.x API breaks that kill 4.x scripts** (VERIFIED, release notes): Geometry Nodes modifier
  inputs `mod["Socket_2"] = …` now raise `TypeError` (use `mod.properties.inputs.Socket_2.value`);
  legacy `action.fcurves` removed (slots/channelbags; `keyframe_insert` still works);
  `scene.node_tree` removed (compositor = `scene.compositing_node_group`); EEVEE id is
  `BLENDER_EEVEE` again; VSE `sequences` → `strips`; Import Images as Planes is core:
  `bpy.ops.image.import_as_mesh_planes`.
- **Video on a 3D surface** (VERIFIED-HERE): an Image Texture with `source='MOVIE'` plays a screen
  recording on an animated plane, headless — the basis for a device mockup.
- **Security:** Blender has no sandbox; `bpy` exposes `os`, `subprocess` and the filesystem.
  `sandbox-exec -p '(version 1)(allow default)(deny network*)'` blocks network and EEVEE/Metal
  still renders (VERIFIED-HERE).

## Sources
blender.org/lab/mcp-server · projects.blender.org/lab/blender_mcp ·
anthropic.com/news/claude-for-creative-work · github.com/ahujasid/blender-mcp ·
github.com/RFingAdam/mcp-blender · github.com/Gaius114/blender-claude-mcp ·
github.com/PoBruno/mcp-blender-agent · devtalk.blender.org/t/44260 ·
extensions.blender.org/add-ons/formula-to-nodes · github.com/renezander030/blender-cli ·
projects.blender.org/blender/blender/pulls/104662 · …/pulls/150170 · …/issues/100207 ·
developer.blender.org/docs/release_notes/5.0/python_api · …/5.1 · …/5.2 ·
docs.blender.org/manual/en/latest/advanced/command_line/arguments.html ·
docs.blender.org/manual/en/latest/files/media/video_formats.html · pypi.org/project/bpy
