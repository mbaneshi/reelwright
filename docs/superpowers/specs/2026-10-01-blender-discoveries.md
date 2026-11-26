# Blender — what we discovered (issue #111)

## VERIFIED (on this machine, 2026-10-01)
- Blender 5.2.2 LTS renders headless with EEVEE on the M4 Max; cold start under a second; a 3 s
  1080×1920 title card in ~13 s end to end, including the H.264 encode.
- Brand colours come out **bit-exact** once the view transform is `Standard`, dither is 0 and hex
  is converted to scene-linear. The default (AgX) visibly shifts them.
- Renders are **pixel-deterministic**; only metadata stamps differ, and they're now turned off.
  So outputs can be content-addressed and cached.
- **Persian works** in 3D text with pre-shaping, including multi-line (wrap logically, bidi per
  line, balanced line lengths), ZWNJ, Persian digits, mixed Latin, and kasre-ezafe via «ۀ».
- ProRes 4444 with real alpha straight out of Blender; ffmpeg composites it cleanly.
- A screen recording plays as a texture on an animated 3D surface, headless.
- `sandbox-exec` can deny Blender the network without hurting EEVEE/Metal.
- The full agent path: eve tool → `@reelwright/blender` → headless render → ffmpeg →
  `content_assets` row.
- **No MCP is needed for production.** The official Blender Lab MCP is real and maintained, works
  headless, and is the right tool for *authoring* templates — but it executes model code unguarded.

## Things that were believed and turned out wrong
- "The official MCP needs the GUI" — false; it has a background mode.
- "Blender will get proper Arabic-script shaping" — every attempt is closed unmerged; plan without it.
- "The variable font gives us weights" — Blender always renders its default instance.
- "ahujasid blender-mcp 1.6.x" is the standard — it's now `mcp-for-blender` 2.x, GUI-only, with
  telemetry on by default.

## EXPERIMENTAL (promising, not built)
- HarfBuzz → Bézier curves text engine (prototype renders; overlap seams to fix).
- LLM-authored Geometry Nodes through Formula to Nodes' pure-Python compiler.
- Vision QA: render a contact sheet, let the agent compare it with what was asked.
- Local image→3D (TRELLIS / Hunyuan3D) feeding Blender scenes.

## FUTURE (next slices, in order)
1. Device mockup of a screencast.
2. HarfBuzz text engine (harakat, kerning, weights, per-letter animation).
3. Data-viz template.
4. Vision QA gate, then the asset graph (`parents` in the payload).
5. Brand intro/outro once the unified brand kit lands (mbaneshi-assets#28).
