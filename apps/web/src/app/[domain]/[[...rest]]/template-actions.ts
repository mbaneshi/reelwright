"use server";

import { switchScene, setSourceVisibility, startRecording, listScenes, listSources } from "@reelwright/obs";
import { templateInputSchema, type Template, type TemplateInput } from "./template-schema";
import { requireExecutionContext } from "@/lib/auth/context";
import * as data from "@/lib/data/templates";

// OBS templates (P1.5, #357): each action resolves the signed-in context and goes through the data
// layer (withDb, RLS). Another org's template is "not found"; a viewer can read but not change one.

export async function listTemplates(): Promise<Template[]> {
  const ctx = await requireExecutionContext();
  return data.listTemplates(ctx);
}

export async function getTemplate(id: string): Promise<Template | undefined> {
  const ctx = await requireExecutionContext();
  return data.getTemplate(ctx, id);
}

export async function createTemplate(input: TemplateInput) {
  const ctx = await requireExecutionContext();
  return data.createTemplate(ctx, templateInputSchema.parse(input));
}

export async function updateTemplate(id: string, input: TemplateInput) {
  const ctx = await requireExecutionContext();
  if (!(await data.updateTemplate(ctx, id, templateInputSchema.parse(input)))) throw new Error("Template not found");
}

export async function deleteTemplate(id: string) {
  const ctx = await requireExecutionContext();
  if (!(await data.deleteTemplate(ctx, id))) throw new Error("Template not found");
}

export async function launchTemplate(id: string) {
  const ctx = await requireExecutionContext();
  const template = await data.getTemplate(ctx, id);
  if (!template) throw new Error("Template not found");

  await switchScene(template.targetScene);
  for (const { sourceName, visible } of template.sourceOverrides) {
    await setSourceVisibility(template.targetScene, sourceName, visible);
  }
  if (template.autoStartRecording) await startRecording();
}

export async function fetchLiveScenes() {
  await requireExecutionContext();
  return listScenes();
}

export async function fetchLiveSources() {
  await requireExecutionContext();
  return listSources();
}
