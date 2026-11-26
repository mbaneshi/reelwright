import { existsSync, statSync } from "node:fs";
import { dirname, extname } from "node:path";
import type { MediaFile } from "./contract";
import { run, type RunResult } from "./process";

/** ffprobe JSON, or null when the file is missing or unreadable. File protocol only: a "video"
 *  that is really a playlist (HLS, concat) can't pull in other files. */
export async function probe(path: string): Promise<any | null> {
  if (!existsSync(path)) return null;
  const r = await run("ffprobe", ["-v", "error", "-protocol_whitelist", "file", "-print_format", "json", "-show_streams", "-show_format", path],
    dirname(path), 60_000);
  if (r.code !== 0) return null;
  try { return JSON.parse(r.stdout); } catch { return null; }
}

/** RGB(A) hex of one pixel, decoding video as BT.709 limited range — what the files are tagged as. */
export async function pixelAt(path: string, x: number, y: number, frameTime = 0, alpha = false): Promise<string> {
  const fmt = alpha ? "rgba" : "rgb24";
  const conv = /\.(png|jpe?g)$/i.test(path) ? "" : "scale=in_color_matrix=bt709:in_range=tv:out_range=pc:flags=accurate_rnd,";
  const r = await run("ffmpeg", ["-v", "error", "-ss", String(frameTime), "-i", path, "-vf",
    `${conv}crop=1:1:${x}:${y},format=${fmt}`, "-frames:v", "1", "-f", "rawvideo", "-"], dirname(path), 60_000);
  return r.raw.toString("hex").toUpperCase();
}

const MIME: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".wav": "audio/wav", ".mp3": "audio/mpeg" };

/** The MediaFile description of a probed file. */
export function describe(path: string, role: MediaFile["role"], p: any): MediaFile {
  const v = p.streams.find((s: any) => s.codec_type === "video");
  if (!v) {
    // An audio-only file (#233): no picture, so no size; duration, sample rate and channels instead.
    const a = p.streams.find((s: any) => s.codec_type === "audio");
    return {
      role, path, mime: MIME[extname(path).toLowerCase()] ?? "application/octet-stream",
      codec: a?.codec_name ?? "unknown", width: 0, height: 0, alpha: false,
      duration_s: Number(p.format.duration), sample_rate: Number(a?.sample_rate), channels: Number(a?.channels),
      bytes: statSync(path).size,
    };
  }
  const [num, den] = String(v.r_frame_rate ?? "0/1").split("/").map(Number);
  const mime = MIME[extname(path).toLowerCase()] ?? "application/octet-stream";
  return {
    role, path, mime,
    codec: v.codec_name + (v.profile && v.codec_name === "prores" ? ` ${v.profile}` : ""),
    width: v.width, height: v.height,
    alpha: /^(yuva|rgba|gbrap|ya)/.test(v.pix_fmt),
    ...(mime.startsWith("image/") ? {} : {
      fps: den ? num / den : undefined,
      frames: Number(v.nb_frames),
      duration_s: Number(p.format.duration),
    }),
    bytes: statSync(path).size,
  };
}

// The H.264 deliverable made from a lossless master. Explicit BT.709 signalling (untagged files
// get decoded as BT.601 by some players), and accurate rounding in the 12→8-bit step (without it
// luma lands ~1.5 code values low). 8-bit 4:2:0 still can't be bit-exact: ±1 code value per
// channel, a few RGB units on dark colours.
export const H264_DELIVERABLE = [
  "-vf", "scale=flags=accurate_rnd+full_chroma_int,format=yuv420p",
  "-c:v", "libx264", "-crf", "16", "-preset", "slow",
  "-x264-params", "colorprim=bt709:transfer=bt709:colormatrix=bt709",
  "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
  "-movflags", "+faststart",
];

export function encodeDeliverable(master: string, out: string, cwd: string): Promise<RunResult> {
  return run("ffmpeg", ["-v", "error", "-y", "-i", master, ...H264_DELIVERABLE, out], cwd, 5 * 60_000);
}
