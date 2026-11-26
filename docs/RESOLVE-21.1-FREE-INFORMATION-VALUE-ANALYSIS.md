# DaVinci Resolve 21.1.0.17 Free — Information-Value Analysis of Remaining Unknowns

Date: 2026-10-01 · Issue #107 · Baseline: **`7b3f0b9`** (frozen) on `feat/107-resolve-capabilities`.
Type: **static analysis only.** Resolve and the bridge were not invoked, no live test was run, and no
code was changed. The only checks performed were read-only inspections of files already on disk
(artifacts written by earlier runs, the static ResolveFX ID list).

Question answered: *which remaining unknowns would materially change our understanding of the Free
21.1 capability surface, and what is the smallest safe experiment for each?* Not: *which tests have
not been run.*

---

## 1. Executive summary

- **40 unknowns** analysed (§3–§4).
- **4 materially change the map** and have a small, safe experiment → proposed next batch (§10):
  1. persistence across a **user-performed** project close/reopen, verified read-only (settles
     SaveProject on disk, Fusion-comp persistence and normalization persistence in one check);
  2. **pixel verification of write-only colour operations** (SetCDL, SetNodeEnabled) using the
     already-verified frame-export path — turns the colour surface from "write and hope" into verified
     or not;
  3. **node creation from a `.setting`** (`comp:AddSetting`) — decides whether stored multi-node graphs
     can be instantiated programmatically;
  4. **OFX/ResolveFX generator by registry ID** (R1.3, reshaped) — decides whether the ResolveFX surface
     is reachable from the API on Free at all.
- **R1 as a batch is not justified.** Only one of its three items (OFX) carries boundary information;
  the transition-handle re-test confirms a variant of an already-verified call; the FCPXML 1.10
  inner-file import is a format variant already measured by the community.
- **R5 as a batch is not justified.** The verified interchange surface (6 formats exported and
  re-imported) already supports the capability claim. At most two cases are new *kinds* of exchange
  (EDL+CDL grade export, AAF import into an existing timeline); they are deferred, not batched.
- **Some unknowns are already settled statically** by files written during the crash-#2 request:
  `ExportProject` (a valid `.drp`), `ExportLayoutPreset`, `ExportKeyboardPreset`,
  `ExportUserPreferencesPreset`, `ExportRenderPreset` (§4, §7). These are flagged for reclassification
  review; the frozen counts are **not** changed here.
- **Left untested by decision:** project deletion/creation/archive, Studio-gated paths, Saver, 3D tools,
  > UHD limits, Quick Export, exhaustive codec/mode/preset matrices.

## 2. Current frozen baseline (`7b3f0b9`)

**Resolve API evidence registry** — 429 unique methods, one status each (map §29.3):

| Status | Count |
|---|---|
| VERIFIED_BY_BEHAVIOR | 206 |
| VERIFIED_BY_READ_VALUE | 69 |
| PRESENT_ONLY | 107 |
| EXECUTED_EMPTY | 11 |
| UNVERIFIED | 3 |
| EXECUTED_UNVERIFIABLE | 6 |
| FAILED | 3 |
| NOT_TESTED | 24 |

Plus 3 README deprecations missing from the registry (`ProjectManager.GetProjectsInCurrentFolder`,
`ProjectManager.GetFoldersInCurrentFolder`, `Project.GetRenderJobs`) — no evidence; NOT_TESTED if a
432-row inventory is used.

**Orthogonal flags:** 19 (+3) deprecated · 13 documented Studio-only, none probed · runtime Studio gate
observed only for `fusion.UIManager` (not a registry method) · 1 CRASHED · REPRODUCED · QUARANTINED
(`DeleteProject`, sequence H2) · SIDE_EFFECT: page switch (`SetCurrentRenderFormatAndCodec`).

**Fusion object model** — separate inventory (map §7, §27, §28), not counted in the 429.

**Established (not reopened here):** everything listed as verified in map §21, §27, §28 — including
Fusion create/inspect/set/connect/keyframe/delete/undo/.setting save+load-onto-node/Text+ in an exported
frame, NormalizeAudioLevel through to rendered audio, one complete render path, six interchange formats,
the H2 crash, the UIManager gate, the page-switch side effect.

## 3. Inventory of meaningful unknowns

