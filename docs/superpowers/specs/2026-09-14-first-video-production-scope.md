# First video-production slice — scope

Working document from an in-progress brainstorm (not yet a locked design). Captures the
full breadth of what "produce a real, engaging YouTube video from the first dideeno.ir
article" requires, tool-by-tool, before any implementation plan gets written. Explicitly
**not narrowed** — every capability named in the conversation is kept, even where the tool
choice is still open.

## Target

`dideeno-ir-site`'s one live post, `start-coding-with-ai-for-free.md` (free AI-coding-stack
walkthrough: Cline, Groq/OpenRouter/HuggingFace/Cloudflare Workers AI, things to avoid,
Termux/opencode mobile path). The article already embeds 5 inline screenshots in the MDX
body (Cline/Groq/OpenRouter/HuggingFace/Cloudflare Workers AI homepages) even though the
frontmatter schema (`content.config.ts`) has no image/video field — that gap is in the
schema, not the content.

The article's own sequence of named tools + URLs (`cline.bot`, `groq.com`,
`openrouter.ai`, `huggingface.co`, Cloudflare Workers AI, GitHub Copilot's licensing page,
DeepSeek, Freebuff, F-Droid→Termux, `opencode.ai`, plus a terminal walkthrough) is itself a
natural shot list — one cutaway per reference point, in article order.

## Craft baseline (why this isn't "record once, upload")

Research findings on what reads as professional vs. amateur tutorial content, to inform
pacing/sound parameters below rather than leave them as "add some music":

- Hook / value proposition must land in the first 15s; 1-minute retention predicts
  algorithmic push.
- Pattern-interrupt cadence: a visual change (angle/B-roll/cutaway) every **3-5s** during
  high-retention stretches, especially the first minute. Cut frequency drops after ~3min
  once context is established.
- Any talking-head stretch **>15-20s** without a cut should get a B-roll insert — this is
  also the standard fix for jump cuts (insert ≥1s of B-roll between two jump-cut segments).
- Sound design: music bed **15-20dB below dialogue** with sidechain ducking under speech;
  target **-14 LUFS integrated, -1 dBTP** for YouTube specifically. Whoosh/click SFX at
  **-18 to -24dB** ("felt, not heard") on every scene cut and text pop-up.
- Thumbnail/branding: a consistent (not identical) SFX/transition "family" and a reusable
  thumbnail template, not one-off designs per video.

**Correction to carry forward**: `mbaneshi-social-branding`'s existing `norm` step targets
**-16 LUFS** — that's the podcast/audio-only loudness norm, not YouTube's video norm
(-14 LUFS). Fix this when that step gets pulled into this pipeline; don't copy it as-is.

## Full production-stage map

### 0. Pre-production

| Need | Tool | Status |
|---|---|---|
| Shot list from the article | Pure reasoning (eve tool, no external dependency) | new, cheap |
| Concept diagrams (e.g. "what is git") | **Mermaid Chart MCP** (or `mermaid-to-excalidraw-mcp`) — text → validated, rendered diagram PNG | real, installable now |
| Reference/stock images | See ToS flag below | **decision needed** |
| Logo / thumbnail / cover design | `poster` MCP (already available — headless-Chrome render, canvas presets) | already available |

**Pinterest ToS flag — not resolved, needs your call**: `browser-use`
(github.com/browser-use/browser-use) is mechanically capable of driving a real browser
session to search Pinterest and save images. But Pinterest's Terms of Service, Developer
Guidelines, and Community Guidelines *each independently* prohibit automated scraping/
extraction ("any robot, spider, crawler, scraper... not provided by us"); enforcement is
account suspension or IP block. Not building this silently. Equivalent-capability
alternative with no ToS exposure: `browser-use` (or a plain fetch) against
**Pexels/Unsplash/Openverse** (free stock APIs with explicit programmatic-access
licensing), or generate the image directly with **mflux** (local, already in the estate)
instead of sourcing one.

### 1. Capture

- **Talking head + browser-tab inserts** — OBS via `obs-control-skill` (scenes; real,
  active, WebSocket v5, already documented with 150+ API calls). v1 only needs
  start/stop-a-named-scene's-recording, not the full PiP/transform automation.
