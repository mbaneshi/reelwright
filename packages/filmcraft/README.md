# @reelwright/filmcraft — the FilmCraft finishing producer (#362)

[FilmCraft](https://github.com/storytold/filmcraft) is an open-source Premiere Pro clone in Rust,
evaluated in spike #358 ([record](../../docs/sessions/2026-10-06-storytold-spike/README.md), RFC
[#359](https://github.com/mbaneshi/mytodo/discussions/359) Q1-B). This package runs it headless as a
d-006 media producer. It sits **next to** Resolve, which stays the human finishing seat (d-009):
everything it makes also comes out as OTIO that Resolve can open.

```
clips (media + in/out) + steps ──Zod──▶ prepareVideo per clip (exact frames, BT.709)
   ──▶ input.otio + job.jsonl (written by this package, never by the model)
   ──▶ ONE `filmcraft-cli run job.jsonl` ──▶ video.mp4 + timeline.otio ──▶ validated on disk
```

eve tool: `finish_edit` (`apps/agent/agent/tools/finish_edit.ts`). Asset type `finished_edit`, with
each source asset as a parent.

## Steps (the allow-list)

| `op` | Fields | FilmCraft commands |
|---|---|---|
| `trim` | `clip` (index), `edge` `in`\|`out`, `frames` to remove | `timeline.trim` ripple (`deltaFrames` + for in, − for out) |
| `grade` | `clip`, any of `exposure` (−5..5), `contrast`, `highlights`, `shadows`, `temperature`, `tint`, `vibrance` (−100..100), `saturation` (0..200, 100 = unchanged) | `effects.apply lumetri` + `effects.setParam` |

## Why it's built this way

- **One run per job, no `.fcproj`.** The job imports, edits and exports in one `filmcraft-cli run`,
  so there's no project state to keep or reload. FilmCraft 0.2.1 builds before upstream `ff8aa87`
  also couldn't reopen a project saved after an OTIO import (NaN motion anchor, #365). That's fixed
  upstream, and the local build is at `771b614`, so a later multi-run design is possible.
- **Clip ids by probing.** FilmCraft numbers clips at import. A short probe run (import → inspect)
  reads the ids. The same OTIO always gets the same ids.
- **Sequence size is set explicitly.** An OTIO import makes a 1920×1080 sequence whatever the media,
  so the job sends `sequence.settings` with the clips' prepared size. Clips of different sizes are
  refused, because FilmCraft's scaling behaviour hasn't been verified.
- **Prepared inputs only.** FilmCraft decodes untagged media with a different matrix (25 dB vs
  35.6 dB in the spike). `prepareVideo` gives it BT.709-tagged copies.
- **Identity includes the binary.** `runtime = "filmcraft-cli <ver> (bin <sha256[:12]>)"` is in the
  key. Upstream moves hourly, so a rebuilt binary is a new identity. The output is byte-identical
  across runs for the same binary.

## Setup

The binary is `MYTODO_FILMCRAFT_BIN`, defaulting to `~/cod/ship/filmcraft/target/release/filmcraft-cli`.
It is never looked up on `PATH`. It is third-party code, so the owner builds it:
`cd ~/cod/ship/filmcraft && git checkout <sha> && cargo build --release -p filmcraft-cli`.
Renders go to `<data dir>/renders/filmcraft/<key>/` (`MYTODO_FILMCRAFT_DIR`). Inputs must be under
`MYTODO_FILMCRAFT_INPUT_ROOTS` (default `<data dir>:~/Movies`) or be trusted paths from
`content_assets`.

## Limits (v1)

- **Picture only**: `prepareVideo` drops audio, and FilmCraft writes a silent AAC track.
- 30 fps, H.264 delivery only (FilmCraft has no HEVC/AV1 export), up to 24 clips of 120 s each.
- No transitions, titles or markers yet. Add them as new allow-listed ops with tests.

## Tests

`bun test` covers the schema, OTIO and script building (no binary needed). The render tests skip
without the binary: frame-exact output, grade on the right clip, cache hit, and a forced re-run
that is byte-identical. The agent's `test/filmcraft_tools.test.ts` checks the eve tool against a
test DB.
