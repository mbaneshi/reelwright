# Proposal: keep d-018, or evolve it into an engine-selection policy (2026-10-06)

Issue #351. **Status: accepted, option B (owner, 2026-10-06), recorded as d-019, which supersedes d-018.**
d-018 stays in `ledger.jsonl` with status `superseded` and its rationale intact. The owner reworded the policy
(below, "Accepted wording") and kept the evidence counts at 33 / 15 / 5: the evidence updates proposed at the
end were **not applied**.

## Accepted wording (owner)

> Choose the motion engine according to the verified capabilities required by the artifact. Engine selection
> is capability-driven, not based on a fixed global default.
>
> **Remotion**: prefer when episode assembly is driven by a changing cut list, composition structure changes
> frequently between episodes, dynamic programmatic sequencing is the primary problem, or the artifact is
> primarily an assembly/orchestration problem.
>
> **HyperFrames**: prefer when the artifact is a reusable programmable composition; technical visualisation is
> central; charts / diagrams / code / captions are central; localisation is important; deterministic
> frame-based editing is useful; human + agent co-editing is important; Studio selection/context and
> structured editing are useful.
>
> Do not claim either engine is universally superior.

The text below is the proposal as reviewed, kept for the record.

## The decision as it stands

**d-018 (locked):** browser engines own 2D motion. **Remotion is the default** for 2D brand motion and for
Shorts assembled from an AnimationSpec. **HyperFrames is the licence-free fallback** behind the same
`packages/motion/frame.ts` core. Blender owns 3D, Fusion/Resolve is the human finishing seat, and ffmpeg
owns cutting and encoding. The model supplies spec data only; reviewed code draws it.

## What we've learned since (three inputs, all merged)

1. **#323: 53-capability evidence.** HyperFrames: 33 proven / 15 partial / 5 untested. Remotion:
   20 / 18 / 15. `docs/motion-engines/routing.md` explains why the raw count misleads. Remotion takes a cut
   list, beats and aspect as **props** (data). HyperFrames proves them **per reviewed file**: a new
   episode's cut list is a template edit.
2. **#339: the HyperFrames control plane holds up on long-form.** On a 5-minute, 110-element project, an
   agent ran selection read-back → plan → structured edit → check → snapshot → undo → restore → full render
   (2:40) with no hand-edited HTML (`docs/sessions/2026-10-06-hf-control-plane/`). Gotchas are coordination
   only: `--port`, `hfId` vs `#id`, and attribution lost while Studio holds the history lock.
3. **#345: the manifest is queryable.** Per workflow, from
   `bun packages/motion/catalog/query.ts --workflow <w> --json` (P = proven, p = partial, u = untested):

| Workflow | HyperFrames | Remotion | Reading |
|---|---|---|---|
| short-assembly (changing cut list) | 5P 3p 1u | 3P 4p 2u | HF's proofs are per file; Remotion's are data-shaped (see 1) |
| graphic-shot | 3P 4p 2u | 4P 2p 3u | even; Remotion has transitions + Lottie |
| technical-viz | **6P** 1p 1u | 2P 4p 2u | HyperFrames clearly |
| captions | 2P 1p | 1P 1p 1u | HyperFrames |
| localise | **4P** | 2P 2u | HyperFrames clearly |
| brand-type | 3P 1u | 3P 1u | even |
| overlay (alpha → Resolve) | 2P 1p | 2P 1p | even |
| stills | 3P | 2P 1p | HyperFrames |
| character | 2P 2p | 2P 1p 1u | even |
| batch-series | 2P | 1P 1u | HyperFrames (native `--batch`) |
| long-form | 1P 2p | 3p | HyperFrames, but nothing is production-ready |
| agent-edit | 1p 1u in the catalog; **all 10 steps proven in #339** | 2u | HyperFrames only |
| repurpose-recording | 1P 1p | 1P 1u | **neither can reframe yet** (`code.screen-zoom`, #350) |

**The gap d-018 doesn't cover:** it names a default and a fallback, but most of today's work is a
per-workflow choice, and one workflow (agent-edit) exists on only one engine.

## Options

### A. Keep d-018 unchanged
- **For:** no churn; the Remotion default still matches the one job it's best at (assembly from a cut
  list as data).
