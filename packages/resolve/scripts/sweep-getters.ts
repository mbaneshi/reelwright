// Runs probes/getters.lua class by class (one bridge request per class, so a hang names its class).
import api from "../capabilities/resolve-api.json";
import { probe } from "./lib.ts";

/** Getters held back from the sweep: Studio/AI-adjacent, so they run one at a time in the risky pass. */
export const RISKY_GETTERS = new Set(["Timeline.GetVoiceIsolationState", "MediaPoolItem.GetTranscription"]);

export async function sweepGetters(): Promise<Record<string, Record<string, unknown>>> {
  const out: Record<string, Record<string, unknown>> = {};
  for (const [cls, info] of Object.entries(api.classes)) {
    const methods = info.methods.filter((m) => /^(Get|Is|Has)/.test(m) && !RISKY_GETTERS.has(`${cls}.${m}`));
    if (!methods.length) continue;
    const r = await probe("getters", { CLASS: cls, METHODS: methods }, 60_000);
    if (!r.ok) throw new Error(`${cls}: ${String(r.error)}`);
    out[cls] = r.result as Record<string, unknown>;
    console.error(`${cls}: ${methods.length} getters in ${r.ms} ms`);
  }
  return out;
}

if (import.meta.main) {
  const res = await sweepGetters();
  await Bun.write(new URL("../capabilities/raw/getters.json", import.meta.url), JSON.stringify(res, null, 1));
}
