# DL Sidecar integration — implementation plan

Design: `docs/superpowers/specs/2026-09-24-dl-sidecar-integration-design.md` · Issue: #71

Prerequisites (verified 2026-09-24): DL Sidecar daemon running on `127.0.0.1:17651`
(`dl doctor` all green); token at `~/Library/Application Support/DL Sidecar/token`.
API reference: `~/dl/docs/api.md`.

## Task 1 — `packages/dl` client (TDD for the pure parts)

1. `packages/dl/package.json` — `@reelwright/dl`, `exports: { ".": "./client.ts" }`, no deps
   (uses global `fetch`, `node:fs`, `node:os`, `node:path`).
2. `client.test.ts` first (`bun:test`): `parseTimestamp`, `pickAudio`, `pickTranscript`
   (language match, creator track before auto, fallback), `summarizeResources` (compact
   lines, sizes, durations), `chatError` (unreachable / 401 / API body / unknown).
3. `client.ts`: config (`DL_SIDECAR_URL`, token from env or file per call), `api()` fetch
   wrapper → `chatError`, then `inspect`, `download`, `listJobs`, `waitForJob`, `transcript`,
   `streamEvents` (fetch-based SSE parser; `EventSource` can't send headers).
4. `bun test packages/dl` green.

## Task 2 — eve tools

`apps/agent/agent/tools/dl_inspect.ts`, `dl_download.ts`, `dl_jobs.ts`, `dl_transcript.ts` —
`defineTool` + zod input schemas + `label.start`, calling `@reelwright/dl`. Add
`"@reelwright/dl": "workspace:^"` to `apps/agent/package.json`; `pnpm install`;
`pnpm typecheck` in `apps/agent`.

## Task 3 — watcher

`apps/agent/watchers/dl-watcher.ts` (Bun): backfill completed jobs not yet recorded, then
stream `/events`; on `job_completed` insert `content_assets` (`asset_type 'dl_download'`),
dedupe by `payload.jobId`; reconnect with capped backoff. Add a `dl-watcher` recipe to
`justfile` (`cd apps/agent && bun run watchers/dl-watcher.ts`).

## Task 4 — routing

`apps/agent/agent/instructions.md`: rules for the four dl tools (and the OBS tools, which
were never routed), keeping `ask_claude_code` as the fallback.

## Task 5 — verification (manual, real I/O)

Through chat with `just start` running: `dl_inspect` a YouTube URL; `dl_download` it
audio-only; `dl_download` a 20-second clip; `dl_transcript` returns text; `dl_jobs` shows
them. Run the watcher; start a download from the Chrome extension; confirm a
`content.content_assets` row with `asset_type = 'dl_download'` appears (psql).
