# DaVinci Resolve 21.1.0.17 Free — Capability Map

Canonical discovery document for issue #107. Status: Phase A/B complete. **Phase C executed: R0, R2, R3 (13:17–13:22 +0330, §27) and R2b, R4 (13:29–13:35
+0330, §28). R1 and R5 NOT run.** No crash, no Studio dialog, no unexpected state. Documentary
consistency audit: §29 (no Resolve invocation).

Supersedes as the canonical reference (keeps them as sources): the WIP state report
(`docs/superpowers/specs/2026-10-01-resolve-free-capability-discovery-wip.md`) and the prior-art
discovery (`docs/RESOLVE-21.1-PRIOR-ART-GUIDED-DISCOVERY.md`).

This document answers one question only: **what is DaVinci Resolve 21.1.0.17 Free, on this machine,
actually capable of?** It makes no recommendation about what to build.

---

## 1. Environment

| Item | Value | Evidence |
|---|---|---|
| Product | DaVinci Resolve **21.1.0.17**, **Free** (`IsStudio()` = false, `GetVersionString()` = "21.1.0.17"; crash dump header "v21.1.0.0017") | F (live), crash dumps |
| OS / hardware | macOS 26.6.2 (25G83), Apple **M4 Max**, 36 GiB, arm64 | `sw_vers`, `sysctl` |
| Install | `/Applications/DaVinci Resolve/DaVinci Resolve.app` (direct download, not App Store) | ARTIFACT |
| Developer docs | `/Library/Application Support/Blackmagic Design/DaVinci Resolve/Developer/` — Scripting README "Last Updated 31 Aug 2026", CHANGELOG "1 Sep 2026", `.pyi` 2765 lines; Fusion Templates, Fusion Fuse (SDK June 2023), DaVinciCTL, OpenFX (12 May 2026), OGraf HTML Templates, Workflow Integrations (3 Oct 2024 / changelog 28 Jul 2025), LUT, CodecPlugin | A |
| Manual | `DaVinci Resolve Manual.pdf` — "DaVinci Resolve 21.1 Reference Manual", 4351 pp | A |
| Release notes | `/Applications/DaVinci Resolve/Documents/ReadMe.rtf` (21.1) | B |
| Test data store | `<data dir>/sessions/2026-10-01-resolve-free-discovery/` (moved from `~/Movies/resolve-capability-fixtures/`, now a symlink; #142). Evidence files recorded before the move cite the old path |
| Bridge used for live evidence | `saadk408/davinci-resolve-lua-mcp` @ `a10acbc`: Scripts-menu Lua loop, `next.lua` request, `Fusion.prefs` response | F |

## 2. Methodology

- **Phase A, static:** Blackmagic docs, manual, release notes, SDKs and bundle artifacts (strings of
  `libfusionsystem.dylib`, the `Templates.drfx` contents, the `Resolve` binary); community source
  (AutoSubs, samuelgursky, ET-sec, saadk408, Tooflex, Wasserman, others); our earlier live
  measurements (#107, 108 cases + presence + getter sweeps, 2026-10-01 10:30–10:52).
- **Phase B, gap analysis:** every surface classified KNOWN / PARTIAL / UNKNOWN (§22).
- **Phase C, live test plan:** §23 only. Not executed.
- Exact counts come from files (`capabilities/registry.json`, `raw/*.json`, a fresh `.pyi` parse).
  Raw research notes: session scratchpad `prior-art/{autosubs,samuel,others,local,static2,static3}`.

## 3. Evidence model

**Source hierarchy** (never presented as a higher class than it is):

| Code | Source |
|---|---|
| A | Official Blackmagic documentation (developer docs, manual, SDK readmes) |
| B | Current Blackmagic release notes (21.1 ReadMe.rtf, Scripting CHANGELOG 21.1) |
| C | Current community repository docs/READMEs |
| D | Community source code showing actual implementation/measurement |
| E | Our existing measured evidence (#107, Free 21.1.0.17) |
| F | New live measurement on this installation (none in this phase) |
| G | Inference |

Also: `ART` = an artifact on disk (file, bundle string) — factual about presence, not behaviour.

**Capability categories** (one per row; never promoted without evidence):

`VERIFIED_BY_BEHAVIOR` (a mutation or operation confirmed by independent read-back or an artifact, on
Free 21.1.0.17) · `VERIFIED_BY_READ_VALUE` (a getter returned a non-empty value on Free 21.1.0.17;
correctness not cross-checked) · `EXECUTED_UNVERIFIABLE` · `PRESENT_ONLY` · `NOT_TESTED` · `FAILED` ·
`STUDIO_ONLY` (= STUDIO_GATED) · `HAZARD` · `QUARANTINED` · plus `VERIFIED_ON_STUDIO` /
`COMMUNITY_EVIDENCE` / `DOCUMENTED_ONLY` for evidence not measured here.

"VERIFIED_ON_FREE_21.1" in tables below means VERIFIED_BY_BEHAVIOR unless the row says "read".

Sub-distinctions kept in notes: *documented → present → executed → verified*; "returned without
error" ≠ "succeeded" ≠ "verified"; "verified on Free" ≠ "safe to automate".

**Confidence:** High (Blackmagic-documented or measured by us, consistent) · Medium (one credible
measurement, or other version/edition) · Low (single claim, inferred, or contradicted).

## 4. Edition boundary

### 4.1 Scripting-level boundary

| Mechanism | Free 21.1.0.17 | Evidence | Conf. |
|---|---|---|---|
| In-app Lua, Workspace → Scripts | **VERIFIED_ON_FREE_21.1** (resident loop runs; sandboxed) | E; D AutoSubs (21.1 Free, Win+macOS) | High |
| In-app Lua, Workspace → Console | available; documented "only scripting in the Console window is allowed" when external = None | A manual p106; D ET-sec (21.1.0.14 Free) | High |
| Python (menu, console, bundled 3.14) | **STUDIO_GATED** — "We have moved the ability to script in Python to the Studio version" | B ReadMe.rtf; E (`.py` not listed) | High (CHANGELOG line "Built-in Python support…" contradicts; release notes are explicit) |
| "Advanced scripting" | STUDIO_GATED — "Advanced scripting now requires DaVinci Resolve Studio." | B | High (scope of "advanced" undefined) |
| External scripting / `scriptapp` from another process / port 1144 / `-nogui` / `fuscript` from shell | STUDIO_GATED — "External Scripting Using: (Resolve Studio only)" | A manual p106, README | High |
| UIManager / UIDispatcher | **QUARANTINED** — reading `fusion.UIManager` raised "You have reached a limitation" | E (screenshot) | High |
| Workflow Integration plugins (Electron, `WorkflowIntegration.node`) | STUDIO_GATED | A WI README; manual p4324 | High |
| Built-in MCP server ("File > Setup AI Assistants") | STUDIO_GATED; binaries referenced by `Resolve` (`ResolveMCP`, `DaVinciResolve.mcpb`) are **absent** from this install | A manual ch.201; ART | High |
| Codec/IO encode plugins | STUDIO_GATED | A | High |
| Studio functions called from Free | "can return with a False status" (A README); community: also raise the limitation modal and make later calls fail until "Not Yet" (D samuelgursky, free 21.0.3.7) | A, D | High that it fails; Medium on modal behaviour for 21.1 |

### 4.2 Feature-level boundary (manual "Studio Version Only", deduplicated)

Source A (manual page in brackets). These are UI features; their scripting counterparts inherit the gate.

- **Platform/output:** output > UHD (B), remote rendering [4133], IMF/DCP packages [841, 4109, 4137],
  JPEG2000 [4139], HDR mastering and tools [243/254], Dolby Vision checkbox [262] (*p150 contradicts*),
  MultiMaster Trim [257], HDR metadata output [143], Super Scale [288], deinterlace quality [148],
  Lens Correction [431], external scripting [106], Workflow Integrations [4324], OFX renderer plugin
  [4319], codec plugins [4326], Video Clean Feed [59], DaVinci Remote Monitor [4258].
- **Media/AI:** IntelliSearch [396], Slate ID [414], Audio Classification [416], Motion DeBlur [458],
  Scene Cut Detection [533/690].
- **Edit:** Create Subtitles from Audio [702/1234], transcription & text-based editing [714/995/1004],
  Detect Speakers [1000], IntelliScript [1003], Smart Reframe [735/957/1208], Multicam SmartSwitch
  [1045], AI Animated Subtitles [1240].
- **Audio:** Voice Isolation [774/3768/3910], Music Remixer, Music Editor, Dialogue Separator, Beat
  Detector, Dialogue Matcher, Audio Assistant, Voice Convert, Speech Generator [776–785], AI ADR cues
  [3847], Remove Silence [3873], immersive/surround/object/Auro-3D/B-chain [3810, 4077, 4082].
  *Dialogue Leveler is not marked Studio [3938].*
- **Fusion:** multilayer [1410/1469], Deep Image tools [2227], Cryptomatte [2514], Vector Warping
  [2629], stereo nodes [2770–2796]. Manual also labels "Loader/Saver nodes (Fusion Studio Only)" [1304].
- **Color:** Magic Mask v2 [3281], IntelliTrack [3316], Motion Effects (temporal/spatial NR, motion
  blur) [3513]; ResolveFX marked Studio: CineFocus, Lens Blur, Color Compressor, Color Stabilizer,
  Contrast Pop, **DCTL** [3547], Dehaze, False Color, Gamut Mapping, Camera Shake, Film Grain, Film Look
  Creator, Halation, Color Palette, Alpha Matte Shrink/Grow, Aperture Diffraction, Lens Flare, Lens
  Reflections, Beauty, Blemish Removal, Depth Map, Face Age/Refinement/Reshaper, Relight, Automatic
  Dirt Removal, Chromatic Aberration Removal, Dead Pixel Fixer, Deband, Deflicker, Dust Buster, Frame
  Replacer, **Noise Reduction**, Object Removal, Patch Replacer, Sharpen family, Abstraction, Pencil
  Sketch, Stylize, Tilt-Shift, Watercolor, Motion Blur, Motion Trails, Smear, Analog Damage, Detail
  Recovery, Texture Pop, Match Move, Surface Tracker, Lens Distortion, Warper.
- **Not marked Studio (≠ confirmed Free):** Box/Directional/Gaussian/Mosaic/Radial/Zoom/Prism Blur,
  ACES Transform, Color Space Transform, Despill, Gamut Limiter, Invert, Glow, Light Rays, keyers,
  Drop Shadow, Edge Detect, Transform, Video Collage, Fast Noise, Grid, Color Generator, Sky
  Replacement, Defocus Background, warps (Dent, Ripples, Vortex, Waviness), DCTL-as-LUT [3478/4328],
  DCTL Transition [1174], Dialogue Leveler, Fuses (except on-screen widgets), all built-in Edit
  titles/transitions/generators [1165–1192], OGraf (no statement).

## 5. Scripting surfaces

| Surface | Free 21.1 status | Evidence | Notes |
|---|---|---|---|
| Scripts-menu Lua state | VERIFIED_ON_FREE_21.1 | E | `require`, `package`, `io`, `ffi`, `debug` nil; `os` = clock/date/difftime/getenv/time/tmpname; `bmd` 28 fields (fileexists, direxists, wait, readstring, writestring, scriptapp, UIDispatcher …); `dofile`/`loadfile`/`loadstring`/`setfenv` present; `print` hidden; LuaJIT 2.1.1785558812, `_VERSION` "Lua 5.1". AutoSubs (D) adds `os.execute`, `bmd.readdir` nil |
| Console Lua state | COMMUNITY_EVIDENCE | D ET-sec 21.1.0.14 Free | has `ffi`, `bit`, `jit`; no `io`/`require` |
| `dofile`'d chunks run in `_G`, not the request env | VERIFIED_ON_FREE_21.1 (caused crash #2) | E | |
| Scripts-menu folders | DOCUMENTED + ART | A README; ART | Utility, Comp, Tool, Edit, Color, Deliver, **Views** (undocumented); scanned at startup. `resolve` not injected in `Scripts/Comp` (D jweisfeld, 21.0) |
| Render start/end scripts (Deliver) | DOCUMENTED_ONLY | A README, manual p4122 | Python is Studio → Lua only on Free (G) |
| Fusion in-tool scripts, startup scripts, scriptlibs, event suites, hotkey scripts, SimpleExpressions | DOCUMENTED_ONLY | A manual p1586–1592 | scriptlibs as resident hosts break Fusion (HAZARD, §20) |
| Resident loop via `fusion:Execute` / scriptlib | HAZARD (QUARANTINED pattern) | D AutoSubs A/B, 21.1 macOS | monopolizes Fusion's shared executor; macros, Console, text focus broken |
| File + `Fusion.prefs` mailbox transport | VERIFIED_ON_FREE_21.1 | E; D AutoSubs | ~60 ms/call (C saadk408); per-response SetPrefs/SavePrefs |

## 6. Resolve scripting API

**Inventory (A, exact):** 410 methods in 13 classes with methods (Resolve 46, ProjectManager 27,
Project 54, MediaPool 28, MediaPoolItem 44, Timeline 64, TimelineItem 93, ColorGroup 5, Folder 13,
Gallery 8, GalleryStillAlbum 6, Graph 11, MediaStorage 11) + 3 stub classes (GalleryStill, Fusion,
FusionComp) + 19 unique README-only deprecated forms + 21 deprecated calling conventions + 3
unsupported forms. The official Blackmagic MCP's `get_scripting_api` yields the same 410 (D
samuelgursky, Studio 21.1.0.14).

**Live state (E):**

| Measure | Count |
|---|---|
| Methods present on live objects | 429 / 429 checked (incl. 19 deprecated); control name absent on all 13 objects |
| Getters executed | 160 (0 raised; 130 returned values, 30 empty/false) |
| Mutation cases recorded | 108 → 97 VERIFIED, 6 FAILED, 5 UNVERIFIABLE |

**Registry status (430 rows; one duplicate row noted):**

| Category | Count | Note |
|---|---|---|
| VERIFIED_BY_BEHAVIOR | 195 | a test case confirmed the effect (117 of them mutating methods) |
| VERIFIED_BY_READ_VALUE | 68 | getter returned a non-empty value; not cross-checked |
| PRESENT_ONLY | 120 | 100 documented + 20 README deprecated rows |
| NOT_TESTED (with reason) | 24 | Quit, CloseProject, cloud ×4, Load*Preset ×3, Archive/Restore, stereo ×2, clone ×2, multicam switch/flatten, … |
| EXECUTED_EMPTY | 14 | inconclusive in fixture state |
| EXECUTED_UNVERIFIABLE | 6 | SetCDL, CopyGrades, UpdateSidecar, ResetAllNodeColors, Graph.SetNodeEnabled, Graph.ResetAllGrades |
| FAILED | 3 | InsertOFXGeneratorIntoTimeline, SetColorOutputCache, SetFusionOutputCache (alternative causes: fixture names, project cache mode — see §22–§23) |
| STUDIO_ONLY / HAZARD / QUARANTINED | 0 assigned as statuses | registry defect: hazards exist only as notes |

**Partial ("verified in one form, failed in another"):** `MediaPool.ImportMedia` (list-of-paths ✓,
README-canonical `[{FilePath}]` ✗ 3/3, `{FilePath,StartIndex,EndIndex}` ✗), `ImportTimelineFromFile`
(✓ except FCPXML 1.10 bundle dir), `Graph.SetLUT` (✓ master folder, ✗ outside).

**Groups with no recorded live result** (ran only inside the crash-#2 request or never): project
manager, project settings/presets, page switching, render pipeline, NormalizeAudioLevel and other
audio mutators, Fusion object model, Studio/AI methods.

## 7. Fusion

**Documentation:** no Fusion scripting guide ships locally (manual p1587 refers to the "Fusion Studio
Scripting Guide"); the `.pyi` stubs `Fusion`/`FusionComp` with 0 methods. The only local API text is
~548 help strings in `APP/Libraries/Fusion/libfusionsystem.dylib` (ART). Object types exposed (ART,
`ffi_<X>_cast`): FusionApp, FusionDoc (composition), Operator, Input, Output, Link, Parameter, Image,
Number, Point, Text, Gradient, Mesh, Particles, PolyLine, Shape, TransformMatrix, LookUpTable,
Registry, DVIPComputeNode, Scene3D, …

| Object / capability | Methods (ART help strings) | Free 21.1 status |
|---|---|---|
| Fusion app | GetCurrentComp, GetCompList, NewComp, LoadComp, RunScript, Execute, GetAppInfo, GetVersion, Get/Set/Save/LoadPrefs, GetRegList, GetRegAttrs, FindReg, GetToolList, MapPath, GetResolve, Install (.drfx, quiet), AddConfig, ShowConsole, Get/SetUILayout, UIManager, Sleep, Get/SetClipboard | `Get/SetPrefs`, `SavePrefs` VERIFIED_ON_FREE_21.1 (bridge uses them); `UIManager` QUARANTINED; `Execute` HAZARD as resident host; rest NOT_TESTED |
| Composition | AddTool(id, x, y, autoconnect, automerge), AddSetting, FindTool, FindToolByID, GetToolList, ActiveTool/SetActiveTool, Lock/Unlock, StartUndo/EndUndo/Undo/Redo, Render/RenderAll, Save/SaveAs/Close, Copy/CopySettings/Paste, Get{Prev,Next}KeyTime, Play/Stop, AskUser, RunScript/Execute, MapPath, Export | **R2: AddTool, FindTool, GetToolList, Lock/Unlock, GetAttrs, SetAttrs(tool) VERIFIED_BY_BEHAVIOR**; Copy/Paste/Save/StartUndo/EndUndo/Get*KeyTime PRESENT (method readable); **`Render` HAZARD** — crashes 21.1 from a script state (D AutoSubs), not called; AskUser not called |
| Operator / Tool | Get/SetInput, ConnectInput, AddModifier, GetInputList, GetOutputList, FindMainInput/Output, GetChildrenList, GetKeyFrames, Load/SaveSettings, Get/SetCurrentSettings, Refresh (invalidates handle), Delete, Get/SetData, GetAttrs/SetAttrs | **R2: GetInput/SetInput, ConnectInput, GetInputList, GetOutputList, FindMainInput/Output, GetAttrs/SetAttrs VERIFIED_BY_BEHAVIOR** (read-back + rendered frame); **R2b: AddModifier("BezierSpline"), keyed SetInput(id, v, t), Delete, SaveSettings, LoadSettings VERIFIED_BY_BEHAVIOR**; Get/SetData NOT_TESTED; COMMUNITY: AutoSubs uses FindTool/FindToolByID/SetInput/SetData/GetData on per-clip comps on **21.1 Free** (D); `dir()` omits GetAttrs (Python, free 21.0.3.7) |
| Input | ConnectTo, GetConnectedOutput, GetKeyFrames, Set/GetExpression, GetValue, Get/SetAttrs | **GetConnectedOutput, GetAttrs VERIFIED_BY_BEHAVIOR** (R2.8/2.9); rest NOT_TESTED |
| BezierSpline (keyframes) | get/set/adjust/delete keyframe tables (method names INFERRED) | **R2b: animation via AddModifier + SetInput(id, value, time) VERIFIED_BY_BEHAVIOR** (evaluates 0.1 / 0.5 / 0.9 at t 0 / 15 / 30); modifier appears in GetToolList as `<Tool><Input>`; `Input:GetKeyFrames` return shape not established |
| Comp ↔ timeline item | AddFusionComp, Import/ExportFusionComp, GetFusionCompByIndex/Name, Rename/Load/DeleteFusionCompByName, GetFusionCompCount/NameList | **VERIFIED_ON_FREE_21.1** (E) |
| Comp-bearing timeline items | InsertFusionTitleIntoTimeline("Text+"), InsertFusionGeneratorIntoTimeline("Noise Gradient"), InsertFusionCompositionIntoTimeline, CreateFusionClip | **VERIFIED_ON_FREE_21.1** (insert returns item); InsertFusionComposition ripples all unlocked tracks (D TypeTrack, Studio 21.0.4) — unmeasured on Free |
| Tool registry IDs | 204 distinct IDs used by the 417 shipped templates (ART): TextPlus 233, Merge 403, Background 384, Transform 300, RectangleMask 489, BezierSpline 1346, Camera3D 79, Renderer3D 96, Shape3D 46, Text3D 30, pEmitter 42, MediaIn, Loader, FastNoise, MultiText, StyledTextFollower, GroupOperator, InstanceInput 7868 … | presence in bundle only (ART) |
| Studio-only Fusion tools | multilayer, Deep Image, Cryptomatte, Vector Warping, stereo; Loader/Saver labelled "Fusion Studio Only" in toolbar text | STUDIO_GATED (A); runtime gate strings `ACTION_SHOW_STUDIO_POPUP`, "%s is unavailable in Fusion" (ART) |
| SimpleExpressions | Lua one-liners (`time`, `Merge1.Blend`, `iif`, `Point(...)`, `os.date`, `os.getenv`) | DOCUMENTED_ONLY (A p1586–1588); sandbox effect unknown |

Community Fusion behaviour (not verified here): Composition.Lock — value write under lock may not
render (D Studio 19.1.3.7); AddFusionComp renders only if MediaOut descends from MediaIn (D Studio
19.1.3.7 / free 21.0.3.7); AddModifier takes registry IDs (`StyledTextFollower`).

## 8. Templates / macros

**Static inventory (ART, `APP/Resources/Fusion/Templates/Templates.drfx`, zip, 3924 entries, 46.7 MB):
417 `.setting` files.**

| Category | Count | Visible on |
|---|---|---|
| Edit/Titles | 134 (incl. Subtitles/ 24, of which Animated/ 5) | Cut/Edit |
| Edit/Transitions | 67 | Cut/Edit |
| Edit/Generators | 44 (incl. Stinger Transitions/ 21) | Cut/Edit |
| Edit/Effects | 29 | Cut/Edit |
| Fusion/* | Lens Flares 40, Shaders 27, Particles 22, Styled Text 16, Backgrounds 13, How To 12, Motion Graphics 5, Generators 4, Tools 3, Looks 1 | Fusion page |

Built-in (non-Fusion) Edit items (A manual p1165–1192): titles L/M/R Lower 3rd, Scroll, Text, Text+,
MultiText; generators 10 Step, 100mV Steps, BT.2111 bars ×3, EBU Color Bar, Four Color Gradient, Grey
Scale, SMPTE Color Bar, Solid Color, Window, YCbCr Ramp; transitions Dissolve (Additive, Blur, Cross,
Dip to Color, Non-Additive, Smooth Cut), Iris ×9, Motion (Barn Door, Push, Slide, Split), Shape ×5,
Wipe ×8. Text+ and MultiText are generated in code, not shipped as `.setting` (ART).

**Mechanics (A `Fusion Templates/README.txt`, manual p1432–1448):** install roots
`/Library/…/Fusion/Templates/` and `~/Library/…/Fusion/Templates/` (both exist, empty except an empty
`Edit/Titles/HTML Titles/Ograf/`); only `Edit/{Transitions,Titles,Generators,Effects}` reach Cut/Edit;
`.drfx` = zip, lowercase extension, `Edit/…` layout, may carry images/FBX/LUTs, `Setting:` path map,
104×58 PNG icons; macros in `…/Fusion/Macros/`; published controls = `InstanceInput`; Anim Curves
modifier recommended for duration-relative animation. **Refresh behaviour: conflicting** (README/manual:
restart; OGraf doc: "at startup and when templates change"; binary string "Template changes detected …
updating lists"). Community: AutoSubs ships its Text+ caption macro inside a `.drb` bin imported with
`ImportFolderFromFile` — no install into Templates (D, 21.1 Free).

**Live:** InsertTitle("Text"), InsertGenerator("10 Step"), InsertFusionTitle("Text+"),
InsertFusionGenerator("Noise Gradient") VERIFIED_ON_FREE_21.1. Whether the 417 names (or subfolder
paths like "Subtitles/Simple White") are accepted by these calls is NOT_TESTED. Templates that embed
Studio ResolveFX (e.g. Edit/Effects/Binoculars → shrinkandgrow) or bundled Fuses (`Fuse.Duplicate`,
`Fuse.Wireless`, `Fuse.OCLRays`, ~30 templates) — behaviour on Free NOT_TESTED.

**OGraf HTML titles (A `Developer/OGraf HTML Templates/`, new 21.x):** EBU OGraf v1 web components
rendered by Fusion's OGrafLoader (WKWebView, Metal on Apple Silicon); manifest `*.ograf.json` (`id`,
`name`, `version`, `main`, `v_bmd.duration`, `supportsNonRealTime: true`, `schema.properties` ≤20,
actions ≤10); deterministic `goToTime` rendering; install to `…/Templates/Edit/Titles/OGraf/` as raw
files, `.ograf` zip or `.drfx`; Lottie (`.lottie`) also importable as clips (A p366/1352). **No
Free/Studio statement** → NOT_TESTED. B: "Animation action support for OGraf clips", "frame, ease and
scale controls in OgrafLoader".

## 9. Fuses

| Aspect | Finding | Evidence |
|---|---|---|
| What | Lua (LuaJIT) plugin tools: `FuRegisterClass(name, CT_Tool/CT_Modifier/CT_ViewLUTPlugin/CT_SourceTool, attrs)`; `Create()`, `Process(req)`, `NotifyChanged`; Inspector controls (Slider, Screw, Combo, Offset, Color, Gradient, MultiButton, TextEdit); image ops, shapes, text, metadata; **DCTL kernels via `DVIPComputeNode`** (Metal/OpenCL/CUDA) | A Fuse SDK PDF (June 2023, 145 pp), 18 examples in `Developer/Fusion Fuse/` |
| Edition | "Fuses … **run in Resolve, Resolve Studio and Fusion Studio**"; "on screen widgets (**requires Resolve Studio or Fusion Studio**)" | A `Fuse Read Me.txt` |
| UIManager | not used (0 mentions in SDK) | A |
| Install path | docs disagree: `~/…/DaVinci Resolve/Fusion/Fuses` (Read Me, manual p1818) vs `…/Support/Fusion/Fuses` (SDK p7); `Fusion/Fuses` folders exist and are empty | A; ART |
| Load/reload | new Fuse → restart; edits → Inspector Edit/Reload (UI); `FuRegisterClass` changes → restart | A |
| Publishing to Edit page | "use Templates method to publish in Resolve" | A |
| Live | none | NOT_TESTED |

## 10. DCTL

| Aspect | Finding | Evidence |
|---|---|---|
| Types | Transform (per-frame), Transition (two clips, `TRANSITION_PROGRESS`, runs in the OpenFX "DCTL Transition"), ACES IDT/ODT, LUT-style (`DEFINE_LUT`, `DEFINE_CUBE_LUT`, `APPLY_LUT`) | A `Developer/DaVinciCTL/README.txt` |
| Entry point | `__DEVICE__ float3 transform(int p_Width, int p_Height, int p_X, int p_Y, float p_R, float p_G, float p_B)` (+ texture/alpha variants) | A |
| Parameters | `DEFINE_UI_PARAMS` (slider/value/checkbox/combo/colour picker), **only in the ResolveFX DCTL plugin** | A |
| Apply routes | node LUT menu; ResolveFX DCTL plugin; LUT Browser; clip thumbnail LUT | A |
| Install | master LUT folder `/Library/Application Support/Blackmagic Design/DaVinci Resolve/LUT/`; ACES DCTLs in `~/…/ACES Transforms/{IDT,ODT}` loaded at startup | A p4328 |
| Reload | 19.1 removed plugin Reload button (README changelog) vs manual p3547 "Reload DCTL … restart to refresh list" — conflict | A |
| Edition | **DCTL ResolveFX plugin: STUDIO_GATED** (p3547). DCTL as node LUT and DCTL Transition: **not marked** | A |
| API (21.1) | `Resolve.ValidateDCTL(src)` (None = valid) / `EncryptDCTL(path, {Name, Expiry, OutputFolder})` → `.dctle` | B CHANGELOG; PRESENT_ONLY (E); community one-line false negative (D Studio 21.1.0.14) |
| Live | DCTL via `Graph.SetLUT("x.dctl")` | NOT_TESTED (requires a file in the LUT folder — excluded this phase) |

## 11. OpenFX / ResolveFX

| Aspect | Finding | Evidence |
|---|---|---|
| SDK | OFX 1.4 headers + 4 samples (Gain, TemporalBlur, DissolveTransition, RandomFrameAccess); bundles → `/Library/OFX/Plugins` | A `Developer/OpenFX/README.txt` (12 May 2026) |
| Installed third-party OFX | **none** (`/Library/OFX/Plugins` absent; `OFXPluginCacheV2.xml` empty) | ART |
| ResolveFX | ~115 unique `com.blackmagicdesign.resolvefx.<X>` IDs compiled into the `Resolve` binary; templates reference them as `ofx.com.blackmagicdesign.resolvefx.<X>` | ART |
| Studio-only ResolveFX | list in §4.2 | A |
| Scripting access | no API to add a ResolveFX to a clip or read its parameters; reachable only as generators (`InsertOFXGeneratorIntoTimeline`) and transitions (`AddTransition` category `ofx`) | A `.pyi` |
| Live | `InsertOFXGeneratorIntoTimeline` FAILED for 5 guessed display names; `AddTransition` ofx NOT_TESTED; whether calls take display name or ID: unknown | E |

## 12. Color

| Capability | API | Free 21.1 status | Notes / evidence |
|---|---|---|---|
| Read node graph | `GetNodeGraph`, `GetNumNodes`, `GetNodeLabel`, `GetToolsInNode`, `GetLUT`, `GetNodeCacheMode` | VERIFIED_ON_FREE_21.1 | timeline-level graph returned 0 nodes (E) |
| Apply LUT | `Graph.SetLUT(i, path)` + `Project.RefreshLUTList` | VERIFIED (master-folder relative/absolute); FAILED outside LUT folders | rule documented (A README); same on Studio (D) |
| Node cache | `Set/GetNodeCacheMode` | VERIFIED | |
| Node enable | `SetNodeEnabled` | UNVERIFIABLE (no getter) | D: write-only |
| CDL | `TimelineItem.SetCDL` | UNVERIFIABLE (no getter) | D: decode via DRX/ExportLUT diff (not done) |
| Versions | `Add/Load/Rename/DeleteVersionByName`, `GetVersionNameList`, `GetCurrentVersion` | VERIFIED | D: AddVersion False on Edit page (Studio 19.1.3.7); our run page not recorded |
| Copy grade | `CopyGrades` | UNVERIFIABLE | D: replaces target grade, no version (Studio 21.1.0.14) |
| Reset | `ResetAllNodeColors`, `Graph.ResetAllGrades` | UNVERIFIABLE | |
| Color groups | `Add/DeleteColorGroup`, `SetName`, `AssignToColorGroup`, `GetClipsInTimeline`, `GetPre/PostClipNodeGraph` | VERIFIED | |
| Gallery / stills / DRX | album create/rename/current, `GrabStill`, `ExportStills` (dpx + drx), `ImportStills`, `DeleteStills`, `ApplyGradeFromDRX` | VERIFIED | D: ExportStills needs Gallery visible; no album delete API |
| LUT export | `ExportLUT(EXPORT_LUT_33PTCUBE)` | VERIFIED (33-pt) | 17/65/PanasonicVLUT NOT_TESTED; D: Color page required (Studio 21.1.0.14) |
| Grab all stills | `GrabAllStills` | NOT_TESTED | |
| Keyframe mode | `Get/SetKeyframeMode` | EXECUTED_EMPTY / PRESENT_ONLY | "Color page only" (A) |
| Node graph editing, primaries, curves, qualifiers, windows, ResolveFX params | — | **no API** | A (absent from `.pyi`); D |
| Magic Mask, Smart Reframe, Stabilize | `CreateMagicMask`, `SmartReframe`, `Stabilize` | STUDIO_GATED (Magic Mask, Smart Reframe per A); Stabilize: PRESENT_ONLY, not marked Studio | D: Magic Mask needs operator clicks even on Studio |
| Color management | ProjectSettings `colorScienceMode`, `colorSpace*`, `inputDRT/outputDRT`, ACES keys, HDR/Dolby keys (~60 keys) | PRESENT_ONLY via SetSetting/SetSettings (deprecated SetSetting VERIFIED for timeline keys only) | HDR/Dolby STUDIO_GATED (A) |

## 13. Fairlight / audio

| Capability | API | Free 21.1 status | Evidence |
|---|---|---|---|
| Audio tracks | `AddTrack("audio", subtype)`, `GetTrackSubType`, name/enable/lock/delete | VERIFIED (stereo) | E |
| Clip volume / pan / pitch (21.1) | `SetProperties({AudioVolume, AudioPan, AudioPitch*})` | VERIFIED (AudioVolume 0 → −6, AudioPan) | E; supersedes D "no API" (21.0) |
| Voice isolation / Dialogue Leveler properties | `AudioVoiceIsolation*`, `AudioDialogueLeveler*` ("[Active Timeline Only]") | **absent from GetProperties on Free even on the active timeline** (R0.3: audio item returns 7 keys; all 8 VI/DL keys missing); VI STUDIO_GATED (A); DL not marked Studio — absence cause UNKNOWN | A, E |
| Fades (21.1) | `Get/SetFades` | VERIFIED (10/15 frames) | E |
| Loudness modes (21.1) | `GetNormalizeAudioModes` | VERIFIED — 14 names: Sample Peak Program, True Peak, ITU-R BS.1770-1, ITU-R BS.1770-4, ATSC A/85, EBU R128, OP-59, TR-B32, AGCOM 219/09/CSP, Netflix, YouTube, Disney - 2.0, Disney - 5.1+, TencentVideo | E (10:20 probe on `playground`; sweep reported n=15 — discrepancy noted) |
| Normalize (21.1) | `NormalizeAudioLevel(items, {normalizationMode, targetLevel, targetLoudness, setLevelMode})` | **VERIFIED_BY_BEHAVIOR (state + rendered audio)** — R4-A: rendered sample peak −3.0 dBFS (target −3; source −17.7), loudness −4.1 LUFS (source −18.8 dual-mono). R3: Sample Peak −3 → AudioVolume +14.7 dB (predicted +14.7 from fixture −17.7 dBFS); EBU R128 −23 → −4.1 dB (matches dual-mono −18.8 LUFS); invalid mode → false; persists after save. | E (R3); D: EBU R128 −23 → −22.9 measured (Studio 21.1.0.14) |
| Auto align (21.1) | `AutoAlignClips` | PRESENT_ONLY | D: pass video + linked audio (Studio 21.1.0.14) |
| Audio mapping (21.1) | `Get/SetAudioMapping`, `Get/SetSourceAudioChannelMapping` | VERIFIED (round-trip, mono fixture) | E |
| Auto sync | `AutoSyncAudio` | PRESENT_ONLY | D: return value unreliable, enum keys required |
| Fairlight presets | `GetFairlightPresets`, `ApplyFairlightPresetToCurrentTimeline` | list empty (n=0); apply NOT_TESTED | E |
| Insert audio at playhead | `InsertAudioToCurrentTrackAtPlayhead` | PRESENT_ONLY | |
| Audio render formats (21.1) | `GetAudioRenderFormats/Codecs` | VERIFIED (FLAC, MP3, MP4, MXF OP-Atom, MXF OP1A (IMF), QuickTime, Wave; wav → lpcm) | E |
| Buses, routing, FairlightFX, EQ/dynamics, automation, AI Audio Assistant | — | **no API** | A, D |
| Voice Isolation, Dialogue Separator, Music Remixer, Speech Generator, … | various | STUDIO_GATED | A |

## 14. Timeline / editing

| Capability | API | Free 21.1 status | Notes |
|---|---|---|---|
| Create / duplicate / rename / delete timeline | `CreateEmptyTimeline`, `DuplicateTimeline`, `SetName`, `DeleteTimelines` | VERIFIED | D: DuplicateTimeline moves current pointer |
| From clips | `CreateTimelineFromClips(name, [{mediaPoolItem,…}])` | VERIFIED (dict form) | D: needs current folder = clips' folder; no track field |
| Append | `AppendToTimeline([{mediaPoolItem,startFrame,endFrame,trackIndex,recordFrame}])` | VERIFIED; endFrame **exclusive** (0..29 → 29 frames) | D (AutoSubs 21.1): integer frames only, else whole batch nil |
| Tracks | `AddTrack` (video/audio/subtitle), `DeleteTrack`, `SetTrackName`, enable, lock | VERIFIED | |
| Playhead / start TC | `Set/GetCurrentTimecode`, `Set/GetStartTimecode` | VERIFIED | |
| In/out | `Set/Get/ClearMarkInOut` | VERIFIED | |
| Item transform/composite/crop/flip/retime props | `SetProperties`/`GetProperties` (canonical) and deprecated `SetProperty` | VERIFIED | 32 keys observed vs 47 documented |
| Speed (21.1) | `Set/GetSpeed` | VERIFIED (50%) | |
| Transitions (21.1) | `AddTransition({type, category, position, alignment, duration})` | VERIFIED for one variant ("Dip To Color Dissolve", right); Cross Dissolve returned nil on clips **without handles** | D: zero handles → None (Studio 21.1.0.14) → fixture issue (§23 B1) |
| Titles / generators | `InsertTitle/Generator/FusionTitle/FusionGenerator/FusionCompositionIntoTimeline` | VERIFIED; OFX generator FAILED | |
| Compound / Fusion clip | `CreateCompoundClip`, `CreateFusionClip` | VERIFIED | |
| Delete / link items | `DeleteClips`, `SetClipsLinked` | VERIFIED | D: DeleteClips fails on Fairlight page |
| Enable / colour / flags | `SetClipEnabled`, `SetClipColor` (16 clip colours per D), `AddFlag` | VERIFIED | |
| Takes | `AddTake`, `SelectTakeByIndex`, `DeleteTakeByIndex`, `FinalizeTake` | VERIFIED | |
| Output blanking (21.1) | `Set/GetOutputBlanking` (timeline + item), `Set/GetUseTimelineForOutputBlanking` | VERIFIED — **edge coordinates**, not margins | D agrees (Studio 21.1.0.14) |
| Markers (timeline/clip/item) | Add/Get/Update/Delete by frame/colour/customData | VERIFIED | |
| Subtitles | `.srt` via `ImportMedia` + `AddTrack("subtitle")` + `AppendToTimeline` | VERIFIED (2 subtitle items) | contradicts D/C "no SRT placement" claims; text/style editing: no API |
| Multicam (21.1) | `CreateMulticamClip` | inconsistent (ad-hoc 0 clips; suite 1) → treat as UNKNOWN | D: one fixture validated (Studio 21.1.0.14) |
| Trim / move existing items, razor, insert/overwrite modes, adjustment clips | — | **no API** | D (21.0); A (absent) |
| Scene cut detection | `DetectSceneCuts` | STUDIO_GATED (A p533) | |
| Vertical timelines | 1080×1920 via SetSetting resolution (project) | VERIFIED | |

## 15. Rendering / Deliver

| Capability | API | Free 21.1 status | Notes |
|---|---|---|---|
| Formats / codecs / resolutions | `GetRenderFormats` (22), `GetRenderCodecs("mp4")` ({H.264:H264, H.265:H265, YUV 422 10-bit:APVYUV422_10}), `GetRenderResolutions` (20) | VERIFIED (read) | setters need the **id**, not description (D) |
| Presets | `GetRenderPresetList` (25), `GetQuickExportRenderPresets` (10: H.264 Master, HyperDeck, H.265 Master, ProRes 422 HQ, YouTube, Vimeo, TikTok, Presentations, Dropbox, …) | VERIFIED (read) | Load/Save/Update/Delete PRESENT_ONLY |
| Current format / mode | `Get/SetCurrentRenderFormatAndCodec` (mov/H264), `Get/SetCurrentRenderMode` (1) | **SetCurrentRenderFormatAndCodec("mp4","H264") VERIFIED_BY_BEHAVIOR and it switched the page Edit → Deliver** (R4-A); SetCurrentRenderMode PRESENT_ONLY | D: render getters/setters **switch to Deliver page** |
| Settings | `SetRenderSettings` (33 documented keys) | **R4-A VERIFIED_BY_BEHAVIOR** (SelectAllFrames false, MarkIn/MarkOut absolute, TargetDir, CustomName, ExportVideo/Audio → job fields and output file match) | D: layers onto loaded preset; empty CustomName rejects whole payload; MarkIn/Out absolute; no GetRenderSettings |
| Jobs | `AddRenderJob`, `GetRenderJobList` (29-key RenderJobInfo), `DeleteRenderJob(s)` | **R4-A VERIFIED_BY_BEHAVIOR** (job id, 27 fields read back, DeleteAllRenderJobs → 0 jobs) | |
| Start / stop / status | `StartRendering(jobIds, interactive)`, `StopRendering`, `IsRenderingInProgress`, `GetRenderJobStatus` | **StartRendering, IsRenderingInProgress, GetRenderJobStatus VERIFIED_BY_BEHAVIOR** (R4-A: file produced; status {Complete, 100 %, 1284 ms} in English on this install); StopRendering NOT_TESTED | D: JobStatus **localized**; use CompletionPercentage + Error + file |
| Quick export | `RenderWithQuickExport` | PRESENT_ONLY; long synchronous call blocks the bridge | |
| Render scripts | Deliver start/end scripts (Lua on Free, G) | DOCUMENTED_ONLY | |
| Free limits | output ≤ UHD (B); IMF/DCP, remote rendering, JPEG2000 STUDIO_GATED (A); H.265/10-bit/HW encode/>60 fps **not edition-labelled** in the manual | A, B | |

## 16. Interchange

| Format | Export | Import | Round-trip / read-back | Evidence |
|---|---|---|---|---|
| FCPXML 1.9 | VERIFIED (file) | VERIFIED | item count ✓ | E |
| FCPXML 1.8 | VERIFIED (file) | NOT_TESTED | — | E |
| FCPXML 1.10 | VERIFIED — writes a **bundle directory** with `Info.fcpxml` | FAILED on the directory; inner file NOT_TESTED | D: inner file round-trips; 1.10 dropped an audio track | E, D |
| FCP7 XML | VERIFIED | VERIFIED | D: `<sequence><name>` wins | E |
| EDL (CMX3600) | VERIFIED | VERIFIED | D: video-only, reel AX, BL fades dropped | E |
| EDL subtypes CDL / SDL / Missing clips | NOT_TESTED | — | — | A |
| AAF new | VERIFIED | VERIFIED | D: resets transforms | E |
| AAF existing; `ImportIntoTimeline(AAFImportOptions)` | NOT_TESTED | NOT_TESTED | | A |
| OTIO | VERIFIED | VERIFIED | D: Resolve-shaped OTIO only; drops timeline markers; `.otioz` no constant | E |
| DRT | VERIFIED | VERIFIED | D: only DRT kept everything; drops item markers; refused DRT may raise modal | E |
| CSV edit index | VERIFIED | n/a | | E |
| TAB, ALE, ALE+CDL, HDR10 A/B, Dolby Vision XML | NOT_TESTED | — | HDR/Dolby likely Studio (G) | A |
| ADL | — | NOT_TESTED | | A |
| DRB (bin) | VERIFIED | VERIFIED — lands in the **current** folder | | E |
| DRP (project) | executed only inside crash-#2 request (file `rr-scratch-107.drp` exists) | unrecorded | — | E (artifact) |
| DRA (archive) | — | — | **ArchiveProject with media: SIGSEGV 4/4** (D Studio 21.1.0.14) → QUARANTINED | D |
| DRX / stills | VERIFIED | `ApplyGradeFromDRX` VERIFIED | | E |
| LUT (.cube) | `ExportLUT` VERIFIED (33) | `SetLUT` (folder rule) | | E |
| Fusion comp (`.comp`) | VERIFIED | VERIFIED (`ImportFusionComp`) | | E |
| Metadata CSV | `ExportMetadata` VERIFIED | — | | E |
| SRT / VTT / TTML | no subtitle-file export API (render `ExportSubtitle` only) | `.srt` VERIFIED via media import | | A, E |
| Marker EDL / marker PDF | UI-only | — | | A, B |
| Offline `.drp`/`.drt`/`Project.db` authoring | out of scope (community, Studio-calibrated) | | | D |

## 17. Settings (static inventory, exact from the `.pyi`)

46 TypedDicts, **513 keys** (the earlier "~566" was an estimate). Main ones:

| TypedDict | Keys | Live observation |
|---|---|---|
| ProjectSettings | 158 | R0.3: returned key set **identical** to the 158 documented keys (E) |
| TimelineSettings | 69 | R0.3: on a timeline without custom settings `Timeline.GetSettings` returns the **project** dict (158 keys, identical set; 8 timeline-only keys incl. `useCustomSettings` absent); **69** after `useCustomSettings=1` (E #107) |
| TimelineItemProperties | 47 | R0.3: video item returns exactly the 32 non-audio keys; audio item returns 7 (Volume/Pan/Pitch + enables); 8 VI/DL keys never returned (E) |
| RenderSettings | 33 | — |
| RenderJobInfo | 29 | — |
| ClipProperties (documented in README) | — | `GetClipProperty()` returned **263** keys (E) |
| MarkerInfo 5 · AppendClipInfo 6 · ImportOptions 5 · NormalizeAudioOptions 4 · TransitionOptions 5 · SpeedOptions 4 · FadeInfo 2 · OutputBlanking 4 · AutoCaptionSettings 5 · AudioSyncSettings 4 · CDL 5 · QuickExportRenderSettings 4 · 30 others | | |

ProjectSettings groups (A `.pyi`): timeline format (resolution, PAR, frame rate as number/'29.97 DF',
**`timelinePlaybackFrameRate` read-only**), image processing (retime, motion estimation, resize,
deinterlace), cache/proxy/optimized media, colour/HDR (~60), video I/O, broadcast/audio-meter/subtitle
limits, Super Scale, transcription language, speaker detection, node stack layers. Keys tied to Studio
features (G): superScale ≥2 / 2x Enhanced, high deinterlace, `hdr*`/Dolby, HDR over HDMI,
transcription keys, > UHD. Exact key-by-key diff: done in R0.3 (above).

## 18. Constants (static, exact)

**234 `resolve.*` constants in 36 groups** (A `.pyi` TypeAliases), plus 5 Literal enums (ClipColor 16,
FlagColor 16, MarkerColor 16, MarkType 3, TrackType 3). Groups: KEYFRAME_MODE_*, CLOUD_SETTING_*,
CLOUD_SYNC_* (modes + status), AUDIO_SYNC_*, MULTICAM_* (sync, naming, detect, audio), MARKER_* (slate
colours), NORMALIZE_AUDIO_SET_LEVEL_*, AUTO_ALIGN_*, EXPORT_* (17 types + 6 subtypes),
SUBTITLE_*, AUTO_CAPTION_* (26 languages, presets, line break), DLB_*, DYNAMIC_ZOOM_EASE_*,
COMPOSITE_* (32), RETIME_*, MOTION_EST_*, SCALE_*, RESIZE_FILTER_* (16), CACHE_*, DIALOGUE_LEVELER_MODE_*,
FLATTEN_MULTICAM_*, EXPORT_LUT_* (4), SMART_SWITCH_*, CLONE_*. Live use so far: EXPORT_* (7 types),
COMPOSITE_SCREEN/NORMAL, RETIME_FRAME_BLEND, SCALE_FILL, CACHE_*, EXPORT_LUT_33PTCUBE,
NORMALIZE_AUDIO_SET_LEVEL_INDEPENDENT, MULTICAM_ANGLE_SYNC_IN, KEYFRAME_MODE_COLOR (not completed).
Note: Persian is **not** in AUTO_CAPTION languages (A; Studio feature anyway).

## 19. 21.1 additions

| CHANGELOG "Added" line (B) | Methods | Documented | Present (E) | Free 21.1 (E) | Community (D) |
|---|---|---|---|---|---|
| Keyboard presets | Load/Delete/Import/Export/GetCurrent/GetList | yes | yes | GetList (6), GetCurrent VERIFIED; Load NOT_TESTED; others unrecorded (crash #2) | readers only (Studio 21.1.0.14) |
| Project settings presets | Set/Delete/Import/Export/Update/SaveCurrent…/GetList | yes | yes | GetList (4) VERIFIED; rest unrecorded | readers only |
| Render presets | UpdateRenderPreset, SetQuickExportEnabledForRenderPreset | yes | yes | PRESENT_ONLY | — |
| Audio render APIs | GetAudioRenderCodecs/Formats | yes | yes | VERIFIED | — |
| Media transcription | MediaPoolItem.GetTranscription | yes | yes | STUDIO_GATED (transcription is Studio, A) | Studio 21.1.0.14 |
| Multicam | CreateMulticamClip, FlattenMulticam, PerformMulticamSmartSwitch, Timeline.AutoAlignClips | yes | yes | Create inconsistent; others NOT_TESTED / PRESENT_ONLY; SmartSwitch STUDIO_GATED (A p1045) | Studio 21.1.0.14 (one fixture) |
| Item properties (audio, enabled states) | Get/SetProperties keys | yes | yes | VERIFIED (AudioVolume/Pan) | — |
| Fades, Speed, OutputBlanking, UseTimelineForOutputBlanking, GetType | | yes | yes | VERIFIED | Studio 21.1.0.14 |
| Transition API | AddTransition | yes | yes | VERIFIED (one variant) | Studio 21.1.0.14 |
| Timeline output blanking | Get/SetOutputBlanking | yes | yes | VERIFIED | Studio 21.1.0.14 |
| Audio normalization | GetNormalizeAudioModes, NormalizeAudioLevel | yes | yes | modes VERIFIED; normalize PRESENT_ONLY | Studio 21.1.0.14 |
| Audio mappings | SetAudioMapping, SetSourceAudioChannelMapping | yes | yes | VERIFIED | — |
| Media storage clone | Start/StopCloneMedia, GetCloneStatus, SetCloneToolSettings | yes | yes | status VERIFIED; others NOT_TESTED | — |
| DCTL development | ValidateDCTL, EncryptDCTL | yes | yes | PRESENT_ONLY | Studio 21.1.0.14 |
| Utility | resolve.GetCurrentProject/Timeline/MediaPool/Gallery | yes | yes | VERIFIED | — |

Other 21.1 notes (B): Python moved to Studio; Get/SetSetting and Get/SetProperty deprecated in favour of
plural forms; overloads deprecated; OGraf animation actions; DRFX multi-template save; relink missing
LUTs/DCTLs; EXR HTJ2K; multiple embedded captions; `.drp` in media management; archive options for
stills/LUTs/used media; marker list PDF; 21.1 projects don't open in 20.3.2.

## 20. Hazards

| ID | Operation | Evidence | Category |
|---|---|---|---|
| H1 | Read `fusion.UIManager` | E: Studio limitation modal (2026-10-01) | **QUARANTINED** |
| H2 | `CreateProject` → `LoadProject`(back) → `DeleteProject` in one request | E: SIGSEGV 2/2 (10:51:22, 11:18:02); stack `ProjectManager::UiProjectManagerBinView` ← `Fusion::HandleUIEX`; stable excerpts `<data dir>/sessions/2026-10-01-resolve-free-discovery/evidence/crash1-2026-10-01T10-51-22-ResolveDebug-excerpt.txt`, `<data dir>/sessions/2026-10-01-resolve-free-discovery/evidence/crash2-2026-10-01T11-18-02-ResolveDebug-excerpt.txt` (Resolve renumbers `LogArchive/ResolveDebug_C*.txt` after restarts; the original archives no longer match by name) | **CRASHED · REPRODUCED · QUARANTINED** |
| H3 | Resident loop via `fusion:Execute` / scriptlib | D AutoSubs A/B, 21.1 macOS | QUARANTINED pattern |
| H4 | `Composition:Render` from a script state | D AutoSubs, 21.1 | QUARANTINED (community) |
| H5 | High-rate `fusion:`/SetPrefs traffic | D AutoSubs: `FusionApp::PrefsChanged` crash at quit | HAZARD |
| H6 | `ArchiveProject` with media flags | D samuelgursky, Studio 21.1.0.14, SIGSEGV 4/4 | QUARANTINED (community) |
| H7 | Studio-gated call on Free | A (returns False); D free 21.0.3.7 (modal + later calls fail) | QUARANTINED class |
| H8 | `SaveProject` on "Untitled Project" | D (headless hang) | HAZARD |
| H9 | `LoadProject` with a dirty current project | C saadk408 (save modal) | HAZARD |
| H10 | Importing a DRT Resolve refuses | D (blocking modal) | HAZARD |
| H11 | Any modal dialog | A/C/D/E: blocks the scripting API; no project can dismiss it | HAZARD |
| H12 | Leftovers after crash #2 (`rr-probe` presets; project `rr-throwaway-107`) | E: R0.2 found **none** — cleanup had completed | RESOLVED |
| H13 | render setters change the page | **E: `SetCurrentRenderFormatAndCodec` moved Edit → Deliver on Free 21.1.0.17 (R4-A.2); cleanup `OpenPage("edit")` restored Edit (R4-A.6)**; D (Studio 19.1.3.7; #270) | **SIDE_EFFECT: page switch** — not a hazard (no crash, no modal, reversible); kept in this table only for numbering continuity (§29) |
| H14 | `InsertFusionCompositionIntoTimeline` ripples all unlocked tracks | D TypeTrack (Studio 21.0.4) | side effect |
| H15 | `CopyGrades` replaces the target grade with no version | D (Studio 21.1.0.14) | destructive side effect |
| H16 | `RenderWithQuickExport`, `TranscribeAudio`, `Export`, `ArchiveProject`, `LoadProject` (unsaved) block the bridge until done | C saadk408 README | blocking |

## 21. Verified capabilities (VERIFIED_ON_FREE_21.1, by capability)

- **Bridge/runtime:** in-app Lua with live `resolve`/`fusion`; dofile module loading; per-response
  prefs channel; survives project switches.
- **Project:** read project/database/folder lists, settings (158 keys), presets lists; set project
  settings via deprecated SetSetting (resolution, fps); save; load another project (via `rr.project.load`, once).
- **Media pool:** bins create/move/delete/current; import (list form; MediaStorage dict form; `.srt`);
  metadata (canonical + deprecated + third-party); clip properties; clip colour; flags; clip markers;
  in/out; proxy link/unlink; replace clip; unlink/relink; selection; metadata CSV export; DRB export
  and import; mattes list; MediaStorage browse (configured volumes only).
- **Timeline:** create (empty / from clips / duplicate / import), rename, delete; tracks (video, audio
  stereo, subtitle) add/name/enable/lock/delete; playhead and start timecode; in/out; append with
  frame ranges; titles/generators/Fusion titles/Fusion generators/Fusion compositions/compound/Fusion
  clips; delete and link items; markers with custom data; settings (69 timeline keys); output blanking.
- **Items:** transform/crop/flip/composite/retime properties; audio volume/pan; name; fades; speed;
  one transition variant; type; markers; flags; colour; enable; takes; Fusion comp add/rename/export/
  import; output blanking; audio channel mapping; source frames; media pool item.
- **Color:** node graph read; LUT within master folder; node cache; versions; colour groups; gallery
  albums; still grab/export/import/delete; DRX apply; LUT export 33-pt.
- **Interchange:** export EDL, OTIO, FCPXML 1.8/1.9/1.10 (bundle), FCP7, AAF, DRT, CSV; re-import EDL,
  OTIO, FCPXML 1.9, FCP7, AAF, DRT.
- **Audio:** 14 loudness modes listed; audio mapping; audio render formats/codecs.
- **Render (read side only):** formats, codecs, resolutions, presets, quick-export presets, current
  format/mode, job list.

## 22. Unknown capabilities (Phase B gap matrix)

**KNOWN** = verified or reliably documented for Free 21.1. **PARTIAL** = some forms verified, others
not, or community-only. **UNKNOWN** = no Free-21.1 evidence.

| Area | KNOWN | PARTIAL | UNKNOWN |
|---|---|---|---|
| Scripting surfaces | Scripts-menu Lua; Studio gates (§4.1) | Console Lua (community) | render start/end scripts, in-tool scripts, SimpleExpressions under 21.1 sandbox |
| Resolve API | 263 verified methods | ImportMedia, SetLUT, ImportTimelineFromFile | 100 present-only methods; correctness of 68 getter-only results; exact settings/property key sets |
| Fusion object model | comp attach/insert | AutoSubs Text+ pattern (community, 21.1 Free) | AddTool/ConnectInput/SetInput/keyframes/expressions/Undo; Render (hazard); Saver; studio popups from script |
| Templates | 417 names (static); 4 insert calls with built-in names | — | which template names each insert/transition call accepts; refresh behaviour; templates using Fuses/Studio FX |
| OGraf | documented mechanism | — | Free availability; API placement |
| Fuses | documented to run on Free | — | load path, reload, DCTL-in-Fuse on Free |
| DCTL | plugin is Studio | — | DCTL-as-LUT via SetLUT on Free; ValidateDCTL/EncryptDCTL on Free |
| OpenFX | no third-party installed | — | OFX generator/transition names accepted |
| Color | §12 verified rows | page dependence of ExportLUT/AddVersion/DRX | SetCDL effect; GrabAllStills; 17/65 LUT export; colour-management setters |
| Fairlight | volume/pan/fades/mapping/modes | — | NormalizeAudioLevel effect; AutoAlign; InsertAudio…; Dialogue Leveler keys; Fairlight presets |
| Timeline | §14 verified rows | AddTransition (fixture), multicam | transition categories/alignments; OFX/fusion transitions |
| Render | read side | — | entire write side: settings → job → start → status → file; quick export; codecs actually encodable on Free (H.265, 10-bit, APV) |
| Interchange | 6 formats round-trip | FCPXML 1.10 | inner-file import; AAF existing; EDL subtypes; TAB; ALE; ADL; DRP export/import |
| Project lifecycle | load/save | create (via crash requests) | export/import project result; presets set/update/delete; leftovers state |
| Studio/AI | STUDIO_GATED per A | — | (deliberately not probed) |

## 23. Proposed safe experiments (Phase C — NOT EXECUTED; awaiting authorization)

Global preconditions for every item: Resolve running with `rr-scratch-107` already open (no project
switching by automation); bridge started by the user; one bridge request per case; breadcrumb written
before send; save project before a mutation; on timeout or crash → stop, screenshot, read logs, report.

### Batch R0 — read-only state (risk: none known)

| ID | Capability | Why it matters | Fixture | Operation | Expected | Verification | Risk | Prior evidence | Status |
|---|---|---|---|---|---|---|---|---|---|
| R0.1 | Environment | stamp every later result | — | `diagnostics.env()` | 21.1.0.17, studio=false, scratch project | returned values | none | E | **executed — §27** |
| R0.2 | Leftovers after crash #2 | H12 | — | list layout/keyboard/user-prefs/render/project-settings presets; project list | `rr-probe*` / `rr-throwaway-107` present or absent | names in lists | none (read) | E | **executed — §27** |
| R0.3 | Exact key sets | §17 diff | probe-main timeline, fixture clip | return full key lists of `Project.GetSettings`, `Timeline.GetSettings`, `GetProperties`, `GetClipProperty` | key names | compare to `.pyi` | none | E (counts only) | **executed — §27** |
| R0.4 | Fusion read surface | §7 | none (read) | `fusion:GetVersion`, `GetAppInfo`, `GetRegList` count, `GetToolList` categories — **excluding UIManager** | values | returned tables | low (no UI calls) | ART | **executed — §27** |

### Batch R1 — fixture-corrected re-tests (scratch project, reversible)

| ID | Capability | Fixture | Operation | Expected | Verification | Risk | Prior | Status |
|---|---|---|---|---|---|---|---|---|
| R1.1 | AddTransition Cross Dissolve | new timeline from **trimmed** clips (handles ≥ 30 frames each side) | `AddTransition({type="Cross Dissolve", category="simple", position="start", alignment="center", duration=24})` | transition item | item in track list straddling the cut; duration 24 | low | D Studio 21.1.0.14 | proposed |
| R1.2 | FCPXML 1.10 import | existing export bundle | `ImportTimelineFromFile(<bundle>/Info.fcpxml, {timelineName=unique})` | timeline | item count matches source | low | D | proposed |
| R1.3 | OFX generator names | `InsertOFXGeneratorIntoTimeline` with ResolveFX **ID** forms vs display names (one call each, ≤3) | item or nil | item count | low (FX not marked Studio only: e.g. Color Generator, Grid) | ART | proposed |

### Batch R2 — Fusion object model (duplicate timeline; no Render, no Execute, no UIManager)

| ID | Capability | Operation | Verification | Risk | Status |
|---|---|---|---|---|---|
| R2.1 | Tool list of a fresh comp | `AddFusionComp` → `GetToolList(false)` | MediaIn1/MediaOut1 present | low | **executed — §27** |
| R2.2 | Add + parameterize tool | `Lock`; `AddTool("TextPlus")`; `Unlock`; `SetInput("StyledText", …)` | `GetInput` equals | low | **executed — §27** |
| R2.3 | Connect nodes | `AddTool("Merge")`; `ConnectInput` bg/fg; MediaOut input | `GetConnectedOutput():GetTool()` name | low | **executed — §27** |
| R2.4 | Keyframes | `AddModifier("Size","BezierSpline")`; set 2 keys | `GetKeyFrames` count = 2 | low | **executed — §27** |
| R2.5 | Undo/delete | `StartUndo`/`EndUndo`; `Delete` tool | tool count −1 | low | **executed — §27** |
| R2.6 | Persistence | `ExportFusionComp` → re-`ImportFusionComp` | file exists; tool names re-read | low | **executed — §27** |
| R2.7 | Text+ caption route (AutoSubs pattern) | `InsertFusionTitleIntoTimeline("Text+")` → comp → `FindToolByID("TextPlus")` → `SetInput("StyledText")` | `GetInput`; `ExportCurrentFrameAsStill` frame exists | low–medium (page change for still) | **executed — §27** |

### Batch R3 — audio 21.1 (duplicate timeline)

| ID | Capability | Operation | Verification | Risk | Status |
|---|---|---|---|---|---|
| R3.1 | NormalizeAudioLevel | one audio item, mode "YouTube", independent | AudioVolume changed; return true | low | **executed — §27** |
| R3.2 | NormalizeAudioLevel | EBU R128, targetLoudness −23 | AudioVolume changed | low | **executed — §27** |

### Batch R4 — render (one case per request; may switch to Deliver page)

| ID | Capability | Operation | Verification | Risk | Status |
|---|---|---|---|---|---|
| R4.1 | Set format/codec | `SetCurrentRenderFormatAndCodec("mp4","H264")` | getter returns mp4/H264; page read before/after | low | proposed |
| R4.2 | Settings + job | `SetRenderSettings` (MarkIn/Out absolute, 30 frames, TargetDir fixtures/renders, non-empty CustomName) → `AddRenderJob` | job in `GetRenderJobList` with TargetDir | low | proposed |
| R4.3 | Start | `StartRendering({id}, false)` | returns true | medium (GPU work, 1 s) | proposed |
| R4.4 | Status | poll `GetRenderJobStatus` from separate requests | CompletionPercentage 100, Error empty, file exists (ffprobe outside) | low | proposed |
| R4.5 | Cleanup | `DeleteRenderJob(id)` | job list empty | low | proposed |

### Batch R5 — interchange variants (scratch, file-level)

| ID | Capability | Operation | Verification | Risk | Status |
|---|---|---|---|---|---|
| R5.1 | EDL CDL / SDL / missing-clips subtypes | `Export(path, EXPORT_EDL, subtype)` ×3 | files exist | low | proposed |
| R5.2 | TAB / ALE / ALE+CDL | `Export` ×3 | files exist | low | proposed |
| R5.3 | AAF existing | `Export(EXPORT_AAF, EXPORT_AAF_EXISTING)` | file exists | low | proposed |

## 24. Excluded / quarantined experiments

Not proposed, regardless of value:

- Project deletion in any form; any project switch followed by deletion (H2); `CloseProject`;
  `ArchiveProject`/`RestoreProject` (H6); `CreateProject` (side effects, H8/H9).
- UIManager / UIDispatcher (H1); Workflow Integrations; external scripting; Python.
- Studio-gated / AI calls: TranscribeAudio, GetTranscription, CreateSubtitlesFromAudio, DetectSceneCuts,
  CreateMagicMask, SmartReframe, SetVoiceIsolationState, AnalyzeForIntellisearch, AnalyzeForSlate,
  GenerateSpeech, AnalyzeDolbyVision, PerformMulticamSmartSwitch (H7).
- `Composition:Render`, `comp:Execute`, `fusion:Execute`, scriptlibs, Console loops (H3/H4).
- Writing into the LUT folder, ACES Transforms, Fuses, Templates, OFX or Scripts folders (changes the
  user's installation) — includes DCTL-as-LUT, custom Fuse, OGraf, `.drfx` install tests.
- `Load*Preset` for layout/keyboard/user preferences; `SetCurrentDatabase`; `SetHighPriority`;
  `DisableBackgroundTasksForCurrentResolveSession`; `Quit`.
- `RenderWithQuickExport` (blocking), broad render matrices, codec sweeps.
- Any retry of a crash path.

## 25. Capability graph (observed state of each step)

Legend: **V** verified on Free 21.1 · **P** present only · **N** not tested · **S** Studio-gated ·
**H** hazard · **U** unverifiable.

| Capability | Input → operation chain → output | Verification |
|---|---|---|
| Media ingest | paths → SetCurrentFolder [V] → ImportMedia list [V] (dict [F]) → MediaPoolItem | File Path / Duration / FPS read-back [V]; bin count [V] |
| Timeline assembly | clips → CreateEmptyTimeline [V] → AddTrack [V] → AppendToTimeline (int, end-exclusive) [V] → AddTransition [V one variant; handles N] → SetFades/SetSpeed [V] → timeline | item order/start/duration [V] |
| Subtitle track | .srt → ImportMedia [V] → AddTrack subtitle [V] → AppendToTimeline [V] → subtitle items | item count [V]; text/style [no API] |
| Text+ title | — → InsertFusionTitle("Text+") [V] → comp [V] → FindTool/SetInput [N] → titled item | GetInput [N]; still [N] |
| Fusion graph | item → AddFusionComp [V] → AddTool/ConnectInput/SetInput/keyframes [N] → comp file | GetToolList/GetInput/wiring [N]; ExportFusionComp [V]; Render [H] |
| Colour | item → GetNodeGraph [V] → SetLUT (master folder) [V] → SetCDL [U] → AddVersion [V] → graded item | GetLUT [V]; ExportLUT [V]; DRX/stills [V] |
| Audio level | item → SetProperties AudioVolume [V] / NormalizeAudioLevel [P] → levelled item | AudioVolume read-back [V]; loudness measurement outside Resolve [N] |
| Render | timeline → format/codec [P] → settings [P] → job [P] → start [P] → status [P] → file | file + ffprobe [N] |
| Interchange | timeline → Export [V] → file → ImportTimelineFromFile [V for 6 formats] → timeline | item count [V] |
| Review markers | timeline/item → AddMarker [V] → GetMarkers/ByCustomData [V] → delete [V] | read-back [V] |
| Grade capture | item → GrabStill [V] → ExportStills [V] → DRX → ApplyGradeFromDRX [V] | files exist [V] |
| Transcription / auto-captions / AI masks / speech | — | [S] — not available on Free |

## 26. Evidence / source index

| Ref | Source | Version / date | Edition / platform |
|---|---|---|---|
| A-README | `Developer/Scripting/README.md` | Last Updated 31 Aug 2026 | Resolve 21.1, both editions |
| A-PYI | `Developer/Scripting/DaVinciResolveScript.pyi` | 21.1 (2765 lines) | both |
| B-CHANGELOG | `Developer/Scripting/CHANGELOG.md` | 1 Sep 2026 | both |
| B-RELNOTES | `/Applications/DaVinci Resolve/Documents/ReadMe.rtf` | 21.1 | both |
| A-MANUAL | `DaVinci Resolve Manual.pdf` | 21.1 Reference Manual, 4351 pp | both |
| A-FUSE | `Developer/Fusion Fuse/Fusion Fuse SDK.pdf`, `Fuse Read Me.txt` | June 2023 | Resolve, Resolve Studio, Fusion Studio |
| A-TEMPLATES | `Developer/Fusion Templates/README.txt` | — | — |
| A-OGRAF | `Developer/OGraf HTML Templates/` (README, 02–06 docs, examples) | 21.x | no edition statement |
| A-DCTL | `Developer/DaVinciCTL/README.txt` | — | — |
| A-OFX | `Developer/OpenFX/README.txt` | 12 May 2026 | — |
| A-WI | `Developer/Workflow Integrations/README.txt`, CHANGELOG | 3 Oct 2024 / 28 Jul 2025 | Studio |
| A-LUT | `Developer/LUT/README.txt`; `Technical Documentation/User Configuration folders and customization.txt` | — | — |
| ART-FUSION | `APP/Libraries/Fusion/libfusionsystem.dylib` strings | 21.1.0.17 | — |
| ART-TEMPLATES | `APP/Resources/Fusion/Templates/Templates.drfx` | 21.1.0.17 | — |
| ART-RESOLVE | `APP/MacOS/Resolve` strings (ResolveMCP, ResolveFX IDs) | 21.1.0.17 | — |
| E-107 | `packages/resolve/capabilities/{registry.json,test-results.json,raw/*.json}`; WIP report | 2026-10-01 10:30–10:52 | **Free 21.1.0.17, macOS 26.6.2, M4 Max** |
| E-CRASH | `<data dir>/sessions/2026-10-01-resolve-free-discovery/evidence/crash1-2026-10-01T10-51-22-ResolveDebug-excerpt.txt`, `<data dir>/sessions/2026-10-01-resolve-free-discovery/evidence/crash2-2026-10-01T11-18-02-ResolveDebug-excerpt.txt` (stable copies; Resolve's own `LogArchive/ResolveDebug_C*.txt` names shift after restarts) | 10:51:22, 11:18:02 | Free 21.1.0.17 |
| D-AUTOSUBS | tmoroney/auto-subs @ `7a2443de` | 2026-09-30 | 21.1 Free, Windows + macOS |
| D-SAMUEL | samuelgursky/davinci-resolve-mcp v4.8.26 (`api_truth.py`, `docs/reference/*`) | 2026-09-30 | Studio 19.1.3.7–21.1.0.14 (macOS contributors); free 21.0.3.7 |
| D-ETSEC | ET-sec/resolve-console-bridge | 2026-09-19 | Free 21.1.0.14, Apple Silicon |
| C/D-SAADK | saadk408/davinci-resolve-lua-mcp @ `a10acbc` (README, CLAUDE.md, bridge) | 2026-09-24 | Free 21.1.0.17 macOS |
| D-TOOFLEX | Tooflex/davinci-resolve-mcp | 2026-07-25 | Studio (external) |
| D-WASSERMAN | wassermanproductions/unofficial-davinci-mcp | 2026-07-20 | Studio; interchange tested on free 19/20 |
| D-JWEISFELD | jweisfeld-byte/davinci-resolve-mcp | 2026-09-19 | 21.0.0.48 |
| D-TYPETRACK | elibosnick/typetrack | 2026-08-17 | Studio 21.0.4 macOS |
| C-YASEI | Yasei-no-otoko/codex-skill-davinci-resolve-edit | 2026-09-14 | native Studio 21.1 MCP, 21.1.0.17 `.pyi` |

---

## Phase summary (A–G)

**A. Capability map.** §5–§19 and §25. On Free 21.1.0.17 the reachable surface is in-app Lua driving
the Resolve API (195 methods verified by behaviour, 68 by read value, 100 present-only), per-clip Fusion compositions (attach/insert
verified; node-level scripting not yet tested), 417 bundled templates plus built-in Edit
titles/generators/transitions, colour operations limited to LUT/CDL/versions/groups/stills/DRX,
clip-level audio (volume, pan, fades, mapping, loudness modes), the render read side, and six
interchange formats with verified round-trip. Counts: 195 VERIFIED_BY_BEHAVIOR + 68
VERIFIED_BY_READ_VALUE (not 263 "verified").

**B. Free vs Studio boundary.** §4. Studio-only: Python, external scripting, UIManager, Workflow
Integrations, native MCP, codec plugins, AI/analysis features (transcription, auto-captions, scene
detect, Magic Mask, Smart Reframe, voice isolation, IntelliSearch, slate, speech), HDR/Dolby, > UHD
output, DCTL ResolveFX plugin, ~55 ResolveFX, several Fusion toolsets. Unlabelled (≠ confirmed Free):
Fuses, DCTL-as-LUT, OGraf, Dialogue Leveler, most blur/keyer/transform ResolveFX.

**C. Verified vs unverified.** §6 counts (195 by behaviour, 68 by read value — kept separate); §21
verified list; §22 matrix.

**D. Important unknowns.** Fusion node-level scripting; render write side; NormalizeAudioLevel effect;
template/OFX names accepted by insert calls; OGraf, Fuse, DCTL-as-LUT on Free; exact settings/property
key sets; state of crash-#2 leftovers; correctness of 68 getter-only verifications.

**E. Known hazards.** §20 (16 entries; 2 reproduced crashes of ours, 1 Studio modal of ours, rest
community).

**F. Evidence quality.** High for scripting boundary, sandbox, interchange, timeline basics (A + E
agree). Medium for 21.1 additions (E on Free + D on Studio). Low/none for Fusion node model, render
write side, OGraf/Fuse/DCTL on Free. Registry defects (no hazard/Studio statuses, duplicate row, two
missed deprecations, getter-only verifications) are known and listed.

**G. Proposed safe live-test batches.** §23: R0 (read-only), R1 (fixture-corrected re-tests),
R2 (Fusion object model), R3 (audio normalize), R4 (render, one case per request), R5 (interchange
variants). **None executed. Awaiting authorization.**

---

## 27. Live results — R0, R2, R3 (2026-10-01, 13:17–13:22 +0330)

Authorization: R0 + R2 + R3 only. Environment at start (R0.1): Resolve 21.1.0.17, `IsStudio()` false,
LuaJIT 2.1.1785558812, page Edit, project `rr-scratch-107` (opened by the user; no automated project
switch), timeline `probe-main`. One bridge request per case; breadcrumb/result log:
`packages/resolve/capabilities/live/2026-10-01-r0-r2-r3.jsonl`; probe sources:
`packages/resolve/probes/live/*.lua`. Mutations confined to two new timelines in the scratch project
(`r2-fusion`, `r3-audio`). **No crash, no modal, no page change, no global setting touched.**

### R0 — read-only baseline

| ID | Call(s) | Result | Class |
|---|---|---|---|
| R0.1 | GetVersionString, IsStudio, GetProductName, GetCurrentPage, project/timeline names | 21.1.0.17 · false · "DaVinci Resolve" · edit · rr-scratch-107 · probe-main | VERIFIED_BY_READ_VALUE |
| R0.2 | preset lists (layout, keyboard, user prefs, burn-in, render, project settings), project/folder lists, render jobs, colour groups, albums, timelines, bins | **no `rr-probe*` presets, no `rr-throwaway-107`** → crash-#2 cleanup had completed; scratch holds 1 timeline, bin fixtures (5 clips), 3 albums, 1 colour group, 0 jobs | VERIFIED_BY_READ_VALUE; H12 resolved |
| R0.3 | key names of Project/Timeline GetSettings, item GetProperties, GetClipProperty | see §17 (exact diff) | VERIFIED_BY_READ_VALUE |
| R0.4 | `fusion:GetVersion`, `fusion:GetAppInfo`, `GetRegList` count, method presence | GetVersion {21,1,0,17,App="Resolve"}; GetAppInfo reports `FileName "Fusion.exe"`, `Platform "x64"` on an arm64 Mac (stale metadata); 1324 registry entries | VERIFIED_BY_READ_VALUE |

### R2 — Fusion object model (timeline `r2-fusion`, V1 item 1 = clip-a)

| ID | Exact call(s) | Precondition | Expected | Actual | Read-back | Class |
|---|---|---|---|---|---|---|
| R2.0 | `SaveProject`; `probe-main:DuplicateTimeline("r2-fusion")`; `SetCurrentTimeline` | scratch project | new current timeline | created, current, saved | GetCurrentTimeline name | VERIFIED_BY_BEHAVIOR |
| R2.1 | `item:AddFusionComp()` | item has 0 comps | comp object | comp returned; count 0 → 1; `COMPS_Name` "Composition2" while `GetFusionCompNameList` says "Composition 1" (name mismatch) | GetFusionCompCount | VERIFIED_BY_BEHAVIOR |
| R2.2 | `comp:GetAttrs()`; method presence via nil-read (control name absent) | comp | attrs + methods | 25 COMP* attributes; AddTool, FindTool, FindToolByID, GetToolList, Lock, Unlock, StartUndo, EndUndo, Save, Copy, Paste, Get{Prev,Next}KeyTime, GetAttrs, SetAttrs present | control false | attributes: VERIFIED_BY_READ_VALUE; methods: PRESENT_ONLY (until exercised in later cases) |
| R2.3 | `comp:GetToolList(false)` + `GetAttrs().TOOLS_Name/RegID` | fresh comp | MediaIn1, MediaOut1 | exactly those two | — | VERIFIED_BY_READ_VALUE |
| R2.4 | `FindTool`, `GetInputList`, `GetOutputList`, `FindMainInput(1)`, `FindMainOutput(1)` | — | lists | MediaIn1: 116 inputs (incl. FrameRenderScript/EndRenderScript), 1 output; MediaOut1: 18 inputs, main input `Input` | — | VERIFIED_BY_READ_VALUE |
| R2.5 | `tool:GetInput(id)` ×15 | MediaIn1 | values | ClipName "clip-a-1080x1920-30p-6s.mov", ClipTimeStart 0, ClipTimeEnd 179, AudioTrack "Timeline Audio", … (consistent with the 180-frame clip) | — | VERIFIED_BY_READ_VALUE |
| R2.6 | `comp:Lock()`; `comp:AddTool("Background", -32768, -32768)`; `Unlock()`; `SetAttrs({TOOLS_Name="R2Bg"})` | — | new tool | returned tool; tool count 2 → 3; `FindTool("R2Bg")` → RegID Background | count + FindTool | VERIFIED_BY_BEHAVIOR |
| R2.7 | `SetInput("TopLeftRed"/"Green"/"Blue"/"Alpha", 0.25/0.5/0.75/1)` | R2Bg | values stored | before 0/0/0/1 → after 0.25/0.5/0.75/1 | GetInput | VERIFIED_BY_BEHAVIOR (state) |
| R2.8 | `AddTool("Merge")`; `ConnectInput("Background", MediaIn1)`; `ConnectInput("Foreground", R2Bg)`; `MediaOut1:ConnectInput("Input", merge)` | — | wired graph | all true; wiring reads MediaIn1→bg, R2Bg→fg, R2Merge→MediaOut1 | `Input:GetConnectedOutput():GetTool()` | VERIFIED_BY_BEHAVIOR (state) |
| R2.9 | full graph walk (tools × inputs × GetConnectedOutput) | — | adjacency | MediaOut1.Input←R2Merge; R2Merge.Background←MediaIn1, Foreground←R2Bg | — | VERIFIED_BY_READ_VALUE |
| R2.10 | `AddTool("TextPlus")`; `SetInput("StyledText", "R2 TEXT 21.1 FREE")`; `SetInput("Size", 0.12)` | — | Text+ node | RegID TextPlus; text and size read back (not wired into output) | GetInput | VERIFIED_BY_BEHAVIOR (state) |
| R2.11 | `SaveProject`; `item:ExportFusionComp(path, 1)` | — | file | saved; 4495-byte `.comp` containing `R2Bg = Background`, `TopLeftRed = 0.25`, `SourceOp = "R2Bg"/"R2Merge"`, `R2Text = TextPlus`, StyledText value | file contents (outside Lua) | VERIFIED_BY_BEHAVIOR |
| R2.12 | new request: re-acquire `GetFusionCompByIndex(1)`, re-read tools/inputs/wiring | after save | same graph | tools MediaIn1/MediaOut1/R2Bg/R2Merge/R2Text; bg red 0.25; text; MediaOut1←R2Merge | — | VERIFIED_BY_BEHAVIOR (persistence within session; project close/reopen not tested — no project switching allowed) |
| R2.13 | `SetCurrentTimecode("01:00:00:10")`; `Project:ExportCurrentFrameAsStill(path)` (no `Composition:Render`) | playhead inside the comp item | frame = solid Background colour | PNG 1080×1920, every sampled pixel **sRGB(64,128,191)**, stddev 0 = 0.25/0.5/0.75 × 255; page stayed Edit | pixel analysis (ImageMagick) | **VERIFIED_BY_BEHAVIOR (rendered output)** |

**R2 conclusion:** on Free 21.1.0.17, a script inside Resolve can create a composition on a timeline
item, enumerate and inspect tools, create tools (Background, Merge, TextPlus), set and read inputs,
connect nodes, read the graph back, persist it (save + export + re-acquire), and the graph **renders**
into the timeline output. Not tested: modifiers/keyframes, expressions, undo, tool deletion,
LoadSettings/`.setting`, Saver, 3D tools, Text+ visibility in the rendered frame (it was not wired).

### R3 — audio normalization (timeline `r3-audio`, A1 item 1 = clip-a audio)

Fixture measured outside Resolve (ffmpeg ebur128): **mono** AAC 44.1 kHz, integrated −21.8 LUFS, sample
peak −17.7 dBFS; as dual-mono (L=R) −18.8 LUFS.

| ID | Exact call | Pre | Expected | Actual | Read-back | Class |
|---|---|---|---|---|---|---|
| R3.1 | `GetProperties()`, `GetNormalizeAudioModes()` | — | state | AudioVolume 0 (+Pan/Pitch); 14 modes (list §13) | — | VERIFIED_BY_READ_VALUE |
| R3.2 | `NormalizeAudioLevel({item}, {normalizationMode="NoSuchMode"})` | Vol 0 | false, no change | **false**, Vol 0 | GetProperties | VERIFIED_BY_BEHAVIOR (rejection) |
| R3.3 | `NormalizeAudioLevel({item}, {normalizationMode="Sample Peak Program", targetLevel=-3.0, setLevelMode=NORMALIZE_AUDIO_SET_LEVEL_INDEPENDENT})` | Vol 0 | ≈ +14.7 dB (−3 − (−17.7)) | **true; AudioVolume 14.7** | GetProperties | **VERIFIED_BY_BEHAVIOR (state; matches independent measurement)** |
| R3.4 | `NormalizeAudioLevel({item}, {normalizationMode="EBU R128", targetLoudness=-23.0, setLevelMode=INDEPENDENT})` | Vol 14.7 | −1.2 (mono basis) or −4.2 (dual-mono basis) | **true; AudioVolume −4.1** (not cumulative on +14.7) | GetProperties | VERIFIED_BY_BEHAVIOR (state); loudness measured on the **stereo track (dual-mono)**, not the mono source — consistent to 0.1 dB |
| R3.5 | `SaveProject()` then read | Vol −4.1 | persists | saved; −4.1 | GetProperties | VERIFIED_BY_BEHAVIOR |
| R3.6 | fresh request read | — | −4.1 | −4.1 | GetProperties | VERIFIED_BY_BEHAVIOR (persistence within session) |

**R3 conclusion:** `NormalizeAudioLevel` works on Free 21.1.0.17; it writes the result into the item's
`AudioVolume` property (observable, persistent), `setLevelMode` INDEPENDENT recomputes from the source
rather than accumulating, unknown modes are rejected with `false`. **Limitation:** the effect on
rendered audio is NOT_TESTED (requires R4 render authorization); the property is the only read-back.

### Phase-C summary

- **Newly verified (by behaviour):** Fusion composition creation, tool creation (Background, Merge,
  TextPlus), input set/read, node connection, graph read-back, comp persistence/export, rendered effect of
  a scripted graph; NormalizeAudioLevel (two modes, rejection, persistence).
- **Newly confirmed limitations / facts:** Timeline.GetSettings returns project settings unless the
  timeline has custom settings; VI/Dialogue Leveler item properties absent on Free; comp name attribute
  vs item comp-name list mismatch; Fusion `GetAppInfo` metadata stale (Fusion.exe/x64); normalization
  loudness computed on the track's channel layout.
- **New hazards:** none observed.
- **Remaining unknowns:** rendered-audio effect of normalization; Fusion modifiers/keyframes,
  expressions, undo/delete, `.setting` load, Saver; Text+ in rendered output; persistence across project
  close/reopen; all R1/R4/R5 items.

---

## 28. Live results — R2b, R4 (2026-10-01, 13:29–13:35 +0330)

Authorization: R2b + R4 only. Precondition check (R0.1 re-run): 21.1.0.17 Free, `rr-scratch-107`,
page Edit, current timeline `r3-audio`, 3 timelines. One bridge request per case; log
`packages/resolve/capabilities/live/2026-10-01-r2b-r4.jsonl`; probes `packages/resolve/probes/live/r2b_*.lua`,
`r4a_*.lua`, `r4b_frame.lua`. Mutations confined to timelines `r2-fusion` and `r3-audio` in the scratch
project; one render job (created, rendered, deleted). **No crash, no Studio dialog, no unexpected modal.**
Page changed once (Deliver, by a render setter — expected per H13) and was restored to Edit.

### R2b — Fusion continuation (timeline `r2-fusion`, comp on V1 item 1)

| ID | Method(s) and arguments | Return | State before → after | Read-back | Class |
|---|---|---|---|---|---|
| R2b.0 | `SetCurrentTimeline(r2-fusion)` | true | r3-audio → r2-fusion; comp tools MediaIn1, MediaOut1, R2Bg, R2Merge, R2Text | GetCurrentTimeline | VERIFIED_BY_BEHAVIOR |
| R2b.1a | `Lock`; `AddTool("Background", -32768, -32768)`; `Unlock`; `SetAttrs({TOOLS_Name="R2bKey"})` | tool | 5 → 6 tools; TopLeftRed not animated | GetToolList | VERIFIED_BY_BEHAVIOR |
| R2b.1b | `R2bKey:AddModifier("TopLeftRed", "BezierSpline")` | true | TopLeftRed now driven by a BezierSpline | `Input:GetConnectedOutput():GetTool()` RegID = BezierSpline | VERIFIED_BY_BEHAVIOR |
| R2b.1c | `SetInput("TopLeftRed", 0.1, 0)`; `SetInput("TopLeftRed", 0.9, 30)` | nil (no return value) | — | none in this request | UNVERIFIED in isolation (behaviour is established by R2b.1d, which carries the VERIFIED_BY_BEHAVIOR class) |
| R2b.1d | `GetInput("TopLeftRed", t)` for t = 0, 15, 30; `Input:GetKeyFrames()`; `Tool:GetKeyFrames()` | — | values **0.1, 0.5, 0.9** (linear midpoint at 15); `Input:GetKeyFrames()` returned a 2-element table; `Tool:GetKeyFrames()` → {0, 179.9999} (tool range, not keys) | GetInput at time | **VERIFIED_BY_BEHAVIOR** (keyframed animation evaluates) |
| — | side observation | — | the modifier is enumerated by `GetToolList` as tool **`R2bKeyTopLeftRed`** | — | VERIFIED_BY_READ_VALUE |
| R2b.2a | `AddTool("Background")`, name R2bDel | tool | 7 → 8 tools; `FindTool("R2bDel")` ≠ nil | GetToolList | VERIFIED_BY_BEHAVIOR |
| R2b.2b | `R2bDel:Delete()` | nil | 8 → 7 tools; FindTool nil; other tools unchanged | GetToolList | **VERIFIED_BY_BEHAVIOR** |
| R2b.2c | fresh request read | — | R2bDel absent | GetToolList | VERIFIED_BY_BEHAVIOR (persists) |
| R2b.3a | `StartUndo("r2b-undo")`; AddTool Background (R2bUndo); `EndUndo(true)` | — | 7 → 8 tools | GetToolList | VERIFIED_BY_BEHAVIOR |
| R2b.3b | `comp:Undo(1)` | nil | 8 → 7; only R2bUndo removed; R2Bg TopLeftRed still 0.25; other tools unchanged | GetToolList, GetInput | **VERIFIED_BY_BEHAVIOR** (isolated undo event) |
| R2b.4a | new Background R2bSet, `SetInput("TopLeftGreen", 0.6)`, `SaveSettings(<exports>/r2b-fixture.setting)` | true | 348-byte file: `R2bSet = Background { … TopLeftGreen = Input { Value = 0.6, } }` (fixture written by Resolve itself) | file contents (outside Lua) | **VERIFIED_BY_BEHAVIOR** |
| R2b.4b | new Background R2bLoad (TopLeftGreen 0) → `LoadSettings(<fixture>)` | true | TopLeftGreen **0 → 0.6**; tool name stays R2bLoad | GetInput | **VERIFIED_BY_BEHAVIOR** (values loaded onto an existing node; node *creation* from a .setting (`comp:Paste`/`AddSetting`) not tested) |
| R2b.5 | new Merge R2TextMerge: `ConnectInput("Background", R2Merge)`, `ConnectInput("Foreground", R2Text)`; `MediaOut1:ConnectInput("Input", R2TextMerge)`; `R2Text:SetInput("StyledText","R2B TEXT")`, `SetInput("Size",0.2)` | true ×3 | MediaOut1 ← R2TextMerge ← (R2Merge, R2Text) | GetConnectedOutput, GetInput | VERIFIED_BY_BEHAVIOR (graph state); output effect in R4-B |

### R4 — minimal render verification

| ID | Method(s) and arguments | Return | Observation | Independent measurement | Class |
|---|---|---|---|---|---|
| R4-A.0 | `SetCurrentTimeline(r3-audio)` | true | A1 item clip-a, AudioVolume −4.1 (from R3), start 108000 | — | VERIFIED_BY_BEHAVIOR |
| R4-A.1 | `NormalizeAudioLevel({item}, {normalizationMode="Sample Peak Program", targetLevel=-3.0, setLevelMode=INDEPENDENT})` | true | AudioVolume −4.1 → **14.7** | — | VERIFIED_BY_BEHAVIOR (state) |
| R4-A.2 | `SetCurrentRenderFormatAndCodec("mp4", "H264")` | true | mov/H264 → mp4/H264; **page Edit → Deliver** | — | VERIFIED_BY_BEHAVIOR; side effect (H13) |
| R4-A.3 | `DeleteAllRenderJobs`; `SetRenderSettings({SelectAllFrames=false, MarkIn=108000, MarkOut=108089, TargetDir=<fixtures>/renders, CustomName="r4a-audio", ExportVideo=true, ExportAudio=true})`; `AddRenderJob()` | true; job id | job: MP4/H.264, 1080×1920, 30 fps, aac 48 kHz, MarkIn 108000, MarkOut 108089, OutputFilename r4a-audio.mp4, RenderMode "Single clip" | GetRenderJobList | VERIFIED_BY_BEHAVIOR |
| R4-A.4 | `StartRendering({jobId}, false)` | true | in progress | — | UNVERIFIED in isolation (behaviour established by the R4-A file row) |
| R4-A.5 | `GetRenderJobStatus(jobId)`, `IsRenderingInProgress()` (separate request) | — | `{JobStatus="Complete", CompletionPercentage=100, TimeTakenToRenderInMs=1284}`, not in progress | — | VERIFIED_BY_BEHAVIOR |
| R4-A.6 | `DeleteAllRenderJobs()`; `OpenPage("edit")` | true | 0 jobs; page Deliver → Edit | GetRenderJobList, GetCurrentPage | VERIFIED_BY_BEHAVIOR |
| R4-A (file) | — | — | `r4a-audio.mp4`: h264 video 3.000 s + **aac stereo 48 kHz** | ffmpeg ebur128 on rendered audio: **sample peak −3.0 dBFS, I −4.1 LUFS**; same 3 s of source (dual-mono): peak −17.7 dBFS, I −18.8 LUFS → **+14.7 dB**, equal to AudioVolume | **VERIFIED_BY_BEHAVIOR (rendered output)** |
| R4-B | `SetCurrentTimecode("01:00:00:10")`; `Project:ExportCurrentFrameAsStill(<exports>/r4b-frame.png)` on `r2-fusion` (no `Composition:Render`) | true | page stayed Edit | PNG 1080×1920: background sRGB(64,128,191); stddev 13.3 (was 0 in R2.13 without text); 22,242 near-white pixels; **tesseract OCR reads "R2B TEXT"** | **VERIFIED_BY_BEHAVIOR (rendered frame)** |

### Changelog (R2b + R4)

- Fusion: keyframe animation (BezierSpline modifier + timed SetInput), tool deletion, scoped undo,
  `.setting` save and load-onto-node, and Text+ composited into the timeline output are now
  VERIFIED_BY_BEHAVIOR on Free 21.1.0.17.
- Audio: NormalizeAudioLevel's effect is confirmed in **rendered** audio (−3.0 dBFS peak on target).
- Render: the minimal write path (format/codec → settings → job → start → status → delete) produced a
  correct file on Free; GetRenderJobStatus strings were English here; the render-format setter switches
  to the Deliver page (H13 confirmed on Free).
- Registry counts in §6 (195 VERIFIED_BY_BEHAVIOR / 68 VERIFIED_BY_READ_VALUE) are the #107 registry
  baseline and are **unchanged**; §27–§28 live evidence is recorded alongside, not merged into those
  counts (the registry generator has not been re-run).

### Not established in R2b/R4 (still unknown)

- Node creation directly from a `.setting` (`comp:Paste` / `AddSetting`).
- `Input:GetKeyFrames()` return shape (keys vs indices); keyframe deletion/adjustment.
- `StopRendering`, `SetCurrentRenderMode`, render presets, quick export, codecs other than H.264,
  > 3 s / full-timeline renders.
- Text+ / Fusion output in a rendered **video file** (verified via frame export only).
- Persistence of R2b changes across project close/reopen (no project switching allowed).

---

## 29. Consistency audit (documentary only — no Resolve invocation)

Scope: the map at `ca6db47` (static baseline) → `fcb8e05` (R0/R2/R3) → `41b8b10` (R2b/R4) and the
registry snapshot `packages/resolve/capabilities/registry.json` (generated 2026-10-01 10:57, before any
§27–§28 evidence; committed in `bdc5393`). Nothing was sent to Resolve or the bridge; no live test was
run; `packages/resolve` behaviour was not modified. Computation: a read-only overlay of §27–§28 onto
the registry rows (each method counted once, strongest evidence wins).

### 29.1 Data model (what is mutually exclusive and what is not)

| Dimension | Values | Exclusive? |
|---|---|---|
| **Evidence status** (one per method) | VERIFIED_BY_BEHAVIOR · VERIFIED_BY_READ_VALUE · EXECUTED_UNVERIFIABLE · EXECUTED_EMPTY · UNVERIFIED · FAILED · PRESENT_ONLY · NOT_TESTED | yes — sums to the number of unique methods |
| **Deprecated** | README "Deprecated Resolve API Functions" | orthogonal flag |
| **Studio** | documented Studio-only (A) · runtime-observed Studio gate (E) | orthogonal flag; documented ≠ observed |
| **Hazard** | CRASHED · REPRODUCED · QUARANTINED · SIDE_EFFECT | orthogonal flag (a method can be UNVERIFIED *and* CRASHED) |
| **Duplicate** | registry row repeated | data defect, removed before counting |

### 29.2 How the map's counts evolved

| Commit | What changed in the counts | Reason |
|---|---|---|
| `ca6db47` | "VERIFIED_ON_FREE_21.1 263 (195 case-backed; 68 getter-only)", PRESENT_ONLY 120, NOT_TESTED 24, EXECUTED_EMPTY 14, UNVERIFIABLE 6, FAILED 3 | registry snapshot as generated |
| `fcb8e05` | 263 split into **VERIFIED_BY_BEHAVIOR 195** + **VERIFIED_BY_READ_VALUE 68**; UNVERIFIABLE renamed EXECUTED_UNVERIFIABLE; STUDIO_GATED renamed STUDIO_ONLY in the status row | terminology only — same rows, no number changed |
| `41b8b10` | none in §6 | §27–§28 live evidence recorded alongside, deliberately not merged |
| this audit | reconciliation below | duplicate removed; live evidence merged once per method; three missing deprecations recorded |

The historical figures above are kept as written; the reconciled figures below supersede them for use.

### 29.3 Count reconciliation (evidence status, one per unique method)

"Before" = registry snapshot with the duplicate row removed (429 unique: 410 `.pyi` + 19 README-only
deprecated). "After" = Before + §27–§28 live evidence (+ the 11:17:50 project load, logged in
ResolveDebug.txt).

| Category | Before | After | Δ | Rows causing the change |
|---|---|---|---|---|
| VERIFIED_BY_BEHAVIOR | 195 | **206** | +11 | `Timeline.NormalizeAudioLevel` (R3.3/R3.4, R4-A rendered audio); `Project.SetCurrentRenderFormatAndCodec` (R4-A.2); `Project.SetRenderSettings` (R4-A.3); `Project.AddRenderJob` (R4-A.3); `Project.StartRendering` (R4-A file); `Project.GetRenderJobStatus` (R4-A.5); `Project.IsRenderingInProgress` (true during, false after); `Project.DeleteAllRenderJobs` (R4-A.6); `Project.ExportCurrentFrameAsStill` (R2.13, R4-B pixels/OCR); `Resolve.OpenPage` (R4-A.6, read back); `ProjectManager.LoadProject` (11:17:50 load, GetName read back, ResolveDebug "pointer changed") |
| VERIFIED_BY_READ_VALUE | 68 | **69** | +1 | `TimelineItem.GetFusionCompByIndex` (returned the comp used by later verified operations; was EXECUTED_EMPTY) |
| PRESENT_ONLY | 119 | **107** | −12 | the 9 PRESENT_ONLY rows above that became VERIFIED_BY_BEHAVIOR (all except IsRenderingInProgress, GetRenderJobStatus), plus `ProjectManager.SaveProject`, `CreateProject`, `DeleteProject` → UNVERIFIED. Split: 88 `.pyi` + 19 deprecated |
| EXECUTED_EMPTY | 14 | **11** | −3 | `IsRenderingInProgress`, `GetRenderJobStatus` → VERIFIED_BY_BEHAVIOR; `GetFusionCompByIndex` → VERIFIED_BY_READ_VALUE |
| UNVERIFIED | 0 | **3** | +3 | `ProjectManager.SaveProject` (returned true in R2.0/R2.11/R3.5; on-disk effect needs a reopen, not allowed); `ProjectManager.CreateProject` and `ProjectManager.DeleteProject` (executed inside both crashing requests; logs show the effect, the result envelopes were lost) |
| EXECUTED_UNVERIFIABLE | 6 | 6 | 0 | — |
| FAILED | 3 | 3 | 0 | `InsertOFXGeneratorIntoTimeline`, `SetColorOutputCache`, `SetFusionOutputCache` (alternative causes recorded in §22–§23; R1 not run) |
| NOT_TESTED | 24 | 24 | 0 | — |
| **Total unique methods** | **429** | **429** | 0 | |

Methods exercised by live cases whose class did **not** change (already at that level, not
double-counted): `Timeline.DuplicateTimeline`, `TimelineItem.AddFusionComp`, `ExportFusionComp`,
`GetFusionCompCount`, `GetFusionCompNameList`, `Project.SetCurrentTimeline`, `Timeline.SetCurrentTimecode`,
`Timeline.GetNormalizeAudioModes`, the R0 read-only getters.

**Outside the 410-method registry** (no `.pyi` rows exist — Fusion is stubbed): R2/R2b verified the
Fusion object methods AddTool, FindTool, GetToolList, Lock/Unlock, StartUndo/EndUndo/Undo,
Get/SetInput (incl. timed), ConnectInput, AddModifier, Get/SetAttrs, GetInputList/GetOutputList,
FindMainInput/Output, GetConnectedOutput, Delete, SaveSettings, LoadSettings (VERIFIED_BY_BEHAVIOR) and
fusion:GetVersion/GetAppInfo/GetRegList (VERIFIED_BY_READ_VALUE). They are reported in §7, §27, §28 and
are **not** added to the 429.

### 29.4 Orthogonal flags

| Flag | Count | Rows / evidence |
|---|---|---|
| DEPRECATED (in registry) | 19 unique (20 rows before dedupe) | README "Deprecated Resolve API Functions"; all PRESENT_ONLY |
| DEPRECATED (README, **missing from registry**) | 3 | see 29.5 |
| STUDIO — documented (A) | 13 registry rows flagged | ValidateDCTL, EncryptDCTL, GenerateSpeech, MediaPoolItem/Folder TranscribeAudio, MediaPoolItem/Folder AnalyzeForIntellisearch, CreateSubtitlesFromAudio, AnalyzeDolbyVision, Timeline/TimelineItem SetVoiceIsolationState, CreateMagicMask, SmartReframe — all PRESENT_ONLY; **not probed by design** |
| STUDIO — runtime-observed (E) | 0 registry rows | the only observed Studio gate is reading `fusion.UIManager` (Studio limitation modal) — not a `.pyi` method; QUARANTINED; distinct from an ordinary API failure |
| CRASHED · REPRODUCED · QUARANTINED | 1 registry row (`ProjectManager.DeleteProject`) as the crash point of sequence H2 (CreateProject → LoadProject(back) → DeleteProject in one request, SIGSEGV 2/2) | unchanged by the later safe batches; still QUARANTINED |
| QUARANTINED (non-registry) | UIManager (H1); `fusion:Execute` resident loops (H3); `Composition:Render` from a script (H4, community); ArchiveProject with media (H6, community) | unchanged |
| SIDE_EFFECT: page switch | `Project.SetCurrentRenderFormatAndCodec` (Edit → Deliver, R4-A.2; restored by `OpenPage("edit")`, R4-A.6) | reclassified from "hazard" — no crash, no modal, reversible |

### 29.5 Registry defects (identified; registry file not regenerated in this audit)

| Defect | Exact row(s) | Current state | Correction | Source |
|---|---|---|---|---|
| Duplicate row | `MediaStorage.AddItemsToMediaPool` ×2, both PRESENT_ONLY, deprecated | README lists two calling forms (`item1, item2, …` and `[items…]`) and `scripts/registry.ts` adds one row per README line | keep one row; counted once above | README "Deprecated Resolve API Functions" → MediaStorage |
| Missing deprecation | `ProjectManager.GetProjectsInCurrentFolder` | absent | add as deprecated, NOT_TESTED (presence never probed) | README → ProjectManager block |
| Missing deprecation | `ProjectManager.GetFoldersInCurrentFolder` | absent | same | README → ProjectManager block |
| **Missing deprecation (newly found)** | `Project.GetRenderJobs` | absent | same | README → Project block |
| Cause | `readmeSection()` in `scripts/inventory.ts` requires a return token without spaces (`\S+`); these three return `{project names...}`, `{folder names...}`, `{render jobs...}` | — | fix the pattern, regenerate (code change deferred: this audit is documentary) | — |
| Schema | the registry has no `UNVERIFIED`, `CRASHED`, `STUDIO`-observed, or `SIDE_EFFECT` values; hazards live only in `notes`; live (§27–§28) evidence is not ingested | — | model in 29.1; implement when the registry is next regenerated | — |
| Earlier report error | the WIP/prior-art reports said "two missing deprecations" | undercount | three | this audit |

With the three missing deprecations added (all NOT_TESTED), the unique-method total would be **432**
(410 `.pyi` + 22 README deprecated).

### 29.6 Live-evidence classification check

Every row in §27 and §28 now carries exactly one explicit class (or, where a single case established
two facts, one class per fact). Corrected in this audit: R2.2 (method presence is PRESENT_ONLY, not
VERIFIED_BY_READ_VALUE), R2b.1c and R4-A.4 (UNVERIFIED in isolation; their behaviour is carried by the
following verification row). No class was raised on the strength of a method's presence or a `true`
return value alone.

### 29.7 Unchanged by this audit

- R1 **NOT RUN**. R5 **NOT RUN**.
- Hazards H1–H12, H14–H16 unchanged; H2 remains CRASHED · REPRODUCED · QUARANTINED; H13 relabelled
  SIDE_EFFECT (29.4).
- No new hazard was created.

### Audit changelog

- Added §29 (data model, count history, reconciliation 429 → 429 with per-row deltas, orthogonal
  flags, registry defects incl. a third missing deprecation `Project.GetRenderJobs`).
- H13 reclassified as SIDE_EFFECT: page switch.
- Explicit single classes for R2.2, R2b.1c, R4-A.4.
