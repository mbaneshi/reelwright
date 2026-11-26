# OBS scene/source organization for coding tutorials — research

**Date:** 2026-09-15. **Confidence tags:** ✅ verified against a primary source (OBS's own docs/KB)
· 📄 reported by a secondary source (forums, blogs, streamer guides) · ⚠ unverified/conflicting.

Context: live-recording "coding for non-technicals" on macOS, OBS 32.2.2. Existing scene list:
`recording`, `me`, `tab-for-git`, `all-screen`, `life-os`, `intro`, `outro`. Adding VS Code,
WezTerm, and more browser tabs — this asks how to organize that addition properly.

## 1. Window Capture vs. Display Capture on macOS

📄 **Window Capture is the generally weaker performer on macOS specifically** — multiple
sources describe it as less performant there than on Windows/Linux, unlike Display Capture.
✅ **Display Capture on macOS runs via ScreenCaptureKit** (macOS 12.3+) — good performance,
correct Retina scaling. [OBS Window Capture guide](https://obsproject.com/kb/window-capture-sources),
[OBS Versions — Window Capture](https://obs-versions.com/blog/obs-window-capture-guide),
[OBS Versions — Display Capture](https://obs-versions.com/blog/obs-display-capture-guide)

**The actual trade-off**: Window Capture shows *only* the selected app, clean, even with other
windows on top — better for a tutorial where you don't want desktop clutter visible. Display
Capture is faster/more reliable on macOS but shows the whole screen (or requires cropping).
📄 Consensus for tutorial content specifically: **Window Capture for individual apps (VS Code,
WezTerm, a browser window) when the content needs to stay clean of desktop chrome; Display
Capture when you genuinely want the full monitor** (e.g. an `all-screen` scene, which the user
already has separately).
✅ **Permission requirement, macOS-specific**: Screen Recording permission must be granted to OBS
under System Settings → Privacy & Security → Screen Recording — a real, common setup gotcha,
independent of which capture type is used.

## 2. Scene-per-app vs. multiple sources in one scene

✅ A **Scene** is a collection of Sources; switching Scenes is OBS's core unit for changing what's
live. [OBS Scenes/Sources explained](https://obs-versions.com/blog/obs-scenes-sources-explained)
📄 For a solo, beginner-friendly tutorial needing to move between "me talking," "the code,"
"the terminal," and "a browser reference," the dominant pattern in streamer/educator guides is
**one Scene per distinct context**, switched via hotkey — matches the "recording"/scene-per-state
convention (start/action/end scenes) documented across multiple streamer guides.
[Create Scenes tutorial](https://www.own3d.tv/en/blog/tutorials/how-to-create-scenes-in-obs/)

**Why not multiple Sources with visibility-toggling in one scene**: every hidden Browser/Window
Capture source can still be running in the background unless individually configured to shut down
when hidden (see the earlier live-tested finding: `Shutdown source when not visible` on Browser
sources) — stacking many live captures in one scene costs more CPU/RAM than switching between
lean, single-purpose scenes. This matches the user's own existing pattern (`tab-for-git` as its
own scene) — the right move is to extend that pattern, not fold new sources into `me`.

## 3. Audio routing: per-scene vs. global

✅ OBS's audio mixer is a **merge of global audio devices (Settings → Audio) and any scene-local
audio sources** added directly to a scene. [Duplicate audio thread](https://obsproject.com/forum/threads/muffled-and-duplicated-audio.139537/)
📄 **The standard fix for per-scene audio control** (e.g. a mic that should only be live in some
scenes, or avoiding double-counted audio when a source is nested): disable the device under
Settings → Audio → **Global Audio Devices**, then add it as an explicit Audio Input Capture
source *inside* each scene where it should be live — rather than relying on the global device,
which applies everywhere regardless of active scene.
[Per-scene audio devices — OBS Forums](https://obsproject.com/forum/threads/can-i-use-scenes-to-create-different-audio-input-profiles.154979/),
[Desktop Audio per Scene — OBS Forums](https://obsproject.com/forum/threads/solved-desktop-audio-per-scene.104548/)
⚠ **Known gotcha with nested scenes specifically**: an open OBS GitHub issue documents that
**nesting a scene containing an audio source can double the audio volume** in the parent scene.
[GitHub issue #5842](https://github.com/obsproject/obs-studio/issues/5842) — relevant if the mic
capture ends up inside a nested "Cam Frame"-style scene (§4 below) that then gets embedded
elsewhere; worth testing audio levels after any nesting change, not assuming they carry over 1:1.

## 4. Nested scenes ("Scene as a Source") vs. Groups — the reusable-element answer

✅ **Any Scene can be added as a Source inside another Scene** — this is nesting, a core, native
OBS capability, not a plugin. [Using Scenes as Sources — OBS Forums](https://obsproject.com/forum/threads/using-scenes-as-sources-in-other-scenes.74130/),
[Nested Scenes walkthrough](https://www.streamtechreviews.com/blog/nestedscenes)
✅ **The canonical use case is exactly this user's "what might go live" concern**: build a webcam
(or any reusable element) once as its own scene — e.g. a "Cam Frame" scene with the camera source
plus a border/position already set — then add *that scene* as a nested source inside `me`,
`tab-for-git`, or any future scene that needs the same camera treatment. **Change the one source
scene, and every scene that nests it updates automatically** — single source of truth, no
per-scene duplication. Also a minor performance win: OBS renders the nested scene once and reuses
it, rather than re-rendering duplicated individual sources.
✅ **Groups are different and not reusable across scenes**: a Group bundles multiple sources
*within one scene* for collective transform/visibility control (move/resize/hide them together)
— it has no existence outside that scene, unlike a nested scene.
[Groups, nested scenes, and reusable layouts](https://www.obs-studio.net/tutorials/groups-and-nested-scenes/)
(page confirms the topic exists as a named OBS concept but its own explanatory content didn't
resolve cleanly in this pass — the definition above is cross-checked against the two primary
forum/KB sources instead).

## 5. Encoder choice for local recording on Apple Silicon

✅ **Apple VT H264 (VideoToolbox, hardware) is the standard recommendation for Mac, especially
Apple Silicon** — very low CPU usage, avoids dropped frames, keeps the machine cooler; x264
(software) uses heavy CPU and on Apple Silicon specifically "wastes energy, generates heat, and
increases risk of encoder overload."
[Best OBS Encoder Settings for Apple Silicon Mac](https://salivity.github.io/obs-studio/article/best-obs-encoder-settings-for-apple-silicon-mac),
[OBS Hardware Encoding docs](https://obsproject.com/kb/hardware-encoding)
📄 **Quality**: near-indistinguishable from x264 at normal recording bitrates (6,000+ Kbps);
x264 only pulls ahead on fine-grain/film-texture preservation at low bitrates, which doesn't
apply to a screen-and-talking-head tutorial. **Practical guidance**: use VideoToolbox, set
bitrate slightly higher than you would for x264 — the CPU headroom it frees up is what keeps
multiple simultaneous captures (camera + code editor + terminal + browser) from dropping frames.

## 6. Naming and hotkeys for solo, mistake-resistant switching

📄 Standard guidance: bind the **most frequent actions only** (scene switches, mic mute) to
hotkeys first rather than over-binding everything; avoid key combinations that collide with the
OS or other running apps (VS Code and WezTerm both have their own extensive keybindings — worth
checking for collisions specifically, not just generic OS shortcuts).
[Hotkeys guide](https://streamgeeks.us/how-to-use-hotkeys-in-obs/)
📄 **Test hotkeys in a private/non-final recording pass before the real take** — called out
repeatedly across guides as the actual failure mode worth guarding against (a hotkey silently
not firing, or firing the wrong scene, discovered only after the fact).
⚠ No primary source found with an explicit scene-*naming* convention — the pattern already in
use here (`tab-for-git`, short/prefixed/purpose-named) is consistent with general best practice
(clear, distinct labels) even though no canonical naming standard is documented anywhere checked.

## Recommendations for this setup specifically

- **Add VS Code and WezTerm each as their own new Scene** (`code-vscode`, `term-wezterm`, matching
  the existing `tab-for-git` naming style) — don't add them as extra Sources inside `me`.
- **Use Window Capture for VS Code and WezTerm** (clean, no desktop clutter) — reserve Display
  Capture for `all-screen` specifically, where showing the whole monitor is the point.
- **Build the camera once as a nested "Cam Frame" scene** (camera + mic + border/position, sized
  and placed exactly once) and add *that* as a source into `me` and any future scene needing the
  same webcam treatment (e.g. a PiP over `code-vscode` later, if wanted) — this directly answers
  "organize for change in what might go live": edit the Cam Frame scene once, everything using it
  updates. Watch for the audio-doubling gotcha (§3) if the mic capture lives inside that nested
  scene — test levels after setting it up.
- **Move the mic source out of Global Audio Devices and into each scene explicitly** (or into the
  shared Cam Frame scene, nested everywhere) so audio doesn't behave inconsistently across scene
  switches.
- **Confirm the encoder is set to Apple VT H264 (hardware)**, not x264 — with camera + code editor
  + terminal + browser all potentially active across scenes, the CPU headroom matters more than
  the marginal quality difference x264 might offer.
- **For the new tabs specifically** (per the earlier live consultation): one scene per tab
  (`tab-cline`, `tab-groq`, etc.), each Browser source with "Shutdown source when not visible" +
  "Refresh browser when scene becomes active" enabled — keeps N tabs cheap instead of N live
  Chromium instances running simultaneously.
- **Bind hotkeys only for the scenes you'll actually cut to live** (`me`, `code-vscode`,
  `term-wezterm`, plus whichever `tab-*` scenes are in this video's shot list) — check for
  collisions against VS Code's and WezTerm's own keybindings specifically, not just OS shortcuts,
  and do one private test pass before the real recording.
