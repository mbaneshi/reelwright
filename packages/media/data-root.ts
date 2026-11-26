// The one data root (#407, #393 §2a). Replaces ~10 copies of `MYTODO_DATA_ROOT ?? ~/mytodo-data`.
// Order: REELWRIGHT_DATA_DIR, legacy MYTODO_DATA_ROOT / MYTODO_DATA_DIR, an existing ~/mytodo-data
// (existing installs keep working, nothing is moved), else ~/.reelwright. Dependency-free on purpose.
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export type DataRootDeps = {
  env?: Record<string, string | undefined>;
  home?: string;
  exists?: (p: string) => boolean;
};

export function dataRoot(d: DataRootDeps = {}): string {
  const env = d.env ?? process.env;
  const home = d.home ?? env.HOME ?? homedir();
  const exists = d.exists ?? existsSync;
  const explicit = env.REELWRIGHT_DATA_DIR || env.MYTODO_DATA_ROOT || env.MYTODO_DATA_DIR;
  if (explicit) return explicit;
  const legacy = join(home, "mytodo-data");
  return exists(legacy) ? legacy : join(home, ".reelwright");
}
