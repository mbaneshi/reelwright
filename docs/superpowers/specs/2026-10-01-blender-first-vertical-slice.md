# First vertical slice — the title card (issue #111)

## Why this one

| Criterion | Title card | Device mockup | Animated explainer |
|---|---|---|---|
| Needed by real content now | **yes** — clip 01's hook-first cut opens on "If your data is fragmented, your AI inherits that mess", and ffmpeg can't draw text | yes, less urgent | later |
| Complexity | low — text, shapes, keyframes | medium — needs a device model asset | high — storyboard + many templates |
| Exercises the whole architecture | yes: data → schema → template → headless render → ffmpeg → `content_assets` | yes | yes |
| Hardest open risk retired | **Persian** (the biggest unknown) | video textures (already proven) | — |
| Deterministic + automatically checkable | yes: returned lines, pixel colour, poster | mostly | partly |
| Reusable | every Reel/Short, both languages, overlay variant | every screencast | — |

The device mockup is a strong second; it was not first because the Persian risk was the one that
could sink the idea, and its last unknown (video textures headless) is now already answered.

## What was built

- `packages/blender/client.ts` — `renderTemplate(name, params, {preview, force, timeoutMs})`
- `packages/blender/py/runner.py`, `py/lib.py`, `py/fa_text.py`
- `packages/blender/templates/title_card.{py,ts}` — eyebrow, 1–3 balanced title lines, accent bar,
  subtitle; staggered rise + fade per line; slow camera push-in; 9:16 / 1:1 / 4:5 / 16:9; opaque
  or transparent
- `apps/agent/agent/tools/render_title_card.ts` + one routing line
- `scripts/blender-setup` / `just blender-setup`

## Evidence (2026-10-01)

- `bun test` (packages/blender): 6 pass, incl. a real headless render.
- Eve tool `execute()` run end to end with the clip-01 Persian hook: 3 balanced lines, 13.4 s render,
  14.6 s wall, H.264 1080×1920 90 frames 3.000 s, ProRes master, poster; recorded as
  `content_assets` row `05d1e7d0-1b5c-4d2c-b1c8-8c52664ef592`.
- English, 16:9, `transparent: true`: ProRes 4444 `yuva444p12le`, composited over a test pattern
  with ffmpeg `overlay` cleanly; no mp4 (correct for an overlay).
- Poster of the Persian card: [img/2026-10-01-title-card-poster.jpg](img/2026-10-01-title-card-poster.jpg)

## Known limits of the slice
Harakat dropped; no kerning; per-line (not per-letter) animation; one visual style; brand defaults
are placeholders until the unified brand kit (mbaneshi-assets#28).

## Pre-merge hardening (2026-10-01, second pass)

| Area | Result |
|---|---|
| Idempotency | Render identity documented in `packages/blender/README.md`; repeat request = cache hit, **no Blender launch, no new `content_assets` row** (tool-level test against the real DB) |
| Determinism | Same job twice → poster, ProRes master and H.264 deliverable **byte-identical** (test A) |
| Failure contract | Every failure returns `{ ok: false, stage, error, retryable, log_tail }`; 11 stages, each covered by a test (bad params, missing Blender, missing helpers, missing font, missing Python lib, syntax error, template exception, render error, SIGSEGV, timeout, "ok but no output", corrupt output) |
| Timeout | 4 s limit on a sleeping template: structured `timeout` failure in < 15 s, no Blender process left (process-group kill), no partial media |
| Sandbox | Tested from inside Blender: network, repo `.env`, `~/.ssh`, writes to `$HOME` and `/tmp` all **denied**; agent env (DATABASE_URL) not visible |
| Colour | Bit-exact background and accent (navy, orange, white, black, transparent) in poster/master; template that switches to AgX fails `validate_scene`; deliverable now tagged BT.709 with accurate rounding |
| Persian matrix | plain, mixed Latin, digits, ZWNJ, «هٔ», explicit lines, «؟», long title, empty → all tested; harakat dropped (documented limitation); glyphs missing from the font fail the job |
| Router | `eve invoke` with gemma4:26b picked `render_title_card` for a Persian and an English request and the run ended in `content_assets`; kept as `apps/agent/evals/routing/render-title-card.eval.ts` (2/2) |
| Bug found by the router test | gemma sent the title with a literal `\n`, rendered as visible «n\» → schema now treats it as a line break; description tells the model wrapping is automatic |
| Bug found by the build | bundling broke template path resolution → fixed earlier in this PR |
| Kdenlive | Real transparent master composited by Kdenlive's own engine (melt 7.41, `qtblend`): alpha honoured, edges clean (no premultiplication fringe), accent FE7919 vs FF7A1A, 1920×1080 30 fps 60 frames. Kdenlive's UI not exercised |
| DaVinci Resolve | **Not tested** — needs the Lua bridge started by hand and a project mutation; filed as an issue |
| Performance | Blender start-up overhead ≈ 0.55 s of a 14.3 s full 9:16 3 s render (setup 0.03, build 0.1, poster 0.3, video 12.7, encode 0.35, validate 0.3); preview 1.1 s; cache hit ≈ 0.3 s (validation only). A warm Blender process isn't worth building |

`content_assets` rows from development: `d68bafd8…` (pre-balancing wrap), `05d1e7d0…` (first
version) and `dcf67afd…` (the literal-«n\» bug) are distinct artifacts, not duplicates of one
logical render — each had a different identity. `content_assets` has no lifecycle/superseded
semantics yet, so they are left as historical provenance; the question is filed as an issue.
