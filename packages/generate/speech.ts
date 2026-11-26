import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { contentAddressedJob, failure, mediaKey, run, sha256, tail, validateOutputs, type MediaFailure, type MediaSuccess, type OutputExpect } from "@reelwright/media";
import { post } from "./avalai";
import { ffmpegVersion, renderRoot } from "./common";
import { cleanWav, tailCheck } from "./wav";

// Speech generator (#233): Persian narration through AvalAI's /v1/audio/speech with Gemini TTS
// (voice Algenib, owner-approved 2026-10-04), replacing the free Gemini key's 10-requests-a-day cap.
// Request shape per docs.avalai.ir/en/guides/text-to-speech and ~/aval-ai/MEDIA_APIS.md: the voice
// is {name, languageCode}; the input is a verbatim transcript (no inline directions).
//
// Two lessons from the 2026-10-04 eve reel carry over:
//  - Decode the answer AS WAV. Read as raw PCM, the RIFF header plays as a click and Gemini's C2PA
//    provenance chunk as a ~0.13 s noise burst. AvalAI's answers go further: the declared `data`
//    length runs to EOF with the C2PA chunk inside it, so even ffmpeg decodes it (#273). cleanWav
//    cuts the PCM where the embedded chunk starts, and tailCheck fails any take whose last 300 ms
//    still has a burst.
//  - Leak guard. A model can speak a style direction aloud, so every take is transcribed with
//    whisper-cli and checked against the input text (see leakCheck); a bad take is retried once.

const TEMPLATE = "speech";
const VERSION = 2; // 2: embedded C2PA cut + tail check (#273)
const RATE = 24_000;
export const DEFAULT_MODEL = "gemini-3.8-flash-tts";
export const DEFAULT_VOICE = "Algenib";

export const speechSchema = z.object({
  text: z.string().min(1).max(4000),
  voice: z.string().regex(/^[A-Za-z]+$/).default(DEFAULT_VOICE),
  language: z.string().regex(/^[a-z]{2}-[A-Z]{2}$/).default("fa-IR"),
  model: z.enum(["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"]).default(DEFAULT_MODEL),
});
export type SpeechParams = z.input<typeof speechSchema>;

// ---- leak guard ------------------------------------------------------------------------------

