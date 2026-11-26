# DaVinci Resolve 21.1 Free — capability discovery (work in progress)

Date: 2026-10-01. Status: **WORK IN PROGRESS — live execution halted after crash #2 (11:18:02)**.
Issue: #107. Branch: `feat/107-resolve-capabilities`. Base: `dev@60cbd98`.

This is a state report, not a plan. It reconstructs everything done so far from the files on disk,
the Resolve logs and the upstream source. No recommendations are made here.

Tags: **[D]** documented (Blackmagic or upstream) · **[O]** observed by us · **[I]** inferred.

All counts were recomputed from `packages/resolve/capabilities/` and match the on-disk
`registry.json` (generated 10:57). The package itself (`packages/resolve/`) is **not committed yet**;
this document is.

---

## 1. Starting point

- **Trigger:** "Are you connected to DaVinci Resolve?", then "is this ChatGPT answer about what
  `saadk408/davinci-resolve-lua-mcp` can do correct?", then the brief: *discover the real Free
  boundary first, then build outward*.
- **Resolve:** 21.1.0.17 **Free** (`IsStudio()` = false [O]; crash dumps say `v21.1.0.0017` [O]).
- **Machine:** macOS Darwin 25.6.0, Apple Silicon (arm64), `m4.local`. MCP server on Node 24.21.0;
  our client/tests on Bun 1.3.14 [O].
