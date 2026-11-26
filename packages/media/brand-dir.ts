// The one brand directory (#419, #393 §2c): a dir holding tokens.json and SKILL.md.
// Order: REELWRIGHT_BRAND_DIR; else the private instance's own brand dir when it is present
// (so an existing install needs no config); else the bundled neutral default theme.
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type BrandDirDeps = { env?: Record<string, string | undefined>; root?: string; exists?: (p: string) => boolean };

export function brandDir(d: BrandDirDeps = {}): string {
  const env = d.env ?? process.env;
  if (env.REELWRIGHT_BRAND_DIR) return env.REELWRIGHT_BRAND_DIR;
  const root = d.root ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const exists = d.exists ?? existsSync;
  const instance = join(root, "skills", "brand-mbaneshi");
  return exists(join(instance, "tokens.json")) ? instance : join(root, "brand", "default");
}
