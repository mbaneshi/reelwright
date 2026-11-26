import { afterAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Everything runs offline: a fake AvalAI (fetchImpl) and a fake transcriber. Nothing is spent and
// nothing touches <data dir>.
const ROOT = mkdtempSync(join(tmpdir(), "mytodo-generate-test-"));
process.env.MYTODO_GENERATE_DIR = join(ROOT, "renders");
process.env.MYTODO_GENERATE_INPUT_ROOTS = ROOT;
process.env.MYTODO_SPEND_DIR = join(ROOT, "spend"); // the shared AvalAI spend log (#232), kept out of <data dir>
process.env.AVALAI_MONTHLY_BUDGET_UNITS = "10";
const FAKE_KEY = "aa-test-key-that-must-never-appear-in-a-file";
process.env.AVALAI_API_KEY = FAKE_KEY;
const g = await import("./index");
const { conformance, pixelAt } = await import("@reelwright/media");
afterAll(() => rmSync(ROOT, { recursive: true, force: true }));

const ff = (...args: string[]) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args]);
// A 2:3 "render": #111010 ground (what gpt-image actually paints for "#1A1A1A") with a gold box.
const FIXTURE = join(ROOT, "render-2x3.png");
ff("-f", "lavfi", "-i", "color=c=0x111010:s=1024x1536,format=rgb24", "-vf", "drawbox=x=312:y=568:w=400:h=400:color=0xE5B53B:t=fill,format=rgb24", "-frames:v", "1", FIXTURE);
const PNG_B64 = readFileSync(FIXTURE).toString("base64");
// A 9:16 one, as Gemini would answer (JPEG, to exercise the PNG conversion).
const FIXTURE_916 = join(ROOT, "render-9x16.jpg");
ff("-f", "lavfi", "-i", "color=c=0x111010:s=768x1365", "-frames:v", "1", "-q:v", "2", FIXTURE_916);
const JPG_B64 = readFileSync(FIXTURE_916).toString("base64");

