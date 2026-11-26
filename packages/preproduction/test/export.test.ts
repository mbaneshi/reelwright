import { expect, test } from "bun:test";
import { renderRunMarkdown } from "../export";

const bi = (s: string) => ({ en: s, fa: `${s} فا` });
const view = {
  run: { id: "r1", title: "GEO from zero — Part 5/6: How to measure GEO", recipe: "instagram_set", status: "done", stage: "done" },
  stages: [
    { key: "idea", fanout: false, doc: { doc: { text: "Measure GEO", notes: "Part 5/6" }, selected: null, version: 1 } },
    { key: "angles", fanout: true, doc: { doc: [{ title: "A0", hook: "h0" }, { title: "The 5 metrics", hook: "Your GEO report needs 5 numbers." }], selected: 1, version: 1 } },
    { key: "research", fanout: false, doc: { doc: { facts: [{ id: "f1", claim: "Same list <1% of runs", source: "https://sparktoro.com/x", confidence: "high" }], examples: [], alreadyPosted: [], gaps: [] }, selected: null, version: 1 } },
    { key: "brief", fanout: false, doc: { doc: { audience: "owners", message: "Measure %", tone: "calm", cta: "Get the sheet", brandRules: [], formats: ["reel"] }, selected: null, version: 2 } },
    { key: "script", fanout: true, doc: { doc: [{
      hook: bi("Under 1 in 100"),
      carousel: { slides: [{ title: bi("Slide one"), body: bi("Body one"), factIds: ["f1"] }] },
      reel: { beats: [{ startSec: 0, durationSec: 3, text: bi("Beat one"), visualIntent: "a sheet filling in", factIds: [] }] },
      post: { headline: bi("Measure, don't rank") }, caption: bi("Caption"), hashtags: { en: ["#GEO"], fa: ["#جیو"] }, altText: bi("Alt"),
    }], selected: 0, version: 1 } },
    { key: "shot_list", fanout: false, doc: { doc: { shots: [{ shotId: "reel-01", format: "reel", index: 0, startSec: 0, durationSec: 3, aspect: "9:16", visual: { type: "image", description: "a sheet filling in" }, overlay: bi("Beat one") }] }, selected: null, version: 1 } },
    { key: "step_map", fanout: false, doc: { doc: { shots: [{ shotId: "reel-01", steps: ["image", "overlay"] }], set: { reel: ["stitch", "export"], carousel: [], post: [] } }, selected: null, version: 1 } },
  ],
};

test("renders the chosen candidates, both languages, sources and the production tables", () => {
  const md = renderRunMarkdown(view as any);
  expect(md).toStartWith("# GEO from zero — Part 5/6: How to measure GEO");
  expect(md).toContain("The 5 metrics"); // picked angle, not candidate 0
  expect(md).not.toContain("| A0");
  expect(md).toContain("Under 1 in 100");
  expect(md).toContain("Under 1 in 100 فا");
  expect(md).toContain('dir="rtl"');
  expect(md).toContain("[f1]");
  expect(md).toContain("https://sparktoro.com/x");
  expect(md).toContain("| reel-01 | reel | 9:16 | image | a sheet filling in |");
  expect(md).toContain("| reel-01 | image → overlay |");
  expect(md).toContain("#GEO");
});

test("a stage without a document is marked as not produced", () => {
  const v = { ...view, stages: view.stages.map((s) => (s.key === "step_map" ? { ...s, doc: undefined } : s)) };
  expect(renderRunMarkdown(v as any)).toContain("_step_map: not produced yet_");
});
