import { afterAll, describe, expect, test } from "bun:test";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Everything renders into a throwaway root; nothing touches <data dir>.
const ROOT = mkdtempSync(join(tmpdir(), "mytodo-carousel-test-"));
const INPUTS = join(ROOT, "inputs");
mkdirSync(INPUTS, { recursive: true });
process.env.MYTODO_CAROUSEL_DIR = join(ROOT, "renders");
process.env.MYTODO_CAROUSEL_INPUT_ROOTS = INPUTS;
const AVATAR = join(INPUTS, "avatar.png");
copyFileSync(join(import.meta.dir, "test-fixtures", "avatar.png"), AVATAR);

const { produceCarousel, stats } = await import("./client");
const { inline } = await import("./html");
const { CarouselSpec } = await import("./spec");
const { chromeVersion } = await import("./render");
const { conformance } = await import("@reelwright/media");
afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

const canRender = Boolean(await chromeVersion());

const spec = (over: Record<string, unknown> = {}) => ({
  slug: "test-carousel",
  author: { avatar: AVATAR },
  langs: {
    en: {
      caption: "A caption.",
      hashtags: ["#test"],
      slides: [
        { pill: { icon: "box", text: "Part 1" }, blocks: [{ type: "kicker", text: "~~Old question?~~" }, { type: "title", text: "A new ==question==." }], alt: "Title slide with a new question." },
        { blocks: [{ type: "headline", text: "Two ==steps.==" }, { type: "steps", items: [{ hue: "edit", icon: "db", title: "`GET /x`", sub: "Read" }, { hue: "intro", icon: "approve", title: "Approve", highlight: true }] }], alt: "Two steps: read, then approve." },
      ],
    },
    fa: {
      caption: "یک کپشن.",
      slides: [{ blocks: [{ type: "kicker", text: "سؤال قدیمی؟" }, { type: "headline", text: "یک ==API== تازه" }], alt: "اسلاید آزمایشی با یک تیتر." }],
    },
  },
  ...over,
});

// A one-slide spec whose text refers to a fact, and a reader that returns a fixed count.
const factSpec = (text: string) => ({ slug: "test-facts", author: { avatar: AVATAR }, langs: {
  en: { caption: "c", slides: [{ blocks: [{ type: "headline", text }], alt: "a proof slide" }] },
  fa: { caption: "c", slides: [{ blocks: [{ type: "headline", text }], alt: "اسلاید مدرک" }] },
} });
const counter = (value: number) => ({ kind: "count" as const, source: { en: "test", fa: "آزمون" }, read: async () => value });