- **Before this work:** research doc
  [`2026-10-01-davinci-resolve-free-scripting-research.md`](2026-10-01-davinci-resolve-free-scripting-research.md)
  (#105/#106); bridge installed from reviewed upstream commit `a10acbc`, registered as user-scope MCP
  server `resolve`, `RLB_AUTO_INSTALL=false` [O].
- **What the bridge promised [D, upstream README]:** 15 tools + `run_lua` running Lua inside Resolve
  with the live `resolve` object; file-based, no network.
- **Assumptions that turned out wrong:**

  | Assumption | Outcome |
  |---|---|
  | A present method is a working method | Wrong — several fail on Free (§6) |
  | README "canonical" call forms are the right ones | Wrong for `ImportMedia` |
  | Reading `fusion.UIManager` is harmless | Wrong — raises the Studio limitation modal [O] |
  | ChatGPT: UIManager is a "hackable layer" | Wrong on Free [O] |
  | ChatGPT: "440-tool MCPs have broader coverage" | They need external scripting = Studio [D]; not tested by us |

## 2. Upstream MCP source (`~/cod/ship/davinci-resolve-lua-mcp` @ `a10acbc`)

Local additions: untracked `.no-rails`, `bun.lock` only.

- **Layout:** `bridge/resolve_mcp_bridge.lua` (595 lines); `scripts/claude_diag.lua` (sandbox
  diagnostic, creates bins — deliberately not installed); `src/` = `server.ts`, `protocol.ts`,
  `prefs.ts`, `lua.ts`, `config.ts`, `bridgeInstall.ts`, `docsSearch.ts`, `log.ts`, `main.ts`,
  `index.ts`; bundle `server/index.js`; `tests/` 12 TS files + `tests/lua/run_tests.lua`;
  `types/resolve_host.d.lua`; `docs/windows.md`.
- **Live objects [D]:** `acquire_resolve()` tries global `resolve` → `Resolve()` →
  `bmd.scriptapp("Resolve")`, accepting only an object whose `GetProductName` returns a string.
  `acquire_fusion()` takes the first of `fusion`/`fu`/`app` with `SetPrefs`, else `resolve:Fusion()`.
- **Transport [D]:** file mailbox, no sockets. Server `BridgeClient.exchange()` (`src/protocol.ts`)
  writes `next.lua.tmp` → renames to `<state_dir>/next.lua`. Bridge `run_loop()` polls
  `bmd.fileexists` every 0.05 s (`TICK`) → `load_request()` (`loadfile`, empty env) → `dispatch()` →
  `handle_request()` → `set_response()` writes hex JSON via
  `fusion:SetPrefs("Global.ResolveLuaBridge.RLBResp")` + `SavePrefs`; the server polls `Fusion.prefs`.
- **Protocol [D]:** v1, ops `run`/`ping`/`stop`; `validate_request()` checks id/session/ts; `run`
  requires this bridge's session id (`*` only for ping/stop); requests older than 120 s (`STALE_S`)
  refused.
- **`run_lua` [D]:** `run_chunk()` = `loadstring` + `setfenv(make_env())` (env: captured `print`,
  `resolve`, `fusion`, `fu`, `app`, falling through to `_G`), `xpcall`, first return value →
  `json_value`, size-capped by `fit_response`.
- **Safeguards [D]:** single-instance lock + in-process mutex; stale-request refusal; 3-strike health
  check after failed runs; response cap 64 KB default / 192 KB ceiling (`request_max_kb`);
  `delete_markers` needs `confirm`; `run_lua` flagged destructive; state dir mode 0700.
- **Tools [D]:** `resolve_status`, `run_lua`, `get_project_info`, `list_projects`, `list_timelines`,
  `list_media_pool_clips`, `get_timeline_items`, `add_marker`, `delete_markers`,
  `set_current_timeline`, `open_project`, `render_current_timeline`, `get_render_status`,
  `stop_bridge`, `scripting_api_docs`.
- **Config [D]:** `RLB_STATE_DIR`, `RLB_PREFS_DIR`, `RLB_SCRIPTS_DIR`, `RLB_DOCS_DIR`,
  `RLB_AUTO_INSTALL`, `RLB_DEFAULT_TIMEOUT_S`, `RLB_MAX_RESPONSE_KB`, `RLB_LOG_LEVEL`.
  Deps: `@modelcontextprotocol/server`, `zod`. Upstream tests: 85 TS cases + Lua suite (not run by us).
- **Documented limits [D]:** Free 21.1 only, measured on 21.1.0.17, "a point release can change
  what works"; one request at a time; cannot answer modal dialogs; long synchronous calls block;
  the last answer stays in `Fusion.prefs` (mode 0666).

## 3. Resolve 21.1 environment

| Fact | [D] | [O] | [I] |
|---|---|---|---|
| 21.1.0.17 Free | | `GetVersionString`, `IsStudio()=false` | |
| Runtime | upstream: LuaJIT 5.1 | `_VERSION="Lua 5.1"`, `jit.version="LuaJIT 2.1.1785558812"` | |
| Globals in `run_lua` | | `resolve`, `fusion`/`fu`/`app` userdata; `comp` nil | |
| Present | | `dofile`, `loadfile`, `loadstring`, `setfenv`/`getfenv`, `bit`, `jit`, `coroutine`, `module`, `newproxy` | |
| Absent | upstream README | `require`, `package`, `io`, `debug`, `ffi` = nil | |
| `os` | | only `clock`, `date`, `difftime`, `getenv`, `time`, `tmpname` | |
| `bmd` | | 28 fields incl. `fileexists`, `direxists`, `wait`, `readstring`, `writestring`, `scriptapp`, `UIDispatcher` | |
| `dofile` with absolute paths | | works (the `rr` modules load this way) | |
| `dofile`'d code runs in `_G`, not the request env | | yes — the cause of crash #2 (§9) | |
| Python on Free | ReadMe.rtf: moved to Studio | `.py` not listed in Scripts menu (earlier session) | |
| External scripting | Studio-only (research doc) | not tested | |
| UIManager | Studio-only since 19.1 (staff posts) | reading `fusion.UIManager` raised the limitation modal | |
| A modal blocks the API | upstream README | requests resumed after the dialog was dismissed | |
| Bridge survives project switches | | yes (`CreateProject`/`LoadProject`/`rr.project.load`) | |
| Bridge survives a Resolve restart | upstream: no | needs a manual Scripts-menu click | |
| Studio-gated calls return False on Free | README "Studio and AI Scripting APIs" | **not observed** — risky group never ran | |

## 4. Official API material

- Local: `/Library/Application Support/Blackmagic Design/DaVinci Resolve/Developer/Scripting/` —
  `DaVinciResolveScript.pyi` (2765 lines), `README.md` ("Last Updated 31 Aug 2026"),
  `CHANGELOG.md` (§21.1), `Examples/` (listed only). Also `/Applications/DaVinci Resolve/Documents/ReadMe.rtf`
  (via the research doc) and the master LUT folder.
- **410 methods**, exact: `scripts/inventory.ts` → `parsePyi()` counts every `\tdef` in non-TypedDict
  classes. Resolve 46 · ProjectManager 27 · Project 54 · MediaPool 28 · MediaPoolItem 44 ·
  Timeline 64 · TimelineItem 93 · ColorGroup 5 · Folder 13 · Gallery 8 · GalleryStillAlbum 6 ·
  Graph 11 · MediaStorage 11 · GalleryStill/Fusion/FusionComp 0 (stubs) = 16 classes.
- **21.1 additions:** 48 (hand-expanded `ADDED_IN_21_1`, guarded by `checkChangelog211()` against the
  15 "Added" lines).
- **README:** 20 deprecated-function rows (19 unique — `AddItemsToMediaPool` appears twice), 21
  deprecated calling conventions, 3 unsupported forms.
- **Parser defect:** README's ProjectManager deprecations (`GetProjectsInCurrentFolder`,
  `GetFoldersInCurrentFolder`) are not captured (spaces in their return text).
