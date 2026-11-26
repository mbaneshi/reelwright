# Remotion: capability catalog narrative (#323)

**Engine:** Remotion 4.0.533 (`remotion`, `@remotion/*` all exactly 4.0.533; React 19.2.8; Zod 4.5.4) in
`packages/motion` (written under d-018; since 2026-10-06 engine choice is capability-driven, d-019).

**Measured** 2026-10-06 on an Apple M4 Max (14 cores, 36 GB).

**Where things are:**
- Code: `packages/motion/remotion/comps/` (compositions + per-composition Zod schemas in `registry.ts`),
  `remotion/catalog.ts` (the runner and gate), `remotion/media.ts` (the one shared `renderMedia` call, also
  used by `run.ts`).
- Evidence by the 53 catalog ids: [`packages/motion/catalog/evidence/remotion.json`](../../packages/motion/catalog/evidence/remotion.json)
  (schema: `packages/motion/catalog/evidence.ts`, #331). **20 proven · 18 partial · 15 untested.**
- Renders: `<data dir>/renders/motion-engines/remotion/`. The first-pass renders were `yuvj420p` and are
  superseded (timings kept in `superseded-yuvj420p/`).

Every demo uses real EP02 material (the Algenib voice and its whisper word timings, the Blender loop render, the
terminal demo, the script's titles, live repo numbers) and is Persian wherever text appears. Each was rendered
and checked by looking at a frame strip, not just by its exit code.

## Colour: every render is yuv420p, BT.709, tv range

Remotion's defaults produce **`yuvj420p`, full range, `bt470bg`/untagged** H.264 — every first-pass render here
was like that. All renders now go through `remotion/media.ts`, whose presets fix the encode:

| Output | Codec | pix_fmt | range | space / transfer / primaries |
|---|---|---|---|---|
| all 17 `.mp4` (hook, captions, loop, chart, terminal, lottie, episode, puppet ×3, batch ×3, formats ×3, long-3m) | h264 | **yuv420p** | **tv** | **bt709 / bt709 / bt709** |
| `lowerthird.mov` (alpha) | prores 4444 | yuva444p12le | tv | bt709 / bt709 / bt709 |
| `lowerthird.webm` (alpha) | vp9 | yuv420p + `alpha_mode=1` (alpha in side data; decode with libvpx-vp9) | tv | bt709 |
| `lottie.gif` | gif | bgra | — | — |

Verified with `ffprobe -show_entries stream=pix_fmt,color_range,color_space,color_transfer,color_primaries`.

## Verdict

Remotion is the strongest fit for **programmatic, graphic and typographic motion, captions, and assembling a
Short or a scene**:

- **Persian works**: Chrome shapes and lays out mixed «Claude Code» + Persian correctly (Fusion v0 didn't).
- **The brand carries over** 1:1 from the site's CSS (candy `background-clip: text`, glow wash, 3D chips).
- **Variants are cheap**: 2–3 s per warm render over one bundle.
- **Determinism holds** through the shared encoder (Hook 90/90, Loop 270/270 frames identical).
- **It doesn't do** acting characters or 3D.
- **Long-form costs grow with composition size**, so render scene-sized compositions and concatenate.

| Family | Verdict | Render s | Notes |
|---|---|---|---|
| Typography / hook | Pass (title entrance is whole-title, not per-word) | 2.5 | Candy gradient, spring overshoot, RTL pill with a Latin run |
| Word-level Persian captions | Pass | 6.9 | Whisper timings; paging by time (`combineMs`), not by phrase |
| Diagram (agentic loop) | Pass | 5.1 | `evolvePath` draw-on + pulse; layout is hand-coded for this graph |
| Batch (3 JSON rows) | Pass | 2.5–3.0 each | One command, one bundle |
| Multi-format | Pass (proportional only) | 2.1–3.2 | `calculateMetadata`; a per-aspect layout needs its own code |
| Transparent export | Pass | 3.1 ProRes; 15.8 VP9 | Composited over blue (`alpha-check.png`) |
| Transitions + assembly | Pass | 13.1–20.3 for 21.8 s | `TransitionSeries` with Blender + demo footage, end card, voice |
| Lottie / GIF | Pass | 1.5 / 2.2 | Hand-written Lottie; Three.js not probed |
| Carousel stills + 1280×720 thumbnail | Pass | 0.7–0.8 per slide | PNG only, no PDF |
| Animated chart | Pass (Latin digits) | 3.2 | Live repo numbers |
| Terminal | Pass | 4.6 | Reconstructed demo, must be labelled |
| Recurring 2D puppet | Pass, puppet grade | 3.2–4.0 per shot | Face SSIM 0.999 across 3 shots; amplitude mouth flap |
| Long-form 3.3 min | Pass with a cost curve | 188 (CLI, light load) / 366 (renderMedia, load avg 31) | A/V Δ 3 ms; ~0.95 GB peak RSS |
| Data contract | Pass, **the gate is ours** | — | The Remotion CLI does not validate `--props` against the schema |

### The data contract gate

**The model supplies data (JSON props) → strict Zod schemas → reviewed compositions render. No model-written code
in production paths.** Remotion 4.0.533 does **not** validate `--props` against `<Composition schema>`: an unknown
key, an 80-character title (max 60) and an invalid enum all rendered with exit 0 (the schema only drives Studio).
So `catalog.ts` validates every props file — or the composition's reviewed `defaultProps` — with
`comps/registry.ts` before calling the shared renderer. AnimationSpec is not widened; each catalog composition
has its own schema. `run.test.ts`'s guard (spec text reaches the DOM only as text) covers every file in
`remotion/comps/`.

### Determinism

Re-checked after the colour fix, through the shared `renderMedia`: Hook 90/90 and Loop 270/270 decoded frames
have identical `framemd5` across two renders. Every animation is a pure function of the frame (no
`Math.random()`/`Date`). Not proven for footage-heavy compositions or across machines.

## Shot ledger (R1 fields)

spec = props file · route = `remotion@4.0.533` via `remotion/catalog.ts` · model = none · cost = $0.
`Human min` is my estimate of owner review/fix minutes for **one new variant from an existing template**.

| Demo | Spec | Attempts | Render s | Frames | Human min (est.) |
|---|---|---|---|---|---|
| hook | `props/hook-ep02.json` | 1 | 2.5 | 90 | 3 |
| captions | `data/ep02-captions.json` | 1 | 6.9 | 369 | 5 |
| loop | defaultProps | 1 | 5.1 | 270 | 5 |
| batch ×3 | `props/hook-ep0{1,2,3}.json` | 1 each | 2.5–3.0 | 90 | 1 each |
| formats ×3 | `props/format-*.json` | 1 each | 2.1–3.2 | 90 | 2 |
| lower third ProRes / WebM | defaultProps | 1 / 1 | 3.1 / 15.8 | 90 | 2 |
| lottie / gif | `data/pulse.lottie.json` | 1 | 1.5 / 2.2 | 60 | 2 |
| episode | defaultProps | 1 | 20.3 | 654 | 5 |
| slides ×4 | `props/slide-{1..4}.json` | 2 (bidi fix) | 0.7–0.8 | 1 | 2 |
| chart | `props/chart.json` | 1 | 3.2 | 120 | 3 |
| terminal | defaultProps | 1 | 4.6 | 300 | 3 |
| puppet ×3 | `props/puppet-{1,2,3}.json` | 2 (layout fix) | 3.2–4.0 | 120 | 10 |
| long-3m | `props/long-9.json` | 1 | 366 | 5886 | 5 |

The two re-dos were layout defects numbers didn't catch (bidi flipped the slide counter; the puppet's hand was
hidden behind its head) — Fusion v0's lesson again: numeric checks alone miss visual defects.

## Ambition ladder

| Probe | Video | Wall | Per finished minute |
|---|---|---|---|
| Episode | 21.8 s | 13.1 s (CLI) / 20.3 s (load avg 31) | 36–56 s |
| Long, CLI path, light load | 196.2 s | 187.5 s | **57 s** |
| Long, shared renderMedia, load avg 31 | 196.2 s | 366 s | 112 s |
| Long, 3 frame-range chunks in parallel + concat | 196.2 s | 217 s | 66 s |

Long = 9 Episodes in a `<Series>`: 5,886 frames, ~54 sequences, 18 `OffthreadVideo`, 9 audio tracks. Peak RSS
~0.95 GB (`time -l`; Chrome helpers may be excluded). Audio 196.200 s vs video 196.203 s. The final re-render ran
while a sibling session rendered HyperFrames (load average ~31), so the 366 s figure is contended.

Concurrency (Episode, wall incl. ~5 s bundling): 2 → 32 s, 4 → 21 s, **8 → 19 s**, 12 → 22 s. It saturates near
8 of 14 cores.

Chunking: three `frameRange` chunks rendered concurrently and joined with `ffmpeg -f concat -c copy` gave the right
5,886 frames, but **not** frame-identical output (PSNR avg 36 dB, min 20 — lossy re-encode at new GOP starts), audio
63 ms longer than video after concat, and on one machine it was slower than a single render. Chunking pays across
machines, not within one.

| Rung | How far Remotion goes | What breaks or needs care |
|---|---|---|
| **Short, 50 s** | All the way: hook, captions, diagram, footage, end card, voice in one `TransitionSeries`. ≈ 1 min render | Transition overlap shortens the total; derive durations from the voice timeline |
| **3-min scene** | Measured: 3.3 min in 3.1–6.1 min, < 1 GB, A/V within 3 ms | Studio scrubbing gets heavy on thousands of frames; footage decode dominates |
| **5-min pilot** | ≈ 5–9 min single render (extrapolated) | Character shots beyond the puppet must arrive as footage (generative or Blender) via `OffthreadVideo` |
| **30-min film** | ≈ 30–55 min single render if linear; don't bet on linear. **Plan:** one composition per scene, rendered independently, `ffmpeg` concat | One 54,000-frame composition is fragile; chunk joins aren't frame-identical and drift audio unless re-muxed from a master mix; determinism over footage unproven; Remotion Lambda costs money |

### What Remotion should own in R1's authored-assets hybrid

**Owns:** graphic and programmatic shots (titles, lower thirds with alpha, diagrams, charts, terminal shots, end
cards); word-level Persian captions; explainer-grade 2D characters (identity is code: free and exact); carousels,
stills and thumbnails; multi-format reframes; assembly of a Short and of each scene from a JSON scene spec.

**Doesn't own:** acting/photoreal characters (generative route with identity gates); 3D (Blender); audio mix and
loudness (ffmpeg/audio pipeline); the 30-minute stitch and final mux (ffmpeg).

## Where HyperFrames is ahead (reasons to revisit d-018)

- **Licence**: HyperFrames is Apache 2.0. Remotion is source-available: free for an individual or a ≤3-employee
  company, a Company License beyond that, no selling a Remotion-derived tool, and terms change in 5.0.
- **Agent authoring**: HyperFrames' agent-oriented docs + lint are partially proven; Remotion's official skills
  were not installed or tested here.

Everywhere else measured, Remotion was equal or ahead (schema strength, Persian, render speed on the EP02 hook).

## Limits

1. Remotion does not enforce the schema; `catalog.ts` must stay the only render path for model data.
2. `comps/brand.ts` mirrors `tokens.css` by hand (the candy gradient now comes from `frame.ts`).
3. Layouts are code: a new diagram shape or a per-aspect layout is a reviewed template change, not a props change.
4. The puppet is placeholder art with an amplitude mouth, not visemes.
5. Chart digits are Latin; per-word title entrance, captions emphasis, music ducking, Arabic, font-axis
   animation, Three.js, shaders, particles, Studio preview, Resolve import, offline render and the media
   contract were not probed (see the evidence file's `untested` rows).
6. Media (voice, footage) lives in `<data dir>`; `catalog.ts` stages it with the vendored fonts into a temp
   public dir, so the catalog bundle's `publicDir` differs from `run.ts`'s fonts-only dir while the encoder
   call is the same.

## Licence (Remotion LICENSE.md, 4.x)

From `node_modules/remotion/LICENSE.md`: free for "an individual", "a for-profit organization with up to 3
employees", "a non-profit or not-for-profit organization", and while "evaluating whether Remotion is a good fit";
"It is not allowed to copy or modify Remotion code for the purpose of selling, renting, licensing, relicensing, or
sublicensing your own derivate of Remotion"; otherwise a Company License (remotion.pro). Re-read on every major
bump (5.0 changes it: remotion-dev/remotion#3750).

## Recommendation

1. Remotion is the renderer of record for 2D graphic motion, captions and Short/scene assembly (consistent with
   d-018), through `remotion/catalog.ts` → `media.ts`.
2. Keep the template set small and reviewed: every new visual idea is a template PR; every episode is props.
3. Long-form: scene-sized compositions, rendered independently, stitched by ffmpeg over a master audio mix.
4. Next probes worth doing: per-word kinetic titles, Persian digits, phrase-aware caption paging, a voice-timeline
   scene spec, music ducking, and the licence trigger review before hiring or productising.
