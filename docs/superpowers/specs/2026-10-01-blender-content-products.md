# Content products Blender makes possible (issue #111)

Start from the media, not the feature. Each row is a product a Reel/Short/explainer actually needs.
"Det." = deterministic (template + data); "Gen." = generative (model output). The rule: **never
use a generative model for something a template can produce exactly and repeatably, and never
force a template to imitate what a model is better at.**

| Product | Problem it solves | Agent input | Det. / Gen. split | Blender's part | Outside Blender | Run time | Verifiable? | Priority |
|---|---|---|---|---|---|---|---|---|
| **Title / hook card** (fa + en) | Hook-first cuts need a strong first frame; ffmpeg has no `drawtext` | title, eyebrow, subtitle, colours, aspect | all det.; copy is gen. upstream | whole card, ProRes master | ffmpeg → H.264; Kdenlive/Resolve to place it | ~13 s | yes — lines returned, poster PNG, pixel check | **slice 1 (built)** |
| Transparent lower third / overlay | Name, topic, CTA over talking-head footage | text, colours | det. | overlay with alpha | ffmpeg `overlay` / editor | ~13 s | yes | same template, `transparent: true` (built) |
| **Device mockup of a screencast** | Flat screen recordings look like slides; 3D device + camera move reads as product | recording path, device, camera move, duration | det. (recording is real footage) | device model, screen texture, camera, light | ffmpeg trims input, encodes output | ~0.2 s/frame est. | yes — poster | **slice 2** |
| Animated data viz / infographic | Explainers need numbers that move; generative video can't get numbers right | data rows, labels, colours | det. | Geometry Nodes bars/lines + text | — | short | yes — values are data | slice 3 |
| Brand intro / outro / logo sting | Consistency across every post | brand tokens (mbaneshi-assets#28) | det. | one template, rendered per format | — | short | yes | after brand kit |
| Procedural backgrounds / loops | B-roll under captions, carousel backdrops | palette, seed | det. (seeded) | GN / shader loop | — | short | yes | USEFUL |
| Parallax over a screenshot or AI image | Static material in a video needs motion | image path, move | image gen. or captured; move det. | image plane + camera | — | short | yes | USEFUL |
| AI image placed in a deterministic scene | Gen. look, det. framing and type | image path (from `generated_image` asset) | gen. image, det. layout | plane, frame, type | chatgpt-images adapter supplies the image | short | yes | EXPERIMENTAL |
| Per-letter kinetic typography (fa) | Stylish word-by-word reveals | text | det. | needs HarfBuzz engine | — | short | yes | after HarfBuzz engine |
| Cinematic product / robot shot | — | — | gen. video is better and cheaper | — | web generators | — | — | **not pursued** |

What a product never uses Blender for: cutting talking-head footage, captions burned in from a
transcript (that's the Chrome/libass route), audio, colour grading of camera footage.
