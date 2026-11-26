// Thin client for DL Sidecar — the local universal downloader in ~/dl (Rust daemon,
// HTTP API on 127.0.0.1:17651, documented in ~/dl/docs/api.md). mytodo reuses it rather
// than re-implementing downloading (ledger d-005 / d-003). Same shape as @reelwright/obs:
// stateless calls, errors written for the chat reader.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const DEFAULT_URL = "http://127.0.0.1:17651/api/v1";
const TOKEN_FILE = join(homedir(), "Library", "Application Support", "DL Sidecar", "token");

export interface Resource {
  id: string;
  kind: string;
  title: string;
  label: string;
  filename: string;
  size: number | null;
  size_estimated: boolean;
  duration_seconds: number | null;
  supported: boolean;
  unsupported_reason: string | null;
  details: Record<string, unknown>;
}

export interface Discovery {
  id: string;
  status: "running" | "completed" | "failed";
  target: { url: string; host: string; title: string | null };
  resources: Resource[];
  error: { message: string; hint: string | null } | null;
}

export interface Job {
  id: string;
  status: "discovered" | "queued" | "running" | "paused" | "completed" | "failed" | "cancelled";
  url: string;
  title: string;
  filename: string;
  destination: string;
  output_path: string | null;
  engine: string;
  kind: string;
  bytes_total: number | null;
  bytes_downloaded: number;
  speed: number;
  eta_seconds: number | null;
  progress: number | null;
  error: { message: string; hint: string | null } | null;
  created_at: string;
  finished_at: string | null;
  discovery_id: string | null;
}

export interface Clip {
  start: number;
  end: number;
}

// ─── pure helpers (unit-tested) ────────────────────────────────────────────────

/** "10:00" / "1:02:03" / "90" → seconds. */
export function parseTimestamp(s: string): number {
  const parts = s.trim().split(":");
  const bad = () => new Error(`"${s}" isn't a time — use 10:00, 1:02:03 or seconds.`);
  if (parts.length === 0 || parts.length > 3) throw bad();
  let total = 0;
  for (const p of parts) {
    const v = Number(p);
    if (p.trim() === "" || !Number.isFinite(v) || v < 0) throw bad();
    total = total * 60 + v;
  }
  return total;
}

export function pickAudio(resources: Resource[]): Resource | null {
  return resources.find((r) => r.supported && r.kind === "audio") ?? null;
}

/** Requested language first, then creator-made tracks before auto-generated ones. */
export function pickTranscript(resources: Resource[], language?: string): Resource | null {
  const ts = resources.filter((r) => r.supported && r.kind === "transcript");
  if (ts.length === 0) return null;
  const lang = (r: Resource) => String(r.details.subtitle_lang ?? "").toLowerCase();
  const auto = (r: Resource) => r.details.subtitle_auto === true;
  const ranked = [...ts].sort((a, b) => Number(auto(a)) - Number(auto(b)));
  if (language) {
    const want = language.toLowerCase();
    const hit = ranked.find((r) => lang(r) === want || lang(r).startsWith(`${want}-`));
    if (hit) return hit;
  }
  return ranked[0];
}

function formatBytes(n: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let v = n;
  let i = 0;
  while (v >= 1000 && i < units.length - 1) {
    v /= 1000;
    i++;
  }
  return i === 0 ? `${n} B` : `${v >= 100 ? v.toFixed(0) : v.toFixed(1)} ${units[i]}`;
}

