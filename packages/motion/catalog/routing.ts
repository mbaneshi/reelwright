// What an agent needs on top of the evidence to choose an implementation (#345): which workflows a capability
// serves, how to invoke it on each engine, and what it costs. Evidence (status, how, limits) stays in
// evidence/<engine>.json and is never restated here; build.ts merges both into docs/motion-engines/capabilities.json.

export const WORKFLOWS = [
  "short-assembly", // a Short/Reel/episode assembled from a changing cut list
  "graphic-shot", // a designed-once shot filled with text (titles, end cards)
  "technical-viz", // diagrams, charts, counters, terminal, code
  "captions",
  "localise", // FA / AR / EN from one spec
  "brand-type", // the mbaneshi.ir type look
  "overlay", // alpha layers for Resolve (d-009)
  "stills", // thumbnails, carousels, GIFs
  "multi-format", // one spec, several aspects
  "character",
  "repurpose-recording", // the owner's 16:9 screen recording → other formats
  "batch-series",
  "long-form",
  "agent-pipeline", // eve/scripts render unattended
  "agent-edit", // agent edits an existing project through structured ops
  "ops",
] as const;
export type Workflow = (typeof WORKFLOWS)[number];

export const COSTS = ["local", "login", "paid"] as const;
export type Cost = (typeof COSTS)[number];

// Invoke refs: "t:<template>" HyperFrames template, "c:<Composition>" Remotion composition,
// "cli:<command>" a command line, "prop" a property of the engine (nothing to call), "none" no invocation exists yet.
type Ref = `t:${string}` | `c:${string}` | `cli:${string}` | "prop" | "none";

interface Route {
  workflows: Workflow[];
  hyperframes: Ref;
  remotion: Ref;
  cost?: Partial<Record<"hyperframes" | "remotion", Cost>>; // default "local"
}

const r = (workflows: Workflow[], hyperframes: Ref, remotion: Ref, cost?: Route["cost"]): Route => ({ workflows, hyperframes, remotion, cost });
const AI_PAID = { hyperframes: "paid", remotion: "paid" } as const; // AvalAI / Gemini assets (d-016)