- **Against:** agents keep reading "HyperFrames = fallback" while the evidence and the manifest route most
  graphic, technical, caption and localisation work to it. The decision text and the routing drift apart.

### B. Evolve d-018 into an engine-selection policy (recommended)
Same engines, same boundaries (Blender 3D, Fusion finishing, ffmpeg cut/encode), same "data in, reviewed
code draws it". What changes is **how the engine is chosen**:

1. **The manifest decides, per capability.** Before choosing, an agent queries
   `packages/motion/catalog/query.ts` (`--best` = proven first, then local cost). A new engine choice
   needs new evidence in `catalog/evidence/`, not a new opinion.
2. **Standing routes** where the evidence is clear:
   - **Remotion:** assembly of Shorts/episodes from a changing cut list (props as data); Lottie;
     transitions.
   - **HyperFrames:** designed-once graphic shots, technical viz (diagrams, charts, counters, terminal,
     code), captions, FA/AR/EN localisation, stills/carousels, batch series, light 3D, and every
     **agent-edit** workflow (its control plane, #339).
   - **Either:** alpha overlays for Resolve; brand type.
3. **Composite stays the default pattern:** HyperFrames renders graphic shots or alpha overlays, and a
   Remotion episode places them from a data cut list (`comp.video-embed`, proven on both).
4. **"Licence-free fallback" stays true** (Apache-2.0 vs. Remotion's ≤3-person free tier) but stops being
   HyperFrames' role description.

- **For:** matches the evidence; one rule ("query the manifest") instead of a growing list of exceptions;
  no code or engine change today.
- **Against:** a policy is easier to drift from than a single default. Mitigated: the manifest is
  generated, `--check`ed in CI, and the counts are pinned by test.

### C. Make HyperFrames the default 2D engine
- **Not recommended yet.** Two things are unproven:
  - structured cut-list edits (`timeline apply`) on our own `packages/motion/hyperframes/templates`
    rather than a desktop-app project;
  - `code.screen-zoom` on either engine (#350).
- Revisit if both land, and if HyperFrames also covers transitions and Lottie.

## Proposed ledger text (option B)

> **d-019 (supersedes d-018): Motion engine selection policy.** Browser engines own 2D motion; Blender owns
> 3D; Fusion/Resolve is the human finishing seat (d-009); ffmpeg owns cutting and encoding. The engine for a
> 2D job is chosen per capability from the generated manifest (`docs/motion-engines/capabilities.json`, via
> `packages/motion/catalog/query.ts`): proven evidence first, then local cost. Standing routes: Remotion
> for assembly from a changing cut list, Lottie and transitions; HyperFrames for graphic shots, technical
> visualisation, captions, localisation, stills, batch series, light 3D and agent-driven editing; either for
> alpha overlays. HyperFrames and Remotion share the `frame.ts` core; Remotion's `renderMedia` sets
> colorSpace bt709. Changing a route requires new evidence in `catalog/evidence/`. The model supplies spec
> data only; reviewed code draws it.

## Evidence updates that ride with option B (proposed; owner chose not to apply them)

The owner asked to keep the 33 / 15 / 5 counts while the manifest was built. If B is accepted, update
from #339:
- **HyperFrames `int.preview`:** untested → **proven** (Studio preview + selection read-back + structured edit).
  Evidence: `docs/sessions/2026-10-06-hf-control-plane/`.
- **HyperFrames `int.agent-authoring`:** stays **partial** (#339 proved editing, not authoring new templates);
  add the timeline/history control plane to `how`.

That moves HyperFrames to 34 / 15 / 4. The count test is changed in the same PR, which is the point of
pinning it.

## What the owner decides

1. **A, B or C.** (Recommendation: B.)
2. If B: lock it as written, or amend the route list.
3. If B: apply the two evidence updates above (yes / no).
