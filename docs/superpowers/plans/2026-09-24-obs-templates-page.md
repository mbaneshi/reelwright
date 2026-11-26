# OBS Templates Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `/content/templates` page where named OBS launch presets ("templates" — a
scene + per-source visibility overrides + optional auto-start-recording) are shown as cards;
clicking a card's launch button executes the whole sequence against a real OBS instance in one
click, and clicking the card opens a CRUD form to edit it.

**Architecture:** A new shared `packages/obs` workspace package holds all OBS WebSocket logic
(connection lifecycle + typed actions, including a brand-new `setSourceVisibility`). Both the
existing eve chat tools (`apps/agent`) and the new web page's server actions (`apps/web`) call
this same package — no chat/LLM round-trip for a button click. Templates are stored in a new
`content.obs_templates` table (same schema as `content_assets`, per the repo's domain-per-schema
principle). The page extends the existing `/[domain]/[[...rest]]` catch-all route's `content`
branch with a `templates` sub-path, matching how `content/<id>` already works — no new routing
files.

**Tech Stack:** Next.js 16 (App Router, Turbopack) Server Components + Server Actions, Drizzle
ORM, obs-websocket-js, shadcn/ui + Base UI + Tailwind v4, react-hook-form + zod, plus component
pulls from Origin UI (form fields) and Magic UI (launch animation).

**Spec:** `docs/superpowers/specs/2026-09-24-obs-templates-page-design.md`

## Global Constraints

- `packages/obs` follows `packages/db`'s exact shape: `package.json` with
  `"exports": {".": "./client.ts"}`, no `tsconfig.json`, no build step — consumed directly by
  Bun (`apps/agent`) and Next.js/Turbopack (`apps/web`), same as `@reelwright/db`.
