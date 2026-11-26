// PRESENT check: every documented (and README-deprecated) method, read on a live instance.
import api from "../capabilities/resolve-api.json";
import { probe } from "./lib.ts";

export async function sweepPresence(): Promise<unknown> {
  const API: Record<string, string[]> = Object.fromEntries(
    Object.entries(api.classes).filter(([, v]) => v.methods.length).map(([k, v]) => [k, [...v.methods]]),
  );
  for (const d of api.deprecated) if (API[d.class] && !API[d.class]!.includes(d.method)) API[d.class]!.push(d.method);
  const r = await probe("presence", { API });
  if (!r.ok) throw new Error(String(r.error));
  await Bun.write(new URL("../capabilities/raw/presence.json", import.meta.url), JSON.stringify(r.result, null, 1));
  return r.result;
}

if (import.meta.main) await sweepPresence();
