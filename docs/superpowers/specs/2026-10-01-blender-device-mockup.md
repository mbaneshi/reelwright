# Device mockup — the second Blender capability (issue #117)

Builds on the [title card](2026-10-01-blender-first-vertical-slice.md) and follows the
[capability rule](2026-10-01-blender-architecture-proposal.md#the-capability-rule): it adds a
new **input** (a video asset), new **primitives** (procedural phone, laptop, browser) and a new
**transformation** (recording → trimmed → 3D composition with a camera move).

## Contract
`render_device_mockup` (eve) → `renderTemplate("device_mockup", …)`:
`recording` (path · `content_assets` id · `"latest"` OBS recording), `trim_start_s` /
`trim_end_s` (seconds or m:ss, ≤ 20 s), `device` (`auto` · `phone` · `laptop` · `browser`),
`camera` (`hero` orbit · `push_in` · `static`), `aspect`, `finish` (dark/light body),
`background`, optional `title` (Persian or English), `transparent`. Output contract, failures,
cache and sandbox are the same as the title card (`packages/blender/README.md`).

## How it works
1. The tool resolves the recording; a file found through `content_assets` is trusted even
   outside the input roots, and its row becomes the render's **parent**.
2. The client probes the source, validates the trim, and ffmpeg makes a deterministic trimmed
   copy inside the job (exact frame count, BT.709). Identity = source bytes + resolved trim +
   params + template source/version + Blender version.
3. `device_mockup.py` builds the device from parameters (rounded slabs, bezel, laptop base and
   deck, browser bar with traffic-light dots and address pill), maps the recording onto an
   unlit screen (exact source colours), lights the body with a neutral three-light rig (the
   world shows the exact background colour to the camera but lights the hardware in grey), and
   animates a camera pivot by preset.
4. Output validation as for every template, plus a `screen_center` probe for tests.

## Acceptance (2026-10-01)

| # | Step | Evidence |
|---|---|---|
| 1–3 | eve gets a natural-language request, routes it, schema validates | `eve invoke` (gemma4:26b): «از آخرین ضبط OBS من یک ماکاپ لپ‌تاپ برای ریلز بساز، از ثانیهٔ ۵ تا ۱۲، با عنوان «اول زیرساخت»» → one `render_device_mockup` call with `recording: "latest"`, trim 5–12, laptop, the title |
| 4 | source recording resolved | newest `obs_recording` row `52fbbcc3…` → `~/obs-recording/github/2026-09-19 12-36-51.mov` (outside the input roots → allowed only because it came from content_assets) |
| 5 | deterministic trim | 210 frames at 30 fps; trimmed copy is part of the byte-identical determinism guarantee |
| 6 | Blender gets only validated data + allowed input | job copy inside the sandboxed job dir |
| 7–9 | procedural device, recording on screen, camera animation | screen-centre colour = source colour (±10–12) in tests; screen switches blue → pink exactly where the source does |
| 10 | outputs validated | H.264 1080×1920, 210 frames, 7.000 s, BT.709; ProRes master; poster; background pixel exact |
| 11 | provenance | `content_assets` `4f5daf6f…`, `parents: ["52fbbcc3…"]`, `inputs.recording.trim_s: [5, 12]` |
| 12 | identical request → cache | tool test: "latest" then the same file by path → `cached: true`, same `asset_id`, no Blender launch |
| 13 | malformed request → structured failure | trim past end / reversed / bad format, unknown device, non-video file, file outside roots, unknown asset id → `validate_params` |
| 14 | sandbox tests | still pass (64/64 package tests) |
| 15 | real media inspected | frames at 0.1 s, 2.5 s, 6.5 s: screencast plays on the laptop, orbit visible, Persian title correct — ![](img/2026-10-01-device-mockup-laptop.jpg) |

Routing eval `apps/agent/evals/routing/render-device-mockup.eval.ts` (laptop, 0:02–0:04 → 60
frames) passes with the two title-card evals: 3/3.

## Performance
Real 7 s 9:16 laptop render: 83 s total — Blender 78.9 s (render 77.3 s ≈ 0.37 s/frame; the lit,
bevelled hardware costs ~2.5× the flat title card), trim/encode 2 s, validation 0.8 s, Blender
start-up overhead 0.8 s. Preview stills 1.2–2.2 s.

## Limitations
- No audio (the trimmed copy drops it); the editor carries the recording's sound.
- No ground shadow or screen reflection yet; devices are deliberately simple and generic
  (no brand likeness). Richer models belong in an asset library (#123).
- A landscape laptop in 9:16 leaves a lot of background; the title helps fill it.
- 20 s per clip.
