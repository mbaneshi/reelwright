# @reelwright/session

Recording sessions (#190). **One session = one issue = one folder.** No issue, no session: every
command that creates or adopts a session refuses to run without an issue number that exists on GitHub,
the same rule `scripts/new-issue` applies to worktrees.

Media lives in `<data dir>/sessions/<YYYY-MM-DD>-<slug>/` (`MYTODO_DATA_ROOT`, d-010). The
record of the session (what was done, measurements, decisions) goes to `docs/sessions/<id>/` in git.

## Commands

| Command | What it does |
|---|---|
| `just session new <issue#[,issue#]> <slug> [--date YYYY-MM-DD] [--no-obs]` | Creates the layout below and a README that links the issue(s). Points OBS's record directory **and** every Source Record (camera ISO) filter at `1-raw/`, printing the old values. If OBS is closed it warns and keeps going. |
| `just session obs <id>` | Resumes a session: points OBS at its `1-raw/` again. |
| `just session adopt <id> <issue#[,issue#]> [--note "…"]` | Writes a README for a folder made before the routine. Lists what's in it and moves nothing. Never overwrites a README. |
| `just session close [id]` | Writes `assets.json` (every file: path, bytes, sha256; skips dotfiles and `3-resolve/`). Defaults to the latest dated session. |
| `just session list` | Every folder and the issues its README links. |
| `just obs-watcher` | Logs each finished take as a `content_assets` row. A take inside a session folder gets `payload.session = <id>`. Needs OBS open. |

`OBS_WS_PASSWORD` comes from `apps/agent/.env`.

## Layout (d-010 + the 2026-10-05 amendment)

```
<id>/
  README.md                 issue link(s) + this table
  0-prep/research/          claims.md: claim → primary source → verdict
  0-prep/script/            spoken script (FA), packaging; owner approves
  0-prep/refs/pinterest/    mood references, never in the final cut
  0-prep/generated/google-vids/
  0-prep/generated/avalai/  packages/generate outputs
  1-raw/                    OBS main take + camera ISO + chapter files
  2-post/                   transcript, normalized audio, cut lists
  2-blender/                .blend + title cards
  3-resolve/                Resolve cache/proxies (deletable) + .drp backup at close
  4-exports/                finished videos per platform
  assets.json               written by `just session close`
```

## Traps

- **OBS saves filter settings only when it quits cleanly.** The record directory is written to the
  profile right away; the Source Record path is not. Force-quitting OBS loses the new ISO path
  (see the `obs-force-quit` memory). Quit OBS normally.
- **The record directory belongs to the current profile.** The routine records on `screen-16x9`;
  if another profile is active, `new`/`obs` warn. Switch the profile in OBS, then run `just session obs <id>`.
- Still to come (#380): the web Start-session button, eve `session:<id>`, launching OBS/Resolve,
  the watcher under launchd.
