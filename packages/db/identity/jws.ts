// Compact JWS with EdDSA (Ed25519) — the token format of P2 credentials (#369, spec §5.1). Postgres
// verifies these in authz.verify_jws (migration 0019). Infrastructure only: withDb and the context
// builders use it (G3); application code never signs or verifies anything.
const enc = new TextEncoder();
const b64url = (b: Uint8Array) => Buffer.from(b).toString("base64url");

export type SigningKey = { kid: string; privateKey: CryptoKey };

/** Signs `claims` as `base64url(header).base64url(payload).base64url(signature)`. */
export async function signJws(claims: Record<string, unknown>, key: SigningKey): Promise<string> {
  const header = b64url(enc.encode(JSON.stringify({ alg: "EdDSA", kid: key.kid })));
  const payload = b64url(enc.encode(JSON.stringify(claims)));
  const sig = await crypto.subtle.sign("Ed25519", key.privateKey, enc.encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64url(new Uint8Array(sig))}`;
}

/** A fresh Ed25519 key pair; `publicKey` is the raw 32 bytes authz.principal_keys stores. */
export async function generateSigningKey(kid: string): Promise<SigningKey & { publicKey: Uint8Array }> {
  const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const publicKey = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  return { kid, privateKey: pair.privateKey, publicKey };
}