describe("inline markup", () => {
  test("escapes spec text, so a spec can't inject HTML", () => {
    expect(inline(`<script>alert("x")</script>`, false)).toBe("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
  });
  test("renders gold, bold, strike and code", () => {
    expect(inline("a ==b== **c** ~~d~~ `e`", false))
      .toBe('a <span class="g">b</span> <b>c</b> <s class="strike">d</s> <code>e</code>');
  });
  test("isolates Latin runs in Persian, and only in Persian", () => {
    expect(inline("از طریق ==API== و Next.js؟", true)).toBe('از طریق <span class="g"><bdi>API</bdi></span> و <bdi>Next.js</bdi>؟');
    expect(inline("via API", false)).toBe("via API");
  });
});

describe("canvases", () => {
  test("default to portrait; de-duplicated and in a fixed order, so the same set is one identity", () => {
    expect(CarouselSpec.parse(spec()).canvases).toEqual(["portrait"]);
    expect(CarouselSpec.parse(spec({ canvases: ["story", "square", "story", "portrait"] })).canvases).toEqual(["portrait", "square", "story"]);
  });
  test("an unknown canvas is refused", async () => {
    const r = await produceCarousel(spec({ canvases: ["landscape"] }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.stage).toBe("validate_params");
  });
  test("hyphenated words never break at the hyphen (LTR only)", () => {
    expect(inline("an AI-native store", false)).toBe('an <span class="nw">AI-native</span> store');
  });
});

describe("refused at validate_params", () => {
  const refused = async (input: unknown, why: RegExp) => {
    const r = await produceCarousel(input);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.stage).toBe("validate_params");
    expect(r.error).toMatch(why);
    expect(conformance(r)).toEqual([]);
  };
  test("a spec that doesn't validate", () => refused(spec({ slug: "Not A Slug" }), /slug/));
  test("an unknown icon", () => refused({ ...spec(), langs: { en: { caption: "c", slides: [{ pill: { icon: "rocket", text: "x" }, blocks: [{ type: "lead", text: "x" }], alt: "an alt text" }] } } }, /icon/));
  test("strike-through in Persian", () =>
    refused({ ...spec(), langs: { fa: { caption: "c", slides: [{ blocks: [{ type: "headline", text: "~~وردپرس~~" }], alt: "an alt text" }] } } }, /strike/));
  test("an avatar outside the input roots", () => refused(spec({ author: { avatar: "/etc/hosts" } }), /must live under/));
  test("a fact that doesn't exist", () => refused(factSpec("{{fact:nope}}"), /unknown fact.*nope/));
  test("a fact whose source can't be read", async () => {
    const r = await produceCarousel(factSpec("{{fact:n}}"), { factReaders: { n: { ...counter(1), read: async () => { throw new Error("offline"); } } } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect([r.stage, r.error]).toEqual(["validate_params", "fact n couldn't be read: offline"]);
  });
});

describe.skipIf(!canRender)("render", () => {
  test("EN + FA: slides, PDF, sheet and captions, validated on disk; a repeat is a cache hit", async () => {
    const r = await produceCarousel(spec());
    if (!r.ok) throw new Error(`${r.stage}: ${r.error}`);
    expect(conformance(r)).toEqual([]);
    expect(r.cached).toBe(false);
    expect(r.info.slides).toEqual({ en: 2, fa: 1 });
    const roles = r.outputs.map((o) => o.role).sort();
    expect(roles).toEqual(["document_en", "document_fa", "sheet_en", "sheet_fa", "slide_en_01", "slide_en_02", "slide_fa_01"]);
    for (const o of r.outputs.filter((o) => o.role.startsWith("slide_"))) expect([o.width, o.height]).toEqual([1080, 1350]);
    // A spec without `canvases` keeps the layout it had before there were other canvases.
    expect(r.info.canvases).toEqual(["portrait"]);
    for (const f of ["en/slide-01.png", "en/slide-02.png", "en/sheet.png", "en/linkedin.pdf", "en/captions.md", "fa/slide-01.png", "fa/sheet.png", "fa/linkedin.pdf"]) {
      expect(existsSync(join(r.dir, f))).toBe(true);
    }
    for (const d of ["en/square", "en/story", "fa/square", "fa/story"]) expect(existsSync(join(r.dir, d))).toBe(false);
    expect(r.info.sheets).toEqual({ en: join(r.dir, "en", "sheet.png"), fa: join(r.dir, "fa", "sheet.png") });
    const caps = readFileSync(r.info.captions.en!, "utf8");
    expect(caps).toContain("A caption.");
    expect(caps).toContain("#test");
    expect(caps).toContain("2. Two steps: read, then approve.");

    const launches = stats.chromeLaunches;
    const again = await produceCarousel(spec());
    if (!again.ok) throw new Error(again.error);
    expect(again.cached).toBe(true);
    expect(again.key).toBe(r.key);
    expect(stats.chromeLaunches).toBe(launches);
  }, 120_000);

  test("the avatar's bytes are in the identity, not its path", async () => {
    const moved = join(INPUTS, "moved.png");
    copyFileSync(AVATAR, moved);
    const a = await produceCarousel(spec());
    const b = await produceCarousel(spec({ author: { avatar: moved } }));
    expect(a.ok && b.ok && a.key === b.key).toBe(true);
  }, 120_000);

  test("facts: resolved per language, recorded in facts.json, and part of the identity", async () => {
    const text = "{{fact:n}} merged · {{fact:n.source}}";
    const a = await produceCarousel(factSpec(text), { factReaders: { n: counter(86) } });
    if (!a.ok) throw new Error(`${a.stage}: ${a.error}`);
    expect(conformance(a)).toEqual([]);
    expect(a.params).toMatchObject({ langs: { en: { slides: [{ blocks: [{ text: "86 merged · test" }] }] }, fa: { slides: [{ blocks: [{ text: "۸۶ merged · آزمون" }] }] } } });
    const recorded = JSON.parse(readFileSync(join(a.dir, "facts.json"), "utf8"));
    expect(recorded.n).toMatchObject({ kind: "count", value: 86, source: { en: "test", fa: "آزمون" } });
    expect(a.info.facts).toEqual(recorded);

    const same = await produceCarousel(factSpec(text), { factReaders: { n: counter(86) } });
    expect(same.ok && same.cached && same.key === a.key).toBe(true);
    const moved = await produceCarousel(factSpec(text), { factReaders: { n: counter(87) } });
    expect(moved.ok && moved.key !== a.key).toBe(true);
  }, 120_000);

  test("a damaged output is noticed on the next run and produced again", async () => {
    const r = await produceCarousel(spec());
    if (!r.ok) throw new Error(r.error);
    rmSync(join(r.dir, "en", "linkedin.pdf"));
    const again = await produceCarousel(spec());
    if (!again.ok) throw new Error(again.error);
    expect(again.cached).toBe(false);
    expect(existsSync(join(r.dir, "en", "linkedin.pdf"))).toBe(true);
  }, 120_000);

  test("all three canvases, EN + FA: unique roles, the right sizes, per-canvas dirs, PDF portrait-only", async () => {
    const r = await produceCarousel(spec({ canvases: ["portrait", "square", "story"] }));
    if (!r.ok) throw new Error(`${r.stage}: ${r.error}`);
    expect(conformance(r)).toEqual([]);
    expect(r.info.canvases).toEqual(["portrait", "square", "story"]);
    const roles = r.outputs.map((o) => o.role).sort();
    expect(roles).toEqual([
      "document_en", "document_fa",
      "sheet_en", "sheet_en_square", "sheet_en_story", "sheet_fa", "sheet_fa_square", "sheet_fa_story",
      "slide_en_01", "slide_en_02", "slide_en_square_01", "slide_en_square_02", "slide_en_story_01", "slide_en_story_02",
      "slide_fa_01", "slide_fa_square_01", "slide_fa_story_01",
    ]);
    const size = (role: string) => { const o = r.outputs.find((x) => x.role === role)!; return [o.width, o.height]; };
    expect(size("slide_en_01")).toEqual([1080, 1350]);
    expect(size("slide_fa_square_01")).toEqual([1080, 1080]);
    expect(size("slide_en_story_02")).toEqual([1080, 1920]);
    expect(size("sheet_en_story")).toEqual([1080, 960]);
    expect(r.outputs.find((o) => o.role === "slide_en_square_02")!.path).toBe(join(r.dir, "en", "square", "slide-02.png"));
    expect(r.info.sheets.fa_story).toBe(join(r.dir, "fa", "story", "sheet.png"));
    expect(existsSync(join(r.dir, "en", "square", "linkedin.pdf"))).toBe(false);
  }, 180_000);

  test("a slide that fits portrait but not square fails, and the error names the canvas", async () => {
    // Short checklist rows don't wrap, so the square's 270px less height is all that differs.
    const items = Array.from({ length: 6 }, (_, i) => ({ hue: "edit", icon: "check", text: `Checklist item number ${i + 1}` }));
    const tall = (canvases: string[]) => ({ ...spec(), slug: "tall", canvases, langs: { en: { caption: "c", slides: [
      { blocks: [{ type: "headline", text: "A tall ==slide.==", size: 130 }, { type: "checklist", items }], alt: "an alt text" },
    ] } } });
    expect((await produceCarousel(tall(["portrait"]))).ok).toBe(true);
    const r = await produceCarousel(tall(["portrait", "square"]));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.stage).toBe("validate_output");
    expect(r.error).toMatch(/^en square slide 1 doesn't fit/);
    expect(conformance(r)).toEqual([]);
  }, 180_000);

  test("a slide that doesn't fit fails at validate_output", async () => {
    const long = "This headline is far too long for one slide. ".repeat(6);
    const r = await produceCarousel({ ...spec(), slug: "too-long", langs: { en: { caption: "c", slides: [{ blocks: [{ type: "headline", text: long, size: 120 }], alt: "an alt text" }] } } });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.stage).toBe("validate_output");
    expect(r.error).toMatch(/doesn't fit/);
    expect(conformance(r)).toEqual([]);
  }, 120_000);
});

describe("motion (#228)", () => {
  const { buildTimeline, ffmpegVersion } = require("./motion") as typeof import("./motion");
  const BLUE = "4A86C5";
  // A transparent 400×300 clip with a 200×100 blue rectangle: what's visible is only the rectangle.
  const CLIP = join(INPUTS, "clip.mov");
  const makeClip = async () => {
    if (existsSync(CLIP)) return;
    const r = Bun.spawnSync(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=black@0.0:s=400x300:r=30:d=1.5,format=rgba",
      "-f", "lavfi", "-i", `color=c=0x${BLUE}:s=200x100:r=30:d=1.5`, "-filter_complex", "[0][1]overlay=100:120:format=auto,format=rgba",
      "-c:v", "png", CLIP]);
    if (r.exitCode !== 0) throw new Error(r.stderr.toString());
  };
  const near = (hex: string, want: string, tol = 12) =>
    [0, 2, 4].every((i) => Math.abs(parseInt(hex.slice(i, i + 2), 16) - parseInt(want.slice(i, i + 2), 16)) <= tol);
  const motionSpec = (slides: unknown[]) => ({ slug: "motion", author: { avatar: AVATAR }, langs: { en: { caption: "c", slides } } });

  test("a build's timeline: items stagger, a highlight pulses, and the MP4 runs at least 3 s", () => {
    const slide = CarouselSpec.parse(motionSpec([{ motion: "build", pill: { icon: "box", text: "p" }, blocks: [
      { type: "headline", text: "h" },
      { type: "steps", items: [{ hue: "edit", icon: "db", title: "a" }, { hue: "intro", icon: "approve", title: "b", highlight: true }] },
    ], alt: "an alt text" }])).langs.en!.slides[0]!;
    const tl = buildTimeline(slide);
    expect(tl.frames).toBe(Math.round(tl.seconds * 30));
    expect(tl.seconds).toBeGreaterThanOrEqual(3);
    expect(tl.css).toContain(".bd>:nth-child(3)>:nth-child(1)"); // first step (pill is child 1)
    expect(tl.css).toContain(".bd>:nth-child(3)>:nth-child(2){animation:draw"); // its connector
    expect(tl.css).toMatch(/pulse \.9s/);
  });

  test("build and a video on one slide, or a video outside the input roots, are refused", async () => {
    await makeClip();
    const both = await produceCarousel(motionSpec([{ motion: "build", blocks: [{ type: "video", src: CLIP }], alt: "an alt text" }]));
    expect(both).toMatchObject({ ok: false, stage: "validate_params" });
    if (!both.ok) expect(both.error).toMatch(/can't share a slide/);
    const outside = await produceCarousel(motionSpec([{ blocks: [{ type: "video", src: "/etc/hosts" }], alt: "an alt text" }]));
    expect(outside).toMatchObject({ ok: false, stage: "validate_params" });
  });

  test.skipIf(!canRender)("animated slides become Instagram-spec MP4s next to their PNGs; a repeat is a cache hit", async () => {
    if (!(await ffmpegVersion())) return;
    await makeClip();
    const s = motionSpec([
      { motion: "build", blocks: [{ type: "headline", text: "Two ==steps.==" }, { type: "steps", items: [{ hue: "edit", icon: "db", title: "a" }, { hue: "intro", icon: "approve", title: "b" }] }], alt: "a build slide" },
      { blocks: [{ type: "video", src: CLIP, height: 500 }, { type: "headline", text: "A ==clip.==" }], alt: "a video slide" },
      { blocks: [{ type: "headline", text: "Still." }], alt: "a still slide" },
    ]);
    const r = await produceCarousel(s);
    if (!r.ok) throw new Error(`${r.stage}: ${r.error}`);
    expect(conformance(r)).toEqual([]);
    const v1 = r.outputs.find((o) => o.role === "video_en_01")!, v2 = r.outputs.find((o) => o.role === "video_en_02")!;
    expect(r.outputs.find((o) => o.role === "video_en_03")).toBeUndefined(); // a still slide stays a still
    expect(v1.frames).toBe(buildTimeline(CarouselSpec.parse(s).langs.en!.slides[0]!).frames);
    expect(v2.frames).toBe(Math.ceil((1.5 + 2) * 30)); // the clip, then a 2 s hold
    for (const v of [v1, v2]) expect([v.codec, v.width, v.height, v.fps]).toEqual(["h264", 1080, 1350, 30]);
    expect(r.info.videos?.en).toEqual([v1.path, v2.path]);

    // The clip's visible 200×100 is fitted to the box's 896 px width (896×448), centred in it, and
    // the still PNG shows it — the composed frame, not the empty box (a real bug, caught by eye).
    // Scan the centre column rather than guess where the box landed.
    const blueRows = (path: string, at = 0, tol = 12) => {
      const r = Bun.spawnSync(["ffmpeg", "-v", "error", "-ss", String(at), "-i", path, "-vf", "crop=1:1350:540:0,format=rgb24", "-frames:v", "1", "-f", "rawvideo", "-"]);
      const px = r.stdout;
      let n = 0;
      for (let y = 0; y < 1350; y++) if (near(px.subarray(y * 3, y * 3 + 3).toString("hex").toUpperCase(), BLUE, tol)) n++;
      return n;
    };
    const stillRows = blueRows(join(r.dir, "en", "slide-02.png"));
    expect(stillRows).toBeGreaterThan(440); // ~448 px tall: 100 px of visible clip scaled ×4.48
    expect(stillRows).toBeLessThan(456);
    expect(blueRows(v2.path, 1.0, 20)).toBeGreaterThan(400);

    const launches = stats.chromeLaunches;
    const again = await produceCarousel(s);
    expect(again).toMatchObject({ ok: true, cached: true, key: r.key });
    expect(stats.chromeLaunches).toBe(launches);
  }, 300_000);
});
