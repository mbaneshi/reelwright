import { z } from "zod";

const sourceOverridesSchema = z.array(
  z.object({ sourceName: z.string().min(1, "Choose a source"), visible: z.boolean() }),
);

export const templateInputSchema = z.object({
  name: z.string().min(1, "Name is required"),
  description: z.string().optional(),
  targetScene: z.string().min(1, "Target scene is required"),
  sourceOverrides: sourceOverridesSchema,
  autoStartRecording: z.boolean(),
});

export type TemplateInput = z.infer<typeof templateInputSchema>;

/** A saved template as the UI uses it — the one shape every template view shares. */
export type Template = {
  id: string;
  name: string;
  description: string | null;
  targetScene: string;
  sourceOverrides: TemplateInput["sourceOverrides"];
  autoStartRecording: boolean;
};

/**
 * The DB boundary: `source_overrides` is jsonb, so Drizzle types it as `unknown` — parse it here
 * rather than cast it at each caller (Zod-at-boundaries). Throws a readable error on a bad row
 * instead of letting a malformed value reach the OBS calls.
 */
export function parseTemplateRow(row: Omit<Template, "sourceOverrides"> & { sourceOverrides: unknown }): Template {
  const overrides = sourceOverridesSchema.safeParse(row.sourceOverrides);
  if (!overrides.success) {
    throw new Error(`Template "${row.name}" has malformed source overrides — edit and re-save it.`);
  }
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    targetScene: row.targetScene,
    sourceOverrides: overrides.data,
    autoStartRecording: row.autoStartRecording,
  };
}
