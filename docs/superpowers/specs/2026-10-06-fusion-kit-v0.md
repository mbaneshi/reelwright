# fusion_kit v0: Fusion as a data-driven creative engine (experiment design)

Issue #317 (under #305). **Question:** can Fusion (DaVinci Resolve Free 21.1.1.10, via the in-app Lua
bridge) become a reliable, data-driven creative engine for an agent, and how does it compare with the
existing Blender capability?

**Principle (same as `packages/blender`): the model supplies data; reviewed code executes.** No
model-written Lua reaches Resolve. The prototype in PR #318 sent hand-written Lua over MCP. v0
replaces that path.

**Facts established on 2026-10-06 that shape the design:**
- The bridge's Lua has **no `io`** and no `bmd.readfile`. A spec can't be read from disk, so it has to
  travel inside the run_lua chunk.
- `comp:Paste` / `comp:Execute` of `.setting` text do nothing from the bridge, so every node is built
  through `AddTool`/`SetInput`/`ConnectInput`.
- Text+ shapes Persian right-to-left in Vazirmatn (installed in `~/Library/Fonts`).
- Masks belong on generators: an EffectMask on a Transform only limits the transform.
- Eased motion can be built by sampling the curve into keyframes.

---

## 1. AnimationSpec contract (data the model supplies)

Validated by Zod in `packages/resolve/fusion/spec.ts`. Strict: unknown keys are rejected. All
geometry is in frame-relative units (0..1, origin bottom-left, as Fusion uses). Colours are brand
token **names**, never free hex.

```ts
AnimationSpec = {
  version: 0,
  canvas: { width: 1080, height: 1920, fps: 30, frames: int 1..300 },
  layers: Layer[1..24],                    // bottom → top
}
Layer =
  | { id, kind: "background", color: Token }
  | { id, kind: "text",   text: string ≤120, font: Font, size: 0.01..0.3, center: XY, color: Token | "candy", box?: WH, align?: "center" }
  | { id, kind: "rect",   center: XY, size: WH, radius: 0..1, color: Token }       // pill = rect with radius 1
  | { id, kind: "circle", center: XY, diameter: 0.005..1, color: Token }
  | { id, kind: "line",   from: XY, to: XY, width: 0.001..0.05, color: Token }
  & { glow?: 0..2, opacity?: 0..1, label?: { text, font, size, color: Token }, motion?: Motion[] ≤4 }
Motion =
  | { preset: "fade",      from_frame, to_frame }              // opacity 0→1
  | { preset: "rise",      from_frame, to_frame, distance: 0..0.2 }
  | { preset: "scale_pop", from_frame, to_frame, from: 0.3..1 }   // eased "back" overshoot
  | { preset: "draw_on",   from_frame, to_frame }              // line/rect reveal along its length
  | { preset: "pulse",     from_frame, to_frame, amount: 0..0.3, cycles: 1..4 }
  | { preset: "stagger",   of: id[], step_frames: 0..30, then: Motion }   // applies `then` per id, offset
Token = "ink" | "ink2" | "gold" | "paper" | "purple" | "teal" | "coral" | "blue"
Font  = { family: "Vazirmatn" | "Inter" | "Fraunces" | "JetBrains Mono", style: "Bold" | "ExtraBold" | "SemiBold" | "Regular" }
XY = [x, y] in 0..1;   WH = [w, h] in 0..1
```

Not in v0: particles, 3D, images or footage, free hex colours, expressions, more than one composition.

## 2. Fusion primitive contract (reviewed code that executes)

`packages/resolve/lua/fusion_kit.lua`, plus a reviewed pure-Lua JSON decoder (`packages/resolve/lua/json.lua`,
no `loadstring`). The only chunk ever sent is a fixed template:

```lua
local rr = dofile(<LUA_DIR> .. "/rr.lua")(<LUA_DIR>)
return rr.fusion_kit.run(<JSON as an escaped Lua long string>)   -- nothing else varies
```

The TypeScript runner (`packages/resolve/fusion/run.ts`) Zod-validates the spec, serialises it to JSON,
embeds it with a long-string delimiter that can't occur in the payload, and sends the template through
the existing bridge client. Each primitive produces a fixed sub-graph, named `<layer id>_<role>`:

| Primitive | Node sub-graph | Animatable handles |
|---|---|---|
| background | `Background` | — |
| text | `TextPlus` → `Transform`, or for `candy`: `TextPlus`(box canvas) → `BitmapMask` → `Background`(Corner gradient).EffectMask → `Transform` | Transform Size/Center; Merge Blend |
| rect / pill | `Background`(token) + `RectangleMask`(Width/Height/CornerRadius).EffectMask → optional label `TextPlus` Merge → `Transform` | Transform; mask Width for draw_on |
| circle | `Background` + `EllipseMask` → `Transform` | Transform |
| line | `Background` + `RectangleMask` (thin, rotated to `from→to`) → `Transform` | mask Width for draw_on |
| glow | `SoftGlow` after the layer | Gain |
| stack | each layer → `Merge`(Background = stack so far) → … → `MediaOut1` | Merge Blend (opacity/fade), Merge Center (rise) |

Motion presets compile to keyframes by **sampling an easing curve every 2 frames** (`out`, `inout`, `back`),
using `BezierSpline` / `XYPath` modifiers. The kit refuses unknown layer kinds, presets or tokens (it
validates again in Lua: defence in depth), never reads `fusion.UIManager`, never calls
`Composition:Render`, and only creates new timelines (`fx-<spec hash>`), never touching existing ones.

## 3. Deterministic inspection and verification

1. **Graph manifest (read-back).** After building, the kit returns the manifest: for every node its name,
   RegID, connected inputs (input → upstream node), key static inputs (colours, sizes, text, font), and for
   every animated input its value at sampled frames (0, ¼, ½, ¾, end). The TS runner compares the manifest
   with an **expected manifest computed from the spec**, using the same easing maths in TS. Pass = every
   node present, wiring identical, values within 1e-4.
2. **Deterministic render.** Render the same spec twice (H.264 via the verified render API; the job is
   deleted afterwards), then compare frames with ffmpeg `framemd5`. Pass = identical; otherwise report the
   differing frames and their PSNR (Blender's precedent: invisible drift is reported, not hidden).
3. **Frame-level checks** on the render:
   - **Colour:** sample known pixels (background, pill fill, text interior) against token values (ΔE ≤ 2).
   - **Geometry and safe zones:** the luma/alpha bounding box of each layer at its hold frame sits inside
     the spec position ±1% and inside the safe zones (top 22% reserved only when the spec says so;
     bottom 18% / right 12% clear).
   - **Motion:** per animated layer, the bounding-box size, position or mean alpha over time follows the
     preset's curve (monotonic for fade/rise; overshoot present for scale_pop; periodic for pulse).
   - **Text:** OCR of the hold frame (whisper isn't OCR; use `tesseract` with `fas`+`eng` if installed,
     else record "visual check only"). Persian shaping is confirmed by comparison with a Chrome
     reference render of the same string and font (SSIM on the text crop).
4. Everything lands in `<data dir>/renders/fusion-kit-v0/<spec hash>/` plus
   `docs/sessions/2026-10-06-fusion-kit-v0/README.md` + `assets.json` (d-010), with a pass/fail per check.

## 4. Comparison against the Blender EP02 artifact

Baseline: the merged Blender `loop` template and the EP02 render
(`<data dir>/renders/blender-loop-exp/polish1/`, record `docs/sessions/2026-10-06-blender-loop/`).
Same content where comparable: the EP02 hook title plus the gold series pill.

| Metric | How it's measured |
|---|---|
| Visual quality | side-by-side hold frames, scored with the same rubric as the Blender record |
| Motion quality | frame strips plus the motion-curve checks above |
| Brand fidelity | sampled ΔE against tokens (Blender measured ink/gold exact) |
| Persian text | shaping correct? (Blender cannot shape Persian; d-blender uses overlays) |
| Determinism | framemd5 identical across 2 renders (Blender: 237/240 under load) |
| Build + render time | wall clock for build and for an 8 s render |
| Human intervention | steps per run (Fusion: the bridge must be started in the GUI; Blender: none) |
| Automation reach | runs headless? (Fusion: GUI app must be open; Blender: `blender -b`) |
| Production complexity | LOC (kit + runner + decoder), setup steps, what a new piece needs |
| Failure modes | crashes, modals, silent no-ops observed |

The verdict answers the question at the top. v0 stops there: no expansion until the hook-title artifact
passes sections 3.1–3.3.
