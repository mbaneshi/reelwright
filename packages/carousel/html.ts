// Spec → HTML. Every string from the spec passes through `inline`, which escapes it first, so a
// spec can't inject markup; the only HTML in a page is what this file writes.
import type { Block, Cut, Lang, Slide, TabRow } from "./spec";
import { CANVAS, CHROME_TEXT, CSS, HUE, ICON, fontFaces, type Canvas, type Hue, type Icon } from "./theme";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const toFa = (s: string) => s.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]!);
const pad = (n: number) => String(n).padStart(2, "0");
const num = (n: number, rtl: boolean) => (rtl ? toFa(pad(n)) : pad(n));

// Latin runs inside Persian text ("API", "Next.js", "GET /products") are isolated, or neutral
// punctuation next to them migrates to the wrong end of the line.
const LATIN = /[A-Za-z][A-Za-z0-9.\/_+ -]*[A-Za-z0-9]|[A-Za-z]/g;
const OPEN = "\u0001", CLOSE = "\u0002";

/** Spec text → safe inline HTML: escape, isolate Latin (RTL), then the markup. */
export function inline(text: string, rtl: boolean): string {
  let s = rtl ? text.replace(LATIN, (m) => `${OPEN}${m}${CLOSE}`) : text;
  s = esc(s); // the markers are control characters, so they survive escaping
  s = s.replaceAll(OPEN, "<bdi>").replaceAll(CLOSE, "</bdi>");
  // A hyphenated word ("AI-native") never breaks at its hyphen; balanced wrapping would otherwise
  // pick that break and leave "AI-" alone at the end of a line.
  if (!rtl) s = s.replace(/[A-Za-z0-9]+(?:-[A-Za-z0-9]+)+/g, '<span class="nw">$&</span>');
  return s
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/==(.+?)==/g, '<span class="g">$1</span>')
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/~~(.+?)~~/g, '<s class="strike">$1</s>');
}

export const svg = (k: Icon, s = 40) =>
  `<svg${k === "arrow" ? ' class="flip"' : ""} width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;

const rgba = (hex: string, a: number) =>
  `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
const grad = (h: Hue, rtl: boolean) => `linear-gradient(${rtl ? 270 : 90}deg,${HUE[h].join(",")})`;
const tile = (h: Hue, k: Icon, s: number) =>
  `<span class="tile" style="width:${s}px;height:${s}px;background:linear-gradient(160deg,${HUE[h][0]},${HUE[h][1]} 50%,${HUE[h][2]})">${svg(k, Math.round(s * 0.5))}</span>`;
const glow = (h: Hue) =>
  `--c:${HUE[h][0]};border-color:${HUE[h][1]};background:linear-gradient(135deg,${rgba(HUE[h][1], 0.18)},${rgba(HUE[h][1], 0.05)} 60%);` +
  `box-shadow:0 0 28px ${rgba(HUE[h][1], 0.45)},inset 0 0 22px ${rgba(HUE[h][1], 0.12)}`;
const fs = (size?: number) => (size ? ` style="font-size:${size}px"` : "");

function rows(rs: TabRow[], rtl: boolean): string {
  const arrow = `<span class="arr">${CHROME_TEXT[rtl ? "fa" : "en"].arrow}</span>`;
  return `<div class="rows">${rs.map((r) => {
    const items = r.items.map((t) => {
      const cls = t.hue === "ghost" ? "tab ghost" : `tab${t.highlight ? " hot" : ""}`;
      const bg = t.hue === "ghost" ? "" : ` style="background:${grad(t.hue, rtl)}"`;
      return `<span class="${cls}"${bg}>${t.icon ? svg(t.icon) : ""}${inline(t.text, rtl)}</span>`;
    });
    return `<div class="row">${items.join(r.arrows ? arrow : "")}${r.trailing ? arrow : ""}</div>`;
  }).join("")}</div>`;
}

function block(b: Block, rtl: boolean): string {
  const t = (s: string) => inline(s, rtl);
  switch (b.type) {
    case "kicker": return `<div class="kicker"${fs(b.size)}>${t(b.text)}</div>`;
    case "title": return `<h1 class="candy"${fs(b.size)}>${t(b.text)}</h1>`;
    case "headline": return `<h2${fs(b.size)}>${t(b.text)}</h2>`;
    case "lead": return `<p class="lead"${fs(b.size)}>${t(b.text)}</p>`;
    case "tabs": return rows(b.rows, rtl);
    case "card": {
      const label = b.label ? `<div class="klbl">${b.labelIcon ? svg(b.labelIcon, 26) : ""}${t(b.label)}</div>` : "";
      const body = [
        label,
        b.title ? `<div class="ctitle${b.muted ? " muted" : ""}"${fs(b.titleSize)}>${t(b.title)}</div>` : "",
        b.text ? (b.tile ? `<div class="csub">${t(b.text)}</div>` : `<p class="lead">${t(b.text)}</p>`) : "",
        b.rows?.length ? rows(b.rows, rtl) : "",
      ].join("");
      const cls = `card${b.variant === "plain" ? " plain" : ""}${b.tile ? " tiled" : ""}`;
      return b.tile ? `<div class="${cls}">${tile(b.tile.hue, b.tile.icon, 76)}<div>${body}</div></div>` : `<div class="${cls}">${body}</div>`;
    }
    case "steps": {
      const solo = b.items.length === 1;
      const items = b.items.map((s, i) => `<div class="step${solo ? " solo" : ""}" style="${glow(s.hue)}">` +
        (b.numbered && !solo ? `<span class="sn">${num(i + 1, rtl)}</span>` : "") +
        tile(s.hue, s.icon, solo ? 88 : 68) +
        `<div>${s.meta ? `<div class="sm">${t(s.meta)}</div>` : ""}<div class="st${s.highlight ? " g" : ""}"${fs(s.size)}>${t(s.title)}</div>` +
        `${s.sub ? `<div class="ss">${t(s.sub)}</div>` : ""}</div></div>`);
      return `<div class="steps">${items.join('<div class="link"></div>')}</div>`;
    }
    case "checklist":
      return `<div class="checks">${b.items.map((c, i) =>
        `<div class="card plain ck"><span class="ckn">${num(i + 1, rtl)}</span>${tile(c.hue, c.icon, 72)}<span class="t">${t(c.text)}</span></div>`).join("")}</div>`;
    case "cta": {
      const icon = svg(b.icon, 34);
      const label = b.icon === "arrow" ? `${t(b.text)}${icon}` : `${icon}${t(b.text)}`;
      return `<div class="ctawrap"><span class="cta">${label}</span>${b.sub ? `<span class="ctasub">${t(b.sub)}</span>` : ""}</div>`;
    }
    // An empty box the clip is laid into by ffmpeg (motion.ts); render.ts reports where it landed.
    case "video": return `<div class="vbox" style="height:${b.height}px"></div>`;
  }
}

