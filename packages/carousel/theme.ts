// The mbaneshi look, decision C (2026-10-04, mbaneshi-ir-site#36): candy-gradient Fraunces for title
// moments; Inter 900 headline, white with the last phrase in gold, for content slides; avatar header,
// gold pill, 3D Resolve tabs, icon tiles, glowing step cards, gradient-edge cards, glow wash.
// Colours and treatments are lifted from ~/dc/mbaneshi-ir-site/src/styles/global.css (palette.css stops).

/** Every canvas a spec can ask for. Portrait is the Instagram/LinkedIn post (4:5); square is the
 *  1:1 post, a compact variant of the same layout; story is 9:16 (Stories, Reels covers), the
 *  portrait layout centred clear of Instagram's top and bottom overlays. */
export const CANVAS = {
  portrait: { width: 1080, height: 1350 },
  square: { width: 1080, height: 1080 },
  story: { width: 1080, height: 1920 },
} as const;
export type Canvas = keyof typeof CANVAS;
export const CANVASES = Object.keys(CANVAS) as [Canvas, ...Canvas[]];
/** Story: the band at the top (progress bar, account row) and bottom (reply bar) Instagram draws over. */
export const STORY_SAFE = 250;

/** Resolve page-bar colours: light, base, shadow. */
export const HUE = {
  intro: ["#F2C95A", "#E5B53B", "#C39A30"],
  media: ["#D26060", "#B84545", "#963838"],
  cut: ["#6FBCC4", "#4FA0A8", "#3E8890"],
  edit: ["#6BA2DA", "#4A86C5", "#3A6CA5"],
  fusion: ["#A48BCE", "#8A6FB5", "#6E5896"],
  color: ["#E47A5B", "#D45B3F", "#B0482F"],
  fairlight: ["#6CC5B2", "#4FAE9A", "#3E8E7E"],
  deliver: ["#C97FB6", "#B863A0", "#964F83"],
} as const;
export type Hue = keyof typeof HUE;
export const HUES = Object.keys(HUE) as [Hue, ...Hue[]];

/** 24×24 stroke icons (lucide-style), drawn with currentColor. */
export const ICON = {
  db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  api: '<path d="M9 2v5M15 2v5M6 7h12v4a6 6 0 0 1-12 0zM12 17v5"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.5 7.2L4 21l1.8-5.5A8 8 0 1 1 21 12z"/>',
  bot: '<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13v1.5M15 13v1.5"/><circle cx="12" cy="3" r="1"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.5 12h11L21 7H6"/>',
  approve: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 11l2 2 4-4"/>',
  zap: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  bulb: '<path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  question: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
  bookmark: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
  // Direction-aware: drawn pointing "forward" — right in LTR, mirrored to the left in RTL.
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  outbound: '<path d="M7 17L17 7M8 7h9v9"/>',
} as const;
export type Icon = keyof typeof ICON;
export const ICONS = Object.keys(ICON) as [Icon, ...Icon[]];

/** Faces the page declares; render.ts asserts each one this language needs actually loaded. */
export const FONTS = {
  Fraunces: "Fraunces.woff2",
  Inter: "Inter.woff2",
  "JetBrains Mono": "JetBrainsMono.woff2",
  Vazirmatn: "Vazirmatn.woff2",
} as const;
export const FONTS_FOR = { en: ["Fraunces", "Inter", "JetBrains Mono"], fa: ["Vazirmatn", "Inter", "JetBrains Mono"] } as const;

/** Copy the engine writes itself, per language. */
export const CHROME_TEXT = {
  en: { swipe: "swipe", end: "save · share", arrow: "→" },
  fa: { swipe: "ورق بزنید", end: "ذخیره کنید · بفرستید", arrow: "←" },
} as const;

export const fontFaces = (fontsDir: string) =>
  Object.entries(FONTS).map(([family, file]) =>
    `@font-face{font-family:"${family}";src:url("file://${fontsDir}/${file}") format("woff2");font-weight:100 900}`).join("\n");

export const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:var(--h,1350px);overflow:hidden;background:#141414}
#stage{position:relative;width:1080px;height:var(--h,1350px);padding:40px;color:#fff;font-family:"Inter";
  background-color:#161616;
  background-image:
    radial-gradient(640px 460px at 8% -6%, rgba(74,134,197,.30), transparent 62%),
    radial-gradient(560px 420px at 104% 14%, rgba(138,111,181,.28), transparent 62%),
    radial-gradient(560px 460px at 96% 88%, rgba(79,174,154,.20), transparent 62%),
    radial-gradient(520px 420px at -4% 104%, rgba(229,181,59,.22), transparent 62%)}
