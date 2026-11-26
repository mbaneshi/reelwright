// The shared media contract (decision D1, ledger d-006, issue #137). Every media producer in
// mytodo — Blender templates today, ffmpeg-only operations and a Resolve interface later — takes
// validated data and returns one of these. See README.md for what a producer must guarantee.

/** Stages every producer shares. A producer may add its own (Blender: "build", "render_video", …). */
export const COMMON_STAGES = [
  "validate_params", // the request was refused before anything ran
  "prepare_inputs", // an input file couldn't be prepared (trimmed, converted)
  "setup", // the runtime or its helpers are missing, or the job is busy elsewhere
  "crashed", // the runtime died without reporting a result
  "timeout", // killed after its time limit
  "encode", // making the deliverable failed
  "validate_output", // files on disk didn't match what was asked for
  "record", // produced, but recording it in content_assets failed (eve tools)
] as const;
export type CommonStage = (typeof COMMON_STAGES)[number];
export type Stage = CommonStage | (string & {});

/** Stages where trying again can succeed without changing the request. */
export const RETRYABLE_STAGES: Stage[] = ["crashed", "timeout", "encode", "record"];

export type MediaFile = {
  role: "deliverable" | "master" | "poster" | (string & {});
  path: string;
  mime: string;
  codec: string;
  width: number;
  height: number;
  alpha: boolean;
  fps?: number;
  frames?: number;
  duration_s?: number;
  /** Audio only (#233): width and height are 0 for an audio file. */
  sample_rate?: number;
  channels?: number;
  bytes: number;
};

export type Check = { name: string; ok: boolean; detail?: string };

export type InputRecord = { sha256: string; source: string; trim_s?: [number, number] };

export type MediaSuccess = {
  ok: true;
  /** The named recipe that made it: a Blender template, an ffmpeg operation, … */
  template: string;
  template_version: number;
  /** Identity: same key ⇒ same files and the same content_assets row. */
  key: string;
  cached: boolean;
  dir: string;
  outputs: MediaFile[];
  /** The runtime and its version, e.g. "blender 5.2.2 LTS", "ffmpeg 9.0.2". */
  runtime: string;
  params: Record<string, unknown>;
  inputs: Record<string, InputRecord>;
  info: Record<string, unknown>;
  checks: Check[];
  timings: Record<string, number>;
};

export type MediaFailure = {
  ok: false;
  template: string;
  stage: Stage;
  error: string;
  retryable: boolean;
  key?: string;
  dir?: string;
  log_tail?: string;
  timings?: Record<string, number>;
};

export type MediaOutcome = MediaSuccess | MediaFailure;

export function failure(template: string, stage: Stage, error: string, extra: Partial<MediaFailure> = {}): MediaFailure {
  return { ok: false, template, stage, error, retryable: RETRYABLE_STAGES.includes(stage), ...extra };
}

/**
 * Contract conformance: what any producer's outcome must satisfy. Returns the violations (empty
 * when conformant). Producers' tests call this on real outcomes.
 */
export function conformance(o: MediaOutcome): string[] {
  const v: string[] = [];
  const need = (cond: unknown, msg: string) => { if (!cond) v.push(msg); };
  need(typeof o.template === "string" && o.template, "template is a non-empty string");
  if (!o.ok) {
    need(typeof o.stage === "string" && o.stage, "failure names a stage");
    need(typeof o.error === "string" && o.error, "failure has an error message");
    need(o.retryable === RETRYABLE_STAGES.includes(o.stage), "retryable matches the stage");
    return v;
  }
  need(/^[0-9a-f]{12,64}$/.test(o.key), "key is a hex identity");
  need(Number.isInteger(o.template_version), "template_version is an integer");
  need(typeof o.runtime === "string" && o.runtime, "runtime names the runtime and its version");
  need(Array.isArray(o.outputs) && o.outputs.length > 0, "at least one output");
  for (const f of o.outputs ?? []) {
    need(f.path?.startsWith(o.dir), `output ${f.role} lives in the job directory`);
    const audio = f.mime?.startsWith("audio/");
    need(f.mime && f.codec && (audio || (f.width > 0 && f.height > 0)) && f.bytes > 0, `output ${f.role} is described (mime, codec, size, bytes)`);
    if (f.mime?.startsWith("video/")) need(f.frames && f.fps && f.duration_s, `video output ${f.role} has frames, fps and duration`);
    if (audio) need(f.duration_s && f.sample_rate && f.channels, `audio output ${f.role} has duration, sample rate and channels`);
  }
  need(Array.isArray(o.checks) && o.checks.length > 0 && o.checks.every((c) => c.ok), "validated on disk, all checks passing");
  for (const [k, i] of Object.entries(o.inputs ?? {})) need(/^[0-9a-f]{64}$/.test(i.sha256), `input ${k} is identified by its bytes`);
  need(typeof o.cached === "boolean" && typeof o.timings?.total === "number", "reports cached and total time");
  return v;
}
