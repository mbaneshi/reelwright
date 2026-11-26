// The one place a Remotion render is encoded (#321, #323). run.ts (AnimationSpec) and catalog.ts (catalog
// compositions) both call it, so colour and pixel format can't drift: H.264 is yuv420p, BT.709, tv range.
// Without explicit settings Remotion emits yuvj420p (full range, bt470bg), which players and Resolve read
// inconsistently.
import { join } from "node:path";

export const FONTS_DIR = join(import.meta.dir, "../../carousel/fonts");
const ENTRY = join(import.meta.dir, "index.ts");

/** Bundle the Remotion project once; renders reuse the returned serve URL. */
export async function bundleRemotion(publicDir = FONTS_DIR): Promise<string> {
  const { bundle } = await import("@remotion/bundler");
  return bundle({ entryPoint: ENTRY, publicDir });
}

/** Output presets. Alpha exports keep their own pixel formats; everything else is fixed here. */
export const OUTPUTS = {
  h264: { codec: "h264", crf: 16, pixelFormat: "yuv420p", colorSpace: "bt709" },
  "prores-alpha": { codec: "prores", proResProfile: "4444", pixelFormat: "yuva444p10le", imageFormat: "png", colorSpace: "bt709" },
  "webm-alpha": { codec: "vp9", pixelFormat: "yuva420p", imageFormat: "png", colorSpace: "bt709" },
  gif: { codec: "gif", everyNthFrame: 2, scale: 0.5 },
} as const;
export type Output = keyof typeof OUTPUTS;

export type RenderOpts = {
  serveUrl: string; id: string; inputProps: Record<string, unknown>; out: string;
  output?: Output; frameRange?: [number, number]; concurrency?: number;
};

export async function renderRemotion({ serveUrl, id, inputProps, out, output = "h264", frameRange, concurrency }: RenderOpts): Promise<string> {
  const { renderMedia, selectComposition } = await import("@remotion/renderer");
  const composition = await selectComposition({ serveUrl, id, inputProps });
  await renderMedia({ serveUrl, composition, inputProps, outputLocation: out, logLevel: "error", frameRange, concurrency, ...OUTPUTS[output] });
  return out;
}

export async function renderRemotionStill(o: { serveUrl: string; id: string; inputProps: Record<string, unknown>; out: string; frame?: number; scale?: number }): Promise<string> {
  const { renderStill, selectComposition } = await import("@remotion/renderer");
  const composition = await selectComposition({ serveUrl: o.serveUrl, id: o.id, inputProps: o.inputProps });
  await renderStill({ serveUrl: o.serveUrl, composition, inputProps: o.inputProps, output: o.out, frame: o.frame ?? 0, scale: o.scale ?? 1, logLevel: "error" });
  return o.out;
}