/** A fake AvalAI: answers by route; records every call. */
function fakeAvalai(routes: Record<string, (body: any) => Response>) {
  const calls: { url: string; body: any; auth: string | null }[] = [];
  const fetchImpl = (async (url: string, init: any) => {
    const body = JSON.parse(init.body);
    calls.push({ url, body, auth: init.headers.authorization });
    const path = new URL(url).pathname;
    const h = routes[path];
    return h ? h(body) : new Response("not found", { status: 404 });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}
const json = (o: unknown, id = "req-1") => new Response(JSON.stringify(o), { headers: { "content-type": "application/json", "avalai-request-id": id } });
const ok = (r: any) => { if (!r.ok) throw new Error(`${r.stage}: ${r.error}`); return r; };

describe("normalize", () => {
  test("2:3 → 1080×1920, padded with the image's own background, cached on repeat", async () => {
    const r = ok(await g.normalizeImage({ image: FIXTURE }));
    expect(conformance(r)).toEqual([]);
    const f = r.outputs[0];
    expect([f.width, f.height]).toEqual([1080, 1920]);
    expect(r.info.background).toBe("111010");
    expect((await pixelAt(f.path, 540, 60)).slice(0, 6)).toBe("111010"); // the top pad band
    expect((await pixelAt(f.path, 540, 1880)).slice(0, 6)).toBe("111010"); // the bottom pad band
    expect((await pixelAt(f.path, 540, 960)).slice(0, 6)).toBe("E5B53B"); // the picture, centred
    const again = ok(await g.normalizeImage({ image: FIXTURE }));
    expect(again.cached).toBe(true);
    expect(again.key).toBe(r.key);
  });

  test("refuses files outside the input roots, as a conformant failure", async () => {
    const r = await g.normalizeImage({ image: "/etc/hosts" });
    expect(r.ok).toBe(false);
    expect(conformance(r)).toEqual([]);
  });
});

describe("image", () => {
  test("style block prepended, gpt-image route, normalized, recorded provider info, no key on disk", async () => {
    const fake = fakeAvalai({ "/v1/images/generations": () => json({ data: [{ b64_json: PNG_B64 }], usage: { output_tokens: 343 } }, "req-img-1") });
    const prompt = `EP02: a loop of four nodes ${Date.now()}`;
    const r = ok(await g.generateImage({ prompt, style: "shorts-infographic" }, { fetchImpl: fake.fetchImpl }));
    expect(conformance(r)).toEqual([]);
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0].body).toMatchObject({ model: "gpt-image-2.5-flare", size: "1024x1536", quality: "medium", n: 1 });
    expect(fake.calls[0].body.prompt.startsWith("Vertical 9:16 infographic")).toBe(true);
    expect(fake.calls[0].body.prompt.endsWith(prompt)).toBe(true);
    expect(fake.calls[0].auth).toBe(`Bearer ${FAKE_KEY}`);
    const byRole = Object.fromEntries(r.outputs.map((o: any) => [o.role, o]));
    expect([byRole.master.width, byRole.master.height]).toEqual([1024, 1536]);
    expect([byRole.deliverable.width, byRole.deliverable.height]).toEqual([1080, 1920]);
    expect(r.info.provider).toMatchObject({ name: "avalai", model: "gpt-image-2.5-flare", request_id: "req-img-1", usage: { output_tokens: 343 } });
    expect(r.runtime.startsWith("avalai gpt-image-2.5-flare; ffmpeg")).toBe(true);
    expect(readFileSync(join(r.dir, "result.json"), "utf8")).not.toContain(FAKE_KEY);
    // The same request again: no second paid call.
    const again = ok(await g.generateImage({ prompt, style: "shorts-infographic" }, { fetchImpl: fake.fetchImpl }));
    expect(again.cached).toBe(true);
    expect(fake.calls).toHaveLength(1);
  });

  test("falls back to gemini-3.1-flash-image over chat completions when gpt-image fails", async () => {
    const fake = fakeAvalai({
      "/v1/images/generations": () => new Response(`{"error":"overloaded, key ${FAKE_KEY}"}`, { status: 503 }),
      "/v1/chat/completions": () => json({ choices: [{ message: { images: [{ image_url: { url: `data:image/jpeg;base64,${JPG_B64}` } }] } }] }, "req-gem-1"),
    });
    const r = ok(await g.generateImage({ prompt: `fallback ${Date.now()}` }, { fetchImpl: fake.fetchImpl }));
    expect(conformance(r)).toEqual([]);
    expect(fake.calls.map((c) => new URL(c.url).pathname)).toEqual(["/v1/images/generations", "/v1/chat/completions"]);
    expect(fake.calls[1].body).toMatchObject({ model: "gemini-3.1-flash-image", modalities: ["image", "text"],
      generationConfig: { imageConfig: { aspectRatio: "9:16" } } });
    expect(r.info.provider.model).toBe("gemini-3.1-flash-image");
    expect(r.info.provider.attempts[0].error).toContain("HTTP 503");
    expect(JSON.stringify(r)).not.toContain(FAKE_KEY); // the key echoed in an error body is masked
    const master = r.outputs.find((o: any) => o.role === "master");
    expect(master.mime).toBe("image/png");
    expect([r.outputs.find((o: any) => o.role === "deliverable").width]).toEqual([1080]);
  });

  test("every route failing is a conformant failure; so are a missing key and an unknown style", async () => {
    const fake = fakeAvalai({});
    const r = await g.generateImage({ prompt: `nothing works ${Date.now()}` }, { fetchImpl: fake.fetchImpl });
    expect(r.ok).toBe(false);
    expect(conformance(r)).toEqual([]);
    expect((r as any).stage).toBe("generate");

    const style = await g.generateImage({ prompt: "x", style: "no-such-style" });
    expect(style.ok).toBe(false);
    expect((style as any).stage).toBe("validate_params");

    const saved = process.env.AVALAI_API_KEY;
    delete process.env.AVALAI_API_KEY;
    try {
      const nokey = await g.generateImage({ prompt: `no key ${Date.now()}`, fallback: false }, { fetchImpl: fake.fetchImpl });
      expect(nokey.ok).toBe(false);
      expect((nokey as any).error).toContain("AVALAI_API_KEY is not set");
    } finally { process.env.AVALAI_API_KEY = saved; }
  });
});

