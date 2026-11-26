# One platform shell — design

- **Issue:** [#185](https://github.com/mbaneshi/mytodo/issues/185)
- **Date:** 2026-10-02
- **Status:** draft, awaiting review (preparation only — no product code until the plan is approved)
- **Locked decisions this honours:** d-013 (mbaneshi.ir palette is the single brand), d-014 §1 (brand tokens live in the website repo), architecture-principles (registry-driven, no page-per-table)

## 1. Goal

One platform in the shape of Vercel's dashboard: a single shell, a single sidebar, every tool a
section — instead of four unrelated hostnames (`web.`, `studio.`, `agent.`, `traefik.mytodo.localhost:8088`).
And one visual language for it: the mbaneshi brand, laid out with Geist's step-role token convention.

**Success looks like**

1. `http://mytodo.localhost:8088` opens the platform; Content, Chat, Tasks, Database, Studio, Agent and
   Infra are all reachable from its sidebar without leaving the page.
2. Any table in a registered domain schema can be browsed (paged, sorted, filtered, row detail) natively.
3. The web app defines no colour of its own: every colour resolves to a `--ds-*` variable generated
   from the brand repo's `tokens.json`.
4. Adding a future section is a `domain_registry` row, not a code change to the sidebar.

## 2. Decisions taken in brainstorming

| Question | Decision |
|---|---|
| How do Studio / eve / Traefik live in the platform? | **Native pages first, Studio embedded as fallback** (writes, SQL, auth, storage admin stay in Studio). |
| Native database views | **Generic schema-driven browser first; saved views later** — as data rows, not code. |
| Theme | **Dark now, light later.** Step names are theme-neutral, so light is additive. |
| Where token scales come from | **Approach 1: `tokens.json` v2 in mbaneshi-ir-site** gains `scales`; mytodo generates CSS from its vendored copy. |
| What we take from Geist | The **structure** (scales 100–1000 with fixed step roles, `background-100/200`, use-named type classes) — not its colours or fonts. |

Rejected: deriving scales inside mytodo (would make mytodo own brand colour maths, contra d-014);
hand-written CSS in mytodo (the drift d-013 was locked to stop); page-per-table database views
(rejected twice in architecture-principles).

## 3. Architecture

```
browser ── :8088 Traefik (127.0.0.1)
             ├─ mytodo.localhost            → apps/web  (the platform shell)   [new router]
             ├─ web.mytodo.localhost        → apps/web  (kept as alias)
             ├─ studio.mytodo.localhost     → Studio  + frame-header middleware [changed]
             ├─ agent.mytodo.localhost      → eve dev UI (host :2000)
             └─ traefik.mytodo.localhost    → Traefik dashboard
```

All embedded tools stay on their own subdomain and are framed from the shell. Studio cannot be
moved under a sub-path (`/studio`): it is a Next app that requests `/_next/*` and `/project/*` from
the origin root. Every host shares the registrable suffix `mytodo.localhost`, so the frames are
same-site (cookies keep working).

### 3.1 Units

| Unit | Where | Does | Depends on |
|---|---|---|---|
| **Token scales** | mbaneshi-ir-site `public/brand/tokens.json` v2 | Owns every colour + step | nothing |
| **Token CSS generator** | `skills/brand-mbaneshi/scripts/gen.ts` (extended) | Vendored JSON → `apps/web/src/app/tokens.css` | token scales |
| **Theme mapping** | `apps/web/src/app/globals.css` | shadcn vars (`--background`, `--primary`, …) → `--ds-*` | tokens.css |
| **Registry** | `packages/db/domains/core/schema.ts` + migration | Which sections exist, of what kind | — |
| **Shell / sidebar** | `apps/web/src/components/app-sidebar.tsx` | Renders registry rows, grouped by kind | registry |
| **Embed section** | `apps/web/src/app/[domain]/[[...rest]]` | Full-bleed iframe for `kind = embed` | registry, Traefik middleware |
| **Data browser** | `apps/web/src/app/[domain]/[[...rest]]` (`database` row) + `apps/web/src/lib/data-browser.ts` | Read-only catalogue + rows | `@reelwright/db`, registry |
| **Frame middleware** | `infra/docker-compose.yml` (studio labels) | Lets the shell frame Studio | Traefik |

## 4. Tokens

### 4.1 `tokens.json` v2 (brand repo, mbaneshi-ir-site)

v1 keys stay exactly as they are (carousels and the brand skill read them). v2 adds:

```jsonc
{
  "version": 2,
  // …all v1 keys unchanged…
  "scales": {
    "dark": {
      "background": { "100": "#1A1A1A", "200": "#2A2A2A" },
      "gray":  { "100": "#2A2A2A", "200": "…", …, "400": "#3A3A3A", …, "900": "#B8B8B8", "1000": "#FFFFFF" },
      "gold":  { "100": "…", …, "700": "#E5B53B", …, "1000": "…" },
      "red":   { … }, "green": { … }, "amber": { … }, "blue": { … }
    }
  }
}
```

**Anchors are pinned, not regenerated.** The v1 values must land on fixed steps, so the scales
are the existing brand plus interpolation, never a new palette:

| v1 token | Scale step | Role (Geist) |
|---|---|---|
| `ink` #1A1A1A | `background-100` | page background |
| `ink2` #2A2A2A | `background-200` | secondary surface (sidebar) |
| `ink2` #2A2A2A | `gray-100` | component background |
| `divider` #3A3A3A | `gray-400` | default border |
| `textMute` #B8B8B8 | `gray-900` | secondary text/icons |
| `text` #FFFFFF | `gray-1000` | primary text/icons |
| `gold` #E5B53B | `gold-700` | solid accent (primary button, focus ring) |
| chip mids (`media`, `fairlight`, `color`, `edit`) | `red-700`, `green-700`, `amber-700`, `blue-700` | status solids |

Non-anchored steps are interpolated in OKLab (perceptually even) by a small script **in the brand repo** (it owns the
maths). Step roles follow Geist exactly: 100/200/300 component bg default/hover/active ·
400/500/600 border default/hover/active · 700/800 solid bg / hover · 900 secondary text ·
1000 primary text.

**Light later:** a sibling `"light": { … }` block under `scales`, same keys. Nothing in mytodo is
renamed when it lands; the generator emits it under a `[data-theme="light"]` selector.

### 4.2 mytodo side

- `packages/preproduction/brand` `tokensSchema` is `.strict()` — it **must** learn `version: 2` and
  `scales` in the same PR that syncs v2, or `sync.ts` fails loudly (intended behaviour).
- `gen.ts` additionally writes `apps/web/src/app/tokens.css`: `:root { --ds-gray-100: …; … }`.
  The file is generated and committed (with a "generated — do not edit" header), so the web app
  builds without network.
- `globals.css` drops every literal hex and maps shadcn's variables onto `--ds-*`
  (e.g. `--background: var(--ds-background-100)`, `--border: var(--ds-gray-400)`,
  `--primary: var(--ds-gold-700)`, `--muted-foreground: var(--ds-gray-900)`). Existing shadcn
  components restyle without edits.
- Fonts move to the brand's: Fraunces (display/headings), Inter (UI), JetBrains Mono (metadata
  only), Vazirmatn (FA). Work Sans + Space Grotesk are removed.
