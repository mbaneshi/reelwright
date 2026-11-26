---
name: brand
description: The Reelwright default brand theme. Applies the neutral palette, accent, chips, type and rules below to storyboards, carousels, thumbnails and captions. Replace it with your own by pointing REELWRIGHT_BRAND_DIR at a directory holding tokens.json and SKILL.md.
---

# Reelwright default brand

This is the theme Reelwright uses until you supply your own. The values below are generated from
`tokens.json`; never type a colour from memory.

To use your own brand, create a directory with a `tokens.json` (same schema, version 3) and a
`SKILL.md` that has the markers below, then set `REELWRIGHT_BRAND_DIR` to it. Run
`bun brand/default/gen.ts` as a model for regenerating the token block and the web CSS.

## Voice and layout

- Plain, specific language. Lead with the claim, then the proof.
- One idea per slide or shot. Title moments (hero, first and last slide, thumbnail) are the only
  place for the display style; content slides stay flat.
- Keep text readable first: body text is `text` on `ink`, metadata is `textMute`.
- Hashtags are relevant and specific, within the platform limits the engine enforces.

## Tokens (generated — do not edit by hand)
<!-- tokens:begin -->
### Neutrals (surfaces and text)
| token | hex |
|---|---|
| ink | `#1A1A1A` |
| ink2 | `#2A2A2A` |
| divider | `#3A3A3A` |
| text | `#FFFFFF` |
| textMute | `#B8B8B8` |

### Accent
| token | hex |
|---|---|
| gold | `#3BC0E5` |

### Chips (gradient light → base → shadow; chips only)
| chip | stops |
|---|---|
| intro | `#5ACFF2` → `#3BC0E5` → `#30A2C3` |
| media | `#60D299` → `#45B87F` → `#389667` |
| cut | `#C46F91` → `#A84F73` → `#903E5F` |
| edit | `#DA6B6B` → `#C54B4A` → `#A53E3A` |
| fusion | `#CEC68B` → `#B5AD6F` → `#968D58` |
| color | `#5BE4BF` → `#3FD4A6` → `#2FB089` |
| fairlight | `#C56CAC` → `#AE4F92` → `#8E3E76` |
| deliver | `#91C97F` → `#76B863` → `#5F964F` |
| menu | `#C2DFE6` → `#A8CFD8` → `#8AB0B8` |

### Type
| role | face |
|---|---|
| display | `Fraunces Variable` |
| sans | `Inter Variable` |
| mono | `JetBrains Mono Variable` |
| rtl | `Vazirmatn Variable` |

### Rules
- the accent is the only text colour besides ink and text (links, kickers, the last phrase of a social headline)
- gradients are allowed in exactly four places: chips (tab gradients), candy fill on title-moment text, the radial wash behind content, and ring card edges; never as flat section fills, never on body text
- candy is for title moments only (hero, first/last slide, thumbnail); social content slides use display.social, white with the last phrase in the accent
- shadows are allowed only as chip3d (tab sheen + drop) and, in social content, as the glow on accent pills/CTAs, icon tiles and step cards; surfaces stay flat ink/ink2
- one chip colour per section/series
- mono for metadata only, never sentences
- honour prefers-reduced-motion: candy drift, ring spin and chip lift stop
- never letter-space or strike through Persian
<!-- tokens:end -->