export type PageCtx = {
  lang: Lang; canvas: Canvas; index: number; total: number; author: { name: string; tagline: string; site: string }; avatar: string; fontsDir: string;
  /** A build's animation CSS (motion.ts `buildTimeline`); only the MP4's frames get it — the PNG is the finished slide. */
  motionCss?: string;
};

export function slideHtml(slide: Slide, c: PageCtx): string {
  const rtl = c.lang === "fa";
  const copy = CHROME_TEXT[c.lang];
  const dashes = Array.from({ length: c.total }, (_, k) => `<i${k === c.index ? ' class="on"' : ""}></i>`).join("");
  const last = c.index === c.total - 1;
  const pill = slide.pill ? `<span class="pill">${svg(slide.pill.icon, 26)}${inline(slide.pill.text, rtl)}</span>` : "";
  return `<!doctype html><html lang="${c.lang}" dir="${rtl ? "rtl" : "ltr"}" class="${c.canvas}" style="--h:${CANVAS[c.canvas].height}px"><head><meta charset="utf-8">
<style>${fontFaces(c.fontsDir)}${CSS}${c.motionCss ?? ""}</style></head><body>
<div id="stage"><div class="frame">
  <div class="hd">
    <div class="who"><img class="av" src="${esc(c.avatar)}" alt=""><div><div class="nm ltr">${esc(c.author.name)}</div><div class="tg ltr">${esc(c.author.tagline)}</div></div></div>
    <div class="pg"><span class="pgn">${num(c.index + 1, rtl)} / ${num(c.total, rtl)}</span><span class="dash">${dashes}</span></div>
  </div>
  <div class="bd">${pill}${slide.blocks.map((b) => block(b, rtl)).join("\n")}</div>
  <div class="ft"><span class="site"><span class="ltr">${esc(c.author.site)}</span>${svg("outbound", 24)}</span>` +
    `<span class="sw">${last ? copy.end : `${copy.swipe}${svg("arrow", 22)}`}</span></div>
</div></div></body></html>`;
}

/** One page per slide image, for Chrome to print as the LinkedIn document (portrait only). */
export function documentHtml(images: string[], title: string): string {
  const { width: w, height: h } = CANVAS.portrait;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
@page{size:${w}px ${h}px;margin:0}*{margin:0;padding:0}html,body{background:#161616}
img{display:block;width:${w}px;height:${h}px;break-after:page}img:last-child{break-after:auto}
</style></head><body>${images.map((i) => `<img src="${esc(i)}">`).join("")}</body></html>`;
}

/** A contact sheet: every slide at half size, four to a row. */
export const sheetSize = (n: number, canvas: Canvas = "portrait") =>
  ({ width: Math.min(4, n) * (CANVAS[canvas].width / 2), height: Math.ceil(n / 4) * (CANVAS[canvas].height / 2) });

export function sheetHtml(images: string[], canvas: Canvas = "portrait"): { html: string; width: number; height: number } {
  const cols = Math.min(4, images.length);
  const { width, height } = sheetSize(images.length, canvas);
  const cw = CANVAS[canvas].width / 2, ch = CANVAS[canvas].height / 2;
  return {
    width, height,
    html: `<!doctype html><html><head><meta charset="utf-8"><style>*{margin:0;padding:0}
html,body{width:${width}px;height:${height}px;overflow:hidden;background:#111}
.g{display:grid;grid-template-columns:repeat(${cols},${cw}px)}img{width:${cw}px;height:${ch}px;display:block}
</style></head><body><div class="g">${images.map((i) => `<img src="${esc(i)}">`).join("")}</div></body></html>`,
  };
}

/** captions.md — what gets pasted into Instagram/LinkedIn, plus the per-slide alt text. */
export function captionsMd(cut: Cut, lang: Lang): string {
  const tags = cut.hashtags.length ? `\n\n${cut.hashtags.join(" ")}` : "";
  const alt = cut.slides.map((s, i) => `${i + 1}. ${s.alt}`).join("\n");
  return `# Caption (${lang})\n\n${cut.caption}${tags}\n\n# Alt text, one per slide\n\n${alt}\n` +
    (cut.documentTitle ? `\n# LinkedIn document title\n\n${cut.documentTitle}\n` : "");
}