- Type classes follow Geist naming, sizes from the brand: `text-heading-*`, `text-label-*`,
  `text-copy-*`, `text-button-*` as Tailwind `@utility` definitions.
- **Brand rules carried into the UI:** gold is the only text accent; status hues (red/green/amber/blue) appear only in badges, borders and icons — never as text colour; no shadows (flat surfaces —
  elevation via `gray-100/200` steps); gradients only as chips (section icons in the sidebar may use
  their domain's chip colour); mono never for sentences.

## 5. Registry and shell

### 5.1 Schema change (`domain_registry`)

| Column | Change |
|---|---|
| `kind` | **new** `text not null default 'domain'`, check in (`domain`, `page`, `embed`) |
| `embed_url` | **new** `text null`; required when `kind = 'embed'` (check constraint) |
| `schema_name` | becomes **nullable**; required when `kind = 'domain'` (check constraint) |

`domain` = an existing department with its own Postgres schema (Chat, Content, Tasks). `page` = a
native platform page with no schema of its own (Database). `embed` = a framed tool.

Seed rows (migration):

| domain_key | label | kind | embed_url | sort |
|---|---|---|---|---|
| `database` | Database | page | — | 100 |
| `studio` | Studio | embed | `http://studio.mytodo.localhost:8088` | 110 |
| `agent` | Agent | embed | `http://agent.mytodo.localhost:8088` | 120 |
| `infra` | Infra | embed | `http://traefik.mytodo.localhost:8088/dashboard/` | 130 |

`embed_url` is data, so a different host/port later is a row update.

### 5.2 Sidebar

Two groups, Vercel-style: **Workspace** (`kind = domain`) and **Platform** (`page` + `embed`), each
ordered by `sort_order`. The hardcoded "Templates" sub-row under Content stays as it is (out of scope).
The existing responsive behaviour from #181 (top bar on phone, sidebar ≥ md) is kept.

### 5.3 Embed section

`/[domain]` for an `embed` row renders a full-height iframe of `embed_url` beneath a thin header
(label + "open in new tab" link). If the frame fails to load, the header link is the fallback; the
page does not try to detect framing errors (browsers don't expose them).

### 5.4 Studio frame middleware (Traefik)

On the `studio` router only, a `headers` middleware:

- removes `X-Frame-Options` (`customResponseHeaders.X-Frame-Options: ""`),
- replaces `Content-Security-Policy` (today exactly `frame-ancestors 'none';`) with
  `frame-ancestors http://mytodo.localhost:8088 http://web.mytodo.localhost:8088 http://localhost:47913` (the last one covers opening the dev server directly).

**This is a deliberate local-only exception:** Traefik is bound to `127.0.0.1`. If Traefik is ever
exposed beyond loopback, this middleware must be revisited first. eve's dev UI and the Traefik
dashboard send no framing headers today, so they need no middleware.

## 6. Data browser

Route: `/database` (schema + table picker) and `/database/<schema>/<table>?page=&sort=&dir=&q=`.

- **Catalogue:** schemas = `schema_name` of every enabled `kind = domain` row, plus `public`.
  Tables come from `information_schema.tables` / `columns` for those schemas only.
- **Safety:**
  - Every schema/table/column name in a request is checked against the catalogue before it is
    quoted into SQL; anything else is a 404. No identifier is interpolated without passing that check.
  - Each query runs in `BEGIN READ ONLY` with `SET LOCAL statement_timeout = '5s'`.
  - Server-only (React Server Component + server module); no client ever sends SQL.
- **Paging:** 50 rows, `LIMIT/OFFSET`; total via `count(*)` only when the table's `reltuples`
  estimate is under 100k, otherwise "~N rows".
- **Sort:** one column, asc/desc, validated as above.
- **Filter v1:** a single free-text box applied as `ILIKE` over text-typed columns. Per-column
  filters come with saved views.
- **Row detail:** a right-side drawer showing every column; `jsonb` pretty-printed in mono;
  `uuid`/timestamps in mono (metadata rule).
- **Writes:** none. Each row view links "edit in Studio" to the Studio table editor.

**Saved views (later, not this issue):** a `saved_views` row = `{schema, table, columns[], sort,
filter}`; rendered by the same browser. Recorded here so the browser's URL state is designed to map
onto it 1:1.

## 7. Error handling

| Failure | Behaviour |
|---|---|
| `tokens.json` v2 fails schema | `sync.ts` throws; vendored copy and `tokens.css` are untouched |
| Unknown schema/table/column in URL | 404 page, nothing hits the database |
| Query exceeds 5 s | Error state in the table area with the statement-timeout message; shell still renders |
| DB unreachable | Same error state; sidebar still renders (the registry query failing must degrade the sidebar to the static Home link — verify current behaviour in slice 3, it is not tested today) |
| Embedded tool down (502 from Traefik) | The frame shows Traefik's 502; header "open in new tab" link remains |

## 8. Testing (`bun test` is the gate)

- **Generator:** given a fixture `tokens.json` v2 → exact `tokens.css` output; v1 anchors land on
  their pinned steps; a missing step fails.
- **Schema:** `tokensSchema` accepts v2, still rejects unknown keys.
- **Data browser identifier guard:** unknown schema/table/column rejected; known ones quoted; an
  injection attempt (`users;drop…`) rejected before any SQL is built.
- **Registry checks:** migration test — `embed` without `embed_url` and `domain` without
  `schema_name` are rejected by the database.
- **Manual (verification-before-completion):** load each section through `:8088`, confirm Studio
  renders inside the frame, confirm no literal hex remains in `apps/web/src` (`grep -rE '#[0-9a-fA-F]{6}'`).

## 9. Delivery slices (each its own PR off `dev`)

1. **Brand repo:** `tokens.json` v2 with `scales.dark` + the OKLCH script + `check-tokens` update
   (mbaneshi-ir-site, its own issue).
2. **Tokens in mytodo:** schema v2, generator → `tokens.css`, `globals.css` mapping, brand fonts.
3. **Registry + shell:** migration, seeds, grouped sidebar, embed section, Traefik router + middleware.
4. **Data browser:** catalogue, guarded queries, list/sort/filter/drawer.

Only slice 2 depends on slice 1. Slices 3 and 4 are functionally independent of the tokens and can run in parallel with 1–2; they pick up the new look when slice 2 lands.

## 10. Out of scope

Light theme; saved views; writes from the native browser; auth on the platform (it is loopback +
tailnet only); phone access to the embedded tools (Traefik is loopback-bound, so on the phone the
embed sections show their fallback link); moving Templates into the registry.

## 11. Resolved in review (2026-10-02)

1. **Status colours:** badges, borders and icons only — never text. Gold stays the only text accent.
2. **Secondary surface:** `background-200` = ink2 `#2A2A2A` (no new value); the sidebar uses it.
