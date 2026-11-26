# Blender in mytodo — architecture proposal (issue #111)

Status: **slice 1 implemented** in this PR; everything marked *next* is proposal.

## Where it plugs in — no new pattern

Per the [architecture principles](2026-09-14-architecture-principles.md), a capability is a file,
not a change to routing:

| Layer | What Blender adds | Precedent |
|---|---|---|
| package | `packages/blender` (`@reelwright/blender`): `client.ts` (spawn, cache, ffmpeg handoff), `py/` (runner, shared scene lib, Persian text), `templates/<name>.py` + `templates/<name>.ts` | `@reelwright/obs`, `@reelwright/dl` |
| eve | one tool file per template: `agent/tools/render_title_card.ts`, plus one routing line in `instructions.md` | `obs_*.ts`, `dl_*.ts` |
| DB | renders are `content.content_assets` rows, `asset_type = 'blender_render'` — **no new table** | `obs_recording`, `dl_download`, `generated_image` |

A new template = a `.py` scene builder + a `.ts` Zod schema + (optionally) a tool file. Nothing
else changes. One tool per template, not a generic `blender_render(template, params)`, because the
router is a small local model: a specific tool with a specific schema is something it can route to
reliably.

## The capability rule

**A new Blender capability must add at least one genuinely new input, visual primitive, or
transformation. Adding add-ons alone is not a capability.** So far:

| Capability | New input | New primitive | New transformation |
|---|---|---|---|
| `title_card` (#111) | structured text (+ PNG logo) | shaped 2D/3D Persian type | text → animated card |
| `device_mockup` (#117) | a video asset, by path / asset id / "latest" | procedural devices (phone, laptop, browser) | recording → trimmed → 3D composition with camera move |
| next: infographic (#118) | data rows | Geometry Nodes charts | data → visualisation |

A template declares its input files (`export const inputs` in its `.ts`); the client validates,
trims/copies and hashes them, and Blender only ever sees the job's copy. Files outside the input
roots are accepted only when the caller vouches for that exact file — the eve tools do that for
paths they resolved from `content_assets` rows the system itself wrote (an OBS recording in OBS's
own folder), never for a path the model typed.

## A. Blender is responsible for
Deterministic visual synthesis: laying out and animating text, shapes, images and video textures in
2D/3D; camera; brand-exact colour; rendering a lossless master (ProRes 4444, alpha when asked) and a
poster still.

## B. Blender is not responsible for
Deciding what to say (copy is generated upstream), cutting footage, captions from transcripts,
audio, final encoding for platforms (ffmpeg), editing (Kdenlive / Resolve), storing assets
(`content_assets`), and generating imagery a model does better.

## C. Claude/agent ↔ Blender
The agent sends **data, never code**: a tool call whose params are validated by the template's Zod
schema. `client.ts` writes `job.json` and runs
`sandbox-exec (deny network) blender -b --factory-startup --offline-mode --python-exit-code 1
--python py/runner.py -- job.json`. The runner prints one `__MYTODO_BLENDER_RESULT__{json}` line
(the same marker pattern Blender's own MCP uses for its CLI tools). Interactive template
*authoring* may use the official Blender Lab MCP with a human watching — never the production path.

## D. Blender ↔ asset/provenance
The output directory is content-addressed: `<data dir>/renders/blender/<template>/<key>/` (D5; `~/Movies/mytodo-renders` before #139) where
`key = sha256(template + shared py sources, params, blender path)`. Same request → cache hit, no
re-render. The tool records one `content_assets` row per key (deduplicated), payload:
`template, key, params, poster, master, mp4, blender, renderSeconds, lines`. *Next:* a
`parents: [asset_id…]` field when a template consumes another asset (a screen recording, a
generated image), giving the asset graph without a new store.

## E. ↔ FFmpeg
Blender writes the ProRes master; `client.ts` runs ffmpeg for the H.264 deliverable
(`-crf 16 -pix_fmt yuv420p +faststart`). Overlays stay ProRes 4444 for `overlay` compositing.

## F/G. ↔ Kdenlive / DaVinci
File handoff only: the ProRes 4444 master drops onto a timeline. No scripting coupling (Resolve
21.1 Free scripting crashed twice in #107). Import of ProRes 4444 alpha into both editors is
UNVERIFIED — check the first time it's used.

## H. ↔ Computer-Use generated assets
`generated_image` rows (chatgpt-images adapter) become *inputs*: a template takes an image path and
places it on a plane. Web generators stay opportunistic; nothing in a template depends on one being
available.

## I. Persistent state
None beyond the render directory and the `content_assets` row. One-time machine setup
(`just blender-setup`): shaping libs installed for Blender's bundled Python 3.13 and static
Vazirmatn weights, under `~/.cache/mytodo-blender`.

## J. Security model
Threat: Blender executes Python with full user rights; an MCP `execute_blender_code` hands that to
a model. Mitigations, in order of strength:
1. **Production runs only repo-reviewed template code**; the model supplies schema-validated data.
2. Network denied with `sandbox-exec`; `--factory-startup` (no user add-ons/startup scripts);
   `--offline-mode`; auto-exec of .blend scripts stays off (default).
3. Hard timeout (SIGKILL, default 10 min); one process per render, so a crash is contained.
4. Writes land in the job's own directory (cwd). *Next:* tighten the sandbox profile to
   `deny file-write*` outside the render root and the cache.
5. MCP authoring sessions are interactive and supervised; for unsupervised code generation use a
   separate macOS user or VM (Blender Lab's own advice).

## K. Testing
`bun test` in `packages/blender`: schema, job key, result parsing, and a real headless preview
render (skipped when Blender isn't installed) asserting wrap, logical order, the ۀ fix, an exact
brand pixel, and the cache hit. Visual quality is checked by looking at the poster — *next:* make
that a vision-QA step.

## L. Slices
1. **Title card** — built (see [first vertical slice](2026-10-01-blender-first-vertical-slice.md)).
2. **Device mockup of a screencast** — video-on-3D-surface proven headless.
3. **HarfBuzz text engine** — drop-in replacement for `fa_text.visual`; unlocks harakat, kerning,
   weights, per-letter animation.
4. **Data-viz template** via Geometry Nodes (borrow Formula-to-Nodes' compiler).
5. **Vision QA gate** — render a contact sheet, have the agent compare it with the params.
