// `just session …` (#190). One session = one issue = one folder; no issue, no session.
//   new   <issue#[,issue#]> <slug> [--date YYYY-MM-DD] [--no-obs]   folders + README, OBS → 1-raw/
//   obs   <id>                                                       point OBS at an existing session
//   adopt <id> <issue#[,issue#]> [--note "…"]                        README for a pre-routine folder
//   close [id]                                                       write assets.json (default: latest)
//   list
import { $ } from "bun";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  type IssueRef, LAYOUT, buildManifest, isSessionId, linkedIssues, parseIssues, readmeAdopted, readmeNew,
  sessionId, sessionsRoot,
} from "./session";
import { EXPECTED_PROFILE, pointObsAt } from "./obs";

const [cmd, ...rest] = process.argv.slice(2);

function flag(name: string): string | undefined {
  const i = rest.indexOf(name);
  if (i < 0) return undefined;
  const v = rest[i + 1];
  rest.splice(i, 2);
  return v;
}
function bool(name: string): boolean {
  const i = rest.indexOf(name);
  if (i < 0) return false;
  rest.splice(i, 1);
  return true;
}
function die(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

// Every issue must exist on GitHub; its title goes into the README.
async function fetchIssues(nums: number[]): Promise<IssueRef[]> {
  const out: IssueRef[] = [];
  for (const n of nums) {
    const r = await $`gh issue view ${n} --json title -q .title`.quiet().nothrow();
    if (r.exitCode !== 0) die(`issue #${n} not found (gh: ${r.stderr.toString().trim()})`);
    out.push({ number: n, title: r.stdout.toString().trim() });
  }
  return out;
}

const dirOf = (id: string) => join(sessionsRoot(), id);

async function obs(id: string) {
  const raw = join(dirOf(id), "1-raw");
  mkdirSync(raw, { recursive: true });
  try {
    const r = await pointObsAt(raw);
    console.log(`✓ OBS profile "${r.profile}" record directory → ${raw}`);
    console.log(`    (was ${r.record.from})`);
    if (r.isoFilters.length === 0) console.log("  ! no Source Record (camera ISO) filter found — only the main take goes to 1-raw/");
    for (const f of r.isoFilters) console.log(`✓ ISO "${f.source}" / "${f.filter}" → 1-raw/   (was ${f.from})`);
    if (r.profile !== EXPECTED_PROFILE) {
      console.log(`  ! current profile is "${r.profile}", not "${EXPECTED_PROFILE}": switch profiles in OBS, then run \`just session obs ${id}\` again`);
    }
    console.log("  Filter paths are saved when OBS quits cleanly — don't force-quit it.");
  } catch (e) {
    console.log(`  ! OBS not repointed: ${(e as Error).message}`);
    console.log(`    Fix that, then run \`just session obs ${id}\`.`);
  }
}

switch (cmd) {
  case "new": {
    const date = flag("--date");
    const noObs = bool("--no-obs");
    const [issueArg, slug] = rest;
    if (!slug) die("usage: just session new <issue#[,issue#]> <slug> [--date YYYY-MM-DD] [--no-obs]");
    let nums: number[], id: string;
    try {
      nums = parseIssues(issueArg);
      id = sessionId(slug, date);
    } catch (e) {
      die((e as Error).message);
    }
    const dir = dirOf(id);
    if (existsSync(dir)) die(`${dir} already exists (use \`just session obs ${id}\` to resume it)`);
    const issues = await fetchIssues(nums);
    for (const [f] of LAYOUT) mkdirSync(join(dir, f), { recursive: true });
    writeFileSync(join(dir, "README.md"), readmeNew(id, issues));
    console.log(`✓ ${dir}`);
    console.log(`  ${issues.map((i) => `#${i.number} ${i.title}`).join("\n  ")}`);
    if (!noObs) await obs(id);
    console.log(`  Record of the session: docs/sessions/${id}/ — at the end, \`just session close ${id}\`.`);
    break;
  }
  case "obs": {
    const [id] = rest;
    if (!id || !existsSync(dirOf(id))) die("usage: just session obs <existing session id>");
    await obs(id);
    break;
  }
  case "adopt": {
    const note = flag("--note");
    const [id, issueArg] = rest;
    if (!id || !existsSync(dirOf(id))) die("usage: just session adopt <existing folder> <issue#[,issue#]> [--note …]");
    const readme = join(dirOf(id), "README.md");
    if (existsSync(readme)) die(`${readme} already exists — not overwriting`);
    let nums: number[];
    try {
      nums = parseIssues(issueArg);
    } catch (e) {
      die((e as Error).message);
    }
    const issues = await fetchIssues(nums);
    const entries = readdirSync(dirOf(id)).filter((e) => !e.startsWith(".")).sort();
    writeFileSync(readme, readmeAdopted(id, issues, entries, note));
    console.log(`✓ ${readme} → ${issues.map((i) => `#${i.number}`).join(", ")}`);
    break;
  }
  case "close": {
    const ids = readdirSync(sessionsRoot()).filter(isSessionId).sort();
    const id = rest[0] ?? ids.at(-1);
    if (!id || !existsSync(dirOf(id))) die("usage: just session close [session id]");
    const files = buildManifest(dirOf(id));
    const out = join(dirOf(id), "assets.json");
    writeFileSync(out, JSON.stringify({
      session: id,
      generated_at: new Date().toISOString(),
      note: "Files under the session folder (3-resolve/ cache skipped). Media is not in git (d-010).",
      files,
    }, null, 2) + "\n");
    const gb = files.reduce((s, f) => s + f.bytes, 0) / 1e9;
    console.log(`✓ ${out}: ${files.length} files, ${gb.toFixed(2)} GB`);
    console.log("  Back up the Resolve project (.drp) into 3-resolve/ if there is one.");
    break;
  }
  case "list": {
    const dirs = readdirSync(sessionsRoot(), { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith("."));
    for (const id of dirs.map((e) => e.name).sort()) {
      const readme = join(dirOf(id), "README.md");
      const issues = existsSync(readme) ? linkedIssues(readFileSync(readme, "utf8")) : [];
      console.log(`${id.padEnd(44)} ${issues.length ? issues.map((n) => `#${n}`).join(" ") : "— no README / issue"}`);
    }
    break;
  }
  default:
    die("usage: just session new|obs|adopt|close|list — see packages/session/README.md");
}
