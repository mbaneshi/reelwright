#!/usr/bin/env bun
// The generators without eve (#233). Prints the outcome JSON (one line with --json).
//
//   bun packages/generate/cli.ts image --style shorts-infographic --prompt-file ep02.txt [--quality medium] [--no-normalize] [--force]
//   bun packages/generate/cli.ts image --prompt "a gold key on ink" --no-fallback
//   bun packages/generate/cli.ts speech --text "…" [--voice Algenib] [--language fa-IR]
//   bun packages/generate/cli.ts normalize --image /abs/file.png [--width 1080 --height 1920] [--background 111010]
//   bun packages/generate/cli.ts cost <avalai-request-id>…      exact cost once AvalAI has booked it
//
// AVALAI_API_KEY comes from the environment (source ~/.secrets); it is never printed.
import { readFileSync } from "node:fs";
import { generateImage, generateSpeech, lookupCosts, normalizeImage } from "./index";

const [cmd, ...rest] = process.argv.slice(2);
const flags = new Map<string, string | true>();
const pos: string[] = [];
for (let i = 0; i < rest.length; i++) {
  const a = rest[i];
  if (a.startsWith("--")) {
    const next = rest[i + 1];
    if (next !== undefined && !next.startsWith("--")) { flags.set(a.slice(2), next); i++; } else flags.set(a.slice(2), true);
  } else pos.push(a);
}
const str = (k: string) => (typeof flags.get(k) === "string" ? (flags.get(k) as string) : undefined);
const num = (k: string) => (str(k) ? Number(str(k)) : undefined);
const json = flags.has("json");
const out = (o: unknown) => console.log(json ? JSON.stringify(o) : JSON.stringify(o, null, 2));

let result: any;
if (cmd === "image") {
  const prompt = str("prompt") ?? (str("prompt-file") ? readFileSync(str("prompt-file")!, "utf8") : undefined);
  if (!prompt) { console.error("image needs --prompt or --prompt-file"); process.exit(2); }
  result = await generateImage({
    prompt, style: str("style"), quality: str("quality") as any, model: str("model") as any,
    normalize: !flags.has("no-normalize"), fallback: !flags.has("no-fallback"),
  }, { force: flags.has("force") });
} else if (cmd === "speech") {
  const text = str("text") ?? (str("text-file") ? readFileSync(str("text-file")!, "utf8").trim() : undefined);
  if (!text) { console.error("speech needs --text or --text-file"); process.exit(2); }
  result = await generateSpeech({ text, voice: str("voice"), language: str("language") }, { force: flags.has("force") });
} else if (cmd === "normalize") {
  if (!str("image")) { console.error("normalize needs --image /abs/path"); process.exit(2); }
  result = await normalizeImage({ image: str("image")!, width: num("width"), height: num("height"), background: str("background") }, { force: flags.has("force") });
} else if (cmd === "cost") {
  result = await lookupCosts(pos);
} else {
  console.error("usage: cli.ts image|speech|normalize|cost … (see the header of this file)");
  process.exit(2);
}
out(result);
process.exit(result && result.ok === false ? 1 : 0);