- Generated: `capabilities/resolve-api.json`.

## 5. Capability discovery (410 documented methods)

| Category | doc | present | executed | verified | unverif. | empty | failed | not tested | present only |
|---|---|---|---|---|---|---|---|---|---|
| application | 14 | 14 | 9 | 7 | 0 | 2 | 0 | 3 | 2 |
| audio | 24 | 24 | 7 | 5 | 0 | 2 | 0 | 0 | 17 |
| clips | 16 | 16 | 11 | 10 | 0 | 1 | 0 | 1 | 4 |
| color | 60 | 60 | 53 | 48 | 5 | 0 | 0 | 0 | 7 |
| fusion (item comp methods) | 18 | 18 | 17 | 14 | 0 | 2 | 1 | 0 | 1 |
| markers | 24 | 24 | 22 | 20 | 0 | 2 | 0 | 0 | 2 |
| media_pool | 35 | 35 | 28 | 28 | 0 | 0 | 0 | 1 | 6 |
| media_storage | 11 | 11 | 7 | 7 | 0 | 0 | 0 | 3 | 1 |
| metadata | 21 | 21 | 21 | 21 | 0 | 0 | 0 | 0 | 0 |
| presets | 26 | 26 | 5 | 5 | 0 | 0 | 0 | 4 | 17 |
| project | 38 | 38 | 15 | 14 | 0 | 1 | 0 | 8 | 15 |
| render | 34 | 34 | 13 | 11 | 0 | 2 | 0 | 0 | 21 |
| timeline | 31 | 31 | 27 | 25 | 0 | 1 | 1 | 1 | 3 |
| timeline_items | 45 | 45 | 39 | 36 | 1 | 1 | 1 | 3 | 3 |
| tracks | 13 | 13 | 12 | 12 | 0 | 0 | 0 | 0 | 1 |
| **total** | **410** | **410** | **286** | **263** | **6** | **14** | **3** | **24** | **100** |

How to read it:

- **"Verified" is two standards mixed:** 195 of 263 are case-backed (117 of those are mutating
  methods); **68 are getter-only** ("returned a non-empty value", no read-back).
- Categories come from a regex heuristic (`category()` in `registry.ts`): approximate groupings.
- Fusion **node-graph** scripting (`AddTool`, `ConnectInput`, …) is untested — `m_fusion` never ran.
- Render, audio normalize, pages, presets and project-manager probes have **no recorded results**:
  they ran inside the crash-#2 request and the results were lost.
- 21.1 additions (48): 27 verified, 16 present only, 5 not tested.
- Studio/AI: **0 executed** (risky group never ran) → `STUDIO_ONLY` = 0, nothing observed.

## 6. Discoveries

