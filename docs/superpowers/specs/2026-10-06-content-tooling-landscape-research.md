# Content-by-code tooling landscape — mapped to mytodo

- **Date:** 2026-10-06
- **Issue:** #319
- **Status:** research note, **parked until after P1**. Nothing here is a decision. Creative capability
  expansion is out of scope for P1 under the approved master plan
  (`docs/superpowers/plans/2026-10-06-master-implementation-plan.md`).
- **Source:** a tool survey the owner supplied on 2026-10-06, written by ChatGPT. **Its vendor claims
  have not been checked against primary sources.** That covers model names, capabilities, prices and
  deprecation dates. Each such claim is tagged `[UNVERIFIED]` and must be confirmed before anyone acts
  on it.
- **Tags:** `[OBSERVED]` = true in this repo today · `[UNVERIFIED]` = from the survey, not checked ·
  `[INFERENCE]` = our reading.

## 1. The useful frame: four primitives

The survey's main idea, which holds up regardless of vendor details: content-by-code is four
different primitives, and a content OS combines all four.

| Primitive | Shape | Examples from the survey |
|---|---|---|
| Generative | prompt → asset | image, video, speech and music models |
| Declarative | spec → asset | Satori, D2, Mermaid, Graphviz, Vega-Lite, Typst, reveal.js, Quarto |
| Procedural | code → asset | Blender (`bpy`), Remotion, Three.js, D3, Canvas/SVG |
| Template-driven | template + data → asset | Creatomate, Shotstack, Bannerbear, Placid, Figma plugins |

Its recommended pipeline puts **model choice behind an abstraction**:

1. brief;
2. structured spec;
3. generators chosen by a router;
4. deterministic composition (layout, brand, animation);
5. render/encode;
6. QA and publish.

The survey's reason: so that a vendor change or deprecation doesn't break the system `[INFERENCE]`.

## 2. What mytodo already has `[OBSERVED]`

| Survey slot | mytodo today |
|---|---|
| Encode / compose (FFmpeg) | `packages/media` contract + ffmpeg; OTIO/melt for editing, with Resolve as the finishing seat (d-009) |
| Procedural 3D (Blender) | `packages/blender` templates: title card, device mockup, EP02 loop experiment (#282) |
| HTML → PNG/PDF/MP4 (Satori/Playwright slot) | `packages/carousel`: headless Chrome, EN/FA slides, PDF, motion MP4 |
| Model router (Replicate / fal.ai slot) | `@reelwright/models` job table over **AvalAI**, with Ollama fallback and a budget guard (d-016) |
| Image generation | `generate_image` via AvalAI |
| Speech | `synthesize_speech` via AvalAI (Gemini TTS) |
| Text / structured content | claude CLI (writer/critic/research) and AvalAI (drafts) per d-016 |
| "Content compiler → asset compiler" | preproduction engine (spec → staged docs) + media contract (d-006) + `content_assets` as the production record (d-007) |
| QA | `packages/media` on-disk validation, storyboard hard checks + critic |

The survey's central architectural recommendation, a provider abstraction between the pipeline and the
models, **already exists** as `@reelwright/models` + AvalAI.

## 3. Gaps the survey points at `[INFERENCE]`

| Gap | Candidate | Why it might matter | Fit with house rules |
|---|---|---|---|
| Data-driven video composition | **Remotion** (React → frames → MP4) | One spec → many video variants; today split across Blender, ffmpeg and carousel MP4 | Code-first, self-hostable; check licence terms for company use |
| Diagram-as-code | **D2**, Mermaid, Graphviz | Technical explainer diagrams from text; the 20-episode diagram archetypes were planned in Blender | Local CLIs, free |
| Fast image variants | **Sharp** | Multi-size and format exports from one master | Local library; ffmpeg covers this today |
| Lightweight HTML → SVG cards | **Satori** | Social cards without a full browser | Local; carousel's Chrome renderer covers it today |
| Documents as code | **Typst**, Quarto | PDFs, reports, books from source | Local CLIs |
| Template SaaS | Creatomate, Shotstack, Bannerbear, Placid | Template + data → media via paid API | External, billed: conflicts with code-first, self-hosted and the AvalAI-only budget. Low fit |
| Direct vendor creative APIs | Runway, Firefly, ElevenLabs, Replicate, fal.ai | Video, voice and music generation | Usable only if AvalAI exposes them, or with an explicit budget decision (memory: APIs are paid via AvalAI) |

## 4. Claims to verify before any decision `[UNVERIFIED]`

These are time-sensitive or vendor-specific. Each must be checked against the vendor's own docs, and
against the AvalAI model catalog (`~/aval-ai`), before it informs a design:

- **OpenAI images:** an image model named "GPT Image 2.5", and its API surface.
- **Google images:** "Gemini 3.1 Flash Image" and "Gemini 3 Pro Image", with 1K/2K/4K output and
  reference images.
- **Google video:**
  - Veo 3.1 preview models **shut down on 2026-10-22**, replaced by "Gemini Omni Flash";
  - Imagen 4 shut down on 2026-08-17;
  - if true, nothing new should hard-code those model ids.
- **OpenAI video:** a Sora 2 video API that is job-based, with reference assets.
- **Runway:** its API now covers avatars, dubbing, workflows and a model router.
- **Broader catalogs:** the Replicate and fal.ai model ranges, and which of them AvalAI actually serves.
- **Remotion:** licensing for company use.

## 5. When to revisit

After P1, and only through the normal RFC/plan flow. A likely first question is a time-boxed
comparison of Remotion against the current Blender + ffmpeg + carousel path for one real episode format,
using the cheap verification ladder (storyboard before render).
