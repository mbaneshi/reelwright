import { z } from "zod";

// The one execution context (P1.3, #341; target architecture §A.6). Every database access carries one,
// derived at an entry point that has verified who is acting: a session in Next (P1.4), or a configured
// service principal for the worker and watchers (P1.6). P2's capability layer re-exports this type
// rather than defining its own.
// Ids are z.guid() (any well-formed 8-4-4-4-12 hex id), not z.uuid(): Zod 4's uuid() requires an
// RFC version/variant, and the org seeded by migration 0001 has an all-zero, version-less id. Postgres's
// uuid type and the RLS policies are what actually check the ids.
export const ExecutionContext = z.object({
  orgId: z.guid(),
  // The acting identity: a human's auth.users id, or a service principal's (eve@system, worker@system, …).
  userId: z.guid(),
  // The kind of writer, recorded in `actor` columns: 'user', 'agent:eve', 'worker:preproduction', 'watcher:obs', …
  actor: z.string().regex(/^[a-z][a-z0-9_-]*(:[a-z0-9_-]+)?$/, "actor is a short slug like 'user' or 'agent:eve'"),
  // The caller's role in orgId as resolved at the entry point. UX only — RLS re-checks membership itself.
  role: z.enum(["owner", "admin", "member", "viewer"]),
  source: z.enum(["web", "eve", "telegram", "schedule", "watcher", "worker", "eval", "script"]),
  requestId: z.string().min(1).max(200),
  projectId: z.guid().optional(),
  runId: z.guid().optional(),
});
export type ExecutionContext = z.infer<typeof ExecutionContext>;
