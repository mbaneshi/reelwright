import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";

/** JSON with sorted keys and no undefined values: equal data ⇒ equal string. */
export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v).sort().filter((k) => (v as any)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonicalJson((v as any)[k])}`).join(",")}}`;
  }
  return JSON.stringify(v);
}

export const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");

export function hashFile(path: string): Promise<string> {
  return new Promise((ok, bad) => {
    const h = createHash("sha256");
    createReadStream(path).on("data", (d) => h.update(d)).on("error", bad).on("end", () => ok(h.digest("hex")));
  });
}

/**
 * A media identity: hash of everything that changes the output. Producers pass their recipe
 * name and version, source hashes, validated params (input paths removed — bytes count, not
 * paths), input hashes, runtime version and any settings baked into the pipeline.
 */
export function mediaKey(parts: Record<string, unknown>): string {
  return sha256(canonicalJson(parts)).slice(0, 20);
}
