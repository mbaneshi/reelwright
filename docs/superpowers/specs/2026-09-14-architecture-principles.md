# Architecture principles — the "infinite scale" design

Required reading alongside `HANDOFF.md`. That document says *what's built*; this one says *why
it's built this way* — the load-bearing design decisions across all three layers (Next.js, eve,
Supabase) that a fresh reader needs to actually extend this correctly, not just run it.

The single unifying idea across all three: **a new capability should be a data row or a new
file, never a change to existing routing/schema/registration code.** Every principle below is
that idea applied to one layer.

## Next.js: one dynamic route, not a folder per domain

The wrong instinct — and the one this project's own design conversation initially reached for —
is `app/tasks/page.tsx`, `app/chat/page.tsx`, `app/pipeline/page.tsx`: a folder per domain. That
scales *linearly* with how many domains a human thinks to create ahead of time. It's bounded.

The actual pattern, modeled directly on how GitHub and Hugging Face route infinite entities
through one file: `app/[domain]/[[...rest]]/page.tsx`. One dynamic route resolves *any* domain by
looking it up against a registry at request time — the same way `github.com/[owner]/[repo]/...`
is one route file handling every repo that exists, not one file per repo.

- `app/[domain]/[[...rest]]/page.tsx` — looks up `domain` against `domain_registry` (see below),
  renders that domain's content if a renderer exists for it, otherwise shows an honest
  "not built yet" state (visible in the sidebar, not wired to content — that's correct, not a
  bug).
- `app/layout.tsx` (root) — holds the persistent sidebar shell, shared by Home and every domain.
  It queries `domain_registry` once (via `getDomains()`, wrapped in React's `cache()` so it's not
  queried twice per request) and renders the nav from that data, plus a fixed `Home` entry (Home
  is the aggregator, not a domain, so it isn't registry-driven).
- Adding a new domain = **inserting a row into `domain_registry`**, not writing a new route file.
  The route file for that domain's actual content only needs to exist once you're ready to give
  it a real renderer — until then it shows in the sidebar with an honest placeholder.

## eve: one file per capability, no central registry to edit

Mirrors the same idea at the agent layer. eve's own convention already gives you this for free —
don't fight it by building a custom dispatcher:

- `agent/tools/<name>.ts` — one file, one capability (`write_task.ts`, `ask_claude_code.ts`).
  The filename *is* the tool name the model sees. Adding a capability is adding a file; nothing
  else needs to change, no manifest to update.
- The root agent's `instructions.md` is the only place that describes *when* to use which tool —
  keep that instruction-based, not code-based, so adding a tool doesn't require touching routing
  logic.
- The root model itself doesn't need to be a frontier/paid model. Its job is routing (which tool
  to call), not reasoning — a small local model (this project runs `ollama/gemma4:26b`, free, on
  the M4) handles that reliably. Reserve paid/frontier capability for the tool that actually needs
  it (Claude Code, via `ask_claude_code`), not the router.

## Supabase/DB: domain-per-schema, generic buckets, seams before you need them

Three separate but related decisions:

**1. A real Postgres schema per domain, not everything in `public`.** `tasks.tasks`,
`chat.conversations` — not `public.tasks`, `public.conversations`. This makes the domain boundary
a real database-level fact, not just a Drizzle-file organizational convention. It also means
PostgREST doesn't expose a new domain's tables to API clients until you deliberately add that
schema to the exposed list — nothing is accidentally reachable just because a table exists.

**2. Generic buckets with a discriminator column, promoted to typed tables only when query needs
justify it.** Don't create `sources_github`, `sources_tailscale`, `sources_rss` tables ahead of
time. Create one `sources` table with a `source_type` text column and a `jsonb payload` — a new
external system becomes a new `source_type` value, not a migration. **Promote a bucket to real
typed columns only once you have actual query pressure that jsonb makes clunky** — this is
exactly what happened with `tasks`/`projects` (promoted early, because task filtering/sorting is
core and constant) versus `content_assets` (`asset_type` stays a generic string, because the set
of asset kinds is still growing and doesn't have real query pressure yet).

**3. Drizzle schema composition mirrors the same "add a file" idea.** `drizzle.config.ts`'s
`schema` option is a glob (`./domains/*/schema.ts`), not one central schema file. Each domain
owns its own `packages/db/domains/<name>/schema.ts`; `drizzle-kit generate` composes all of them
into one migration. Adding a domain's schema is adding a file under `domains/`, never editing a
shared schema file that every domain's tables would otherwise pile into.

**4. Org/role seams exist now, at single-tenant scale, on purpose.** `organizations` +
`memberships` (role: owner/admin/member) exist and every domain table has an `org_id` column —
even though there is exactly one org and one membership today. This is deliberate: retrofitting
multi-tenant RLS onto a schema that assumed single-user is a documented way to leak data across
tenants later. The seam costs nothing at one tenant and avoids a schema-wide migration if this
ever needs a second real user. **RLS is on by default on every table for the same reason** — cheap
now, correct default, not a retrofit under pressure later.

## How this reads when it's working correctly

- A fresh domain (Pipeline, Content, whatever's next) should be addable by: one row in
  `domain_registry`, one `packages/db/domains/<name>/schema.ta` file (if it needs its own tables,
  otherwise it can start in a generic bucket), and one or more `agent/tools/<name>.ts` files.
  **No change to `app/[domain]/layout.tsx`, `app/[domain]/[[...rest]]/page.tsx`'s routing shape,
  `drizzle.config.ts`, or eve's dispatch logic.**
- If implementing a new domain requires editing the dynamic route's routing logic, or adding a
  new top-level Drizzle schema import, or teaching eve's root instructions a whole new dispatch
  branch instead of just adding a tool file — that's a signal the pattern is being fought instead
  of used. Stop and re-read this doc before continuing.

## Where this came from

This wasn't the first design reached for — it took explicitly rejecting a folder-per-domain
Next.js structure and a table-per-type DB structure, twice, before landing here (see the
`superpowers:brainstorming`-mediated design conversation logged in this session's history, and
RFCs referenced in the ledger `d-001` through `d-005`). If a future change reintroduces
folder-per-domain routing or table-per-type schemas "for clarity," treat that as a regression
against a decision already made deliberately, not a neutral stylistic choice.
