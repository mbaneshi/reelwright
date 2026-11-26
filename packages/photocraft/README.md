# @reelwright/photocraft — the PhotoCraft polish producer (#364)

[PhotoCraft](https://github.com/storytold/photocraft) is an open-source Photoshop clone in Rust,
evaluated in spike #358 ([record](../../docs/sessions/2026-10-06-storytold-spike/README.md), RFC
[#359](https://github.com/mbaneshi/mytodo/discussions/359) Q3). This package runs it headless as a
d-006 media producer with a **narrow role**: post-processing one still for one platform. Chrome
stays the layout engine (carousels, text); this never lays anything out.

```
image + preset name ──Zod──▶ checked (input roots / trusted), probed (PNG/JPEG/WebP, ≤ 2× enlargement)
   ──▶ ffmpeg: cover-scale (lanczos) + centre crop to the preset's W×H, opaque RGB
   ──▶ ONE `photocraft-cli batch --actions <preset's grade>` ──▶ polished.png ──▶ validated on disk
```

eve tool: `polish_image` (`apps/agent/agent/tools/polish_image.ts`). Asset type `polished_image`,
with the source asset as a parent.

## Presets (`presets.json`)

The model picks a preset by name; it never writes PhotoCraft actions. A preset is reviewed,
checked-in data: a size plus a grade action list. Its content is hashed into the identity, so
editing one is a new render, never a stale cache hit.

| Preset | Size | For |
|---|---|---|
| `ig-portrait` | 1080×1350 | Instagram / LinkedIn portrait post (4:5) |
| `story` | 1080×1920 | Story / Reel / Short cover (9:16) |
| `square` | 1080×1080 | Square post (1:1) |
| `thumb-16x9` | 1280×720 | YouTube thumbnail (16:9) |

All four share the spike's grade for now: Vibrance +25, Unsharp Mask 60 / 0.8 px / 2, then Flatten
Image. A per-platform grade is a reviewed change to `presets.json`, with a test.

## Why it's built this way

- **ffmpeg does the geometry, PhotoCraft only grades.** PhotoCraft's `image.imageSize` @`7ee4bb2`
  (lanczos and bicubic alike) leaves light, partly transparent rows at the frame edges: alpha 232
  on rows 0 and 2, and up to 21 levels off on a flat colour. Its grade commands on an image that's
  already the right size leave the edges clean. The spike's `49ba117b…` output has that defect,
  which is why the producer doesn't reproduce it. A test pins the edge rows to the middle of a
  flat-colour image, and presets may not contain `image.imageSize` / `image.canvasSize`.
- **Every preset ends with `layer.flattenImage`**, so the PNG is RGB with no alpha. PhotoCraft's
  batch otherwise writes RGBA.
- **Fill, not fit.** This sits beside `normalizeImage` (`packages/generate`), not instead of it.
  Normalize fits and pads: the whole picture is kept, for video frames. Polish fills and crops the
  overflow from the centre: a full-bleed post. A crop that cuts the subject is a reason to pick
  another preset or normalize.
- **At most 2× enlargement.** Beyond that it's an upscaling job (a different tool), not polish.
- **Identity includes both programs.** `runtime = "photocraft-cli <ver> (bin <sha256[:12]>) +
  ffmpeg <ver>"`. A rebuilt binary is a new identity. Output is byte-identical across runs.

## Setup

The binary is `MYTODO_PHOTOCRAFT_BIN`, defaulting to
`~/cod/ship/photocraft/target/release/photocraft-cli`. It is never looked up on `PATH`. It is
third-party code, so the owner builds it:
`cd ~/cod/ship/photocraft && git checkout <sha> && cargo build --release -p photocraft-cli`.
Renders go to `<data dir>/renders/photocraft/<key>/` (`MYTODO_PHOTOCRAFT_DIR`). Inputs must be
under `MYTODO_PHOTOCRAFT_INPUT_ROOTS` (default `<data dir>`, `~/Screenshots`, `~/Pictures`,
`~/Downloads`, `~/ai-images`) or be trusted paths from `content_assets`.

## Tests

`bun test` covers the schema, refusals, `coverSize` and the preset rules (no binary needed). The
render tests skip without the binary: exact size and opaque RGB, clean edges on a flat colour, the
grade raising saturation on muted colours, a cache hit, and a forced re-run that is byte-identical.
The agent's `test/photocraft_tools.test.ts` checks the eve tool against a test DB.
