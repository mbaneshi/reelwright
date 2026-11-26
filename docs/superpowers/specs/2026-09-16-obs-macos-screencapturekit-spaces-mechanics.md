# OBS macOS Screen Capture — why WezTerm doesn't appear in the list (Spaces mechanics)

**Date:** 2026-09-16. **Confidence tags:** ✅ verified against a primary source (Apple docs, OBS's
own KB/source) · 📄 reported/converged across multiple independent community sources (GitHub
issues, OBS forum "SOLVED" threads) · ⚠ unverified / not found in sources checked.

Context: user's WezTerm scene in OBS 32.2.2 shows an empty Application list (only `Control
Center` and `OBS Studio`) and an empty-of-WezTerm Window list, canvas stays black. Confirmed live
that WezTerm is genuinely open — on Mission Control it has its **own dedicated Space**, separate
from the Space OBS is displayed on.

## 1. Apple's ScreenCaptureKit — the relevant API shape

📄 `SCShareableContent`'s content-fetching method takes two boolean parameters:
`excludingDesktopWindows` and `onScreenWindowsOnly` — used together as
`getShareableContentExcludingDesktopWindows:onScreenWindowsOnly:`.
[Apple Developer — Capturing screen content in macOS](https://developer.apple.com/documentation/ScreenCaptureKit/capturing-screen-content-in-macos)
⚠ The exact interaction between `onScreenWindowsOnly` and macOS Spaces isn't spelled out in the
docs surfaced in this pass — Apple's own reference doesn't explicitly document Spaces-filtering
behavior in the text checked. The practical behavior (below) is established empirically by the
OBS community instead, converging strongly enough to treat as reliable.

## 2. OBS's own KB — what it says about the three methods and the checkbox

✅ [OBS KB — macOS Screen Capture source](https://obsproject.com/kb/macos-screen-capture-source):
**Display** (whole monitor), **Application** (all visible windows of a chosen app), **Window**
(one specific window). The **"Show fullscreen and hidden windows / applications"** checkbox
reveals windows/apps that are currently *hidden* or *full-screened* in the selection list.
⚠ **The KB page does not mention Spaces/virtual desktops at all**, and doesn't address
GPU-rendered-app capture — this is a real documentation gap, not something this pass missed.

## 3. The actual, converged answer — from OBS's own GitHub issues + forum threads

📄 **This is a known, repeatedly-reported limitation, not a WezTerm-specific bug.** Multiple
independent sources converge on the same root cause:

- [GitHub issue #5824](https://github.com/obsproject/obs-studio/issues/5824) — *"macOS: captured
  windows on other Spaces move/stutter via Window Capture."* Open issue, confirms cross-Space
  capture is unreliable/broken in some form.
- [GitHub issue #9856](https://github.com/obsproject/obs-studio/issues/9856) — *"Wrong Desktop
  Space is Recorded With Mac OS Screen Capture"* — OBS intermittently captures the Space it
  started on rather than the one actually visible. **Open, unresolved, no maintainer fix posted**
  as of this pass.
- [OBS Forums — "Window Capture List Not Showing All Windows" (marked SOLVED)](https://obsproject.com/forum/threads/solved-window-capture-list-not-showing-all-windows.114449/):
  users confirmed the list only shows windows on **the same Space OBS itself is on** — moving the
  target window to OBS's Space made it appear immediately.
- [OBS Forums — "Window Capture Suddenly Not Showing Everything" (marked SOLVED)](https://obsproject.com/forum/threads/solved-window-capture-suddenly-not-showing-everything.114414/):
  a related but distinct trigger — **OBS itself running full-screen** also collapses the visible
  window/app list down to just itself and the desktop (full-screen apps on macOS get their own
  Space too, so this is the same underlying mechanism from the other direction).

**Synthesis** (📄, but converged across 3+ independent reports, treated as reliable): ScreenCaptureKit's
shareable-content enumeration, as OBS calls it, is effectively scoped to **whatever Space is
currently active/visible** — a window or app living on a *different* Space than the one OBS
occupies simply won't appear in the Window or Application list, regardless of the "Show
fullscreen and hidden windows" checkbox (that checkbox is for *hidden/full-screened apps on the
same Space*, a different thing from cross-Space visibility). This exactly matches the user's
Mission Control screenshot: WezTerm has its own separate Space; OBS is on a different one.

## 4. GPU-rendered terminal (WezTerm/Kitty/Alacritty) as a compounding factor

⚠ **No evidence found** of a ScreenCaptureKit-specific black-screen/non-enumeration bug tied to
GPU/Metal-rendered terminals. The one black-screen report surfaced (Kitty, Arch Linux forum) was
an unrelated color-scheme config issue on Linux, not a macOS capture problem. **This should be
ruled out as a factor here** — the black canvas and missing-from-list symptoms are both fully
explained by the Spaces issue alone; no need to suspect WezTerm's renderer specifically.

## What to actually do

1. **Move WezTerm to the same Space as OBS** (drag its window over, or use Mission Control) —
   temporarily, just while adding the source. Reopen the Window or Application dropdown *after*
   it's on the same Space — it should now appear. This is the most-confirmed fix across sources.
2. **Alternative**: switch to OBS's own Space (the one WezTerm lives on) before opening the
   Properties dropdown, same effect from the other direction.
3. **Make sure OBS itself isn't full-screened** while doing this — full-screen OBS collapses its
   own view of available windows/apps down to almost nothing, a separate but related trigger.
4. **Once selected, WezTerm can be moved back to its own Space** — early reports suggest the
   capture keeps working after the window relocates post-selection (the enumeration restriction
   is at selection time, not continuously) — but this isn't independently confirmed in this pass;
   verify live rather than assume.
5. If this needs to be smooth and repeatable across every recording session (moving windows
   between Spaces each time is real friction), the more durable fix is: **stop using separate
   Spaces for OBS and the apps you're capturing.** Keep OBS and WezTerm/VS Code/browser all on the
   *same* Space during recording sessions, and use Spaces for other, non-recording work instead.
6. Checking **"Show fullscreen and hidden windows / applications"** is still worth leaving on
   generally (harmless, catches a separate hidden/full-screen case), but it will **not** fix the
   cross-Space issue by itself — don't rely on it as the fix here.
