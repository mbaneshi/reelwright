# HyperFrames: what it can do for us, up to long-form (#323)

**Engine:** HyperFrames **0.8.137** (Apache-2.0), with GSAP **3.15.0** and three **0.186.1** vendored. Everything
is pinned in `packages/motion/package.json`.

**Code** is in `packages/motion/hyperframes/`:
- `templates/`: 13 reviewed templates;
- `catalog.ts`: Zod schemas, the runner and the envelope maths;
- `render.ts`: the CLI;
- `puppet-prep.ts`;
- `render-all.sh`;
- `shared/`: `brand.css` and `captions.js`.

**Evidence** by the 53 catalog ids is in `packages/motion/catalog/evidence/hyperframes.json`. Renders, strips,
determinism logs, `ffprobe-summary.txt` and `lint-summary.txt` are under
`<data dir>/renders/motion-engines/hyperframes/`.

**Routing:** written under d-018 (Remotion default, HyperFrames fallback), which d-019 replaced on
2026-10-06 with capability-driven selection. This document judges HyperFrames on its own results; §5 is the
evidence that fed that change.

## 1. Contract: data in, reviewed templates out

The model supplies **rows** (JSON). The validation is layered:

1. `catalog.ts` parses each row with a **strict Zod schema** per template:
   - unknown keys are rejected;
   - text slots reject `<`, `>`, `javascript:` and placeholders;
   - colours and poses are closed enums;
   - a puppet may name only a bare `*.wav`.
2. HyperFrames re-checks the row with `--strict-variables` against the template's
   `data-composition-variables`. A unit test asserts that the two lists match.
3. Templates set text only through `textContent`. `run.test.ts` greps every template for
   `innerHTML`, `eval` and `new Function`, and fails if it finds them.
4. The **only value the runner writes** into a template is `__DURATION__`, a validated number. The same
   guard checks every template file, aspect variants included, and also checks that there are no CDN URLs.

Structured fields (word timings, chart rows, terminal lines) travel as JSON strings, because HyperFrames
variables are scalars. The template parses them with `JSON.parse`.

**What the one-placeholder rule costs (a real finding):**
- **Sizes can't be runner-written.** Each aspect is its own static file (`hook/index|square|landscape.html`),
  and the CSS uses `vw`/`vh` so the files differ only in the root size.
- **`<video>`/`<audio>` clip timing must be static HTML.** HyperFrames reads media timing before page
  scripts run. When the episode's cuts were set from script, both videos rendered **blank**, and the
  render was about 4× slower. So a data-driven cut list isn't possible under this rule: EP02's cuts are
  reviewed constants in `templates/episode/index.html`, and a new episode's cut list is a template edit.
  Remotion takes a cut list as props. This is the clearest structural advantage Remotion has for assembly.

## 2. Per family: what works, how, the limits

Times are wall-clock seconds, measured on a quiet machine unless marked *(loaded)*. The final re-render ran
at load average 20–33 because a sibling Remotion session was rendering, and was 2–8× slower.