export const ROUTES: Record<string, Route> = {
  "type.persian-shaping": r(["brand-type", "localise"], "t:hook", "c:Hook"),
  "type.bidi-mixed": r(["brand-type", "localise", "technical-viz"], "t:hook", "c:Hook"),
  "type.arabic": r(["localise"], "t:hook", "none"),
  "type.candy-gradient": r(["brand-type", "graphic-shot"], "t:hook", "c:Hook"),
  "type.font-axes": r(["brand-type"], "none", "none"),

  "title.kinetic-hook": r(["graphic-shot", "short-assembly"], "t:hook", "c:Hook"),
  "title.end-card": r(["graphic-shot", "short-assembly"], "t:episode", "c:Episode"),
  "title.lower-third": r(["graphic-shot", "overlay"], "t:overlay", "c:LowerThird"),

  "cap.word-karaoke": r(["captions", "short-assembly"], "t:captions", "c:Captions"),
  "cap.paging": r(["captions"], "t:captions", "c:Captions"),
  "cap.emphasis": r(["captions"], "t:captions", "none"),

  "viz.path-draw": r(["technical-viz"], "t:diagram", "c:Loop"),
  "viz.flow-diagram": r(["technical-viz"], "t:diagram", "c:Loop"),
  "viz.external-svg": r(["technical-viz"], "none", "none"),
  "viz.chart": r(["technical-viz"], "t:chart", "c:Chart"),
  "viz.counter": r(["technical-viz"], "t:chart", "c:Chart"),

  "code.terminal-typing": r(["technical-viz"], "t:terminal", "c:Terminal"),
  "code.syntax-highlight": r(["technical-viz"], "t:codediff", "none"),
  "code.screen-zoom": r(["repurpose-recording", "short-assembly", "multi-format"], "none", "none"),

  "comp.voice-sync": r(["short-assembly"], "t:episode", "c:Captions"),
  "comp.music-ducking": r(["short-assembly"], "t:episode", "none"),
  "comp.video-embed": r(["short-assembly", "repurpose-recording"], "t:episode", "c:Episode"),
  "comp.alpha-out": r(["overlay"], "t:overlay", "c:LowerThird"),
  "comp.episode": r(["short-assembly"], "t:episode", "c:Episode"),

  "fmt.multi-aspect": r(["multi-format"], "t:hook", "c:HookFormat"),
  "fmt.stills": r(["stills"], "t:hook", "c:HookFormat"),
  "fmt.carousel-pdf": r(["stills"], "t:slide", "c:Slide"),
  "fmt.gif-webp": r(["stills"], "t:hook", "c:LottieProbe"),

  "fx.transitions": r(["short-assembly", "graphic-shot"], "none", "c:Episode"),
  "fx.lottie": r(["graphic-shot"], "none", "c:LottieProbe"),
  "fx.three": r(["graphic-shot"], "t:orbit3d", "none"),
  "fx.shader": r(["graphic-shot"], "t:orbit3d", "none"),
  "fx.particles": r(["graphic-shot"], "t:longform", "none"),

  "char.puppet": r(["character"], "t:puppet", "c:Puppet"),
  "char.lip-sync": r(["character"], "t:puppet", "c:Puppet"),
  "char.asset-library": r(["character"], "t:puppet", "none"),

  "prod.batch": r(["batch-series"], "t:hook", "cli:bun packages/motion/remotion/catalog.ts demos batch"),
  "prod.localise": r(["localise", "batch-series"], "t:hook", "none"),
  "prod.long-3m": r(["long-form"], "t:longform", "c:Long"),
  "prod.long-30m": r(["long-form"], "t:longform", "c:Long"),
  "prod.parallel": r(["long-form"], "t:longform", "c:Long"),
  "prod.determinism": r(["ops", "agent-pipeline"], "prop", "prop"),
  "prod.speed": r(["ops"], "prop", "prop"),

  "int.headless-cli": r(["agent-pipeline"], "cli:bun packages/motion/hyperframes/render.ts <template> <rows.json> <outDir>", "cli:bun packages/motion/remotion/catalog.ts render <CompositionId> <out> [props.json]"),
  "int.schema-input": r(["agent-pipeline"], "prop", "prop"),
  "int.media-contract": r(["agent-pipeline"], "none", "none"),
  "int.resolve-handoff": r(["overlay"], "t:overlay", "c:LowerThird"),
  "int.ai-assets": r(["agent-pipeline", "character"], "t:puppet", "c:Captions", AI_PAID),
  "int.agent-authoring": r(["agent-edit", "agent-pipeline"], "cli:pnpm --filter @reelwright/motion exec hyperframes check <dir> --json", "none"),
  "int.preview": r(["agent-edit"], "cli:pnpm --filter @reelwright/motion exec hyperframes preview <dir> --background --no-open", "none"),

  "ops.license": r(["ops"], "prop", "prop"),
  "ops.pinned": r(["ops"], "prop", "prop"),
  "ops.offline": r(["ops"], "prop", "prop"),
};

/** Engine-wide facts an agent must know before calling anything (licence, accounts, telemetry). */
export const ENGINE_NOTES: Record<string, string[]> = {
  hyperframes: [
    "Apache-2.0.",
    "Everything the catalog uses renders locally. `cloud` and `publish` need a HeyGen login and may spend credits: never call them from a pipeline.",
    "`tts` (Kokoro-82M), `transcribe` (whisper / parakeet) and `remove-background` run on-device; the first use downloads a model.",
    "CLI telemetry is anonymous and on by default (`hyperframes telemetry status`).",
  ],
  remotion: [
    "Remotion licence: free for individuals and companies of up to 3 people; larger companies need a company licence (see ops.license).",
    "Everything the catalog uses renders locally through `packages/motion/remotion/media.ts`.",
  ],
};

/** Turn a ref into what an agent runs. */
export function invokeOf(engine: string, ref: Ref) {
  if (ref === "none") return { kind: "none" as const, ref: null, command: null };
  if (ref === "prop") return { kind: "property" as const, ref: null, command: null };
  const [kind, name] = [ref.slice(0, ref.indexOf(":")), ref.slice(ref.indexOf(":") + 1)];
  if (kind === "cli") return { kind: "cli" as const, ref: null, command: name };
  if (kind === "t") {
    if (engine !== "hyperframes") throw new Error(`template ref ${ref} on ${engine}`);
    return { kind: "template" as const, ref: name, command: `bun packages/motion/hyperframes/render.ts ${name} packages/motion/hyperframes/rows/${name}.json <outDir>` };
  }
  if (engine !== "remotion") throw new Error(`composition ref ${ref} on ${engine}`);
  return { kind: "composition" as const, ref: name, command: `bun packages/motion/remotion/catalog.ts render ${name} <out> [props.json]` };
}
