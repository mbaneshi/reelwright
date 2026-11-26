// REELWRIGHT_<NAME> with the legacy MYTODO_<NAME> kept as a deprecated alias (#412, #393 §3b).
// New name wins; an empty string counts as unset (same as the `|| undefined` readers this replaces);
// neither set -> undefined and the caller applies its default. No flag day: launchd plists and shell
// profiles that still export MYTODO_* keep working. Dependency-free on purpose (see data-root.ts).
//
// NOT for the signed-identity variables (*_PRINCIPAL_ID, KEYS_DIR, GRANT, EVE_LOCAL_TRUST): those move
// separately, with review, once the P2 gate allows (#412).
export type EnvLike = Record<string, string | undefined>;

/** `rwEnv("FILMCRAFT_DIR")` reads REELWRIGHT_FILMCRAFT_DIR, then MYTODO_FILMCRAFT_DIR. */
export function rwEnv(name: string, env: EnvLike = process.env): string | undefined {
  return env[`REELWRIGHT_${name}`] || env[`MYTODO_${name}`] || undefined;
}
