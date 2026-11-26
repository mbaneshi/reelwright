// Render a pre-production run as one reviewable markdown document (#162): the chosen candidates in both
// languages, the research with sources, and the production tables. Pure: callers pass the stage view.

type DocRef = { doc: unknown; selected: number | null; version: number } | undefined;
export type RunExportView = {
  run: { id: string; title: string; recipe: string; status: string; stage: string };
  stages: { key: string; fanout: boolean; doc: DocRef }[];
};

type Bi = { en: string; fa: string };
const cell = (s: unknown) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");

function chosen(s: RunExportView["stages"][number]): any {
  if (!s.doc || s.doc.doc === null) return undefined;
  return s.fanout ? (s.doc.doc as unknown[])[s.doc.selected ?? 0] : s.doc.doc;
}

function scriptSection(sc: any, lang: "en" | "fa"): string {
  const t = (b: Bi) => b[lang];
  const out = [
    `**Hook:** ${t(sc.hook)}`,
    "",
    "**Carousel**",
    "",
    ...sc.carousel.slides.map((sl: any, i: number) => `${i + 1}. **${t(sl.title)}** — ${t(sl.body)}${sl.factIds.length ? ` _[${sl.factIds.join(", ")}]_` : ""}`),
    "",
    "**Reel beat sheet**",
    "",
    "| t (s) | dur | on-screen text | visual |",
    "|---|---|---|---|",
    ...sc.reel.beats.map((b: any) => `| ${b.startSec} | ${b.durationSec} | ${cell(t(b.text))} | ${cell(b.visualIntent)} |`),
    "",
    `**Single post headline:** ${t(sc.post.headline)}`,
    "",
    `**Caption:** ${t(sc.caption)}`,
    "",
    `**Hashtags:** ${sc.hashtags[lang].join(" ")}`,
    "",
    `**Alt text:** ${t(sc.altText)}`,
  ];
  return lang === "fa" ? `<div dir="rtl">\n\n${out.join("\n")}\n\n</div>` : out.join("\n");
}

export function renderRunMarkdown(v: RunExportView): string {
  const by = Object.fromEntries(v.stages.map((s) => [s.key, s]));
  const missing = (k: string) => `_${k}: not produced yet_`;
  const get = (k: string) => (by[k] ? chosen(by[k]) : undefined);
  const idea = get("idea"), angle = get("angles"), research = get("research"), brief = get("brief");
  const script = get("script"), shots = get("shot_list"), steps = get("step_map");

  const parts: string[] = [
    `# ${v.run.title}`,
    "",
    `> Run \`${v.run.id}\` · recipe \`${v.run.recipe}\` · status \`${v.run.status}\` · exported from the pre-production engine (#154).`,
    "",
    "## Idea",
    "",
    idea ? `${idea.text}${idea.notes ? `\n\n_Notes:_ ${idea.notes}` : ""}` : missing("idea"),
    "",
    "## Angle (chosen)",
    "",
    angle ? Object.entries(angle).map(([k, val]) => `- **${k}:** ${val}`).join("\n") : missing("angles"),
    "",
    "## Brief",
    "",
    brief ? Object.entries(brief).map(([k, val]) => `- **${k}:** ${Array.isArray(val) ? val.join("; ") : val}`).join("\n") : missing("brief"),
    "",
    "## Script — English",
    "",
    script ? scriptSection(script, "en") : missing("script"),
    "",
    "## Script — Persian",
    "",
    script ? scriptSection(script, "fa") : missing("script"),
    "",
    "## Research (facts cited by id)",
    "",
    research
      ? ["| id | claim | confidence | source |", "|---|---|---|---|",
         ...research.facts.map((f: any) => `| [${f.id}] | ${cell(f.claim)} | ${f.confidence} | ${f.source} |`)].join("\n")
      : missing("research"),
    "",
    "## Shot list",
    "",
    shots
      ? ["| shot | format | aspect | visual | description | overlay (EN) |", "|---|---|---|---|---|---|",
         ...shots.shots.map((s: any) => `| ${s.shotId} | ${s.format} | ${s.aspect} | ${s.visual.type} | ${cell(s.visual.description)} | ${cell(s.overlay?.en)} |`)].join("\n")
      : missing("shot_list"),
    "",
    "## Step map",
    "",
    steps
      ? ["| shot | steps |", "|---|---|", ...steps.shots.map((s: any) => `| ${s.shotId} | ${s.steps.join(" → ")} |`), "",
         `Set level — reel: ${steps.set.reel.join(" → ") || "—"} · carousel: ${steps.set.carousel.join(" → ") || "—"} · post: ${steps.set.post.join(" → ") || "—"}`].join("\n")
      : missing("step_map"),
    "",
  ];
  return parts.join("\n");
}
