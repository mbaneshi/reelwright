# Best-in-class content playbook: research synthesis (2026-10-05)

**Question:** how do the biggest global creators reach mass audiences on YouTube long-form,
short vertical video, LinkedIn and Instagram carousels, and which of their methods can a solo,
Persian-speaking, code-driven creator adopt or extend?

**Why:** the owner judged our production routine "elementary". The nine-step session flow made
for #255 says *what* gets made, but not what makes it best in class. This research sets the
quality bar before more tooling gets built. Issue #261; the routine itself is #190; the first
episode under it is #255.

**Owner constraints (2026-10-05):** the owner speaks Persian and records the whole screen once in
OBS (profile `screen-16x9`). Claude turns that into every format, platform and language. The
audience is business owners and the goal is client acquisition. Reference pool: **global giants
only** (owner's choice). Platforms: **YouTube long-form, Shorts/Reels/TikTok, Instagram carousels,
LinkedIn**.

## Method

Three desk-research agents ran in parallel, one per platform group, each told to prefer
primary sources (the creator's own book, handbook, video or post; the platform's own blog, help
centre or an executive's statement) and to grade every claim:

- **High:** primary source read directly.
- **Medium:** a reputable secondary report of a primary source, or the creator's own unaudited numbers.
- **Low:** third-party analysis or an unverifiable figure. **Never used as a target in this doc.**

| Track | Accounts | Platform sources | Note |
|---|---|---|---|
| YouTube long-form | MrBeast (production handbook), Ali Abdaal, Alex Hormozi, Paddy Galloway, Colin & Samir, Veritasium, MKBHD | YouTube Help: recommendations, Test & Compare | [`2026-10-05-playbook-youtube-long-research.md`](2026-10-05-playbook-youtube-long-research.md) |
| Shorts / Reels / TikTok | Hormozi, Gary Vaynerchuk, Kallaway | Mosseri (Instagram), TikTok FYF standards, YouTube "inauthentic content", AI-label policies | [`2026-10-05-playbook-short-form-research.md`](2026-10-05-playbook-short-form-research.md) |
| LinkedIn + carousels | Justin Welsh, Sahil Bloom, Ship 30 for 30, Lara Acosta, Jasmin Alić, Hormozi carousels | LinkedIn engineering blog on feed ranking (2020–2026), Mosseri | [`2026-10-05-playbook-linkedin-carousels-research.md`](2026-10-05-playbook-linkedin-carousels-research.md) |

**Limits:**
- **Desk research only.** It records what creators and platforms *say*. The second half of the hybrid method, a measured teardown of top videos and posts (hook length, pacing, title patterns via DL Sidecar / yt-dlp), is not done yet.
- **No primary evidence on Persian / RTL content performance** was found on any platform. This is an open unknown that only our own tests can settle.
- **The MrBeast handbook** was widely reported as genuine, but MrBeast never formally confirmed it.

## Eight cross-platform laws

All three tracks converged on these.

1. **Package before producing.** The title and thumbnail, or the first line and cover slide, are drafted and judged *before* recording. Galloway: "if you can't make a clickable thumbnail, it's not a good YouTube idea"; Ali's team filters ideas on packaging (High).
2. **The first seconds decide.** MrBeast lost 21M of 60M viewers in minute 1 (High). Open on the result, not an intro. A screen recording opens on dead UI, so code must cut it away and open on the payoff.
3. **Retention, not clicks.** Watch time or dwell time is the main signal on every platform: TikTok completion, Instagram watch time, LinkedIn dwell, and YouTube Test & Compare picks winners on watch time, not CTR (all High). The promise must be delivered. Re-hook at about minutes 3 and 6 and escalate step by step (MrBeast, High).
4. **Original, and varied.** All three platforms withhold recommendations from reposted or minimally edited content (High). Own screen + own voice is original. The risk is ours: templated code cuts with "minimal variation" can count as mass-produced, so every output gets its own hook, framing and structure.
5. **One pillar, many spokes.** One long recording → long video, clips, EN/FA carousels, LinkedIn PDF, text posts. GaryVee: one keynote → 30+ pieces (High); Welsh: one newsletter → 10–20 posts (High). Adopt the model, not the volume.
6. **Make something worth sending.** Sends and shares reach non-followers on Instagram (Mosseri, Medium). Diagrams, checklists and before/after shots are the unit that gets screenshotted and forwarded (Medium), which suits systems-thinking content.
7. **Give in public, ask in private.** Free content → owned list (email) → call (Hormozi, Welsh, Acosta; High/Medium). One CTA per piece. Measure emails and followers per piece, not views: Shorts views have been inflated since replays started counting on 2025-03-31 (High).
8. **Measure, template, repackage.** First-day CTR/AVD/AVP (MrBeast handbook, High). Score every post and turn winners into templates (Welsh, High). Re-title and re-thumbnail underperformers (Veritasium, Medium).

## What does not transfer

- **MrBeast spectacle and "more extreme is better".** That is tuned for 50M general viewers, and business owners punish hype. Our cheap equivalent is a surprising *result* with real numbers.
- **Hormozi / GaryVee volume and editing teams.** Their published figures (35K pieces, $4M, 20+ editors) are unverified (Low). Keep the model, drop the volume.
- **Face-led hooks and thumbnails.** A mostly faceless thumbnail must carry a visual result: a diagram, before/after, number or dashboard. Test a small face cut-out with Test & Compare.
- **Centre-cropping landscape to vertical.** It makes screen text illegible. The crop has to follow the active region of the screen.
- **Trend audio, conflict/celebrity headlines, engagement pods, "Comment YES" bait.** LinkedIn filters bait as of 2026 (High).
- **English-market numbers as benchmarks.** The Persian market is smaller, so judge against our own baseline.

## AI and language rules that bind the repurposing work

- **YouTube** requires no disclosure for captions, AI help with a script, or a dub in the creator's own cloned voice. **TikTok** requires a label when AI audio mimics a real person. Both auto-label files that carry C2PA metadata (High). Note: Gemini TTS WAVs carry a C2PA chunk (see memory / reference notes).
- Platform auto-dubbing (YouTube: 27 languages; Meta AI translations) showed no evidence of Persian support. FA→EN translation and dubbing is our pipeline's job, and each language version must be genuinely localised (its own hook text and captions), not a copy.

## Decision plan (proposed; owner decides)

The nine-step session flow stays. Each stage gets a quality bar from the laws above and a tool,
or is marked as a gap.

| Stage | New bar | Tool | Status |
|---|---|---|---|
| Idea | topic × style matrix; borrow formats that outperformed in adjacent niches | data + LLM | build |
| Packaging | title + 3 distinct thumbnail concepts before recording (approval gate) | preproduction engine, Blender, AvalAI image | partial |
| Script / story | hook in 30 s, re-hooks at ~3 and ~6 min, payoff at the end, every claim sourced | preproduction engine + critic | exists, new rubric |
| Record | whole screen, Persian, once | OBS `screen-16x9` | ready |
| Long edit | cut dead opening, open on the result, trim waits, −14 LUFS | ffmpeg, transcript | partial |
| Short clips | crop that follows the active region, text hook, large captions, variation between clips | code | **gap: smart crop** |
| Carousel / LinkedIn | hook-length lint, slide-2 hook slot, diagram slide, bait lint, 1080×1350 inside the 3:4 safe zone | `just carousel` | exists, new checks |
| Language | localised EN version; AI labels per platform | AvalAI translation and voice | **gap** |
| Client funnel | lead magnet → email → call; one CTA per piece | — | **gap** |
| Measure | first-day metrics, Test & Compare, scheduled re-posts and repackaging | YouTube Analytics API | **gap** |

**Phases:**
- **0 (now):** make #255 by hand under these laws: packaging first, then a script with hooks, then the recording.
- **1:** a design spec for "routine v2" that wires the laws into the preproduction critic's rubric (brainstorming approach B2).
- **2:** build the gaps in order of impact: smart vertical crop → carousel checks → YouTube metrics → translation/dub pipeline → email funnel.
- **In parallel:** run the measured teardown half of the research, and an FA carousel / RTL test.

**Open decisions for the owner:**
1. Adopt the eight laws as the per-episode quality bar (proposed: yes; #255 is the first test).
2. Cadence (proposed: one long video every 1–2 weeks + 3–5 clips + one carousel from it).
3. Client funnel: is there a newsletter or lead magnet, or do we build one?
4. Thumbnails: face cut-out + result, or result only (proposed: A/B test both with Test & Compare).

Persian report for the owner: <https://claude.ai/artifact/WNegekq2WSt1xPfhtrvNQv> (private), local copy
`~/.claude/fa/2026-10-05-best-in-class-content-playbook.html`.
