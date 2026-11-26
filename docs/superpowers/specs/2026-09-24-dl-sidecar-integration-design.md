# DL Sidecar integration — design

Issue: #71 · Status: proposed · Date: 2026-09-24

## What DL Sidecar is (context for a cold reader)

DL Sidecar is a separate, already-working local tool in `~/dl`: a Rust daemon that listens on
`http://127.0.0.1:17651/api/v1` and does "best-effort universal downloading". Given any URL it
*discovers* what can be downloaded there — video qualities, audio, subtitles/transcripts,
images, documents, streams — by combining yt-dlp, gallery-dl, HTML inspection and stream
manifest parsing, then *downloads* the chosen resource with the right engine (yt-dlp, aria2c,
ffmpeg, plain HTTP). It can also download just a time range of a video (a clip) and save a
transcript as clean text. Files land in `~/Downloads/DL Sidecar/<Videos|Audio|Transcripts|…>`.
It ships with a Chrome side-panel extension and a `dl` CLI; its API is documented in
`~/dl/docs/api.md`.

It already solves the hard part (sites change constantly; the daemon absorbs that). mytodo
should *use* it, not re-implement any of it — ledger **d-005** (reuse estate tools as eve
tools) and **d-003** (thin wrappers, not new clients of third-party services).

## Goal

From mytodo chat: "download this", "just 10:00–12:00 of it", "give me the transcript" — and
every download (whether started from chat, the `dl` CLI, or the browser extension) is
recorded in mytodo as a content asset, so it's visible to the rest of the content pipeline.

## Design

Same three-part shape as the OBS integration (#57/#59), deliberately:

```text
eve chat ──▶ tools/dl_*.ts ──▶ @reelwright/dl ──HTTP──▶ DL Sidecar daemon ──▶ files on disk
                                                        │ SSE /events
watchers/dl-watcher.ts ◀────────────────────────────────┘
        └─▶ content.content_assets (asset_type 'dl_download')
```

### 1. `packages/dl` — `@reelwright/dl`

A thin client, one file (`client.ts`), like `@reelwright/obs`:

| Setting | Source |
|---|---|
| Base URL | `DL_SIDECAR_URL`, default `http://127.0.0.1:17651/api/v1` |
| Token | `DL_SIDECAR_TOKEN`, else read at call time from `~/Library/Application Support/DL Sidecar/token` (the daemon writes it `0600` on first run). Read per call, so a daemon reinstall that rotates the token never needs a mytodo restart. |

Server-side `fetch` sends no `Origin` header, so the daemon treats mytodo like its own CLI
(token-authenticated; no browser restrictions apply).

Functions: `inspect(url)`, `download({url, resourceId?, audioOnly?, clip?})`,
`listJobs(activeOnly?)`, `waitForJob(id, timeoutMs)`, `transcript({url, language?})`, and
`streamEvents(onEvent, signal)` for the watcher.

Pure, unit-tested helpers (no I/O): `pickAudio`, `pickTranscript` (language match → creator
track before auto-generated → first), `summarizeResources` (compact, chat-sized listing),
`parseTimestamp` ("10:00" / "1:02:03" / "90"), `chatError` (maps unreachable / 401 / API
error bodies to one actionable sentence).

Errors are written for the chat reader, matching the OBS convention:
- daemon unreachable → "DL Sidecar isn't running — start it with `dl service start`."
- 401 → "DL Sidecar rejected the token — run `dl service restart`, or set DL_SIDECAR_TOKEN."
- API errors → the daemon's own `message` (+ `hint`), which are already user-facing.

### 2. eve tools (one file each, `apps/agent/agent/tools/`)

| Tool | Input | Returns |
|---|---|---|
| `dl_inspect` | `url` | title + a short list: id, kind, label, size, duration — enough to pick from |
| `dl_download` | `url`, optional `resource_id` (from `dl_inspect`), `audio_only`, `start`/`end` (clip) | job id, file name, destination folder; does **not** wait (downloads can take minutes) |
| `dl_jobs` | optional `active_only` | recent jobs with status, progress %, speed, output path, error |
| `dl_transcript` | `url`, optional `language` | the transcript **text** (clean prose, from the daemon's `.txt`) + the `.txt`/`.srt` paths; waits up to 90 s since transcripts are tiny |

`dl_transcript` returning text is the high-value piece: the agent (and `ask_claude_code`)
can summarise, quote or mine a talk without anyone opening a file.

Resource selection stays the daemon's job: a bare `dl_download {url}` posts `{url}` and the
daemon inspects and picks the best resource itself (the same path as `dl URL`).

### 3. `apps/agent/watchers/dl-watcher.ts`

Standalone Bun process (RFC #37's shape — event subscriptions don't fit eve's call-and-return
tools), like `obs-recording-watcher.ts`:

- Subscribes to `GET /events` (SSE, bearer token), reconnecting with backoff.
- On `job_completed`: inserts one `content.content_assets` row, `asset_type = 'dl_download'`,
  `payload = { jobId, url, title, filename, path, kind, engine, bytes, discoveryId, completedAt }`.
- On every (re)connect: backfills from `GET /jobs?status=completed`, skipping job ids already
  recorded (`payload->>'jobId'`), so nothing is lost while the watcher was down. The backfill
  starts only **after** the event stream is open, so a job finishing between the two can't fall
  through the gap.
- Idempotent by `jobId`; failures are logged, never fatal. All writes (backfill and live events)
  run through one serial queue, because the check-then-insert dedupe isn't atomic and there is no
  unique constraint on `payload->>'jobId'` (no new schema).

No new schema: `content_assets` is the generic asset bucket (architecture principles:
discriminator + `jsonb payload`, promote to typed tables only under query pressure).

### 4. Routing — `agent/instructions.md`

Add rules before the `ask_claude_code` fallback: download/save/clip a URL → `dl_download`;
"what can I download" → `dl_inspect`; transcript/subtitles/captions → `dl_transcript`;
download status → `dl_jobs`. (Also fixes the gap that the OBS tools were never added here.)

## Alternatives considered

- **Shelling out to the `dl` CLI** — simpler in theory, but the CLI output is for humans and
  the HTTP API already returns structured JSON with actionable errors. The API is the
  contract; the CLI is one of its clients.
- **Porting yt-dlp logic into mytodo / calling yt-dlp directly** — rejected by d-005/d-003,
  and it would duplicate DL Sidecar's discovery (SSRF guard, format selection, clip cutting,
  transcript cleanup).
- **A `downloads` Postgres schema** — premature; `content_assets` fits until there are real
  queries a jsonb payload can't serve.
- **Recording assets from `dl_download` itself** — misses downloads started from the browser
  extension and the CLI, and would have to block until completion. The watcher sees all of
  them.

## Out of scope (v1)

A Downloads view in the Content page (a `describeDownload` next to `describeRecording`),
thumbnails for downloaded videos, feeding downloads into the video-production slice (#28),
reconciling `~/media-download`'s Instagram archive.

## Testing

- `bun test packages/dl` — pure helpers (selection, timestamps, error mapping, summaries).
- Manual, through chat against the real daemon (hardware-style I/O, like OBS): inspect,
  download, clip, transcript, jobs; start a download from the browser extension and confirm a
  `dl_download` row appears.
- `pnpm typecheck` in `apps/agent`.
