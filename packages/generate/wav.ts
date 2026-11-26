// WAV hygiene for TTS answers (#273).
//
// AvalAI's Gemini TTS WAVs declare a `data` chunk that runs to the end of the file, and the C2PA
// provenance chunk (a RIFF `C2PA` chunk holding a JUMBF box) sits *inside* that declared length.
// ffmpeg trusts the size field, so the chunk was decoded as ~0.13 s of full-scale noise at the end
// of every take (seen on the eve reel, 2026-10-06). Reading "as WAV" isn't enough; the PCM has to
// be cut where the embedded chunk starts.

/** Chunk ids that are never audio. A run of these that chains exactly to the end of `data` is
 *  metadata the encoder counted into the data size. */
const NON_AUDIO = new Set(["C2PA", "LIST", "JUNK", "id3 ", "ID3 ", "bext", "iXML", "_PMX", "cue ", "smpl", "acid"]);

export type WavParts = { fmt: Buffer; pcm: Buffer; dropped: number; sampleRate: number; channels: number; bits: number };

/** The `fmt ` chunk and the real PCM bytes of a RIFF/WAVE buffer. Trailing chunks, and non-audio
 *  chunks embedded at the end of `data`, are dropped (`dropped` = bytes removed from `data`). */
export function parseWav(buf: Buffer): WavParts {
  if (buf.length < 12 || buf.toString("latin1", 0, 4) !== "RIFF" || buf.toString("latin1", 8, 12) !== "WAVE") {
    throw new Error("not a RIFF/WAVE file");
  }
  let fmt: Buffer | null = null;
  let dataStart = -1;
  let dataEnd = -1;
  for (let i = 12; i + 8 <= buf.length; ) {
    const id = buf.toString("latin1", i, i + 4);
    const size = buf.readUInt32LE(i + 4);
    const body = i + 8;
    if (id === "fmt ") fmt = buf.subarray(body, body + size);
    if (id === "data") {
      dataStart = body;
      dataEnd = Math.min(body + size, buf.length);
      break; // anything after data is metadata by definition
    }
    i = body + size + (size & 1);
  }
  if (!fmt || fmt.length < 16) throw new Error("WAV has no fmt chunk");
  if (dataStart < 0) throw new Error("WAV has no data chunk");
  const channels = fmt.readUInt16LE(2);
  const sampleRate = fmt.readUInt32LE(4);
  const bits = fmt.readUInt16LE(14);
  const frame = Math.max(1, channels * (bits / 8));

  // Earliest offset inside data where known non-audio chunks chain exactly to the end of data.
  let cut = dataEnd;
  for (let p = dataStart; p + 8 <= dataEnd; p++) {
    if (!NON_AUDIO.has(buf.toString("latin1", p, p + 4))) continue;
    if (chainsToEnd(buf, p, dataEnd)) { cut = p; break; }
  }
  cut = dataStart + Math.floor((cut - dataStart) / frame) * frame;
  return { fmt, pcm: buf.subarray(dataStart, cut), dropped: dataEnd - cut, sampleRate, channels, bits };
}

function chainsToEnd(buf: Buffer, p: number, end: number): boolean {
  let i = p;
  while (i + 8 <= end) {
    if (!NON_AUDIO.has(buf.toString("latin1", i, i + 4))) return false;
    const size = buf.readUInt32LE(i + 4);
    i += 8 + size + (size & 1);
    if (i === end || i === end + 1) return true; // a missing pad byte at EOF is common
  }
  return false;
}

/** A minimal canonical WAV (fmt + data only) around the given PCM. */
export function buildWav(fmt: Buffer, pcm: Buffer): Buffer {
  const head = Buffer.alloc(12 + 8 + fmt.length + 8);
  head.write("RIFF", 0, "latin1");
  head.writeUInt32LE(head.length - 8 + pcm.length, 4);
  head.write("WAVE", 8, "latin1");
  head.write("fmt ", 12, "latin1");
  head.writeUInt32LE(fmt.length, 16);
  fmt.copy(head, 20);
  const d = 20 + fmt.length;
  head.write("data", d, "latin1");
  head.writeUInt32LE(pcm.length, d + 4);
  return Buffer.concat([head, pcm]);
}

/** Rewrites a WAV so only the real audio remains. */
export function cleanWav(buf: Buffer): { wav: Buffer; dropped: number } {
  const w = parseWav(buf);
  return { wav: buildWav(w.fmt, w.pcm), dropped: w.dropped };
}

export type TailVerdict = { ok: boolean; maxJump: number; fullScale: number; detail: string };

/** The burst signature in the last `ms` of 16-bit PCM: a sample-to-sample jump over 25000, or
 *  samples at full scale (|x| ≥ 32700). Clean speech tails sit far below both. */
export function tailCheck(buf: Buffer, ms = 300): TailVerdict {
  const w = parseWav(buf);
  if (w.bits !== 16) return { ok: true, maxJump: 0, fullScale: 0, detail: `${w.bits}-bit audio not checked` };
  const n = w.pcm.length / 2 / w.channels;
  const from = Math.max(0, n - Math.round((ms / 1000) * w.sampleRate));
  let maxJump = 0;
  let fullScale = 0;
  let prev = from > 0 ? w.pcm.readInt16LE((from - 1) * 2 * w.channels) : 0;
  for (let i = from; i < n; i++) {
    const x = w.pcm.readInt16LE(i * 2 * w.channels);
    maxJump = Math.max(maxJump, Math.abs(x - prev));
    if (Math.abs(x) >= 32700) fullScale++;
    prev = x;
  }
  const ok = maxJump <= 25000 && fullScale === 0;
  return { ok, maxJump, fullScale, detail: `last ${ms} ms: max jump ${maxJump}, full-scale samples ${fullScale}` };
}