describe("speech", () => {
  // A WAV with a C2PA-style chunk after the audio, like Gemini's answers.
  const WAV = join(ROOT, "tone.wav");
  ff("-f", "lavfi", "-i", "sine=f=440:d=1:sample_rate=24000", "-ac", "1", "-c:a", "pcm_s16le", WAV);
  const base = readFileSync(WAV);
  const junk = Buffer.concat([Buffer.from("C2PA"), Buffer.from([16, 0, 0, 0]), Buffer.alloc(16, 0x7f)]);
  const withC2pa = Buffer.concat([base, junk]);
  withC2pa.writeUInt32LE(withC2pa.length - 8, 4);
  const TEXT = "بیشتر کسانی که از Claude Code استفاده می‌کنند، فکر می‌کنند با یک چت‌بات کار می‌کنند. اشتباه است.";
  const HEARD = "بیشتر کسانی که از کلاد کود استفاده می کنن فکر می کنن با یک چت بات کار می کنن اشتباه هست";
  const speechRoute = (id = "req-tts-1") => fakeAvalai({ "/v1/audio/speech": () => new Response(withC2pa, { headers: { "content-type": "audio/wav", "avalai-request-id": id } }) });

  test("leak guard: the real 2026-10-05 probe transcript passes; a spoken direction and a truncation don't", () => {
    expect(g.leakCheck(TEXT, HEARD).ok).toBe(true);
    const leaked = g.leakCheck(TEXT, `با لحن گرم و آرام و دوستانه بخوان لطفا آهسته ${HEARD}`);
    expect(leaked.ok).toBe(false);
    expect(leaked.reason).toContain("aren't in the text");
    expect(g.leakCheck(TEXT, "بیشتر کسانی").ok).toBe(false);
  });

  test("Algenib fa-IR request, WAV decoded as WAV, 24 kHz mono, transcript recorded", async () => {
    const fake = speechRoute();
    const r = ok(await g.generateSpeech({ text: TEXT }, { fetchImpl: fake.fetchImpl, transcribe: async () => HEARD }));
    expect(conformance(r)).toEqual([]);
    expect(fake.calls[0].body).toEqual({ model: "gemini-3.8-flash-tts", voice: { name: "Algenib", languageCode: "fa-IR" }, input: TEXT, response_format: "wav" });
    const f = r.outputs[0];
    expect(f).toMatchObject({ mime: "audio/wav", codec: "pcm_s16le", sample_rate: 24000, channels: 1 });
    expect(f.duration_s).toBeGreaterThan(0.9);
    expect(f.duration_s).toBeLessThan(1.1); // the C2PA chunk didn't become audio
    expect(r.info.transcript).toBe(HEARD);
    expect(r.info.provider).toMatchObject({ model: "gemini-3.8-flash-tts", voice: "Algenib", request_id: "req-tts-1" });
    const again = ok(await g.generateSpeech({ text: TEXT }, { fetchImpl: fake.fetchImpl, transcribe: async () => HEARD }));
    expect(again.cached).toBe(true);
    expect(fake.calls).toHaveLength(1);
  });

  // #273: AvalAI's real shape — the declared `data` length runs to EOF with a C2PA chunk inside it.
  // Synthetic: 1 s of tone, then a C2PA chunk of loud bytes counted into the data size.
  const embedded = (() => {
    const w = g.parseWav(base);
    const loud = Buffer.alloc(3200);
    for (let i = 0; i < loud.length; i += 2) loud.writeInt16LE(i % 4 ? 32767 : -32768, i);
    const c2pa = Buffer.concat([Buffer.from("C2PA"), Buffer.alloc(4), Buffer.from("jumb"), loud]);
    c2pa.writeUInt32LE(c2pa.length - 8, 4);
    const wav = g.buildWav(w.fmt, Buffer.concat([w.pcm, c2pa])); // data size covers the chunk
    return { wav, chunkBytes: c2pa.length, pcmBytes: w.pcm.length };
  })();

  test("#273 parseWav cuts a C2PA chunk embedded inside the declared data length", () => {
    const w = g.parseWav(embedded.wav);
    expect(w.pcm.length).toBe(embedded.pcmBytes);
    expect(w.dropped).toBe(embedded.chunkBytes);
    // Read naively (trusting the declared size), the last samples are the chunk's full-scale bytes.
    const naiveTail = embedded.wav.subarray(embedded.wav.length - 200);
    let fullScale = 0;
    for (let i = 0; i + 1 < naiveTail.length; i += 2) if (Math.abs(naiveTail.readInt16LE(i)) >= 32700) fullScale++;
    expect(fullScale).toBeGreaterThan(50);
    expect(g.tailCheck(g.cleanWav(embedded.wav).wav).ok).toBe(true);
  });

  test("#273 a take with an embedded C2PA chunk comes out clean (no tail burst, ~1 s)", async () => {
    const fake = fakeAvalai({ "/v1/audio/speech": () => new Response(embedded.wav, { headers: { "content-type": "audio/wav", "avalai-request-id": "req-273" } }) });
    const r = ok(await g.generateSpeech({ text: `${TEXT} ۲۷۳` }, { fetchImpl: fake.fetchImpl, transcribe: async () => HEARD }));
    expect(conformance(r)).toEqual([]);
    expect(r.outputs[0].duration_s).toBeLessThan(1.05);
    expect(r.info.provider.attempts[0].dropped_bytes).toBe(embedded.chunkBytes);
    expect(r.checks.find((c: any) => c.name === "no burst in the last 300 ms")?.ok).toBe(true);
  });

  test("#273 tailCheck flags a full-scale burst in the last 300 ms, not one earlier", () => {
    const w = g.parseWav(base);
    const pcm = Buffer.from(w.pcm);
    const burstAt = (fromEnd: number) => {
      const b = Buffer.from(pcm);
      const start = b.length - fromEnd;
      for (let i = start; i < start + 960; i += 2) b.writeInt16LE(i % 4 ? 32767 : -32768, i);
      return g.buildWav(w.fmt, b);
    };
    expect(g.tailCheck(burstAt(1200)).ok).toBe(false);   // 25 ms before the end
    expect(g.tailCheck(burstAt(24000)).ok).toBe(true);   // 0.5 s before the end: outside the window
    expect(g.tailCheck(base).ok).toBe(true);
  });

  test("a leaked take is retried once; two leaked takes fail at leak_guard", async () => {
    const text = `${TEXT} ${Date.now()}`;
    let n = 0;
    const fake = speechRoute();
    const r = ok(await g.generateSpeech({ text }, { fetchImpl: fake.fetchImpl, transcribe: async () => (++n === 1 ? `لطفا با لحن گرم و آرام و دوستانه بخوان ${HEARD}` : HEARD) }));
    expect(fake.calls).toHaveLength(2);
    expect(r.info.provider.attempts[0].error).toContain("leak guard");

    const fake2 = speechRoute();
    const bad = await g.generateSpeech({ text: `${text} دوباره` }, { fetchImpl: fake2.fetchImpl, transcribe: async () => "یک متن کاملا متفاوت درباره آب و هوای امروز تهران و باران پاییزی" });
    expect(bad.ok).toBe(false);
    expect((bad as any).stage).toBe("leak_guard");
    expect(conformance(bad)).toEqual([]);
  });
});

