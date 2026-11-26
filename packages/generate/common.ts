import { homedir } from "node:os";
import { dataRoot as resolveDataRoot } from "@reelwright/media";
import { join } from "node:path";
import { run } from "@reelwright/media";

const env = (k: string) => process.env[k] || undefined;
// D5 (ledger d-010): one media root. Generated media lives under renders/generate/<kind>/<key>/.
export const dataRoot = () => resolveDataRoot();
export const renderRoot = () => env("MYTODO_GENERATE_DIR") ?? join(dataRoot(), "renders", "generate");
/** Where an input image for normalize may come from. */
export const inputRoots = () =>
  env("MYTODO_GENERATE_INPUT_ROOTS")?.split(":").filter(Boolean)
    ?? [dataRoot(), join(homedir(), "Screenshots"), join(homedir(), "Pictures"), join(homedir(), "Downloads"), join(homedir(), "ai-images")];

let ffmpegMemo: string | null = null;
/** "ffmpeg 8.0.1" — part of every identity that ffmpeg touches. */
export async function ffmpegVersion(): Promise<string> {
  if (ffmpegMemo) return ffmpegMemo;
  const r = await run("ffmpeg", ["-hide_banner", "-version"], process.cwd(), 30_000);
  const v = r.stdout.match(/ffmpeg version (\S+)/)?.[1];
  if (!v) throw new Error("ffmpeg not found on PATH");
  ffmpegMemo = `ffmpeg ${v}`;
  return ffmpegMemo;
}