| Family | Demo (row file) | Verdict | How | Limits found |
|---|---|---|---|---|
| Typography | hook, captions, chart, slide | ✅ | Vazirmatn vendored; `direction: rtl` | `unicode-bidi: plaintext` flips Latin-leading Persian lines («PR ادغام‌شده»), so don't use it. Unknown fonts fall back silently. |
| Localisation | `hook-localise.json` (fa / ar / en) | ✅ | a `lang` enum sets `dir`; Vazirmatn covers Arabic | The Arabic copy hasn't been reviewed by a native speaker. |
| Titles | hook (3 s): 7.7 cold, 2.7–3.4 warm in a batch | ◐ | GSAP pop, candy pan, title auto-fit after `fonts.ready` | Whole-title entrance, not per word. Long titles overflowed until auto-fit was added. |
| Lower third / alpha | overlay → WebM + MOV: 8.4 | ✅ | `--format webm\|mov`; the runner re-tags them bt709 | HyperFrames leaves alpha encodes untagged. The MOV is 27 MB for 5 s; the WebM is 186 KB. |
| Captions | captions (12 s, with voice): 10.1 | ✅ | whisper word timings → `shared/captions.js` (paging, Latin grouping, karaoke) | **A zero-height clip is culled silently.** Inline Latin words reorder unless they're grouped. |
| Diagram | agentic loop (8 s): 10.0 | ✅ / ◐ | SVG `stroke-dashoffset` draw-on; a pulse lights each node | Fixed 3-node ring; arbitrary graphs need a layout pass. A **zero-size clip box is also culled**. |
| Chart / counter | 24 days of mytodo (7 s): 4.1 | ✅ | `scaleX` bars; counter tween with `onUpdate` → `fa-IR` digits | Uses real repo numbers: 327 issues, 124 PRs, 43 specs, 17 decisions, 7 plans. |
| Terminal | EP02 demo (14 s): 9.9 | ✅ | per-character `tl.set` typing; phase pills | ⏺ falls back to ●. |
| Code diff (catalog block) | `codediff` (6 s): 14.6 *(loaded)* | ✅ | adapted from the registry block `code-diff`, details below | Regex tokenizer, not Shiki. |
| 3D | `orbit3d` (6 s): 4.4 | ✅ | Three.js on the `hf-seek` event; `window.THREE` | GSAP isn't the clock here: the scene draws from the seek time. |
| Character | puppet × 3 rows: 4.2–9.6 | ✅ | SVG rig, poses, blink schedule, mouth from the RMS envelope | **GSAP `svgOrigin` uses root-SVG coordinates**, so nested joints spin about the wrong point; the rig uses SVG transform attributes instead. |
| Episode | EP02 rebuilt (45.6 s): 31.9 | ✅ | voice, Blender loop, VHS demo, music bed, stills, overlays, 116-word captions | Static cut list (see §1). Hard cuts only. Music ducking is a keyframed volume tween, not a sidechain. |
| Formats | three aspects: 4.7–6.4; 4K via DPR: 6 | ✅ | one static file per aspect; `--resolution portrait-4k` | — |
| Stills | slides 1080×1350: 1.2 each; thumbnail 1280×720: 4.0 | ✅ | `png-sequence --fps 1` | No PDF assembly. |
| GIF | hook: 14.8 *(loaded)* | ✅ | `--format gif --fps 15` | 1.2 MB for 3 s; no animated WebP. |
| Batch | 3 hooks, native `--batch`: 10 s wall | ✅ | `-o "hook-{index}.mp4" --json`, writes `manifest.json` | `-o` needs `{index}`, or rows collide. Native batch skips our Zod layer unless you validate first. |
| Long-form | 180 s probe: 124.7 *(loaded)* | ✅ | every frame moves; captions and voice loop 4× | See §3. |

**The catalog block, adapted.** `hyperframes add code-diff` installs `compositions/code-diff.html`. To use it,
we changed the following:
- It loads GSAP **from a CDN**. That breaks our offline rule, so GSAP is now vendored.
- It bakes Shiki tokens at author time, so its content isn't data. Rows now supply `before[]` and `after[]`,
  and a small reviewed tokenizer colours them.
- It uses `innerHTML` for the gutter. That is replaced with DOM building.
- Its github-dark palette is replaced with brand tokens: coral for deletions, teal for additions, gold for
  keywords. The layout is now portrait, with a Persian title.

The engine is kept: the LCS line diff and the collapse/expand timing. Expect the same three fixes for most
blocks (CDN, baked content, palette). The registry has about 390 blocks and components: shader
transitions, chart races, chat mock-ups, code morphs and carousels. That library is HyperFrames' biggest
asset over Remotion.

**Determinism** (two renders each, compared with `framemd5`, on 0.8.137): every probe was 100% identical.

| Probe | Identical frames |
|---|---|
| hook | 90/90 |
| puppet | 152/152 |
| orbit3d (WebGL) | 180/180 |
| captions with audio | 360/360 |
| 3-minute long-form | 5,400/5,400 |

**Colour:** every H.264 output is `yuv420p`, tv range, bt709 on all three axes. The ProRes 4444 and VP9 alpha
outputs are re-tagged bt709 by `catalog.ts` with a stream copy, so there's no re-encode. The full list is in
`ffprobe-summary.txt`.

