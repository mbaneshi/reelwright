import { expect, test } from "bun:test";
import { getKind, listKinds, validateDoc } from "../kinds";

const bi = (s: string) => ({ en: s, fa: `${s} (fa)` });
const research = {
  facts: [
    { id: "f1", claim: "Most side projects stall in week 2", source: "https://example.com/a", confidence: "medium" },
    { id: "f2", claim: "Scope cuts raise completion", source: "https://example.com/b", confidence: "high" },
    { id: "f3", claim: "Shipping weekly sustains momentum", source: "https://example.com/c", confidence: "low" },
  ],
  examples: ["e1"], alreadyPosted: ["p1"], gaps: ["g1"],
};
const script = () => ({
  hook: bi("Your project didn't die. You killed it."),
  carousel: { slides: Array.from({ length: 5 }, (_, i) => ({ title: bi(`S${i}`), body: bi(`B${i}`), factIds: ["f1"] })) },
  reel: { beats: [
    { startSec: 0, durationSec: 5, text: bi("Hook"), visualIntent: "a dimming desk lamp", factIds: [] },
    { startSec: 5, durationSec: 10, text: bi("Trap"), visualIntent: "a cluttered whiteboard", factIds: ["f2"] },
    { startSec: 15, durationSec: 5, text: bi("CTA"), visualIntent: "a hand closing a laptop", factIds: [] },
  ] },
  post: { headline: bi("Scope kills projects") },
  caption: bi("caption"),
  hashtags: { en: ["#buildinpublic"], fa: ["#برنامه_نویسی"] },
  altText: bi("alt"),
});

test("the instagram_set and story_film kinds are registered", () => {
  expect(listKinds().sort()).toEqual([
    "angles", "art_direction", "brief", "critique", "edit_plan", "film_critique", "film_script", "film_shot_list", "idea",
    "references", "research", "script", "shot_list", "step_map", "story", "story_candidate", "story_research", "storyboard", "verification",
  ]);
});

test("unknown kind throws a clear error", () => {
  expect(() => getKind("nope")).toThrow('unknown document kind "nope"');
});

test("idea accepts text and rejects empty", () => {
  expect(validateDoc("idea", { text: "Why side projects die" }, {}).ok).toBe(true);
  expect(validateDoc("idea", { text: "" }, {}).ok).toBe(false);
});

test("research with fewer than 3 facts is valid but flagged thin", () => {
  const r = validateDoc("research", { ...research, facts: research.facts.slice(0, 2) }, {});
  expect(r.ok).toBe(true);
  if (r.ok) expect(r.flags).toEqual(["thin_research"]);
});

test("research with 3+ facts has no flags", () => {
  const r = validateDoc("research", research, {});
  expect(r.ok && r.flags).toEqual([]);
});

test("script accepts a complete bilingual script citing known facts", () => {
  expect(validateDoc("script", script(), { research }).ok).toBe(true);
});

test("script rejects missing fa", () => {
  const s: any = script();
  s.caption = { en: "only english" };
  expect(validateDoc("script", s, { research }).ok).toBe(false);
});

test("script rejects unknown fact id", () => {
  const s: any = script();
  s.carousel.slides[0].factIds = ["f99"];
  const r = validateDoc("script", s, { research });
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.errors.join(" ")).toContain("f99");
});

test("script rejects a reel shorter than 15 s or longer than 30 s", () => {
  const s: any = script();
  s.reel.beats = [{ startSec: 0, durationSec: 5, text: bi("x"), visualIntent: "v", factIds: [] }];
  expect(validateDoc("script", s, { research }).ok).toBe(false);
});

const shot = (description: string) => ({
  shotId: "reel-01", format: "reel", index: 0, startSec: 0, durationSec: 5, aspect: "9:16",
  visual: { type: "image", description }, overlay: bi("Hook"),
});

test("shot_list accepts a text-free visual", () => {
  expect(validateDoc("shot_list", { shots: [shot("a desk lamp dimming in a dark room")] }, {}).ok).toBe(true);
});

test("shot_list rejects a visual that asks for words", () => {
  for (const d of ['a sign that says "quit"', "a poster with the title Scope", "a logo on a mug", "caption at the bottom", `a sign reading \u201Cquit\u201D`, "a sign with words on it", "big letters on a wall"]) {
    expect(validateDoc("shot_list", { shots: [shot(d)] }, {}).ok).toBe(false);
  }
});

test("step_map rejects a shot id that is not in the shot list", () => {
  const shotList = { shots: [shot("a desk lamp")] };
  const good = { shots: [{ shotId: "reel-01", steps: ["image", "overlay"] }], set: { reel: ["stitch", "music", "export"], carousel: [], post: [] } };
  expect(validateDoc("step_map", good, { shot_list: shotList }).ok).toBe(true);
  const bad = { ...good, shots: [{ shotId: "reel-99", steps: ["image"] }] };
  expect(validateDoc("step_map", bad, { shot_list: shotList }).ok).toBe(false);
});

test("step_map: each shot's first step must match its visual type", () => {
  const shotList = { shots: [shot("a desk lamp"), { ...shot("a desk lamp"), shotId: "car-01", format: "carousel", aspect: "4:5", visual: { type: "card", description: "a clean slide" } }] };
  const ok = { shots: [{ shotId: "reel-01", steps: ["image", "overlay"] }, { shotId: "car-01", steps: ["card"] }], set: { reel: ["stitch"], carousel: ["export"], post: [] } };
  expect(validateDoc("step_map", ok, { shot_list: shotList }).ok).toBe(true);
  const bad = { ...ok, shots: [{ shotId: "reel-01", steps: ["image", "overlay"] }, { shotId: "car-01", steps: ["image", "overlay"] }] };
  const r = validateDoc("step_map", bad, { shot_list: shotList });
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.errors.join(" ")).toContain('car-01 is a card shot');
});

test("step_map: every shot in the shot list must be mapped", () => {
  const shotList = { shots: [shot("a desk lamp"), { ...shot("a window"), shotId: "reel-02" }] };
  const partial = { shots: [{ shotId: "reel-01", steps: ["image"] }], set: { reel: [], carousel: [], post: [] } };
  const r = validateDoc("step_map", partial, { shot_list: shotList });
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.errors.join(" ")).toContain("reel-02 is not mapped");
});