| # | Area | Unknown | Source in map |
|---|---|---|---|
| U1 | Fusion | node creation from a `.setting` (`comp:AddSetting` / `Paste`) | §28 "not established" |
| U2 | Fusion | edit an individual keyframe; `Input:GetKeyFrames` return shape | §28 |
| U3 | Fusion | delete an individual keyframe | §28 |
| U4 | Fusion | modifiers other than BezierSpline | §27 |
| U5 | Fusion | expressions (`SetExpression`) under the 21.1 sandbox | §7 |
| U6 | Fusion | Saver node | §7 |
| U7 | Fusion | 3D tools | §7 |
| U8 | Fusion | comp persistence across project close/reopen | §27 R2.12 |
| U9 | Fusion | bundled `.setting` **title** templates via `InsertFusionTitleIntoTimeline` | §8 |
| U10 | Fusion | Fusion-category transitions via `AddTransition` | §8, §14 |
| U11 | Render | `StopRendering` | §15 |
| U12 | Render | `SetCurrentRenderMode` | §15 |
| U13 | Render | render presets (Load/Save/Update/Delete) | §15 |
| U14 | Render | Quick Export (`RenderWithQuickExport`) | §15, H16 |
| U15 | Render | codecs other than H.264 | §15 |
| U16 | Render | full-length renders | §28 |
| U17 | Render | Text+ / Fusion output in a rendered **video file** | §28 |
| U18 | Render | how the Free > UHD limit surfaces | §4.2 |
| U19 | Project | SaveProject on-disk persistence | §29 UNVERIFIED |
| U20 | Project | CreateProject | §29 UNVERIFIED |
| U21 | Project | DeleteProject | H2 |
| U22 | Project | Export/ImportProject (`.drp`) | §16 |
| U23 | Project | Archive/RestoreProject | H6 |
| U24 | Interchange | FCPXML 1.10 inner `Info.fcpxml` import (R1.2) | §16 |
| U25 | Interchange | EDL + CDL subtype (grade export) | §16 |
| U26 | Interchange | EDL SDL / missing-clips subtypes | §16 |
| U27 | Interchange | TAB edit index | §16 |
| U28 | Interchange | ALE / ALE+CDL | §16 |
| U29 | Interchange | AAF "existing" subtype | §16 |
| U30 | Interchange | HDR10 / Dolby Vision exports | §16 |
| U31 | Interchange | ADL import | §16 |
| U32 | Interchange | `Timeline.ImportIntoTimeline` (AAF into an existing timeline) | §16 |
| U33 | Interchange | FCPXML 1.8 import | §16 |
| U34 | R1 | `AddTransition` Cross Dissolve with handles (R1.1) | §14, §18 |
| U35 | R1 | OFX/ResolveFX generator insertion (R1.3) | §11 FAILED |
| U36 | Colour | effect of write-only ops: SetCDL, SetNodeEnabled, ResetAllGrades, CopyGrades | §12 EXECUTED_UNVERIFIABLE |
| U37 | Presets | preset Import/Export/Set/Delete cluster (layout, keyboard, user prefs, render, burn-in, project settings) | §19, PRESENT_ONLY |
| U38 | API | 11 EXECUTED_EMPTY getters | §29 |
| U39 | API | 3 missing README deprecations (presence) | §29.5 |
| U40 | API | Colour/Fusion output-cache setters (FAILED) | §12, §14 |

## 4. Information-value table

Risk classes: R0_READ_ONLY · R1_LOW_MUTATION · R2_RENDER · R3_PROJECT_STATE · R4_POTENTIAL_CRASH ·
R5_STUDIO_GATE · R6_BROAD/LOW-VALUE. Risk is assigned from map evidence where it exists (cited).