**Lint:** `hyperframes lint` reports 0 errors on every assembled project, after two fixes: `<audio>` elements
need an `id`, and a full-frame layer needs CSS `opacity: 0` before its first tween. The warnings that remain
are structural advice ("use sub-compositions", "track too dense").

**Gotchas worth knowing before you write a template:**
- **Enum `options` must be `{value, label}` objects.** Bare strings make `--strict-variables` reject every value.
- **A repeated `fromTo` on the same target needs `immediateRender: false`** (lint rule).
- **`snapshot` sends frames to Gemini vision by default when `GEMINI_API_KEY` is set.** Pass `--describe false`.
- **`add` fetches from GitHub.** `~/.hyperframes/cache` holds only the manifests.
- **Turn telemetry off** with `HYPERFRAMES_NO_TELEMETRY=1`. The runner sets it.
- **There's a built-in `__hyperframes.fitTextFontSize`.** We didn't use it.

**Agent skills:** `hyperframes skills` installs the HyperFrames and GSAP skills into every AI tool's
*global* directories. That conflicts with d-014 (6), one versioned `skills/` dir symlinked to Claude Code and
eve, so this session didn't install them. At 13:18 on 2026-10-06, 11 HyperFrames skills appeared globally in `~/.claude/skills` and `~/.agents/skills`. I couldn't find an auto-install path in the CLI, so the likely source is another session. They were left in place for the owner to decide. To adopt them, run `hyperframes skills` into a temporary home, copy the
skill folders into `skills/hyperframes/`, commit them at a pinned version, and symlink them per d-014.
Re-check with `hyperframes skills check`.

## 3. The ambition ladder: how far HyperFrames goes

All numbers were measured on this M4 unless marked *(extrapolated)*.

| Rung | What HyperFrames delivers | Render cost | What breaks or needs care |
|---|---|---|---|
| **Short, 50 s** | Done: the EP02 episode, 45.6 s (voice, footage, captions, overlays, music) | **31.9 s** (0.70 s/s) on a quiet machine; 94.8 s *(loaded)* | The cut list is template constants. The demo needs a held last frame (a still). |
| **3-min scene** | Done: the `longform` probe, 180 s, motion on every frame, four voice loops | **124.7 s** (0.69 s/s) at load ~20. A 60 s render took 46.7 s (0.78 s/s), so cost is linear. | Memory stays flat: peak RSS about 780 MB for 60 s and 180 s alike, plus about 256 MB per Chrome worker. **5,400/5,400 frames are deterministic.** Voice clips stay in sync at every 45.6 s boundary. |
| **5-min pilot** | Feasible as **scene-sized compositions** (one HTML per scene), rendered separately and joined with ffmpeg concat | about 3.5–6 min *(extrapolated)*, depending on load | **There's no frame-range flag**, so the "chunks" are separate scene files. One 5-min file is impractical: lint already flags dense tracks at 45 s. Sub-compositions (`data-composition-src`) are the native answer; not probed. |
| **30-min film** | Only as an **assembly of scenes**. HyperFrames renders the graphic and programmatic shots; ffmpeg assembles. | about 21–25 min of render per 30 min of output on one machine *(extrapolated, 0.69–0.78 s/s)*; scenes can run in parallel across processes | Audio sync across scene joins is ffmpeg's job, and so is determinism across concat. Authoring cost, not render cost, is the limit. |

**Against Remotion's numbers** (from `remotion.json`):
- **Long-form:** Remotion's 3.3-min probe took 188–366 s (0.95–1.85 s/s, under similar load). HyperFrames'
  3-min probe took 124.7 s (0.69 s/s). The content isn't identical: Remotion's probe had more footage.
- **With footage:** HyperFrames' 45.6 s episode ran at 0.70 s/s; Remotion's 21.8 s episode ran at 0.6–0.93 s/s.
- **Chunking:** Remotion's frame-range chunks weren't frame-identical (PSNR 36 dB, and audio 63 ms long).
  HyperFrames has no frame-range chunking at all.

**What HyperFrames should own in R1's hybrid**, where authored assets are assembled by code:
- **Programmatic and graphic shots:** titles, lower thirds (alpha), diagrams, charts, terminals, code diffs,
  and the 3D accents (Three.js) that would otherwise need Blender.
