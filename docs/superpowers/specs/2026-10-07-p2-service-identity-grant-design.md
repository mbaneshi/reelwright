# P2.0 — Authenticated identity at the DB boundary: threat model and protocol design

- **Status:** **APPROVED v3** (2026-10-07): direction, D1, D4 and D6 approved; D3/H1 stays independent
  hardening. v3 adds the clarifications the owner asked for before coding (§4.1, §5.5, §5.6, §8). Built
  incrementally per §12. H1 is not part of P2.
- **Progress:**
  - G1: #371;
  - G2: #372;
  - G3: #376, live 2026-10-07 05:37 UTC, in shadow mode.
  - **G4 waits** for R1's shadow window (not before 2026-10-10) and the owner's go. G5 comes after G4.
  - Notes for each step: §13–§15.
- **Governing principle:** *hard security boundary, boring developer experience.* The smallest
  cryptographic boundary that closes P1's identity-claim problem. Not an HSM-style system.
- **Builds on:** P1, frozen (#366, `f4e2b78`). The runtime boundary stays exactly
  **`withDb → app_rls → RLS`**.
- **Design principle (owner, review of v1):** *Security must be strict at trust boundaries and invisible
  during ordinary development.*
- **Design question:** *What is the smallest cryptographic boundary that closes the P1 identity-claim
  problem without making normal development cumbersome?*

**What changed since v1:**
- **The base design is cut down to the minimum.** Explicit delegation tokens, separate presentation
  tokens, per-table scope caps and OS isolation for eve are out of it. Delegation is now a list inside
  the human grant (§5.3). The rest is optional hardening (§10).
- **Nothing in the developer API changes** (§4).
- **D3 (eve as its own OS user)** is an independent hardening project, not a P2 prerequisite.
- **There is no online issuer**, so availability isn't a new failure mode (§6, Q14).

---

## 1. The problem, the property and the invariant

**The P1 gap.** `withDb` binds identity with `set_config('request.jwt.claims', …)`, and a custom GUC is
unsigned. Any process holding the `app_rls` password can declare *any* principal in *any* org, and RLS
will enforce it faithfully. P1 proves *the DB executes under the declared identity*. It doesn't prove the
declaration is authorized.

**The security property P2 establishes (owner's wording):**
> A process cannot successfully act as a principal unless it possesses valid cryptographic
> authorization issued by the trusted authority for that principal, organization, audience and validity
> window.

**The invariant P2 adds on top of the frozen P1 boundary** (I-P2, enforced inside Postgres):

> In every transaction opened by `withDb`, the RLS identity functions return a principal
> `(subject, acting_principal, org)` **only if** `authz.assume` has, in that same transaction, verified
> a credential that:
> 1. is signed by a key that `authz.principal_keys` lists as **active** for the principal it asserts
>    (a service key may assert only its own service; only the human-identity issuer key may assert a
>    human);
> 2. names `aud = "mytodo:db"`, the `org`, and a validity window that contains the database's `now()`;
> 3. names subjects that are live members of that `org`.
>
> Otherwise the identity functions return `NULL`, and P1's RLS yields **no rows and no writes**.

P1's own invariants are unchanged:
- `app_rls` alone can do nothing;
- no BYPASSRLS in app paths;
- `@reelwright/db` exports no client;
- no hard-coded org;
- web code names no service principal.

I-P2 only replaces *where RLS gets its identity*: from an unsigned GUC to a verified, sealed one.

## 2. The trust root

| Authority | Asserts | Root of its own trust | Signing key |
|---|---|---|---|
| **Admin provisioning** (`explicitAdminDb`, `just auth-user`/`just auth-key`) | which public key belongs to which principal | the owner, at the terminal, holding `~/.secrets.admin` | none: it **registers** public keys in `authz.principal_keys` |
| **Web** (the human-identity issuer) | "this request is human *U* in org *O*" | a Supabase session verified with `getClaims()` plus `membershipsFor` (P1.4) | `K_web` |
| **Each service** (eve, worker, watcher) | "I am service *S*, acting in org *O*" | possession of its own private key, which admin registered | `K_eve`, `K_worker`, `K_watcher` |
| **Postgres** | the verdict | it is the boundary P1 already trusts | none. It holds only public keys (§5.4) |

- **No principal can sign for another.** The DB maps every `kid` to exactly one principal. A token signed
  under eve's `kid` that asserts the worker is rejected whatever its contents.
- **Humans are asserted only by web**, because web is the only process that verifies human sessions. A
  service never asserts a human on its own. It can only *carry* a human grant that web issued and that
  names the service as allowed to act (§5.3).

## 3. Requirements, split by kind

### 3.1 Security invariants: enforced, blocking, tested in CI

| # | Invariant | Enforced by |
|---|---|---|
| S1 | **Cross-org isolation:** a credential is valid for exactly the org it names; no transaction sees another org | signed `org` + live membership check + P1 RLS |
| S2 | **No service impersonation:** only the holder of `K_S` can act as service *S*; only `K_web` can assert a human | `kid → principal` binding in `authz.assume` |
| S3 | **No privileged DB access from app paths:** unchanged P1 (`app_rls` NOBYPASSRLS, admin hatch allowlisted) | P1, frozen |
| S4 | **No unauthorized delegation:** a service acts *for a human* only when web's human grant names that service, for that org, within its expiry | `act` list inside the web-signed grant |
| S5 | **Authentic attribution:** `created_by` and `actor` on written rows equal the verified principal | a trigger compares them with the sealed identity |

### 3.2 Infrastructure details, behind the boundary and never in application code
- signing and verification (Ed25519);
- key loading and `kid` lookup;
- grant construction: expiry, audience and `jti` are constants in one module;
- sealing the verified identity into the transaction;
- caching and refreshing credentials;
- dev and test key provisioning (automatic).

### 3.3 Optional hardening: valuable, independent, never a blocker (§10)
- **H1:** eve as its own OS user (was D3);
- **H2:** per-service DB scope caps;
- **H3:** credentials bound to a single transaction;
- **H4:** single-grant (`jti`) revocation list;
- **H5:** human grants anchored to the live Supabase access token;
- **H6:** shorter lifetimes;
- **H7:** an eve session ACL. This belongs to P2.4 and is tracked there.

## 4. Developer-facing API: unchanged

Ordinary application code today, and **the same code after P2**:

```ts
// web — server action / route / page (P1.4/P1.5, unchanged)
const ctx = await requireExecutionContext();
const rows = await withDb(ctx, (tx) => tx.select().from(tasks));

// eve tool (P1.6, unchanged)
execute: async (input, eve) => withDb(eveContext(eve.callId), (tx) => tx.insert(tasks).values({ … }))

// preproduction worker / watchers (P1.6, unchanged)
const store = new RlsStore(workerContext(org, cmd, runId));
const ctx = watcherContext("dl");
await withDb(ctx, (tx) => …);
```

**What changes is invisible:**
- **The context builders attach a credential.** `requireExecutionContext`, `routeContext`,
  `requirePageContext`, `eveContext`, `workerContext` and `watcherContext` already exist. They now attach
  an **opaque credential** to the context: a branded, non-enumerable field holding a function that
  produces the signed token.
- **`withDb` presents it.** It issues `select authz.assume($1)` as the first statement in place of
  today's two `set_config` calls. Its signature stays `withDb(ctx, fn)`.
- **A hand-built context fails closed.** An object literal shaped like `ExecutionContext` has no
  credential, so `withDb` refuses it before connecting. That's intended: identity can only come from a
  builder. A test guard enforces it.
- **The `ctx` fields stay readable** (`orgId`, `userId`, `actor`, …) for application logic. If they
  disagree with the credential, `withDb` throws, so they can't drift.

**Developers never:**
- choose an expiry, audience, nonce, algorithm or key;
- call a signing or verification function;
- read a key file;
- touch `authz.*`.

**Dev and test ergonomics:**

| Situation | What happens |
|---|---|
| `just dev` / `just svc-start` on a fresh machine | `just keys` (idempotent) generates any missing local keypairs and registers their public halves through the admin hatch. It's run automatically by the dev/start recipes. |
| `bun test` with a test DB | the agent/db/web fixtures (already shared since P1.6) generate ephemeral keys and register them in the test DB. Tests call the same builders as production. |
| a service starts without its key | startup fails with one line, *"no identity key for worker:preproduction — run `just keys`"*. It doesn't fail at the first query. |
| CI | the same fixtures. No secrets in CI: test keys are generated per run. |

### 4.1 Credential lifecycle: why `withDb` stays boring

All of this lives in one infrastructure module, `packages/db/identity/` (`keys.ts`, `credentials.ts`, `shadow.ts`, `index.ts`). `withDb` and the context
builders are its only callers; application code never imports it, and a guard test enforces that.

| Question | Answer |
|---|---|
| **Where is the 2-minute service credential created?** | Lazily, inside `withDb`, the first time a context for `(service, org, obo-grant)` is used. The context carries only an opaque *credential source* (which principal, which org, which human grant if any), not a token. |
| **Is it cached?** | Yes. A per-process cache keyed by `(service, org, obo jti)` holds the signed token and its `exp`. A hit costs a map lookup. Entries for a human grant are dropped once that grant expires, and the cache is capped (e.g. 256 entries, LRU). |
| **When is it refreshed?** | On the call path, never by a timer. When fewer than 60 s of validity remain, `withDb` re-signs (one Ed25519 signature, microseconds) before opening the transaction. No timers means nothing leaks in tests, CLIs or short-lived workers. |
| **Concurrent refresh?** | Single-flight: the cache stores the *promise* of the new token, so concurrent `withDb` calls await the same signature. A failed signing (e.g. key file gone) rejects every waiter and clears the entry, and the next call retries. |
| **Expiry during normal work?** | Can't happen mid-transaction: `assume` judges expiry once, at the start, and the 60 s refresh margin is double the 30 s clock skew, so every presented token has ≥ 60 s left. A later transaction just gets a refreshed token. **The one real limit is the human grant** (10 or 60 min), which a service can't refresh. If a tool or worker outlives it, its next transaction fails with `grant_expired`. That surfaces as an ordinary tool or run error, and the run parks for the next human action. Bounded human authority is the point. |
| **Does refresh need application code?** | No. Signing, caching, refresh and presentation all happen inside `withDb`. |
| **Is a normal `withDb()` call still boring?** | Yes, exactly as in §4: `withDb(ctx, tx => …)`. The developer sees the same function, the same `tx`, and the same errors as P1 (RLS denial → `42501`). Credential errors are `28000` with a reason code. |

**Human grants on the web side** are minted once per request, memoised for that request, and attached
by `requireExecutionContext`/`routeContext`/`requirePageContext`. They are never cached across requests
or users.

**Worker hand-off:** `spawnCli` (eve's and web's) passes the human grant to the child process in its
environment (`MYTODO_GRANT`), never in argv, so it never appears in `ps`. `workerContext` reads it.
The grant is already signed; the worker adds nothing but its own credential.

## 5. The protocol: the minimum that satisfies S1–S5

### 5.1 One token format
A compact JWS (`header.payload.signature`). Header `{alg:"EdDSA", kid}`. Only EdDSA is accepted, so
`none` and HS* are rejected.

### 5.2 Service credential: every service, every transaction (S2)
Signed by the service's own key:

| Claim | Value | Bound by |
|---|---|---|
| `iss` | the service slug, e.g. `"worker:preproduction"` | must equal the principal that `kid` is registered to |
| `org` | the org uuid | signed; the service must be a live member of it |
| `aud` | `"mytodo:db"` | constant |
| `iat`, `exp` | `exp − iat = 120 s` | DB `now()` ± 30 s |
| `jti` | uuid | audit |
| `obo` | *optional*: a human grant (§5.3), carried verbatim | verified separately |

The infrastructure builds one credential per process and org, caches it, and re-signs about every 60 s.
That's one Ed25519 signature a minute, not per query.

### 5.3 Human grant: web only (S2, S4)
Signed by `K_web`:

| Claim | Value |
|---|---|
| `iss` | `"mytodo:web"` (the `kid` must be registered to the human-identity issuer) |
| `sub` | human user uuid, from the verified session |
| `org` | from `membershipsFor`, the verified membership |
| `aud` | `"mytodo:db"` |
| `act` | services allowed to act for this human, in this org, until `exp`. For web's own requests `["web"]`. For a chat turn routed to eve `["agent:eve"]`. For a preproduction action `["agent:eve","worker:preproduction"]`. **Derived from the action type by one table in infrastructure, never chosen per call** |
| `iat`, `exp` | 10 min (chat turn / web request); 60 min (a preproduction action, so a spawned worker can finish) |
| `run` | *optional*: when web authorized an action on one run, the run id. The DB rejects use on any other run's rows |
| `jti` | uuid |

**How it's used:**
- **Web's own DB access:** web presents the human grant directly (`act` contains `"web"`).
- **eve or the worker acting for a human:** the service presents its own credential (§5.2) with the human
  grant in `obo`. The DB accepts it only if the service's `iss` is in `obo.act`, and the orgs are equal.
- **Delegation is exactly that list.** No service can add to it, extend `exp` or change `org`, because
  none of them holds `K_web`.

### 5.4 Verification and sealing: `authz.assume(token)`, SECURITY DEFINER

```
1  size ≤ 4 KB; parse; alg == EdDSA                       → else malformed
2  kid → authz.principal_keys: status active, within validity   → else unknown/revoked key
3  verify signature (Ed25519 in Postgres)                  → else bad signature
4  iss == principal registered for kid                      → else impersonation
5  aud == mytodo:db; now() within [iat−30s, exp+30s]; exp−iat ≤ max   → else audience / expired
6  if service credential with obo: verify obo by steps 1–5 against K_web;
   service iss ∈ obo.act; obo.org == org                     → else delegation refused
7  live checks: service ∈ org (P1 invariant); human (if any) ∈ org
8  hold the verified token for this transaction: set_config('authz.token', token, is_local)
```

- **"Sealed identity" means a token held for the transaction and re-verified on every read.** The RLS
  helpers read only `authz.principal()`, which re-verifies the held token in full (signature, key
  status, audience, validity at transaction start `now()`, live membership) and returns NULL on any
  failure.
  - A transaction that starts valid finishes valid.
  - A value planted with `set_config` is only as good as its own signature, so there is no unsigned
    path to an identity.
- **No seal secret exists** (G2 deviation from v3, §14). v3 planned an HMAC over the verified identity,
  keyed by a Vault secret. Re-verifying the token (~27 µs per statement) gives the same guarantee with no
  secret to store, rotate or restore.

**Measured precondition (spike, 2026-10-07, scratch `supabase/postgres:17.6.1.136`):** pgsodium's
`crypto_sign_verify_detached` accepted a Bun WebCrypto Ed25519 signature (`t`) and rejected a tampered
message (`f`).

### 5.5 Canonical example: owner starts a preproduction run from the web UI

**Step 1. Web issues a human grant** (signed by `K_web`, `kid: web-2026-10`). The web action already
resolved user `U` (owner) in org `O` from the verified session:
```json
{ "iss": "mytodo:web", "sub": "U", "org": "O", "aud": "mytodo:db",
  "act": ["web", "worker:preproduction"], "run": "R",
  "iat": 1791300000, "exp": 1791303600, "jti": "G1" }
```
`act` comes from the action type "preproduction start", via infrastructure's one table. Web uses the same
grant for its own write (the `content.runs` row) and passes it to the worker it spawns.

**Step 2. The worker signs its own service credential** (signed by `K_worker`,
`kid: worker-2026-10`), carrying web's grant untouched:
```json
{ "iss": "worker:preproduction", "org": "O", "aud": "mytodo:db",
  "iat": 1791300005, "exp": 1791300125, "jti": "C7", "obo": "<G1 compact JWS>" }
```

**Step 3. What Postgres verifies** (`authz.assume`, first statement of the worker's `withDb`):

| Check | Against | Passes because |
|---|---|---|
| outer signature | `kid worker-2026-10` → principal `worker@system`, status active | `K_worker` signed it |
| `iss` = registered principal | `worker:preproduction` ↔ `worker@system` | they match, so this isn't eve or anyone else |
| `aud`, `iat`/`exp` vs `now()` ± 30 s, lifetime ≤ 120 s | constants | fresh |
| inner signature | `kid web-2026-10` → the human-identity issuer | only web can sign humans |
| inner `aud`/`exp`, lifetime ≤ 60 min | constants | fresh |
| delegation | `worker:preproduction` ∈ `G1.act`, `G1.org = O` | web authorized this service in this org |
| live membership | `U` ∈ `O` (owner), `worker@system` ∈ `O` (member) | both are members |

**Step 4. The sealed principal** (valid for this transaction only):
```
subject = U  ·  acting_principal = worker@system  ·  org = O  ·  run = R
effective_role = min(owner, member) = member  ·  grant_jti = G1
```

**Step 5. The worker inserts its `angles` doc.** RLS allows it (`member` may write in `O`). The R3
trigger *derives* attribution from the seal:
`created_by = U`, `actor = 'worker:preproduction'`, `acting_principal = worker@system`, `grant_jti = G1`.
If application code passes a different `actor` or `created_by`, the insert raises. The DB, not the
caller, decides what is recorded.

**Same pattern elsewhere:**
- a watcher has no `obo`: subject = acting principal = `watcher@system`, role = its membership;
- web's own request: the grant is presented directly with `act ∋ "web"`, and acting principal = subject
  = `U`.

### 5.6 Three separate questions: identity → authorization → attribution

| Stage | Question | Decided by | Inputs | Output |
|---|---|---|---|---|
| **1. Authenticated principal** | *who* is acting, and for whom? | `authz.assume`, cryptographically | tokens + registered keys + live membership existence | the sealed `(subject, acting_principal, org, run, grant_jti)` |
| **2. Authorization** | *may* they do this? | P1 RLS policies, unchanged in shape | the sealed identity + `memberships` roles: `effective_role = min(subject role, acting principal role)`; `run` binding | allow / deny per row and command |
| **3. Attribution** | what is *recorded*? | the R3 trigger | the sealed identity only | `created_by`, `actor`, `acting_principal`, `grant_jti` |

**The rules that keep them apart:**
- Authentication never grants permissions. A valid credential for a `viewer` still can't write.
- Authorization never trusts declared fields. Policies read only the seal.
- Attribution is never supplied by the caller. It is derived, and a disagreeing value is an error, not a
  silent override.
- Taking the minimum of the two roles stops a confused deputy: eve acting for a `viewer` can't write,
  even though eve itself is a `member`.

## 6. The sixteen trust-root questions

1. **Who may issue grants?**
   - **Human grants:** only web (`K_web`), because web alone verifies human sessions.
   - **Service credentials:** each service, for itself only.
   - **Key registration:** only admin provisioning, through the audited admin hatch.
2. **Where do the signing keys live?** One private key per process, in its own file (mode 600) outside
   `~/.secrets`, loaded by that service's launchd wrapper; for example `K_web` only by `web-service.sh`.
   Public halves live in `authz.principal_keys`. Same-UID file permissions don't stop code execution as
   `bm` (§9); OS isolation is H1.
3. **Why can a compromised eve not mint a worker grant?**
   - **In the protocol:** acting as the worker needs a token whose `kid` is registered to
     `worker:preproduction`. eve holds only `K_eve`, and anything it signs is eve's.
   - **For a human-backed worker action:** that needs web's grant listing the worker. eve can't create
     or extend one.
   - **The limit:** this holds **against everything short of code execution as the OS user that can read
     `K_worker`'s file**. Closing that last gap is H1.
4. **Who verifies?** Postgres, in `authz.assume`, in every `withDb` transaction. eve's channel `AuthFn`
   may also verify human grants (P2.3) to return a clean 401 early, but it is not authoritative.
5. **What exactly is signed?** The full claim sets in §5.2 and §5.3, and the header with `kid`. The
   signature covers `base64url(header).base64url(payload)`, so every claim, including `org`, `act` and
   `exp`, is covered.
6. **How is service identity bound?** `kid → principal` in `authz.principal_keys`, written only by the
   admin hatch. The DB uses *its* record of the principal, not a claim. `iss` must agree with it.
7. **How is `org_id` bound?** `org` is a signed claim. The seal carries it, so RLS sees nothing else. Live
   membership of the service, and of the human if there is one, is checked in that org. Inside a `obo`
   both orgs must match.
8. **How is the audience bound?** `aud` is signed and must equal `"mytodo:db"`. A token minted for
   another relying party (for example eve's channel, if it ever gets its own audience) can't be used at
   the DB.
9. **`iat`/`exp`?**
   - Unix seconds, judged against the DB's `now()` with ±30 s skew.
   - Service credentials last 120 s and refresh automatically.
   - Human grants last 10 min, or 60 min for a preproduction action.
   - `exp − iat` is capped per type, so a validly signed long-lived token is still refused.
10. **Replay?**
    - A captured token can't change its org, audience, subject or acting service (all signed).
    - It's useless after `exp`.
    - It only works for a process that also holds the `app_rls` password.
    - Holding a token in a transaction gives nothing beyond presenting it: it is re-verified on every read.
    - Within its validity window, the same process type can reuse it. That is deliberate (one turn = many
      transactions). Tighter binding is H3.
11. **Delegation?** Only *human → listed services*, through `obo.act`, written by web from the action type.
    Same org, the same or earlier expiry, depth one. Services can't delegate to each other. `run` narrows
    it further when web sets it.
12. **Rotation?**
    - Each principal can have two active `kid`s.
    - `just auth-key rotate <principal>` registers a new key; the next service restart uses it.
    - After the maximum lifetime (60 min) the old `kid` is set `retired`.
    - Grants already in flight keep working until their own `exp`.
13. **Revocation?**
    - Set `status = revoked` on a `kid`. Every transaction re-verifies, so the next transaction fails;
      nothing is cached across transactions.
    - Revoking `K_web` kills every human grant at once.
    - Revoking a service key stops only that service.
    - Single-grant revocation is H4.
14. **Issuer unavailable?** There is no online issuer. Web signs inside the request it's already
    serving, and each service signs locally. If web is down, there are no new human grants, which also
    means no human requests; services keep running autonomously on their own credentials. If a key file
    is missing, that service fails at startup with a clear message.
15. **Verification failure?** Fail closed. `authz.assume` raises SQLSTATE `28000` with a reason code
    (`malformed`, `unknown_key`, `key_revoked`, `bad_signature`, `impersonation`, `bad_audience`,
    `expired`, `not_yet_valid`, `delegation_refused`, `not_member`), and the transaction aborts. Web
    returns 401/403, eve tools surface a tool error, workers exit non-zero, and the run is parked as
    failed. If `assume` was never called, the identity functions return NULL: zero rows and denied
    writes, exactly as in P1.
16. **Audit?**
    - On each attributed row: `created_by` (human, or service if autonomous), `actor` (the verified
      acting slug), and new **`acting_principal`** and **`grant_jti`**, all checked against the seal
      (S5).
    - No separate credential-use table: `grant_jti` on the row ties each write to its grant, and that is
      enough (owner: no permanent audit subsystem).
    - Rejections: a `RAISE LOG` with reason, `kid`, `jti` and `iss`. **Never the token itself.**

## 7. Threat model: ATTACK → SECURITY PROPERTY → MITIGATION → TEST

| # | Attack | Property defended | Mitigation | Test |
|---|---|---|---|---|
| A1 | **Compromised eve process** (code execution) | S1, S2, S4 | eve can't sign as another principal (`kid` binding); it can't mint or extend human grants (no `K_web`); it is bound to orgs it is a member of; the seal stops claim forgery; revoking `K_eve` stops it at the next transaction. **Residual:** if eve can read other key files (same OS user), it can sign as them; see §9 and H1 | T-impersonate (eve-signed token claiming worker → `impersonation`); T-revoke-eve |
| A2 | **Stolen grant** (from logs, a trace or the DB) | S2, S4 | a human grant alone is accepted only from web, or inside a service credential signed by a listed service; it is useless without the `app_rls` password and, for `obo`, without that service's key; it expires in ≤ 60 min; tokens are never logged | T-obo-wrong-service; T-expired; log-scrape guard (no `eyJ` tokens in logs) |
| A3 | **Forged grant** (attacker-made payload) | S2 | Ed25519 signature checked against the `kid`'s registered public key; `alg` pinned | T-forged (random key, valid shape → `unknown_key`/`bad_signature`); T-alg-none; T-alg-HS256-with-pubkey |
| A4 | **Modified grant** (a real token, altered claims) | S1, S2 | the signature covers header and payload | T-flip-payload-byte; T-flip-signature-byte |
| A5 | **Replayed grant** (reuse after the intended use) | S2 | `exp` checked against DB `now()`; the held token is re-verified on every read; within its window reuse is limited to the same org/audience/subject/acting service | T-expired; T-token-forged via `set_config` → no principal |
| A6 | **Cross-org replay** | S1 | `org` is signed and sealed; live membership is checked; `obo.org` must equal the credential's `org` | T-org-mismatch (org A grant, transaction tries B rows → 0 rows / `42501`); T-obo-org-mismatch → `delegation_refused` |
| A7 | **Cross-service replay** (one service's credential used by another) | S2 | `iss` must equal the `kid`'s principal; the attribution trigger stamps the *verified* acting principal | T-impersonate; T-actor-spoof (insert with `actor:'user'` under a service credential → raises) |
| A8 | **Confused deputy** (eve or the worker tricked into acting in another org or for another user, e.g. via tool arguments, model text or a spawn argument) | S1, S4 | the org and subject come only from the signed credential, never from tool input; `--org` to the worker must equal `obo.org`; `run` binding; the P1.6 guard keeps org out of tool schemas | T-confused-org (worker given `--org B` with an A grant → `delegation_refused`); T-run-mismatch; existing P1 guard tests |
| A9 | **Compromised issuer** (web process code execution) | S1 (bounded) | web can mint human grants only for `sub`s that are live members of the `org` (DB-checked), and it cannot sign as a service; revoking `K_web` kills every human grant. **Residual:** it can act as any member user; H5 (anchoring to the live Supabase token) narrows this to users with active sessions | T-web-mint-nonmember → `not_member`; T-revoke-web |
| A10 | **Signing-key compromise** (any key file leaked) | S2 | per-principal keys limit the blast radius to one principal; `kid` revocation takes effect at the next transaction; the DB holds only public keys, so a DB or backup leak mints nothing | T-revoked-kid → `key_revoked`; T-retired-kid → `key_retired` |
| A11 | **Key rotation during active grants** | availability without weakening S2 | two active `kid`s per principal; the old one is retired only after the maximum lifetime; in-flight tokens validate against their own `kid` | T-rotate: a token under the old `kid` passes while it is active, fails once retired; the new `kid` passes |
| A12 | **Clock skew** | correct expiry | DB `now()` is the only clock judged; ±30 s tolerance; host and DB share a clock (one machine); a lifetime cap stops far-future `exp` | T-skew: `iat = now+29 s` passes, `now+31 s` fails; T-lifetime-cap (`exp − iat` above max → refused) |
| A13 | **DoS against verification** | availability | a 4 KB cap before parsing; at most two Ed25519 verifications per transaction (about 0.1 ms in total, to be measured in G1); calling `assume` already requires the `app_rls` password and loopback reach; services sign once a minute, not per query; failures are cheap (cap → parse → `kid` lookup before the signature) | T-oversize → `malformed` without verifying; G1 benchmark: p99 overhead per transaction recorded in the spike report |

## 8. The frozen P1 boundary: what stays, and the amendments P2 needs

**Stays exactly:**
- `withDb(ctx, fn)`, its signature and its one-transaction model;
- `app_rls` (LOGIN NOINHERIT NOBYPASSRLS, `authenticated` with SET only);
- the RLS policies and their per-command shape;
- `explicitAdminDb` and its allowlist;
- every P1 guard.

**Amendments**, each flagged for explicit sign-off. All of them strengthen the boundary; none weakens it:

| # | Amendment | Why |
|---|---|---|
| R1 | The `authz` helpers (`is_member`, `has_role`, `member_org_ids`, `org_ids_with_role`) read the sealed identity instead of `auth.uid()` | this *is* the P1 gap |
| R2 | Inside `withDb`, `select authz.assume($credential)` replaces the two `set_config` claim calls | binds every transaction to a verified credential |
| R3 | The attribution trigger: `created_by`, `actor` and the new `acting_principal`/`grant_jti` must match the seal | makes 0018's mandatory attribution *authentic* (S5) |
| R4 | `membershipsFor` (the read that happens before a context exists) presents a web-signed, subject-only grant | today it binds an unsigned `sub` |

**Shadow mode is transitional, and it is deleted when it ends.**
- **Where it lives:** G3 only. `withDb` presents the credential *and* still sets the P1 claims; `assume`
  verifies, compares its result with the claims, and on any rejection or mismatch emits one
  `RAISE LOG 'p2-shadow …'`. RLS still decides on the P1 claims.
- **What it doesn't add:** no table, no dashboard, no flag that outlives G4.
- **How it ends:** the G4 PR that flips R1–R4 deletes the shadow branch and the P1 `set_config` calls
  together.

**Each amendment has a small, measurable exit criterion.** G4 merges only when all four hold:

| # | Exit criterion |
|---|---|
| R1 | P1's RLS isolation suite passes with the helpers reading only `authz.principal()`, **plus** T-token-forged passes, **plus** shadow logs show 0 rejects and 0 mismatches over ≥ 3 days, **with real traffic from each of the four principal kinds** (web, eve, worker, watcher) during the window: an `OK` line from the running service, not a probe script. Zero errors with no traffic doesn't count |
| R2 | every suite passes with `set_config('request.jwt.claim…')` removed, and a guard test finds no `request.jwt.claim` in `packages/db` outside migrations and tests |
| R3 | T-actor-spoof passes; all 7 attributed tables carry the trigger; every live row written after G4 has non-null `acting_principal` and `grant_jti` (one SQL count = 0 nulls) |
| R4 | live sign-in → `/api/whoami` works with the signed subject-only grant, **plus** a test shows an unsigned `membershipsFor` returns nothing |

## 9. The compromised-eve case, stated plainly

| Level | What the attacker keeps | What is cryptographically prevented |
|---|---|---|
| **L1: model or prompt compromise** (injection, jailbroken router; code intact) | eve's tools, within the current turn's human grant (that org, those `act` services, ≤ 10–60 min), behind eve's approval gates | another org; another user; acting as a service not listed; extending expiry; forged attribution (S5) |
| **L2: code execution inside eve, other key files unreadable** (needs H1) | `K_eve` and eve's `app_rls` password; every human grant eve currently holds, until each expires; acting in orgs eve belongs to | minting human grants; acting as the worker or watchers; extending any grant; BYPASSRLS. Rows record `acting_principal = eve@system`, so the trail is accurate. Revoking `K_eve` stops it at the next transaction |
| **L3: code execution as OS user `bm`** (today's deployment) | everything `bm` can read, which includes `~/.secrets.admin` (BYPASSRLS) and all key files | nothing beyond L2's forensic trail. **This is a pre-existing property of the deployment, not something P2 introduces or can fix with cryptography** |

**What P2 does deliver, without H1:**
- it closes L1 and every non-RCE class: stolen, forged, modified, replayed, cross-org and cross-service
  tokens, confused deputies, buggy context construction;
- a revocation path that works at the next transaction;
- authentic attribution.

**H1** raises the L3 line to L2. It is worth doing, but it's a separate project and **not a P2 blocker**.

## 10. Optional hardening (independent; none blocks P2)

| # | Hardening | Gains | Cost |
|---|---|---|---|
| H1 | eve as its own macOS user (was D3) | L3 → L2 for eve | a LaunchDaemon with `UserName`, its own Claude Code login, shared data paths through a group |
| H2 | per-service DB scope caps (e.g. watchers may insert only `content_assets` of `dl`/`obs_recording` type) | shrinks the damage a stolen service key can do | a policy clause per table |
| H3 | credentials bound to one transaction (DB-issued challenge, or `jti` single-use for writes) | closes reuse within the validity window | one extra round trip per transaction |
| H4 | single-grant revocation (`authz.revoked_grants`) | kills one leaked grant without rotating a key | one indexed lookup |
| H5 | human grants anchored to the live Supabase access token | a compromised web can act only as users with live sessions | GoTrue secret verification in the DB |
| H6 | shorter lifetimes | a smaller replay window | more frequent signing |
| H7 | eve session ACL (session → run → org) | stops session hijack across orgs | already planned as P2.4 |

## 11. Decisions for review

| # | Decision | Recommendation |
|---|---|---|
| D1 | Revise N2 from an HS256 shared secret to Ed25519, with per-principal keys verified in Postgres | **approved** |
| D2 | DB Ed25519 via pgsodium, or per-principal HMAC keys in Vault as the fallback | **D2a, pgsodium**, behind one wrapper + CI canary (§13.5) |
| D4 | Approve amendments R1–R4, behind shadow mode | **approved**: shadow mode is transitional, with an exit per R (§8) |
| D5 | Lifetimes: service 120 s (auto-refreshed); human 10 min / 60 min for preproduction | yes |
| D6 | Web's own DB access uses the same verified path (`act:["web"]`) | **approved** |
| D3 → H1 | eve as its own OS user | **independent hardening, not part of P2** (owner) |

## 12. Sequence (each step is its own reviewed PR)

1. **G1, spike (no repo code):**
   - pgsodium's support status;
   - per-transaction overhead of `assume` + seal (p50/p99);
   - U7 (eve `onMessage` auth on continuation turns).
2. **G2, schema and the DB function:**
   - `authz.principal_keys`, `assume`, the seal, the new helpers (not yet wired into policies);
   - `just keys` / `just auth-key`;
   - the full test suite below, run against the function.
3. **G3, infrastructure in the context builders and `withDb`:** credentials attached and presented; shadow
   mode (verify and log, P1 claims still decide). No application code changes; existing tests stay as
   they are.
4. **G4, enforce:** R1–R4 flip in a migration with a down file. The `set_config` claims are removed.
5. **G5, eve channel `AuthFn`** (early 401), together with P2.4's route-handler proxy.

**The test suite (G2), one test per row of §7:**

| Group | Tests |
|---|---|
| Forged / modified / wrong key or algorithm | forged; flip-payload; flip-signature; `alg:none`; HS256 with the public key; unknown `kid` |
| Wrong identity or target | impersonate; wrong `aud`; org mismatch; obo org mismatch; obo wrong service; confused-org; run mismatch |
| Expiry and keys | expired; skew ±; lifetime cap; revoked `kid`; retired `kid`; rotate |
| Held token and attribution | token forged via `set_config`; actor spoof |
| Membership and issuer | non-member; web minting for a non-member |
| Input handling | oversize; missing credential (`withDb` refuses; raw `app_rls` → no principal) |

All of them run in CI against a migrated scratch DB, with keys generated per run.

## 13. G1 spike results (2026-10-07)

**Setup:** a scratch `supabase/postgres:17.6.1.136` container (the live image), with a throwaway
`assume` + seal prototype in plpgsql (not in the repo), driven from Bun 1.3.14 with `postgres` 3.4.9
(`prepare: false`, as in production). Each latency figure is 2,000 sequential transactions on one
connection.

### 13.1 pgsodium support status: affects D2

- **Supabase's docs**
  ([pgsodium](https://supabase.com/docs/guides/database/extensions/pgsodium)) say: *"Supabase does not
  recommend the usage of pgsodium as it will be deprecated. Use Supabase Vault instead."* The named
  problems are Server Key Management and Transparent Column Encryption. We would use neither; we need
  only `crypto_sign_verify_detached`, a thin libsodium binding. The deprecation still covers the whole
  extension.
- **What the image has:**
  - `pgsodium` 3.1.8 available (not installed);
  - `pgcrypto` 1.3 installed (HMAC/digest, **no Ed25519**);
  - `supabase_vault` 0.3.1 installed. Its own encryption is built in (`vault._crypto_aead_det_encrypt`),
    so it doesn't need pgsodium.
  - `plv8` is not available, and `pg_tle` 1.4 doesn't help without it.
- **Consequence:** Ed25519 inside Postgres means pgsodium on this image. This needs an owner decision
  (D2, §13.4).

### 13.2 Cost

| Measurement | Result |
|---|---|
| Ed25519 verification in Postgres (pgsodium) | **26.5 µs** each (10,000 in 265 ms) |
| HMAC-SHA256 in Postgres (pgcrypto) | **0.7 µs** each (10,000 in 7 ms) |
| Ed25519 signing in Bun (WebCrypto) | **20.3 µs** per token |
| Transaction, **P1** (two `set_config` claims + a statement) | p50 **0.431 ms**, p99 0.949 ms |
| Transaction, **P2 prototype** (`assume`: parse, `kid` lookup, verify, checks, seal + a `uid()` read) | p50 **0.507 ms**, p99 0.880 ms |
| P2 prototype + 100 per-row `uid()` calls (unmemoised: MAC recomputed per row) | p50 0.814 ms, p99 1.145 ms |

**Reading:**
- P2 adds about **0.08 ms p50 per transaction**, which is noise next to network round trips.
- The one cost to design for is per-row identity reads. The real helpers are already set-returning and
  evaluated once per statement (P1.2), but `authz.uid()` must memoise the verified seal per transaction
  (G2 requirement).
- Client signing is ~20 µs, once per credential refresh (about once a minute per process): negligible.

### 13.3 Prototype correctness (same harness)

| Case | Result |
|---|---|
| tampered signature | `28000 bad_signature` |
| unknown `kid` | `28000 unknown_key` |
| `iss` ≠ principal registered for the `kid` (eve claiming worker) | `28000 impersonation` |
| expired | `28000 expired` |
| forged seal via `set_config` | `uid()` = NULL |
| seal copied from a committed transaction into a new one | `uid()` = NULL |

### 13.4 U7: eve per-turn auth (affects G5 only)

- **Resolved from eve 0.54.3's docs:**
  - `ctx.session.auth.current` is *"the caller of this turn"*;
  - when a person resumes a session, `auth.current` becomes that person, while `auth.initiator` stays
    pinned (`docs/tools/human-in-the-loop.md`, `docs/patterns/multi-tenant-memory.md`).
  - So a human grant verified by the channel `AuthFn` on each request is the identity of that turn.
- **Still empirical, and the first test of G5:** the approval-continuation request (`inputResponses`)
  carries a fresh grant that replaces `auth.current`.
- **Note for G5:** if the grant is stamped into `attributes`, eve persists it in its workflow data.
  That's acceptable under S2 (useless without `K_eve`, expires in ≤ 60 min), but G5 should store only
  the `jti` plus the grant in memory if eve's API allows it.

### 13.5 Decision needed before G2: D2

| Option | Security vs. approved D1 | Supportability | Recommendation |
|---|---|---|---|
| **D2a** Ed25519 via pgsodium (`crypto_sign_verify_detached` only) | as approved: the DB holds only public keys | **pending deprecation**. We pin the image, so the risk lands at a future image upgrade. Contain it: one wrapper `authz.verify_ed25519(msg, sig, pub)` is the only call site, plus a CI canary test that fails when the extension or function goes missing | **recommended**: keeps D1 exactly; the swap cost is confined to one function |
| D2b HMAC-SHA256 per principal, secrets in Vault, verified with pgcrypto | same against any *application-process* compromise (each service holds only its own secret; only web holds web's). The verifier (the DB) could mint, but the DB is already the trust anchor. Vault-encrypted secrets aren't usable from a `pg_dump` alone. eve's early check (G5) would no longer be able to verify human grants itself | fully supported (Vault is Supabase's recommended path) | fallback; would amend approved D1 |

**Recommendation: D2a.** Swapping to D2b later is a change to one SQL function plus key format, and it
needs no application change. The developer API is identical either way.

**Decision (2026-10-07): D2a.** The owner re-confirmed D1 (Ed25519) and "proceed", and pgsodium is
the only Ed25519 verifier on this image. It is contained behind `authz.verify_ed25519` plus a CI canary.

## 14. G2 implementation notes (2026-10-07)

**Shipped (migration 0019, not wired in; P1 policies still read `auth.uid()` until G4):**
- `pgsodium`, used only through `authz.verify_ed25519`;
- `authz.principal_keys`: RLS on, no grants to any app role, written only by `just auth-key`;
- `authz.verify_jws`, `authz.verify_credential`, `authz.assume`;
- `authz.principal()` and the accessors `subject()`, `acting_principal()`, `org()`, `actor()`;
- the token encoder `packages/db/identity/jws.ts` (infrastructure; G3 wires it into the builders).

**Deviation from v3:** no HMAC seal and no Vault secret (§5.4). The guarantee is the same, with one fewer
secret.
- A Vault secret is encrypted with the instance's own key. A restore into a fresh container, as in
  `just restore-drill`, would also have needed that secret re-provisioned.
- Re-verification costs ~27 µs per statement.

**Tests:** `packages/db/test/authz-assume.test.ts` has 33 tests:
- the D2a canary;
- the happy paths, including the §5.5 example;
- the effective-role minimum;
- `principal()`, including forged tokens;
- the app role's reach;
- 26 attacks from §7, each asserting its exact `28000` reason code.

The P1.2 manifest test now pins all 16 `authz` functions:
- every one has an empty `search_path`;
- none is callable by `anon`;
- `authenticated` can call only the entry points;
- definer rights only where keys or memberships are read.

**Carried to G4:** policies must call the accessors as `(SELECT authz.subject())` and similar, so the
re-verification runs once per statement (an InitPlan), as P1.2 already does with `auth.uid()`. The R3
trigger is per row; bulk inserts pay ~27–55 µs per row.

**Not applied to the live DB in G2.** 0019 goes live in G3, together with the code that uses it.

## 15. G3 implementation notes (2026-10-07)

**Shipped:**
- `packages/db/identity/`:
  - `keys.ts`: one key file per principal in `~/.config/mytodo/keys`, mode 600;
  - `credentials.ts`: the §4.1 lifecycle (lazy, cached, refreshed with ≥ 60 s to spare, single-flight, no timers);
  - `shadow.ts`: transitional;
  - `index.ts`: the `@reelwright/db/identity` seam.
- The four builders attach credentials. Web uses `asVerifiedHuman`; eve and the watchers use `asService`; the worker uses `asService` and adds web's grant from `MYTODO_GRANT`.
- `withDb`/`withSql` present the credential in a savepoint (shadow).
- `just keys` creates and registers keys. A guard allows only the builders to import `@reelwright/db/identity`.

**A key file names its principal** (`{kid, slug, principalId, …}`), so a service knows who it is from
its own key. This also **fixes a P1.6 defect found while wiring G3**:
- `web-service.sh` unsets the service ids, so a worker spawned from the web UI inherited no
  `MYTODO_WORKER_PRINCIPAL_ID` and died at startup ("the pre-production worker has no identity").
  Nothing hit it: no run had been started since the P1.6 rollout.
- The worker now falls back to its key file, and web passes only web's signed grant.

**Shadow log** (stderr; eve and web land in `<data dir>/logs/*.log`):
- `[p2-shadow] OK actor=…`: once per actor per process (coverage);
- every `REJECT` / `MISMATCH`: R1's exit criterion is zero of these;
- `NO-CREDENTIAL` / `NO-KEY` / `UNAVAILABLE`: once each.

**Not in G3:** R4 (`membershipsFor` with a signed, org-less grant) needs a small verifier extension and
lands with G4.

**Live rollout (2026-10-07):**
- **Steps:**
  - backup `20261007T053632Z`;
  - 0019 applied (pgsodium 3.1.8); `verify 19` reports the schema identical;
  - `just keys` registered 5 keys (`*-20261007`);
  - eve and web restarted.
- **Checks:** restore drill PASS (`20261007T053751Z`, recreates pgsodium); `check-exposure` PASS; 0 rejects or mismatches. Evidence is on #369.
- **Correction, recorded the same day:**
  - The rollout's OK lines for eve and the two watchers came from a one-off probe script. The script ran their real context builders with the live keys and DB, but it was not the running services.
  - Only web and the worker (`just preprod sweep`) produced OK lines as real processes.
  - Hence R1's "real traffic per principal kind" wording above: the window counts only once each kind has an `OK` line from its own service.
