# @reelwright/motion

The one home for 2D motion engines (#334). Engine choice is decision d-019 (capability-driven, no global default; it replaced d-018), applied with evidence in
[`docs/motion-engines/routing.md`](../../docs/motion-engines/routing.md). Neither engine is the default:
Remotion when the artifact is mainly assembly from a changing cut list, HyperFrames for reusable programmable
compositions, technical visualisation, captions, localisation and human + agent co-editing. Blender owns 3D,
Fusion is human finishing, and ffmpeg cuts and encodes.

Don't add `packages/motion-<engine>`: a new engine is a new adapter folder here.

## Layout

| Path | What |
|---|---|
| `frame.ts` | shared core: `AnimationSpec` (from `../resolve/fusion/spec`) → layout CSS and motion tracks |
| `run.ts` | `bun packages/motion/run.ts <remotion\|hyperframes> <spec.json>`: renders twice, framemd5, the fusion_kit checks |
| `remotion/media.ts` | **the only `renderMedia` call**: yuv420p / bt709, plus the alpha outputs |
| `remotion/comps/` | catalog compositions, one strict Zod schema each in `comps/registry.ts` |
| `remotion/catalog.ts` | validates props against that schema, then renders through `media.ts` |
| `hyperframes/catalog.ts` | **the only HyperFrames CLI call** (`renderProject`), row schemas, `tagBt709` for alpha |
| `hyperframes/templates/<name>/` | reviewed templates (`index.html`, plus `square.html` / `landscape.html` per aspect) |
| `hyperframes/rows/` | data rows; `hyperframes/render.ts` renders a template over its rows |
| `catalog/` | the capability catalog: `capabilities.ts` (53 ids), `evidence/<engine>.json`, `routing.ts` (workflows, invoke, cost), `build.ts` → `docs/motion-engines/`, `query.ts` |

## Ask the manifest before choosing an engine

`docs/motion-engines/capabilities.json` is the capability manifest: for each of the 53 capabilities and each
engine it records status (proven / partial / untested), cost (`local` / `login` / `paid`), the workflows it
serves, whether an agent can invoke it and with which command, and the current limitation. Query it instead
of reading the matrix:

```bash
bun packages/motion/catalog/query.ts --workflow technical-viz --status proven      # what's ready
bun packages/motion/catalog/query.ts --workflow short-assembly --best --json       # one engine per capability
bun packages/motion/catalog/query.ts --id code.screen-zoom                         # one capability, both engines
```

Evidence lives in `catalog/evidence/<engine>.json`; workflows, invocation and cost in `catalog/routing.ts`;
`bun packages/motion/catalog/build.ts` regenerates the manifest (`--check` in CI). The routing table is
how d-019 is applied: query it before choosing an engine, and change a route only with new evidence.

## Rules (guarded in `run.test.ts`)

- **One render call site per engine.** Fixes like the bt709 colour tags live in one place, and a test fails
  if a second `renderMedia(` or a second direct HyperFrames CLI call appears.
- **Data in, reviewed templates render.** Every Remotion composition and HyperFrames template validates
  its input with Zod before rendering. Don't widen `AnimationSpec` for a new composition: give it its own schema.
- **Text stays text.** No `innerHTML`, `dangerouslySetInnerHTML`, `insertAdjacentHTML`, `eval` or `new Function`
  in adapters, compositions or templates.
- **HyperFrames templates: `__DURATION__` is the only runner-written value.** Sizes and `<video>` timing are static
  HTML, so a new aspect or cut list is a reviewed template change.
- **No CDN.** Fonts (`packages/carousel/fonts`), GSAP and Three are vendored and pinned (see `package.json`).

## Co-edit through `hyperframes preview`, never through a desktop-app import

The repo is the source of truth. For human + agent editing, run `hyperframes preview <template dir>`: Studio
opens in the browser on the git-tracked files **in place**. The human selects an element, and the agent reads that
selection with `hyperframes preview --context --json --context-fields selection` (hfId, selector, source file), then edits
that exact element. Prefer the structured ops over hand-editing HTML: `hyperframes timeline move|trim|split|set …`
(dry-run with `--plan`, receipts with `--json`), `timeline apply` for an atomic multi-edit plan, and `timeline undo`. Changes land via PR.

The HyperFrames **desktop app** is for browsing the block catalog and quick looks only. Its import **copies** a
project into `~/.hyperframes-studio/<name>/`, outside git, so never treat that copy as canonical. If something
worth keeping was made there, port it into `hyperframes/templates/` through a PR. (Verified on 0.8.137; #339 tests
the whole loop end to end.)
