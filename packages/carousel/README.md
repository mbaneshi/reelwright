# @reelwright/carousel — the carousel producer (#199)

A spec in; per language (EN, FA), out:

| File | For |
|---|---|
| `<lang>/slide-NN.png` | Instagram (1080×1350, 4:5) |
| `<lang>/linkedin.pdf` | LinkedIn document post (swipeable in the feed) — portrait only |
| `<lang>/sheet.png` | one look at every slide before posting |
| `<lang>/captions.md` | caption + hashtags, alt text per slide, LinkedIn document title |
| `<lang>/square/slide-NN.png`, `<lang>/square/sheet.png` | 1:1 post (1080×1080), when asked for |
| `<lang>/story/slide-NN.png`, `<lang>/story/sheet.png` | Stories / Reels cover (1080×1920), when asked for |

```bash
just carousel packages/carousel/examples/2026-10-04-wrong-question.json [--force]
```

Jobs land in `<data dir>/renders/carousel/<key>/` (`MYTODO_CAROUSEL_DIR`). The same spec,
avatar bytes, engine source and Chrome version give the same key, so a repeat is a cache hit
that doesn't start Chrome.

## Canvases (#205)

`"canvases": ["portrait", "square", "story"]` — any non-empty set, default `["portrait"]`, so a spec
without it renders exactly what it did before. Roles: portrait keeps `slide_en_01` / `sheet_en`;
the others are `slide_en_square_01`, `sheet_fa_story`, …

- **Square** is a compact variant, not a crop: tighter chrome, and the slide body scaled by `--k`
  (0.86, CSS `zoom`) — type, tiles, gaps and any per-block `size` from the spec alike. The body
  reflows at the scaled width, so it holds wrapped copy as well as portrait does; a stack of short
  rows is what runs out of room. Display lines are balanced (`text-wrap: balance`) so the wider
  column doesn't strand a last word. A slide that still doesn't fit fails at `validate_output`
  naming the canvas: `en square slide 4 doesn't fit`.
- **Story** is the portrait layout, header and footer included, inset 250px from the top and the
  bottom — the bands Instagram draws its progress bar, account row and reply bar over.
- Persian rules hold at every canvas (Vazirmatn, no letter-spacing, no strike).
- A layout doesn't survive a change of aspect for free: look at every canvas's sheet.

## Writing a spec

Start from `examples/` — Part 1 and Part 2 of the 2026-10-04 series, as posted. Slides are typed
blocks, never HTML (`spec.ts` is the schema):

| Block | Shape |
|---|---|
| `kicker` | a muted line above the title — the question being rejected |
| `title` | title moment: Fraunces (Vazirmatn in FA) filled with the candy gradient |
| `headline` | heavy sans, white, one `==gold==` phrase |
| `lead` | body text; `**bold**` for the part that matters |
| `card` | gradient-edge card: `label`, optional `tile`, `title`, `text`, tab `rows`; `variant: plain`, `muted` |
| `tabs` | rows of 3D Resolve tabs (`hue`) or ghost tabs; `arrows` between them |
| `steps` | glowing coloured step cards; one item = a "scene" card with a `meta` line |
| `checklist` | numbered cards with icon tiles |
| `cta` | gold pill button + a line under it |
| `video` | a clip laid into the slide; the slide becomes an MP4 (see Motion) |

Inline markup: `==gold==`, `**bold**`, `~~strike~~` (English only), `` `code` ``. Latin runs inside
Persian are isolated automatically. A long line that doesn't fit: cut copy first, then set `size`.

## Proof facts (#210)

A number on a slide comes from its source at render time, never from a hand. Put a token in any
text under `langs` (slide text, alt text, caption):

| Token | EN | FA |
|---|---|---|
| `{{fact:merged_prs}}` | `89` | `۸۹` |
| `{{fact:first_commit}}` | `2026-09-13` | `۲۲ شهریور ۱۴۰۵` |
| `{{fact:merged_prs.source}}` | `GitHub` | `گیت‌هاب` |
| `{{fact:merged_prs.as_of}}` | `2026-10-04` | `۱۲ مهر ۱۴۰۵` |

Facts today (`facts.ts` → `FACTS`; adding one = adding an entry): `merged_prs` (`gh`), `decisions`
(`ledger.jsonl`), `specs` (`docs/superpowers/specs/*.md`), `first_commit` (git).

- Read before `validate_params`; the resolved text is what's validated, rendered and hashed, so a
  changed number is a new job and an unchanged one is a cache hit. Putting `.as_of` on a slide makes
  the key change daily; leave it off when that doesn't matter.
- The values used land in `facts.json` next to the outputs and in `info.facts`.
- An unknown fact or a source that can't be read (no `gh` auth, missing ledger) fails the job at
  `validate_params`, naming the fact. There is no fallback to an old value.
- Not here: time-saved minutes. Those need the owner's own measurement record first.

## Motion (#228)

A slide can also be an MP4: what looks like a "GIF" in a pro carousel. Instagram drops a GIF's
animation, so the output is a short looping video to Instagram's publishing spec (H.264 high,
yuv420p, 30 fps, closed GOP, faststart, silent AAC, at least 3 s). Instagram carousels mix photos
and videos freely; LinkedIn document posts stay static.

| Option | What moves | Length |
|---|---|---|
| `"motion": "build"` on a slide | the pill and each block rise in, in order; step and checklist items stagger, a highlighted step pulses; RTL mirrors | last entrance + 1.8 s hold |
| a `video` block `{ "src", "height", "still" }` | a clip (e.g. Blender `device_mockup`, transparent) cropped to its visible area and fitted into a box `height` px tall | the clip + 2 s hold |

- An animated slide gets `slide-NN.mp4` **next to** `slide-NN.png`, for every canvas. The PNG stays
  what the sheet and the LinkedIn PDF use: the finished build, or the clip at `still` seconds
  (default: its last frame). **Pick the decisive moment for `still`.**
- Builds are rendered deterministically: every CSS animation is paused and seeked to each frame's
  time, then screenshotted. No wall-clock capture.
- A clip is a declared input: under an input root, at most 55 s, and its bytes join the identity.
  `build` and a `video` block can't share a slide (v1).
- Cost: about 0.25 s per frame, so a 4–5 s build is roughly 30–40 s per slide per canvas per language.

```json
{ "motion": "build", "blocks": [ { "type": "headline", "text": "What the agent ==does.==" }, { "type": "steps", "items": [ … ] } ], "alt": "…" }
{ "blocks": [ { "type": "video", "src": "<data dir>/renders/blender/device_mockup/<key>/master.mov", "height": 560, "still": 7 },
              { "type": "headline", "text": "No design app. It called a ==tool.==" } ], "alt": "…" }
```

## What it guarantees (the media contract, d-006)

- **Brand rules are refused, not rendered** (`validate_params`): no strike-through in Persian, known
  icons and hues only, alt text on every slide, ≤5 hashtags.
- **Fonts are vendored** (`fonts/`, OFL) and asserted loaded — a missing face fails at `setup`
  instead of silently rendering a fallback.
- **Fit check** (`validate_output`): content outside the canvas or taller than the frame fails the
  job. It is geometry only. It can't see a lone word stranded on its own line, so **look at the
  sheets before posting.**
- Chrome runs headless with a throwaway profile (`playwright-core` → system Chrome,
  `MYTODO_CHROME` to override). Never a real profile.

Look: decision C (2026-10-04), from mbaneshi.ir's `global.css` — see mbaneshi-ir-site#36.

Not yet: an eve tool + `content_assets` provenance (contract rule 7).
