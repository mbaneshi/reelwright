// Phase 1 of #107: turn Blackmagic's shipped scripting reference into a machine-readable API list.
// Sources (all local, shipped with Resolve 21.1): DaVinciResolveScript.pyi (classes, methods,
// signatures, docstrings), README.md (deprecated + unsupported forms, Extras-gated AI calls),
// CHANGELOG.md (what 21.1 added). Writes capabilities/resolve-api.json. Says nothing about
// whether a method works — that is test-results.json's job.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const DOCS_DIR =
  process.env.RESOLVE_DOCS_DIR ??
  "/Library/Application Support/Blackmagic Design/DaVinci Resolve/Developer/Scripting";

export interface ApiMethod {
  class: string;
  method: string;
  signature: string;
  doc: string;
  pyi_line: number;
  new_in_21_1: boolean;
  /** README lists it under "Studio and AI Scripting APIs" as needing an Extras download. */
  extras_gated: boolean;
}

export interface ApiInventory {
  source: { docs_dir: string; generated_at: string; pyi_methods: number };
  classes: Record<string, { doc: string; methods: string[] }>;
  methods: ApiMethod[];
  /** README "Deprecated Resolve API Functions": Class.Method, not in the .pyi. */
  deprecated: { class: string; method: string; note: string }[];
  /** README "Deprecated Calling Conventions" (same name, old argument form). */
  deprecated_conventions: { class: string; form: string }[];
  /** README "Unsupported Resolve API Functions". */
  unsupported: { class: string; form: string }[];
}

export function parsePyi(text: string): { classes: ApiInventory["classes"]; methods: Omit<ApiMethod, "new_in_21_1" | "extras_gated">[] } {
  const lines = text.split("\n");
  const classes: ApiInventory["classes"] = {};
  const methods: Omit<ApiMethod, "new_in_21_1" | "extras_gated">[] = [];
  let cls: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const c = line.match(/^class (\w+)(\(.*\))?:/);
    if (c) {
      // TypedDicts describe argument shapes, not API objects.
      cls = c[2]?.includes("TypedDict") ? null : c[1]!;
      if (cls) classes[cls] = { doc: docAt(lines, i + 1), methods: [] };
      continue;
    }
    if (!cls) continue;
    const m = line.match(/^\tdef (\w+)\((.*)\)(?: -> (.+))?:\s*$/);
    if (m) {
      const params = m[2]!.replace(/^self,?\s*/, "");
      methods.push({
        class: cls,
        method: m[1]!,
        signature: `${m[1]}(${params})${m[3] ? ` -> ${m[3]}` : ""}`,
        doc: docAt(lines, i + 1),
        pyi_line: i + 1,
      });
      if (!classes[cls]!.methods.includes(m[1]!)) classes[cls]!.methods.push(m[1]!);
    }
  }
  return { classes, methods };
}

function docAt(lines: string[], i: number): string {
  const l = lines[i]?.trim() ?? "";
  if (!l.startsWith('"""')) return "";
  let s = l.slice(3);
  if (s.endsWith('"""')) return s.slice(0, -3).trim();
  for (let j = i + 1; j < lines.length; j++) {
    const t = lines[j]!.trim();
    if (t.endsWith('"""')) return `${s} ${t.slice(0, -3)}`.trim();
    s += ` ${t}`;
  }
  return s.trim();
}

/**
 * The 21.1 additions, as Class.Method. The CHANGELOG's "## 21.1" section is prose shorthand
 * ("Get/Set Fades, Speed", "resolve.Get CurrentProject/CurrentTimeline/MediaPool/Gallery"), which a
 * parser either misses or over-matches, so it is expanded here by hand, one CHANGELOG line per row.
 * checkChangelog211() fails if the section changes, so a new Resolve build forces a re-read.
 */
