# DaVinci Resolve 21.1 — Prior-Art-Guided Discovery

Date: 2026-10-01 · Issue: #107 (WIP report: #108) · Branch: `feat/107-resolve-capabilities`
Phase: **static / prior-art only.** No live Resolve call was made for this document. Live work
stopped after crash #2 (11:18:02) and resumes only after review of §21.

Live target: **DaVinci Resolve 21.1.0.17, Free, macOS 26.6.2, Apple Silicon (M4 Max)**, driven
through `saadk408/davinci-resolve-lua-mcp` (Scripts-menu Lua loop, file + `Fusion.prefs` mailbox).

## How to read this document

**Evidence types:** `OURS-LIVE` (measured by us on 21.1.0.17 Free, #107 raw files) ·
`SRC` (third-party source code) · `DOC-BMD` (Blackmagic-shipped docs/manual) · `DOC-3P` (third-party
docs/READMEs) · `ISSUE` (GitHub issue) · `ARTIFACT` (files on disk) · `INFERRED`.

**Confidence:** High = directly measured or documented by Blackmagic and consistent across sources ·
Medium = one credible measurement, or measured on another version/edition · Low = single claim,
untested, or contradicted.

**Capability states** (never collapsed into "supported"):

| State | Meaning |
|---|---|
| DOCUMENTED | in the shipped `.pyi`/README/manual |
| PRESENT | readable on a live object (Lua: absent names read as nil — verified control) |
| EXECUTED | called without raising |
| VERIFIED | an independent read-back or artifact confirmed the effect |
| FREE_COMPATIBLE | VERIFIED on 21.1 Free (ours) |
| STUDIO_GATED | Blackmagic or reproducible prior art says Studio-only; **not probed on our Free install** |
| FAILED | executed, returned false/nil/raised — *with alternative hypotheses recorded* (§18) |
| UNVERIFIABLE | executed, no getter can confirm (write-only) |
| HAZARD | crashed Resolve or blocked the bridge |
| QUARANTINED | hazard reproduced or Studio modal confirmed: **never call again** |
| NOT_TESTED | not exercised (reason recorded) |

Every external observation keeps **SOURCE · VERSION · EDITION · PLATFORM · TEST CONDITION ·
OBSERVED RESULT**. Prior-art results on other builds or Studio are *evidence*, not conclusions for
Free 21.1.0.17.

---

## 1. Executive summary

1. **Nobody else has measured Free 21.1 at the API level.** samuelgursky's large measured corpus is
   Studio (19.1.3.7 → 21.1.0.14) plus **free 21.0.3.7**; its Python in-app bridge cannot run on Free
   21.1. Our #107 registry is, as far as this survey found, the first Free-21.1 API evidence set.
   (`SRC`/`DOC-3P` samuelgursky README:41-52, CHANGELOG; Confidence High.)
2. **Only in-process Lua reaches Free 21.1**, through two different sandboxes: the **Scripts-menu**
   state (no `io`/`ffi`/`require`/`debug`; used by saadk408 and AutoSubs) and the **Console** state
   (has `ffi`; used by ET-sec for sockets). Everything else (external scripting, Python bridges,
   Workflow Integrations, UIManager) is Studio-gated. (`OURS-LIVE` + `SRC` ET-sec, AutoSubs; High.)
3. **Three of our six #107 "failures" are probably methodology, not Resolve:** `AddTransition`
   Cross Dissolve (zero handles → None per Studio-21.1 measurements), FCPXML 1.10 re-import (import the
   inner `Info.fcpxml`), `SetLUT` outside LUT folders (documented rule; copy into master LUT folder).
   (§18.)
4. **The ProjectManager crash is consistent with prior art**: samuelgursky records `DeleteProject`
   as unreliable when the target is/was current and a **separate SIGSEGV during
   DeleteProject→LoadProject** on Studio 21.1.0.14; AutoSubs never touches project lifecycle at all.
   Our path is **QUARANTINED**. (§19.)
5. **AutoSubs gives the decisive transport constraint:** a resident loop must **never** run through
   `fusion:Execute`/scriptlibs — it monopolizes Fusion's single script executor and breaks macro
   controls, Console input and text focus for the session. Our bridge (Scripts-menu loop, idle =
   `bmd.fileexists` only, prefs written once per response) already complies. (§4, §15.)
6. **The 410-method registry covers one of ~12 surfaces.** Uncovered: the Fusion object model,
   Fuses, 417 bundled `.setting` templates, OGraf HTML titles, DCTL, OpenFX, ~235 API constants and
   ~566 TypedDict keys, render/in-tool/startup script contexts, interchange variants, and the
   (Studio-only, absent) built-in MCP server. (§16.)
7. **Highest-value next work is capabilities, not methods:** timeline assembly with transitions,
   Text+ captions via Fusion compositions, loudness normalize, render-and-verify, and interchange
   round-trips — each as an input → operations → artifact → verification graph (§17), probed one at a
   time under the protocol in §20, after approval of the batch in §21.

## 2. Current known state (from #107 / #108)

| Item | Value | Evidence |
|---|---|---|
| Documented methods (`.pyi`, 16 classes) | 410 (+19 README-only deprecated) | `OURS` inventory |
| Present on live objects | 429 / 429 checked | `OURS-LIVE` presence probe |
| Getters executed | 160, 0 raised | `OURS-LIVE` |
| Mutation cases | 108: 97 pass, 6 fail, 5 unverifiable | `OURS-LIVE` raw/m_*.json |
| Registry statuses | VERIFIED 263 (195 case-backed, 68 getter-only) · PRESENT_ONLY 120 · NOT_TESTED 24 · EXECUTED_EMPTY 14 · UNVERIFIABLE 6 · FAILED 3 | `registry.json` |
| Groups with no recorded results | project/PM, render, audio, Fusion node graph, Studio/AI | crash #2 lost them |
| Crashes | 2/2, same sequence (§19) | ResolveDebug logs |
| Quarantined | `fusion.UIManager`; Create→Load→DeleteProject in one request | `OURS-LIVE` |

---

## 3. Prior-art sources

| Project | ★ / last push / licence | Transport | Works on Free 21.1? | Measured on |
|---|---|---|---|---|
| **tmoroney/auto-subs** (HEAD `7a2443de`, 2026-09-30) | 4,303 / 2026-09-30 / MIT | Scripts-menu Lua resident loop; `request.lua` + `Fusion.prefs` Ack/Response | **Yes** (their production path since commit `9990d34`, 2026-09-17) | 21.1 Free, Windows + macOS (issues #820/#838/#848/#862) |
| **samuelgursky/davinci-resolve-mcp** (v4.8.26) | 3,269 / 2026-09-30 / MIT | External Python (Studio); Python in-app HMAC socket bridge (Free ≤21.0.x) | **No** (Python removed from Free 21.1; their README: "treat the bridge as a 21.0.x path") | Studio 19.1.3.7 / 20.3.2.9 / 21.0.2 / 21.0.4.5 / **21.1.0.14** (contributors, macOS); **free 21.0.3.7** |
| **Tooflex/davinci-resolve-mcp** | 19 / 2026-07-25 / none | External `scriptapp` only | **No** (README: free "will remain disconnected") | n/s |
| **wassermanproductions/unofficial-davinci-mcp** | 36 / 2026-07-20 / Apache-2.0 | External; Python in-app HTTP bridge; **interchange-files tier** | Interchange tier only | FCPXML 1.9 "free Resolve 19/20"; not 21.x |
| **saadk408/davinci-resolve-lua-mcp** (our bridge, `a10acbc`) | 3 / 2026-09-29 / MIT | Scripts-menu Lua loop; `next.lua` + `Fusion.prefs` hex | **Yes** (measured 21.1.0.17) | 21.1.0.17 Free macOS |
| **ET-sec/resolve-console-bridge** | 2 / 2026-09-19 / MIT+notices | Console `dofile` Lua loop, LuaJIT FFI sockets, samuelgursky wire protocol (HMAC) | **Yes, from Console** | 21.1.0.14 Free, Apple Silicon |
| jweisfeld-byte/davinci-resolve-mcp | 0 / 2026-09-19 / MIT | Lua file mailbox (uses `io`, `os.execute`) | Likely not (sandbox) — `INFERRED` | 21.0.0.48 |
| emircbngl/davinci-resolve-mcp-free | 3 / 2026-07-29 / MIT | FCPXML/SRT generation, paste-in Lua (uses `io`), AppleScript menu picks | Interchange yes; Lua snippets no (`INFERRED`) | n/s |
| lordhoell, apvlv, DigitalWorkflowCompany | 11–78 / 2026-04..06 | External scripting | No | Studio, pre-21.1 |
| elibosnick/typetrack | — / 2026-08-17 / MIT | single Lua script | n/s | Studio 21.0.4 macOS |
| Yasei-no-otoko/codex-skill-davinci-resolve-edit | 5 / 2026-09-14 | Skill for Blackmagic's **native Studio 21.1 MCP** | n/a | `.pyi` of 21.1.0.17 |

Fetched sources: `…/scratchpad/prior-art/{autosubs,samuel,others,local}/` (session scratch).

---

## 4. Lessons from AutoSubs

All `SRC`/`DOC-3P`, AutoSubs HEAD `7a2443de` (2026-09-30), files under `Resolve-Integration/` and
`AutoSubs-App/src-tauri/resources/modules/`. Platform: Windows + macOS, Resolve 21.1 Free.
Confidence High unless noted.

| Topic | What they do | Source |
|---|---|---|
| Free 21.1 restriction | Scripts-menu state has `io`, `ffi`, `package`, `require`, `os.execute`, **`bmd.readdir`** all nil → dropped their ljsocket HTTP server (:56002); file mailbox is "the only transport" | RI/README.md:33; commit `9990d34` |
| Launch | User runs **Workspace → Scripts → Utility → AutoSubs** once per Resolve session; `loadfile(bootstrap)` → `StartServer()`; script never returns (`while not quitServer do … bmd.wait(0.05) end`) | AutoSubs.lua:33-46; autosubs_core.lua:2747-2869 |
| Request | `request.lua` = `return { id=…, body=[==[json]==] }` (long-bracket level chosen to avoid collisions); written atomically (`.tmp` + rename); one request at a time (global mutex) | resolve_bridge.rs:145-159, 371-376 |
| Read | `bmd.fileexists` → `loadfile` → `pcall(chunk)`; nil chunk = half-written, retry next tick; accept only `id ~= last_id` (a *global*, survives hot reload) | core:2778-2787 |
| Stale | id older than 120 s: logged and ignored, **no ack, no response** | core:2797-2801 |
| Ack/Response | `Global.AutoSubsBridge.Ack = id` **before** work (so a congested UI queue doesn't look dead), then `Response = "<id>:" .. base64(json)`; bytes ≥0x80 pre-escaped to private-use markers | core:2670-2685, 2803-2808 |
| Client wait | polls Fusion.prefs on disk every 50 ms; Ack timeout 2 s ("bridge offline"); request timeout 180 s; "busy, not dead" extension when a *different* recent id is acked | resolve_bridge.rs:39-62, 393-445 |
| Prefs traffic | `SetPrefs`+`SavePrefs` **only per request** (Ack, Response; 5×50 ms retry); idle loop writes nothing, reads Stop/Probe/Owner every ~500 ms; coordination keys never saved | core:2652-2668, 2760-2776 |
| The prefs crash | "Resolve crashes in `FusionApp::PrefsChanged` during ExitInstance when queued script events land on a half-destroyed prefs store" — idle loop was doing ~21 bound `fusion:` calls/s; fix = minimal traffic. Suspected second mechanism: 1 Hz SetPrefs `PrefsChanged` mid colour-drag (#862, "LIKELY … not confirmed") | commit `0982f96`; REG doc:145-162 |
| Liveness/ownership | Probe/ProbeAck token; `Stop` token to retire old loops; `Owner` claim (write, wait 0.3 s, read back; last writer wins); per-request `Claim` guard against duplicate loops | bootstrap.lua:67-174; core:2691-2706 |
| Lifecycle | Bridge stays resident when the app closes; dies with Resolve (manual re-launch); hot reload via `ReloadServer` with fallback to old code | core:2892-2940 |
| Modules | `_G.AutoSubs_require(name)` = `loadfile` + cache in `_G`; platform via `jit.os`; pure-Lua base64/JSON/timecode | bootstrap.lua:176-199 |
| **Executor rule** | "A loop started with `fusion:Execute` holds Fusion's shared script executor until it returns (macro control scripts, `comp:Execute` and the Console all queue behind it, and `bmd.wait` does not yield it) … **Never run a long-lived loop via `fusion:Execute`.**" A/B on macOS 21.1: scriptlib launch → text box deselects, macro controls dead; Scripts-menu launch → "everything works" | RI/README.md:44; REG doc:8-18, 127-131 |
| Fusion render | `Composition:Render` from a script state **crashes Resolve on 21.1**; `RunScript`/`comp:Execute`/`fusion:Execute` never run during a request; previews via `Project:ExportCurrentFrameAsStill` | caption-styles.md:63-70; core:2058-2062 |
| Templates | `.setting` macro shipped inside a `.drb` bin, imported with `ImportFolderFromFile`; nothing installed into `Fusion/Templates`; template found by walking the pool for localized "Fusion Title" type (14 locales) | core:135-161, 285-341 |
| Placement | `AppendToTimeline({mediaPoolItem=template, mediaType=1, startFrame, endFrame, recordFrame, trackIndex})`; **integer frames required** ("rejects non-integer … returns nil for the whole batch"); batch → per-clip fallback; locked tracks temporarily unlocked | core:1491-1494, 1538-1545, 1721-1767 |
| Text | `GetFusionCompByIndex(1)` → `FindTool("Template") or FindToolByID("TextPlus")` → `SetInput("StyledText", text)`; macro helpers invoked in-process via `loadstring(tool:GetData(...))()` (no Execute) | core:1591-1617; caption_style.lua:108-232 |
| Not used | `InsertFusionTitleIntoTimeline`, subtitle tracks, `CreateSubtitlesFromAudio`, `TranscribeAudio`, UIManager, any project create/load/delete | grep of repo |
| Transcription | Local, in the Tauri app (whisper-rs + ONNX models), never in Resolve | crates/transcription-engine |
| Open bug | template clips with `GetFusionCompCount()` = nil after append (#891/#904/#916/#921, 21.1, open) | ISSUE |
| RTL | fa/ar/ur → Arabic-script font fallback; RTL line-break profile (28 chars); **no bidi reordering** | font_fallback.lua:90-122; formatting.rs:225-268 |

**Architectural constraint (adopted):** *A resident bridge must not monopolize an execution context
that other Resolve/Fusion functionality needs.* Concretely: run it in the Scripts-menu Lua state;
never via `fusion:Execute`, `comp:Execute`, scriptlibs or the Console executor; keep idle `fusion:`
calls near zero; write prefs only per response; ack before heavy work.

## 5. Lessons from Samuel Gursky

`SRC`/`DOC-3P` samuelgursky/davinci-resolve-mcp v4.8.26. Methodology is edition-agnostic; findings
are mostly Studio — re-tag before use.

**Methodology to adopt:**

| Mechanism | How it works | Adapt for us |
|---|---|---|
| `api_truth` ledger (`src/utils/api_truth.py`, 122 entries) | per symbol: `reality`, `recommended`, `tags`, optional `submit` (missing/bug), `mitigation`, `verified_on`, `reconfirmed`, `measured`, `destroys_prior_work`; "one symbol, one entry — amend, don't append" (test) | add structured `observations[]` with source/version/edition/platform/condition/result (theirs is free text) |
| Generated docs + drift guard | `gen_api_limitations.py --check`; tests fail if doc ≠ ledger | our `registry.ts` → md; add a check test |
| Push at call time | `destructive_hook.py` attaches `known_limitation` notices; `destroys_prior_work` entries refused without `acknowledge_trap=true` | Operator returns registry notes with each call; quarantine refuses outright |
| Live harness | disposable project `ZZ_api_gap_verify`, synthetic ffmpeg media, each gap = **failing attempt + positive control**, `finally` cleanup | add a **positive control** to every FAILED case |
| `verify_by_readback(mutate, observe)` | logs "contradiction" when return says success but read-back disagrees; process-wide tally | already our `core.mutate`; add contradiction counter |
| Capability detection | `dir()` membership (Python `hasattr` is always True); curated list for Fusion tools whose `dir()` omits GetAttrs/SetAttrs | Lua: nil-read works (our control) — keep, plus curated Fusion list |
| Crash containment | supervisor/worker with per-probe timeouts; **breadcrumbs written to disk before and after each call**; `CATALOGUE_VERSION` refuses cross-version comparisons; re-verify mode-dependent rows in isolation | breadcrumb file per call in our runner |
| Project cleanup | `delete_project_safely`: stop render → **CloseProject the target** → LoadProject a named project → retry delete → report leftover; never SaveProject on "Untitled" (headless hang) | informs quarantine policy; still not to be run (§19) |
| Archive before mutation | duplicate current timeline into `Archive` bin before edits; re-select (DuplicateTimeline moves the current pointer) | Operator rollback strategy |
| Page discipline | `restoring_page`: read page, restore, read back; some getters switch pages | Operator wraps page-changing calls |
| Offline DB writes | only with project closed + backup + schema guard + read-back | out of scope now |

**Findings relevant to us** (VERSION/EDITION/PLATFORM as stated; ★ = 21.1; F = Free):

| Symbol | Behaviour | Ver / Ed / Plat | Conf. for our Free 21.1 |
|---|---|---|---|
| AddTransition | creation works in 21.1; **zero handles → None**; duration omitted/null → 8 frames on their fixture; no read-back of type/alignment; transitions enumerate as items, deletable with DeleteClips | ★ Studio 21.1.0.14, macOS, contributors | Medium |
| SetSpeed / SetFades | `{Percentage,…}`, fades as integers; pixel-verified | ★ Studio 21.1.0.14 macOS | Medium (we verified both on Free) |
| Output blanking | edge bounds, not margins; setting a clip value while inheriting timeline blanking returns false | ★ Studio 21.1.0.14 macOS | High (matches ours) |
| NormalizeAudioLevel | Sample Peak (rel/indep) and EBU R128 −23 (got −22.9) verified by measurement | ★ Studio 21.1.0.14 macOS | Medium |
| AutoAlignClips | pass video **and** linked audio ids; video alone → false | ★ Studio 21.1.0.14 | Medium |
| CreateMulticamClip | one red/blue fixture validated; `createBinForSourceClips` default reorganizes pool | ★ Studio 21.1.0.14, contributor | Low (our results inconsistent) |
| GetTranscription / TranscribeAudio | transcription type/segments | ★ Studio 21.1.0.14 | STUDIO_GATED for us |
| Studio-gated calls on Free | return False **and raise a modal; later calls (SaveProject) fail until "Not Yet"** | F free 21.0.3.7 | High (matches our UIManager modal) |
| ImportMedia | always into current folder | n/s | High; **nothing about the dict form failing** (ours is new) |
| CreateTimelineFromClips | needs current folder = clips' folder; no track field | Studio n/s | Medium |
| AppendToTimeline | endFrame half-open (matches ours); recordFrame timeline-absolute; overlaps silently dropped; errored chunk lost on save; null-id items | Studio 17–21.0.4.5 | Medium |
| ImportTimelineFromFile | None if name exists; DRT ignores options; OTIO doesn't relink; FCP7 `<name>` wins and may return an existing timeline; refused DRT can raise a **blocking modal** | Studio 19.1.3.7–21.0.4.5 | Medium |
| Export | needs live enum; FCPXML 1.10 = bundle dir (matches ours); DRT drops item markers; OTIO drops timeline markers; only DRT kept everything | Studio 19.1.3.7 | Medium |
| SetRenderSettings | layers onto Deliver state; empty CustomName rejects whole payload; MarkIn/Out absolute | Studio 19.1.3.7 | Medium |
| GetRenderJobStatus | JobStatus is **localized**; use CompletionPercentage==100 + empty Error + file | Studio 21.0.2.4 macOS 15 | High (affects our render probe) |
| GetCurrentRenderMode & render setters | **switch to Deliver page** | Studio 19.1.3.7; ★ 21.1.0.17 (#270) | High |
| IsRenderingInProgress | stuck True after deleting rendering project | Studio 19.1.3.7 | Medium |
| Composition.Lock | value write under Lock may not render | Studio 19.1.3.7 | Medium |
| AddFusionComp | renders only if MediaOut descends from MediaIn | Studio 19.1.3.7; F free 21.0.3.7 | Medium |
| Graph.SetLUT | master LUT root only; copy into `MCP/`, RefreshLUTList, relative path; `SetLUT(1,"")` clears | Studio 19.1.3.7–★21.1.0.14 | High (matches ours) |
| SetCDL / SetNodeEnabled | write-only; read via DRX decode | Studio 19.1.3.7 | High (matches ours) |
| ApplyGradeFromDRX / AddVersion / ExportLUT | **Color page required** (False on Edit page) | ★ Studio 21.1.0.14 (ExportLUT) | Medium |
| CopyGrades | replaces grade, creates no version (`destroys_prior_work`) | ★ Studio 21.1.0.14, 2 contributors | Medium |
| GalleryStillAlbum.ExportStills | False unless Gallery panel visible; use ExportCurrentFrameAsStill | Studio 19.1.3.7 | Medium (we saw it work once) |
| DeleteProject | False if target is/was current; flaky; CloseProject first releases it | ★ Studio 21.1.0.14 | High (consistent with our crash) |
| ArchiveProject | with media flags **SIGSEGV 4/4**; a different crash during DeleteProject→LoadProject | ★ Studio 21.1.0.14 | High → hazard |
| CreateProject | discards unsaved current project; None if blocked | Studio 21.0.4.5 | Medium |
| SaveProject on Untitled | headless **hangs forever** | n/s | Medium → hazard |
| SetClipColor | exactly 16 clip-colour names; marker colours are a decoy; on generators/titles returns True but doesn't persist | Studio 19.1.3.7 | Medium |
| ValidateDCTL | one-line source → false "no return value" | ★ Studio 21.1.0.14 | Medium (explains a risky probe) |
| Subtitles | no API for subtitle text/timing/styling/SRT import (track style lives in Project.db) | 21.0.0.48 | **Contradicted for SRT placement:** we placed an .srt via ImportMedia + AppendToTimeline (2 subtitle items, Free 21.1.0.17) |
| UIManager | `Fusion().UIManager` real object (15 names) | Studio 19.1.3.7 | n/a: Free 21.1 = modal (ours) |
| Typed 21.1 API | 410 class-qualified methods from the **official Blackmagic MCP** `get_scripting_api` (Studio 21.1.0.14) — matches our 410 | ★ Studio 21.1.0.14 | High |

## 6. Lessons from Tooflex

`SRC` Tooflex/davinci-resolve-mcp (2026-07-25, no licence). External scripting only — not usable on
Free 21.1. Useful ideas:
- **Subprocess probe before importing `fusionscript`**, because loading it on Free can hard-crash the
  interpreter (exit-code contract 0/10/crash, 60 s timeout) (`resolve_env.py:117-164`). Same family of
  lesson as ours: *crash-isolate risky discovery*.
- Contract test: AST check that every called wrapper exists (`tests/test_api_contract.py`).
- Counter-example: `add_color_node` calls `Graph.AddNode`, which **does not exist** in 21.1 — wrappers
  written from assumption rot. Confidence High (method table cross-check).

## 7. Lessons from Wasserman

`SRC` wassermanproductions/unofficial-davinci-mcp (2026-07-20, Apache-2.0).
- **Tiering by reachability:** `tier = LIVE if reachable else INTERCHANGE` (`mode.py:65-102`); edition
  from product name. The interchange tier (FCPXML 1.9, CM3600 EDL video-only, marker CSV, 33³ `.cube`
  LUT) is the one part that works on Free — but tested on "free Resolve 19/20", **not 21.x**.
- FCPXML generator limits: integer fps only, no transitions/titles/gaps; a probable connected-clip
  offset bug when the anchor has a non-zero in-point (`INFERRED`).
- `ImportMedia` returns only newly imported items → re-resolve by "File Path" (list form used).
- `SetLUT` fallback: copy to `<LUT root>/DaVinci MCP/`, `RefreshLUTList`, retry relative — same as
  samuelgursky.
- Safety: every mutator `dry_run=true` by default + `confirm=true` to apply.
- Stale claims for 21.1 ("no AddTransition", "cannot set title text") — prior art ages fast.

## 8. Lessons from other relevant projects

| Project | Lesson | Evidence |
|---|---|---|
| ET-sec/resolve-console-bridge | Console Lua has `ffi`/`bit`/`jit`/`bmd` but no `io`/`require`; sockets possible **only from Console**; latency 20–90 ms reads, 375 ms OpenPage; ~13% CPU idle polling; `ffi.cdef` twice errors; objects carry a `__flags` key to strip; generated method table from the 21.1 `.pyi` (`gen/api_methods.lua`) | `SRC`/`DOC-3P`, 21.1.0.14 Free, Apple Silicon — Medium. Its claim that Scripts-menu Lua "executes nothing" on 21.1.0.14 is **contradicted** by saadk408/AutoSubs on .17 (its logger used `ffi.C.fopen`, absent in that state) |
| saadk408 (ours) | Scripts-menu sandbox measured on 21.1.0.17; no Console-loop by design (executor rule); `open_project` saves first because LoadProject on a dirty project can raise a modal | `DOC-3P` CLAUDE.md:301-337 — High |
| jweisfeld-byte | `resolve` global **not injected in `Scripts/Comp` context**; imports via `MediaStorage:AddItemListToMediaPool` (alternative to ImportMedia) | `SRC` 21.0.0.48 — Medium |
| elibosnick/typetrack | `InsertFusionCompositionIntoTimeline` inserts at playhead as a **ripple across all unlocked tracks** → lock other tracks first; duration via `SetMarkInOut`; `ImportFusionComp(.setting)` replaces in place; Text+ Write On for word highlight | `DOC-3P` Studio 21.0.4 macOS — Medium |
| Yasei-no-otoko skill | native Studio MCP tools: `get_resolve_status`, `get_whats_new`, `search_scripting_api`, `run_script`, `run_script_unsafe`; AddTransition needs handles on both sides | `DOC-3P` 21.1.0.17 `.pyi` — Medium |
| emircbngl | AppleScript menu picks only **open** dialogs; nothing completes Studio AI ops via GUI; FCPXML 1.10 single-file generator with NTSC rationals (untested import) | `SRC` — Low |
| codewithujjawal | Console snippet audio export via render job, "tested on 21.1 Free" | `DOC-3P` — Low |

---

## 9. Free 21.1 surface

| Surface | Free 21.1.0.17 | Evidence | Conf. |
|---|---|---|---|
| Scripts-menu Lua (Workspace → Scripts) | **FREE_COMPATIBLE** — resident loop, `dofile`/`loadfile`, `bmd.*`, `os.time`; no `io`/`require`/`ffi`/`debug`/`package`; `print` hidden | OURS-LIVE; AutoSubs; saadk408 | High |
| Console Lua | available; has `ffi` (sockets possible) | ET-sec (21.1.0.14) | Medium |
| Resolve scripting API (16 classes, 410 methods) | 263 VERIFIED / 120 present-only / … (§2) | OURS-LIVE | High |
| Fusion comp scripting via `TimelineItem` comps | entry points verified (Add/Import/ExportFusionComp, Insert Fusion title/composition/generator); node graph unprobed | OURS-LIVE; AutoSubs Text+ on 21.1 Free | Medium |
| Python (menu or console) | **STUDIO_GATED** (ReadMe.rtf: "moved … Python to the Studio version") — CHANGELOG contradicts ("Built-in Python support") | DOC-BMD; OURS-LIVE (no `.py` in menu) | High |
| External scripting / `scriptapp` from another process / port 1144 / `-nogui` | **STUDIO_GATED** | DOC-BMD README + manual | High |
| UIManager / UIDispatcher | **QUARANTINED** (Studio modal on read) | OURS-LIVE | High |
| Workflow Integrations (Electron) | **STUDIO_GATED** | DOC-BMD WI README; manual p.4324 | High |
| Built-in MCP server ("File > Setup AI Assistants") | **STUDIO_GATED, binaries absent** (`ResolveMCP`, `DaVinciResolve.mcpb` referenced by the binary, not on disk) | DOC-BMD manual ch.201; ARTIFACT | High |
| Render start/end scripts (Deliver), in-tool scripts, startup scripts/scriptlibs, event suites, SimpleExpressions | **NOT_TESTED** (documented contexts; scriptlibs proven harmful as bridge hosts) | DOC-BMD README/manual; AutoSubs | — |

## 10. Studio surface (established statically — not probed on our Free install)

| Capability | Status | Source |
|---|---|---|
| Python scripting (menu, console, external) | STUDIO_GATED | ReadMe.rtf 21.1 |
| External/network scripting, `fuscript` from shell | STUDIO_GATED | Scripting README; manual "External Scripting Using (Resolve Studio only)" |
| UIManager panels | STUDIO_GATED (19.1+) | staff forum posts (research doc); our modal |
| Workflow Integration plugins | STUDIO_GATED | WI README; manual |
| Native MCP / AI assistant | STUDIO_GATED | manual ch.201 |
| DCTL ResolveFX plugin | STUDIO_GATED ("DCTL (Studio Version Only)") — *DCTL as a LUT is unlabelled* | manual p.3546 / ch.202 |
| Codec/IO encode plugins | STUDIO_GATED | Codec SDK README; manual |
| Fuse on-screen UI widgets | STUDIO_GATED (Fuses themselves run on Free) | Fuse SDK PDF (June 2023) |
| AI APIs: TranscribeAudio, CreateSubtitlesFromAudio, Magic Mask, Smart Reframe, Voice Isolation, IntelliSearch, Slate, GenerateSpeech, Dolby Vision analysis | STUDIO_GATED (+ Extras downloads for some) | Scripting README "Studio and AI Scripting APIs"; samuelgursky (free 21.0.3.7 modal) |
| >UHD / >60 fps / noise reduction / Studio ResolveFX | STUDIO_GATED | Studio limitation dialog text (observed) |

**Policy:** none of these will be probed on Free. A Studio-gated call can raise the limitation modal
and poison later calls until a human dismisses it (samuelgursky, free 21.0.3.7; our UIManager event).

## 11. Fusion surface

| Layer | What exists | Free 21.1 | Evidence |
|---|---|---|---|
| Comp on a timeline item | `AddFusionComp`, `Import/ExportFusionComp`, `GetFusionCompByIndex/Name`, `Load/Rename/DeleteFusionCompByName` | VERIFIED (except Load/Delete edge cases) | OURS-LIVE |
| Comp creation in timeline | `InsertFusionCompositionIntoTimeline` (ripples all unlocked tracks — TypeTrack), `InsertFusionTitleIntoTimeline("Text+")`, `InsertFusionGeneratorIntoTimeline` | VERIFIED (insert); ripple side-effect unmeasured | OURS-LIVE; TypeTrack |
| Composition object (`AddTool`, `FindTool`, `GetToolList`, `Lock/Unlock`, `StartUndo/EndUndo`, `GetAttrs`) | documented only in `libfusionsystem.dylib` help strings + manual prose; no local scripting guide | NOT_TESTED (probe written, never run) | ARTIFACT; AutoSubs uses FindTool/SetInput on 21.1 Free |
| Tool/Input (`SetInput/GetInput`, `ConnectInput`, `AddModifier`, keyframes) | same | NOT_TESTED | samuelgursky: Lock caveat, AddModifier registry IDs |
| `Composition:Render` | — | **HAZARD (prior art)**: crashes Resolve 21.1 from a script state | AutoSubs caption-styles.md:63-70 — Medium |
| `fusion:Execute` / `comp:Execute` / scriptlibs | — | **HAZARD for resident loops** (executor monopolization) | AutoSubs A/B, 21.1 macOS — High |
| `.setting` macros/templates | 417 bundled in `Templates.drfx` (Edit Titles 134, Transitions 67, Generators 44, Effects 29; Fusion 143); names = basenames; DRFX bundles; `.setting` in a `.drb` via ImportFolderFromFile (AutoSubs) | names not enumerated; InsertFusionTitle("Text+") VERIFIED | ARTIFACT; DOC-BMD Fusion Templates README |
| OGraf HTML templates | web-component titles rendered by OGrafLoader/WKWebView, install to `…/Templates/Edit/Titles/OGraf/`; build scripts shipped | NOT_TESTED; Free/Studio not stated | DOC-BMD `Developer/OGraf HTML Templates/` |
| Fuses (Lua plugin tools) | SDK PDF (June 2023, 145 pp), 18 examples; run on Free; UI widgets Studio | NOT_TESTED | DOC-BMD |

## 12. Plugin / effect surface

| Surface | Free 21.1 | Evidence |
|---|---|---|
| LUTs (`Graph.SetLUT`, `RefreshLUTList`, `ExportLUT`) | VERIFIED within master LUT folder (124 files); outside → FAILED (documented rule); ExportLUT 33-pt verified (17/65/PanasonicVLUT untested); prior art: ExportLUT needs Color page (Studio 21.1.0.14) | OURS-LIVE; DOC-BMD; samuelgursky |
| DCTL as LUT (file in LUT folder) | NOT_TESTED, unlabelled in manual ch.202 | DOC-BMD |
| DCTL ResolveFX / `ValidateDCTL` / `EncryptDCTL` | STUDIO_GATED (plugin); API methods present-only | DOC-BMD; samuelgursky one-line bug |
| OpenFX (`/Library/OFX/Plugins`, SDK 1.4, 4 samples) | `InsertOFXGeneratorIntoTimeline` FAILED (names unknown); OFX transitions via `AddTransition category:'ofx'` untested | DOC-BMD OpenFX README (12 May 2026); OURS-LIVE |
| ResolveFX (built-in) | not exposed as a scripting surface beyond names | INFERRED |
| Transitions | `AddTransition` (simple/fusion/ofx/audio) — one variant verified; 67 Edit transition templates exist | OURS-LIVE; ARTIFACT |
| Generators/titles | Edit "10 Step", "Text", Fusion "Text+", "Noise Gradient" verified | OURS-LIVE |
| Codec plugins | STUDIO_GATED | DOC-BMD |

## 13. Interchange surface

| Format | Export (Free 21.1) | Import (Free 21.1) | Prior-art caveats |
|---|---|---|---|
| FCPXML 1.9 | VERIFIED (file) | VERIFIED | wasserman generator (int fps) |
| FCPXML 1.8 | VERIFIED (file) | NOT_TESTED | — |
| FCPXML 1.10 | VERIFIED (**bundle dir** `Info.fcpxml`) | FAILED on dir path; **inner file import NOT_TESTED** | samuelgursky: inner file round-trips |
| EDL | VERIFIED | VERIFIED | video-only, reel AX (samuelgursky); BL fades dropped on import |
| OTIO | VERIFIED | VERIFIED | drops timeline markers on export; needs Resolve-shaped OTIO; doesn't relink without importSourceClips |
| FCP7 XML | VERIFIED | VERIFIED | `<sequence><name>` wins; may return an existing timeline |
| AAF (new) | VERIFIED | VERIFIED | AAF resets transforms |
| DRT | VERIFIED | VERIFIED | only DRT kept everything; drops item markers; refused DRT can raise a modal |
| CSV edit index | VERIFIED | n/a | — |
| AAF existing, EDL CDL/SDL/missing-clips, TAB, ALE, ALE+CDL, HDR10 A/B, Dolby Vision XML | NOT_TESTED | — | — |
| ADL import, `Timeline.ImportIntoTimeline` (AAF) | — | NOT_TESTED | — |
| DRB (bin) | VERIFIED | VERIFIED (into current folder) | AutoSubs ships templates this way |
| DRP | ExportProject run in crash requests, result lost | ImportProject idem | — |
| DRA (archive) | NOT_TESTED | NOT_TESTED | **ArchiveProject with media flags SIGSEGV 4/4** (Studio 21.1.0.14) → HAZARD |
| DRX (grade) | VERIFIED (via stills export) | ApplyGradeFromDRX VERIFIED | Color page needed (prior art) |
| SRT | — | **VERIFIED** (ImportMedia + AppendToTimeline onto subtitle track, 2 items) | contradicts "no SRT placement" claims (Yasei, samuelgursky 21.0.0.48) |
| Offline .drp/.drt/.drx/Project.db authoring | — | — | samuelgursky advanced server (Studio-calibrated; Free App-Store DB path differs) — out of scope |

## 14. UI / OS surface

| Surface | Status | Evidence |
|---|---|---|
| UIManager | QUARANTINED | OURS-LIVE |
| Modal dialogs (limitation upsell, save prompts, import refusals) | block the API; **no project has a dismiss mechanism** | ET-sec, saadk408, samuelgursky, OURS-LIVE |
| AppleScript / Accessibility menu picks | possible to *open* dialogs (emircbngl); completing operations not demonstrated; not tested by us | SRC — Low |
| Page navigation (`OpenPage`) | API present; run inside crash #2 (result lost); prior art: some getters/setters switch pages implicitly | OURS-LIVE (log shows page changes); samuelgursky |
| Keyboard/layout/prefs presets | Save/Export ran inside crash #2; **possible leftovers** (`rr-probe*`) | OURS (exports dir) |
| Screen capture of Resolve for verification | `screencapture` worked (crash diagnosis) | OURS-LIVE |

## 15. Transport / bridge surface

| Property | saadk408 (ours) | AutoSubs | ET-sec |
|---|---|---|---|
| Host state | Scripts menu | Scripts menu | Console |
| Request | `next.lua` (`loadfile`, empty env) | `request.lua` (`loadfile`) | TCP (FFI) |
| Response | `Fusion.prefs` hex, SetPrefs+SavePrefs per response | prefs base64 Ack + Response | socket |
| Ack before work | no | **yes** | n/a |
| Idle `fusion:` traffic | none (bmd.fileexists poll, 50 ms) | ~2 reads/s, no writes | n/a |
| Stale requests | refused >120 s with error | ignored >120 s silently | — |
| Ownership/duplicate loops | session id; takeover returns | Probe/Owner/Claim tokens | — |
| Modal handling | none | none | none |
| Survives Resolve restart | no (manual click) | no | no |

**Constraints for the Operator's transport (from evidence):**
1. Scripts-menu host only; never `fusion:Execute`/scriptlib/Console-executor loops (AutoSubs, High).
2. Minimal `fusion:` traffic; prefs writes only per response (AutoSubs `FusionApp::PrefsChanged` crash, High).
3. One request at a time; short liveness check separate from long operations (AutoSubs ack pattern).
4. Long synchronous calls (render with quick export, transcribe, archive, LoadProject on a dirty
   project) block the bridge — start async and poll (saadk408 README, High).
5. Every request carries a **breadcrumb** (written by the client before send, cleared after reply) so
   a crash identifies the call (samuelgursky method).

---

## 16. Gaps in our 410-method registry

Classes: **1** must investigate · **2** static research sufficient · **3** safe live probe possible ·
**4** Studio-only, no Free probe · **5** dangerous, quarantine · **6** not useful for our architecture ·
**7** already covered.

| Gap | Class | Note |
|---|---|---|
| Fusion object model (Composition/Tool/Input, AddTool, ConnectInput, SetInput, keyframes) | **1, 3** | central to titles/captions; `m_fusion` probe exists, never run |
| `.setting` template names (417) and Insert*/AddTransition name validity | **2, 3** | enumerate statically from `Templates.drfx`; probe a few names |
| Text+ caption placement pattern (template in pool → AppendToTimeline → comp → SetInput) | **1, 3** | proven by AutoSubs on 21.1 Free |
| AddTransition with handled fixtures (all categories/alignments) | **1, 3** | fixture fix (§18) |
| FCPXML 1.10 inner-file import; AAF existing; ALE; TAB; EDL subtypes; ADL; ImportIntoTimeline | **3** | file-level, low risk |
| Render pipeline (format/codec, settings, job, start, poll, file verify; localized JobStatus) | **1, 3** | high value; page-switch side effect |
| NormalizeAudioLevel, AutoAlignClips, InsertAudioToCurrentTrackAtPlayhead | **1, 3** | 21.1 additions |
| Page navigation + page-dependent APIs (ExportLUT, ApplyGradeFromDRX, ExportStills) | **3** | wrap with restore |
| Project-settings / render / keyboard / layout presets | **3** (cleanup leftovers first) | leftover risk from crash #2 |
| API constants (~235) and TypedDict keys (~566: ProjectSettings 158, RenderSettings 33, TimelineItemProperties 47, RenderJobInfo 29) | **2** | static inventory into registry |
| Project lifecycle: Create/Load/Save/Close/Delete/Export/Import/Archive/Restore | **5** (Delete, Archive) / **1** (others, isolated) | §19 |
| Studio AI methods (Transcribe, CreateSubtitlesFromAudio, MagicMask, SmartReframe, VoiceIsolation, IntelliSearch, Slate, GenerateSpeech, DolbyVision) | **4** | mark STUDIO_GATED |
| UIManager / UIDispatcher | **5** | quarantined |
| Workflow Integrations, external scripting, Python, native MCP, codec plugins | **4** | static only |
| Fuses | **2** (then 3 if needed) | SDK shipped |
| OGraf HTML titles | **2, 3** | could replace Chrome-PNG captions inside Resolve |
| DCTL as LUT | **3** | unlabelled; LUT-folder file |
| OpenFX names / OFX generators | **2** | enumerate installed OFX (OFXPluginCacheV2.xml) |
| Render start/end scripts, in-tool scripts, SimpleExpressions | **2** | possible future hooks; executor caution |
| `Composition:Render`, `fusion:Execute` loops | **5** | prior-art hazards |
| Cloud projects, MediaStorage clone, stereo, multicam Smart Switch | **6** | not needed now |
| Offline DB / .drp authoring | **6** (for now) | Studio-calibrated, risky |
| Methods already VERIFIED (263) | **7** | keep, re-tag getter-only ones |

## 17. Capability graph (basis for the Resolve Operator)

Notation: step status in brackets — V verified on Free · P present only · N not tested · S Studio ·
H hazard.

**A. Media ingest.**
`file paths` → `SetCurrentFolder(bin)` [V] → `ImportMedia({paths})` (list form) [V] *(dict form [F])* →
`MediaPoolItem` → verify: `GetClipProperty()` File Path / Duration / FPS / Resolution [V], count delta
in bin [V]. Alt: `MediaStorage:AddItemListToMediaPool` [V].

**B. Timeline assembly (social 9:16).**
`project settings 1080×1920@30` [V via SetSetting] → `CreateEmptyTimeline` [V] → `AddTrack` [V] →
`AppendToTimeline([{mediaPoolItem,startFrame,endFrame(excl.),trackIndex,recordFrame}])` [V; integers
only per AutoSubs] → `AddTransition` [V one variant; **needs handles**] → `SetFades`/`SetSpeed` [V] →
verify: `GetItemListInTrack` order/start/duration [V], `GetEndFrame` [V].

**C. Captions (inside Resolve).**
Route 1 SRT: `ImportMedia(srt)` → `AddTrack("subtitle")` → `AppendToTimeline` [V] → verify subtitle items [V]; styling [N, no API].
Route 2 Text+ (AutoSubs): template `.setting` in a `.drb` → `ImportFolderFromFile` [V] →
`AppendToTimeline(template, recordFrame, trackIndex)` [V] → `GetFusionCompByIndex(1)` [V] →
`FindTool("Template")`/`FindToolByID("TextPlus")` [N] → `SetInput("StyledText")` [N] → verify:
`GetInput` [N] + `ExportCurrentFrameAsStill` [N]. Route 3: Studio `CreateSubtitlesFromAudio` [S].
Transcript itself comes from outside Resolve (whisper.cpp — #110).

**D. Color.**
`clip` → `OpenPage("color")` [N] → `GetNodeGraph` [V] → `SetLUT(rel path in master folder)` [V] →
`SetCDL` [UNVERIFIABLE] → `AddVersion`/`LoadVersionByName` [V] → verify: `GetLUT` [V], `ExportLUT` file
[V], still export for pixels [N]. Avoid `CopyGrades` without AddVersion (destroys prior grade).

**E. Fusion graphics.**
`clip` → `AddFusionComp` [V] or `InsertFusionTitleIntoTimeline("Text+")` [V] → `AddTool`/`ConnectInput`/
`SetInput` [N] → verify: `GetToolList`, `GetInput`, wiring via `GetConnectedOutput` [N], frame still
[N]. **Never** `Composition:Render` [H, prior art].

**F. Audio finishing.**
`audio item` → `NormalizeAudioLevel({normalizationMode="YouTube"|"EBU R128", …})` [P] → verify:
`AudioVolume` property delta [N] + rendered loudness (ffmpeg ebur128, outside) [N].

**G. Render & deliver.**
`timeline` → `SetCurrentRenderFormatAndCodec("mp4","H264")` [P] → `SetRenderSettings` (one key set,
non-empty CustomName, absolute MarkIn/Out) [P] → `AddRenderJob` [P] → `StartRendering(jobId)` [P] →
poll `GetRenderJobStatus` (CompletionPercentage, Error — not localized JobStatus) [P] → verify: file
exists + ffprobe (outside) [N]. Side effect: switches to Deliver page.

**H. Interchange round-trip.**
`timeline` → `Export(path, EXPORT_*)` [V] → `ImportTimelineFromFile(unique name)` [V for EDL/OTIO/
FCPXML 1.9/FCP7/AAF/DRT] → verify item count/order [V].

**I. Review markers.**
`AddMarker(frame, color, name, note, dur, customData)` [V] → `GetMarkers` / `GetMarkerByCustomData` [V]
→ delete by custom data [V].

## 18. Known false-failure risks (our six FAILED + suspicious results)

| Our result | Expected | Actual | Alternative hypothesis | Confidence in alt. | Next safe action |
|---|---|---|---|---|---|
| `AddTransition` Cross Dissolve → nil (variants 1–4) | transition item | nil | **zero handles**: our timeline used whole clips (no spare frames); prior art: zero handles → None (Studio 21.1.0.14) | High | re-probe with trimmed clips (handles ≥ duration/2) |
| FCPXML 1.10 re-import FAILED | timeline | None | we passed the **bundle directory**; inner `Info.fcpxml` round-trips (prior art) | High | import inner file |
| `SetLUT` with .cube outside LUT folders | True | False | documented resolution rule, not a Free limit | High | copy into master LUT subfolder + RefreshLUTList + relative path (mutates user LUT folder → needs approval) |
| `ImportMedia([{FilePath=…}])` → nil (3/3) | items | nil | Lua table→dict marshalling of the TypedDict (Python works on Studio), or a Free-21.1 change | Medium | keep list form; optionally test `{FilePath=…, StartIndex=0, EndIndex=0}` variants — low value |
| `InsertOFXGeneratorIntoTimeline` → nil | item | nil | we guessed names; valid OFX names unknown | High | read installed OFX names from `OFXPluginCacheV2.xml` (static), then probe one |
| Color/Fusion output cache setters → false | True | false | project cache settings ("Render Cache" mode None/User), not edition | Medium | low value; leave |
| `CreateMulticamClip` inconsistent | clip | 0 values / 1 clip | `createBinForSourceClips` default moves clips to a new bin; our verification counted the wrong bin | Medium | re-probe counting all bins (low priority) |
| `GetSelectedClips` first failure | table | nil | missing fixture clip (our bug), later VERIFIED | High | none |
| Getter-only "VERIFIED" (68) | — | returned a value | value correctness unchecked | — | re-tag as `EXECUTED_READ` unless cross-checked |
| ExportStills worked once | — | — | prior art: needs Gallery panel visible → may be state-dependent | Medium | treat as conditional |

## 19. Known crash / hazard registry

| ID | Operation | Evidence | Status | Policy |
|---|---|---|---|---|
| H1 | Read `fusion.UIManager` | Studio limitation modal on Free 21.1.0.17 (user screenshot) | **QUARANTINED** | `core.FORBIDDEN`; registry status FORBIDDEN |
| H2 | `CreateProject` → `LoadProject`(back) → `DeleteProject` in one request | SIGSEGV 2/2 (10:51:22, 11:18:02), stack `ProjectManager::UiProjectManagerBinView` ← `Fusion::HandleUIEX`; prior art: DeleteProject unreliable when target was current; separate SIGSEGV in DeleteProject→LoadProject (Studio 21.1.0.14) | **CRASHED · REPRODUCED · QUARANTINED** | no project deletion by automation at all; no retries, no variations |
| H3 | Resident loop via `fusion:Execute` / scriptlib | AutoSubs A/B 21.1 macOS: executor monopolized, macros/Console/text focus broken | QUARANTINED (by design) | Scripts-menu host only |
| H4 | `Composition:Render` from a script state | AutoSubs: crashes Resolve 21.1 | QUARANTINED (prior art) | never call; use ExportCurrentFrameAsStill |
| H5 | High-rate `fusion:` / SetPrefs traffic | AutoSubs: `FusionApp::PrefsChanged` crash at quit; suspected crash mid colour-drag | HAZARD (prior art) | prefs only per response |
| H6 | `ArchiveProject` with media flags | samuelgursky: SIGSEGV 4/4 (Studio 21.1.0.14) | QUARANTINED (prior art) | never |
| H7 | Studio-gated call on Free | modal + later calls fail until "Not Yet" (free 21.0.3.7); our UIManager event | QUARANTINED class | no Studio probes on Free |
| H8 | `SaveProject` on "Untitled Project" | headless hang (samuelgursky) | HAZARD (prior art) | guard on project name |
| H9 | `LoadProject` with a dirty current project | can raise a save modal (saadk408) | HAZARD | always SaveProject first (rr.project.load does) |
| H10 | DRT import refusal | can raise a blocking modal (samuelgursky) | HAZARD | only import DRTs we exported |
| H11 | Any modal | blocks the bridge; no dismiss mechanism anywhere | HAZARD | client timeout + human escalation |
| H12 | Preset leftovers after crash #2 | `rr-probe*` layout/keyboard/prefs/render/project-settings presets may exist | UNKNOWN | read-only listing before any cleanup (approval) |

## 20. Safe discovery protocol (for the next live phase)

1. Static check first: registry entry, prior-art observations, hazard list.
2. One capability per batch item; **one bridge request per case**; prefer read-only.
3. Forbidden: UIManager, project switching, project deletion/archive, Studio-gated calls,
   `Composition:Render`, `fusion:Execute`, Console loops.
4. Mutations only in the disposable project `rr-scratch-107` (already open is a precondition; no
   switching by automation). Save before mutation.
5. Record: Resolve version/edition (from `diagnostics.env`), page, project, timeline, fixture, inputs,
   expected result.
6. Write a **breadcrumb** (case id, time) to disk before sending; clear after the reply.
7. Execute → read back → verify artifact/state → **positive control** for any failure.
8. Classify with the states above; FAILED must include EXPECTED / ACTUAL / ERROR / POSSIBLE CAUSE /
   CONFIDENCE / NEXT SAFE ACTION.
9. Timeout or dead bridge = stop the batch, screenshot, read `ResolveDebug.txt`, report; never retry a
   crash; never restart Resolve to "try again".
10. Update registry; append observation with source=OURS-LIVE, version, edition, platform, condition.

## 21. Recommended next experiments (awaiting approval — none started)

**Batch 0 — read-only safety checks.**
- `diagnostics.env`, current project/timeline/page.
- List presets (layout, keyboard, render, project-settings) for `rr-probe*` leftovers. Read only.

**Batch 1 — false-failure re-tests (low risk, scratch project).**
| # | Capability | Change vs before | Expected | Verify |
|---|---|---|---|---|
| 1.1 | AddTransition | timeline built from **trimmed** clips (handles) | Cross Dissolve item, duration as set | item in track list; start/end straddle cut |
| 1.2 | FCPXML 1.10 import | import `<bundle>/Info.fcpxml` | timeline | item count |
| 1.3 | OFX generator | name read from `OFXPluginCacheV2.xml` | item | item count |

**Batch 2 — Fusion object model (comp on a duplicate timeline; no Render, no Execute).**
`m_fusion` cases: tool list; AddTool TextPlus + SetInput/GetInput; Merge + ConnectInput + wiring
read-back; keyframes; undo/delete; ExportFusionComp. Then the AutoSubs Text+ caption route on one
clip, verified by `GetInput` and an `ExportCurrentFrameAsStill` frame.

**Batch 3 — audio 21.1 (duplicate timeline).**
`GetNormalizeAudioModes` → `NormalizeAudioLevel` YouTube on one item → AudioVolume delta.

**Batch 4 — render (one case per request).**
format/codec → settings → job → start → poll (CompletionPercentage/Error) → file exists → delete job;
note Deliver-page switch.

**Batch 5 — static inventories (no Resolve).**
417 template names from `Templates.drfx`; ~235 constants; ~566 TypedDict keys; OFX names; registry
schema extension (§22).

**Explicitly not proposed:** any project lifecycle beyond SaveProject; Studio AI; UIManager; Archive;
LUT-folder writes (needs separate approval because it changes the user's install).

## 22. Resolve Operator architecture

```
Claude
  │  (MCP)
Resolve Operator MCP ── capability-level tools (assemble_timeline, add_captions, apply_lut,
  │                       normalize_audio, render_and_verify, export_interchange, inspect, preflight)
  │
Capability Registry ── per method AND per capability: states (§How to read), observations[]
  │                     {source, version, edition, platform, condition, result, confidence},
  │                     hazard/quarantine flags, write-only flags, page/UI requirements
  │
Safe Operation Layer ── refuses QUARANTINED / STUDIO_GATED on Free; plan → apply → re-read → verify;
  │                     destructive needs confirm; archive timeline before mutation; page
  │                     save/restore; breadcrumbs; positive controls; contradiction counter
  │
Lua core (rr.*) ── loaded with dofile in the bridge request; no Execute, no Render, no UIManager
  │
Lua bridge (Scripts-menu resident loop, file + Fusion.prefs mailbox, per-response prefs writes)
  │
DaVinci Resolve 21.1 Free ── Media / Timeline / Fusion comps / Color / Fairlight / Render
  │
External engines where Resolve is not the right tool (#110): whisper.cpp transcription, ffmpeg
loudness/QC/encodes, Chrome/HTML caption and poster rendering, interchange file generation.
```

What the Operator must know per capability: can/cannot on Free · Studio-only · needs UI or a page ·
write-only · unverifiable · dangerous · quarantined · how to verify its own result.

**Registry schema extension (proposal, not implemented):** add `observations[]` (external and ours,
each with source/version/edition/platform/condition/result/confidence), statuses `FREE_COMPATIBLE`,
`STUDIO_GATED`, `QUARANTINED`, `FORBIDDEN`, `EXECUTED_READ` (getter-only), fields `requires_page`,
`requires_ui`, `write_only`, `side_effects`, `positive_control`, and a capability layer (§17) above
methods.

---

*Stop point: static/prior-art phase complete. No live Resolve call has been made since 11:18:02.
Next step requires approval of a batch from §21.*
