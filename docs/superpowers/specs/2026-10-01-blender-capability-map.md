# Blender capability map (issue #111)

What Blender 5.2 LTS can do for this pipeline, whether an agent can drive it safely, and how much
it matters. Evidence labels as in the [research doc](2026-10-01-blender-research.md).

**Agent control** means: can a JSON-parameterised, trusted template drive it headlessly? We never
let the model write `bpy` in production (see the architecture proposal).

| Capability | Blender can? | Agent can control? | Evidence | Class |
|---|---|---|---|---|
| Headless rendering (`blender -b`) | yes | yes | VERIFIED-HERE, 0.6–0.9 s cold start | **CORE** |
| Exact brand colours | yes, with `Standard` view + linear conversion + no dither | yes | VERIFIED-HERE, bit-exact | **CORE** |
| Deterministic output | yes (pixels identical; stamps off) | yes | VERIFIED-HERE | **CORE** |
| 3D / extruded text, Latin | yes | yes | VERIFIED-HERE | **CORE** |
| Persian RTL, single + multi-line | only with pre-shaping + logical wrap | yes | VERIFIED-HERE | **CORE** |
| Persian harakat, kerning, weight axes | no (pre-shaping); yes via HarfBuzz→curves | yes | prototype VERIFIED-HERE | USEFUL (next) |
| Keyframe animation (move, scale, fade) | yes; 5.x slots/channelbags for curve edits | yes | VERIFIED-HERE | **CORE** |
| Camera moves | yes | yes | VERIFIED-HERE (push-in) | **CORE** |
| Transparent overlays (ProRes 4444 alpha) | yes | yes | VERIFIED-HERE | **CORE** |
| FFmpeg handoff | yes (ProRes master → H.264) | yes | VERIFIED-HERE | **CORE** |
| Aspect ratios 9:16 / 1:1 / 4:5 / 16:9 | yes | yes | 9:16, 16:9 VERIFIED-HERE | **CORE** |
| Batch / content-addressed re-render | yes | yes | VERIFIED-HERE (cache hit by key) | **CORE** |
| Video texture on 3D surface (device mockup) | yes | yes | VERIFIED-HERE | USEFUL (next) |
| Image planes (stills, AI images) | yes, `image.import_as_mesh_planes` | yes | VERIFIED (docs) | USEFUL |
| Materials / lighting (lit, PBR) | yes | yes | — | USEFUL |
| Geometry Nodes (procedural, data viz) | yes; 5.2 input API changed | yes; Formula-to-Nodes compiler | VERIFIED (code) | USEFUL |
| Animated infographics / charts | yes via GN | yes | UNVERIFIED here | USEFUL |
| Compositor (glow, grade, masks) | yes; 5.0 API moved | yes | VERIFIED (docs) | USEFUL |
| VSE (cutting, assembly) | yes; `strips` API | yes | VERIFIED (docs) | IGNORE — ffmpeg/Kdenlive own assembly |
| Per-letter text animation | not on FONT objects; yes via HarfBuzz clusters | yes | prototype | EXPERIMENTAL |
| AI 3D asset ingestion (GLB from TRELLIS/Hunyuan) | import yes | yes | UNVERIFIED | EXPERIMENTAL |
| Render → vision QA loop | renders yes; judging is the agent's | yes (poster PNG per render) | poster VERIFIED-HERE | EXPERIMENTAL (next) |
| Cycles photoreal / product shots | yes, Metal GPU | yes | device listed VERIFIED-HERE | EXPERIMENTAL |
| Grease Pencil hand-drawn style | yes | partly | — | EXPERIMENTAL |
| Camera tracking of real footage | yes | poorly (needs human judgement) | — | IGNORE |
| Rigging / character animation | yes | poorly | — | IGNORE |
| Kdenlive handoff (ProRes 4444) | — | — | UNVERIFIED here | USEFUL |
| DaVinci Resolve Free handoff (ProRes 4444) | — | — | UNVERIFIED here | USEFUL |
| Interactive authoring via MCP | Blender Lab MCP | yes, human-in-loop | VERIFIED (code) | USEFUL (authoring only) |