describe("spend log and budget guard (#232)", () => {
  const { readMonth, monthKey, appendRecord } = require("@reelwright/models");
  const month = () => monthKey(new Date());

  test("each paid call appends a call record with the image price estimate", async () => {
    const fake = fakeAvalai({ "/v1/images/generations": () => json({ data: [{ b64_json: PNG_B64 }], usage: { input_tokens: 241, output_tokens: 343 } }, "req-spend-1") });
    ok(await g.generateImage({ prompt: `spend ${Date.now()}`, fallback: false }, { fetchImpl: fake.fetchImpl }));
    const rec = readMonth(month()).find((r: any) => r.type === "call" && r.request_id === "req-spend-1");
    expect(rec).toMatchObject({ job: "image", model: "gpt-image-2.5-flare", usage: { input: 241, output: 343 } });
    expect(rec.estimate_units).toBeCloseTo(0.011495, 6);
    expect(JSON.stringify(readMonth(month()))).not.toContain(FAKE_KEY);
  });

  test("at 95% of the monthly budget a media call is refused before any request is sent", async () => {
    appendRecord({ type: "call", ts: new Date().toISOString(), job: "draft", model: "gpt-6-luna", request_id: "req-big", usage: {}, estimate_units: 9.6 });
    const prev = process.env.OUTBOX_LIB;
    process.env.OUTBOX_LIB = join(ROOT, "no-outbox.ts"); // alert sending fails → retried later, never blocks
    try {
      const fake = fakeAvalai({ "/v1/images/generations": () => json({ data: [{ b64_json: PNG_B64 }] }, "req-never") });
      const r = await g.generateImage({ prompt: `over budget ${Date.now()}`, fallback: false }, { fetchImpl: fake.fetchImpl });
      expect(r.ok).toBe(false);
      expect(fake.calls.length).toBe(0);
      expect(JSON.stringify(r)).toContain("budget guard");
    } finally {
      if (prev === undefined) delete process.env.OUTBOX_LIB; else process.env.OUTBOX_LIB = prev;
    }
  });
});