- **Terminal recording** — **VHS** (charmbracelet/vhs), not asciinema or Terminalizer.
  VHS takes a `.tape` script (window size, theme, typing speed, the actual commands) and
  renders deterministically — no live typing, so eve can *generate* the terminal demo
  (git commands, Termux/opencode setup) as code, byte-for-byte reproducible.
  asciinema/Terminalizer both require a live human typing session — not agent-drivable
  the same way.
- **Camera movement during capture** — live OBS plugins exist
  (`obs-zoom-and-follow`, `FocusFlow`, `Zoominator` — mouse-follow zoom, hotkey-driven),
  but assume a human operating OBS live. Given this pipeline is agent-driven, post
  `zoompan` (below) is the better fit for v1 — same visual effect, fully scriptable.

### 2. Post-production

- **Cut** (silence removal) — `auto-editor`, already real in `mbaneshi-social-branding`/`~/obs`.
- **Captions** — `whisper.cpp`/`WhisperKit`, already in estate. Burn-in must go through
  **Remotion** on this machine specifically — this Mac's `ffmpeg` lacks
  `--enable-libass`, so standard `.ass` caption burn-in doesn't work; already confirmed
  and worked around once via Remotion (verified correct Persian RTL rendering).
- **Animation / motion graphics** (title cards, lower-thirds, logo stings) — **Remotion or
  HyperFrame** — reuse `OpenMontage`'s existing wiring (already composes via
  Remotion/HyperFrames/ffmpeg together) rather than re-litigating mpos's own unresolved
  Remotion-vs-HyperFrames audit dispute.
- **Text overlays** — `ffmpeg drawtext` for simple burns, Remotion for anything animated.
- **Overlay/PiP compositing** — `ffmpeg overlay` filter (talking head over browser capture).
- **Camera move / zoom-punch-in / focus** — `ffmpeg zoompan`, expression-driven
  (`z='zoom+0.001'` per frame) combined with `crop`+`scale`. Known gotcha to build in from
  day one: feed `zoompan` an upscaled intermediate before scaling down or it jitters from
  integer pixel rounding; correct filter order is `scale → zoompan → format=yuv420p`,
  with overlays/text applied *after* the motion filters, never before.
- **Diagram inserts** — the rendered PNGs from step 0, composited as ordinary B-roll cutaways.
- **Sound design** — see craft-baseline numbers above; encode as actual filter/mix
  parameters, not "add some music."
- **Pacing** — pattern-interrupt cadence above is what step 1's browser/terminal/diagram
  cutaways are *for*, driven by the article's own reference order.

### 3. Output

- **Multi-ratio export** (16:9/9:16/1:1) — `reel.sh`'s existing 3-profile output, already
  verified end-to-end on a real clip.
- **Thumbnail/cover** — `poster` MCP.
- **Publish** — `content-os`'s Postiz integration (30+ platforms) or `~/bin/outbox`
  (Telegram, approval-gated, already shipped, 21 tests).

## Not yet decided

1. Pinterest ToS call (above) — pick the stock-API/mflux alternative, or explicitly accept
   the scraping risk.
2. Exact DB shape for tracking one video's assets through this many stages — likely a
   `content` domain, generic bucket per the existing architecture principle
   (`content_items` + `content_assets` with an `asset_type` string), not decided in detail yet.
3. Per-platform derivation logic (turning the finished video/article into
   platform-specific posts using mpos's `algorithm.md`/`content-archetypes.md` per
   platform) — scoped in conversation, not detailed here; separate pipeline stage after
   the video itself exists.
4. Whether live-OBS camera-move plugins or post-`zoompan` wins for v1 — leaning
   `zoompan` for agent-drivability, not finalized.

## Estate reuse — what's already real vs. genuinely new

**Already real, just needs an eve tool wrapper**: `obs-control-skill`, `reel.sh`,
`auto-editor`, `whisper.cpp`/`WhisperKit`, `poster` MCP, OpenMontage's Remotion/HyperFrame
composition, `content-os`'s Postiz publishing, `~/bin/outbox`.

**Genuinely new to this estate**: diagram-MCP integration (Mermaid Chart or
`mermaid-to-excalidraw-mcp`), VHS-driven terminal demos, `zoompan` camera-move parameters,
sound-design mix parameters (ducking/LUFS/SFX levels) as encoded tool parameters rather than
manual post-production judgment.