#stage::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.35;
  background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);
  background-size:54px 54px;-webkit-mask:radial-gradient(ellipse at 70% 30%,#000,transparent 70%)}
.frame{position:relative;height:100%;border:1px solid rgba(255,255,255,.10);border-radius:28px;padding:44px 52px 40px;
  display:flex;flex-direction:column;background:rgba(18,18,18,.35)}
.hd{display:flex;justify-content:space-between;align-items:center}
.who{display:flex;align-items:center;gap:20px}
.av{width:84px;height:84px;border-radius:50%;object-fit:cover;border:2px solid rgba(255,255,255,.18)}
.nm{font:800 32px/1.1 "Inter"}
.tg{font:400 24px/1.3 "JetBrains Mono";color:#B8B8B8;margin-top:4px}
.pg{display:flex;flex-direction:column;align-items:flex-end;gap:14px}
.pgn{font:500 24px/1 "JetBrains Mono";color:#D8D8D8}
.dash{display:flex;gap:8px}.dash i{width:34px;height:4px;border-radius:4px;background:#3A3A3A}.dash i.on{background:#E5B53B}
.bd{flex:1;display:flex;flex-direction:column;justify-content:center;gap:36px;padding:28px 0}
.pill{align-self:flex-start;display:inline-flex;align-items:center;gap:14px;padding:14px 28px;border-radius:999px;
  background:linear-gradient(180deg,#F2C95A,#E5B53B 55%,#C39A30);color:#1A1A1A;font:800 24px/1 "Inter";letter-spacing:.14em;text-transform:uppercase;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.5),inset 0 -1px 0 rgba(0,0,0,.25),0 6px 18px rgba(229,181,59,.30)}
.pill svg{width:26px;height:26px}
.kicker{font:800 46px/1.1 "Inter";color:#8A8A8A}
h1{font:900 92px/1.02 "Inter";letter-spacing:-.022em;word-spacing:.06em}
h2{font:900 76px/1.04 "Inter";letter-spacing:-.02em;word-spacing:.06em}
.g{color:#E5B53B}
.candy{font-family:"Fraunces";font-weight:600;font-variation-settings:"opsz" 144,"SOFT" 30;letter-spacing:-.015em;word-spacing:0;
  background:linear-gradient(100deg,#F2C95A 0%,#E47A5B 22%,#C97FB6 45%,#A48BCE 62%,#6BA2DA 80%,#6CC5B2 100%);
  -webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;padding-bottom:.08em}
.candy .g{-webkit-text-fill-color:transparent}
.lead{font:400 34px/1.45 "Inter";color:#C8C8C8}
.lead b{color:#fff;font-weight:700}
s.strike{text-decoration:line-through;text-decoration-thickness:5px;text-decoration-color:#D26060}
code{font-family:"JetBrains Mono";font-weight:600;font-size:.92em}
.card{position:relative;border-radius:22px;background:rgba(36,36,36,.82);padding:34px 36px;isolation:isolate}
.card::before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1.5px;pointer-events:none;
  background:linear-gradient(to bottom,transparent 0%,#3A3A3A 34%,#3A3A3A 66%,transparent 100%),
    linear-gradient(90deg,#B84545,#D45B3F 50%,#E5B53B) top/100% 50% no-repeat,
    linear-gradient(90deg,#4FAE9A,#4A86C5 50%,#8A6FB5) bottom/100% 50% no-repeat;
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}
.card.plain::before{background:#333}
.card.tiled{display:flex;gap:26px;align-items:center}
.klbl{display:flex;align-items:center;gap:12px;font:700 22px/1 "Inter";letter-spacing:.14em;text-transform:uppercase;color:#B8B8B8;margin-bottom:18px}
.tiled .klbl{margin-bottom:10px}
.klbl svg{color:#E5B53B;width:26px;height:26px}
.ctitle{font:800 44px/1.1 "Inter"}
.ctitle.muted{color:#8A8A8A}
.csub{font:400 27px/1.35 "Inter";color:#B8B8B8;margin-top:8px}
.tile{flex:none;display:inline-flex;align-items:center;justify-content:center;border-radius:20px;color:#fff;
  box-shadow:inset 0 1px 0 rgba(255,255,255,.45),inset 0 -2px 0 rgba(0,0,0,.25),0 8px 18px rgba(0,0,0,.45)}
.tab{display:inline-flex;align-items:center;gap:12px;padding:14px 22px;border-radius:8px;color:#fff;font:800 28px/1 "Inter";letter-spacing:.02em;
  text-shadow:0 1px 1px rgba(0,0,0,.45);
  box-shadow:inset 1px 0 0 rgba(255,255,255,.45),inset -1px 0 0 rgba(0,0,0,.30),inset 0 1px 0 rgba(255,255,255,.18),0 4px 8px rgba(0,0,0,.55)}
.tab svg{width:30px;height:30px}
.tab.ghost{background:#2A2A2A;color:#9A9A9A;text-shadow:none;box-shadow:inset 0 0 0 1.5px #3A3A3A}
.tab.hot{box-shadow:0 0 0 3px #E5B53B,0 0 26px rgba(229,181,59,.5)}
.rows{display:flex;flex-direction:column;gap:22px}
.row{display:flex;flex-wrap:wrap;align-items:center;gap:14px}
.arr{font:400 34px/1 "Inter";color:#8A8A8A}
.steps{display:flex;flex-direction:column}
.step{display:flex;align-items:center;gap:26px;border:2px solid;border-radius:20px;padding:20px 26px}
.sn{font:500 24px/1 "JetBrains Mono";color:var(--c);width:34px;flex:none}
.st{font:800 36px/1.1 "Inter"}
.st code{font-size:34px}
.ss{font:400 24px/1.3 "Inter";color:#B8B8B8;margin-top:6px}
.sm{font:400 24px/1.3 "JetBrains Mono";color:var(--c);margin-bottom:8px}
.step.solo .st{font-weight:600;font-size:40px;line-height:1.3}
.link{width:2px;height:16px;margin-inline-start:86px;background:linear-gradient(#5a5a5a,#3a3a3a)}
.checks{display:flex;flex-direction:column;gap:20px}
.ck{display:flex;align-items:center;gap:26px;padding:26px 32px}
.ck .t{font:700 35px/1.22 "Inter"}
.ckn{font:500 22px/1 "JetBrains Mono";color:#8A8A8A;width:34px;flex:none}
.ctawrap{display:flex;flex-direction:column;gap:18px;margin-top:6px}
.cta{align-self:flex-start;display:inline-flex;align-items:center;gap:22px;padding:24px 40px;border-radius:999px;color:#1A1A1A;font:800 34px/1 "Inter";
  background:linear-gradient(180deg,#F2C95A,#E5B53B 55%,#C39A30);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 10px 30px rgba(229,181,59,.35)}
.cta svg{width:34px;height:34px}
.ctasub{font:400 28px/1.45 "Inter";color:#C8C8C8}
.ft{display:flex;justify-content:space-between;align-items:center;border-top:1px solid rgba(255,255,255,.10);padding-top:26px}
.site{font:700 28px/1 "Inter";display:flex;align-items:center;gap:12px}
.site svg{color:#E5B53B;width:24px;height:24px}
.sw{font:500 24px/1 "JetBrains Mono";color:#B8B8B8;display:flex;align-items:center;gap:10px}
.sw svg{width:22px;height:22px}
.ltr{direction:ltr;unicode-bidi:isolate}
.nw{white-space:nowrap}
/* RTL / Persian: Vazirmatn, never letter-spaced, never struck through, no italics. */
[dir=rtl] #stage,[dir=rtl] .lead,[dir=rtl] .st,[dir=rtl] .ss,[dir=rtl] .sm,[dir=rtl] .ck .t,[dir=rtl] .cta,[dir=rtl] .ctasub,[dir=rtl] .tab,
[dir=rtl] .ctitle,[dir=rtl] .csub,[dir=rtl] .kicker,[dir=rtl] .sw{font-family:"Vazirmatn";letter-spacing:0}
[dir=rtl] h1,[dir=rtl] h2{font-family:"Vazirmatn";font-weight:900;letter-spacing:0;word-spacing:0;line-height:1.35}
[dir=rtl] h2{font-size:64px}
[dir=rtl] .candy{font-family:"Vazirmatn";font-weight:900;font-variation-settings:normal;line-height:1.3}
[dir=rtl] .pill,[dir=rtl] .klbl{font-family:"Vazirmatn";letter-spacing:0;text-transform:none}
[dir=rtl] .lead{line-height:1.75}
[dir=rtl] .ck .t,[dir=rtl] .ctitle{line-height:1.45}
[dir=rtl] .csub,[dir=rtl] .ss{line-height:1.6}
[dir=rtl] .step.solo .st{line-height:1.5}
[dir=rtl] .kicker{color:#7A7A7A;line-height:1.3}
[dir=rtl] .flip svg,[dir=rtl] svg.flip{transform:scaleX(-1)}
/* Story (1080×1920): the portrait layout, header and footer included, kept out of the bands
   Instagram covers at the top and bottom. */
html.story #stage{padding:${STORY_SAFE}px 40px}
/* Square (1080×1080): 270px less height. A compact variant, not a crop: tighter chrome, and the
   slide body (type, tiles, gaps, and any per-block size from the spec) scaled by --k. The body
   reflows at the scaled width, so it wraps as a slightly wider column, not a squeezed one. */
html.square{--k:.86}
html.square #stage{padding:30px}
html.square .frame{padding:30px 44px 24px;border-radius:24px}
html.square .who{gap:16px}
html.square .av{width:64px;height:64px}
html.square .nm{font-size:27px}
html.square .tg{font-size:20px}
html.square .pg{gap:10px}
html.square .pgn{font-size:21px}
html.square .dash i{width:28px}
html.square .bd{zoom:var(--k);padding:22px 0}
/* The scaled body is a wider column than portrait's, which strands a last word ("center.") on
   its own line; balance the short display lines and keep body copy from ending on an orphan.
   Story gets the same (portrait is left as posted). */
:is(html.square,html.story) :is(h1,h2,.kicker,.ctitle,.st){text-wrap:balance}
:is(html.square,html.story) :is(.lead,.csub,.ss,.ctasub,.ck .t){text-wrap:pretty}
.vbox{flex:none;width:100%}
html.square .ft{padding-top:18px}
html.square .site{font-size:24px}
html.square .sw{font-size:21px}
`;