| Unknown | What it would decide | New vs known surface | Redundant? | Smallest safe experiment | Risk | Info value | Recommendation |
|---|---|---|---|---|---|---|---|
| U1 node from `.setting` | whether stored (multi-node) graphs can be instantiated, not just values loaded onto an existing node | new: creation vs parameter load | no | `comp:AddSetting(<r2b-fixture.setting>)` once in the r2-fusion comp; read GetToolList + the loaded value | R1 | **High** | **TEST_NOW** |
| U2 keyframe edit / GetKeyFrames shape | fine-grained animation editing | variant of verified animation | mostly | set a third key, re-read values | R1 | Low | DEFER_UNLESS_NEEDED |
| U3 keyframe delete | same | variant | yes | — | R1 | Low | DEFER_UNLESS_NEEDED |
| U4 other modifiers | breadth of animation tooling | variant | yes | — | R1 | Low | LEAVE_UNTESTED |
| U5 expressions | dynamic parameter links; whether `os.*` survives inside SimpleExpressions on 21.1 | new mechanism | no | `SetExpression("Size", "0.1 + time/1000")`, read at two times | R1 | Medium | TEST_LATER |
| U6 Saver | file output from inside Fusion | partly new; render path already verified | partly | — | **R5** — manual labels Loader/Saver "Fusion Studio Only" (map §4.2/§7); binary has Studio-popup strings | Low–Medium | LEAVE_UNTESTED |
| U7 3D tools | breadth of the Fusion toolset | variant (same AddTool path verified) | yes | — | R6 | Low | LEAVE_UNTESTED |
| U8 comp persistence across reopen | whether scripted Fusion work survives a session | new: only in-session persistence verified (R2.12) | no | **user** closes and reopens `rr-scratch-107`; automation then reads the r2-fusion graph (read-only) | R0 (automation) / R3 (the reopen, done by the user) | **High** (shared with U19) | **TEST_NOW** (as part of B1) |
| U9 title templates via InsertFusionTitle | whether the 134 bundled title templates are placeable by name | partly known: generator template "Noise Gradient" already verified through the same template mechanism | largely | one `InsertFusionTitleIntoTimeline("Background Reveal")` | R1 | Low–Medium | TEST_LATER |
| U10 Fusion transitions via AddTransition | template transitions from script | variant of AddTransition + template mechanism | partly | — | R1 | Low–Medium | DEFER_UNLESS_NEEDED |
| U11 StopRendering | render cancellation control | control-flow variant of a verified pipeline | partly | start a 10 s render, stop, check status | R2 | Low | DEFER_UNLESS_NEEDED |
| U12 render mode | single vs individual clips | variant | yes | — | R2 | Low | LEAVE_UNTESTED |
| U13 render presets | render by named preset | partly new (preset layering is a known community trap) | partly | Load "YouTube" preset, add job, read job fields (no render) | R1 (no render) | Medium | TEST_LATER |
| U14 Quick Export | distinct API, but a **blocking** synchronous call wrapping the same encoder | wrapper over verified pipeline | yes | — | R2 + bridge-blocking (H16) | Low | LEAVE_UNTESTED |
| U15 other codecs | encoder availability on Free (H.265, ProRes, APV listed) | small: listing already read; encode untested | partly | 1 s H.265 render (combine with U17) | R2 | Medium | TEST_LATER |
| U16 full-length render | scale only | variant | yes | — | R2/R6 | Low | LEAVE_UNTESTED |
| U17 Text+ in a rendered video | whether Fusion output survives the Deliver encode path, not only frame export | modest: frame export uses the same image pipeline; community renders Fusion titles on 21.1 Free (AutoSubs) | largely | 1 s render of r2-fusion; ffmpeg frame + OCR | R2 | Low–Medium | TEST_LATER (pair with U15) |
| U18 > UHD limit surfacing | how a Free limit manifests (False vs modal) | new boundary detail | no | — | **R5** (may raise the limitation modal; H7) | Medium | LEAVE_UNTESTED |
| U19 SaveProject on disk | whether `SaveProject` persists to the database | new | no | covered by B1 (user reopen + read-only check) | R0 / R3 (user) | **High** | **TEST_NOW** (B1) |
| U20 CreateProject | project creation from script | new, but it switches the current project (map §5; community: discards an unsaved current project) | no | — | R3/R4 (part of H2 sequence) | Medium | LEAVE_UNTESTED |
| U21 DeleteProject | — | known: crash path H2 | — | — | R4 (CRASHED · REPRODUCED · QUARANTINED) | — | LEAVE_UNTESTED (quarantined) |
| U22 Export/ImportProject | project archival exchange | **ExportProject already evidenced by artifact**: `rr-scratch-107.drp` (34 KB valid zip: project.xml, MpFolder, SeqContainer, Gallery) written 11:17 inside the crash-#2 request; ImportProject's effect unknown | Export: settled statically | Import would create a project → R3 | R3 | Export: settled; Import: Medium | Export: reclassification review; Import: DEFER_UNLESS_NEEDED |
| U23 Archive/Restore | — | community: ArchiveProject with media SIGSEGV 4/4 (H6) | — | — | R4 | — | LEAVE_UNTESTED |
| U24 FCPXML 1.10 inner import (R1.2) | format variant | variant: 1.9 import verified; community round-trips 1.10 inner file | yes | — | R1 | Low | LEAVE_UNTESTED |
| U25 EDL + CDL | **grade export** to a CDL list — a different data class (colour, not edit) | new kind of exchange | no | one `Export(path, EXPORT_EDL, EXPORT_CDL)` after a SetCDL | R1 | Medium | TEST_LATER (pairs with B2) |
| U26 EDL SDL / missing clips | edit-list variants | variant | yes | — | R1 | Low | LEAVE_UNTESTED |
| U27 TAB | delimiter variant of verified CSV | variant | yes | — | R1 | Low | LEAVE_UNTESTED |
| U28 ALE / ALE+CDL | metadata exchange (Avid) | partly new | partly | — | R1 | Low | DEFER_UNLESS_NEEDED |
| U29 AAF existing | AAF variant | variant | yes | — | R1 | Low | LEAVE_UNTESTED |
| U30 HDR10 / Dolby | HDR metadata export | new, but HDR tooling is documented Studio-only (map §4.2) | — | — | R5 | Low | LEAVE_UNTESTED |
| U31 ADL import | audio decision lists | narrow | partly | — | R1 | Low | LEAVE_UNTESTED |
| U32 ImportIntoTimeline (AAF) | import **into an existing timeline** vs into a new one | new operation | no | export AAF (verified) then `ImportIntoTimeline` into a duplicate timeline; item-count delta | R1 | Medium | TEST_LATER |
| U33 FCPXML 1.8 import | variant | yes | — | — | R1 | Low | LEAVE_UNTESTED |
| U34 AddTransition Cross Dissolve with handles (R1.1) | whether the common transition works, i.e. whether the earlier nil was fixture | AddTransition already VERIFIED_BY_BEHAVIOR (one variant); community explains the nil (zero handles) | largely | timeline from trimmed clips; one AddTransition | R1 | Low–Medium | TEST_LATER |
| U35 OFX generator (R1.3) | whether ResolveFX are reachable through the API on Free at all | **new boundary**; closes a FAILED row; earlier failure used guessed display names | no | `InsertOFXGeneratorIntoTimeline("com.blackmagicdesign.resolvefx.Grid")` (ID present in the binary; Grid not Studio-marked), and the bare name "Grid" if the ID fails — max 2 calls | R1 (choose non-Studio FX only; avoid H7) | **High** | **TEST_NOW** |
| U36 write-only colour ops | whether SetCDL / SetNodeEnabled actually change the image; turns 2–4 UNVERIFIABLE rows into verified or failed | **new**: the frame-export path (verified in R2.13/R4-B) is a verification method not available when these were classified | no | baseline still → `SetCDL({Slope="0.5 0.5 0.5"})` → still → `SetNodeEnabled(1,false)` → still; compare means | R1 | **High** | **TEST_NOW** |
| U37 preset cluster | preset round-trips | **partly settled statically**: `ExportLayoutPreset` (246 KB `.layout`), `ExportKeyboardPreset` (19 KB), `ExportUserPreferencesPreset` (17 KB XML, DbAppVer 21.1.0.0017), `ExportRenderPreset` (wrote a **directory** `rr-probe-render.xml/` containing the XML) — all from crash #2; R0.2 shows the `rr-probe*` presets were deleted, so Save/Delete ran too | partly | — | Load* = changes user env | Export: settled; Load: low | Export: reclassification review; Load*: LEAVE_UNTESTED |
| U38 EXECUTED_EMPTY getters | whether 11 getters return data in a richer fixture | variant | mostly | — | R0 | Low | DEFER_UNLESS_NEEDED |
| U39 3 missing deprecations | registry completeness | trivial | — | read method presence on PM and Project (no call) | R0 | Low (but nearly free) | TEST_NOW only as a rider on B1 (optional) |
| U40 cache setters | whether the false is Free-limited or project-cache-mode dependent | small | — | needs a project setting change (render cache mode) | R1 (global-ish project setting) | Low | DEFER_UNLESS_NEEDED |

