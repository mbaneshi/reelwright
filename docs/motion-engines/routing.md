# Motion engines — routing (#323)

Hand-written, read with [`catalog.md`](catalog.md) (generated). Decision status: **d-019** (2026-10-06,
replaced d-018 deliberately): engine choice is capability-driven, with no global default. Remotion is
preferred for assembly/orchestration from a changing cut list; HyperFrames for reusable programmable
compositions, technical visualisation, captions, localisation and human + agent co-editing. Blender 3D,
Fusion human finishing and ffmpeg cut/encode are unchanged. This page is the evidence behind it; agents apply
it per capability with `bun packages/motion/catalog/query.ts`.

## Coverage (2026-10-06, 53 capabilities)

| Engine | Proven | Partial | Untested |
|---|---|---|---|
| HyperFrames 0.8.137 | 33 | 15 | 5 |
| Remotion 4.0.533 | 20 | 18 | 15 |

## Why the raw count misleads

The two engines put data in different places, and that matters more than the count:

- **Remotion: everything is props.** Each composition has a strict Zod schema (`remotion/comps/registry.ts`),
  so aspect, cut list, timings and text are row data. Most of its `partial`s are **not built yet**
  (captions not layered into the episode, beats hand-entered, per-aspect layout), not walls.
- **HyperFrames: the runner may write only `__DURATION__`** (our own guard, from #321), and video timing
  must be static HTML. So several of its `proven`s are proven **per reviewed file**: each aspect is a
  separate template, and a new episode's cut list is a template edit, not a data row.

So the evidence supports a split by **what varies per output**:
data-shaped work goes to Remotion, and graphic shots that are designed once and filled with text go to HyperFrames.

## Routing (applies d-019)

| Job | Engine | Why (catalog ids) |
|---|---|---|
| Episode / Short assembly from a cut list | **Remotion** | cuts, beats and aspect as props (`comp.episode`, `comp.voice-sync`); HF needs a template edit per episode |
| Batch series rows, multi-aspect from one spec | **Remotion** | `prod.batch`, `fmt.multi-aspect` as data |
| Word captions, kinetic titles, lower thirds, end cards | either; **HyperFrames** has more done | both proven on `cap.word-karaoke`; HF also proven on `cap.paging` |
| Diagrams, charts, counters, terminal, code diff | **HyperFrames** (built) | `viz.chart`, `viz.counter`, `viz.path-draw`, `code.syntax-highlight` proven on HF; Remotion partial or untested (`viz.flow-diagram` partial on both) |
| FA / AR / EN localisation | **HyperFrames** (built) | `prod.localise`, `type.arabic` proven on HF only |
| Light 3D (Three.js) | **HyperFrames**; Blender stays for real 3D | `fx.three` proven on HF |
| Lottie, transitions | **Remotion** | `fx.lottie`, `fx.transitions` proven on Remotion only |
| Alpha overlays for Resolve | either | `comp.alpha-out` proven on both (HF alpha now tagged bt709 by the runner) |
| Long-form (3 min to 30 min) | neither yet | `prod.long-30m`, `prod.parallel` partial on both; Remotion chunking isn't frame-identical (PSNR avg 36 dB) |

Composite pattern: HyperFrames renders graphic shots (or alpha overlays), and a Remotion episode composition
places them as video from a data cut list. Both are already proven (`comp.video-embed` proven on both).

## Gaps that matter most next

1. `code.screen-zoom`: reframing the owner's 16:9 screen recording to 9:16. It's the core of
   "record once, Claude repurposes", and **partial on HF, untested on Remotion**.
2. Per-word kinetic hook (`title.kinetic-hook` partial on both).
3. Long-form: a chunked render that stays deterministic (`prod.parallel`), then `prod.long-30m`.
4. `int.media-contract` (d-006): neither engine writes `content_assets` rows yet. This waits for P1 and a `render_motion` eve tool.
5. Replace the Persian-title SSIM check (noise floor 0.724 vs 0.75) with mask IoU or `fas` OCR.

## Caveats

- Render times were measured on a shared machine (load average ~31 during the final re-renders), so treat the upper numbers as contended.
- `proven` means "rendered and evidenced", not "production quality". Puppet art is placeholder on both engines.
