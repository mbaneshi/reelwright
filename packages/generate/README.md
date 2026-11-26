# @reelwright/generate — AI generators over the AvalAI API (#233)

Images and Persian narration from a paid API instead of a browser session. Owner decision
2026-10-05: the ChatGPT browser tool is shelved; AvalAI (`https://api.avalai.ir`, paid in toman,
key `AVALAI_API_KEY` from `~/.secrets`) is the route for images and TTS. Every producer here meets
the shared media contract (`packages/media/README.md`, d-006): validated params, a content-addressed
key (a repeat request is a cache hit and **costs nothing**), outputs validated on disk, conformant
failures, and one `content_assets` row per identity through the eve tools.

| Producer | Function | eve tool | Asset type | Output |
|---|---|---|---|---|
| Image | `generateImage` | `generate_image` | `generated_image` | `master.png` (as returned) + `image.png` 1080×1920 |
| Speech | `generateSpeech` | `synthesize_speech` | `generated_speech` | `speech.wav` 24 kHz mono + transcript |
| Normalize | `normalizeImage` | — (CLI) | — | `frame.png` W×H (default 1080×1920) |

Jobs land in `<data dir>/renders/generate/<kind>/<key>/` (`MYTODO_GENERATE_DIR`).

## CLI

```bash
source ~/.secrets
bun packages/generate/cli.ts image --style shorts-infographic --prompt-file ep02.txt   # [--quality high] [--force]
bun packages/generate/cli.ts speech --text "…"                                        # [--voice Algenib] [--language fa-IR]
bun packages/generate/cli.ts normalize --image ~/Screenshots/x.png                     # [--width 1080 --height 1920]
bun packages/generate/cli.ts cost <avalai-request-id>…                                 # exact cost, once booked
```

## Image

- **Routes** (from `~/aval-ai/MEDIA_APIS.md` and `~/aval-ai/docs/fa/providers/gemini.md`):
  `gpt-image-2.5-flare` (default) and `-sunburst` via `POST /v1/images/generations`, `1024x1536`,
  quality `low|medium|high` (GPT-Image routes always answer base64). The fallback,
  `gemini-3.1-flash-image`, is **not** an images-endpoint model on AvalAI: it goes through
  `POST /v1/chat/completions` with `modalities: ["image","text"]` and
  `generationConfig.imageConfig.aspectRatio: "9:16"`, and answers `message.images[].image_url.url`
  (a data URL, possibly JPEG; the master is always stored as PNG).
- **Style blocks**: `styles/<name>.txt`, prepended to the prompt. `shorts-infographic` is the
  owner's fixed block for the "Claude Code از صفر تا agent" Shorts. Editing a style file changes the
  identity, so the next request is a new image.
- **Normalize** (on by default): fit into 1080×1920 and pad with the image's **own** background,
  sampled 12 px in from the top-left corner (a screenshot has a thin dark edge).
  gpt-image paints the asked-for `#1A1A1A` as `#111010`; padding with `#1A1A1A` would leave a seam.
- **Cost** (2026-10-05, exact from the transaction lookup): `gpt-image-2.5-flare` medium 1024×1536
  costs **0.0114–0.0422 units (3,089–11,401 IRT) per image**, 18–59 s. Cost follows output image
  tokens: a sparse diagram ~343 tokens (~0.0115), a busier one 1,372 tokens (~0.042). `gemini-3.1-flash-image` is ~$0.067 per image per the docs, about 6× more,
  so it is only the fallback. `high` is ~4× medium.
- Generation isn't deterministic: the cache makes a repeat free; `--force` asks for a new take.

## Speech

- `POST /v1/audio/speech` with `{model: "gemini-3.8-flash-tts", voice: {name: "Algenib",
  languageCode: "fa-IR"}, input, response_format: "wav"}` (docs.avalai.ir/en/guides/text-to-speech).
  Pass only the words to speak: AvalAI treats `input` as a verbatim transcript.
- The answer is decoded **as WAV** (never as raw PCM: the header and Gemini's C2PA chunk would play
  as a click and a noise burst), metadata dropped, 10 ms fade in / 40 ms fade out, 24 kHz mono.
- **Embedded C2PA (#273):** AvalAI's WAVs declare a `data` length that runs to EOF with the C2PA chunk
  *inside* it, so even a WAV decoder plays it as a ~0.13 s full-scale burst. `cleanWav` (`wav.ts`)
  cuts the PCM where a chain of non-audio chunks (`C2PA`, `LIST`, …) reaches the end of `data`; the
  dropped byte count is in `attempts[].dropped_bytes`. `tailCheck` then fails the job
  (`validate_output`) if the last 300 ms still has a sample jump over 25000 or full-scale samples.
- **Leak guard**: every take is transcribed with `whisper-cli` (`MYTODO_WHISPER_BIN`,
  `MYTODO_WHISPER_MODEL`) and compared with the text (`leakCheck`): words of 3+ letters; a transcript
  word counts as "in the text" if it, or it minus its first or last letter, appears in the text
  (tolerates colloquialisation: می‌کنند → می‌کنن). A take fails when more than max(3, 30%) of its
  words aren't in the text (a spoken direction), or when under 50% of the text's Persian words were
  heard (truncation). A failed take is retried once, then the job fails at `leak_guard`.
  Transliterated Latin ("Claude Code" → «کلاد کود») is why up to 3 extra words are tolerated.
- 2026-10-05 probe: 5.0 s for a ~7 s line; Algenib works in fa-IR.

## Spend

Each call's `avalai-request-id`, usage and timings are kept in the result (`info.provider`) and in
the `content_assets` payload (`provider`). AvalAI books the exact cost ~30 s+ after the call:
`cli.ts cost <id>` or `lookupCosts()`.

**Budget (#232).** Every call goes through `@reelwright/models`' spend log and budget guard, the same
monthly budget as the agent's model calls (`AVALAI_MONTHLY_BUDGET_UNITS`, default 10):
- before the request, `checkGuard` runs (one Telegram alert at 80%);
- after it, a `call` record with an estimated cost goes to `<data dir>/spend/avalai-YYYY-MM.jsonl`
  (image: usage × `prices.ts`, where 5 / 30 per 1M reproduces the probe's exact costs; speech: from
  the WAV length), and `reconcile()` replaces the estimate with the booked cost later;
- at 95%, media calls are **refused** with a `budget guard` error before anything is sent. There's no
  local image or voice model to fall back to.
