import { closeSync, existsSync, openSync, readSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, sep } from "node:path";
import { createHash } from "node:crypto";
import { probe } from "./media";
import { run, tail } from "./process";

// A producer declares the files it takes; the contract validates them, prepares them into the
// job (the runtime only ever sees the job's copy), and hashes their bytes into the identity.
export type InputSpec =
  | { kind: "png" }
  | { kind: "video"; trimStart: string; trimEnd: string; maxSeconds: number };

/**
 * Refuses files outside `roots` — so a request can't turn "use this logo" into "copy
 * ~/.ssh/id_rsa into the render" — unless the caller vouches for that exact file (`trusted`:
 * only ever paths resolved from content_assets rows the system wrote, never model input).
 */
export function checkInputFile(name: string, path: string, kind: InputSpec["kind"], roots: string[], trusted: string[] = []): string | null {
  if (!isAbsolute(path)) return `${name} must be an absolute path`;
  if (!existsSync(path)) return `${name} not found: ${path}`;
  const real = realpathSync(path);
  const realRoots = roots.filter(existsSync).map((r) => realpathSync(r));
  const isTrusted = trusted.some((t) => existsSync(t) && realpathSync(t) === real);
  if (!isTrusted && !realRoots.some((r) => real === r || real.startsWith(r + sep))) {
    return `${name} must live under one of: ${realRoots.join(", ")}`;
  }
  if (kind === "png") {
    const fd = openSync(real, "r");
    const head = Buffer.alloc(8);
    try { readSync(fd, head, 0, 8, 0); } finally { closeSync(fd); }
    if (!head.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return `${name} must be a PNG file`;
    if (statSync(real).size > 20 * 1024 * 1024) return `${name} is larger than 20 MB`;
  }
  if (kind === "video" && statSync(real).size > 8 * 1024 ** 3) return `${name} is larger than 8 GB`;
  return null;
}

const VIDEO_CONTAINERS = ["mov", "mp4", "matroska", "webm"];

/** How a video input is prepared for a runtime: exact frame count at `fps`, long side ≤ 1920, no
 *  audio, BT.709 H.264 — the same bytes every time. Part of the identity (videoPrepId). */
export function videoPrepArgs(src: string, start: number, seconds: number, frames: number, out: string, fps: number): string[] {
  return ["-v", "error", "-y", "-protocol_whitelist", "file", "-ss", String(start), "-i", src, "-t", String(seconds),
    // clone the last frame if the source runs out early, then cut to the exact count
    "-vf", `fps=${fps},tpad=stop_mode=clone:stop_duration=1,scale='if(gte(iw,ih),min(1920,iw),-2)':'if(gte(iw,ih),-2,min(1920,ih))':flags=lanczos+accurate_rnd,format=yuv420p`,
    "-frames:v", String(frames), "-an", "-c:v", "libx264", "-crf", "12", "-preset", "medium",
    "-x264-params", "colorprim=bt709:transfer=bt709:colormatrix=bt709", "-colorspace", "bt709",
    "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", out];
}
export const videoPrepId = (fps: number) =>
  createHash("sha256").update(videoPrepArgs("SRC", 0, 1, 1, "OUT", fps).join(" ")).digest("hex").slice(0, 12);

export type VideoMeta = { width: number; height: number; source_duration_s: number; trim: [number, number]; frames: number };

/** Probes a video input and resolves its trim against the request; a string is a refusal. */
export async function probeVideo(name: string, path: string, spec: Extract<InputSpec, { kind: "video" }>,
  params: Record<string, any>, fps: number): Promise<VideoMeta | string> {
  const p = await probe(path);
  const v = p?.streams?.find((s: any) => s.codec_type === "video");
  if (!v) return `${name} has no readable video stream: ${path}`;
  // Container allowlist: ffmpeg detects formats by content, and these files may be third-party
  // downloads (dl_download rows are trusted inputs); only plain video containers get through.
  const fmt = String(p.format?.format_name ?? "");
  if (!VIDEO_CONTAINERS.some((c) => fmt.split(",").includes(c))) return `${name} is a "${fmt}" file; only MP4/MOV/MKV/WebM recordings are accepted`;
  // The *video* stream's length: the container's can be longer when audio runs past the last
  // frame (common in OBS recordings), and trimming to it would leave the clip short.
  const dur = Number(v.duration ?? p.format?.duration);
  if (!(dur > 0)) return `${name} has no duration`;
  const start = Number(params[spec.trimStart] ?? 0);
  const end = params[spec.trimEnd] === undefined ? Math.min(dur, start + spec.maxSeconds) : Number(params[spec.trimEnd]);
  if (start >= dur) return `${spec.trimStart} (${start}s) is past the end of ${name} (${dur.toFixed(2)}s)`;
  if (end <= start) return `${spec.trimEnd} must be after ${spec.trimStart}`;
  if (end > dur + 0.05) return `${spec.trimEnd} (${end}s) is past the end of ${name} (${dur.toFixed(2)}s)`;
  if (end - start > spec.maxSeconds + 1e-6) return `the trimmed clip is ${(end - start).toFixed(2)}s; the limit is ${spec.maxSeconds}s`;
  const rot = Math.abs(Number(v.side_data_list?.find((d: any) => d.rotation !== undefined)?.rotation ?? 0)) % 180 === 90;
  return {
    width: rot ? v.height : v.width, height: rot ? v.width : v.height, source_duration_s: dur,
    trim: [start, end], frames: Math.max(1, Math.round((end - start) * fps)),
  };
}

/** Trims a video input into `out`; returns an error message, or null when the copy is exact. */
export async function prepareVideo(src: string, meta: VideoMeta, out: string, cwd: string, fps: number): Promise<string | null> {
  const [s, e] = meta.trim;
  const enc = await run("ffmpeg", videoPrepArgs(src, s, e - s, meta.frames, out, fps), cwd, 10 * 60_000);
  if (enc.code !== 0) return tail(enc.stdout, 5);
  const got = Number((await probe(out))?.streams?.[0]?.nb_frames);
  return got === meta.frames ? null : `the trimmed clip has ${got} frames, expected ${meta.frames}`;
}