Counts by recommendation: **TEST_NOW 5** (U1, U8, U19, U35, U36 — U8 and U19 share one experiment;
U39 optional rider) · TEST_LATER 8 (U5, U9, U13, U15, U17, U25, U32, U34) · DEFER_UNLESS_NEEDED 8
(U2, U3, U10, U11, U22-import, U28, U38, U40) · LEAVE_UNTESTED 18 (U4, U6, U7, U12, U14,
U16, U18, U20, U21, U23, U24, U26, U27, U29, U30, U31, U33, U37-Load*) · U39 optional rider on B1.
(U22-export and U37-export are settled statically.) Total: 5 + 8 + 8 + 18 + 1 = 40.

## 5. R1 analysis

| Item | Original failure (map §6/§18) | Why a corrected fixture might add information | Material? | Risk | Next batch? |
|---|---|---|---|---|---|
| R1.1 AddTransition Cross Dissolve | variants 1–4 returned nil on a timeline built from whole clips (no handles); variant 5 "Dip To Color Dissolve" right-aligned worked | would show whether the nil was the fixture (community: zero handles → None, Studio 21.1.0.14) | **No** — AddTransition is already VERIFIED_BY_BEHAVIOR; the result refines a variant, not the boundary | R1 | **No** (TEST_LATER) |
| R1.2 FCPXML 1.10 import | import of the bundle **directory** returned None | inner-file import would likely succeed (community) | **No** — format variant; 1.9 already round-trips | R1 | **No** (LEAVE_UNTESTED) |
| R1.3 OFX generator | 5 guessed display names returned nil | registry **IDs** are now known statically (`com.blackmagicdesign.resolvefx.Grid`) | **Yes** — decides whether ResolveFX is an API-reachable surface on Free | R1 if a non-Studio FX is used | **Yes** (as B4, reshaped) |