- Never store `sceneItemId` — always resolve it live via `GetSceneItemList` at call time (scenes
  can be reconfigured inside OBS between calls, per the spec's accepted-risk section).
- No new Postgres schema — `obs_templates` lives in the existing `content` schema, in the
  existing `packages/db/domains/content/schema.ts` file (one file per *domain*, not per table).
- RLS is enabled on every table by default (existing repo convention) — `obs_templates` gets the
  same `org_id IN (SELECT org_id FROM public.memberships WHERE user_id = auth.uid())` policy as
  `content_assets`.
- This repo has no `drizzle-kit migrate` tracking table (verified: no `__drizzle_migrations`
  table exists in the live DB) — migrations are generated with `drizzle-kit generate` and applied
  by hand via `psql` against the self-hosted Supabase Postgres container (`supabase-db`).
- `bun test` is the gate for anything with pure, I/O-free logic (per this repo's house rule — no
  `tsc` gating). OBS WebSocket calls and full-page UI are real hardware I/O / rendering — verified
  manually against a running OBS instance and a running dev server, matching how the original
  OBS chat tools (#56/#59) were verified.
- `PERSONAL_ORG_ID = "00000000-0000-0000-0000-000000000001"` is the existing hardcoded org id
  constant used throughout `apps/web` — reuse it, don't invent a new one.

## Review Focus

- Launching a template whose `targetScene` was renamed/deleted in OBS since the template was
  saved — `switchScene` throws; the card must show a clear inline error, not crash the page.
  (Task 5 launch action, Task 6 card UI — manual verification in Task 8.)
- A `sourceOverrides` entry naming a source no longer present in the target scene — the launch
  must fail on that specific step with a clear message, not a generic crash. (Task 1's
  `setSourceVisibility`, Task 8 manual verification.)
- Submitting the CRUD form with an empty name or no target scene selected — must be rejected by
  validation before ever reaching the server action. (Task 4's zod schema, unit-tested.)
- Opening the CRUD form's scene/source picker while OBS isn't running — must surface the
  existing "OBS isn't running or not reachable — try the Run OBS button first." message inline,
  not an unhandled rejection or blank picker. (Task 7, manual verification in Task 8.)
- Launching or deleting a template whose id no longer exists (e.g. deleted in another tab just
  before) — must return a clean "template not found" error, not a raw DB/undefined crash.
  (Task 4/5's actions, Task 8 manual verification.)

---

### Task 1: `packages/obs` — shared client package

**Files:**
- Create: `packages/obs/package.json`
- Create: `packages/obs/client.ts`
- Create: `packages/obs/client.test.ts`

**Interfaces:**
- Produces: `withObs<T>(fn: (obs: OBSWebSocket) => Promise<T>): Promise<T>`,
  `listScenes(): Promise<{ currentScene: string; scenes: string[] }>`,
  `switchScene(sceneName: string): Promise<void>`,
  `listSources(): Promise<{ sceneName: string; sources: { name: string; visible: boolean }[] }>`,
  `setSourceVisibility(sceneName: string, sourceName: string, visible: boolean): Promise<void>`,
  `startRecording(): Promise<void>`,
  `stopRecording(): Promise<{ outputPath?: string }>`,
  `findSceneItemId(items: { sourceName: string; sceneItemId: number }[], sourceName: string): number` (pure helper, exported for the test — also used internally by `setSourceVisibility`).

- [ ] **Step 1: Write the failing test for the pure helper**

```ts
// packages/obs/client.test.ts
import { test, expect } from "bun:test";
import { findSceneItemId } from "./client";

test("findSceneItemId returns the matching item's id", () => {
  const items = [
    { sourceName: "Webcam", sceneItemId: 3 },
    { sourceName: "Screen", sceneItemId: 7 },
  ];
  expect(findSceneItemId(items, "Screen")).toBe(7);
});

test("findSceneItemId throws a clear error when the source isn't in the scene", () => {
  const items = [{ sourceName: "Webcam", sceneItemId: 3 }];
  expect(() => findSceneItemId(items, "Missing")).toThrow(
    '"Missing" is not a source in this scene'
  );
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd packages/obs && bun test`
Expected: FAIL — `client.ts` doesn't exist yet.

- [ ] **Step 3: Write `package.json`**

```json
{
  "name": "@reelwright/obs",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./client.ts"
  },
  "dependencies": {
    "obs-websocket-js": "^5.0.8"
  }
}
```

- [ ] **Step 4: Write `client.ts`**

```ts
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

export function findSceneItemId(
  items: { sourceName: string; sceneItemId: number }[],
  sourceName: string,
): number {
  const item = items.find((i) => i.sourceName === sourceName);
  if (!item) throw new Error(`"${sourceName}" is not a source in this scene`);
  return item.sceneItemId;
}

export async function listScenes(): Promise<{ currentScene: string; scenes: string[] }> {
  return withObs(async (obs) => {
    const { scenes, currentProgramSceneName } = await obs.call("GetSceneList");
    return {
      currentScene: currentProgramSceneName,
      scenes: (scenes as Array<{ sceneName: string }>).map((s) => s.sceneName),
    };
  });
}

export async function switchScene(sceneName: string): Promise<void> {
  await withObs((obs) => obs.call("SetCurrentProgramScene", { sceneName }));
}

export async function listSources(): Promise<{
  sceneName: string;
  sources: { name: string; visible: boolean }[];
}> {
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
}

export async function setSourceVisibility(
  sceneName: string,
  sourceName: string,
  visible: boolean,
): Promise<void> {
  await withObs(async (obs) => {
    const { sceneItems } = await obs.call("GetSceneItemList", { sceneName });
    const sceneItemId = findSceneItemId(
      sceneItems as Array<{ sourceName: string; sceneItemId: number }>,
      sourceName,
    );
    await obs.call("SetSceneItemEnabled", {
      sceneName,
      sceneItemId,
      sceneItemEnabled: visible,
    });
  });
}

export async function startRecording(): Promise<void> {
  await withObs((obs) => obs.call("StartRecord"));
}

export async function stopRecording(): Promise<{ outputPath?: string }> {
  return withObs((obs) => obs.call("StopRecord"));
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd packages/obs && bun test`
Expected: PASS (2 tests)

- [ ] **Step 6: Commit**

```bash
git add packages/obs
git commit -m "feat: add shared @reelwright/obs package with typed OBS actions"
```

---

### Task 2: Migrate the 5 existing eve tools onto `packages/obs`

**Files:**
- Modify: `apps/agent/agent/tools/obs_start_recording.ts`
- Modify: `apps/agent/agent/tools/obs_stop_recording.ts`
- Modify: `apps/agent/agent/tools/obs_list_scenes.ts`
- Modify: `apps/agent/agent/tools/obs_switch_scene.ts`
- Modify: `apps/agent/agent/tools/obs_list_sources.ts`
- Modify: `apps/agent/package.json` — add `"@reelwright/obs": "workspace:^"` dependency, keep
  `obs-websocket-js` only if still directly imported elsewhere (it won't be after this task —
  remove it from `apps/agent/package.json` once these 5 files no longer import it directly).
- Delete: `apps/agent/agent/lib/obs-client.ts` (superseded by `packages/obs`)

**Interfaces:**
- Consumes: every export from Task 1's `packages/obs` (`listScenes`, `switchScene`,
  `listSources`, `startRecording`, `stopRecording`).

This is a refactor with no behavior change — no new tests, verified by manual regression
against real OBS (Task 8 covers this explicitly, but do a quick smoke check here too before
moving on).

- [ ] **Step 1: Add the workspace dependency**

Edit `apps/agent/package.json`'s `dependencies`: replace `"obs-websocket-js": "^5.0.8"` with
`"@reelwright/obs": "workspace:^"`. Run `pnpm install` from the repo root afterward.

- [ ] **Step 2: Rewrite each tool to call `packages/obs` directly**

```ts
// apps/agent/agent/tools/obs_start_recording.ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { startRecording } from "@reelwright/obs";

export default defineTool({
  description: "Start recording in OBS Studio.",
  inputSchema: z.object({}),
  label: {
    start: () => "Start OBS recording",
  },
  async execute() {
    await startRecording();
    return { started: true };
  },
});
```

```ts
// apps/agent/agent/tools/obs_stop_recording.ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { stopRecording } from "@reelwright/obs";

export default defineTool({
  description: "Stop recording in OBS Studio.",
  inputSchema: z.object({}),
  label: {
    start: () => "Stop OBS recording",
  },
  async execute() {
    const { outputPath } = await stopRecording();
    return { stopped: true, outputPath };
  },
});
```

```ts
// apps/agent/agent/tools/obs_list_scenes.ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { listScenes } from "@reelwright/obs";

export default defineTool({
  description: "List OBS scenes and which one is currently active.",
  inputSchema: z.object({}),
  label: {
    start: () => "List OBS scenes",
  },
  async execute() {
    return listScenes();
  },
});
```

```ts
// apps/agent/agent/tools/obs_switch_scene.ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { switchScene } from "@reelwright/obs";

export default defineTool({
  description: "Switch OBS's current program scene.",
  inputSchema: z.object({
    sceneName: z.string().min(1),
  }),
  label: {
    start: ({ sceneName }) => `Switch OBS scene to ${sceneName}`,
  },
  async execute({ sceneName }) {
    await switchScene(sceneName);
    return { switchedTo: sceneName };
  },
});
```

```ts
// apps/agent/agent/tools/obs_list_sources.ts
import { defineTool } from "eve/tools";
import { z } from "zod";
import { listSources } from "@reelwright/obs";

export default defineTool({
  description: "List the sources in OBS's current scene.",
  inputSchema: z.object({}),
  label: {
    start: () => "List OBS sources in the current scene",
  },
  async execute() {
    return listSources();
  },
});
```

- [ ] **Step 3: Delete the superseded local client**

```bash
rm apps/agent/agent/lib/obs-client.ts
```

- [ ] **Step 4: Typecheck**

Run: `cd apps/agent && bun run typecheck`
Expected: clean, no errors.

- [ ] **Step 5: Smoke-verify one tool against real OBS**

With OBS running (`OBS_WS_PASSWORD` set in `apps/agent/.env`), start the agent
(`just dev` from the repo root or `pnpm --filter agent dev`) and, via chat in `eve`'s Backend B
mode, ask it to list scenes. Confirm the real scene list comes back, not an error.

- [ ] **Step 6: Commit**

```bash
git add apps/agent
git commit -m "refactor: migrate eve OBS tools onto shared @reelwright/obs package"
```

---

### Task 3: `content.obs_templates` table + RLS migration

**Files:**
- Modify: `packages/db/domains/content/schema.ts`
- Create: `packages/db/migrations/000N_<generated-tag>.sql` (via `drizzle-kit generate`)
- Create: `packages/db/migrations/000N+1_enable-rls-obs-templates.sql` (via
  `drizzle-kit generate --custom`)

**Interfaces:**
- Produces: `obsTemplates` Drizzle table export, re-exported from `packages/db/client.ts`
  (already does `export * from "./domains/content/schema"` — no change needed there).

- [ ] **Step 1: Add the table to the content domain's schema file**

```ts
// packages/db/domains/content/schema.ts — add `boolean` to the existing import, then add:
import { pgSchema, uuid, text, jsonb, timestamp, boolean } from "drizzle-orm/pg-core";
```

Append below the existing `contentAssets` export:

```ts
// OBS Templates (RFC-driven by #64, discussion #65) — a named launch preset: a target
// scene + per-source visibility overrides + optional auto-start-recording, applied in one
// click from the web UI. Own table, not folded into content_assets' generic bucket: a
// template is a reusable config, not a produced content artifact, and its shape (scene,
// overrides, a boolean flag) doesn't fit content_assets' asset_type/payload pattern.
export const obsTemplates = contentSchema.table("obs_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  orgId: uuid("org_id").references(() => organizations.id).notNull(),
  name: text("name").notNull(),
  description: text("description"),
  targetScene: text("target_scene").notNull(),
  sourceOverrides: jsonb("source_overrides").notNull(), // [{ sourceName: string, visible: boolean }]
  autoStartRecording: boolean("auto_start_recording").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
```

- [ ] **Step 2: Generate the table migration**

Run: `cd packages/db && pnpm exec drizzle-kit generate`

Expected output shape (drizzle-kit picks its own random tag — confirm the SQL matches this
shape, adjusting only the filename/tag):

```sql
CREATE TABLE IF NOT EXISTS "content"."obs_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"target_scene" text NOT NULL,
	"source_overrides" jsonb NOT NULL,
	"auto_start_recording" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "content"."obs_templates" ADD CONSTRAINT "obs_templates_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
```

- [ ] **Step 3: Generate the RLS migration (custom, empty — fill in by hand)**

Run: `cd packages/db && pnpm exec drizzle-kit generate --custom --name=enable-rls-obs-templates`

Fill the generated file with:

```sql
ALTER TABLE "content"."obs_templates" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

CREATE POLICY "org members can access" ON "content"."obs_templates"
  USING (org_id IN (SELECT org_id FROM public.memberships WHERE user_id = auth.uid()));
```

- [ ] **Step 4: Apply both migrations to the live database**

This repo applies generated migration SQL by hand via `psql` (no `drizzle-kit migrate`
tracking table exists) — same as every prior migration:

```bash
docker exec -i supabase-db psql -U postgres -d postgres < packages/db/migrations/000N_<tag>.sql
docker exec -i supabase-db psql -U postgres -d postgres < packages/db/migrations/000N+1_enable-rls-obs-templates.sql
```

- [ ] **Step 5: Verify the table exists and RLS is on**

```bash
docker exec supabase-db psql -U postgres -d postgres -c "\d content.obs_templates"
docker exec supabase-db psql -U postgres -d postgres -c "select relrowsecurity from pg_class where relname='obs_templates';"
```

Expected: the table description prints all 9 columns; `relrowsecurity` is `t`.

- [ ] **Step 6: Commit**

```bash
git add packages/db
git commit -m "feat: add content.obs_templates table with RLS"
```

---

### Task 4: Template CRUD server actions

**Files:**
- Create: `apps/web/src/app/[domain]/[[...rest]]/template-actions.ts`
- Create: `apps/web/src/app/[domain]/[[...rest]]/template-actions.test.ts`
- Modify: `apps/web/package.json` — add `zod` dependency (not present yet; check
  `apps/web/package.json` for the current dependency list before adding — `zod` is used by
  `apps/agent` already but each app manages its own `package.json`)

**Interfaces:**
- Produces: `templateInputSchema` (zod schema), `type TemplateInput`,
  `listTemplates(): Promise<Template[]>`, `getTemplate(id: string): Promise<Template | undefined>`,
  `createTemplate(input: TemplateInput): Promise<{ id: string }>`,
  `updateTemplate(id: string, input: TemplateInput): Promise<void>`,
  `deleteTemplate(id: string): Promise<void>`.
- Consumes: `db`, `obsTemplates` from `@reelwright/db`.

- [ ] **Step 1: Write the failing validation test**

```ts
// apps/web/src/app/[domain]/[[...rest]]/template-actions.test.ts
import { test, expect } from "bun:test";
import { templateInputSchema } from "./template-actions";

test("accepts a well-formed template input", () => {
  const result = templateInputSchema.safeParse({
    name: "Podcast",
    description: "Two-person talking-head setup",
    targetScene: "Podcast Scene",
    sourceOverrides: [{ sourceName: "Webcam", visible: true }],
    autoStartRecording: true,
  });
  expect(result.success).toBe(true);
});

test("rejects an empty name", () => {
  const result = templateInputSchema.safeParse({
    name: "",
    targetScene: "Podcast Scene",
    sourceOverrides: [],
    autoStartRecording: false,
  });
  expect(result.success).toBe(false);
});

test("rejects a missing targetScene", () => {
  const result = templateInputSchema.safeParse({
    name: "Podcast",
    targetScene: "",
    sourceOverrides: [],
    autoStartRecording: false,
  });
  expect(result.success).toBe(false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/web && bun test src/app/\[domain\]/\[\[...rest\]\]/template-actions.test.ts`
Expected: FAIL — `template-actions.ts` doesn't exist yet.

- [ ] **Step 3: Add the `zod` dependency**

Check `apps/web/package.json`'s `dependencies` — add `"zod": "^4.5.4"` (match `apps/agent`'s
pinned version) if not already present. Run `pnpm install` from the repo root.

- [ ] **Step 4: Write `template-actions.ts`**

```ts
"use server";

import { db, obsTemplates } from "@reelwright/db";
import { eq } from "drizzle-orm";
import { z } from "zod";

const PERSONAL_ORG_ID = "00000000-0000-0000-0000-000000000001";

export const templateInputSchema = z.object({
  name: z.string().min(1, "Name is required"),
  description: z.string().optional(),
  targetScene: z.string().min(1, "Target scene is required"),
  sourceOverrides: z.array(
    z.object({ sourceName: z.string().min(1), visible: z.boolean() }),
  ),
  autoStartRecording: z.boolean(),
});

export type TemplateInput = z.infer<typeof templateInputSchema>;

export async function listTemplates() {
  return db.select().from(obsTemplates).where(eq(obsTemplates.orgId, PERSONAL_ORG_ID));
}

export async function getTemplate(id: string) {
  const [row] = await db.select().from(obsTemplates).where(eq(obsTemplates.id, id));
  return row;
}

export async function createTemplate(input: TemplateInput) {
  const parsed = templateInputSchema.parse(input);
  const [row] = await db
    .insert(obsTemplates)
    .values({
      orgId: PERSONAL_ORG_ID,
      name: parsed.name,
      description: parsed.description,
      targetScene: parsed.targetScene,
      sourceOverrides: parsed.sourceOverrides,
      autoStartRecording: parsed.autoStartRecording,
    })
    .returning({ id: obsTemplates.id });
  return row;
}

export async function updateTemplate(id: string, input: TemplateInput) {
  const parsed = templateInputSchema.parse(input);
  const result = await db
    .update(obsTemplates)
    .set({
      name: parsed.name,
      description: parsed.description,
      targetScene: parsed.targetScene,
      sourceOverrides: parsed.sourceOverrides,
      autoStartRecording: parsed.autoStartRecording,
      updatedAt: new Date(),
    })
    .where(eq(obsTemplates.id, id))
    .returning({ id: obsTemplates.id });
  if (result.length === 0) throw new Error("Template not found");
}

export async function deleteTemplate(id: string) {
  const result = await db
    .delete(obsTemplates)
    .where(eq(obsTemplates.id, id))
    .returning({ id: obsTemplates.id });
  if (result.length === 0) throw new Error("Template not found");
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `cd apps/web && bun test src/app/\[domain\]/\[\[...rest\]\]/template-actions.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 6: Commit**

```bash
git add apps/web
git commit -m "feat: add template CRUD server actions with zod validation"
```

---

### Task 5: Launch action + live-scene/source fetch actions

**Files:**
- Modify: `apps/web/src/app/[domain]/[[...rest]]/template-actions.ts`
- Modify: `apps/web/package.json` — add `"@reelwright/obs": "workspace:^"` dependency

**Interfaces:**
- Consumes: `switchScene`, `setSourceVisibility`, `startRecording`, `listScenes`, `listSources`
  from `@reelwright/obs` (Task 1); `getTemplate` (Task 4, same file).
- Produces: `launchTemplate(id: string): Promise<void>`,
  `fetchLiveScenes(): Promise<{ currentScene: string; scenes: string[] }>`,
  `fetchLiveSources(): Promise<{ sceneName: string; sources: { name: string; visible: boolean }[] }>`
  (reads OBS's *current* live scene — see the note after Step 2 on why it takes no scene
  argument).

No new automated test here — this is pure OBS I/O orchestration, covered by Task 8's manual
verification (including the Review Focus cases: renamed scene, missing source, deleted
template).

- [ ] **Step 1: Add the workspace dependency**

Edit `apps/web/package.json`'s `dependencies`, add `"@reelwright/obs": "workspace:^"`. Run
`pnpm install` from the repo root.

- [ ] **Step 2: Append the launch and live-fetch actions**

Add this import to the existing top-of-file import block (alongside the `zod`/`@reelwright/db`/
`drizzle-orm` imports already there from Task 4):

```ts
import { switchScene, setSourceVisibility, startRecording, listScenes, listSources } from "@reelwright/obs";
```

Then append below the existing `deleteTemplate` function:

```ts
export async function launchTemplate(id: string) {
  const template = await getTemplate(id);
  if (!template) throw new Error("Template not found");

  await switchScene(template.targetScene);
  for (const { sourceName, visible } of template.sourceOverrides as {
    sourceName: string;
    visible: boolean;
  }[]) {
    await setSourceVisibility(template.targetScene, sourceName, visible);
  }
  if (template.autoStartRecording) await startRecording();
}

export async function fetchLiveScenes() {
  return listScenes();
}

export async function fetchLiveSources() {
  return listSources();
}
```

`listSources()` always reads OBS's *current* program scene (matching the existing chat tool's
behavior), regardless of which scene is selected in the form — so `fetchLiveSources` takes no
argument, rather than a `sceneName` parameter that would silently go unused. Task 7's form UI
carries an inline hint explaining this ("shows sources in OBS's current scene").

- [ ] **Step 3: Typecheck**

Run: `cd apps/web && bun run lint` (this repo's web app has no `typecheck` script — `eslint`
is the available static check; TypeScript errors also surface in `next dev`'s output, checked
in Task 8's manual verification).

Expected: clean.

- [ ] **Step 4: Commit**

```bash
git add apps/web
git commit -m "feat: add template launch action + live OBS scene/source fetch actions"
```

---

### Task 6: Templates list page — card grid with flip reveal

**Files:**
- Create: `apps/web/src/app/[domain]/[[...rest]]/template-card.tsx`
- Create: `apps/web/src/app/[domain]/[[...rest]]/templates-view.tsx`
- Modify: `apps/web/src/app/[domain]/[[...rest]]/page.tsx`
- Run: `npx shadcn add switch` (from `apps/web`) — needed by Task 7, installed here so Task 6
  and 7 share one dependency-install step.

**Interfaces:**
- Consumes: `listTemplates` (Task 4), `launchTemplate` (Task 5).
- Produces: `TemplateCard` (client component, props: `{ id, name, description, targetScene,
  sourceOverrides, autoStartRecording }`), `TemplatesView` (client component, props:
  `{ templates: Template[] }`).

- [ ] **Step 1: Install the shadcn switch component**

Run: `cd apps/web && npx shadcn add switch`

Expected: `src/components/ui/switch.tsx` created.

- [ ] **Step 2: Write the flip card**

```tsx
// apps/web/src/app/[domain]/[[...rest]]/template-card.tsx
"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { launchTemplate } from "./template-actions";

type Props = {
  id: string;
  name: string;
  description: string | null;
  targetScene: string;
  sourceOverrides: { sourceName: string; visible: boolean }[];
  autoStartRecording: boolean;
};

export function TemplateCard({
  id,
  name,
  description,
  targetScene,
  sourceOverrides,
  autoStartRecording,
}: Props) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function onLaunch() {
    setError(null);
    startTransition(async () => {
      try {
        await launchTemplate(id);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Launch failed");
      }
    });
  }

  return (
    <div className="group h-56 w-full [perspective:1000px]">
      <div className="relative h-full w-full transition-transform duration-500 [transform-style:preserve-3d] group-hover:[transform:rotateY(180deg)]">
        <Card className="absolute inset-0 [backface-visibility:hidden]">
          <CardHeader>
            <CardTitle>{name}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between gap-3">
            <p className="text-sm text-muted-foreground">Scene: {targetScene}</p>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2">
              <Button size="sm" disabled={isPending} onClick={onLaunch}>
                {isPending ? "Launching…" : "Launch"}
              </Button>
              <Link href={`/content/templates/${id}`}>
                <Button size="sm" variant="outline">
                  Edit
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
        <Card className="absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm text-muted-foreground">
            {description && <p>{description}</p>}
            <p>{sourceOverrides.length} source override{sourceOverrides.length === 1 ? "" : "s"}</p>
            <p>Auto-start recording: {autoStartRecording ? "yes" : "no"}</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Write the list view**

```tsx
// apps/web/src/app/[domain]/[[...rest]]/templates-view.tsx
"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { TemplateCard } from "./template-card";

type Template = {
  id: string;
  name: string;
  description: string | null;
  targetScene: string;
  sourceOverrides: { sourceName: string; visible: boolean }[];
  autoStartRecording: boolean;
};

export function TemplatesView({ templates }: { templates: Template[] }) {
  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">OBS Templates</h1>
        <Link href="/content/templates/new">
          <Button size="sm">New Template</Button>
        </Link>
      </div>
      {templates.length === 0 ? (
        <p className="text-muted-foreground">No templates yet.</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((t) => (
            <TemplateCard key={t.id} {...t} />
          ))}
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Wire the route into `page.tsx`**

In `apps/web/src/app/[domain]/[[...rest]]/page.tsx`, inside the existing
`if (domain === "content") { ... }` block, add a `templates` branch **before** the existing
`detailId` handling (so the literal string `"templates"` is never mistaken for a recording id):

```tsx
// apps/web/src/app/[domain]/[[...rest]]/page.tsx
// Add to the top-level imports:
import { listTemplates, getTemplate } from "./template-actions";
import { TemplatesView } from "./templates-view";
import { TemplateForm } from "./template-form"; // added in Task 7 — import now, file created next task

// Inside `if (domain === "content") { ... }`, before `const detailId = rest?.[0];`:
if (rest?.[0] === "templates") {
  if (rest[1] === "new") {
    return <TemplateForm mode="create" />;
  }
  if (rest[1]) {
    const template = await getTemplate(rest[1]);
    if (!template) notFound();
    return (
      <TemplateForm
        mode="edit"
        template={{
          id: template.id,
          name: template.name,
          description: template.description ?? undefined, // DB gives `string | null`; TemplateInput's zod-optional field is `string | undefined`
          targetScene: template.targetScene,
          sourceOverrides: template.sourceOverrides as { sourceName: string; visible: boolean }[],
          autoStartRecording: template.autoStartRecording,
        }}
      />
    );
  }
  const templates = await listTemplates();
  return (
    <TemplatesView
      templates={templates.map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description,
        targetScene: t.targetScene,
        sourceOverrides: t.sourceOverrides as { sourceName: string; visible: boolean }[],
        autoStartRecording: t.autoStartRecording,
      }))}
    />
  );
}
```

`TemplateForm` doesn't exist until Task 7 — this task's build will fail to compile until then.
That's expected and acceptable *within this plan's sequence* (each task is committed in order,
Task 7 immediately follows); if executing tasks out of order, stub `TemplateForm` temporarily
or do Task 6 and 7 as one sitting.

- [ ] **Step 5: Commit**

```bash
git add apps/web
git commit -m "feat: add OBS templates list page with flip cards"
```

---

### Task 7: CRUD form — create and edit

**Files:**
- Create: `apps/web/src/app/[domain]/[[...rest]]/template-form.tsx`
- Modify: `apps/web/package.json` — add `react-hook-form` and `@hookform/resolvers`
- Run: `npx shadcn add form` (from `apps/web`)

**Interfaces:**
- Consumes: `templateInputSchema`, `TemplateInput`, `createTemplate`, `updateTemplate`,
  `fetchLiveScenes`, `fetchLiveSources` (Tasks 4/5).
- Produces: `TemplateForm` (client component, props: `{ mode: "create" } | { mode: "edit";
  template: TemplateWithId }`), matching the import already added to `page.tsx` in Task 6.

- [ ] **Step 1: Install form dependencies + shadcn's form primitives**

```bash
cd apps/web
pnpm add react-hook-form @hookform/resolvers
npx shadcn add form
```

Expected: `src/components/ui/form.tsx` created; `package.json` updated.

- [ ] **Step 2: Write the form component**

```tsx
// apps/web/src/app/[domain]/[[...rest]]/template-form.tsx
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  templateInputSchema,
  type TemplateInput,
  createTemplate,
  updateTemplate,
  fetchLiveScenes,
  fetchLiveSources,
} from "./template-actions";

type TemplateWithId = TemplateInput & { id: string };

type Props = { mode: "create" } | { mode: "edit"; template: TemplateWithId };

export function TemplateForm(props: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [scenes, setScenes] = useState<string[] | null>(null);
  const [sceneLoadError, setSceneLoadError] = useState<string | null>(null);
  const [availableSources, setAvailableSources] = useState<string[]>([]);

  const defaultValues: TemplateInput =
    props.mode === "edit"
      ? props.template
      : { name: "", description: "", targetScene: "", sourceOverrides: [], autoStartRecording: false };

  const { register, handleSubmit, control, watch, setValue, formState } =
    useForm<TemplateInput>({
      resolver: zodResolver(templateInputSchema),
      defaultValues,
    });
  const { fields, append, remove } = useFieldArray({ control, name: "sourceOverrides" });
  const targetScene = watch("targetScene");

  async function loadScenes() {
    setSceneLoadError(null);
    try {
      const { scenes } = await fetchLiveScenes();
      setScenes(scenes);
    } catch (e) {
      setSceneLoadError(e instanceof Error ? e.message : "Failed to load scenes");
    }
  }

  async function loadSources() {
    setSceneLoadError(null);
    try {
      const { sources } = await fetchLiveSources();
      setAvailableSources(sources.map((s) => s.name));
    } catch (e) {
      setSceneLoadError(e instanceof Error ? e.message : "Failed to load sources");
    }
  }

  function onSubmit(values: TemplateInput) {
    setSubmitError(null);
    startTransition(async () => {
      try {
        if (props.mode === "create") {
          await createTemplate(values);
        } else {
          await updateTemplate(props.template.id, values);
        }
        router.push("/content/templates");
      } catch (e) {
        setSubmitError(e instanceof Error ? e.message : "Save failed");
      }
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="max-w-lg space-y-4">
      <h1 className="text-xl font-semibold">
        {props.mode === "create" ? "New Template" : "Edit Template"}
      </h1>

      <div className="space-y-1">
        <Label htmlFor="name">Name</Label>
        <Input id="name" {...register("name")} />
        {formState.errors.name && (
          <p className="text-sm text-destructive">{formState.errors.name.message}</p>
        )}
      </div>

      <div className="space-y-1">
        <Label htmlFor="description">Description</Label>
        <Input id="description" {...register("description")} />
      </div>

      <div className="space-y-1">
        <Label>Target scene</Label>
        {scenes === null ? (
          <Button type="button" size="sm" variant="outline" onClick={loadScenes}>
            Load scenes from OBS
          </Button>
        ) : (
          <Select value={targetScene} onValueChange={(v) => setValue("targetScene", v)}>
            <SelectTrigger>
              <SelectValue placeholder="Choose a scene" />
            </SelectTrigger>
            <SelectContent>
              {scenes.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {sceneLoadError && <p className="text-sm text-destructive">{sceneLoadError}</p>}
        {formState.errors.targetScene && (
          <p className="text-sm text-destructive">{formState.errors.targetScene.message}</p>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>Source overrides</Label>
          <Button type="button" size="sm" variant="outline" onClick={loadSources}>
            Load sources from OBS&apos;s current scene
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Sources load from whatever scene is currently live in OBS, not necessarily the scene
          selected above — switch to it in OBS first if they don&apos;t match.
        </p>
        {fields.map((field, index) => (
          <div key={field.id} className="flex items-center gap-2">
            <Select
              value={watch(`sourceOverrides.${index}.sourceName`)}
              onValueChange={(v) => setValue(`sourceOverrides.${index}.sourceName`, v)}
            >
              <SelectTrigger className="flex-1">
                <SelectValue placeholder="Choose a source" />
              </SelectTrigger>
              <SelectContent>
                {availableSources.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Switch
              checked={watch(`sourceOverrides.${index}.visible`)}
              onCheckedChange={(v) => setValue(`sourceOverrides.${index}.visible`, v)}
            />
            <Button type="button" size="sm" variant="ghost" onClick={() => remove(index)}>
              Remove
            </Button>
          </div>
        ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => append({ sourceName: "", visible: true })}
        >
          Add source override
        </Button>
      </div>

      <div className="flex items-center gap-2">
        <Switch
          checked={watch("autoStartRecording")}
          onCheckedChange={(v) => setValue("autoStartRecording", v)}
        />
        <Label>Start recording on launch</Label>
      </div>

      {submitError && <p className="text-sm text-destructive">{submitError}</p>}

      <div className="flex gap-2">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save"}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.push("/content/templates")}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
```

- [ ] **Step 3: Lint**

Run: `cd apps/web && bun run lint`
Expected: clean.

- [ ] **Step 4: Commit**

```bash
git add apps/web
git commit -m "feat: add OBS template create/edit form with live scene and source pickers"
```

---

### Task 8: End-to-end manual verification

No code changes — this task is entirely verification, against a real running OBS instance and
a real dev server (`just dev` from the repo root, or `pnpm --filter web --filter agent dev`),
matching the same posture as #56/#59's original manual verification.

- [ ] **Step 1: Regression-check the 5 existing chat tools**

Via chat, Backend B · via eve: ask it to list scenes, switch scenes, list sources, start
recording, stop recording. Confirm all five still work identically after the `packages/obs`
migration (Task 2).

- [ ] **Step 2: Create a template**

Navigate to `/content/templates`, click "New Template", fill in a name, load scenes from OBS
and pick one, load sources and add at least one override, save. Confirm it appears in the list.

- [ ] **Step 3: Launch it**

Click "Launch" on the card. Confirm OBS actually switches to the target scene and the source
override actually applies (toggle a source's visibility off in the template, confirm it's
hidden in OBS after launch).

- [ ] **Step 4: Edit and delete it**

Click the card to edit, change the name, save, confirm the list reflects it. Delete it, confirm
it's gone from the list.

- [ ] **Step 5: Verify the Review Focus failure cases**

- Rename the target scene inside OBS itself, then click Launch on a template pointing at the
  old name — confirm a clear inline error appears on the card, not a crash.
- Point a template's source override at a source name that isn't in that scene, launch it —
  confirm a clear error naming the missing source.
- Quit OBS entirely, open the create form, click "Load scenes from OBS" — confirm the inline
  error reads "OBS isn't running or not reachable — try the Run OBS button first."
- Delete a template, then immediately try to launch that same (now-stale) id by re-clicking a
  cached card before the list refreshes (or via a direct action call) — confirm "Template not
  found" surfaces cleanly.

- [ ] **Step 6: Final commit if any fixes were needed during verification**

If any of the above surfaced a real bug, fix it, re-verify, and commit with a message
describing what was wrong and the fix — don't silently patch and move on.
