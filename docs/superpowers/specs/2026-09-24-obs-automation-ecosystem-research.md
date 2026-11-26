# OBS automation ecosystem — what else is possible (primary-source research)

Date: 2026-09-24. Scope: research only, no code. Context: mytodo already exposes five chat
tools (`obs_start_recording`, `obs_stop_recording`, `obs_list_scenes`, `obs_switch_scene`,
`obs_list_sources` — see `docs/superpowers/specs/2026-09-23-obs-control-chat-tools-design.md`),
a Templates page that applies scene + per-source visibility + optional auto-record
(`docs/superpowers/specs/2026-09-24-obs-templates-page-design.md`), and a recording watcher
(`apps/agent/watchers/obs-recording-watcher.ts`) that calls `GetSceneCollectionList` /
`GetCurrentProgramScene` and listens for `RecordStateChanged`.

Every claim below is cited to the repo file or vendor page that owns it. Where something is my
inference rather than a stated fact, it is marked **(inference)**.

Primary sources read:

- obs-websocket protocol spec: [`obsproject/obs-websocket` → `docs/generated/protocol.md`](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md) (5,798 lines, auto-generated from source; newest additions tagged "Added in v5.7.0")
- obs-websocket README: [`README.md`](https://github.com/obsproject/obs-websocket/blob/master/README.md)
- OBS scripting docs: [`obs-studio/docs/sphinx/scripting.rst`](https://github.com/obsproject/obs-studio/blob/master/docs/sphinx/scripting.rst)
- OBS frontend API reference: [`obs-studio/docs/sphinx/reference-frontend-api.rst`](https://github.com/obsproject/obs-studio/blob/master/docs/sphinx/reference-frontend-api.rst)
- OBS plugin docs: [`obs-studio/docs/sphinx/plugins.rst`](https://github.com/obsproject/obs-studio/blob/master/docs/sphinx/plugins.rst)
- Python SWIG bindings: [`shared/obs-scripting/obspython/obspython.i`](https://github.com/obsproject/obs-studio/blob/master/shared/obs-scripting/obspython/obspython.i)
- OBS UI strings: [`frontend/data/locale/en-US.ini`](https://github.com/obsproject/obs-studio/blob/master/frontend/data/locale/en-US.ini)
- Advanced Scene Switcher: [repo README](https://github.com/WarmUpTill/SceneSwitcher/blob/master/README.md) and [wiki](https://github.com/WarmUpTill/SceneSwitcher/wiki) (cloned in full, 58 pages)
- OBS knowledge base: [Scene Collections](https://obsproject.com/kb/scene-collections), [Profiles](https://obsproject.com/kb/profiles), [Overview](https://obsproject.com/kb/obs-studio-overview), [Multi-track audio](https://obsproject.com/kb/advanced-recording-guide-and-multi-track-audio)
- Elgato: [OBS Studio plugin article](https://www.elgato.com/us/en/explorer/products/marketplace/streamline-your-production-with-the-obs-studio-plugin-for-stream-deck/), [Marketplace listing](https://marketplace.elgato.com/product/obs-studio-35615969-830f-45c9-ba0a-1a295bba7fec)
- MCP servers: each repo's README / source, plus GitHub API metadata (stars, last commit) pulled 2026-09-24

---

## 1. OBS's native automation surfaces

OBS offers three layers, in increasing power and increasing cost:

| Layer | Runs where | Language | Install cost | Ceiling |
|---|---|---|---|---|
| obs-websocket v5 | external process, over WebSocket (port 4455) | any | none — bundled since OBS 28 | the published request/event catalog |
| Scripting | inside OBS | Python 3 / LuaJIT | drop a `.py`/`.lua` into Tools → Scripts | most of libobs + frontend API, per-frame ticks, script-defined sources (Lua) |
| Native plugin | inside OBS | C/C++ | compiled, per-platform build | everything: new sources, filters, transitions, outputs, encoders, services, Qt docks |

### 1.1 obs-websocket protocol v5

**Status.** "obs-websocket is now included by default with OBS Studio 28.0.0 and above"
([README](https://github.com/obsproject/obs-websocket/blob/master/README.md#downloads)). The
5.x server listens on port 4455 by default (same README). The spec is
[`docs/generated/protocol.md`](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md);
the repo's last commit was 2026-06-18 and requests carry "Added in vX" tags up to v5.7.0
(the Canvases additions). Current OBS release is 32.2.2 (2026-08-14, via the obs-studio GitHub
releases API).

**Protocol-level features worth knowing before the catalog** (all from the
[Message Types section](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md#message-types-opcodes)):

- **Events are pub/sub.** Clients subscribe by bitmask (`EventSubscription::General`, `Config`,
  `Scenes`, `Inputs`, `Transitions`, `Filters`, `Outputs`, `SceneItems`, `MediaInputs`,
  `Vendors`, `Ui`, `Canvases`), with high-volume ones opt-in only: `InputVolumeMeters`,
  `InputActiveStateChanged`, `InputShowStateChanged`, `SceneItemTransformChanged`
  ([EventSubscription](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md#eventsubscription)).
- **Request batches (OpCode 8)** run a list of requests "serially (in order) by the server",
  with `haltOnFailure` and an `executionType` of `SerialRealtime`, `SerialFrame`, or `Parallel`
  ([RequestBatch](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md#requestbatch-opcode-8)).
  A `Sleep` request (ms or frames) is "only available in request batches with types
  `SERIAL_REALTIME` or `SERIAL_FRAME`" ([Sleep](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md#sleep)).
  **This matters directly for templates**: a whole template (switch scene → toggle N sources →
  wait → start record) can be one atomic-ish, frame-timed batch instead of N round-trips.
- **Vendor requests** let third-party plugins/scripts register their own requests and events:
  "A vendor is a unique name registered by a third-party plugin or script, which allows for
  custom requests and events to be added to obs-websocket"
  ([CallVendorRequest](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md#callvendorrequest)).
  Plugins do this through [`lib/obs-websocket-api.h`](https://github.com/obsproject/obs-websocket/blob/master/lib/obs-websocket-api.h).
  This is the bridge to Advanced Scene Switcher (§2.1).

**Full request catalog, by category** (every request name is from the
[Requests table of contents](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md#requests)):

| Category | Requests | What it covers |
|---|---|---|
| **General** | `GetVersion`, `GetStats`, `BroadcastCustomEvent`, `CallVendorRequest`, `GetHotkeyList`, `TriggerHotkeyByName`, `TriggerHotkeyByKeySequence`, `Sleep` | Version/platform info, performance stats, custom event fan-out, plugin vendor calls, generic hotkey triggering |
| **Config** | `GetPersistentData`, `SetPersistentData`, `GetSceneCollectionList`, `SetCurrentSceneCollection`, `CreateSceneCollection`, `GetProfileList`, `SetCurrentProfile`, `CreateProfile`, `RemoveProfile`, `GetProfileParameter`, `SetProfileParameter`, `GetVideoSettings`, `SetVideoSettings`, `GetStreamServiceSettings`, `SetStreamServiceSettings`, `GetRecordDirectory`, `SetRecordDirectory` | Scene-collection + profile switching/creation, raw profile ini params, canvas/output resolution + FPS, stream destination (server/key), recording folder. Note: **no `RemoveSceneCollection`** exists. |
| **Sources** | `GetSourceActive`, `GetSourceScreenshot`, `SaveSourceScreenshot` | Is a source live/showing; screenshot any input **or scene** as base64 or to a file |
| **Canvases** | `GetCanvasList` | Multi-canvas awareness (v5.7, OBS 32-era) |
| **Scenes** | `GetSceneList`, `GetGroupList`, `GetCurrentProgramScene`, `SetCurrentProgramScene`, `GetCurrentPreviewScene`, `SetCurrentPreviewScene`, `CreateScene`, `RemoveScene`, `SetSceneName`, `GetSceneSceneTransitionOverride`, `SetSceneSceneTransitionOverride` | Program/preview scene control, scene create/delete/rename, per-scene transition override |
| **Inputs** | `GetInputList`, `GetInputKindList`, `GetSpecialInputs`, `CreateInput`, `RemoveInput`, `SetInputName`, `GetInputDefaultSettings`, `GetInputSettings`, `SetInputSettings`, `Get/SetInputMute`, `ToggleInputMute`, `Get/SetInputVolume`, `Get/SetInputAudioBalance`, `Get/SetInputAudioSyncOffset`, `Get/SetInputAudioMonitorType`, `Get/SetInputAudioTracks`, `Get/SetInputDeinterlaceMode`, `Get/SetInputDeinterlaceFieldOrder`, `GetInputPropertiesListPropertyItems`, `PressInputPropertiesButton` | **Source creation/removal**, arbitrary source settings (e.g. text content, file path, browser URL), the full audio mixer (mute, volume dB/mul, balance, sync offset, monitoring, which of the 6 tracks), and pressing a source's property buttons (e.g. a browser source's "Refresh cache") |
| **Transitions** | `GetTransitionKindList`, `GetSceneTransitionList`, `GetCurrentSceneTransition`, `SetCurrentSceneTransition`, `SetCurrentSceneTransitionDuration`, `SetCurrentSceneTransitionSettings`, `GetCurrentSceneTransitionCursor`, `TriggerStudioModeTransition`, `SetTBarPosition` | List/set transition + duration + settings, fire the Studio Mode transition, drive the T-bar |
| **Filters** | `GetSourceFilterKindList`, `GetSourceFilterList`, `GetSourceFilterDefaultSettings`, `CreateSourceFilter`, `RemoveSourceFilter`, `SetSourceFilterName`, `GetSourceFilter`, `SetSourceFilterIndex`, `SetSourceFilterSettings`, `SetSourceFilterEnabled` | **Full filter CRUD** on any source (video or audio): add, remove, reorder, configure, enable/disable |
| **Scene Items** | `GetSceneItemList`, `GetGroupSceneItemList`, `GetSceneItemId`, `GetSceneItemSource`, `CreateSceneItem`, `RemoveSceneItem`, `DuplicateSceneItem`, `Get/SetSceneItemTransform`, `Get/SetSceneItemEnabled`, `Get/SetSceneItemLocked`, `Get/SetSceneItemIndex`, `Get/SetSceneItemBlendMode` | Place an existing source into a scene, remove/duplicate it, position/scale/crop/rotate, visibility, lock, z-order, blend mode |
| **Outputs** | `GetVirtualCamStatus`, `ToggleVirtualCam`, `StartVirtualCam`, `StopVirtualCam`, `GetReplayBufferStatus`, `ToggleReplayBuffer`, `StartReplayBuffer`, `StopReplayBuffer`, `SaveReplayBuffer`, `GetLastReplayBufferReplay`, `GetOutputList`, `GetOutputStatus`, `ToggleOutput`, `StartOutput`, `StopOutput`, `GetOutputSettings`, `SetOutputSettings` | Virtual camera, replay buffer (incl. path of the last saved replay), and generic control of any named output (e.g. third-party outputs such as an NDI output — **(inference)** from the generic `StartOutput(outputName)` shape) |
| **Stream** | `GetStreamStatus`, `ToggleStream`, `StartStream`, `StopStream`, `SendStreamCaption` | Go live / end, health stats, CEA-608 captions |
| **Record** | `GetRecordStatus`, `ToggleRecord`, `StartRecord`, `StopRecord`, `ToggleRecordPause`, `PauseRecord`, `ResumeRecord`, `SplitRecordFile`, `CreateRecordChapter` | Recording incl. pause/resume, **file split** (v5.5) and **chapter markers** (v5.5) |
| **Media Inputs** | `GetMediaInputStatus`, `SetMediaInputCursor`, `OffsetMediaInputCursor`, `TriggerMediaInputAction` | Play/pause/stop/restart/next/previous (`ObsMediaInputAction` enum), seek absolute or relative, read state/duration/cursor |
| **UI** | `GetStudioModeEnabled`, `SetStudioModeEnabled`, `OpenInputPropertiesDialog`, `OpenInputFiltersDialog`, `OpenInputInteractDialog`, `GetMonitorList`, `OpenVideoMixProjector`, `OpenSourceProjector` | Studio Mode on/off, pop OBS dialogs, open fullscreen/windowed projectors on a given monitor |

**Answers to the specific "does it cover…?" questions:**

- **Scene/source creation & deletion** — yes: `CreateScene`/`RemoveScene`, `CreateInput`/`RemoveInput`
  (`CreateInput` takes `inputKind` + `inputSettings` and adds it to a scene),
  `CreateSceneItem`/`RemoveSceneItem`/`DuplicateSceneItem`
  ([Inputs](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md#createinput),
  [Scene Items](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md#createsceneitem)).
- **Filters** — yes, full CRUD + enable toggle + reorder
  ([Filters](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md#createsourcefilter)).
  Setting filter parameters requires knowing OBS's internal settings keys per filter kind;
  `GetSourceFilterDefaultSettings` is how you discover them.
- **Transitions** — yes, list/set/duration/settings, plus per-scene override and T-bar.
- **Streaming** — yes. `GetStreamStatus` returns `outputActive`, `outputReconnecting`,
  `outputTimecode`, `outputDuration`, `outputCongestion`, `outputBytes`, `outputSkippedFrames`,
  `outputTotalFrames` ([GetStreamStatus](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md#getstreamstatus)).
- **Replay buffer** — yes, start/stop/toggle/save + `GetLastReplayBufferReplay`, plus a
  `ReplayBufferSaved` event.
- **Virtual camera** — yes.
- **Media source control** — yes (play/pause/stop/restart/next/previous + seek).
- **Audio** — yes: mute, volume, balance, sync offset, monitor type, track assignment; live
  meters via the opt-in `InputVolumeMeters` event.
- **Generic hotkey triggering** — yes, **with an explicit caveat from the maintainers**:
  `TriggerHotkeyByName` (by the names `GetHotkeyList` returns, optional `contextName`) and
  `TriggerHotkeyByKeySequence` (OBS key ID + shift/ctrl/alt/cmd). Each carries the note:
  "Hotkey functionality in obs-websocket comes as-is, and we do not guarantee support if things
  are broken. In 9/10 usages of hotkey requests, there exists a better, more reliable method via
  other requests." Complexity rating 4/5
  ([TriggerHotkeyByName](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md#triggerhotkeybyname)).
- **Screenshots** — yes, of any input *or* scene, scaled 8–4096 px, format from
  `GetVersion.supportedImageFormats`, returned as base64 (`GetSourceScreenshot`) or written to
  disk (`SaveSourceScreenshot`) ([GetSourceScreenshot](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md#getsourcescreenshot)).
  Screenshotting the current program scene = screenshotting "the whole output".
- **Profile & scene-collection switching** — yes (`SetCurrentProfile`,
  `SetCurrentSceneCollection`, plus Create; profile Remove only).
- **Stream/record status** — `GetRecordStatus` returns `outputActive`, `outputPaused`,
  `outputTimecode`, `outputDuration`, `outputBytes`
  ([GetRecordStatus](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md#getrecordstatus));
  stream status as above.
- **OBS version / stats** — `GetVersion` (OBS + websocket + RPC version, `availableRequests`,
  platform) and `GetStats` (CPU %, memory MB, `availableDiskSpace`, `activeFps`,
  `averageFrameRenderTime`, render/output skipped vs total frames)
  ([GetStats](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md#getstats)).
- **Chapter markers** — `CreateRecordChapter(chapterName)`: "As of OBS 30.2.0, the only file
  format supporting this feature is Hybrid MP4"
  ([CreateRecordChapter](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md#createrecordchapter)).
  (OBS's own UI string says "Hybrid MP4/MOV only" —
  [`en-US.ini` `Basic.Main.AddChapterMarker`](https://github.com/obsproject/obs-studio/blob/master/frontend/data/locale/en-US.ini).)

**What websocket cannot do** (by absence from the catalog): delete a scene collection, add UI
(docks/menus/buttons) inside OBS, register new hotkeys, define new source/filter/transition
*types*, run per-frame logic, or touch pixels. Those live in the next two layers.

### 1.2 OBS native scripting (Python / Lua, inside OBS)

From [`scripting.rst`](https://github.com/obsproject/obs-studio/blob/master/docs/sphinx/scripting.rst):
scripting "adds support for Python 3 and Luajit 2 … allowing the ability to quickly extend, add
features, or automate the program without needing to build a native plugin module." Scripts
load via Tools → Scripts and "can be added, removed, and reloaded in real time". Bindings come
through `obspython` / `obslua`, and the docs warn to "treat the API bindings as though you were
writing a C program" (manual release, leaks/crashes possible).

Capabilities websocket does **not** have:

- **Per-frame callback**: `script_tick(seconds)` "Called every frame" (discouraged in Python
  due to the GIL); plus `timer_add(callback, ms)`.
- **Register new OBS hotkeys**: `obs_hotkey_register_frontend(name, description, callback)` —
  the script's hotkey then appears in OBS Settings → Hotkeys (and therefore in
  `GetHotkeyList` — **(inference)**).
- **Signal handlers**: `signal_handler_connect` / `_global` attach to any libobs signal on any
  source (finer-grained than websocket events).
- **Custom sources (Lua only)**: "It is possible to register sources in Lua" by filling an
  `obs_source_info` table including `video_render` (Script Sources section).
- **Render callback (Lua only)**: `obs_add_main_render_callback`.
- **Settings UI**: `script_properties()` + `obs_properties_add_button(...)` render a form with
  buttons in the Scripts dialog.
- **Frontend API**: the Python SWIG interface `%include`s `obs-frontend-api.h` when
  `ENABLE_FRONTEND` is set ([`obspython.i`](https://github.com/obsproject/obs-studio/blob/master/shared/obs-scripting/obspython/obspython.i)),
  so scripts can call `obs_frontend_*` (recording, replay, profiles, events, screenshots…).
  The dock functions take a raw `QWidget*`/`QDockWidget*`, which scripts have no Qt binding to
  create — so **custom dock panels are practically plugin-only (inference)**.

### 1.3 Native plugin SDK (C/C++)

From [`plugins.rst`](https://github.com/obsproject/obs-studio/blob/master/docs/sphinx/plugins.rst):
"Almost all custom functionality is added through plugin modules… Plugins can implement
sources, outputs, encoders, and services." Sources include "audio and video filters as well as
transitions" (Sources section). Starting point: the
[obs-plugintemplate](https://github.com/obsproject/obs-plugintemplate).

From [`reference-frontend-api.rst`](https://github.com/obsproject/obs-studio/blob/master/docs/sphinx/reference-frontend-api.rst)
(`#include <obs-frontend-api.h>`), plugin-only or plugin-grade capabilities include:

- `obs_frontend_add_dock_by_id(id, title, QWidget*)` — "Adds a dock with the widget to the UI
  with a toggle in the Docks menu" (since 30.0); `obs_frontend_add_custom_qdock`,
  `obs_frontend_add_tools_menu_item`, `obs_frontend_get_main_window`.
- Undo/redo integration: `obs_frontend_add_undo_redo_action`.
- UI translation hooks, preload/save callbacks for persisting plugin state with the scene
  collection (`obs_frontend_add_save_callback`, `_preload_callback`).
- Everything websocket exposes, in-process: `obs_frontend_recording_add_chapter`,
  `obs_frontend_recording_split_file`, `obs_frontend_take_source_screenshot`, projector,
  studio mode, T-bar, profile/collection CRUD incl. `obs_frontend_delete_profile`, etc.
- Registering **vendor requests** into obs-websocket via
  [`obs-websocket-api.h`](https://github.com/obsproject/obs-websocket/blob/master/lib/obs-websocket-api.h),
  i.e. a plugin can extend the websocket surface with anything it can do natively.

**Ceiling:** new capture types, custom GPU filters/shaders, custom transitions, custom outputs
(e.g. NDI — see DistroAV §3.5), encoders, and native UI docks. **Cost:** C/C++, per-OS builds,
ABI churn across OBS majors. For a solo creator, this layer is almost always "use someone
else's plugin", not "write one".

---

## 2. Community ecosystem

### 2.1 Advanced Scene Switcher (WarmUpTill/SceneSwitcher)

Repo: [github.com/WarmUpTill/SceneSwitcher](https://github.com/WarmUpTill/SceneSwitcher)
— 1,562 stars, last push 2026-09-23, latest release 1.36.1 (2026-08-07); binaries for Windows,
**macOS**, Linux ([README](https://github.com/WarmUpTill/SceneSwitcher/blob/master/README.md)).
Self-described: "An automation plugin for OBS Studio."

**Model.** "Macros allow you to perform a list of actions when a given set of conditions is met"
([Macros](https://github.com/WarmUpTill/SceneSwitcher/wiki/Macros)); since 1.24.0 there's also an
"else action" section; options include run-in-parallel and "Perform actions only on condition
change". Duration modifiers ("condition true for N seconds"), variables, queues, sequences,
random actions, macro docks.

**Conditions** (verbatim list from [Macros](https://github.com/WarmUpTill/SceneSwitcher/wiki/Macros)):
Audio, Clipboard, Cursor, Date and time, Display, File, Filter, Folder watch, Hotkey, Idle
detection, MIDI, Macro, Media, OBS statistics, OpenVR, Plugin state, Process, Profile, Queue,
Recording, Replay buffer, Run, Scene, Scene item order, Scene item transform, Scene item
visibility, Slide Show, Source, Streaming, Studio mode, Timer, Transition, Twitch, USB,
Variable, Video, Virtual camera, Websocket, Window title.

**Actions**: Audio, Clipboard, File, Filter, Http, Hotkey, MIDI, Macro, Media, Open Sound
Control, Plugin state, Profile, Projector, Queue, Random, Recording, Replay buffer, Run, Scene
collection, Scene item lock, Scene item order, Scene item transform, Scene item visibility,
Screenshot, Sequence, Source, Streaming, Studio mode, Switch scene, System tray notification,
Timer, Transition, Twitch, Variable, Virtual camera, Wait, Websocket, Window.

Notable condition depth: the **Video** condition can detect whether a source "contains certain
objects" (Haar cascades) or "contains text matching a given pattern", has changed / not
changed, matches an image pattern ([Video condition](https://github.com/WarmUpTill/SceneSwitcher/wiki/Video-condition)).
The **Process** condition can require the process to be "currently focussed"
([Process condition](https://github.com/WarmUpTill/SceneSwitcher/wiki/Process-condition)).
The **Audio** condition checks "how 'loud' or 'quiet' an audio source is"
([Audio condition](https://github.com/WarmUpTill/SceneSwitcher/wiki/Audio-condition)).

**External control — the key finding for mytodo.** ASS registers an obs-websocket vendor
named `AdvancedSceneSwitcher` ([Websockets wiki](https://github.com/WarmUpTill/SceneSwitcher/wiki/Websockets)):

- `AdvancedSceneSwitcherRunMacro` with `{ name, variables: [{name, value}] }` — "directly run a
  macro and (optionally) set variables".
- `AdvancedSceneSwitcherSetVariables` — set variables only.
- `AdvancedSceneSwitcherMessage` with `{ message }` — fires any macro whose Websocket condition
  matches the message (optionally as a pattern).
- Outbound: ASS emits `VendorEvent`s with `eventType: "AdvancedSceneSwitcherEvent"` that any
  websocket client (i.e. mytodo) can subscribe to.

So mytodo can call `CallVendorRequest` → ASS macro, and ASS can call back to mytodo via events or
its **Http** action. It also has a [Scripting API](https://github.com/WarmUpTill/SceneSwitcher/wiki/Scripting)
for custom conditions/actions in Python/Lua.

**Honest overlap assessment vs. mytodo's launch templates.**

| Template feature | ASS equivalent | Verdict |
|---|---|---|
| Target scene | "Switch scene" action (with transition + "wait until transition complete") | Full overlap |
| Per-source visibility overrides | "Scene item visibility" action | Full overlap |
| Optional auto-start recording | "Recording" action | Full overlap |
| One-click launch | Macro dock button ([Macro docks](https://github.com/WarmUpTill/SceneSwitcher/wiki/Macro-docks)), hotkey condition, or `RunMacro` vendor request | Full overlap — **inside OBS** |
| Fade-in record start | Worked example: [hotkey → black scene → start record → fade to scene](https://github.com/WarmUpTill/SceneSwitcher/wiki/Set-up-hotkey-to-start-and-stop-recording-with-fade-from-and-to-black) | ASS is ahead |
| Reactive rules (app focus, audio level, time, idle) | Core purpose | ASS is far ahead; mytodo has none |
| Templates as data in mytodo's DB, linked to tasks/content items, chat-invocable, versioned with the rest of the estate | Not ASS's job — its config lives in OBS's settings (export/import JSON exists: [Exporting and importing macros](https://github.com/WarmUpTill/SceneSwitcher/wiki/Exporting-and-importing-individual-macros)) | mytodo's unique value |

Bottom line: ASS already does *imperative* "launch this setup" and all *reactive* in-OBS
automation. mytodo's template system is only differentiated by **where the template lives and
what triggers it** (the content pipeline, chat, a task record) — not by what it does to OBS.

### 2.2 Existing OBS MCP servers

Searched GitHub (`gh search repos` for "obs mcp", "obs-mcp", "obs studio mcp", topic `mcp` /
`mcp-server`) and the npm registry search API for "obs mcp" / "obs-websocket mcp". Metadata
pulled from the GitHub API on 2026-09-24.

| Project | Lang | Stars | Last commit | What it exposes |
|---|---|---|---|---|
| [royshil/obs-mcp](https://github.com/royshil/obs-mcp) (npm `obs-mcp`) | TS | 132 | 2025-08-26 (≈13 months stale) | Near-1:1 wrappers of the v5 catalog, 127 tools across [`src/tools/`](https://github.com/royshil/obs-mcp/tree/main/src/tools) (`config`, `filters`, `general`, `inputs`, `media-inputs`, `outputs`, `record`, `scene-items`, `scenes`, `sources`, `streaming`, `transitions`, `ui`), e.g. `obs-trigger-hotkey-by-name`, `obs-create-record-chapter`, `obs-get-source-screenshot`, `obs-call-vendor-request`. GPL-2.0. Most-starred, but idle. Author is a known OBS-plugin developer. |
| [ironystock/agentic-obs](https://github.com/ironystock/agentic-obs) | Go | 35 | 2026-04-18 | 81 curated tools in 9 groups + meta tools to enable/disable groups at runtime, 4 resources, 14 prompts (`stream-launch`, `stream-teardown`, `audio-check`, `health-check`, …), **"Scene Presets"** (`save_scene_preset`, `apply_scene_preset` — "Save current scene source states as a named preset"), periodic "screenshot sources" for AI visual monitoring, "Automation Rules" (event-triggered/scheduled), TUI + web dashboard ([README](https://github.com/ironystock/agentic-obs/blob/main/README.md)). MIT. **Its Scene Presets are conceptually the same thing as mytodo's templates.** |
| [xDarkzx/OBS_MCP](https://github.com/xDarkzx/OBS_MCP) (PyPI `obs-mcp`) | Python | 7 | 2026-09-15 | "148 tools cover the entire obs-websocket v5 protocol" plus "pipeline tools" such as `clean_audio_input` (builds Noise Gate → Noise Suppression → Compressor) and `diagnose_av_health` ([README](https://github.com/xDarkzx/OBS_MCP/blob/main/README.md)). Apache-2.0. Active. |
| [dearlordylord/obs-mcp](https://github.com/dearlordylord/obs-mcp) (npm `@firfi/obs-mcp`) | TS | 0 | 2026-09-13 | "MCP server for OBS Studio automation and read-only resources through obs-websocket" ([README](https://github.com/dearlordylord/obs-mcp/blob/main/README.md)). Active, unproven. |
| [cdavis-code/obs_websocket_workspace](https://github.com/cdavis-code/obs_websocket_workspace) (npm `@unngh/obs-mcp`) | Dart | 21 | 2026-09-10 | MCP server "compiled from Dart" on top of a Dart obs-websocket client (npm description). |
| [LarsCanGit/OBS-MCP](https://github.com/LarsCanGit/OBS-MCP) (npm `obs-mcp-server`) | JS | 1 | 2026-03-25 | Basic obs-websocket control. |
| [ITchrisDEB/obs-studio-mcp](https://github.com/ITchrisDEB/obs-studio-mcp) | Rust | 1 | 2026-07-30 | "full obs-websocket 5.x coverage (147 tools 1:1)", Linux-focused. |
| [aaronckj/obs-studio-mcp](https://github.com/aaronckj/obs-studio-mcp) | Python | 1 | 2026-07-28 | Scenes, sources, audio, streaming, recording, overlays, stats. |

No `@modelcontextprotocol/*` official OBS server exists (npm search returned only the SDK
packages). Observation: the ecosystem has converged on two shapes — "1:1 wrap all ~150 requests"
(royshil, xDarkzx, ITchrisDEB) and "curated + workflow tools" (agentic-obs, xDarkzx's pipelines).
The 1:1 shape is known to be token-heavy and hard for a model to choose among; agentic-obs's
runtime tool-group toggling exists precisely to cope with that **(inference from its design)**.

### 2.3 Client libraries

The obs-websocket README's "Client libraries (for developers)" list
([README](https://github.com/obsproject/obs-websocket/blob/master/README.md#client-libraries-for-developers)):

- Python: [simpleobsws](https://github.com/IRLToolkit/simpleobsws) (asyncio, 3.7+), [obsws-python](https://pypi.org/project/obsws-python) (non-asyncio, 3.10+)
- Rust: [obws](https://github.com/dnaka91/obws)
- Godot 4: [obs-websocket-gd](https://github.com/you-win/obs-websocket-gd)
- JavaScript (Node + web): [obs-websocket-js](https://github.com/obs-websocket-community-projects/obs-websocket-js) — what mytodo uses; npm latest 5.0.8 (2026-03-14)
- C (via obs-websocket-js): [v8-libwebsocket-obs-websocket](https://github.com/dgatwood/v8-libwebsocket-obs-websocket)
- Go: [goobs](https://github.com/andreykaipov/goobs)
- Dart/Flutter: [obs_websocket](https://github.com/faithoflifedev/obs_websocket)
- Java: [obs-websocket-java](https://github.com/obs-websocket-community-projects/obs-websocket-java)

The same README lists end-user client software built on the protocol: Macro Deck, Touch Portal,
Twitchat, OBS-web, Streamer.bot, Deckboard, OBS Blade, Aitum, Kruiz Control, Bitfocus Companion,
MacroGraph, MATRIC. obs-websocket-js remains the right choice for a Bun/TS estate — no reason to
switch.

### 2.4 Elgato Stream Deck — official OBS Studio plugin

Marketplace listing: "OBS Studio" by Elgato, version 3.0.3.31, updated Jun 3, 2026, requires
Stream Deck 6.9+, Mac and Windows
([Marketplace](https://marketplace.elgato.com/product/obs-studio-35615969-830f-45c9-ba0a-1a295bba7fec)).
Actions, quoted from Elgato's
[plugin article](https://www.elgato.com/us/en/explorer/products/marketplace/streamline-your-production-with-the-obs-studio-plugin-for-stream-deck/):

- **Broadcast**: Stream; Record ("Record Pause lets you pause an active recording without
  ending it"); Virtual Camera; Replay Buffer; Save Replay; Studio Mode ("Queue up your next scene
  before pushing it live"); Preview Scene ("Push your preview scene live"); **Chapter Marker**
  ("Insert markers during recordings for easier editing later"); Screenshot ("Capture your
  current output scene instantly").
- **Scene & source**: Scene; Scene Collection; Profile; Source (show/hide); Filter ("Toggle
  source filters on or off"); Transition.
- **Audio**: Mute ("toggle, push-to-mute, or push-to-talk"); Media ("Control playback for media
  sources"); Audio Mixer Volume (dials on Stream Deck + / GALLEON 100 SD).
- **Multi Actions**: the plugin supports Stream Deck Multi Actions — triggering multiple
  commands with a single tap (same article; Elgato's example is one key that switches to a
  "starting soon" scene, starts background music, and mutes the mic — seen in a search snippet
  of Elgato's help center, which itself was not directly readable, see below).
- Keys give live state feedback: "Your keys update live — so you always know what's muted,
  what's recording, and what's on screen" ([product page](https://www.elgato.com/us/en/s/obs-studio-plugin-for-stream-deck)).

(The help-center article [360028239431](https://help.elgato.com/hc/en-us/articles/360028239431-Elgato-Stream-Deck-OBS-Studio-Integration)
returned 403 behind a bot wall and could not be read directly.)

**UX takeaway.** A Stream Deck "Multi Action" is exactly a launch template. The professional
pattern is: (a) one physical key per show-state, (b) **live state feedback on the key**, and
(c) chapter markers + screenshots as first-class one-tap actions during recording. mytodo's
Templates page has (a) but not (b) or (c).

---

## 3. What working creators actually automate (per OBS's own docs)

### 3.1 Scene Collections and Profiles

- "Scene Collections save all Scenes and Sources that have been added to it"; suggested uses:
  "Reduce the number of scenes in your list" and "Different collections for different streams";
  examples include separating podcast recordings from gaming streams or an overlay-free
  recording-only version. "Scene Collections do not store output settings. Use Profiles"
  ([Scene Collections KB](https://obsproject.com/kb/scene-collections)).
- "A Profile saves … a solid chunk of OBS Studio settings, primarily related to outputs": stream
  settings, video settings (incl. canvas resolution), all output settings; "Profiles do NOT store
  your Scenes". Suggested: per-platform profiles (Twitch vs YouTube), per-quality (1080p vs 4K),
  per-environment ([Profiles KB](https://obsproject.com/kb/profiles)).

Implication: a real "show format" = **(profile, scene collection, scene, source states)**.
mytodo's templates currently cover only the last two. Both first two are switchable via
websocket (`SetCurrentProfile`, `SetCurrentSceneCollection`). Caveat: switching a collection
reloads every source, so it belongs at the start of a session, not mid-take **(inference)**.

### 3.2 Studio Mode

"Activating Studio Mode allows you to change your Scenes in the background without your viewers
being able to see you making those changes" ([OBS Overview KB](https://obsproject.com/kb/obs-studio-overview)).
Websocket: `SetStudioModeEnabled`, `SetCurrentPreviewScene`, `TriggerStudioModeTransition`,
`SetTBarPosition`. For a solo recorder (not live), Studio Mode matters less — its value is a
"stage the next template in preview, then commit" flow.

### 3.3 Replay Buffer

OBS UI strings define it: "Enable Replay Buffer", "Maximum Replay Time", "Maximum Memory",
"Automatically start replay buffer when streaming", "Keep replay buffer active when stream stops",
and "Replays cannot be saved while recording is paused"
([`en-US.ini`](https://github.com/obsproject/obs-studio/blob/master/frontend/data/locale/en-US.ini)).
The overview KB notes the save hotkey "must be set under the Hotkeys section"
([Overview KB](https://obsproject.com/kb/obs-studio-overview)). Frontend API:
`obs_frontend_replay_buffer_save`, `obs_frontend_get_last_replay`
([frontend API](https://github.com/obsproject/obs-studio/blob/master/docs/sphinx/reference-frontend-api.rst)).
Websocket gives `SaveReplayBuffer` + `GetLastReplayBufferReplay` + `ReplayBufferSaved` event —
i.e. an agent can "clip that" and immediately get the file path to hand to an editing step.

### 3.4 Recording: multi-track audio, file splitting, chapters

- Multi-track: "record multiple audio track (up to 6)"; "Not all recording formats (container)
  allow for multi track audio. We suggest using mkv (you can remux later to mp4)"; per-source
  track assignment via Advanced Audio Properties; "editors with support for multiple audio
  tracks will allow you to manage each track separately"
  ([Multi-track KB](https://obsproject.com/kb/advanced-recording-guide-and-multi-track-audio)).
  Websocket: `SetInputAudioTracks`.
- Automatic file splitting ("Split by Time", "Split by Size", "Only split manually") and Hybrid
  MP4/MOV formats are built-in settings ([`en-US.ini`](https://github.com/obsproject/obs-studio/blob/master/frontend/data/locale/en-US.ini));
  ASS's own wiki notes its record-splitting macro recipe is obsolete because "Since OBS 28 the
  option to split recordings based on various parameters is built in"
  ([ASS wiki](https://github.com/WarmUpTill/SceneSwitcher/wiki/Automatically-split-recording-of-stream-into-chunks)).
- Chapter markers: Hybrid MP4 (§1.1).

### 3.5 NDI

OBS itself does not ship NDI. The maintained plugin is **DistroAV** (the continuation of
obs-ndi — `obs-ndi/obs-ndi` and `Palakis/obs-ndi` both redirect to it): 4,540 stars, last push
2026-08-23. Features: "NDI Source — Receive NDI video and audio in OBS", "NDI Output — Transmit
OBS video and audio to NDI", "NDI Filter (a.k.a. NDI Dedicated Output) — Transmit a single OBS
source or scene audio to NDI"; macOS install via `brew install --cask distroav/distroav/distroav`
([DistroAV README](https://github.com/DistroAV/DistroAV)). Relevant only if a second machine or
phone camera enters the setup.

### 3.6 Common automation patterns (from ASS's wiki, written by/for OBS automators)

From the [wiki sidebar's example guides](https://github.com/WarmUpTill/SceneSwitcher/wiki):

- **Show webcam only when speaking** (audio-level condition → scene item visibility).
- **Podcast auto-switching**: per-speaker scenes, wide shot when multiple people speak
  ([Variables → Example "Podcast"](https://github.com/WarmUpTill/SceneSwitcher/wiki/Variables)).
- **Process/app-based switching** ([Process condition](https://github.com/WarmUpTill/SceneSwitcher/wiki/Process-condition),
  [League of Legends example](https://github.com/WarmUpTill/SceneSwitcher/wiki/League-of-Legends-process-based-scene-swtich)),
  and switching away when a game capture's window disappears.
- **Detect elements on screen and hide them automatically** (video pattern/OCR → overlay) —
  directly relevant to hiding secrets/notifications in coding tutorials.
- **Hotkey start/stop recording with fade from/to black.**
- Timed visibility toggles, cycling scenes, media playlists with interruptions, "Start other
  programs when starting OBS", refresh browser source via hotkey, "Switching scenes for Aitum
  Vertical plugin" (vertical-video canvas).

---

## 4. Capability table

"Used" reflects the five chat tools, the Templates page spec, and the recording watcher.
All request names are from [`protocol.md`](https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md).

| OBS capability | Used by mytodo? | obs-websocket v5 | Notes |
|---|---|---|---|
| Scene switching | **Yes** | Yes — `SetCurrentProgramScene`, `GetSceneList`, `GetCurrentProgramScene` | Also `SetCurrentPreviewScene` for Studio Mode |
| Source visibility toggling | **Yes** (templates) | Yes — `SetSceneItemEnabled` (+ `GetSceneItemList`, `GetSceneItemId`) | Needs `sceneItemId`, not name; batch these |
| Source creation/removal | No | Yes — `CreateInput`/`RemoveInput`, `CreateSceneItem`/`RemoveSceneItem`/`DuplicateSceneItem`, `CreateScene`/`RemoveScene` | Enables "generate a scene from a spec"; `SetInputSettings` edits e.g. text/URL/file |
| Source transform (position/crop) | No | Yes — `SetSceneItemTransform`, `SetSceneItemIndex` | Layout-as-data |
| Filter control | No | Yes — `CreateSourceFilter`, `SetSourceFilterEnabled`, `SetSourceFilterSettings`, `RemoveSourceFilter`, `SetSourceFilterIndex` | Settings keys are per-kind and undocumented; read via `GetSourceFilterDefaultSettings` |
| Transition control | No | Yes — `SetCurrentSceneTransition`, `SetCurrentSceneTransitionDuration`, `SetSceneSceneTransitionOverride` | Natural template field |
| Start/stop recording | **Yes** | Yes — `StartRecord`, `StopRecord`, `GetRecordStatus` | Watcher already consumes `RecordStateChanged` |
| Pause/resume, split file | No | Yes — `PauseRecord`, `ResumeRecord`, `SplitRecordFile` | Split per-segment files per lesson/section |
| Chapter markers | No | Yes — `CreateRecordChapter` | Hybrid MP4 only; high value for editing pipeline |
| Start/stop streaming | No | Yes — `StartStream`, `StopStream`, `GetStreamStatus` | `SetStreamServiceSettings` can set destination/key |
| Replay buffer | No | Yes — `StartReplayBuffer`, `SaveReplayBuffer`, `GetLastReplayBufferReplay`; event `ReplayBufferSaved` | "Clip that" → file path |
| Virtual camera | No | Yes — `StartVirtualCam`, `StopVirtualCam`, `GetVirtualCamStatus` | For calls/interviews |
| Media source playback | No | Yes — `TriggerMediaInputAction`, `SetMediaInputCursor`, `GetMediaInputStatus` | Intros/outros/b-roll |
| Audio mute/volume | No | Yes — `SetInputMute`, `ToggleInputMute`, `SetInputVolume`, `SetInputAudioSyncOffset`, `SetInputAudioTracks`; event `InputVolumeMeters` | Mic-muted-while-recording guard is a classic failure mode |
| Hotkey triggering (generic) | No | Yes, **as-is** — `GetHotkeyList`, `TriggerHotkeyByName`, `TriggerHotkeyByKeySequence` | Maintainers: "In 9/10 usages … there exists a better, more reliable method" |
| Screenshot capture | No | Yes — `GetSourceScreenshot` (base64), `SaveSourceScreenshot` (file) | Scene or input; enables agent "look before you record" and thumbnails |
| Stream/record status & stats | Partial (record state via event) | Yes — `GetStreamStatus`, `GetRecordStatus`, `GetStats`, `GetOutputStatus` | Disk space, dropped frames, CPU, render time |
| Profile / scene-collection switching | Partial (reads collection list) | Yes — `SetCurrentProfile`, `SetCurrentSceneCollection`, `CreateProfile`, `CreateSceneCollection` | No `RemoveSceneCollection` |
| Studio Mode | No | Yes — `SetStudioModeEnabled`, `TriggerStudioModeTransition`, `SetTBarPosition` | Low value for solo recording |
| Projectors | No | Yes — `OpenSourceProjector`, `OpenVideoMixProjector`, `GetMonitorList` | e.g. a teleprompter-style fullscreen preview |
| Batched/timed sequences | No | Yes — `RequestBatch` (OpCode 8) + `Sleep` | Makes a template one frame-accurate operation |
| Third-party plugin control | No | Yes — `CallVendorRequest` (e.g. ASS `AdvancedSceneSwitcherRunMacro`) | Bridge to in-OBS automation |
| New dock/UI in OBS, new hotkeys, custom sources/filters | No | **No** | Scripting (hotkeys, Lua sources) or native plugin (docks, filters, outputs) |

---

## Recommendation

Ranked by leverage for a solo creator whose north star is "the mechanics run through code, not
manual repetition" — i.e. what most reduces *post-production* work and *failed takes*, not what
looks most impressive in chat.

1. **Chapter markers + split-file as first-class chat/pipeline actions** (`CreateRecordChapter`,
   `SplitRecordFile`). This is the cheapest capability with the highest downstream payoff: it
   turns a raw recording into a pre-segmented asset the editing step can consume without
   scrubbing. It's two thin wrappers in the existing `withObs` shape. Prerequisite: switch the
   recording format to Hybrid MP4 (a one-time OBS setting). Elgato ships "Chapter Marker" as a
   one-tap Stream Deck action, which is a decent signal that working creators actually use it.
   Pair it with the recording watcher so chapter names/timestamps are also logged in mytodo's DB
   against the content item — that joins OBS to the content pipeline, which nothing else in the
   ecosystem does.

2. **Pre-flight check = `GetStats` + `GetInputMute`/`InputVolumeMeters` + `GetSourceScreenshot`,
   run automatically when a template launches.** Failed takes (muted mic, 2 GB disk left, wrong
   window captured, a notification on screen) are the most expensive solo-creator failure,
   and websocket exposes everything needed to catch them: disk space and dropped frames from
   `GetStats`, mute/volume state, and a base64 screenshot of the program scene that the agent
   can actually *look at* before recording starts. agentic-obs's `stream-launch` /
   `health-check` prompts and xDarkzx's `diagnose_av_health` show others converging on the
   same idea. This is also where mytodo's LLM adds something ASS and Stream Deck cannot.

3. **Adopt Advanced Scene Switcher alongside mytodo, not instead of it — and split
   responsibilities by trigger type.** ASS already covers everything *reactive and
   in-OBS* (audio-level webcam switching, app-focus switching, on-screen-element hiding,
   fade-to-black recording, dock buttons), with a maintained codebase (release 1.36.1, pushed
   yesterday) and macOS support. Rebuilding any of that in mytodo would be the "rebuild instead
   of reuse" regression the estate survey warns against. The clean seam: **mytodo owns
   *intent* (which content item, which show format, when), ASS owns *reflexes* (frame/audio-rate
   reactions)**. The integration is one generic tool — `CallVendorRequest` with
   `AdvancedSceneSwitcherRunMacro` + variables — and one event subscription for
   `AdvancedSceneSwitcherEvent`. Keep mytodo's launch templates (they're data in the estate DB,
   linkable to tasks); let a template optionally name an ASS macro to run.

4. **Upgrade templates from "scene + visibility" to "show format": profile + scene collection +
   transition + mic/audio state, executed as one `RequestBatch`.** OBS's own docs define show
   formats this way (collections for "different streams", profiles for output settings), and
   Stream Deck's Multi Action is the same concept. Executing the template as a
   `SerialFrame`/`SerialRealtime` batch with `haltOnFailure` makes it atomic-ish and
   frame-timed, and `Sleep` inside the batch gives fade-in-before-record timing without
   client-side timers. Add live state feedback to the Templates page (subscribe to
   `CurrentProgramSceneChanged`, `RecordStateChanged`, `InputMuteStateChanged`) — the one
   thing that makes a Stream Deck key trustworthy and mytodo's page currently lacks.

5. **Replay buffer "clip that" (`SaveReplayBuffer` → `GetLastReplayBufferReplay`)** —
   mid-priority. For a recorder (not a streamer) it's less central, but for live coding
   sessions it's the lowest-friction way to capture short-form clip candidates, and it yields a
   file path the pipeline can route straight to a shorts/editing step.

**Explicitly *not* recommended now:**

- **Generic hotkey triggering.** The maintainers themselves say that in "9/10 usages … there
  exists a better, more reliable method", and every hotkey-bound action already has a dedicated
  request. The only real use is triggering hotkeys registered by third-party plugins/scripts that
  expose nothing else; ASS's vendor request covers the common case more robustly. Revisit only
  if a specific plugin forces it.
- **Filter CRUD as a general chat tool.** Filter settings keys are per-kind and undocumented,
  so a generic tool invites the model to guess. The valuable version is a *curated* one
  (xDarkzx's `clean_audio_input` is the right shape) — or, simpler, pre-build the filters in OBS
  and only expose `SetSourceFilterEnabled` (Stream Deck's "Filter" action does exactly and only
  that). Defer.
- **Swapping mytodo's tools for an off-the-shelf OBS MCP server.** royshil/obs-mcp is the most
  starred but ~13 months idle; the active ones are small (≤35 stars). More importantly, a 1:1
  wrap of ~150 requests works against a focused chat agent. They are useful as **reference
  implementations** (agentic-obs's Scene Presets and prompts in particular), not as
  dependencies. Adding one as a *separate* MCP server for ad-hoc power use from Claude Code is
  harmless and cheap if ever wanted.
- **Scripting or native plugins.** Nothing above needs code running inside OBS; ASS covers the
  in-OBS layer. Writing a C/C++ plugin is only justified for a genuinely new source/filter type.

---

## 5. Wider community plugin catalog

Added 2026-09-24 (second research pass). Scope: the community ecosystem *beyond* what §1–§4
already cover (Advanced Scene Switcher, DistroAV/NDI, OBS MCP servers and Stream Deck are only
cross-referenced here, not re-researched). Lens for every verdict: **solo, recording-focused
creator on macOS** who wants clean takes, less manual OBS operation, and output that feeds an
automated editing pipeline — not a live streamer with chat and alerts.

**Method / primary sources.**

- The OBS forum's resource directory, [obsproject.com/forum/resources](https://obsproject.com/forum/resources/)
  — the closest thing to an official plugin catalog. On 2026-09-24 it listed 329 "OBS Studio
  Plugins", 382 "Scripts", 467 "Tools", 53 themes and 129 guides. It is a feed, not a curated
  list, so it was used as the index and each candidate was then checked on its own page.
- Each plugin's GitHub repo, via the GitHub API (`gh api repos/<o>/<r>` and
  `.../releases/latest`) on 2026-09-24, for stars, last push, latest release and **release
  asset names**.
- **How "macOS?" was decided:** "Yes (pkg)" means the latest GitHub release ships a
  `macos-*.pkg`/`.zip` asset (checked by asset name). "Yes (forum)" means the forum page's
  "Supported OS" field lists macOS. Anything else is called out explicitly. Apple Silicon is
  covered wherever an asset says `universal` or `arm64`.
- "Maintained?" = last release (and last push where it differs) as of 2026-09-24.

A structural finding worth noting first: **the most prolific plugin authors cover most
categories.** Exeldro (Move, Source Clone/Copy, Freeze, Shader filter, Source Record, Downstream
Keyer, and more) and FiniteSingularity (Composite Blur, Stroke Glow Shadow, Advanced Masks,
Retro Effects) together account for most of the video-effects layer. Some FiniteSingularity
repos also exist as low-star forks under `exeldro/` (e.g. `exeldro/obs-composite-blur` has 7
stars, but the canonical repo is `FiniteSingularity/obs-composite-blur` with 661). royshil /
locaal-ai account for most of the on-device AI layer, and Aitum for the vertical and multistream
layer. So a small set of maintainers carries most of the risk for these plugins.

### 5.1 Automation / scripting beyond Advanced Scene Switcher

| Name | macOS? | Maintained? | What it does | Relevance to solo recording workflow |
|---|---|---|---|---|
| OBS built-in **frontend-tools** (Automatic Scene Switcher, Output Timer, Scripts) | Yes — the auto-scene-switcher has a dedicated `auto-scene-switcher-osx.mm`; `output-timer.cpp` is built on all platforms ([`plugins/frontend-tools/CMakeLists.txt`](https://github.com/obsproject/obs-studio/blob/master/plugins/frontend-tools/CMakeLists.txt)) | Ships with OBS | Window-title-based scene switching, and an Output Timer that auto-stops streaming or recording after a set duration | Output Timer is a free safety net against runaway recordings. The built-in switcher is a subset of ASS, so skip it if ASS is installed. |
| [StreamUP plugin](https://github.com/StreamUPTips/obs-streamup) | Yes (pkg, `macos-universal`) | 2.4.0, 2026-09-17 | A quality-of-life toolkit: **plugin update checker**, scheduled **backup/restore of the whole OBS config**, lock/unlock all sources, refresh all browser sources and capture devices, multi-docks, an adjustment-layer source, and a "full WebSocket API" of vendor commands ([README](https://github.com/StreamUPTips/obs-streamup/blob/main/README.md)). GPL-2.0. | **Medium–high.** Automatic OBS config backup plus "which plugins are outdated" are real operational wins once you run 5–10 plugins. The vendor API adds more things mytodo can reach through `CallVendorRequest`. |
| [obs-command-source](https://github.com/norihiro/obs-command-source) (norihiro) | Yes (pkg, `obs28-macos-universal`) | 0.5.1, 2026-04-05 | A dummy source that **runs an arbitrary shell command** when it's shown, hidden, activated or deactivated, or appears in preview ([README](https://github.com/norihiro/obs-command-source/blob/main/README.md)) | **Medium.** The simplest "OBS → mytodo" bridge: put the source in a scene and it can `curl` mytodo when that scene goes live, with no websocket client needed. Niche, but very cheap to add. |
| [MacroGraph](https://github.com/Brendonovich/MacroGraph) | Yes — README links Apple Silicon and Intel desktop builds | Pushed 2026-08-28; 302★; AGPL-3.0 | A node-based visual programming app for streamers (Twitch, OBS and so on) running outside OBS | Low. It overlaps with mytodo's own role as the external brain, and is Twitch-centric. |
| [Kruiz Control](https://github.com/Kruiser8/Kruiz-Control) | Runs as a browser source, so it's OS-agnostic | Pushed 2026-07-12; 239★ | A pseudo-code automation engine for Twitch chat/events, OBS, and StreamElements/Streamlabs alerts ([README](https://github.com/Kruiser8/Kruiz-Control)) | Low — built around live-stream events. |
| Move → **Move Action** filter (Exeldro, see §5.2) | Yes | See §5.2 | Triggers actions (hotkeys, source/filter toggles) as part of animated moves | Low as an automation engine; ASS already covers this. |

Verdict: nothing here replaces ASS (§2.1) as the in-OBS rule engine. **StreamUP** is the one
operational add worth having, and **obs-command-source** is a neat, dependency-free push hook
from OBS to mytodo.

### 5.2 Video effects & compositing filters

| Name | macOS? | Maintained? | What it does | Relevance to solo recording workflow |
|---|---|---|---|---|
| [Move](https://github.com/exeldro/obs-move-transition) (Exeldro) — [forum](https://obsproject.com/forum/resources/move.913/) | Yes (pkg, `macos-universal`) | 3.2.1, 2026-02-10; pushed 2026-08-28; 919★ | A Move *transition* that animates matching sources between scenes, plus filters: Move Source, Move Value, Move Audio, Move Action (forum page) | **Medium.** Makes layout changes (full screen → screen plus facecam) look edited in-camera, which cuts post-production work. Also scriptable, because websocket can toggle filters. |
| [Source Clone](https://github.com/exeldro/obs-source-clone) | Yes (pkg) | 0.2.3, 2026-03-13; 199★ | Clones a source, so the same capture appears several times with different filters | Medium. One camera can feed both a "full" and a "cropped" layout without opening the device twice. |
| [Source Copy](https://github.com/exeldro/obs-source-copy) | Yes (pkg) | 0.3.0, 2025-08-21; 104★ | Copies and pastes sources, filters and scenes as JSON through the clipboard or files | **Medium for mytodo.** Scene/source definitions as JSON line up with "templates as data". |
| [Freeze filter](https://github.com/exeldro/obs-freeze-filter) — [forum](https://obsproject.com/forum/resources/freeze-filter.950/) | Yes (forum) | 0.3.5, 2025-07-16 | Freezes a frame of a source | Low. Handy for hiding a screen while you fix something mid-take. |
| [obs-shaderfilter](https://github.com/exeldro/obs-shaderfilter) — [forum](https://obsproject.com/forum/resources/obs-shaderfilter.1736/) | Yes (pkg, `macos-arm64`/`universal`) | 2.6.0, 2025-12-27; pushed 2026-09-22; 790★ | Applies any HLSL-style shader to a source; ships many example shaders | Low–medium. Effects playground, not workflow. |
| [Composite Blur](https://github.com/FiniteSingularity/obs-composite-blur) (FiniteSingularity) | Yes (zip, `macos-arm64`/`universal`) | v1.5.2, 2025-07-23; 661★ | Several blur algorithms with proper compositing, including masked/regional blur | **Medium.** Blur a region of the screen (a sidebar, notifications) during coding recordings. |
| [Stroke Glow Shadow](https://github.com/FiniteSingularity/obs-stroke-glow-shadow) | Yes (zip) | v1.5.3, 2025-11-07; 210★ | Efficient stroke, glow and shadow on masked sources | Low. Polish for a facecam cut-out. |
| [Advanced Masks](https://github.com/FiniteSingularity/obs-advanced-masks) | Yes (zip) | v1.5.4, 2025-08-02 | Shape and source masks (for example rounded or circular facecams) | Low–medium. Polish. |
| [Retro Effects](https://github.com/FiniteSingularity/obs-retro-effects) | Yes (zip, `macos-arm64`/`universal`) | 1.0.3, 2026-08-20; 305★ | CRT, VHS and similar looks | Not relevant. |
| [Downstream Keyer](https://github.com/exeldro/obs-downstream-keyer) | Yes (pkg) | 0.4.4, 2025-12-14 | A layer (watermark, lower third) that stays on top across **all** scene changes | Low–medium. Useful for a persistent watermark, though for recordings you'd normally add that in the edit instead. |
| [Zoominator](https://github.com/mmlTools/zoominator) — [forum](https://obsproject.com/forum/resources/zoominator-source-zoom-and-mouse-follow-plugin.2357/) | Yes (pkg, `macos-universal`), **but** the author says it's "fully functional on Windows 11 with OBS Studio version 32.0.2 or later" and can't guarantee stability on macOS | 2.0.6, 2026-09-23; 82★ | Makes a capture source follow the mouse and optionally zoom (a "Screen Studio"-style zoom, done live) | **Potentially high for screen tutorials**, since it removes a manual zoom-in editing pass — **but treat it as experimental on macOS.** |
| [Face Tracker](https://github.com/norihiro/obs-face-tracker) (norihiro) | Yes (pkg, `obs30-macos-arm64`) — **no OBS 32-specific build** in 0.9.1 | 0.9.1, 2025-10-30; 480★ | Auto-crops and pans a camera to keep your face framed | Medium for a webcam that drifts. Check OBS 32 compatibility before relying on it. |

### 5.3 Background removal / virtual green screen (AI)

| Name | macOS? | Maintained? | What it does | Relevance to solo recording workflow |
|---|---|---|---|---|
| [obs-backgroundremoval](https://github.com/royshil/obs-backgroundremoval) (royshil + umireon) — [forum](https://obsproject.com/forum/resources/background-removal-portrait-segmentation.1260/) | Yes (pkg, `macos-universal`). README: "On Mac we support CoreML for acceleration, which is efficient on Apple Silicon", and warns that "Intel binaries on Apple Silicon or Apple Silicon binaries on Intel will crash" (no Rosetta) | 1.4.1, 2026-07-26; pushed 2026-09-10; 4,574★; GPL-3.0 | Portrait segmentation using **on-device ONNX models** (SINet, PP-HumanSeg, MediaPipe Meet, RobustVideoMatting, plus a depth model), and low-light enhancement models ([README](https://github.com/royshil/obs-backgroundremoval/blob/main/README.md)) | **Medium.** A clean facecam cut-out with no green screen, running locally. For an editing pipeline, the more useful pattern is to record the cut-out facecam as a **separate ISO file** (see Source Record, §5.8) so the editor can place it freely. |
| [Live Background Removal Lite](https://github.com/kaito-tokyo/live-backgroundremoval-lite) | Yes (pkg, `macos-universal`) | 4.0.1, 2026-04-19; 61★ | A lighter, "crash-resilient" alternative recommended by the main plugin's README if the main one doesn't work | Fallback only. |

### 5.4 Audio enhancement / noise suppression

**Built into OBS:** Compressor (including ducking), Expander, Gain, Invert Polarity, Limiter,
Noise Gate, Noise Suppression and **VST 2.x Plugin** ([Filters guide](https://obsproject.com/kb/filters-guide)),
plus an Upward Compressor. The Noise Suppression filter offers **RNNoise** ("higher quality but
at the cost of greater CPU usage"), **Speex** (configurable), and **NVIDIA Noise Removal**
("the NVIDIA Broadcast SDK redistributable is required") ([Noise Suppression KB](https://obsproject.com/kb/noise-suppression-filter)).
The KB marks all three as available on Windows/macOS/Linux, but NVIDIA's SDK needs an NVIDIA GPU,
so **in practice it is not an option on a Mac (inference)**. So on macOS the built-in chain is
RNNoise, then Noise Gate/Expander, then Compressor, then Limiter, and plugins add the following:

| Name | macOS? | Maintained? | What it does | Relevance to solo recording workflow |
|---|---|---|---|---|
| [CleanStream](https://github.com/royshil/obs-cleanstream) (locaal-ai) — [forum](https://obsproject.com/forum/resources/cleanstream-remove-uhs-ums-profanity-in-your-live-stream-or-recording-with-ai.1732/) | Yes (pkg, `macos-arm64` and `x86_64`) | 0.2.0, 2025-11-11; requires OBS 32+ for 0.2.0+ | Runs **Whisper (whisper.cpp) locally** on an audio source and replaces "uh", "um" or configured words with silence or a beep, using an adaptive delay ([README](https://github.com/royshil/obs-cleanstream/blob/master/README.md)) | **Medium, with a caveat.** It removes filler *audio* but not the matching video time, so jump-cuts still have to happen in the edit. For a pipeline that already transcribes after the fact, removing fillers in post is more reliable. Worth a trial, but not a dependency. |
| [noise-suppression-for-voice](https://github.com/werman/noise-suppression-for-voice) (werman) | Yes — `macos-rnnoise.zip`; builds VST2/VST3/LV2/**AU/AUv3** | v1.10, 2024-05-18; 6,866★ | RNNoise as a standalone audio plugin (loaded through OBS's VST 2.x filter, or system-wide) | Low. OBS already has RNNoise built in, so this is only useful for using the same denoiser in other apps. |
| [Loudness Dock](https://github.com/norihiro/obs-loudness-dock) (norihiro) | Yes (pkg, `obs32-macos-universal`) | 0.5.1, 2026-03-26 | An **EBU R128 loudness meter** dock | **Medium.** Helps you set the mic level right *before* the take, and platform loudness targets are LUFS-based. |
| [Audio Monitor](https://github.com/exeldro/obs-audio-monitor) (Exeldro) | Yes (pkg) | 0.10.1, 2026-04-26; 390★ | Audio-monitor filter and dock (route any source to a specific output device) | Low–medium. |
| [Async Audio Filter](https://github.com/norihiro/obs-async-audio-filter) | Yes (pkg, `obs32-macos-universal`) | 0.5.0, 2026-07-14; 57★ | "fix[es] audio glitches caused by asynchronous audio of the source" | Situational: use it only if a USB mic or capture card drifts or crackles. |
| [Loudness Balance Monitor](https://obsproject.com/forum/resources/loudness-balance-monitor.2327/) | **No** — "Windows 10/11 (x64) only", with no macOS binaries | v0.1.3, updated 2026-09-23 | Voice-vs-BGM balance warnings | **Windows-only — not applicable.** |

### 5.5 Captions / live transcription

OBS's own experimental Captions tool is **Windows-only**: every `captions-*` source file in
frontend-tools is gated `$<$<PLATFORM_ID:Windows>:...>` and uses Microsoft SAPI
([`frontend-tools/CMakeLists.txt`](https://github.com/obsproject/obs-studio/blob/master/plugins/frontend-tools/CMakeLists.txt)).
On macOS it doesn't exist, so captions have to come from a plugin.

| Name | macOS? | Maintained? | What it does | Relevance to solo recording workflow |
|---|---|---|---|---|
| [LocalVocal](https://github.com/royshil/obs-localvocal) (locaal-ai) — [forum](https://obsproject.com/forum/resources/localvocal-local-live-captions-translation-on-the-go.1769/) | Yes — `macos-embedded-arm64` / `x86_64` pkgs, plus per-macOS-version builds (12–15); "Apple Arm64" acceleration; GPU backend is opt-in (the default is CPU, because Metal can crash when it can't allocate) | 0.6.2, 2026-04-21; pushed 2026-09-09; 1,616★ | **Local Whisper (whisper.cpp)** transcription in about 100 languages; shows captions in a text source; **"Send captions to a .txt or .srt file"**; **"Sync'ed captions with OBS recording timestamps"**; translation; any GGML model ([README](https://github.com/royshil/obs-localvocal/blob/master/README.md)) | **High.** An SRT sidecar written *during* recording, aligned to the recording's timestamps and fully local, lets the editing pipeline start from a transcript the moment recording stops. It can at least skip a first-pass ASR job, or act as a cheap draft to check later ASR against. |
| [OBS Closed Captions plugin](https://github.com/ratwithacompiler/OBS-captions-plugin) (ratwithacompiler) — [forum](https://obsproject.com/forum/resources/closed-captioning-via-google-speech-recognition.833/) | Yes (`..._MacOS.zip`) | v0.33, 2025-10-15; pushed 2026-08-25; 1,336★; GPL-2.0 | **Cloud** captions via Google speech recognition; can "Save full stream/recording transcripts as SRT Subtitle files (.srt) or txt" | Medium–low. Same sidecar idea as LocalVocal, but cloud-dependent. Prefer LocalVocal. |
| [CaptionFlow](https://github.com/XWHQSJ/captionflow) | Yes (README platform badge: Windows, macOS) | Created 2026-04-18, pushed 2026-05-17; 9★ | On-device captions using sherpa-onnx, written atomically to a `.txt` that a Text source reads; bilingual EN/ZH | Too young to depend on. Watch only. |

No maintained plugin using **Deepgram** or **Apple's native speech APIs** turned up in forum or
GitHub searches. The only cloud-backed option found is Google (ratwithacompiler), and LocalVocal
covers "cloud translation" through DeepL/OpenAI but uses Whisper for recognition itself.

### 5.6 Multistreaming / restreaming

| Name | macOS? | Maintained? | What it does | Relevance to solo recording workflow |
|---|---|---|---|---|
| [obs-multi-rtmp](https://github.com/sorayuki/obs-multi-rtmp) (sorayuki; the older `sorayasan/` path no longer resolves) | Yes (pkg, `macos-universal`) | 0.7.4.x, 2026-08-01; 5,069★ | Extra RTMP outputs from one OBS, each optionally with its own encoder. README: "This plugin is provided for free" | Not relevant unless you go live. |
| [Aitum Multistream](https://github.com/Aitum/obs-aitum-multistream) — [forum](https://obsproject.com/forum/resources/aitum-multistream.1991/) | Yes (forum: Windows, macOS, Linux, 64-bit; pkg `macos-universal`) | 1.0.8, 2026-05-18; min OBS 30 | "Stream everywhere from a single instance of OBS", and it controls Aitum Vertical's outputs too. GPL-2.0 on GitHub, free to download | Not relevant unless you go live. |
| [Aitum Stream Suite](https://github.com/Aitum/obs-aitum-stream-suite) — [forum](https://obsproject.com/forum/resources/aitum-stream-suite.2368/) | Yes (pkg, `macos-universal`) | 1.2.4, 2026-09-22 (created Feb 2026) | "combining our multi and vertical OBS plugins into an all in one package", plus multichat, activity feed and "live and build tabs" | Newer bundle aimed at streamers. For recording, the separate Vertical plugin is the part that matters. |

### 5.7 Vertical video / multi-canvas — Aitum Vertical, one level deeper

| Name | macOS? | Maintained? | What it does | Relevance to solo recording workflow |
|---|---|---|---|---|
| [Aitum Vertical](https://github.com/Aitum/obs-vertical-canvas) — [forum](https://obsproject.com/forum/resources/aitum-vertical.1715/) | Yes (forum: Windows/macOS/Linux; pkg `macos-universal`) | 1.6.4, 2026-05-21; pushed 2026-08-24; 314★; free ("provided free by the Aitum Team", per its [locale strings](https://github.com/Aitum/obs-vertical-canvas/blob/main/data/locale/en-US.ini)) | A second, vertical canvas with its own scenes, **linked to the main scenes**; its **own recording** ("Record vertical"; "Start and stop recording when main OBS starts and stops recording"); its own replay buffer called **Backtrack** ("Backtrack clip vertical"); and vertical streaming outputs | **High for short-form.** One take produces a 16:9 master and a separately framed 9:16 file, instead of cropping a 16:9 master in post. |

**What exactly it does and how it relates to OBS's native canvases.**

- **It is built on libobs's native Canvas API.** The current `vertical-canvas.cpp` calls
  `obs_canvas_scene_create`, `obs_canvas_get_source_by_name`, `obs_canvas_render`,
  `obs_canvas_set_channel` and `obs_canvas_remove`
  ([source](https://github.com/Aitum/obs-vertical-canvas/blob/main/vertical-canvas.cpp)). That is the
  `obs_canvas_t` object OBS documents as "reference-counted objects that contain scenes and define
  how those are rendered", with a prominent warning that the API is "**unstable** and may be
  changed without warning" ([reference-canvases.rst](https://github.com/obsproject/obs-studio/blob/master/docs/sphinx/reference-canvases.rst)).
  So yes: it depends on (and is one of the main consumers of) the native multi-canvas feature
  behind websocket's `GetCanvasList` (§1.1). The forum page still lists "min OBS 29.0.0", which
  is stale relative to the code. Practically, **keep OBS and Aitum Vertical upgraded together**
  (1.6.3's changelog is literally "Fix edit transform for OBS 32.1").
- It also plugs into OBS's **Multitrack video** streaming as an "additional canvas" (locale
  string `MultitrackVerticalSelected`). That's streaming-only.
- **It is fully scriptable from mytodo.** It registers an obs-websocket vendor
  `aitum-vertical-canvas` with requests including `switch_scene`, `current_scene`, `get_scenes`,
  `status`, `start_recording`/`stop_recording`, `pause_recording`/`unpause_recording`,
  `start_backtrack`/`save_backtrack`, and **`add_chapter`**
  ([source, lines ~717–742](https://github.com/Aitum/obs-vertical-canvas/blob/main/vertical-canvas.cpp)).
  So the same `CallVendorRequest` pattern proposed for ASS also drives the vertical canvas,
  including chapter markers on the vertical file.

### 5.8 Recording / output enhancement

Beyond OBS's built-in split-file, chapters and filename formatting (§3.4):

| Name | macOS? | Maintained? | What it does | Relevance to solo recording workflow |
|---|---|---|---|---|
| [**Source Record**](https://github.com/exeldro/obs-source-record) (Exeldro) — [forum](https://obsproject.com/forum/resources/source-record.1285/) | Yes (pkg, `macos-arm64`/`universal`); offers **Apple VideoToolbox H.264/HEVC** encoders when available ([source](https://github.com/exeldro/obs-source-record/blob/master/source-record.c)) | 0.4.8, 2026-03-26; 652★ | A filter that records **one source or scene to its own file**, with its own encoder, path, **filename formatting**, format (mkv/mov/**hybrid_mov**/fragmented/ts/flv…), split-file settings and replay buffer. Record Mode can be Always, Recording, Streaming, Streaming-or-Recording, or Virtual Camera | **Very high.** This gives **ISO recordings**: camera, screen and composite as separate synced files from one take, with "Record Mode = Recording" so they start and stop with the main recording. An automated editor can then reframe, zoom and cut facecam vs. screen, which it can't do from a single baked-in composite. |
| [**StreamUP Chapter Marker Manager**](https://github.com/StreamUPTips/obs-streamup-chapter-marker-manager) | Yes (pkg, `macos-universal`) | 1.3.1, 2026-07-06; GPL-2.0 | Chapter markers and **timestamped annotations** from a dock, hotkeys, **websocket**, or **automatically on every scene change**. It **exports alongside the recording** as a text file, **FCP XML**, **Premiere XML**, **EDL** (colour-coded in Resolve), or embeds them in Hybrid MP4. Vendor `streamup-chapter-manager` with `setChapterMarker`, `getCurrentChapterMarker`, `setAnnotation`, and events `ChapterMarkerSet`/`AnnotationSet` ([README](https://github.com/StreamUPTips/obs-streamup-chapter-marker-manager/blob/main/README.md)) | **Very high.** It is exactly Recommendation #1 of this doc, already built: machine-readable marker sidecars an editor or pipeline can ingest, auto-markers on scene change, and a websocket API for mytodo to push named chapters and notes. |
| [Replay Source](https://github.com/exeldro/obs-replay-source) (Exeldro) | Unclear — latest GitHub release has no assets (distributed via the forum) | 1.8.1, 2025-03-21; pushed 2026-09-23 | Instant-replay playback source (for live use) | Not relevant for recording. |
| [Recording Organizer](https://obsproject.com/forum/resources/recording-organizer.2230/) (Lua script) | Yes — "macOS (Screen Capture in Application mode)" | 1.3.0, 2025-10-06 | Moves finished recordings into subfolders named after the captured app | Low. mytodo's recording watcher can do this better, keyed to the content item instead of the app name. |
| [Smart Replay Organizer](https://obsproject.com/forum/resources/smart-replay-organizer.2450/) (Lua) | **No** — Windows 10/11 and Linux only | v2.20.0, updated Sep 2026 | Game-aware clip, recording and screenshot sorting | **Windows/Linux only — not applicable.** |
| [Recording Renamer](https://obsproject.com/forum/resources/recording-renamer.1739/) (Python) | "Tested on Windows only" | 1.2, 2023-10-20 (stale) | Appends Twitch game and title to filenames | Not applicable. |

Verdict: **file renaming and organizing belong in mytodo** (the watcher already sees
`RecordStateChanged` with the output path). The two plugins above that no script can replicate
are **Source Record** (ISO files) and **Chapter Marker Manager** (NLE-format marker sidecars).

### 5.9 Remote control / dashboards beyond Stream Deck

| Name | macOS? | Maintained? | What it does | Relevance to solo recording workflow |
|---|---|---|---|---|
| [**Bitfocus Companion**](https://github.com/bitfocus/companion) + [OBS module](https://github.com/bitfocus/companion-module-obs-studio) | Yes — "Win / Mac / Linux" ([bitfocus.io](https://bitfocus.io/companion)) | Companion pushed 2026-09-22 (2,299★); OBS module pushed 2026-09-18; MIT; "will always stay free, open source" | A button-grid controller for **Stream Deck hardware, a built-in emulator, or a web page on a phone or tablet**, and it accepts triggers over "OSC, TCP, UDP, HTTP, WebSocket". The OBS module covers record "start, stop, toggle, pause, resume, split, or create a chapter", sources, filters, audio and media, **live feedback** (recording state, peak dB, congestion), and custom/vendor requests ([HELP.md](https://github.com/bitfocus/companion-module-obs-studio/blob/main/companion/HELP.md)) | **High, if you want physical or phone buttons.** Free, and it offers the same "live state feedback" that §2.4 praised Stream Deck for, without needing the hardware. Its HTTP trigger input also means mytodo could press Companion buttons. |
| [OBS-web](https://github.com/Niek/obs-web) | Browser-based, so any OS | Pushed 2026-09-21; 1,486★; GPL-3.0 | A static PWA over obs-websocket: switch scenes, start/stop recording, replay buffer, virtual cam, profiles and collections, and a "Live view of preview & output, updating 1 fps" | Medium. A zero-install phone remote for when you're away from the keyboard. mytodo's Templates page is already becoming the same kind of thing. |
| [Touch Portal](https://www.touch-portal.com/) | Yes — "Mac Os X 10.13.6 and up", separate Apple Silicon download | v4.6 | A phone/tablet macro deck. Free tier gives 2 pages; Pro is "$13.99" one-time. Built-in OBS actions: scenes, sources, audio, record/stream, filters, collections, profiles | Medium–low. Closed-source. Companion does the same for free. |
| [Streamer.bot](https://streamer.bot/) | **Windows-native.** macOS only through Whisky (a Wine wrapper), and the docs list broken features ("built-in chat and event feed windows will not work") ([macOS docs](https://docs.streamer.bot/get-started/installation/macos)) | Active | A powerful streaming automation bot with first-class OBS websocket 4/5 support | **Effectively Windows-only — not applicable.** |

### 5.10 Overlays / graphics / alerts (open-source alternatives to StreamElements/Streamlabs)

| Name | macOS? | Maintained? | What it does | Relevance to solo recording workflow |
|---|---|---|---|---|
| [Firebot](https://github.com/crowbartools/Firebot) | Yes — `macos-arm64.dmg` and `macos-x64.dmg` | v5.66.7, 2026-06-18; pushed 2026-09-11; 476★; GPL-3.0 | A self-hosted, open-source Twitch bot with an overlay browser source for alerts and effects. The usual open-source answer to StreamElements/Streamlabs | Not relevant for recording, but it's the one to pick if you ever go live. |
| [Twitchat](https://github.com/Durss/Twitchat) | Web app, so any OS | Pushed 2026-09-23; 332★; GPL-3.0 | An open-source Twitch chat client with overlays and OBS integration | Not relevant for recording. |
| [Kruiz Control](https://github.com/Kruiser8/Kruiz-Control) | Browser source | See §5.1 | Scripted alerts and automation | Not relevant for recording. |
| [Animated Lower Thirds with Dockable Control Panel](https://obsproject.com/forum/resources/animated-lower-thirds-with-dockable-control-panel.1057/) (NoeAL) | Browser source + dock, so OS-agnostic | Last updated 2021-01-23 (stale) | HTML/CSS lower thirds driven from an OBS dock | Low. For recordings, lower thirds are better added in the edit, where they can be revised. |

Verdict: for a recording-first workflow, **overlays and alerts are post-production concerns**.
Baking graphics into the recording makes them impossible to fix later. Skip this category unless
live streaming becomes a goal.

---

## Updated Recommendation

Taking the wider catalog above together with the original findings (§1–§4 and the first
Recommendation), these are the highest-leverage *additions* for a solo, recording-focused macOS
creator whose output feeds an automated editing pipeline. Ranked:

1. **StreamUP Chapter Marker Manager** — it already delivers the original Recommendation #1
   (chapters as first-class pipeline data) and goes further: auto-markers on scene change,
   timestamped annotations, and **FCP XML / Premiere XML / EDL / text sidecars written next to
   the recording**, plus a websocket vendor API (`setChapterMarker`, `setAnnotation`) that mytodo
   can call instead of building its own chapter log. macOS universal pkg, maintained (1.3.1,
   July 2026).
2. **Source Record** (Exeldro) — ISO recordings (camera, screen and composite as separate synced
   files, VideoToolbox-encoded, Record Mode "Recording") are the single biggest upgrade to
   *editability*. An automated editor can reframe, zoom and cut between facecam and screen only
   when they arrive as separate files.
3. **LocalVocal** — on-device Whisper transcription writing an **SRT/TXT sidecar synced to
   recording timestamps**, running on Apple Silicon with no cloud dependency. The editing
   pipeline then starts from a transcript the moment recording stops, instead of queuing an ASR
   job.
4. **Aitum Vertical** — a native-canvas 9:16 recording made in the same take, with its own
   websocket vendor (`aitum-vertical-canvas`: record, backtrack, `add_chapter`). It turns one
   session into long-form plus short-form masters without reframing in post. Keep it upgraded in
   lockstep with OBS, because the canvas API is officially unstable.
5. **StreamUP plugin** (for OBS config backup and plugin-update checking) **or Bitfocus
   Companion** (for free physical/phone buttons with live state feedback). Either one cuts the
   "manual OBS fiddling" tax. Take StreamUP first once the plugin count grows past a handful.

**Integration note (inference):** items 1, 2 (via filter toggles), 4 and 5 are all reachable
from mytodo through the *one* generic `CallVendorRequest` tool already proposed for ASS in the
original Recommendation #3. The plugin layer extends mytodo's reach without adding new
integration code paths.

**Explicitly not applicable (Windows-only or effectively so):** OBS's built-in Captions tool
(Windows SAPI only), NVIDIA Noise Removal (no NVIDIA GPU on a Mac), Loudness Balance Monitor
(Windows-only binaries), Smart Replay Organizer (Windows/Linux), Recording Renamer (Windows-tested,
stale), and Streamer.bot (Windows-native; macOS only via Whisky with broken features).

**Worth a trial, not a dependency:** Zoominator (mouse-follow zoom; the author only guarantees
Windows), CleanStream (removes filler audio live, but not the matching video time), Face Tracker
(no OBS 32-specific build yet).
