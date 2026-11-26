# mytodo — Media Capability & Infrastructure Reconciliation

Date 2026-10-01 · mapped against `dev` @ `cab36d2` (+ PR #129) · the mapping was read-only; the owner's decisions are recorded in §9 and locked in `ledger.jsonl` (d-006…d-010; d-011 proposed).

Sources: the repo on `dev` (incl. merged #116 Blender, #130 Resolve, #131 environment audit, #134/#135
session records), the open PR #129, open issues, live `content_assets` (SELECT only), and two
independent read-only investigations (Resolve track; shared layer and other producers).

Evidence labels: **PROVEN** = a real artifact or a passing test exists · **PROBED** = executed in a
discovery harness, not usable through mytodo · **PROPOSED** = written down only · **NOT FOUND**.

The three words used throughout:
- **Capability** — what mytodo can do ("present a screen recording in a device mockup").
- **Mechanism** — how it's done today (ffmpeg trim + Blender + procedural geometry). Replaceable.
- **Interface** — how eve reaches it (`render_device_mockup(schema)`). The durable contract.

---

## 1. Capability map

| Capability | Mechanism | Interface (eve) | Status |
|---|---|---|---|
| Animated title card / overlay, Persian + English | Blender `title_card` template, pre-shaped text | `render_title_card` | **PROVEN** — real renders, router eval, merged #116 |
| Device mockup of a screen recording | ffmpeg trim + Blender `device_mockup` | `render_device_mockup` | **PROVEN on branch** — real OBS recording, PR #129 not merged |
| Video trim (exact frames) | ffmpeg inside `@reelwright/blender` client | none on its own (inside the mockup) | **PROVEN** (as part of #129) |
| H.264 deliverable from a master | ffmpeg (BT.709 tagged) inside `@reelwright/blender` | none on its own | **PROVEN** |
| Screen recording | OBS via obs-websocket | `obs_*` tools + recording watcher | **PROVEN** (12 rows) |
| Download / clip / audio-only / transcript | DL Sidecar daemon | `dl_*` tools + dl watcher | **PROVEN** (27 rows; transcripts on disk only) |
| AI image generation | ChatGPT web via Playwright | none (CLI adapter) | **PROPOSED in practice** — code exists, 0 rows, never run end to end (#112) |
| Fusion composition (nodes, inputs, keyframes, `.setting`) | Resolve Free Lua via mailbox bridge | none | **PROBED** — rendered output measured; no mytodo interface (#107) |
| Loudness normalisation | Resolve `NormalizeAudioLevel` | none | **PROBED** (−3.0 dBFS measured) |
| Loudness normalisation | ffmpeg two-pass `loudnorm` (−16 LUFS) | none (estate script `reel.sh`) | **PROVEN outside mytodo** |
| Timeline assembly / interchange (EDL, OTIO, FCPXML, AAF) | Resolve Lua | none | **PROBED** (method level) |
| Render from a Resolve timeline | Resolve Lua | none | **PROBED** (3 s H.264) |
| Transcription | whisper.cpp | none | **PROVEN outside mytodo** (mbaneshi-assets stage 02) |
| Caption burn-in (Persian) | Chrome caption PNGs + ffmpeg overlay | none | **PROVEN outside mytodo** (stage 10 script) |
| Carousel / poster images | headless Chrome + magick; `~/bin/poster-build.ts` | none | **PROVEN** (committed `out/jpg`), disk only |
| Posting-kit assembly | `build-kit.sh` | none | **PROVEN**, disk only |
| Structured data → animated infographic | — | — | **NOT FOUND** (#118 proposed) |
| Asset query / listing for the agent | — | — | **NOT FOUND** — no eve tool reads assets |
| Generator contract across web/API generators | — | — | **PROPOSED** (#113) |
| End-to-end short (script → publish-ready file) | — | — | **PROPOSED** (#115) |

Reading: only **two capabilities are reachable by eve and leave provenance** (title card on `dev`,
device mockup on #129), plus the capture/download capabilities. Resolve's proven surface is real
but sits behind a discovery harness, not behind an interface.

---

## 2. Contract map

| Contract | Blender (`@reelwright/blender` + tools) | Resolve (`packages/resolve`) | Other producers (OBS, DL, ChatGPT) | Shared? | Class |
|---|---|---|---|---|---|
| Input | Zod schema per template; declared input files (PNG, video + trim) | Lua function signatures; no schema | Zod on tool input (dl, obs) | no | **RUNTIME-SPECIFIC / PARTIAL** |
| Output | `outputs[]`: role, path, mime, codec, size, fps, frames, duration, alpha | `mutate()` → `{applied, plan, before, after, verified}` (state, not files) | ad hoc per tool | no | **DUPLICATED in spirit, CONFLICTING in shape** |
| Asset identity | sha256 key over template + params + input bytes + runtime version | NOT FOUND | dl: `jobId`; OBS: none | no | **PARTIAL** |
| Provenance | `content_assets` row `blender_render`; `parents` on #129 | NOT FOUND | rows `obs_recording`, `dl_download`, `generated_image` | **yes — `content_assets`** | **EXISTS (thin)** |
| Lineage (derived-from) | `payload.parents` (#129 only) | NOT FOUND | NOT FOUND | no | **PARTIAL / MISSING on dev** (#122) |
| Lifecycle / status | NOT FOUND | NOT FOUND | NOT FOUND (#27 proposes `status`) | — | **MISSING** (#121) |
| Content item link | NOT FOUND | NOT FOUND | NOT FOUND (#27 proposes `content_item_id`) | — | **MISSING** |
| Cache | content-addressed dir + row dedupe by key | NOT FOUND | dl watcher dedupes by jobId | no | **RUNTIME-SPECIFIC** |
| Output validation | ffprobe, full decode, dims, frames, alpha, brand pixel | re-reads in Lua; ffmpeg/OCR checks done by hand in docs | OBS watcher records ffprobe, checks nothing | no | **PARTIAL** |
| Failure | `{ok:false, stage, error, retryable, log_tail}` | `core.call → {ok, error}`; timeouts hint at modals | throw `Error` | no | **CONFLICTING** |
| Runtime invocation | subprocess, sandboxed, headless, timeout | user starts a Lua bridge in the Resolve GUI; one request per case | daemon / websocket / browser | no | **RUNTIME-SPECIFIC (inherently)** |
| Templates / parameters | `templates/<name>.{py,ts}` + version | `fusion_comp.title_over` / `animate` only | — | no | **PARTIAL** |
| Storage location | `~/Movies/mytodo-renders/<template>/<key>/` | `~/Movies/resolve-capability-fixtures/` | `~/obs-recording/…`, DL folder, `~/.mytodo/thumbnails` | no | **DUPLICATED** (+ #27's unused `<data dir>/…`) |
| Versioning | template `version` + source hash + Blender version | build pinned 21.1.0.17; bridge pinned | — | no | **PARTIAL** |
| Session records | `docs/superpowers/specs/2026-10-01-blender-session-{report.md,manifest.json}` | `docs/sessions/2026-10-01-resolve-free-discovery/{README.md,assets.json}` | — | no | **CONFLICTING** — two conventions, same day |
| Media index | `content_assets` | `assets.json` | mbaneshi-assets `manifest/ignored-files.json`; media-eco (#110) | no | **DUPLICATED** — 4–5 indexes |

The one contract that is genuinely shared and works is **`content_assets` as the provenance
bucket**. Every other contract was invented per runtime, which is expected for a first pass, but
three are now in direct conflict: **output shape, failure shape, and where records live**.

---

## 3. Asset / provenance map — traced from real rows

```
OBS (GUI or obs_start_recording)
  └─ file  ~/obs-recording/github/2026-09-19 12-36-51.mov
       └─ content_assets 52fbbcc3…  obs_recording  {path, ffprobe, thumbnailPath}
            └─ (parents) ─ content_assets 4f5daf6f…  blender_render / device_mockup v1
                 inputs.recording {sha256, source, trim_s:[5,12]}
                 outputs: deliverable.mp4 · master.mov · poster.png
                 dir ~/Movies/mytodo-renders/device_mockup/8df94e0cce639eee979b/
```

That chain exists **only because of PR #129**. Everything else breaks it:

| Flow | What's recorded | Gap |
|---|---|---|
| DL download → anything | `dl_download` row; transcripts not recorded | a transcript or clip derived from it has no row |
| Title card | `blender_render` row, no parents | fine — no inputs (logo bytes recorded as input hash) |
| Resolve (Fusion, normalise, render) | nothing | outputs live in `~/Movies/resolve-capability-fixtures/` with an `assets.json`, invisible to mytodo |
| mbaneshi-assets 10-stage Taban pipeline | its own manifest (263 files) | the published clips aren't in `content_assets`; no lineage between stages |
| Captions, carousels, posting kits | nothing (disk / git) | the actual published artifacts have no provenance row |
| ChatGPT images | would be `generated_image` | 0 rows ever |
| Tests and evals | real rows (several `blender_render` rows came from evals) | nothing marks test data |

**Does the existing model express the graph we need?** Mostly yes, with three facts: the jsonb
`payload` can carry `parents` (proven on #129) and `inputs` with hashes; it **cannot yet** say
whether a row is test/superseded/defective (no status) or which content item it belongs to (no
link), and the web UI can only display `obs_recording` rows (its detail view mis-renders every
other type). No schema change is forced by the evidence yet; a **convention** is (keys every
producer writes: `parents`, `inputs`, `outputs`, `generator`, `status`).

---

## 4. Runtime boundary map

Who does each operation today, and where two or more overlap. Overlaps are flagged, not decided.

| Operation | Today (proven) | Also possible / probed | Overlap? |
|---|---|---|---|
| Intent, routing, orchestration | eve (gemma router + `ask_claude_code`) | — | no |
| Research, script, storyboard | Claude Code via `ask_claude_code` (no structured artifact) | — | no — but no artifact contract |
| Asset acquisition | DL Sidecar, OBS | ChatGPT web (unrun) | no |
| Asset generation (images/video/music) | — | ChatGPT/Suno adapters (#112–#114) | no |
| Trim / cut | ffmpeg (Blender client), DL clip | Resolve timeline, auto-editor | **yes** |
| Titles / text on video | Blender (Persian 3D), Chrome PNG + ffmpeg overlay | Resolve Fusion Text+ (probed, still frame only) | **yes — three mechanisms** |
| 3D / procedural composition | Blender | Resolve Fusion 3D (unprobed) | low |
| Compositing / overlay | ffmpeg overlay, Blender, Kdenlive melt | Resolve Fusion Merge (probed) | **yes** |
| Editing / timeline | none in mytodo | Resolve (probed), Kdenlive/melt, OTIO interchange | open — no owner |
| Audio loudness | ffmpeg loudnorm (estate) | Resolve NormalizeAudioLevel (probed) | **yes** |
| Captions | whisper.cpp + Chrome PNG burn-in (estate) | Resolve `.srt` placement (probed); transcription Studio-only | partial |
| Colour / grade | none | Resolve CDL (unverified, B2) | open |
| Encoding / delivery | ffmpeg (Blender client) | Blender's own FFmpeg output, Resolve render | **yes** |
| QA / validation | `@reelwright/blender` validateOutputs | Resolve docs did ffmpeg/OCR checks by hand | partial |
| Publication | posting kits, Telegram `outbox` (estate) | — | no — and not in mytodo |

Pattern: **deterministic transforms already gravitate to ffmpeg; synthesis to Blender; Resolve
is the only candidate owner of editorial timeline and Fusion, but has no interface yet.** Every
overlap above is between a proven mechanism and a probed one, never between two proven
interfaces — so nothing is duplicated *at the interface level* yet. That window is the reason to
decide now.

---

## 5. Missing capability map

```
mytodo need                                    today
─────────────────────────────────────────────  ──────────────────────────────────────────────
procedural 3D / motion graphics               Blender ✅ (title card; device mockup on #129)
screencast presentation                        Blender ✅ (#129)
structured data → visualisation                missing (#118)
editorial timeline assembly                    missing in mytodo; Resolve probed; melt/OTIO possible
audio loudness / cleanup                       estate scripts + Resolve probed; no interface
captions (Persian, burned or soft)             estate scripts; no interface
deterministic Persian text beyond titles       pre-shaping ✅; HarfBuzz prototype (#119)
AI generation (image / video / music)          adapters unrun; contract proposed (#113)
asset query for the agent                      missing — eve can't ask "what do I have?"
asset lineage / lifecycle / content item link  parents on #129; status + item link missing (#121, #122, #27)
QA as a shared step                            Blender-only
publication                                    outside mytodo (kits, outbox)
end-to-end short                               not attempted (#115)
```

---

## 6. Proposed mytodo-level rule (promoted from the Blender work)

> **A new capability must introduce a new input, visual primitive, transformation, or meaningful
> production operation.** A new runtime, add-on, template variant or MCP wrapper is not progress
> by itself.

And the corollary from this map: **a capability isn't done until it has an interface eve can
call and leaves a `content_assets` row** — otherwise it's a probe, however well verified.

---

## 7. Unresolved architectural questions

1. **Shared media contract or per-runtime contracts?** Blender's output/failure/identity shapes
   are the only complete ones. Lift them into a runtime-neutral contract (and make Resolve and
   ffmpeg-only operations speak it), or let each runtime keep its own?
2. **What does `content_assets` promise?** A log of everything produced, or the record of
   production assets (with test/superseded/defective excluded or marked)?
3. **Lineage keys:** adopt `payload.parents` (as on #129) as the convention for every producer
   now, or wait for #122 to decide a column?
4. **Media roots:** one root (and its layout) or several by producer? Today: `mytodo-renders`,
   `resolve-capability-fixtures`, `obs-recording`, DL's folder, `mbaneshi-assets`, `~/.mytodo/thumbnails`;
   #27's `<data dir>/…` is unused.
5. **Session/experiment records:** one convention (`docs/sessions/<id>/` + `assets.json` vs
   `docs/superpowers/specs/…-session-report.md` + manifest) — the two tracks diverged on the same day.
6. **Editorial ownership:** is the timeline (assembly, audio, captions, grade) Resolve's — given
   the GUI-started bridge, two crashes, and Free-edition limits — or a headless mechanism
   (OTIO/melt/ffmpeg) with Resolve as the human finishing seat?
7. **Where do the estate pipelines join?** The mbaneshi-assets 10-stage pipeline and the posting
   kits produce the real published media but write nothing to `content_assets`.
8. **Agent visibility:** should eve be able to query assets (a read tool), so "latest", "the
   Taban clip", "yesterday's render" resolve without hard-coding?

---

## 8. Decision points (as put to the owner)

D1 media contract scope · D2 `content_assets` semantics · D3 lineage convention · D4 editorial
owner · D5 one media root and one record convention · D6 estate integration. Options and
tradeoffs are summarised in §9's "rejected" column.

## 9. Decisions (2026-10-01)

| # | Decision | Rejected | Ledger | Work |
|---|---|---|---|---|
| D1 | **One shared media contract**, lifted from the Blender shapes (schema input + declared input files, `outputs[]`, content-addressed identity, `{ok:false, stage, …}` failures, on-disk validation, one `content_assets` row per identity). Resolve and ffmpeg-only operations adopt it. | a contract per runtime | d-006 locked | #137 |
| D2 | **`content_assets` is the production record**: `payload.status` = `ok` / `test` / `superseded` / `defective`; evals and tests write `test`. | append-only log filtered at read time | d-007 locked | #138 (subsumes #121) |
| D3 | **`payload.parents`** is the lineage convention now; migrate to a column later under #122. | wait for a column | d-008 locked | PR #129 writes it; #122 |
| D4 | **Headless tools (ffmpeg / OTIO / melt) own editing**; Resolve is the human finishing seat, fed by OTIO/EDL import (verified both ways on Free). B1–B4 stay paused; revisit only if #115 hits something headless tools can't do. | Resolve behind an eve interface; defer | d-009 locked | none now; #107, #120 noted |
| D5 | **One record format** `docs/sessions/<id>/README.md + assets.json`; **one media root** = #27's `<data dir>/` (no new root). Resolve's session record and fixtures, and the Blender renders and session record, migrate to it. | keep both conventions; `~/Movies/mytodo-renders` as root | d-010 locked | #139 |
| D6 | Record external pipeline outputs (Taban clips, captions, kits) in `content_assets` — **after D2 lands**. | keep separate manifests | d-011 proposed | #140 |

PR #129 is consistent with D1 and D3 and proceeds to review and merge.

Consequences worth stating: until #139 lands, new renders still go to `~/Movies/mytodo-renders`
(the current `MYTODO_RENDER_DIR` default) and the Blender session record stays where #134 put
it; #139 moves both. Until #138 lands, readers can't tell test rows from production ones.