Conclusion: **R1 does not justify running as a batch.** One third of it (R1.3) carries boundary
information and is carried forward in reshaped form.

## 6. R5 analysis

Remaining formats: EDL+CDL, EDL+SDL, EDL missing-clips, TAB, ALE, ALE+CDL, AAF existing, HDR10 A/B,
Dolby Vision 2.9/4.0/5.1, ADL import, `ImportIntoTimeline` (AAF), FCPXML 1.8 import, FCPXML 1.10 inner
import, `.otioz`.

| Kind | Formats | Assessment |
|---|---|---|
| New **kind** of exchange | EDL+CDL (grade data out); `ImportIntoTimeline` (import into an existing timeline) | material; TEST_LATER as independent single cases |
| Variants of verified paths | SDL, missing-clips, TAB, AAF existing, FCPXML 1.8 import, FCPXML 1.10 inner, ALE/ALE+CDL | not material for the capability claim |
| Likely Studio-coupled | HDR10, Dolby Vision | R5 risk, little value on Free |
| Narrow | ADL, `.otioz` (no constant) | low |

The verified surface — EDL, OTIO, FCPXML 1.9, FCP7 XML, AAF, DRT exported **and** re-imported, plus
DRB, DRX, CSV, LUT, `.comp`, SRT placement — already supports the claim *"timeline and asset
interchange works on Free 21.1"*. **R5 should not run as a batch;** if needed, split into the two
material single cases above.

## 7. Project-lifecycle analysis

| Question | Answer |
|---|---|
| Can SaveProject be verified without close/reopen? | **No.** In-session reads cannot distinguish "saved to the database" from "held in memory". Requires a reopen → automation may not switch projects → **user-performed reopen** with a read-only check afterwards (B1). |
| Can CreateProject be tested without DeleteProject? | Technically yes, but CreateProject **switches the current project** (map §5, §14; community: it discards an unsaved current project) and leaves a project behind that only DeleteProject (quarantined) could remove by script. Information value does not justify R3 risk plus permanent residue → **LEAVE_UNTESTED**. |
| Does persistence require reopening? | Yes → B1 (user action). Otherwise deferred. |
| Is project-lifecycle discovery worth its risk? | Only the read-only half (persistence after a user reopen). Create/Delete/Archive/Restore/CloseProject: LEAVE_UNTESTED. |
| Already settled statically | `ExportProject` wrote a valid `.drp` during crash #2 (artifact). Reclassification from PRESENT_ONLY to "behaviour shown by artifact" is a review item — the frozen counts are not changed here. |

DeleteProject remains **CRASHED · REPRODUCED · QUARANTINED**; nothing here proposes retrying it.

## 8. Render-scope analysis

| Claim | Status |
|---|---|
| "Render pipeline works on Free" (settings → job → start → status → file → cleanup) | **established** (R4-A, measured output) |
| "Every render feature works" | not claimed, not needed |

| Candidate | Adds beyond the established claim? | Verdict |
|---|---|---|
| Text+ in a rendered video (U17) | modest — frame export already shows Fusion output in the image pipeline; community shows Fusion titles in 21.1 Free renders | TEST_LATER, only paired with U15 in one 1 s render |
| Another codec (U15) | modest — confirms an encoder beyond H.264 on Free; codec list already read | TEST_LATER (one render covers U15 + U17) |
| Full-length render (U16) | scale only | LEAVE_UNTESTED |
| StopRendering (U11) | a control, not a capability boundary | DEFER_UNLESS_NEEDED |
| Quick Export (U14) | a blocking wrapper over the same encoder (H16) | LEAVE_UNTESTED |
| Render presets (U13) | partly new (preset layering trap) — testable **without rendering** by reading job fields | TEST_LATER |