const norm = (s: string) => s
  .replace(/[ي]/g, "ی").replace(/[ك]/g, "ک").replace(/[ً-ٰٟ]/g, "")
  .replace(/[.,،؛;:!?؟«»"'()\[\]\-–—…]/g, " ").toLowerCase();
const words = (s: string) => norm(s).replace(/‌/g, " ").split(/\s+/).filter((w) => w.length >= 3);
const joined = (s: string) => norm(s).replace(/[\s‌]/g, "");
/** Lenient containment: Persian is colloquialised by the voice (می‌کنند → می‌کنن, است → هست),
 *  so a word also counts when it matches with its first or last letter dropped. */
const found = (w: string, hay: string) =>
  hay.includes(w) || (w.length >= 4 && (hay.includes(w.slice(0, -1)) || hay.includes(w.slice(1))));

export type LeakVerdict = { ok: boolean; reason?: string; extra: string[]; coverage: number };

/**
 * Compares a transcript with the text that was meant to be spoken. Words of 3+ letters only.
 *  - extra: transcript words found nowhere in the input. A leaked direction adds a run of them;
 *    transliterated Latin ("Claude Code" → «کلاد کود») adds a few legitimately. Leak when there
 *    are more than max(3, 30% of the transcript's words).
 *  - coverage: share of the input's words heard in the transcript. Under 50% = truncated or wrong.
 */
export function leakCheck(input: string, transcript: string): LeakVerdict {
  const hayIn = joined(input);
  const hayOut = joined(transcript);
  const tw = words(transcript);
  const extra = tw.filter((w) => !found(w, hayIn));
  const iw = words(input).filter((w) => /[؀-ۿ]/.test(w)); // Latin words come back transliterated
  const coverage = iw.length ? iw.filter((w) => found(w, hayOut)).length / iw.length : 1;
  if (!tw.length) return { ok: false, reason: "the transcript is empty", extra, coverage };
  if (extra.length > Math.max(3, 0.3 * tw.length)) return { ok: false, reason: `words that aren't in the text: ${extra.join(" ")}`, extra, coverage };
  if (coverage < 0.5) return { ok: false, reason: `only ${Math.round(coverage * 100)}% of the text was heard`, extra, coverage };
  return { ok: true, extra, coverage };
}

/** whisper-cli transcript of a WAV (converted to 16 kHz mono first). */
export async function whisperTranscribe(wav: string, language = "fa"): Promise<string> {
  const bin = process.env.MYTODO_WHISPER_BIN || "whisper-cli";
  const model = process.env.MYTODO_WHISPER_MODEL || join(homedir(), "models/whisper/ggml-large-v3-turbo-q5_0.bin");
  const w16 = wav.replace(/\.wav$/, ".16k.wav");
  await run("ffmpeg", ["-v", "error", "-y", "-i", wav, "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", w16], join(wav, ".."), 60_000);
  const r = await run(bin, ["-m", model, "-l", language, "-nt", "-f", w16], join(wav, ".."), 180_000);
  if (r.code !== 0) throw new Error(`whisper failed: ${tail(r.stdout, 3)}`);
  return r.raw.toString("utf8").replace(/\s+/g, " ").trim();
}

// ---- producer --------------------------------------------------------------------------------

const expects: OutputExpect[] = [{ role: "deliverable", file: "speech.wav", width: 0, height: 0, alpha: false, audio: { sampleRate: RATE, channels: 1 } }];

export async function generateSpeech(raw: SpeechParams, opts: {
  force?: boolean; fetchImpl?: typeof fetch; transcribe?: (wav: string, language: string) => Promise<string>;
} = {}): Promise<MediaSuccess | MediaFailure> {
  const t0 = Date.now();
  const parsed = speechSchema.safeParse(raw);
  if (!parsed.success) return failure(TEMPLATE, "validate_params", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  const p = parsed.data;
  const transcribe = opts.transcribe ?? whisperTranscribe;
  let ffmpeg: string;
  try { ffmpeg = await ffmpegVersion(); } catch (e) { return failure(TEMPLATE, "setup", (e as Error).message); }
  const key = mediaKey({ template: TEMPLATE, version: VERSION, text: sha256(p.text), voice: p.voice, language: p.language, model: p.model, ffmpeg, rate: RATE });
  const dir = join(renderRoot(), "speech", key);

  return contentAddressedJob({
    template: TEMPLATE, key, dir, force: opts.force, lockStaleAfterS: 600,
    revalidate: () => validateOutputs(dir, expects),
    produce: async () => {
      const attempts: any[] = [];
      for (let i = 1; i <= 2; i++) {
        const call = await post("/v1/audio/speech",
          { model: p.model, voice: { name: p.voice, languageCode: p.language }, input: p.text, response_format: "wav" },
          { expect: "bytes", fetchImpl: opts.fetchImpl });
        const a: any = { attempt: i, status: call.status, request_id: call.requestId, seconds: call.seconds };
        attempts.push(a);
        if (call.error || !call.bytes) {
          a.error = call.error ?? "empty response";
          if (call.status >= 400 && call.status < 500 && call.status !== 429) break; // a refusal won't change on retry
          continue;
        }
        if (call.bytes.subarray(0, 4).toString("latin1") !== "RIFF") { a.error = "the answer isn't a WAV file"; continue; }
        writeFileSync(join(dir, `take-${i}.raw.wav`), call.bytes); // as received, for evidence
        let cleaned: { wav: Buffer; dropped: number };
        try { cleaned = cleanWav(call.bytes); } catch (e) { a.error = `unreadable WAV: ${(e as Error).message}`; continue; }
        a.dropped_bytes = cleaned.dropped;
        const rawWav = join(dir, `take-${i}.clean.wav`);
        writeFileSync(rawWav, cleaned.wav);
        // Read as WAV (never raw PCM), drop metadata chunks, 10 ms fade in / 40 ms fade out.
        const out = join(dir, "speech.wav");
        const enc = await run("ffmpeg", ["-v", "error", "-y", "-i", rawWav, "-map_metadata", "-1",
          "-af", "afade=t=in:d=0.01,areverse,afade=t=in:d=0.04,areverse", "-ar", String(RATE), "-ac", "1", "-c:a", "pcm_s16le", out], dir, 60_000);
        if (enc.code !== 0) { a.error = `ffmpeg: ${tail(enc.stdout, 3)}`; continue; }
        let transcript: string;
        try { transcript = await transcribe(out, p.language.slice(0, 2)); } catch (e) {
          return failure(TEMPLATE, "setup", `the leak guard couldn't run: ${(e as Error).message}`, { key, dir });
        }
        const verdict = leakCheck(p.text, transcript);
        Object.assign(a, { transcript, guard: verdict });
        if (!verdict.ok) { a.error = `leak guard: ${verdict.reason}`; continue; }
        writeFileSync(join(dir, "transcript.txt"), transcript + "\n");
        const { outputs, checks } = await validateOutputs(dir, expects);
        const tailV = tailCheck(readFileSync(out));
        checks.push({ name: "no burst in the last 300 ms", ok: tailV.ok, detail: tailV.detail });
        checks.push({ name: "leak guard: transcript matches the text", ok: true, detail: `coverage ${Math.round(verdict.coverage * 100)}%, extra: ${verdict.extra.join(" ") || "none"}` });
        if (!checks.every((c) => c.ok)) {
          return failure(TEMPLATE, "validate_output", checks.filter((c) => !c.ok).map((c) => `${c.name} (${c.detail})`).join("; "), { key, dir });
        }
        return {
          ok: true as const, template: TEMPLATE, template_version: VERSION, key, cached: false, dir, outputs,
          runtime: `avalai ${p.model}; ${ffmpeg}`,
          params: p, inputs: {},
          info: {
            transcript, lines: [p.text],
            provider: { name: "avalai", model: p.model, voice: p.voice, request_id: call.requestId, seconds: call.seconds, attempts },
          },
          checks, timings: { total: (Date.now() - t0) / 1000, provider: attempts.reduce((s, x) => s + (x.seconds ?? 0), 0) },
        };
      }
      const last = attempts[attempts.length - 1];
      const stage = String(last?.error ?? "").startsWith("leak guard") ? "leak_guard" : "generate";
      return failure(TEMPLATE, stage, attempts.map((x) => `take ${x.attempt}: ${x.error}`).join(" | "), { key, dir, timings: { total: (Date.now() - t0) / 1000 } });
    },
  });
}

/** For revalidation of cached results: the transcript saved next to the audio. */
export const savedTranscript = (dir: string) => (existsSync(join(dir, "transcript.txt")) ? readFileSync(join(dir, "transcript.txt"), "utf8").trim() : null);
