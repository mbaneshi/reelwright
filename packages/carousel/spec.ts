// A carousel is data: slides made of typed blocks, one cut per language. No HTML goes in —
// text carries a small inline markup instead (see `inline` in html.ts):
//   ==gold==   the one accent phrase        **bold**   emphasis inside lead text
//   ~~strike~~ a rejected claim (English only — it reads as damage in Persian)
//   `code`     an endpoint or identifier
import { z } from "zod";
import { CANVASES, HUES, ICONS } from "./theme";

const Hue = z.enum(HUES);
const Icon = z.enum(ICONS);
const Text = z.string().trim().min(1).max(400);
/** Font size in px, for fitting a long line; the theme's size otherwise. */
const Size = z.number().int().min(20).max(160);

const Tab = z.object({
  text: Text,
  icon: Icon.optional(),
  hue: z.union([Hue, z.literal("ghost")]).default("ghost"),
  highlight: z.boolean().default(false),
});
const TabRow = z.object({
  items: z.array(Tab).min(1).max(8),
  /** Put a flow arrow between items; `trailing` adds one after the last (a row that continues below). */
  arrows: z.boolean().default(false),
  trailing: z.boolean().default(false),
});

const Block = z.discriminatedUnion("type", [
  /** A muted line above the title — usually the question being rejected. */
  z.object({ type: z.literal("kicker"), text: Text, size: Size.optional() }),
  /** Title moment: Fraunces (Vazirmatn in Persian) filled with the candy gradient. */
  z.object({ type: z.literal("title"), text: Text, size: Size.optional() }),
  /** Content headline: heavy sans, white, accent phrase in ==gold==. */
  z.object({ type: z.literal("headline"), text: Text, size: Size.optional() }),
  z.object({ type: z.literal("lead"), text: Text, size: Size.optional() }),
  z.object({
    type: z.literal("card"),
    variant: z.enum(["ring", "plain"]).default("ring"),
    /** Grey the title out — how a rejected claim reads in Persian, where strike-through can't be used. */
    muted: z.boolean().default(false),
    label: Text.optional(),
    labelIcon: Icon.optional(),
    tile: z.object({ hue: Hue, icon: Icon }).optional(),
    title: Text.optional(),
    titleSize: Size.optional(),
    text: Text.optional(),
    rows: z.array(TabRow).max(3).optional(),
  }).refine((c) => c.title || c.text || c.rows?.length, "a card needs a title, text or rows"),
  z.object({ type: z.literal("tabs"), rows: z.array(TabRow).min(1).max(3) }),
  z.object({
    type: z.literal("steps"),
    numbered: z.boolean().default(true),
    items: z.array(z.object({
      hue: Hue,
      icon: Icon,
      title: Text,
      sub: Text.optional(),
      /** A small line above the title (a time, a source). */
      meta: Text.optional(),
      highlight: z.boolean().default(false),
      size: Size.optional(),
    })).min(1).max(6),
  }),
  z.object({
    type: z.literal("checklist"),
    items: z.array(z.object({ hue: Hue, icon: Icon, text: Text })).min(1).max(6),
  }),
  z.object({ type: z.literal("cta"), text: Text, icon: Icon.default("arrow"), sub: Text.optional() }),
  /** A video placed in the slide (#228) — e.g. a Blender device_mockup render with a transparent
   *  background. Its visible area is fitted into a box `height` px tall and the slide becomes an
   *  MP4: the clip, then a 2 s hold. An absolute path under an input root; its bytes join the
   *  identity, not its path. */
  z.object({
    type: z.literal("video"), src: z.string().min(1), height: z.number().int().min(200).max(1000).default(560),
    /** Seconds into the clip the slide's PNG shows — the sheet, the LinkedIn PDF and anyone scrolling
     *  past see this frame. Default: the clip's last frame. Pick the decisive moment. */
    still: z.number().min(0).optional(),
  }),
]);

const Slide = z.object({
  pill: z.object({ icon: Icon, text: Text }).optional(),
  blocks: z.array(Block).min(1).max(6),
  /** `build` (#228): the slide is also rendered as an MP4 in which the pill and blocks rise in, in
   *  order, and step/checklist items stagger in one by one. The PNG stays the finished slide. */
  motion: z.enum(["none", "build"]).default("none"),
  /** Accessibility text for this slide: what a screen-reader user should get from it. */
  alt: z.string().trim().min(10).max(1000),
});

const Cut = z.object({
  slides: z.array(Slide).min(1).max(10),
  caption: z.string().trim().min(1).max(2200), // Instagram's caption limit
  hashtags: z.array(z.string().regex(/^#[^\s#]+$/)).max(5).default([]),
  /** LinkedIn document title. */
  documentTitle: Text.optional(),
});

export const CarouselSpec = z.object({
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,80}$/),
  author: z.object({
    name: Text.default("mbaneshi"),
    tagline: Text.default("The Leverage Age"),
    site: Text.default("mbaneshi.ir"),
    /** Absolute path to a square PNG, under an allowed input root. */
    avatar: z.string().min(1),
  }),
  langs: z.object({ en: Cut.optional(), fa: Cut.optional() })
    .refine((l) => l.en || l.fa, "at least one language"),
  /** Which canvases to render. Portrait keeps the top-level paths and is the only one that gets
   *  the LinkedIn PDF; the others land under `<lang>/<canvas>/`. Normalised: de-duplicated and in
   *  a fixed order, so the same set is the same identity. */
  canvases: z.array(z.enum(CANVASES)).min(1).default(["portrait"])
    .transform((cs) => CANVASES.filter((c) => cs.includes(c))),
});

export type CarouselSpec = z.infer<typeof CarouselSpec>;
export type Cut = z.infer<typeof Cut>;
export type Slide = z.infer<typeof Slide>;
export type Block = z.infer<typeof Block>;
export type TabRow = z.infer<typeof TabRow>;
export type Lang = "en" | "fa";

/** Motion rules a schema can't express (#228). v1 keeps a slide to one kind of motion. */
export function motionViolations(spec: CarouselSpec): string[] {
  const v: string[] = [];
  for (const [lang, cut] of Object.entries(spec.langs) as [Lang, Cut | undefined][]) {
    cut?.slides.forEach((s, i) => {
      const videos = s.blocks.filter((b) => b.type === "video").length;
      if (videos > 1) v.push(`${lang} slide ${i + 1}: one video block per slide`);
      if (videos && s.motion === "build") v.push(`${lang} slide ${i + 1}: \`motion: build\` and a video block can't share a slide yet — pick one`);
    });
  }
  return v;
}

/** Brand rules a schema can't express. Returns the violations (empty when the spec is on-brand). */
export function brandViolations(spec: CarouselSpec): string[] {
  const v: string[] = [];
  const fa = spec.langs.fa;
  if (fa) {
    const texts = JSON.stringify(fa.slides);
    if (texts.includes("~~")) v.push("fa: no strike-through in Persian — it reads as damaged text; mute the claim instead (a kicker, or a plain card)");
  }
  for (const [lang, cut] of Object.entries(spec.langs) as [Lang, Cut | undefined][]) {
    if (!cut) continue;
    cut.slides.forEach((s, i) => {
      const golds = (JSON.stringify(s.blocks).match(/==/g) ?? []).length / 2;
      if (!Number.isInteger(golds)) v.push(`${lang} slide ${i + 1}: unbalanced ==gold== markers`);
    });
  }
  return v;
}