No render is proposed for the next batch.

## 9. Fusion-scope analysis

Established: the full single-comp lifecycle (create → nodes → inputs → connections → keyframes →
delete → undo → save/load values → Text+ → pixels). The remaining Fusion questions split into:

- **Boundary questions:** U1 (instantiate a graph from a `.setting`) — decides whether stored graphs
  and macros are a programmable asset class; U8 (survives a session) — decides whether scripted Fusion
  work is durable. Both TEST_NOW.
- **Mechanism questions:** U5 (expressions under the sandbox) — TEST_LATER.
- **Breadth questions:** U2, U3, U4, U7, U10 — variants of verified paths; DEFER or LEAVE.
- **Edition-risk questions:** U6 (Saver, "Fusion Studio Only" label) — LEAVE_UNTESTED.

## 10. Proposed next live batch (for explicit approval — not executed)

Global preconditions: `rr-scratch-107` open, bridge started by the user, one request per case,
breadcrumb log, stop on crash/modal/unexpected state, no project switching **by automation**.

| ID | Unknowns settled | Operation | Verification | Risk |
|---|---|---|---|---|
| **B1** | U8, U19 (+ normalization/settings persistence; optional rider U39) | **user** saves, closes and reopens `rr-scratch-107` and restarts the bridge; automation then runs **read-only** reads: r2-fusion comp tool list and values (R2Bg 0.25/0.5/0.75, R2Text "R2B TEXT", R2bLoad green 0.6), r3-audio AudioVolume (14.7), project settings; optional presence read of the 3 missing deprecations | values equal to pre-close state (§27–§28) | R0 for automation (R3 action performed by the user) |
| **B2** | U36 (SetCDL, SetNodeEnabled; ResetAllGrades if cheap) | duplicate timeline; baseline still; `SetCDL({NodeIndex=1, Slope="0.5 0.5 0.5", …})`; still; `SetNodeEnabled(1,false)`; still — one request each | frame mean ≈ halved after CDL, restored after disabling the node | R1 |
| **B3** | U1 | `comp:AddSetting(<r2b-fixture.setting>)` in the r2-fusion comp | new tool present (name from the file or a suffixed variant) with TopLeftGreen 0.6 | R1 |
| **B4** | U35 (R1.3 reshaped) | `InsertOFXGeneratorIntoTimeline("com.blackmagicdesign.resolvefx.Grid")`; if nil, `("Grid")` — max 2 calls, non-Studio FX only | item count +1 and item name; optional still | R1 |

Four experiments, no render, no project mutation by automation, no Studio paths.

## 11. Explicitly deferred (TEST_LATER / DEFER_UNLESS_NEEDED)

TEST_LATER: U5 expressions · U9 title template by name · U13 render presets (no render) · U15+U17 one
1 s H.265 render of r2-fusion with OCR · U25 EDL+CDL export · U32 ImportIntoTimeline · U34
AddTransition with handles.

DEFER_UNLESS_NEEDED: U2/U3 keyframe edit/delete · U10 Fusion transitions · U11 StopRendering ·
U22 ImportProject · U28 ALE · U38 EXECUTED_EMPTY getters · U40 cache setters.

Reclassification review (static, no test needed): ExportProject, ExportLayoutPreset,
ExportKeyboardPreset, ExportUserPreferencesPreset, ExportRenderPreset — artifacts on disk from the
crash-#2 request; note ExportRenderPreset wrote a **directory** at the given path.

## 12. Explicitly low-value / unnecessary (LEAVE_UNTESTED)

U4 other modifiers · U6 Saver (R5) · U7 3D tools · U12 render mode · U14 Quick Export (blocking) ·
U16 full-length render · U18 > UHD limit (R5) · U20 CreateProject (R3, residue) · U21 DeleteProject
(quarantined) · U23 Archive/Restore (R4) · U24 FCPXML 1.10 inner · U26 EDL SDL/missing · U27 TAB ·
U29 AAF existing · U30 HDR10/Dolby (R5) · U31 ADL · U33 FCPXML 1.8 import · Load* user presets.

---

*Static analysis only. Resolve was not invoked; R1 and R5 were not run; no code behaviour changed.*
