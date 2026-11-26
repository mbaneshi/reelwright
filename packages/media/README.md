# @reelwright/media — the shared media contract

Decision D1 (ledger d-006, issue #137): every media producer in mytodo — Blender templates today,
ffmpeg-only operations and any Resolve interface later — meets one contract. It was lifted from
the Blender work (#111, #117), where it was proven, and it is proven runtime-neutral by an
ffmpeg-only producer in `media.test.ts` that meets it without Blender.

## What a producer must guarantee

1. **Data in, never code.** It takes schema-validated parameters. Input files are declared
   (`InputSpec`: `png`, or `video` with trim fields), checked with `checkInputFile` (allowed
   roots; `trusted` only for paths resolved from `content_assets`, never model input), and the
   runtime only ever sees a copy prepared into the job (`prepareVideo`: exact frames, BT.709).
2. **Identity.** `key = mediaKey({...})` over everything that changes the output: recipe name and
   version, source hashes, validated params with input paths removed, input bytes (`hashFile`)
   and resolved trims, runtime version, pipeline settings. Same key ⇒ same files, same row.
3. **One directory per identity, run through `contentAddressedJob`.** Cache hits are re-validated,
   not trusted; concurrent identical requests share one run; a `.lock` guards other processes;
   `result.json` is only ever complete; `failure.json` records the last failure.
4. **Validated on disk.** Outputs are checked with `validateOutputs` against `OutputExpect`s
   (exists and decodes, size, alpha, frames and fps, full decode, background colour within a
   tolerance or a transparent corner; for audio, sample rate, channels, duration and a full
   decode) before success is reported.
5. **Outcome.** `MediaSuccess` — `template`, `template_version`, `key`, `cached`, `dir`,
   `outputs[]` (role, path, mime, codec, size, fps, frames, duration, alpha, bytes), `runtime`
   ("blender 5.2.2 LTS", "ffmpeg 9.0.2"), `params`, `inputs` (sha256, source, trim), `info`,
   `checks`, `timings` — or `MediaFailure` — `stage`, `error`, `retryable`, `key`, `dir`,
   `log_tail`. It never throws. Common stages: `validate_params`, `prepare_inputs`, `setup`,
   `crashed`, `timeout`, `encode`, `validate_output`, `record`; a producer may add its own.
6. **Conformance.** Its tests run `conformance(outcome)` on real outcomes, successes and
   failures; it must return `[]`.
7. **Provenance.** The eve tool records a success with `apps/agent/adapters/media-assets.ts`
   (`finishMedia(outcome, assetType, parents)`): one `content_assets` row per identity and asset
   type, `payload.status` (D2), `payload.parents` (D3), `payload.runtime`.

## Producers

| Producer | Where | Asset type |
|---|---|---|
| Blender templates (`title_card`, `device_mockup`) | `packages/blender` | `blender_render` |
| Carousels (EN + FA slides, LinkedIn PDF, sheet, captions) | `packages/carousel` | — (eve tool: follow-up) |
| AI images and speech over the AvalAI API, normalize to 1080×1920 | `packages/generate` | `generated_image`, `generated_speech` |
| FilmCraft finishing: clips + ripple trims + Lumetri grades → H.264 + OTIO for Resolve (#362) | `packages/filmcraft` | `finished_edit` |
| PhotoCraft polish: a still → one platform's exact size (ffmpeg cover crop) + a reviewed grade (#364) | `packages/photocraft` | `polished_image` |
| ffmpeg colour clip (test only — evidence, not a capability) | `packages/media/media.test.ts` | — |

Resolve (D4: human finishing seat, not an automated producer for now) would join by wrapping its
Lua bridge calls in `contentAddressedJob`, describing its render with `OutputExpect`s and
reporting its own stages (e.g. `bridge`, `render`) as `MediaFailure`s.
