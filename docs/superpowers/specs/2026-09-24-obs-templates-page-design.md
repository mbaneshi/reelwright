# OBS Templates page — launchable scene/source presets — design

Status: brainstormed and resolved in conversation + [discussion #65](https://github.com/mbaneshi/mytodo/discussions/65),
2026-09-24. Tracking issue: #64. Reopens one deliberate non-goal from the original OBS control
design (`docs/superpowers/specs/2026-09-23-obs-control-chat-tools-design.md`): "any UI-driven
scene/source control" was chat-only by design in v1. This spec is the principled reopening of
that boundary, not a scope-creep regression — see §2 there for the original reasoning, and §2
below for why it's being revisited now.

## Context

The existing OBS chat tools (#56/#59, all merged) work, but repeatable multi-step launches —
"switch to this scene, show these sources, hide those, start recording" — are tedious to type
into chat every time. The user wants named, one-click presets ("templates") shown as cards on a
dedicated page, each bundling a scene selection + per-source visibility + optional
auto-start-recording.

## Goals

- A `/content/templates` page listing templates as cards. A click-toggled **Details** button
  reveals more of a card's configuration; its **Launch** button runs the full sequence against a
  real, running OBS instance; an explicit **Edit** button opens the CRUD form to
  create/edit/delete templates. (Revised after build — see *Card* under Design.)
- Reachable from the Home page (an "OBS Templates" link on the Content row) and the sidebar (an
  "OBS Templates" sub-entry under Content). Neither was in the original plan's tasks; both were
  added during the build after dogfooding.
- Launching a template is deterministic and instant — no LLM/chat round-trip.
- The existing five OBS chat tools keep working identically after this change; nothing here
  should regress #56/#59.

## Non-goals (deferred, not forgotten)

- Streaming support (`auto_start_recording`'s streaming sibling) — no `StartStream` tool exists
  today and nothing here needs it yet. Add only when actually needed.
- Any change to `obs-recording-watcher.ts` or how OBS's own scenes/sources are authored inside
  OBS itself — this only adds a way to *apply* a saved combination of existing scene/source
  state, not to build scenes.
- Multi-user / shared templates — single personal org, same `PERSONAL_ORG_ID` pattern as the
  rest of the app.

## Design

### 1. `packages/obs` — shared OBS client package

New workspace package, matching `packages/db`'s existing shape. Moves
`apps/agent/agent/lib/obs-client.ts`'s `withObs` helper here unchanged, plus new typed action
functions built on top of it:

```ts
export async function listScenes(): Promise<{ currentScene: string; scenes: string[] }>
export async function switchScene(sceneName: string): Promise<void>
export async function listSources(): Promise<{ sceneName: string; sources: { name: string; visible: boolean }[] }>
export async function setSourceVisibility(sceneName: string, sourceName: string, visible: boolean): Promise<void>
export async function startRecording(): Promise<void>
export async function stopRecording(): Promise<{ outputPath?: string }>
```

`setSourceVisibility` is new capability — it doesn't exist in any form today. It wraps OBS
WebSocket v5's `SetSceneItemEnabled`, which needs `sceneItemId`, not `sourceName`. Internally:
call `GetSceneItemList` for the given scene, find the matching `sourceName`, extract its
`sceneItemId`, then call `SetSceneItemEnabled`. Resolved fresh on every call — never cache or
store the id, since it can go stale if the scene is reconfigured inside OBS between calls.

The five existing eve tools (`obs_start_recording.ts`, etc.) become thin wrappers calling into
`packages/obs` instead of duplicating `withObs` + raw OBS calls inline. Behavior is unchanged;
this is a pure refactor, verified by re-running the same manual chat-tool verification used for
#56/#59 afterward.

### 2. Data model — `content.obs_templates`

```sql
create table content.obs_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  name text not null,
  description text,
  target_scene text not null,
  source_overrides jsonb not null default '[]', -- [{ "sourceName": string, "visible": boolean }]
  auto_start_recording boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

Lives in the `content` schema, next to `content.content_assets` — same domain. Drizzle schema
+ migration added under `packages/db`, following that package's existing per-domain file
layout.

### 3. Launch execution — `apps/web` server actions, not chat

New file `apps/web/src/app/[domain]/[[...rest]]/templates/template-actions.ts` (or wherever the
page ends up living exactly — confirmed in the implementation plan):

```ts
"use server";
export async function launchTemplate(templateId: string) {
  const template = await db.select()...; // fetch by id
  await switchScene(template.targetScene);
  for (const { sourceName, visible } of template.sourceOverrides) {
    await setSourceVisibility(template.targetScene, sourceName, visible);
  }
  if (template.autoStartRecording) await startRecording();
}
```

Calls `packages/obs` directly — no `eve invoke`, no HTTP hop to the agent process. This keeps
the button's behavior deterministic and independent of whether the eve agent happens to be
running. CRUD actions (`createTemplate`, `updateTemplate`, `deleteTemplate`, `listTemplates`)
are plain Drizzle queries against `content.obs_templates`, no OBS involved.

### 4. UI

- **Component additions**: shadcn `dialog`, `form`, `switch`, `tabs` (installed via
  `npx shadcn add ...` as needed) on top of the existing `badge, button, card, input, label,
  select`. Base UI stays the headless primitive layer underneath (already the shadcn default as
  of July 2026 — no change needed there).
- **Card**: built on the existing shadcn `Card`. Default view: name, target scene, **Launch** and
  **Edit** buttons. A click-toggled **Details** button swaps in the description, source-override
  count and auto-start-recording flag.
  *Revised during the build (PR #70):* the original design was a hover-triggered CSS 3D flip with
  the Edit affordance on the back face and a click-anywhere-on-card-to-edit. In use, moving the
  pointer toward the Launch button on the front face flipped the card away before the click
  landed, so launches missed. Explicit buttons replaced both the flip and the card-wide click.
- **CRUD form**: pulled from Origin UI's form patterns, wired to `react-hook-form` + `zod`
  through shadcn's `Form`/`FormField` primitives (the standard pairing, confirmed still current
  as of the June 2026 shadcn docs). Scene and source pickers are populated live via
  `packages/obs`'s `listScenes`/`listSources` — never hand-typed scene/source names, to avoid
  drift from what OBS actually has configured.
- **Launch feedback**: a Magic UI-sourced micro-animation (e.g. a brief shimmer/pulse on the
  card) on successful launch — polish only, not load-bearing; skip if it adds meaningful
  implementation time.
- Ad hoc pulls from 21st.dev as needed for anything the above doesn't cover, installed the
  normal shadcn-registry way (`npx shadcn add <21st-url>`).

### 5. Error handling

- `launchTemplate` failing partway through (e.g. scene switched but a source-visibility call
  fails) surfaces the underlying OBS error to the card's UI state (a toast or inline error) —
  no automatic rollback of already-applied steps; OBS itself has no transaction concept here,
  and partial application (scene changed, one source not toggled) is still useful information,
  not a broken state worth hiding.
- Same "OBS isn't running or not reachable" message from `withObs` surfaces here as it does in
  chat.

### 6. Testing

Same posture as the original OBS spec: this is real hardware I/O, not meaningfully
unit-testable without mocking the OBS WebSocket connection. Manual verification against a real
running OBS instance:

- Create a template, confirm it launches correctly (scene switches, sources toggle, recording
  starts if configured)
- Edit and delete a template, confirm the CRUD form and list update correctly
- Re-verify the five existing chat tools still work identically after the `packages/obs`
  extraction (regression check for #56/#59)

## Open risks (accepted, not blocking)

- Concurrent launches (clicking two templates' launch buttons near-simultaneously) aren't
  specifically guarded against — `withObs` opens a fresh connection per call, so OBS WebSocket
  itself serializes the effect, but the UI doesn't lock a card mid-launch. Acceptable for a
  single-user local tool; add a pending-state lock later if it's ever actually hit.
- Same shared-password/rotation risk noted in the original OBS spec applies unchanged here.
