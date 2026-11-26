import { obsTemplates, withDb, type ExecutionContext } from "@reelwright/db";
import { eq } from "drizzle-orm";
import { parseTemplateRow, type Template, type TemplateInput } from "@/app/[domain]/[[...rest]]/template-schema";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listTemplates(ctx: ExecutionContext): Promise<Template[]> {
  return (await withDb(ctx, (tx) => tx.select().from(obsTemplates))).map(parseTemplateRow);
}

export async function getTemplate(ctx: ExecutionContext, id: string): Promise<Template | undefined> {
  if (!UUID.test(id)) return undefined;
  const [row] = await withDb(ctx, (tx) => tx.select().from(obsTemplates).where(eq(obsTemplates.id, id)));
  return row && parseTemplateRow(row);
}

export async function createTemplate(ctx: ExecutionContext, t: TemplateInput) {
  const [row] = await withDb(ctx, (tx) => tx.insert(obsTemplates).values({
    orgId: ctx.orgId, name: t.name, description: t.description, targetScene: t.targetScene,
    sourceOverrides: t.sourceOverrides, autoStartRecording: t.autoStartRecording, createdBy: ctx.userId, actor: ctx.actor,
  }).returning({ id: obsTemplates.id }));
  return row!;
}

/** False when the template doesn't exist for this caller or RLS refused the change. */
export async function updateTemplate(ctx: ExecutionContext, id: string, t: TemplateInput): Promise<boolean> {
  if (!UUID.test(id)) return false;
  const rows = await withDb(ctx, (tx) => tx.update(obsTemplates).set({
    name: t.name, description: t.description, targetScene: t.targetScene,
    sourceOverrides: t.sourceOverrides, autoStartRecording: t.autoStartRecording,
  }).where(eq(obsTemplates.id, id)).returning({ id: obsTemplates.id }));
  return rows.length === 1;
}

export async function deleteTemplate(ctx: ExecutionContext, id: string): Promise<boolean> {
  if (!UUID.test(id)) return false;
  const rows = await withDb(ctx, (tx) => tx.delete(obsTemplates).where(eq(obsTemplates.id, id)).returning({ id: obsTemplates.id }));
  return rows.length === 1;
}
