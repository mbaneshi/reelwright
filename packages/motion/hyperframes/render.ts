// bun packages/motion/hyperframes/render.ts <template> <rows.json> <outDir> [portrait|square|landscape] [mp4|webm|mov|gif|png-sequence] [--asset name=path ...] [--fps N] [--assets dir]
// Assets are reviewed media files (voice, footage) copied into the project under `name`; rows refer to them by name only.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FORMATS, renderRow, validateRows, type Format, type TemplateName } from "./catalog";

const argv = process.argv.slice(2);
const extra: Record<string, string> = {};
let fps: number | undefined;
let assets: string | undefined;
const pos: string[] = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === "--asset") {
    const [to, from] = (argv[++i] ?? "").split("=");
    if (!to || !from || !/^[a-z0-9._-]+$/i.test(to)) { console.error("--asset expects name=path"); process.exit(2); }
    extra[to] = from;
  } else if (argv[i] === "--fps") fps = Number(argv[++i]);
  else if (argv[i] === "--assets") assets = argv[++i];
  else pos.push(argv[i]);
}
const [template, rowsPath, outDir, format = "portrait", container = "mp4"] = pos;
if (!template || !rowsPath || !outDir) { console.error("usage: cli.ts <template> <rows.json> <outDir> [format] [container] [--asset name=path]"); process.exit(2); }
if (!(format in FORMATS)) { console.error(`format must be one of ${Object.keys(FORMATS).join(", ")}`); process.exit(2); }
const rows = validateRows(template as TemplateName, JSON.parse(readFileSync(rowsPath, "utf8")));
const ext = container === "png-sequence" ? "" : `.${container}`;
let failed = 0;
for (const row of rows) {
  const r = renderRow(template as TemplateName, row, { format: format as Format, out: join(outDir, `${row.name}${ext}`), container: container as never, extra, fps, assets });
  console.log(JSON.stringify({ name: row.name, ok: r.ok, seconds: +r.seconds.toFixed(2), out: r.out }));
  if (!r.ok) { failed++; console.error(r.log); }
}
process.exit(failed ? 1 : 0);
