// A small AvalAI HTTP client for the generators (#233). Raw fetch, no SDK: the image, speech and
// chat-image routes are three different response shapes, and a fake base URL makes every test
// offline. The key is read from AVALAI_API_KEY at call time and only ever goes into the
// Authorization header — never into a result, a log line or a file.
//
// Every call goes through the shared spend log and budget guard from @reelwright/models (#232): the
// guard runs before the request (Telegram alert at 80% of the monthly cap), and a `call` record
// with an estimated cost is appended after it, so images and speech count toward the same budget
// as the agent's model calls. Media has no local fallback, so at 95% a media call is refused with
// a clear error instead of being rerouted. The avalai-request-id and usage are also kept in the
// producer's result (and so in content_assets).

import { appendRecord, checkGuard, estimateUnits } from "@reelwright/models";

export const baseUrl = () => (process.env.AVALAI_BASE_URL || "https://api.avalai.ir").replace(/\/+$/, "");

export type Call = {
  status: number;
  /** AvalAI's id for the call; the key for /user/v1/transactions/lookup (exact cost). */
  requestId: string | null;
  seconds: number;
  json?: any;
  bytes?: Buffer;
  /** A short, key-free description of a failed call. */
  error?: string;
  /** True when the budget guard refused the call (no request was sent). */
  budget?: boolean;
};

/** The spend-log job name for a route: "image" or "speech". */
export function jobFor(path: string): string {
  return path.includes("/audio/") ? "speech" : "image";
}

/** Token usage for the spend estimate: from the JSON usage block, or, for raw WAV speech, from the
 *  audio length (~25 audio tokens per second) and the text length (~3 characters per token). */
export function usageOf(call: Pick<Call, "json" | "bytes">, body: any): { input?: number; output?: number } {
  const u = call.json?.usage;
  if (u) return { input: u.input_tokens ?? u.prompt_tokens, output: u.output_tokens ?? u.completion_tokens };
  if (call.bytes) {
    const seconds = Math.max(0, call.bytes.length - 44) / (24_000 * 2); // 24 kHz, 16-bit, mono
    return { input: Math.ceil(String(body?.input ?? "").length / 3), output: Math.ceil(seconds * 25) };
  }
  return {};
}

function key(): string | null {
  return process.env.AVALAI_API_KEY || null;
}

/** POSTs JSON; `expect: "bytes"` for routes that answer with raw audio. Never throws. */
export async function post(path: string, body: unknown, opts: { expect?: "json" | "bytes"; timeoutMs?: number; fetchImpl?: typeof fetch } = {}): Promise<Call> {
  const k = key();
  if (!k) return { status: 0, requestId: null, seconds: 0, error: "AVALAI_API_KEY is not set (add it to ~/.secrets and restart the process)." };
  const model = String((body as any)?.model ?? "unknown");
  const job = jobFor(path);
  try {
    const g = await checkGuard({ name: job, critical: false });
    if (!g.allowAvalai) {
      const pct = Math.round(g.state.ratio * 100);
      return { status: 0, requestId: null, seconds: 0, budget: true,
        error: `AvalAI budget guard: ${pct}% of ${g.state.budget} units spent in ${g.state.month}; ${job} calls pause at 95% (no local fallback for media). Raise AVALAI_MONTHLY_BUDGET_UNITS or wait for next month.` };
    }
  } catch (e) {
    return { status: 0, requestId: null, seconds: 0, budget: true, error: `AvalAI budget guard failed: ${(e as Error).message}` };
  }
  const f = opts.fetchImpl ?? fetch;
  const t0 = Date.now();
  const record = (call: Call): Call => {
    if (!call.requestId) return call; // nothing reached AvalAI's billing
    try {
      const usage = usageOf(call, body);
      appendRecord({ type: "call", ts: new Date().toISOString(), job, model, request_id: call.requestId, usage, estimate_units: estimateUnits(model, usage) });
    } catch (e) {
      console.error(`[generate] spend log not written: ${(e as Error).message}`);
    }
    return call;
  };
  let res: Response;
  try {
    res = await f(`${baseUrl()}${path}`, {
      method: "POST",
      headers: { authorization: `Bearer ${k}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 180_000),
    });
  } catch (e) {
    return { status: 0, requestId: null, seconds: (Date.now() - t0) / 1000, error: `AvalAI unreachable: ${(e as Error).message}` };
  }
  const requestId = res.headers.get("avalai-request-id");
  const seconds = (Date.now() - t0) / 1000;
  if (!res.ok) {
    const text = (await res.text().catch(() => "")).slice(0, 500);
    return record({ status: res.status, requestId, seconds, error: `HTTP ${res.status}: ${text.replaceAll(k, "<key>")}` });
  }
  if (opts.expect === "bytes") return record({ status: res.status, requestId, seconds, bytes: Buffer.from(await res.arrayBuffer()) });
  try {
    return record({ status: res.status, requestId, seconds, json: await res.json() });
  } catch (e) {
    return record({ status: res.status, requestId, seconds, error: `unreadable JSON: ${(e as Error).message}` });
  }
}

export type Cost = { id: string; model?: string; unit: number; irt: number; source?: string };

/** Exact cost per call. AvalAI books a transaction up to ~30 s (sometimes longer) after the call,
 *  so a missing id means "not booked yet", not "free". */
export async function lookupCosts(ids: string[], fetchImpl: typeof fetch = fetch): Promise<Cost[] | { error: string }> {
  const k = key();
  if (!k) return { error: "AVALAI_API_KEY is not set." };
  try {
    const res = await fetchImpl(`${baseUrl()}/user/v1/transactions/lookup`, {
      method: "POST",
      headers: { authorization: `Bearer ${k}`, "content-type": "application/json" },
      body: JSON.stringify({ transaction_ids: ids }),
    });
    const j: any = await res.json();
    const rows: any[] = Array.isArray(j) ? j : j.data ?? j.transactions ?? [];
    return rows.map((t) => ({
      id: t.id ?? t.transaction_id, model: t.model,
      unit: Number(t.cost?.unit ?? 0), irt: Number(t.cost?.paid_irt ?? 0) + Number(t.cost?.paid_grant_irt ?? 0),
      source: t.cost?.source,
    }));
  } catch (e) {
    return { error: (e as Error).message };
  }
}
