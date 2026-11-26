# OBS Control via Chat + Run OBS Launch Button Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let mytodo's chat control OBS Studio (start/stop recording, list/switch scenes, list the current scene's sources) via five new eve tools, plus a UI button that launches the OBS app itself.

**Architecture:** Five thin `defineTool` files under `apps/agent/agent/tools/` share one connection helper (`apps/agent/agent/lib/obs-client.ts`) that connects to OBS's WebSocket per call, runs one request, and disconnects — no persistent shared connection, since OBS WebSocket v5 supports multiple simultaneous clients. The launch button is unrelated to WebSocket control (it's an OS-level `open -a OBS`) and follows mytodo's existing Server Action pattern (`"use server"` function + a `"use client"` button with `useTransition`), not a REST API route.

**Tech Stack:** `obs-websocket-js` v5.0.8 (already a dependency), `eve/tools` (`defineTool`), `zod`, Next.js Server Actions, Node's `child_process`.

**Spec:** `docs/superpowers/specs/2026-09-23-obs-control-chat-tools-design.md`

## Global Constraints

- `OBS_WS_PASSWORD` env var already exists in `apps/agent/.env` — read it the same way `apps/agent/watchers/obs-recording-watcher.ts:25-26` does (`process.env.OBS_WS_PASSWORD`, throw if unset).
- OBS WebSocket endpoint is always `ws://127.0.0.1:4455` (matches the watcher).
- v1 scope only: no source/input manipulation (visibility, mute, filters, transforms) — five tools plus the launch button, nothing more.
- Scene/resource control is chat-only. No UI control for scenes/sources.
- The launch button is macOS-only (`open -a OBS`) — accepted constraint, single-machine tool.
- No automated test framework exists in `apps/agent` or `apps/web` for this kind of hardware I/O. Verification is `pnpm --filter agent typecheck` / `pnpm --filter web typecheck` (or `pnpm typecheck` from repo root if that's wired) for type correctness, plus manual verification against a real running OBS instance for behavior, per the spec's own Testing section.

---

### Task 1: Shared OBS connection helper + `obs_start_recording` / `obs_stop_recording` tools

**Files:**
- Create: `apps/agent/agent/lib/obs-client.ts`
- Create: `apps/agent/agent/tools/obs_start_recording.ts`
- Create: `apps/agent/agent/tools/obs_stop_recording.ts`

**Interfaces:**
- Produces: `withObs<T>(fn: (obs: OBSWebSocket) => Promise<T>): Promise<T>` from `../lib/obs-client` — every later task's tools import and call this. Connects, runs `fn`, disconnects in a `finally`, and turns any connection failure into `Error("OBS isn't running or not reachable — try the Run OBS button first.")`.

- [ ] **Step 1: Create the connection helper**

```ts
// apps/agent/agent/lib/obs-client.ts
import OBSWebSocket from "obs-websocket-js";

const OBS_URL = "ws://127.0.0.1:4455";

export async function withObs<T>(
  fn: (obs: OBSWebSocket) => Promise<T>,
): Promise<T> {
  const password = process.env.OBS_WS_PASSWORD;
  if (!password) throw new Error("OBS_WS_PASSWORD is not set");

  const obs = new OBSWebSocket();
  try {
    await obs.connect(OBS_URL, password);
  } catch {
    throw new Error(
      "OBS isn't running or not reachable — try the Run OBS button first.",
    );
  }

  try {
    return await fn(obs);
  } finally {
    await obs.disconnect();
  }
}
```

- [ ] **Step 2: Create `obs_start_recording`**

```ts
// apps/agent/agent/tools/obs_start_recording.ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { withObs } from "../lib/obs-client";

export default defineTool({
  description: "Start recording in OBS Studio.",
  inputSchema: z.object({}),
  label: {
    start: () => "Start OBS recording",
  },
  async execute() {
    await withObs((obs) => obs.call("StartRecord"));
    return { started: true };
  },
});
```

- [ ] **Step 3: Create `obs_stop_recording`**

```ts
// apps/agent/agent/tools/obs_stop_recording.ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { withObs } from "../lib/obs-client";

export default defineTool({
  description: "Stop recording in OBS Studio.",
  inputSchema: z.object({}),
  label: {
    start: () => "Stop OBS recording",
  },
  async execute() {
    const { outputPath } = await withObs((obs) => obs.call("StopRecord"));
    return { stopped: true, outputPath };
  },
});
```

- [ ] **Step 4: Typecheck**

Run: `cd apps/agent && pnpm typecheck`
Expected: no errors from the three new files.

- [ ] **Step 5: Manual verification with real OBS**

1. Make sure OBS Studio is **closed**. In the repo root, run `just start` (brings up infra + both dev servers) or just `pnpm --filter agent dev` if infra is already up.
2. Open `http://localhost:47913/chat` (or the gateway address, `http://web.mytodo.localhost:8088/chat`, if `just start` is running).
3. Click the **"Backend B · via eve"** toggle (default is Backend A, which bypasses eve's tools entirely).
4. Type: `start recording`. Expected: the agent calls `obs_start_recording`, the call fails, and the agent relays `withObs`'s error message ("OBS isn't running or not reachable…") rather than a raw stack trace — confirms the error path from Task 1's helper.
5. Now open OBS Studio and wait for it to fully start.
6. Type: `start recording` again. Expected: this time it succeeds, and OBS's own UI shows the recording indicator become active (red dot / timer running).
7. Type: `stop recording`. Expected: the agent calls `obs_stop_recording`, OBS's recording indicator stops, and the agent's reply mentions an output file path — confirm that path exists on disk (e.g. `ls "<the path>"`).

- [ ] **Step 6: Commit**

```bash
git add apps/agent/agent/lib/obs-client.ts apps/agent/agent/tools/obs_start_recording.ts apps/agent/agent/tools/obs_stop_recording.ts
git commit -m "feat: OBS connection helper + start/stop recording tools"
```

---

### Task 2: `obs_list_scenes` and `obs_switch_scene` tools

**Files:**
- Create: `apps/agent/agent/tools/obs_list_scenes.ts`
- Create: `apps/agent/agent/tools/obs_switch_scene.ts`

**Interfaces:**
- Consumes: `withObs` from `../lib/obs-client` (Task 1).
- Produces: nothing consumed by later tasks — these two are terminal capabilities.

- [ ] **Step 1: Create `obs_list_scenes`**

```ts
// apps/agent/agent/tools/obs_list_scenes.ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { withObs } from "../lib/obs-client";

export default defineTool({
  description: "List OBS scenes and which one is currently active.",
  inputSchema: z.object({}),
  label: {
    start: () => "List OBS scenes",
  },
  async execute() {
    const { scenes, currentProgramSceneName } = await withObs((obs) =>
      obs.call("GetSceneList"),
    );
    return {
      currentScene: currentProgramSceneName,
      scenes: (scenes as Array<{ sceneName: string }>).map((s) => s.sceneName),
    };
  },
});
```

- [ ] **Step 2: Create `obs_switch_scene`**

```ts
// apps/agent/agent/tools/obs_switch_scene.ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { withObs } from "../lib/obs-client";

export default defineTool({
  description: "Switch OBS's current program scene.",
  inputSchema: z.object({
    sceneName: z.string().min(1),
  }),
  label: {
    start: ({ sceneName }) => `Switch OBS scene to ${sceneName}`,
  },
  async execute({ sceneName }) {
    await withObs((obs) => obs.call("SetCurrentProgramScene", { sceneName }));
    return { switchedTo: sceneName };
  },
});
```

- [ ] **Step 3: Typecheck**

Run: `cd apps/agent && pnpm typecheck`
Expected: no errors.

- [ ] **Step 4: Manual verification with real OBS**

With OBS open and at least two scenes configured (use whatever scenes already exist in this OBS setup):

1. In the mytodo chat (Backend B), type: `what scenes do I have in obs`. Expected: the agent calls `obs_list_scenes` and lists real scene names matching what's in OBS's own scene list, naming which one is currently active.
2. Type: `switch to scene <a real scene name from step 1 that is NOT currently active>`. Expected: the agent calls `obs_switch_scene`, and OBS's program scene visibly changes to that scene.
3. Type: `switch to scene nonexistent-scene-xyz`. Expected: the tool call fails and the agent relays an error mentioning the scene wasn't found (OBS's own `SetCurrentProgramScene` error surfaces through `withObs`'s pass-through).

- [ ] **Step 5: Commit**

```bash
git add apps/agent/agent/tools/obs_list_scenes.ts apps/agent/agent/tools/obs_switch_scene.ts
git commit -m "feat: OBS list-scenes and switch-scene tools"
```

---

### Task 3: `obs_list_sources` tool

**Files:**
- Create: `apps/agent/agent/tools/obs_list_sources.ts`

**Interfaces:**
- Consumes: `withObs` from `../lib/obs-client` (Task 1).

- [ ] **Step 1: Create `obs_list_sources`**

```ts
// apps/agent/agent/tools/obs_list_sources.ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { withObs } from "../lib/obs-client";

export default defineTool({
  description: "List the sources in OBS's current scene.",
  inputSchema: z.object({}),
  label: {
    start: () => "List OBS sources in the current scene",
  },
  async execute() {
    return withObs(async (obs) => {
      const { sceneName } = await obs.call("GetCurrentProgramScene");
      const { sceneItems } = await obs.call("GetSceneItemList", { sceneName });
      return {
        sceneName,
        sources: (
          sceneItems as Array<{ sourceName: string; sceneItemEnabled: boolean }>
        ).map((item) => ({ name: item.sourceName, visible: item.sceneItemEnabled })),
      };
    });
  },
});
```

- [ ] **Step 2: Typecheck**

Run: `cd apps/agent && pnpm typecheck`
Expected: no errors.

- [ ] **Step 3: Manual verification with real OBS**

With OBS open, in the mytodo chat (Backend B), type: `what's in the current obs scene`. Expected: the agent calls `obs_list_sources` and lists source names matching exactly what's visible in OBS's own "Sources" panel for the currently active scene, with correct visible/hidden state for each.

- [ ] **Step 4: Commit**

```bash
git add apps/agent/agent/tools/obs_list_sources.ts
git commit -m "feat: OBS list-sources tool"
```

---

### Task 4: "Run OBS" launch button

**Files:**
- Create: `apps/web/src/app/[domain]/[[...rest]]/obs-actions.ts`
- Create: `apps/web/src/app/[domain]/[[...rest]]/run-obs-button.tsx`
- Modify: `apps/web/src/app/[domain]/[[...rest]]/page.tsx:130-134`

**Interfaces:**
- Produces: `launchObs(): Promise<void>` (server action) — consumed only by `run-obs-button.tsx`.
- Produces: `<RunObsButton />` component — consumed by `page.tsx`'s content-domain list view.

- [ ] **Step 1: Create the server action**

```ts
// apps/web/src/app/[domain]/[[...rest]]/obs-actions.ts
"use server";

import { exec } from "node:child_process";
import { promisify } from "node:util";

const execAsync = promisify(exec);

export async function launchObs() {
  await execAsync("open -a OBS");
}
```

- [ ] **Step 2: Create the button, matching `task-row.tsx`'s existing `useTransition` pattern**

```tsx
// apps/web/src/app/[domain]/[[...rest]]/run-obs-button.tsx
"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { launchObs } from "./obs-actions";

export function RunObsButton() {
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={isPending}
      onClick={() => startTransition(() => launchObs())}
    >
      {isPending ? "Launching…" : "Run OBS"}
    </Button>
  );
}
```

- [ ] **Step 3: Wire the button into the content domain's list view**

In `apps/web/src/app/[domain]/[[...rest]]/page.tsx`, add the import near the top with the other local imports:

```ts
import { RunObsButton } from "./run-obs-button";
```

Then replace this line (currently around line 132, inside the `if (domain === "content")` block's non-detail branch — the one right before `{rows.length === 0 ? (`):

```tsx
        <h1 className="mb-4 text-xl font-semibold">{entry.label}</h1>
```

with:

```tsx
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-xl font-semibold">{entry.label}</h1>
          <RunObsButton />
        </div>
```

Do not touch the detail-view branch's own header (the one with the `&larr; Content` back link) — this button only belongs on the list view.

- [ ] **Step 4: Typecheck**

Run: `cd apps/web && pnpm typecheck`
Expected: no errors.

- [ ] **Step 5: Manual verification**

1. Quit OBS Studio completely if it's running.
2. Run `pnpm --filter web dev` (or `just start`).
3. Open the content domain page (`http://localhost:47913/content`).
4. Click "Run OBS". Expected: OBS Studio launches. Button shows "Launching…" briefly while pending.
5. Click "Run OBS" again while OBS is already open. Expected: no error, OBS window comes to focus (or is a no-op if already focused) — confirms idempotency.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/app/\[domain\]/\[\[...rest\]\]/obs-actions.ts apps/web/src/app/\[domain\]/\[\[...rest\]\]/run-obs-button.tsx apps/web/src/app/\[domain\]/\[\[...rest\]\]/page.tsx
git commit -m "feat: Run OBS launch button on the content domain page"
```

---

## Post-plan

Update `HANDOFF.md`'s RFC #35 entry to record both open questions as resolved (tool shape, obs-control-skill wrap approach) and note the five new tools + the launch button exist, once all four tasks are merged.
