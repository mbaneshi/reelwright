import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// Per-principal signing keys on disk (P2 G3, #369; spec §6 Q2). One JSON file per principal, mode
// 600, in MYTODO_KEYS_DIR (default ~/.config/mytodo/keys), written by `just keys`. A file names the
// principal it belongs to, so a service knows who it is from its own key — no service id needs to
// travel through another process's environment. Infrastructure only.
export type KeyFile = { kid: string; slug: string; principalId: string | null; publicKey: string; privateKey: string };

export const keysDir = () => process.env.MYTODO_KEYS_DIR ?? join(homedir(), ".config", "mytodo", "keys");
export const keyFileFor = (slug: string) => join(keysDir(), `${slug.replace(":", "-")}.json`);

export function readKeyFile(slug: string): KeyFile | null {
  try {
    const k = JSON.parse(readFileSync(keyFileFor(slug), "utf8")) as KeyFile;
    return k.slug === slug ? k : null;
  } catch {
    return null;
  }
}

const imported = new Map<string, Promise<{ kid: string; privateKey: CryptoKey }>>();

/** The principal's signing key, imported once per process. Throws with the fix when it is missing. */
export function signingKey(slug: string): Promise<{ kid: string; privateKey: CryptoKey }> {
  let p = imported.get(`${keysDir()}|${slug}`);
  if (!p) {
    p = (async () => {
      const k = readKeyFile(slug);
      if (!k) throw new Error(`no identity key for ${slug} — run \`just keys\``);
      const privateKey = await crypto.subtle.importKey("pkcs8", Buffer.from(k.privateKey, "base64"), { name: "Ed25519" }, false, ["sign"]);
      return { kid: k.kid, privateKey };
    })();
    p.catch(() => imported.delete(`${keysDir()}|${slug}`)); // retry next time, e.g. after `just keys`
    imported.set(`${keysDir()}|${slug}`, p);
  }
  return p;
}
