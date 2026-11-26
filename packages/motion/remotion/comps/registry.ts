// Composition id → props schema. Pure (no browser-only imports), so the render gate and tests can load it.
// Remotion 4.0.533's CLI does NOT validate --props against <Composition schema> (verified: unknown keys,
// over-long strings and bad enums all rendered, exit 0). This registry is the gate that enforces the contract.
import type { z } from "zod";
import { captionsSchema } from "./Captions";
import { chartSchema } from "./Chart";
import { episodeSchema, longSchema, lowerThirdSchema } from "./Extras";
import { formatSchema, hookSchema } from "./Hook";
import { loopSchema } from "./Loop";
import { puppetSchema } from "./Puppet";
import { slideSchema } from "./Slide";
import { terminalSchema } from "./Terminal";

export const schemas: Record<string, z.ZodType | null> = {
  Hook: hookSchema, HookFormat: formatSchema, Captions: captionsSchema, Loop: loopSchema, Chart: chartSchema,
  Terminal: terminalSchema, LowerThird: lowerThirdSchema, Episode: episodeSchema, Long: longSchema,
  Puppet: puppetSchema, Slide: slideSchema, LottieProbe: null,
};

/** Throws on an unknown composition or props that fail its schema; returns the parsed props. */
export function validateProps(id: string, props: unknown): unknown {
  if (!(id in schemas)) throw new Error(`unknown composition: ${id}`);
  const schema = schemas[id];
  if (schema === null) {
    if (props !== undefined && props !== null && Object.keys(props as object).length > 0) throw new Error(`${id} takes no props`);
    return {};
  }
  const r = schema!.safeParse(props);
  if (!r.success) throw new Error(`${id}: invalid props\n${r.error.message}`);
  return r.data;
}