| Topic | Expected | Actual | Evidence | Current decision |
|---|---|---|---|---|
| `ImportMedia` | canonical `[{FilePath=…}]` works | returns nil, 3/3 runs; deprecated `{paths}` works; `StartIndex`/`EndIndex` dict also fails | `raw/m_media.json` `import.*` | module uses the deprecated form; registry: verified ⚠ partial |
| Output blanking (21.1) | margins | **edge coordinates**: unblanked 1080×1920 = Top 0, Bottom 1920, Left 0, Right 1080; margins blanked almost everything | ad-hoc diagnosis + `raw/m_timeline.json` | probe rewritten; verified |
| FCPXML 1.10 export | a file | a **bundle directory** (`Info.fcpxml`), does not re-import; 1.8/1.9 are files, 1.9 re-imports | `m_timeline` | recorded; module exports 1.9 |
| Timeline import | — | EDL, OTIO, FCP7 XML, AAF, DRT re-import | `m_timeline` | verified |
| `.drb` import | into root | into the **current** folder | `m_media pool.import_folder_drb` | noted in module |
| MediaStorage browse | any path | only configured Media Storage volumes; other paths empty | `m_media storage.browse` | recorded |
| `AppendToTimeline` `endFrame` | inclusive | **exclusive** (0..29 → 29 frames) | `m_media` | recorded |
| `AddTransition` (21.1) | Cross Dissolve works | variants 1–4 (Cross Dissolve) nil; **variant 5 "Dip To Color Dissolve", alignment right** works | `raw/m_items.json` | verified for that variant only |
| `CreateMulticamClip` (21.1) | returns a clip | ad-hoc: no return value, no clip; suite run: `values_returned 1`, 1 clip in bin | ad-hoc vs suite | **inconsistent; weak "verified"** |
| `SetLUT` | any `.cube` | master-folder relative/absolute OK; outside LUT folders rejected | `m_color graph.lut_*` | ⚠ partial |
| Color/Fusion output cache setters | toggle | return false | `m_items item.caches` | `EXISTS_BUT_FAILED` |
| OFX generators | insert by name | 5 guessed names rejected; no list API | `m_timeline` | `EXISTS_BUT_FAILED` (not proven unsupported) |
| Audio item properties | `Volume` | `AudioVolume`, `AudioPan` (+ pitch keys) | `m_items` | verified |
| UIManager | callable | read → Studio modal | user screenshot | quarantined |
| Python / external scripting | — | Studio-only | ReadMe.rtf, research doc | out of scope |
| Project delete after scripted switch | works | **SIGSEGV, 2/2** | ResolveDebug logs | hazard |

## 7. Test results (from files)

- Presence: 429 checks (410 `.pyi` + 19 unique README-deprecated) → **429 present**; control name
  absent on all 13 objects.
- Getters: **160 executed**; 130 returned values, 30 empty/false, 0 raised.
- Mutation cases: **108 recorded**.

| Group | Cases | PASS | FAIL | UNVERIFIABLE | STUDIO | HAZARD | NOT RUN |
|---|---|---|---|---|---|---|---|
| timeline | 41 | 39 | 2 (FCPXML 1.10 import, OFX) | 0 | – | – | – |
| media | 32 | 30 | 2 (import dict forms) | 0 | – | – | – |
| items | 19 | 17 | 1 (caches) | 1 (sidecar, n/a) | – | – | – |
| color | 16 | 11 | 1 (LUT outside folders) | 4 (node enable, CDL, copy grades, reset) | – | – | – |
| project / PM | 0 recorded | | | | | 2 crashes | all |
| render | 0 | | | | | | all |
| audio | 0 | | | | | | all |
| Fusion node graph | 0 | | | | | | all |
| risky (Studio/AI) | 0 | | | | 0 | | all 21 |

`bun test`: offline **8/8 pass** (`offline.test.ts` 4, `harness.test.ts` 4). `registry.test.ts` and
`live.test.ts` **never run**.

## 8. Crash #1 — 10:51:22

- **Request:** the whole `m_project` group as one request (non-isolated runner at the time).
- **Log** (`~/Library/Application Support/Blackmagic Design/DaVinci Resolve/logs/LogArchive/ResolveDebug_C1.txt` at the time of writing; Resolve has since renumbered its archive — stable copy: `<data dir>/sessions/2026-10-01-resolve-free-discovery/evidence/crash1-2026-10-01T10-51-22-ResolveDebug-excerpt.txt`):
  10:51:18 delete project folder `rr-probe-folder` → 10:51:20 delete project `rr-imported-107` (no
  switch; succeeded) → 10:51:20 / :21 current project → `rr-throwaway-107` (logged twice) →
  10:51:22.223 → `rr-scratch-107` → 10:51:22.293 "Start deleting project rr-throwaway-107",
  "Deleting project took 52 ms" → CRASH DUMP, Signal 11.
- **Code at the time** (`pm.create_load_delete_project`): `SaveProject` →
  `CreateProject("rr-throwaway-107")` → `LoadProject("rr-scratch-107")` →
  `DeleteProject("rr-throwaway-107")`.