function formatDuration(sec: number): string {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** One line per resource — small enough for a chat context window. */
export function summarizeResources(resources: Resource[], max = 25): string[] {
  const lines = resources.slice(0, max).map((r) => {
    const parts = [r.id, r.kind, r.label];
    if (!r.supported) {
      parts.push(`unsupported: ${r.unsupported_reason ?? "protected"}`);
      return parts.join(" · ");
    }
    if (r.size != null) parts.push(`${r.size_estimated ? "~" : ""}${formatBytes(r.size)}`);
    if (r.duration_seconds) parts.push(formatDuration(r.duration_seconds));
    return parts.join(" · ");
  });
  if (resources.length > max) lines.push(`…and ${resources.length - max} more`);
  return lines;
}

interface Failure {
  unreachable?: boolean;
  status?: number;
  body?: { error?: { code?: string; message?: string; hint?: string | null } } | null;
}

export function chatError(f: Failure): Error {
  if (f.unreachable) return new Error("DL Sidecar isn't running — start it with `dl service start`.");
  if (f.status === 401) {
    return new Error("DL Sidecar rejected the token — run `dl service restart`, or set DL_SIDECAR_TOKEN.");
  }
  const e = f.body?.error;
  if (e?.message) return new Error(e.hint ? `${e.message} ${e.hint}` : e.message);
  return new Error(`DL Sidecar failed (HTTP ${f.status ?? "?"}).`);
}

// ─── I/O ───────────────────────────────────────────────────────────────────────

function baseUrl(): string {
  return (process.env.DL_SIDECAR_URL ?? DEFAULT_URL).replace(/\/$/, "");
}

/** Read per call: a daemon reinstall that rotates the token never needs a mytodo restart. */
function token(): string {
  const fromEnv = process.env.DL_SIDECAR_TOKEN?.trim();
  if (fromEnv) return fromEnv;
  try {
    return readFileSync(TOKEN_FILE, "utf8").trim();
  } catch {
    throw new Error("DL Sidecar isn't installed (no token file) — run ./scripts/install.sh in ~/dl.");
  }
}

async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}${path}`, {
      method: init.method ?? "GET",
      headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("DL Sidecar isn't installed")) throw err;
    throw chatError({ unreachable: true });
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw chatError({ status: res.status, body });
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Discover what can be downloaded at a URL (waits for discovery to finish). */
export async function inspect(url: string, timeoutMs = 90_000): Promise<Discovery> {
  let d = await api<Discovery>("/discovery", { method: "POST", body: { url, context: "link" } });
  const deadline = Date.now() + timeoutMs;
  while (d.status === "running" && Date.now() < deadline) {
    await sleep(400);
    d = await api<Discovery>(`/discovery/${d.id}`);
  }
  if (d.status === "failed" && d.error) {
    throw new Error(d.error.hint ? `${d.error.message} ${d.error.hint}` : d.error.message);
  }
  return d;
}

/**
 * Queue a download. With no resource choice the daemon inspects the URL and picks the
 * best resource itself (the same path as `dl URL`). Doesn't wait — use listJobs/waitForJob.
 */
export async function download(opts: { url: string; resourceId?: string; audioOnly?: boolean; clip?: Clip }): Promise<Job> {
  const clip = opts.clip ? { clip: opts.clip } : {};
  if (!opts.resourceId && !opts.audioOnly) {
    const { jobs } = await api<{ jobs: Job[] }>("/jobs", { method: "POST", body: { url: opts.url, ...clip } });
    return jobs[0];
  }
  const d = await inspect(opts.url);
  const chosen = opts.resourceId ? d.resources.find((r) => r.id === opts.resourceId) : pickAudio(d.resources);
  if (!chosen) {
    throw new Error(
      opts.resourceId
        ? `No resource ${opts.resourceId} at that URL — run dl_inspect for the current list.`
        : "No audio track was found at that URL.",
    );
  }
  const { jobs } = await api<{ jobs: Job[] }>("/jobs", {
    method: "POST",
    body: { discovery_id: d.id, resource_ids: [chosen.id], ...clip },
  });
  return jobs[0];
}

export async function listJobs(activeOnly = false): Promise<Job[]> {
  const { jobs } = await api<{ jobs: Job[] }>("/jobs");
  return activeOnly ? jobs.filter((j) => ["queued", "running", "paused"].includes(j.status)) : jobs;
}

export async function getJob(id: string): Promise<Job> {
  return api<Job>(`/jobs/${id}`);
}

export async function waitForJob(id: string, timeoutMs: number): Promise<Job> {
  const deadline = Date.now() + timeoutMs;
  let job = await getJob(id);
  while (!["completed", "failed", "cancelled"].includes(job.status) && Date.now() < deadline) {
    await sleep(500);
    job = await getJob(id);
  }
  return job;
}

/** Fetch a video's transcript and return its text (from the daemon's clean .txt). */
export async function transcript(opts: { url: string; language?: string }): Promise<{
  text: string;
  language: string;
  txtPath: string;
  srtPath: string;
}> {
  const d = await inspect(opts.url);
  const t = pickTranscript(d.resources, opts.language);
  if (!t) throw new Error("This video has no transcript or subtitles that DL Sidecar can fetch.");
  const { jobs } = await api<{ jobs: Job[] }>("/jobs", {
    method: "POST",
    body: { discovery_id: d.id, resource_ids: [t.id] },
  });
  const job = await waitForJob(jobs[0].id, 90_000);
  if (job.status !== "completed" || !job.output_path) {
    throw new Error(job.error?.message ?? "The transcript download didn't finish in time — check dl_jobs.");
  }
  const text = readFileSync(job.output_path, "utf8");
  return {
    text,
    language: String(t.details.subtitle_lang ?? ""),
    txtPath: job.output_path,
    srtPath: job.output_path.replace(/\.txt$/, ".srt"),
  };
}

export interface SidecarEvent {
  type: string;
  job_id?: string;
  job?: Job;
  [k: string]: unknown;
}

/**
 * Subscribe to the daemon's event stream (SSE over fetch — EventSource can't send the token).
 * `onOpen` fires once the stream is connected, before any event is delivered — the point from
 * which no event can be missed.
 */
export async function streamEvents(
  onEvent: (e: SidecarEvent) => void,
  opts: { signal?: AbortSignal; onOpen?: () => void } = {},
): Promise<void> {
  const { signal, onOpen } = opts;
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}/events`, {
      headers: { Authorization: `Bearer ${token()}`, Accept: "text/event-stream" },
      signal,
    });
  } catch {
    throw chatError({ unreachable: true });
  }
  if (!res.ok || !res.body) throw chatError({ status: res.status });
  onOpen?.();
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buf += decoder.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const frame = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const data = frame
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trimStart())
        .join("");
      if (!data) continue;
      try {
        onEvent(JSON.parse(data) as SidecarEvent);
      } catch {
        // malformed frame — skip
      }
    }
  }
}