- **Captions** (proven word-level Persian karaoke) and **recurring 2D characters**. The SVG puppet holds
  identity across shots by construction, which generative video can't promise.
- **Stills:** carousels and thumbnails, from the same templates.
- **Not final assembly** of long pieces. The static-timing rule makes cut lists template edits. Use ffmpeg
  (cuts, concat, loudness) or Remotion (cut list as props) to assemble, with HyperFrames shots as inputs.

For R1's shot ledger, see §4.

## 4. Shot ledger (R1 fields)

Attempts count renders until the demo passed a visual check. Human minutes are my estimate for a person
doing the same work with the template already in hand. Template authoring is a one-off cost and isn't
included.

| Shot | Attempts | Render s (quiet) | Est. human min | What the retries were |
|---|---|---|---|---|
| hook (EP02) | 2 | 7.7 | 10 | enum options format; a lint rule |
| captions (12 s, voice) | 7 | 10.1 | 45 | zero-height clip culled; Latin word order; paging rule |
| diagram (agentic loop) | 3 | 10.0 | 30 | zero-size clip; pill sizing |
| chart (repo facts) | 2 | 4.1 | 25 | bidi on Latin-leading labels |
| terminal (EP02 demo) | 1 | 9.9 | 20 | — |
| lower third (WebM + MOV) | 1 (+1 lint fix) | 8.4 | 15 | — |
| carousel slides × 5 | 1 | 1.2 each | 15 | — |
| batch hooks × 3 | 3 | 3.3 each | 10 | `{index}` in `-o`; long-title overflow → auto-fit |
| localisation fa / ar / en | 1 | 7.7 each *(loaded)* | 10 | — |
| Three.js orbit | 2 | 4.4 | 30 | portrait camera framing |
| puppet × 3 shots | 3 | 4.2–9.6 | 90 | `svgOrigin` space; arm z-order |
| code diff (catalog block) | 2 | 14.6 *(loaded)* | 30 | line clipping |
| EP02 episode (45.6 s) | 3 | 31.9 | 120 | **blank video until clip timing was static**; the takeaway overlapped the diagram |
| long-form 180 s | 1 (+1 lint fix) | 124.7 *(loaded)* | 30 | — |

## 5. Where HyperFrames beat Remotion: evidence for revisiting d-018

These are capabilities HyperFrames proved here while `remotion.json` has them untested or partial:
- **Proven here, untested in `remotion.json`:**
  - `type.arabic` and `prod.localise`;
  - `code.syntax-highlight` (from a catalog block);
  - `fx.three` (deterministic WebGL);
  - `comp.music-ducking`.
- **Proven here, partial in `remotion.json`:** `cap.paging`, `fmt.multi-aspect`, `fmt.carousel-pdf`,
  `viz.chart` and `comp.episode` (captions and music in one render).
- **Long-form speed:** 0.69 s/s against 0.95–1.85 s/s, with **5,400-frame determinism** on a 3-minute render.
- **No build step:** a template is one HTML file, and lint and check gate it.
- **The catalog:** about 390 registry blocks and components, including shader transitions.

**Where Remotion is ahead:**
- cut lists and timing as props (HyperFrames: static media timing);
- `fx.transitions` and `fx.lottie` are proven there;
- frame-range chunking exists (though it wasn't frame-identical);
- a faster cold short render (2.5 s against 7.7 s for the hook);
- a mature preview studio.

**My recommendation:** keep d-018 for **assembly**, but route **graphic shots, captions, characters, stills and
3D accents** to HyperFrames. Revisit d-018 if these two items hold up on a quiet-machine head-to-head of
identical content:
- the speed gap;
- the catalog-adaptation pattern (three fixes per block).

## 6. Reproduce

```bash
pnpm install --store-dir <pnpm store>        # pins from packages/motion/package.json
packages/motion/hyperframes/render-all.sh        # every demo → <data dir>/renders/motion-engines/hyperframes
bun packages/motion/hyperframes/render.ts hook packages/motion/hyperframes/rows/hook.json /tmp/out square
scripts/test packages/motion                     # the gate (bun test; no tsc)
```