- **Where:** in the Resolve process, after the delete reported done. Frames 3–8:
  `ProjectManager::UiProjectInfo` → `ProjectManager::UiProjectManagerBinView` slot →
  `fusionscript.so ScriptSymbol` → `Fusion::HandleUIEX(EventQueue)` — a UI update dispatched through
  the Fusion script event queue. Not a Lua error, not a bridge error [O]. Deeper root cause: unknown.
- **Afterwards:** case split into `pm.create_load_project` + `pm.delete_project_later_request`;
  `HAZARDS` note; per-case isolation in the runner.
- **Registry now:** `ProjectManager.DeleteProject` = `PRESENT_ONLY` with a HAZARD *note* — not a
  `HAZARD` status (§12).

## 9. Crash #2 — 11:18:02 (Resolve uptime 48 s)

- **Intended:** isolated `runGroup("m_project")` = a **list-only** request first, then one request per case.
- **Actual:** the list request **executed every case**. Log (`ResolveDebug.txt` at the time of writing; stable copy: `<data dir>/sessions/2026-10-01-resolve-free-discovery/evidence/crash2-2026-10-01T11-18-02-ResolveDebug-excerpt.txt`):
  11:17:56–58 page cycling (`app.pages`) → 11:17:58 delete `rr-probe-folder` → 11:18:00 delete
  `rr-imported-107` → switch to `rr-throwaway-107` (×2) → 11:18:02.020 back to scratch → .043 delete
  `rr-throwaway-107`, 49 ms → CRASH DUMP, Signal 11, **same stack as #1**. Leftover files in
  `<data dir>/sessions/2026-10-01-resolve-free-discovery/exports/` (`rr-probe.layout`, `.keyboard`, `.prefs`,
  `rr-probe-render.xml`, `rr-scratch-107.drp`) confirm the earlier cases ran.
- **Why:** `harness.lua` is loaded with `dofile`, so it runs in `_G`. It read `LIST`/`ONLY` as
  globals; those exist only in the request's `setfenv` env → nil → everything ran. The crash-#1
  split was useless because both halves ran in one request.
- **Fix (after the crash):** harness signature `function(rr, mode)`, list-only unless
  `mode.run == true`; every `probes/m_*.lua` passes `{ run = RUN == true, only = ONLY }`; runner
  sends `RUN:false` to list, `RUN:true, ONLY:id` to execute, and throws if any list result is not
  `listed`; `test/harness.test.ts` covers all 4 modes under local LuaJIT (passes).
- **Same as #1:** yes — same operation order, same stack (frames 3–8 identical but for addresses).
  **2/2.**
- **Hazard status:** reproduced for *switch then delete in one request*. Delete without a switch
  (`rr-imported-107`) did not crash, 2/2. Delete in a separate request: **never tested**.
- **Unknown after the crash:** whether `rr-throwaway-107` is gone; whether these were cleaned up and
  may now be **leftovers in the user's Resolve**: `rr-probe` layout preset, `rr-probe-kb` keyboard
  preset, `rr-probe-prefs` user-prefs preset, `rr-probe-render` render preset, `rr-probe-ps`
  project-settings preset.

## 10. Test harness (current)

- **Pieces:** `probes/context.lua` (refuses outside `rr-scratch-107`); `probes/harness.lua`
  (`T.case(id, apis, kind, fn)` records `executed` / `returned` / `verified` / `cleanup` /
  `unverifiable` separately); `scripts/run-probes.ts` (`fresh()` = reset + setup, `runGroup()`,
  `--from`, `--no-reset`); separate sweeps `presence.lua`, `getters.lua`, `setup.lua`, `reset.lua`.
- **Modes:** no mode / `run=false` = list only; `run=true` = all; `run=true` + `only` = one.
  Execution is authorised only by `RUN:true` sent from `run-probes.ts`.
- **Isolated groups** (one case per request): `m_project`, `m_render`, `m_risky`. Others run as one request.
- **Live tests:** opt-in `RR_LIVE=1`; render only with `RR_LONG=1`. Tags: read-only, reversible,
  destructive, studio-gated, modal-hazard, long-running, unsupported.
