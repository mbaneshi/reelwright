// Headless system Chrome, driven by playwright-core. Every launch gets a throwaway profile —
// never a real Chrome profile (see memory: attach, never launch, real profiles).
import { pathToFileURL } from "node:url";
import { chromium, type Browser } from "playwright-core";
import { run } from "@reelwright/media";

// Counts real Chrome launches; tests use it to prove a cache hit doesn't start Chrome.
export const stats = { chromeLaunches: 0 };

export const chromePath = () =>
  process.env.MYTODO_CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

/** "Google Chrome 1xx.0.….." without opening a browser — part of the identity, so a Chrome
 *  update (new text shaping, new rendering) is a new identity rather than a silent change. */
export async function chromeVersion(): Promise<string | null> {
  try {
    const r = await run(chromePath(), ["--version"], process.cwd(), 15_000);
    return r.code === 0 && r.stdout.trim() ? r.stdout.trim() : null;
  } catch {
    return null;
  }
}

export async function withBrowser<T>(fn: (b: Browser) => Promise<T>): Promise<T> {
  stats.chromeLaunches++;
  const b = await chromium.launch({ executablePath: chromePath(), headless: true });
  try {
    return await fn(b);
  } finally {
    await b.close();
  }
}

/** `boxes`: where each video block's empty box landed, in canvas pixels (motion.ts lays the clip in). */
export type PageReport = { fontsMissing: string[]; overflow: string[]; boxes: { x: number; y: number; w: number; h: number }[] };

/**
 * Loads a page at exactly width×height, waits for its webfonts, measures it, and screenshots
 * it. `fonts` are the families that must have loaded — a missing one would silently render in a
 * fallback face. Overflow is geometry only: content outside the canvas, or a frame whose content
 * is taller than the frame. It can't see a single word stranded on a line; a person still looks.
 */
export async function shoot(b: Browser, html: string, out: string, width: number, height: number, fonts: readonly string[]): Promise<PageReport> {
  const ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  try {
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(html).href, { waitUntil: "load", timeout: 45_000 });
    const report = await page.evaluate(async (fams: string[]) => {
      await document.fonts.ready;
      for (const f of fams) {
        try { await document.fonts.load(`700 40px "${f}"`, "Aa بپ 09"); } catch { /* reported below */ }
      }
      const fontsMissing = fams.filter((f) =>
        ![...document.fonts].some((ff) => ff.family.replace(/"/g, "") === f && ff.status === "loaded"));
      const stage = document.getElementById("stage") ?? document.body;
      const sb = stage.getBoundingClientRect();
      const overflow: string[] = [];
      stage.querySelectorAll("*").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (!r.width && !r.height) return;
        if (r.left < sb.left - 1 || r.top < sb.top - 1 || r.right > sb.right + 1 || r.bottom > sb.bottom + 1) {
          overflow.push(`${el.tagName.toLowerCase()}.${String((el as HTMLElement).className?.toString() ?? "").slice(0, 30)} outside the canvas`);
        }
      });
      const fr = document.querySelector(".frame");
      if (fr && fr.scrollHeight > fr.clientHeight + 1) overflow.unshift(`content is ${fr.scrollHeight - fr.clientHeight}px taller than the frame`);
      const boxes = [...document.querySelectorAll(".vbox")].map((el) => {
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
      });
      return { fontsMissing, overflow: [...new Set(overflow)].slice(0, 8), boxes };
    }, [...fonts]);
    await page.screenshot({ path: out, type: "png" });
    return report;
  } finally {
    await ctx.close();
  }
}

/**
 * A build's frames (#228), rendered deterministically: every animation is paused and seeked to
 * frame i's time before each screenshot, so the same page always gives the same frames — no
 * wall-clock capture, no dropped frames. Writes `f0000.png`… into `dir`.
 */
export async function shootFrames(b: Browser, html: string, dir: string, width: number, height: number, frames: number, fps: number): Promise<void> {
  const ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  try {
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(html).href, { waitUntil: "load", timeout: 45_000 });
    await page.evaluate(() => document.fonts.ready);
    for (let i = 0; i < frames; i++) {
      await page.evaluate((ms: number) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ms; }), (i * 1000) / fps);
      await page.screenshot({ path: `${dir}/f${String(i).padStart(4, "0")}.png`, type: "png" });
    }
  } finally {
    await ctx.close();
  }
}

/** Prints an HTML page of slide images as a PDF, one slide per page. */
export async function printPdf(b: Browser, html: string, out: string, width: number, height: number): Promise<void> {
  const ctx = await b.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  try {
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(html).href, { waitUntil: "load", timeout: 45_000 });
    await page.pdf({ path: out, width: `${width}px`, height: `${height}px`, printBackground: true, preferCSSPageSize: true });
  } finally {
    await ctx.close();
  }
}
