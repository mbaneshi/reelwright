// Recording sessions (#190, d-010 + the 2026-10-05 layout amendment).
// One session = one issue = one folder under <data root>/sessions/<YYYY-MM-DD>-<slug>/.
// Pure helpers only; OBS and the CLI live in obs.ts and cli.ts.
import { dataRoot as resolveDataRoot } from "@reelwright/media";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative, sep } from "node:path";

export const dataRoot = () => resolveDataRoot();
export const sessionsRoot = () => join(dataRoot(), "sessions");

export const REPO_URL = "https://github.com/mbaneshi/mytodo";

// [folder, what lands here, who makes it]
export const LAYOUT: [string, string, string][] = [
  ["0-prep/research", "claims.md: every on-camera claim → primary source → verdict", "Claude"],
  ["0-prep/script", "spoken script (FA), packaging", "Claude drafts, owner approves"],
  ["0-prep/refs/pinterest", "mood references (never in the final cut)", "owner pins, Claude can pull"],
  ["0-prep/generated/google-vids", "clips exported from Google Vids", "owner (web app)"],
  ["0-prep/generated/avalai", "AI images / voice via packages/generate", "Claude"],
  ["1-raw", "OBS takes + camera ISO + chapter files (OBS points here)", "OBS"],
  ["2-post", "transcript, normalized audio, cut lists (.otio/.edl)", "code"],
  ["2-blender", ".blend project + rendered title cards", "Claude via Blender CLI"],
  ["3-resolve", "Resolve cache/proxies + .drp backup at close", "owner opens project"],
  ["4-exports", "finished videos per platform", "code / Resolve"],
];

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*$/;

export function localDate(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function sessionId(slug: string, date: string = localDate()): string {
  if (!SLUG.test(slug)) throw new Error(`slug must be kebab-case (a-z, 0-9, -): "${slug}"`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`date must be YYYY-MM-DD: "${date}"`);
  return `${date}-${slug}`;
}

export const isSessionId = (s: string) => ID.test(s);

// Issue numbers from "255" or "196,203" or "#196 #203". No issue, no session.
export function parseIssues(arg: string | undefined): number[] {
  const nums = (arg ?? "").split(/[\s,]+/).filter(Boolean).map((s) => s.replace(/^#/, ""));
  if (nums.length === 0 || nums.some((n) => !/^\d+$/.test(n))) {
    throw new Error("an issue number is required (e.g. 255 or 196,203) — file the issue first");
  }
  return nums.map(Number);
}

// The session a file belongs to, if it sits inside <root>/<id>/…; undefined otherwise.
export function sessionFromPath(path: string, root: string = sessionsRoot()): string | undefined {
  const rel = relative(root, path);
  if (!rel || rel.startsWith("..") || rel.startsWith(sep)) return undefined;
  const [first, ...rest] = rel.split(sep);
  return rest.length > 0 && first && isSessionId(first) ? first : undefined;
}

export type IssueRef = { number: number; title?: string };

const issueLine = (i: IssueRef) =>
  `${REPO_URL}/issues/${i.number}${i.title ? ` — "${i.title}"` : ""}`;

function issueBlock(issues: IssueRef[]): string {
  return issues.length === 1
    ? `Issue: ${issueLine(issues[0]!)}`
    : `Issues:\n${issues.map((i) => `- ${issueLine(i)}`).join("\n")}`;
}

export function readmeNew(id: string, issues: IssueRef[], created = localDate()): string {
  const rows = LAYOUT.map(([f, what, who]) => `| ${f}/ | ${what} | ${who} |`).join("\n");
  return `# ${id}

${issueBlock(issues)}

Created ${created} by \`just session new\` (#190). The record of the session goes to
\`docs/sessions/<id>/\` in the repo; media stays here. \`just session close ${id}\` writes
\`assets.json\`.

| Folder | What lands here | Who makes it |
|---|---|---|
${rows}
`;
}

// README for a folder made before the routine existed: links it, describes what's there, changes nothing else.
export function readmeAdopted(id: string, issues: IssueRef[], entries: string[], note?: string, adopted = localDate()): string {
  const listing = entries.length ? entries.map((e) => `- \`${e}\``).join("\n") : "- (empty)";
  return `# ${id}

${issueBlock(issues)}

Adopted ${adopted} by \`just session adopt\` (#190): this folder predates the session routine, so
its layout is not the standard one and nothing in it was moved.${note ? `\n\n${note}` : ""}

Contents when adopted:
${listing}
`;
}

// Issues a session README links: the issue URLs in its header (what new/adopt write), or for
// READMEs written by hand before #190, every #NNN in it.
export function linkedIssues(readme: string): number[] {
  const urls = [...readme.matchAll(/\/issues\/(\d+)/g)].map((m) => Number(m[1]));
  const nums = urls.length ? urls : [...readme.matchAll(/#(\d{2,5})\b/g)].map((m) => Number(m[1]));
  return [...new Set(nums)];
}

export type ManifestEntry = { path: string; bytes: number; sha256: string };

// Every file under dir (relative paths, sorted), skipping dotfiles and 3-resolve/ (deletable cache).
export function buildManifest(dir: string): ManifestEntry[] {
  const out: ManifestEntry[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith(".")) continue;
      const p = join(d, e.name);
      const rel = relative(dir, p);
      if (e.isDirectory()) {
        if (rel === "3-resolve") continue;
        walk(p);
      } else if (e.isFile()) {
        if (rel === "assets.json") continue;
        const sha256 = createHash("sha256").update(readFileSync(p)).digest("hex");
        out.push({ path: rel, bytes: statSync(p).size, sha256 });
      }
    }
  };
  walk(dir);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}
