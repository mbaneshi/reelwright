// Phase 3 of #107: fold the inventory and every probe result into one registry, one entry per
// documented Class.Method, keeping DOCUMENTED -> PRESENT -> EXECUTED -> VERIFIED ON FREE apart.
// Inputs: capabilities/resolve-api.json + the .<group>-raw.json files the probes wrote.
// Outputs: capabilities/test-results.json, capabilities/registry.json, capabilities/free-21.1-capabilities.md.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ApiInventory } from "./inventory.ts";

const CAP = join(import.meta.dir, "..", "capabilities");
const read = <T>(f: string): T | undefined => (existsSync(join(CAP, f)) ? (JSON.parse(readFileSync(join(CAP, f), "utf8")) as T) : undefined);

export type Status =
  | "VERIFIED_ON_FREE" // executed and an independent read-back (or a meaningful return value) confirmed it
  | "EXECUTED_UNVERIFIABLE" // ran without error, but no getter exists that could confirm the effect
  | "EXECUTED_EMPTY" // getter ran and returned nil/empty in the fixture state (not evidence either way)
  | "EXISTS_BUT_FAILED" // present, called, returned false/nil or raised
  | "STUDIO_ONLY" // failed on Free and Blackmagic documents the feature as Studio-only
  | "HAZARD" // crashed Resolve or blocked the bridge (modal dialog)
  | "FORBIDDEN" // must not be touched on Free (raises the limitation modal)
  | "NOT_TESTED" // deliberately not exercised; see reason
  | "PRESENT_ONLY"; // method exists on a live object, no execution attempted yet

export interface Entry {
  name: string;
  class: string;
  method: string;
  signature: string;
  category: string;
  documented: true;
  deprecated: boolean;
  new_in_21_1: boolean;
  method_exists: boolean | null;
  executed: boolean;
  free_verified: boolean;
  studio_only: boolean;
  /** Verified in at least one form/case AND failed in another (e.g. canonical vs deprecated arguments). */
  partial: boolean;
  destructive: boolean;
  status: Status;
  tests: string[];
  notes: string[];
}

/** Calls deliberately not exercised, and why. */
export const NOT_TESTED: Record<string, string> = {
  "Resolve.Quit": "UNSAFE: quits Resolve",
  "ProjectManager.CloseProject": "would leave Resolve with no project; the bridge needs one",
  "ProjectManager.SetCurrentDatabase": "switches the user's project database",
  "ProjectManager.LoadCloudProject": "needs Blackmagic Cloud",
  "ProjectManager.CreateCloudProject": "needs Blackmagic Cloud",
  "ProjectManager.ImportCloudProject": "needs Blackmagic Cloud",
  "ProjectManager.RestoreCloudProject": "needs Blackmagic Cloud",
  "ProjectManager.ArchiveProject": "long-running, copies media; covered by Export/Import instead",
  "ProjectManager.RestoreProject": "pairs with ArchiveProject",
  "Resolve.LoadLayoutPreset": "would change the user's UI layout",
  "Resolve.LoadKeyboardPreset": "would change the user's shortcuts",
  "Resolve.LoadUserPreferencesPreset": "would change the user's preferences",
  "Resolve.ImportUserPreferencesPreset": "would add to the user's preference presets",
  "Resolve.SetHighPriority": "changes process priority for the session; no getter",
  "Resolve.DisableBackgroundTasksForCurrentResolveSession": "changes the running session; no getter",
  "MediaPool.CreateStereoClip": "replaces both inputs with a stereoscopic clip; not a content-pipeline need",
  "Timeline.ConvertTimelineToStereo": "stereoscopic conversion; not a content-pipeline need",
  "MediaStorage.StartCloneMedia": "copies media between volumes",
  "MediaStorage.StopCloneMedia": "pairs with StartCloneMedia",
  "MediaStorage.SetCloneToolSettings": "pairs with StartCloneMedia",
  "MediaStorage.RevealInStorage": "UI navigation only",
  "MediaPoolItem.MonitorGrowingFile": "needs a file being written",
  "TimelineItem.PerformMulticamSmartSwitch": "needs a multicam timeline item (CreateMulticamClip returns no object)",
  "TimelineItem.FlattenMulticam": "needs a multicam timeline item",
  "TimelineItem.RegenerateMagicMask": "needs an existing magic mask (Studio)",
};

/** Features Blackmagic lists as Studio-only (Studio product page / 21.1 release notes). */
export const STUDIO_FEATURES: Record<string, string> = {
  "TimelineItem.CreateMagicMask": "Magic Mask",
  "TimelineItem.SmartReframe": "Smart Reframe",
  "TimelineItem.SetVoiceIsolationState": "Voice Isolation",
  "Timeline.SetVoiceIsolationState": "Voice Isolation",
  "MediaPoolItem.AnalyzeForIntellisearch": "IntelliSearch",
  "Folder.AnalyzeForIntellisearch": "IntelliSearch",
  "Project.GenerateSpeech": "AI Speech Generator",
  "Timeline.AnalyzeDolbyVision": "Dolby Vision analysis",
  "Timeline.CreateSubtitlesFromAudio": "AI subtitles from audio",
  "MediaPoolItem.TranscribeAudio": "AI transcription",
  "Folder.TranscribeAudio": "AI transcription",
  "Resolve.EncryptDCTL": "DCTL",
  "Resolve.ValidateDCTL": "DCTL",
};