export const ADDED_IN_21_1: readonly string[] = [
  // Resolve Keyboard Presets - Load/Delete/Import/Export/GetCurrent/Get List for KeyboardPreset.
  "Resolve.LoadKeyboardPreset", "Resolve.DeleteKeyboardPreset", "Resolve.ImportKeyboardPreset",
  "Resolve.ExportKeyboardPreset", "Resolve.GetCurrentKeyboardPreset", "Resolve.GetKeyboardPresetList",
  // Project Settings Presets - Set/Delete/Import/Export/Update/Save/Get List for ProjectSettingsPreset.
  "Project.SetProjectSettingsPreset", "Project.DeleteProjectSettingsPreset", "Project.ImportProjectSettingsPreset",
  "Project.ExportProjectSettingsPreset", "Project.UpdateProjectSettingsPreset",
  "Project.SaveCurrentProjectSettingsAsNewPreset", "Project.GetProjectSettingsPresetList",
  // Render Presets - Project.UpdateRenderPreset, SetQuickExportEnabledForRenderPreset.
  "Project.UpdateRenderPreset", "Project.SetQuickExportEnabledForRenderPreset",
  // Audio Render APIs - Project.GetAudioRenderCodecs, GetAudioRenderFormats.
  "Project.GetAudioRenderCodecs", "Project.GetAudioRenderFormats",
  // Media Transcription - MediaPoolItem.GetTranscription.
  "MediaPoolItem.GetTranscription",
  // Multicam APIs
  "MediaPool.CreateMulticamClip", "TimelineItem.FlattenMulticam", "TimelineItem.PerformMulticamSmartSwitch",
  "Timeline.AutoAlignClips",
  // TimelineItem properties - Get/Set Fades, Speed, OutputBlanking, UseTimelineForOutputBlanking and GetType.
  "TimelineItem.GetFades", "TimelineItem.SetFades", "TimelineItem.GetSpeed", "TimelineItem.SetSpeed",
  "TimelineItem.GetOutputBlanking", "TimelineItem.SetOutputBlanking",
  "TimelineItem.GetUseTimelineForOutputBlanking", "TimelineItem.SetUseTimelineForOutputBlanking",
  "TimelineItem.GetType",
  // Transition API - TimelineItem.AddTransition.
  "TimelineItem.AddTransition",
  // Timeline Output blanking - Timeline.Get/SetOutputBlanking.
  "Timeline.GetOutputBlanking", "Timeline.SetOutputBlanking",
  // Timeline Audio Normalization - Timeline.GetNormalizeAudioModes, NormalizeAudioLevel.
  "Timeline.GetNormalizeAudioModes", "Timeline.NormalizeAudioLevel",
  // Set Audio Mappings - MediaPoolItem.SetAudioMapping, TimelineItem.SetSourceAudioChannelMapping.
  "MediaPoolItem.SetAudioMapping", "TimelineItem.SetSourceAudioChannelMapping",
  // Media Storage Clone
  "MediaStorage.StartCloneMedia", "MediaStorage.StopCloneMedia", "MediaStorage.GetCloneStatus",
  "MediaStorage.SetCloneToolSettings",
  // DCTL development - resolve.ValidateDCTL, EncryptDCTL.
  "Resolve.ValidateDCTL", "Resolve.EncryptDCTL",
  // Utility functions - resolve.Get CurrentProject/CurrentTimeline/MediaPool/Gallery.
  "Resolve.GetCurrentProject", "Resolve.GetCurrentTimeline", "Resolve.GetMediaPool", "Resolve.GetGallery",
];

/** Throws when the CHANGELOG's 21.1 section is not the one ADDED_IN_21_1 was written from. */
export function checkChangelog211(text: string): void {
  const sec = text.split(/^## /m).find((s) => s.startsWith("21.1\n")) ?? "";
  const added = (sec.split("Added:")[1] ?? "").split("\n").filter((l) => l.startsWith("- ")).length;
  if (added !== 15) throw new Error(`CHANGELOG 21.1 has ${added} "Added" lines, ADDED_IN_21_1 was written from 15: re-read it`);
}

/** README sections between `## <heading>` and the next `## `: lines of `Name(args) --> ...` grouped under bare class-name lines. */
function readmeSection(text: string, heading: string): { class: string; form: string; note: string }[] {
  const start = text.indexOf(`## ${heading}`);
  if (start < 0) return [];
  const rest = text.slice(start + heading.length + 3);
  const end = rest.search(/^##+ /m);
  const body = end < 0 ? rest : rest.slice(0, end);
  const out: { class: string; form: string; note: string }[] = [];
  let cls = "";
  for (const line of body.split("\n")) {
    const c = line.match(/^(\w+)( and \w+)?$/);
    if (c) { cls = line.trim(); continue; }
    const f = line.match(/^([A-Za-z.]+\(.*?\))\s+-->\s+\S+\s+#\s*(.*)$/);
    if (f && cls) out.push({ class: cls, form: f[1]!, note: f[2]!.trim() });
  }
  return out;
}

export function buildInventory(docsDir = DOCS_DIR): ApiInventory {
  const pyi = readFileSync(join(docsDir, "DaVinciResolveScript.pyi"), "utf8");
  const readme = readFileSync(join(docsDir, "README.md"), "utf8");
  const changelog = readFileSync(join(docsDir, "CHANGELOG.md"), "utf8");
  const { classes, methods } = parsePyi(pyi);
  checkChangelog211(changelog);
  const added = new Set(ADDED_IN_21_1);
  const extras = new Set(["AnalyzeForIntellisearch", "AnalyzeForSlate", "GenerateSpeech"]);
  const depFns = readmeSection(readme, "Deprecated Resolve API Functions");
  const depConv = readmeSection(readme, "Deprecated Calling Conventions");
  const unsup = readmeSection(readme, "Unsupported Resolve API Functions");
  return {
    source: { docs_dir: docsDir, generated_at: new Date().toISOString(), pyi_methods: methods.length },
    classes,
    methods: methods.map((m) => ({ ...m, new_in_21_1: added.has(`${m.class}.${m.method}`), extras_gated: extras.has(m.method) })),
    deprecated: depFns.map((d) => ({ class: d.class, method: d.form.replace(/\(.*$/, ""), note: d.note })),
    deprecated_conventions: depConv.map((d) => ({ class: d.class, form: d.form })),
    unsupported: unsup.map((d) => ({ class: d.class, form: d.form })),
  };
}

if (import.meta.main) {
  const inv = buildInventory();
  const out = join(import.meta.dir, "..", "capabilities", "resolve-api.json");
  writeFileSync(out, `${JSON.stringify(inv, null, 2)}\n`);
  const perClass = Object.entries(inv.classes).map(([k, v]) => `${k}=${v.methods.length}`).join(" ");
  console.log(`${inv.methods.length} methods (${perClass}); new in 21.1: ${inv.methods.filter((m) => m.new_in_21_1).length}; deprecated fns: ${inv.deprecated.length}; deprecated conventions: ${inv.deprecated_conventions.length}; unsupported: ${inv.unsupported.length}`);
}
