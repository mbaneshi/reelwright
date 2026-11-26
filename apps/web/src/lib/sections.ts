import type { CSSProperties } from "react";

// One Resolve tab hue per section (brand rule: "one chip colour per section/series"). Hue names only —
// the gradients are --brand-chip-* variables generated into tokens.css. Sand ("menu") is left out:
// white chip text doesn't hold on it. A key not listed here (a new registry row) gets intro gold.
// INFERRED follow-up: if sections keep growing, this becomes a `hue` column on domain_registry.
const SECTION_HUE: Record<string, string> = {
  home: "intro",
  tasks: "edit",
  chat: "fusion",
  content: "color",
  database: "cut",
  studio: "fairlight",
  agent: "deliver",
  infra: "media",
};

export function sectionHue(key: string): string {
  return SECTION_HUE[key] ?? "intro";
}

/** The custom properties a .brand-chip reads: its gradient and a label colour that holds contrast on it. */
export function chipStyle(key: string): CSSProperties {
  const hue = sectionHue(key);
  return {
    ["--chip" as string]: `var(--brand-chip-${hue})`,
    ["--chip-text" as string]: `var(--brand-chip-${hue}-text)`,
    ["--chip-text-shadow" as string]: `var(--brand-chip-${hue}-text-shadow)`,
  };
}