/** Measured hazards, keyed by the API that triggered them. */
export const HAZARDS: Record<string, string> = {
  "Fusion.UIManager":
    "reading fusion.UIManager on Free raises the 'You have reached a limitation' modal and blocks the scripting API until dismissed (2026-10-01)",
  "ProjectManager.DeleteProject":
    "CreateProject -> LoadProject(back) -> DeleteProject in ONE request crashed Resolve 21.1.0.17 twice out of two (SIGSEGV in ProjectManager::UiProjectManagerBinView, 2026-10-01 10:51 and 11:18). Delete in a separate request.",
};

const CATEGORY: [RegExp, string][] = [
  [/Render|QuickExport|Burn/i, "render"],
  [/Fusion|Comp/i, "fusion"],
  [/Marker/i, "markers"],
  [/Track/i, "tracks"],
  [/LUT|CDL|Grade|Node|Version|ColorGroup|Still|Album|DRX|DCTL|Arri|Dolby|Gallery|Graph/i, "color"],
  [/Audio|Voice|Fairlight|Normalize|Transcri|Subtitle|Speech/i, "audio"],
  [/Metadata|Property|Properties|Flag|ClipColor/i, "metadata"],
  [/Preset|Layout|Keyboard|Preference/i, "presets"],
  [/Page|Version|Product|Studio|Quit|Priority|KeyframeMode|Background/i, "application"],
];

function category(cls: string, method: string): string {
  if (cls === "Graph" || cls === "ColorGroup" || cls.startsWith("Gallery")) return "color";
  if (cls === "MediaStorage") return "media_storage";
  for (const [re, cat] of CATEGORY) if (re.test(method)) return cat;
  return { Resolve: "application", ProjectManager: "project", Project: "project", MediaPool: "media_pool", Folder: "media_pool", MediaPoolItem: "clips", Timeline: "timeline", TimelineItem: "timeline_items" }[cls] ?? cls;
}

interface CaseResult { id: string; apis: string[]; kind: string; executed?: boolean; verified?: boolean; unverifiable?: boolean; error?: string; note?: string; returned?: unknown; listed?: boolean }
type Getter = { ok: boolean; error?: string; result?: { type: string; value?: unknown; n?: number } };

export function buildRegistry() {
  const inv = read<ApiInventory>("resolve-api.json");
  if (!inv) throw new Error("run scripts/inventory.ts first");
  const presence = read<{ present: Record<string, Record<string, boolean | string>> }>("raw/presence.json");
  const getters = read<Record<string, Record<string, Getter>>>("raw/getters.json") ?? {};
  const groups = ["m_timeline", "m_media", "m_items", "m_color", "m_project", "m_render", "m_audio", "m_fusion", "m_risky"];
  const cases: (CaseResult & { group: string })[] = [];
  for (const g of groups) for (const c of read<CaseResult[]>(`raw/${g}.json`) ?? []) if (!c.listed) cases.push({ ...c, group: g });

  const deprecated = new Set(inv.deprecated.map((d) => `${d.class}.${d.method}`));
  const entries: Entry[] = [];
  const all = [
    ...inv.methods.map((m) => ({ ...m, deprecated: deprecated.has(`${m.class}.${m.method}`) })),
    ...inv.deprecated
      .filter((d) => !inv.methods.some((m) => m.class === d.class && m.method === d.method))
      .map((d) => ({ class: d.class, method: d.method, signature: `${d.method}(...)  [README deprecated]`, doc: d.note, pyi_line: 0, new_in_21_1: false, extras_gated: false, deprecated: true })),
  ];
  for (const m of all) {
    const name = `${m.class}.${m.method}`;
    const present = presence?.present?.[m.class]?.[m.method];
    const g = getters[m.class]?.[m.method];
    const mine = cases.filter((c) => c.apis?.includes(name));
    const notes: string[] = [];
    const tests: string[] = mine.map((c) => `${c.group}:${c.id}`);
    let executed = false;
    let verified = false;
    let unverifiable = false;
    let failed = false;
    let hazard = false;
    if (g) {
      tests.push(`getters:${name}`);
      executed = g.ok;
      const empty = !g.result || g.result.type === "nil" || (g.result.type === "table" && g.result.n === 0);
      if (g.ok && !empty && g.result?.value !== false) verified = true;
      if (!g.ok) { failed = true; notes.push(`getter raised: ${g.error}`); }
    }
    for (const c of mine) {
      if (c.error?.startsWith("HAZARD")) { hazard = true; notes.push(`${c.id}: ${c.error}`); continue; }
      if (c.executed) executed = true;
      if (c.verified) verified = true;
      else if (c.unverifiable && c.executed) unverifiable = true;
      else failed = true;
      if (c.note) notes.push(`${c.id}: ${c.note}`);
      if (c.error) notes.push(`${c.id}: ${c.error}`);
    }
    if (HAZARDS[name]) { notes.push(`HAZARD: ${HAZARDS[name]}`); }
    const destructive = mine.some((c) => c.kind === "destructive") || /^(Delete|Remove|Clear|Quit|Unlink|Reset)/.test(m.method);
    const studio = !!STUDIO_FEATURES[name];
    let status: Status;
    if (hazard) status = "HAZARD";
    else if (verified) status = "VERIFIED_ON_FREE";
    else if (unverifiable) status = "EXECUTED_UNVERIFIABLE";
    else if (failed && studio) status = "STUDIO_ONLY";
    else if (failed) status = "EXISTS_BUT_FAILED";
    else if (executed) status = "EXECUTED_EMPTY";
    else if (NOT_TESTED[name]) { status = "NOT_TESTED"; notes.push(`not tested: ${NOT_TESTED[name]}`); }
    else status = present === true ? "PRESENT_ONLY" : "NOT_TESTED";
    if (studio) notes.push(`Blackmagic lists ${STUDIO_FEATURES[name]} as a Studio feature`);
    entries.push({
      name, class: m.class, method: m.method, signature: m.signature, category: category(m.class, m.method),
      documented: true, deprecated: m.deprecated, new_in_21_1: m.new_in_21_1,
      method_exists: present === true ? true : present === false ? false : null,
      executed, free_verified: verified, studio_only: studio && !verified, partial: verified && failed, destructive, status, tests, notes,
    });
  }
  return { entries, cases };
}