- **Known weaknesses:**
  1. Preamble code outside `T.case` still runs in list mode (`m_timeline`/`m_items`/`m_color`/`m_audio`
     duplicate timelines; `m_fusion` calls `AddFusionComp`). Isolated groups' preambles only read.
  2. Non-isolated groups run every case in one request by design.
  3. `reset.lua` deletes everything in the scratch project, guarded only by the project name.
  4. `live.test.ts` `beforeAll` switches the open project to scratch.
  5. The `[studio-gated]` live test calls `CreateMagicMask` with no evidence it won't raise a modal.
  6. `discover.ts` runs every group, including `m_project`.
  7. Nothing stops a single case from containing switch + delete.
- **Can it execute by accident again?** The list-executes-cases bug is fixed and tested. It can still
  execute **preambles** when listing, and any non-isolated group, `discover.ts` or the live tests
  execute real calls by design.

## 11. Automation core (`packages/resolve/lua/`)

12 Lua files: `rr.lua` (loader) + **11 modules** (confirmed live by `diagnostics.env()`).

| Module | Public functions | Mutates | Verification | Live-tested |
|---|---|---|---|---|
| core | `has`, `call` (refuses `UIManager`/`UIDispatcher`), `plain`, `count`, `pm`/`project`/`timeline`/`media_pool`, `assert`, **`mutate`**, `timeline_by_name`, `bin_by_path` | – | `mutate`: read → plan → apply only with `opts.apply` (destructive also needs `confirm`) → re-read → `check` | helpers used by probes |
| inspect | `item`, `timeline`, `project`, `media_pool`, `preflight` | no | read-only | no |
| project | `open_page`, `set_settings`, `save`, `load`, `settings_preset_save` | yes | re-read | `load` once, verified |
| timeline | `current`, `select`, `create_empty`, `create_from_clips`, `duplicate`, `add_track`, `set_track`, `playhead`, `set_in_out`, `export`, `import`, `delete`* , `insert` | yes | re-read; export checks the file | no |
| media_pool | `ensure_bin`, `import`, `find`, `set_metadata`, `set_clip_property`, `set_clip_color`, `link_proxy`, `delete_bin`* | yes | re-read | no |
| markers | `list`, `add`, `add_many`, `delete_at`*, `delete_color`* | yes | `GetMarkers` re-read | no |
| items | `get`, `set_properties`, `fades`, `speed`, `transition`, `enable`, `color`, `volume`, `delete`* | yes | re-read (`transition` checks the return only) | no |
| render | `formats`, `queue`, `start`, `status`, `stop`, `clear`* | yes | job count, status, file exists | no |
| fusion_comp | `comp`, `tools`, `title_over`, `animate` | yes | wiring re-read | no — node APIs never probed |
| color | `set_lut`, `add_version`, `export_lut`, `cdl` / `copy_grade` (labelled unverifiable) | yes | re-read where a getter exists | no |
| audio | `modes`, `normalize` | yes | gain changes | no — `NormalizeAudioLevel` never probed |
| diagnostics | `env` | no | – | yes, once |

\* destructive: needs `confirm = true`.

Several modules wrap APIs that are unprobed or unproven (render start, normalize, Fusion nodes, page
switching, project-settings presets, and the transition default of Cross Dissolve, which failed).
**No module has a passing live test.**

## 12. Registry

- **Files** (`packages/resolve/capabilities/`): `registry.json` (430 entries), `test-results.json`,
  `free-21.1-capabilities.md`, `resolve-api.json`,
  `raw/{presence,getters,m_timeline,m_media,m_items,m_color}.json`.
- **Entry fields:** name, class, method, signature, category, documented, deprecated, `new_in_21_1`,
  `method_exists`, executed, `free_verified`, `studio_only`, partial, destructive, status, tests, notes.
- **Status rules** (`buildRegistry()`), first match wins: HAZARD (only if a case error starts with
  `HAZARD:`) › VERIFIED (any verified case, or a getter returned non-empty) › UNVERIFIABLE ›
  STUDIO_ONLY (failed **and** listed in `STUDIO_FEATURES`) › FAILED › EXECUTED_EMPTY › NOT_TESTED (in
  the `NOT_TESTED` map) › PRESENT_ONLY.
- **Counts:** VERIFIED_ON_FREE 263 · PRESENT_ONLY 120 (100 documented + 20 README-only) · NOT_TESTED
  24 · EXECUTED_EMPTY 14 · EXECUTED_UNVERIFIABLE 6 · EXISTS_BUT_FAILED 3 · STUDIO_ONLY 0 · HAZARD 0 ·
  FORBIDDEN 0. Partial: `ImportMedia`, `ImportTimelineFromFile`, `SetLUT`, the two cache getters.
