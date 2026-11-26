# OBS control via chat + OS-level "Run OBS" launch button — design

Status: brainstormed and approved in conversation 2026-09-20 → 2026-09-23. Tracking issue:
#56. Sub-project #1 of 4 in the on-demand UI/agent/DB decomposition (the other three: an
on-demand OBS-recordings-ingest button, chat-driven content creation via OpenChatCut, and
a fourth not yet scoped).

## Context

mytodo coordinates this machine's content-production pipeline. Today, controlling OBS
Studio (switching scenes, starting/stopping recording, launching the app) is entirely
manual — the user does it by hand in the OBS UI. The goal is to make the parts that make
sense as chat commands ("switch to scene X") actually chat-driven, and the parts that make
sense as a UI action ("open OBS") a real button, rather than context-switching to another
app.

This resolves two questions left open in `HANDOFF.md`'s RFC #35 write-up:

1. **Is `obs-control-skill` a library to call, or documentation to port?** Confirmed via
   investigation: it's a Claude Code skill — a 27KB markdown guide teaching OBS WebSocket
   v5 request patterns (`~/obs/obs-control-skill/skill.md`), with no executable code of its
   own. "Wrapping" it means porting its documented request shapes into new eve tools, not
   importing/calling into anything.
2. **What eve tool shape fits a WebSocket connection, given eve tools are stateless
   request/response?** OBS WebSocket v5 supports multiple simultaneous client connections
   (confirmed against the protocol, not assumed) — so a tool doesn't need to share the
   existing recording watcher's long-lived connection (`apps/agent/watchers/
   obs-recording-watcher.ts`, which stays a separate always-on process for event
   subscription). Each new tool can simply connect, make one call, and disconnect.

## Goals

- Chat can start/stop OBS recording, list scenes, switch the active scene, and list what's
  in the current scene, by calling new eve tools.
- A UI button launches the OBS Studio application if it isn't already running.

## Non-goals (deferred, not forgotten)

- Source/input manipulation: visibility toggling, mute/volume, filters, transforms.
  `obs-control-skill` documents all of this; none of it is built in v1. Explicit user
  direction: "basic for now, keep it simple."
- Any UI-driven scene/source control. Scene and resource control is chat-only per the
  user's own split between "hit a button" actions (ingest, create, launch OBS) and "chat"
  actions (scene, resource) stated when this was first brainstormed.
- Any change to `obs-recording-watcher.ts` itself, or to how OBS's own scene/source
  architecture is configured. This spec only adds a way to *drive* the existing setup.
- Windows/Linux support for the launch button — `open -a OBS` is macOS-specific, and this
  machine is the only target. Documented as an accepted constraint, not an oversight.

## Design

### 1. Shared OBS connection helper

New file: `apps/agent/agent/lib/obs-client.ts`. Exports one function:

```ts
async function withObs<T>(fn: (obs: OBSWebSocket) => Promise<T>): Promise<T>
```

It connects to `ws://127.0.0.1:4455` using `process.env.OBS_WS_PASSWORD` (same env var the
watcher already reads, already present in `apps/agent/.env`), runs `fn(obs)`, and
disconnects in a `finally` block regardless of success or failure. A connection failure is
caught and re-thrown as a clear, chat-friendly message — `"OBS isn't running or not
reachable — try the Run OBS button first."` — rather than letting a raw WebSocket
connection-refused error surface to the agent/user. Every tool below is a thin wrapper
around one `withObs(...)` call; this is the single place connection lifecycle and error
wording live, so the tool files themselves stay small and near-identical to the existing
`write_task.ts` pattern.

### 2. Five eve tools

Each is its own file under `apps/agent/agent/tools/`, following the exact shape of the
existing `write_task.ts` (`defineTool` from `eve/tools`, a zod `inputSchema`, an async
`execute`):

| File | Input | OBS call | Returns |
|---|---|---|---|
| `obs_start_recording.ts` | none | `StartRecord` | confirmation |
| `obs_stop_recording.ts` | none | `StopRecord` | confirmation (+ output path if OBS returns one) |
| `obs_list_scenes.ts` | none | `GetSceneList` | scene names + which is currently active |
| `obs_switch_scene.ts` | `{ sceneName: string }` | `SetCurrentProgramScene` | confirmation |
| `obs_list_sources.ts` | none | `GetSceneItemList` for the *current* scene | item names + visibility state |

`obs_list_sources` deliberately lists the current scene's items, not OBS's global input
list (`GetInputList`) — "what's visible in the current scene right now" is the answer a
chat user actually wants; the global list is a superset that includes inputs not currently
placed anywhere.

### 3. "Run OBS" launch button

Not an eve tool — this is OS-level, not a WebSocket call, and it's UI-triggered per the
user's own chat/button split. New Next.js API route: `apps/web/app/api/obs/launch/route.ts`
(POST), running `open -a OBS` via Node's `child_process`. This command is idempotent on
macOS: it launches OBS if closed, or simply focuses the existing window if already open —
so no "is it already running" check is needed before calling it. A button somewhere in
`apps/web`'s UI (exact placement TBD in the implementation plan — likely near the existing
content/recordings view) calls this route.

### 4. Error handling

- Chat tools: any OBS connection failure surfaces as the clear message from `withObs`
  above, not a raw stack trace — the agent can relay this directly to the user.
- `obs_switch_scene` with a scene name that doesn't exist: OBS's own `SetCurrentProgramScene`
  call will error; that error is passed through as-is (it already names the invalid scene).
- Launch button: `open -a OBS` failing (e.g. OBS Studio not installed) surfaces as a normal
  API error response; not expected to happen in practice on this machine.

### 5. Testing

This is real hardware I/O against a genuinely running OBS instance — not meaningfully
unit-testable without mocking the OBS WebSocket connection, which isn't worth the
complexity for five thin wrapper tools. Verification is manual, the same way `just
start`/`just end` were verified against the real Docker stack rather than mocks: with OBS
actually open, call each tool via chat and confirm the real effect (scene actually
switches, recording actually starts/stops, listed scenes/sources match what OBS itself
shows), then confirm the launch button actually opens OBS when it's closed.

## Open risks (accepted, not blocking)

- macOS-only launch mechanism — acceptable, single-machine tool.
- If OBS's WebSocket server is disabled or its password rotated (flagged as a real,
  already-materialized secret exposure risk in an unrelated conversation, 2026-09-22) and
  not updated in `apps/agent/.env`, every chat tool fails with the same "not reachable"
  message — indistinguishable from OBS simply not being open. Acceptable for v1; not worth
  building a separate "wrong password" diagnostic for a single-user local tool.
