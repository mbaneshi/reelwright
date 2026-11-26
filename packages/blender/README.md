# @reelwright/blender

One producer of the shared media contract — [`@reelwright/media`](../media/README.md) (D1, #137):
the outcome types, identity, job runner, input preparation and output validation live there;
this package keeps templates, Blender discovery, the sandbox and the runner protocol.

Headless Blender as a deterministic template renderer (issue #111). Design and research:
`docs/superpowers/specs/2026-10-01-blender-*.md`.

```
eve sends DATA → Zod schema → trusted template (.py) → sandboxed `blender -b` → validated media
→ content_assets row (asset_type 'blender_render') → downstream (ffmpeg / Kdenlive / Resolve)
```

The agent never sends code. A template is `templates/<name>.py` (builds the scene) +
`templates/<name>.ts` (exports `schema`, a numeric `version`, and optionally `inputs` — the files
it takes: `{ kind: "png" }` or `{ kind: "video", trimStart, trimEnd, maxSeconds }`).

| Template | eve tool | Input | Output |
|---|---|---|---|
| `title_card` | `render_title_card` | text (+ optional PNG logo) | animated title card / overlay |
| `device_mockup` | `render_device_mockup` | a screen recording: path, `content_assets` id, or `"latest"` OBS recording; trim ≤ 20 s | recording on a procedural phone / laptop / browser with a camera move |
| `loop` | — (experiment, #282) | six Latin labels; colours from brand tokens v3 | 8 s animated loop diagram (THINK → TASK → ACT/OBSERVE → REPEAT → DONE); verdict in `docs/sessions/2026-10-06-blender-loop/` |

Video inputs are probed, trimmed with ffmpeg to the exact frame count at 30 fps (long side ≤
1920, no audio, BT.709 H.264), and hashed (file bytes + resolved trim) into the identity. Input
files must live under `MYTODO_BLENDER_INPUT_ROOTS` (default: the media root <data dir>, the render root, ~/mbaneshi-assets,
~/Pictures, ~/Movies) unless the caller passes them as `trustedInputs` — the eve tools do that only
for files resolved from `content_assets`. Test-only templates live in
`test-fixtures/` and are never reachable by the agent.

## Setup (once per machine)

Prerequisites, not installed for you: Blender 5.2 LTS (`brew install --cask blender`, or set
`BLENDER_BIN`), `uv`, `ffmpeg`/`ffprobe`, and the Vazirmatn variable font in `~/Library/Fonts`.

```sh
just blender-setup                 # install what's missing, then verify
scripts/blender-setup --check      # verify only; exit 1 with the reason
```

It writes only to `~/.cache/mytodo-blender` (`MYTODO_BLENDER_CACHE`): `pydeps/` (arabic-reshaper,
python-bidi, fonttools — for *Blender's* Python 3.13, never the system one), `fonts/`
(static Vazirmatn 400/800; Blender ignores variable-font axes) and `setup.json`. The check
imports the libraries inside Blender and shapes a Persian word. Rerunning is a no-op when
everything is correct.

## Contracts

`renderTemplate(name, params, { preview?, force?, timeoutMs? })` never throws.

**Success** — `{ ok: true, template, template_version, key, cached, dir, outputs[], blender,
params, inputs, info, checks[], timings }`. Each output: `role` (`deliverable` H.264 mp4 /
`master` ProRes 4444 .mov / `poster` PNG), `path`, `mime`, `codec`, `width`, `height`, `alpha`,
`fps`, `frames`, `duration_s`, `bytes`. Outputs are validated on disk (ffprobe, full decode,
dimensions, frame count, alpha, brand-colour pixel) before success is reported.

**Failure** — `{ ok: false, template, stage, error, retryable, key?, dir?, log_tail? }`, stage
one of `validate_params`, `prepare_inputs`, `setup`, `load_template`, `build`, `validate_scene`, `render_still`,
`render_video`, `crashed`, `timeout`, `encode`, `validate_output` (+ `record` from the eve tool).
A failed job leaves `failure.json` and `blender.log` in its directory and no partial media.

## Identity and cache

`key = sha256(canonical JSON of { template, template version, sha256 of the template .py and
the shared Python, validated params (logo path excluded), sha256 of each input file's bytes,
preview flag, Blender version, pipeline version, colour contract, fps })`. Output lives in
`<data dir>/renders/blender/<template>/<key>/` (`MYTODO_RENDER_DIR`, default under `MYTODO_DATA_ROOT`). A repeat request whose files
still validate is a cache hit: Blender doesn't start, and the eve tool returns the existing
`content_assets` row instead of inserting one. Damaged or missing files → rendered again.
Each row carries `payload.status` (D2, #138): renders made in test mode (`MYTODO_ASSET_STATUS=test` —
evals, tests) are `test`, and a real request for the same identity promotes the row to `ok`.
Concurrent identical requests share one render (in-process) or get a `setup` failure telling
them to retry (another process holds `.lock`).

Renders are deterministic: the same job twice gives byte-identical poster, ProRes master and
H.264 deliverable (tested).

## Colour

Every job carries `COLOR` (client.ts): display sRGB, view transform **Standard**, look None,
exposure 0, gamma 1, no curve mapping, **dither 0**. The runner applies it and fails
(`validate_scene`) if a template changed it. Hex colours are converted to scene-linear before
reaching Blender. Result: poster and master are bit-exact; the 8-bit 4:2:0 deliverable is
tagged BT.709 and within ±1 code value per Y′CbCr channel (a few RGB units on dark colours).

## Security boundary — best effort, stated precisely

Blender runs template Python with full user rights; the protection is:
- **Only repo templates run.** The agent sends schema-validated data. Input files (a logo) must
  be PNGs under `MYTODO_BLENDER_INPUT_ROOTS` and are copied into the job.
- **`sandbox-exec`** (deprecated by Apple, still enforced on Darwin 25): no network; no reads
  under `$HOME` except the cache, this package and the job directory; no writes except the job
  directory, `/private/var/folders` (Metal caches) and `/dev`. Paths outside `$HOME` stay
  readable.
- **Scrubbed environment:** Blender sees only PATH/HOME/TMPDIR/LANG — no DATABASE_URL or tokens.
- **Hard timeout** kills the whole process group (default 10 min).
All of the above is verified by tests (`sandbox`, `timeout`). It is not a VM: a malicious
template committed to the repo could still read system files outside `$HOME` or burn CPU.
