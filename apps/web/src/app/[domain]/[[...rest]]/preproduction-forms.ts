import type { Gate } from "@reelwright/preproduction";

const GATES: Gate[] = ["auto", "notify", "approve"];

export function parseNewRunForm(fd: FormData): { recipe: string; idea: string; notes?: string; gates: Record<string, Gate> } {
  const recipe = String(fd.get("recipe") ?? "").trim() || "instagram_set";
  const idea = String(fd.get("idea") ?? "").trim();
  if (idea.length < 3) throw new Error("Describe the idea in at least a few words");
  const notes = String(fd.get("notes") ?? "").trim();
  const gates: Record<string, Gate> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("gate:") && GATES.includes(v as Gate)) gates[k.slice(5)] = v as Gate;
  }
  return { recipe, idea, ...(notes ? { notes } : {}), gates };
}