export function renderMarkdown(entries: Entry[]): string {
  const by = (s: Status) => entries.filter((e) => e.status === s);
  const count = (s: Status) => by(s).length;
  const lines: string[] = [];
  lines.push("# DaVinci Resolve 21.1.0.17 Free — measured scripting surface", "");
  lines.push("Generated by `packages/resolve/scripts/registry.ts` from live probes against Resolve 21.1.0.17 **Free** on macOS through the in-app Lua bridge (issue #107). Do not edit by hand; re-run the probes.", "");
  lines.push("Each method keeps four facts apart: **documented** (in Blackmagic's shipped `.pyi`/README) → **present** (readable on a live object) → **executed** (called without raising) → **verified on Free** (an independent read-back, or a meaningful return value, confirmed it).", "");
  lines.push("| Status | Meaning | Count |", "|---|---|---|");
  const meaning: Record<Status, string> = {
    VERIFIED_ON_FREE: "executed and confirmed on Free",
    EXECUTED_UNVERIFIABLE: "ran without error; no getter exists to confirm the effect",
    EXECUTED_EMPTY: "getter ran; returned nil/empty in the fixture state",
    EXISTS_BUT_FAILED: "present, called, returned false/nil or raised",
    STUDIO_ONLY: "failed on Free; Blackmagic lists the feature as Studio-only",
    HAZARD: "crashed Resolve or blocked the bridge",
    FORBIDDEN: "must not be touched on Free",
    NOT_TESTED: "deliberately not exercised (reason in notes)",
    PRESENT_ONLY: "exists on a live object; not yet executed",
  };
  for (const s of Object.keys(meaning) as Status[]) lines.push(`| \`${s}\` | ${meaning[s]} | ${count(s)} |`);
  lines.push("", `Total documented methods: ${entries.filter((e) => !e.signature.includes("[README deprecated]")).length} (+ ${entries.filter((e) => e.signature.includes("[README deprecated]")).length} README-only deprecated forms).`, "");
  const cats = [...new Set(entries.map((e) => e.category))].sort();
  for (const cat of cats) {
    lines.push(`## ${cat}`, "", "| Method | Status | 21.1 | Notes |", "|---|---|---|---|");
    for (const e of entries.filter((x) => x.category === cat).sort((a, b) => a.name.localeCompare(b.name))) {
      const note = e.notes.join("; ").replace(/\|/g, "\\|").slice(0, 220);
      lines.push(`| \`${e.name}\`${e.deprecated ? " *(deprecated)*" : ""} | ${e.status}${e.partial ? " ⚠ partial" : ""} | ${e.new_in_21_1 ? "new" : ""} | ${note} |`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

if (import.meta.main) {
  const { entries, cases } = buildRegistry();
  writeFileSync(join(CAP, "registry.json"), `${JSON.stringify(entries, null, 1)}\n`);
  writeFileSync(join(CAP, "test-results.json"), `${JSON.stringify({ generated_at: new Date().toISOString(), resolve: "21.1.0.17 Free (macOS)", cases }, null, 1)}\n`);
  writeFileSync(join(CAP, "free-21.1-capabilities.md"), `${renderMarkdown(entries)}\n`);
  const tally: Record<string, number> = {};
  for (const e of entries) tally[e.status] = (tally[e.status] ?? 0) + 1;
  console.log(tally);
}
