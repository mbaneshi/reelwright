import { z } from "zod";
import { CHIP_NAMES, DEVICES, HASHTAG_POLICY, JOBS } from "../brand";
import type { DocKind } from "./index";

const copy = z.object({ head: z.string().min(1), body: z.string().optional() });
const slide = z.object({
  index: z.number().int().min(0),
  job: z.enum(JOBS),
  device: z.enum(DEVICES),
  copy: z.object({ en: copy, fa: copy }),
  factIds: z.array(z.string()),
  visualNote: z.string().optional(),
});
const schema = z.object({
  format: z.literal("carousel"),
  aspect: z.literal("4:5"),
  concept: z.string().min(3),
  chip: z.enum(CHIP_NAMES),
  slides: z.array(slide).min(5).max(10),
  caption: z.object({ en: z.string().min(1), fa: z.string().min(1) }),
  hashtags: z.object({ en: z.array(z.string()), fa: z.array(z.string()) }),
});
export type Storyboard = z.infer<typeof schema>;

const HEAD_MAX = { en: 12, fa: 14 } as const;
const BODY_MAX = 30;
const SERIES_MARKER = /[0-9۰-۹٠-٩]+\s*\/\s*[0-9۰-۹٠-٩]+/g;
const DIGIT = /[0-9۰-۹٠-٩]/;
const STAT_DEVICES = new Set(["big-stat", "stat-vs-stat"]);
const words = (s?: string) => (s ?? "").trim().split(/\s+/).filter(Boolean).length;

/** The code-side hard checks (spec §D a–f). They block the stage; taste is the critic's job. */
export function storyboardErrors(doc: Storyboard, research?: { facts: { id: string }[] }): string[] {
  const errors: string[] = [];
  const s = doc.slides;
  const factIds = new Set(research?.facts.map((f) => f.id) ?? []);

  if (s[0]?.job !== "hook") errors.push(`slide 0: the first slide must be the hook (job "hook"), got "${s[0]?.job}"`);
  if (s.at(-1)?.job !== "cta") errors.push(`slide ${s.length - 1}: the last slide must be the cta (job "cta"), got "${s.at(-1)?.job}"`);

  s.forEach((sl, i) => {
    for (const lang of ["en", "fa"] as const) {
      const h = words(sl.copy[lang].head);
      if (h > HEAD_MAX[lang]) errors.push(`slide ${i}: ${lang} head is ${h} words (max ${HEAD_MAX[lang]})`);
      const b = words(sl.copy[lang].body);
      if (b > BODY_MAX) errors.push(`slide ${i}: ${lang} body is ${b} words (max ${BODY_MAX})`);
    }
    if (sl.job !== "cta") {
      const text = [sl.copy.en.head, sl.copy.en.body, sl.copy.fa.head, sl.copy.fa.body].join(" ").replace(SERIES_MARKER, "");
      if (DIGIT.test(text) && sl.factIds.length === 0) errors.push(`slide ${i}: states a number but has no factIds`);
    }
    if (research) for (const id of sl.factIds) if (!factIds.has(id)) errors.push(`slide ${i}: unknown fact id "${id}"`);
    if (i > 0 && s[i - 1].device === sl.device) errors.push(`slides ${i - 1} and ${i} both use ${sl.device}; vary the device`);
  });

  const stats = s.filter((sl) => STAT_DEVICES.has(sl.device)).length;
  if (stats > s.length / 2) errors.push(`stat devices on ${stats} of ${s.length} slides (max half); a carousel is not a wall of numbers`);

  const [lo, hi] = HASHTAG_POLICY.instagram;
  for (const lang of ["en", "fa"] as const) {
    const n = doc.hashtags[lang].length;
    if (n < lo || n > hi) errors.push(`${lang} hashtags: ${n} (Instagram policy ${lo}–${hi})`);
  }

  if (s.some((sl, i) => sl.index !== i)) errors.push(`slide indexes must run 0..${s.length - 1} in order`);
  const c = words(doc.concept);
  if (c > 25) errors.push(`concept is ${c} words; make it one sentence of at most 25`);
  return errors;
}

export const storyboard: DocKind<Storyboard> = {
  kind: "storyboard",
  schema,
  check: (doc, inputs) => storyboardErrors(doc, inputs.research as { facts: { id: string }[] } | undefined),
};