- **Registry defects:** (1) no HAZARD/FORBIDDEN statuses are ever assigned — `DeleteProject` is
  `PRESENT_ONLY` + note, and UIManager is not in the registry at all (Fusion has no `.pyi` methods);
  (2) `MediaStorage.AddItemsToMediaPool` appears twice (430 rows, 429 unique names); (3) the two
  ProjectManager deprecations are missing (§4); (4) getter-only results count as verified;
  (5) facts observed outside the probes aren't reflected (`CreateProject`/`LoadProject` worked but
  are `PRESENT_ONLY`); (6) `registry.test.ts` never run.

## 13. Files

All of `packages/resolve/` is new and **uncommitted** on `feat/107-resolve-capabilities`.

```
packages/resolve/
  package.json                          config
  bridge.ts                             client; imports upstream BridgeClient        used live, OK
  lua/rr.lua + 11 modules               production code                         not live-tested
  probes/context.lua, harness.lua       test infra                     harness fixed after crash #2
  probes/setup.lua, reset.lua           test infra (reset destructive in scratch)       used, OK
  probes/presence.lua, getters.lua      test infra                                      used, OK
  probes/m_timeline|media|items|color   probes                                 ran; results recorded
  probes/m_project.lua                  probe                           ran inside both crashing requests
  probes/m_render|audio|fusion|risky    probes                                           never run
  scripts/inventory.ts                  generator                  OK except 2 missed deprecations
  scripts/registry.ts                   generator                                  defects in §12
  scripts/fixtures|lib|run-probes|sweep-*|discover.ts   tooling              discover.ts never run
  test/offline|harness.test.ts          tests                                              8/8 pass
  test/registry|live.test.ts            tests                                             never run
  capabilities/*                        generated output                 accurate to the raw data
```

Outside the repo: `<data dir>/sessions/2026-10-01-resolve-free-discovery/` (synthetic media + crash-#2 exports);
scratch project `rr-scratch-107` in the Resolve database; GitHub issue #107.

## 14. Architecture (as built)

```
 Claude Code ──MCP stdio──► davinci-resolve-lua-mcp server (node, ~/cod/ship/.../server/index.js)
                                         │  BridgeClient (src/protocol.ts)
 bun scripts/tests ──► packages/resolve/bridge.ts ──import──┘  (same lock file)
                                         │
                      write <state_dir>/next.lua  ◄─── poll ─── resolve_mcp_bridge.lua (Scripts-menu loop
                      read  Fusion.prefs RLBResp ◄── SetPrefs ─┘   inside Resolve, LuaJIT 5.1 sandbox)
                                                                  │ setfenv env: resolve, fusion, print
                                                   run_lua chunk ─┤
                                       [our layer] dofile rr.lua ─┤→ core / modules
                                                                  ▼
                                                   live `resolve` → Resolve API → DaVinci Resolve 21.1.0.17 Free
 Offline: inventory.ts (.pyi / README / CHANGELOG) ─┐
 probes → capabilities/raw/*.json ──────────────────┴→ registry.ts → registry.json / test-results.json / .md
```

Layers: MCP (upstream server) · bridge (upstream Lua loop + file mailbox) · Lua compatibility
(`core`: guarded calls, forbidden list, `mutate`) · automation modules (10 on top of `core`) · test
infrastructure (probes, harness, runner, bun tests) · capability registry (generated).

## 15. PROVEN

- Resolve 21.1.0.17 Free; LuaJIT, Lua 5.1; sandbox globals as in §3.
- All 410 `.pyi` methods + 19 README-deprecated names exist on live objects; the control name is absent.
- 160 getters ran with no errors. 108 mutation cases recorded: 97 pass, 6 fail, 5 unverifiable.
- `ImportMedia`: canonical form fails, deprecated form works. Output blanking uses edge coordinates.
  FCPXML 1.10 exports a bundle that won't re-import; 1.9, EDL, OTIO, FCP7, AAF and DRT re-import.
  `.drb` lands in the current folder. `AppendToTimeline` `endFrame` is exclusive. MediaStorage sees
  only configured volumes. `AddTransition` works with "Dip To Color Dissolve" (alignment right).
- Reading `fusion.UIManager` raises the Studio modal.
- **Switch then delete a project in one request crashes Resolve, 2/2.** Delete without a switch did
  not crash, 2/2.
- The bridge survives project switches; it needs a manual click after a Resolve restart.
- The rr modules load via `dofile`; `project.load` worked once with verification.
- The list-mode harness bug existed and is now covered by an offline test.

## 16. INFERRED / NOT YET PROVEN

- That Studio-gated calls return False rather than raising a modal (documented, never observed).
- Whether `DeleteProject` in a separate request is safe.
- `CreateMulticamClip` working (conflicting results).
- Cross Dissolve unsupported vs. wrong parameters; OFX unusable vs. wrong names; cache setters
  failing because of Free vs. project cache settings.
- Any effect of `SetCDL`, `CopyGrades`, `ResetAllGrades` (no getter).
- Correct behaviour of the 68 getter-only "verified" methods beyond returning a value.
- Everything about render, normalize, Fusion nodes, page switching, presets, project-manager ops.
- Whether the modules work end to end.
- That enumerating `bmd` (which reads `UIDispatcher`) is harmless — no dialog was reported, but not checked.

## 17. QUARANTINED / HAZARDS

1. **`fusion.UIManager`** — Studio limitation modal, blocks the bridge [O]. Forbidden in
   `core.FORBIDDEN`; **not represented in the registry**.
2. **`CreateProject` → `LoadProject`(back) → `DeleteProject` in one request** — Resolve SIGSEGV, 2/2
   [O]. Registry: note only.
3. **The old harness behaviour** (list request executed everything) — fixed; it caused crash #2.
4. **Possible leftover presets** in the user's Resolve after crash #2 (`rr-probe` layout,
   `rr-probe-kb`, `rr-probe-prefs`, `rr-probe-render`, `rr-probe-ps`) — **unknown**.
