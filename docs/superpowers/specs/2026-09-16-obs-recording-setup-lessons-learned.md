# OBS recording setup — lessons learned (live session)

**Date:** 2026-09-16. Consolidates what was actually discovered hands-on while setting up OBS for
"coding for non-technicals," on top of the two research passes it's grounded in:
`2026-09-15-obs-scene-organization-for-coding-tutorials.md` and
`2026-09-16-obs-macos-screencapturekit-spaces-mechanics.md`. This file is the practical checklist;
those two are the why.

## Source type

- **Use `macOS Screen Capture`, not the deprecated `Window Capture`/`Display Capture`** — this
  OBS build (32.2.2, macOS) lists the legacy ones under "Deprecated" in Add Source. The modern
  source has a **Method** dropdown with three options:
  - **Display** — whole physical monitor. Use for a scene like `all-screen` where showing the
    entire desktop is the point.
  - **Window** — one specific window instance, locked to it at selection time. Clean, precise.
    **Used for `wezterm` and `vscode`** — the right call when there's exactly one window you
    care about and you want nothing else ever bleeding in.
  - **Application** — follows an app by process identity across whatever windows it opens. More
    forgiving if the app's window closes/reopens, less precise if multiple windows of the same
    app could exist.
- **`Fit to screen`** (right-click a source → Transform) fixes messy manual pixel-dragging —
  snaps a source to fill the canvas exactly instead of eyeballing crop handles.

## The Spaces bug — confirmed live, real and repeatable

- **Root cause**: OBS's window/app enumeration for `macOS Screen Capture` is scoped to whichever
  macOS Space is currently active. A target app living on a *different* Space than OBS simply
  never appears in the Window or Application list — not a permissions issue, not an app-specific
  rendering quirk (ruled out GPU-terminal theories specifically for WezTerm — no evidence).
  Confirmed against two open OBS GitHub issues (#5824, #9856) and two "SOLVED" forum threads.
- **The "Show fullscreen and hidden windows / applications" checkbox does NOT fix this** — it
  only surfaces hidden/full-screened apps *on the same Space*, a different case. Don't rely on it
  for a cross-Space problem.
- **The actual fix, verified live tonight**: put OBS and every capture-target app (WezTerm,
  VS Code, the recording browser) on the **same Space** before adding/selecting the source.
  Confirmed working — all four now live together on one Space.
- **Durable practice going forward**: don't spread OBS and its capture targets across separate
  Spaces at all. Keep one Space as "the recording desk" and do unrelated work on other Spaces.

## Scene organization decisions made tonight

- **One scene per app/purpose** (`wezterm`, `vscode`, `browser`, `me`, `tab-for-git`, `all-screen`,
  `intro`, `outro`) — not multiple sources toggled for visibility inside one scene. Confirmed by
  research as the right pattern for a solo, beginner-friendly tutorial needing to cut between
  "me talking," "the code," "the terminal," "a browser reference."
- **Two valid, different patterns for browser capture ended up coexisting — pick one on purpose**:
  - `tab-for-git`: a single clean Browser Source pointed at one URL, full-bleed, no browser chrome.
  - `browser`: whole-Chrome-window capture via `macOS Screen Capture`, tab bar and address bar
    visible, switched live by actually clicking tabs.
  Neither is wrong; they read differently (polished/produced vs. authentic/relatable). Decide
  which is *the* pattern for this video rather than leaving both active by accident.
- **The `browser` scene uses a Guest Chrome profile** — good hygiene, keeps the recording browser
  fully separate from the personal logged-in session; no risk of a personal tab, bookmark, or
  notification bleeding into frame. Worth doing for any future whole-window browser capture too.

## Pre-recording checklist (learned the hard way tonight)

- [ ] Confirm the actual content is loaded before recording — a `vscode` scene showing the blank
      "Get Started" welcome screen instead of the real project is an easy thing to record by
      accident.
- [ ] Confirm OBS and every capture-target app share one Space.
- [ ] Confirm OBS itself isn't full-screened (collapses its own visible-window list, same
      underlying mechanism as the Spaces bug, from the other direction).
- [ ] Encoder set to **Apple VT H264 (hardware)**, not x264 — frees CPU headroom for running
      camera + editor + terminal + browser captures simultaneously (from the earlier research
      pass, not re-verified live, but worth checking once before a real take).
- [ ] Mic added explicitly per-scene (or via a shared nested "Cam Frame" scene), not left on a
      Global Audio Device — avoids inconsistent audio across scene switches.
