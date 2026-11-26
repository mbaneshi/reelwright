// The per-org credentials seam (P1.3, #341; target architecture §A.13). Every caller that needs a
// provider key asks for it with the org it is acting for, so per-org keys (P6, e.g. Supabase Vault)
// arrive without touching call sites. Today there is one org and one set of host keys in ~/.secrets,
// so this is a passthrough. Keys never enter model context, tool arguments, logs or the database.

const ENV_NAME = { avalai: "AVALAI_API_KEY", gemini: "GEMINI_API_KEY" } as const;
export type CredentialName = keyof typeof ENV_NAME;

export function credentialFor(
  orgId: string,
  name: CredentialName,
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  if (!orgId) throw new Error("credentialFor needs the org it is acting for");
  return env[ENV_NAME[name]] || undefined;
}
