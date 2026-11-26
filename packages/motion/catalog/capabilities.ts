// The canonical capability list for the motion-engines catalog (#323).
// One row per thing our content needs from a 2D motion engine. Each engine records its own
// evidence against these ids (evidence/<engine>.json); build.ts merges them into one matrix.
// Adding a capability = adding a row here; never a new file or table per family.

export type Tier = "short" | "scene" | "pilot" | "film";

export interface Capability {
  id: string;
  family: string;
  name: string;
  use: string; // what our content uses it for
  probe: string; // what a demo must show for status "proven"
  tier: Tier; // smallest production scale that needs it
}

const c = (id: string, family: string, name: string, use: string, probe: string, tier: Tier = "short"): Capability => ({
  id, family, name, use, probe, tier,
});

export const FAMILIES = [
  "typography", "titles", "captions", "diagrams", "code", "composition",
  "formats", "polish", "characters", "production", "integration", "ops",
] as const;

export const CAPABILITIES: Capability[] = [
  // typography — every FA piece
  c("type.persian-shaping", "typography", "Persian shaping + ZWNJ", "every FA piece", "Vazirmatn title with joined glyphs and ZWNJ renders identically on two runs"),
  c("type.bidi-mixed", "typography", "Mixed RTL/LTR runs", "English tech terms inside Persian lines", "a FA sentence with an inline LTR `code` term keeps correct order and punctuation"),
  c("type.arabic", "typography", "Arabic localisation", "AR versions of the same spec", "same template renders an AR row without layout changes"),
  c("type.candy-gradient", "typography", "Candy gradient + glow wash", "brand headline look (site global.css)", "animated candy-gradient headline over glow wash matches the site look"),
  c("type.font-axes", "typography", "Variable-font axis animation", "Fraunces weight/softness motion", "Fraunces wght/SOFT axis animates over time"),

  // titles
  c("title.kinetic-hook", "titles", "Kinetic hook", "Shorts first 3 s", "per-word or per-glyph entrance on the EP02 hook text"),
  c("title.end-card", "titles", "End card / CTA", "Shorts and long-form outro", "end card with handle, CTA and logo from data"),
  c("title.lower-third", "titles", "Lower third", "speaker/source labels", "lower third from data, exported with alpha"),

  // captions — every Short / Reel
  c("cap.word-karaoke", "captions", "Word-level karaoke captions", "every Short / Reel", "whisper word timings drive per-word highlight on the EP02 voice"),
  c("cap.paging", "captions", "RTL line breaking + paging", "long captions", "captions page by phrase without orphaned words in RTL"),
  c("cap.emphasis", "captions", "Keyword emphasis", "stress key terms", "data-marked keywords get colour/scale emphasis"),

  // diagrams and data viz
  c("viz.path-draw", "diagrams", "SVG path draw-on", "Claude Code series loops", "SVG stroke draws on in sync with voice"),
  c("viz.flow-diagram", "diagrams", "Flow diagram from JSON", "systems explainers", "nodes+edges from JSON animate in order; FA labels"),
  c("viz.external-svg", "diagrams", "Animate an imported SVG (D2/Figma)", "diagrams-as-code (D2)", "an SVG produced by another tool is animated element by element"),
  c("viz.chart", "diagrams", "Animated chart", "GEO series, case-study metrics", "bar/line chart grows from data rows with Persian digits"),
  c("viz.counter", "diagrams", "Number counter", "metrics callouts", "counter animates to a value with Persian digits and units"),

  // code and terminal — developer series
  c("code.terminal-typing", "code", "Terminal typing", "Claude Code series", "terminal types commands and streams output at a scripted pace"),
  c("code.syntax-highlight", "code", "Syntax highlight + diff", "code explainers", "highlighted code with line focus and an animated diff"),
  c("code.screen-zoom", "code", "Zoom/pan on a screen recording", "owner records whole screen, Claude reframes", "16:9 screen recording reframed to 9:16 with keyframed zoom on a region from data"),

  // composition
  c("comp.voice-sync", "composition", "Voice-timed composition", "full Shorts", "beats start on timings taken from the voice track"),
  c("comp.music-ducking", "composition", "Music bed + ducking", "full Shorts", "music ducks under voice, levels from data"),
  c("comp.video-embed", "composition", "Embed video clips", "screen recordings, Blender renders", "an mp4 plays frame-accurately inside the composition"),
  c("comp.alpha-out", "composition", "Alpha output", "overlays for Resolve", "ProRes 4444 or WebM with real alpha opens in Resolve/ffmpeg"),
  c("comp.episode", "composition", "Full episode assembly", "a complete Short", "voice + video + overlays + captions + music in one render"),

  // formats
  c("fmt.multi-aspect", "formats", "Multi-aspect from one spec", "Reels, YouTube, LinkedIn", "one spec renders 9:16, 1:1 and 16:9 with a layout per aspect"),
  c("fmt.stills", "formats", "Stills / thumbnails", "thumbnails, covers", "a PNG frame at 1280x720 from the same template"),
  c("fmt.carousel-pdf", "formats", "Carousel / deck (PNG set or PDF)", "Instagram / LinkedIn carousels", "N slides from data exported as PNGs or one PDF"),
  c("fmt.gif-webp", "formats", "GIF / animated WebP", "README, socials", "short loop exported as GIF or animated WebP"),

  // polish
  c("fx.transitions", "polish", "Transitions", "scene changes", "at least two transition types between scenes"),
  c("fx.lottie", "polish", "Lottie", "icon motion", "a Lottie JSON plays frame-accurately"),
  c("fx.three", "polish", "Three.js / 3D", "premium polish without Blender", "a Three.js scene renders deterministically"),
  c("fx.shader", "polish", "Shaders / GLSL", "glow, noise, backgrounds", "a fragment shader background renders deterministically"),
  c("fx.particles", "polish", "Particles", "accents", "a seeded particle system renders identically on two runs"),

  // characters and persistence — long-form
  c("char.puppet", "characters", "Persistent 2D character", "host/mascot across episodes", "the same SVG character with poses from data in several shots", "scene"),
  c("char.lip-sync", "characters", "Mouth driven by voice", "talking character", "mouth shapes follow voice amplitude or visemes", "scene"),
  c("char.asset-library", "characters", "Reusable asset library", "consistent world across episodes", "assets referenced by id from a shared library, not copied per episode", "pilot"),

  // production scale
  c("prod.batch", "production", "Batch: N videos from N rows", "series", "three rows produce three different renders in one command"),
  c("prod.localise", "production", "FA/EN/AR from one spec", "localisation", "one spec with three languages renders three versions"),
  c("prod.long-3m", "production", "3-minute scene", "long-form", "a 3-minute composition renders without memory growth", "scene"),
  c("prod.long-30m", "production", "30-minute film", "long-form film ambition", "a 30-minute render or a measured extrapolation from chunks", "film"),
  c("prod.parallel", "production", "Chunked / parallel render", "long-form speed", "a render split into chunks, concatenated, and still deterministic", "pilot"),
  c("prod.determinism", "production", "Deterministic output", "content-addressed identity (d-006)", "two renders of the same input have identical framemd5"),
  c("prod.speed", "production", "Render speed", "throughput", "measured seconds per output second at 1080x1920"),

  // integration with mytodo
  c("int.headless-cli", "integration", "Headless CLI / API", "eve tools, no human", "render from a script with no GUI open"),
  c("int.schema-input", "integration", "Schema-validated input", "model supplies data, reviewed templates render", "invalid data is rejected before rendering"),
  c("int.media-contract", "integration", "Fits the media contract (d-006)", "content_assets rows", "outputs[] and identity can be produced around a render"),
  c("int.resolve-handoff", "integration", "Resolve hand-off", "human finishing seat (d-009)", "render + OTIO/EDL or alpha layers import into Resolve"),
  c("int.ai-assets", "integration", "Ingest AI-generated assets", "AvalAI images / video / TTS", "a generated image or clip is placed by the template from data"),
  c("int.agent-authoring", "integration", "Agent authoring support", "Claude writes new templates", "official skills/docs/lint let an agent write a new template that passes"),
  c("int.preview", "integration", "Human preview / studio", "owner review gate", "a live preview with editable props"),

  // ops
  c("ops.license", "ops", "Licence fit", "commercial use by the owner", "licence terms recorded with source link"),
  c("ops.pinned", "ops", "Pinned, reproducible install", "rebuildable on any machine", "exact versions pinned; fresh install renders"),
  c("ops.offline", "ops", "Offline / no CDN", "reliability", "renders with network off; fonts and libs vendored"),
];