5. **Any modal dialog** blocks the bridge until a human dismisses it [D/O].

## 18. UNKNOWN / NOT TESTED

- 100 documented methods `PRESENT_ONLY`: render 21, audio 17, presets 17, project 15, color 7,
  media_pool 6, clips 4, timeline 3, timeline_items 3, application 2, markers 2, fusion 1,
  media_storage 1, tracks 1.
- 24 deliberately `NOT_TESTED`, each with a reason in `NOT_TESTED` (Quit, CloseProject, cloud
  projects, Load* user presets, Archive/Restore, stereo, clone, multicam switch/flatten, …).
- 20 README-only deprecated rows: present, not executed.
- 14 `EXECUTED_EMPTY` getters: inconclusive in the fixture state.
- 21.1 additions: 5 not tested, 16 present only.
- No recorded results for: 21 risky Studio/AI cases, 9 render, 7 audio, 8 Fusion, ~20 project
  cases. No live module tests run.

## 19. Summary

**Where we started:** "are you connected?" → "is this ChatGPT answer correct?" → your rule:
discover the boundary before building.
→ **Discovered:** 410/410 present; documented behaviour diverges (ImportMedia forms, blanking
coordinates, FCPXML 1.10, `.drb`, `endFrame`); UIManager is a modal trap; switch-then-delete crashes Resolve.
→ **Built:** inventory generator, Bun bridge client, probe harness + runner, registry generator,
11 Lua modules on a plan/apply/verify core, offline + live test files — uncommitted.
→ **Verified:** 97 mutation cases + 160 getters; 263 "verified" methods (195 case-backed, 68 getter-only).
→ **Failed:** 6 cases / 3 methods.
→ **Crashed:** Resolve twice, same project-delete sequence; the second from a harness bug.
→ **Currently safe:** offline tooling and tests, read-only getters, and the recorded operations
of the 4 completed groups in the scratch project.
→ **Unknown:** render, audio, Fusion nodes, project manager, presets, all Studio/AI calls, whether
the modules work live, possible preset leftovers, and how faithfully the registry represents hazards.

## Related, to check later

- [tmoroney/auto-subs](https://github.com/tmoroney/auto-subs) (~4.3k★): uses the same file-mailbox +
  `Fusion.prefs` pattern on Free 21.1 and records production pitfalls (never start a long loop via
  `fusion:Execute`; avoid writing prefs while idle). Tracked as a separate issue.
