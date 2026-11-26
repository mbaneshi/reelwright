# @reelwright/models — which model does each job (#232)

Owner decision 2026-10-05 (ledger `d-016`, proposed): the AvalAI API is the default provider and
local Ollama is the fallback. One table, `jobs.ts`, says for each job which models to try, in order:

| Job | Chain | Critical | Used by |
|---|---|---|---|
| `orchestrator` | `avalai:gpt-6-luna` → `ollama:gemma4:26b` | yes | eve's root model (`apps/agent/agent/agent.ts`) |
| `draft` | `avalai:deepseek-v4.1-flash` → `ollama:gemma4:26b` | no | preproduction's `avalai` backend |

The claude CLI isn't in the table: writer, critic and research stages stay on it.

- **Fallback.** `languageModel(job)` is a plain AI SDK `LanguageModel` (spec v4). It tries each item
  in order and moves on when a call throws or a stream errors before its first part. When nothing
  answers it throws one error naming every attempt (a missing `AVALAI_API_KEY` included).
- **Spend log.** Every AvalAI call is appended to `<data dir>/spend/avalai-YYYY-MM.jsonl`: job,
  model, the `avalai-request-id` header, token usage and an estimate from `prices.ts`.
  `reconcile()` later fills the exact cost from `POST /user/v1/transactions/lookup` (it lags ~30 s).
- **Budget guard.** Against `AVALAI_MONTHLY_BUDGET_UNITS` (default 10, the key's own cap):
  - at 80%, one Telegram message to the owner's approval chat, through `~/bin/outbox-lib.ts`;
  - at 95%, a second message, and non-critical jobs skip AvalAI and use Ollama. Critical jobs keep
    AvalAI until a call fails.

  Each alert is sent once per month. One that fails to send is retried on the next call.
- **Don't trust `remaining_unit`.** `/user/v1/credit` returns `0.0` there while `remaining_irt` is
  right, so units are `remaining_irt / exchange_rate` (probe 2026-10-05).

## Environment (names only — values live in `~/.secrets`, never in the repo)

| Variable | Meaning |
|---|---|
| `AVALAI_API_KEY` | The AvalAI key. Required for AvalAI; without it every job runs on Ollama, with a loud log line |
| `AVALAI_MONTHLY_BUDGET_UNITS` | Monthly cap for the guard (default `10`) |
| `MYTODO_MODEL_<JOB>` | Override a job's chain, e.g. `MYTODO_MODEL_ORCHESTRATOR="avalai:gemini-3.8-flash,ollama:gemma4:26b"` |
| `MYTODO_SPEND_DIR` / `MYTODO_DATA_DIR` | Where the spend log lives (default `<data dir>/spend`) |
| `OLLAMA_HOST` | Ollama base URL (default `http://127.0.0.1:11434`) |
| `OUTBOX_LIB` | Path to `outbox-lib.ts` for alerts (default `~/bin/outbox-lib.ts`) |

A process started before the key was added (e.g. a running `eve dev`) doesn't see it: restart it.

## Why these models

Routing evals (`apps/agent/evals/routing`, 3 cases), 2026-10-05:
- `gpt-6-luna` and `gemini-3.8-flash` both passed 3/3.
- Exact cost for the run was 0.001034 units against 0.034459, so luna is the orchestrator.

Every current pick reports `supports_reasoning`, so JSON-mode calls get a generous output cap
(`~/aval-ai/MASTERY.md`, "Reasoning-default models eat your token budget").

## Visibility (#266)

- Every model call writes a `call` record with its `provider` (`avalai` | `ollama` | `claude-cli`), the
  model the provider *reports* (`model_answered`, set when it differs, which catches silent swaps), and
  `ms`. Ollama and claude-cli records are `notional: true`: shown on the Spend page, never counted
  against `AVALAI_MONTHLY_BUDGET_UNITS` (`billable()`).
- `summary.ts`: pure aggregation (`summarize`, `replyMeta`, `percentile`), used by the web app's
  `/spend` page and the chat routes' `meta` on the `done` event.
- `bun packages/models/cli.ts reconcile | summary`. Reconcile fills exact costs; it's run every
  10 min by `infra/launchd/<label-prefix>.spend-reconcile.plist` once that's installed.
