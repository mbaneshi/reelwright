# AI platform free-tier research — per-account limits, multi-account leverage

**Date:** 2026-09-15. **Confidence tags:** ✅ verified against a primary source (official Help
Center, product page, or first-party blog) · 📄 reported by a credible secondary source, not
directly confirmed here · ⚠ unverified / conflicting sources.

Context: this session has been live-testing and scouting several AI content-generation
platforms (Google Flow, Google Vids, CapCut, plus Gemini Notebook, Google Opal, Kling AI, and
MiniMax found during solo exploration — see `2026-09-15-shahab-assets-and-tool-survey.md`). This
file exists to answer one practical question: **where does having multiple accounts (Google or
otherwise) actually multiply free capacity, and where is it gated by something else (phone
verification, payment method) that doesn't scale with more accounts?**

## 1. Google Flow

✅ **50 free Flow credits/day per Google account**, refreshed on first generation of the day (not
at midnight), no rollover of unused credits.
[Manage your Google Flow credits](https://support.google.com/flow/answer/16526234?hl=en)

✅ **Cost per generation, confirmed against the official help page** (resolves the 10-vs-15-credit
question from tonight's live testing):
| Model | Credits (non-Ultra) |
|---|---|
| Veo 3.1 Lite | 10 |
| Veo 3.1 Fast | 20 |
| Veo 3.1 Quality | 100 |
| Gemini Omni Flash, 720p | 7–15 (scales with length, 4s–10s) |
| Gemini Omni Flash, 360p | 4–7 |
| Video editing | 40 |
| 4K upscale (Ultra only) | 50 |

The **15 credits charged live tonight doesn't match any single listed tier exactly** — closest
match is a 720p Gemini Omni Flash generation in the 8–9s range (interpolating the 7-at-4s/15-at-10s
scale), not "Veo 3.1 Lite" as assumed. ⚠ Worth treating the exact model actually used tonight as
unresolved — Flow's own agent chose the model, and the UI doesn't always surface which one ran.

✅ **Refresh is per-account, not per-device or per-payment-method** — tied to the Google account's
own daily cycle. **Multiplies cleanly with more Google accounts.**

## 2. Google Vids

✅ Already researched in `2026-09-14-google-vids-research.md` — summary: free for anyone with a
Google account, avatar generations **~25/month**, Omni video generations **~50/month**, separate
quota from Flow's daily credits. No changes found since that research. **Multiplies with more
Google accounts** (same reasoning as Flow — account-scoped, not payment-scoped).

## 3. Google Opal

✅ **Free during its entire Google Labs experimental phase** — no published credit system, no
usage caps, no tiers. [Opal](http://labs.google/) is accessed via `opal.google` or the Gems
section of the Gemini web app, sign-in with a Google account only.
📄 Secondary sources note Opal draws on underlying Gemini model quota even though the Opal
interface itself shows no counter — i.e. the *app-builder shell* is uncapped, but whatever
model it calls (Gemini, Imagen, Veo via Opal's own tool nodes) is presumably still subject to
that model's own quota. ⚠ Not confirmed by a primary source exactly which underlying quota
applies or whether it's Opal-specific.
**Multiplies with more Google accounts**, though the practical ceiling may actually be whatever
underlying model quota it draws from, not Opal itself.

## 4. Gemini Notebook (formerly NotebookLM)

✅ **Renamed from NotebookLM to Gemini Notebook on 2026-07-16** — same tool/plans/limits under a
new name.
✅ **As of 2026-09-02, switched from fixed daily caps to a compute-based system**: usage cost
scales with prompt complexity and feature used (a Video Overview or Slide Deck costs far more
budget than a short chat query). Quota **refreshes every 5 hours** up to a **weekly cap**, with a
live usage indicator and a "Generate later" deferred-queue option when a request would exceed the
current window.
[Gemini Notebook usage limits — Help Center](https://support.google.com/gemininotebook/answer/17670842?hl=en),
[9to5Google, 2026-08-28](https://9to5google.com/2026/08/28/gemini-notebook-usage-limits/)
⚠ **Exact numeric limits are not published by Google** — the official Help Center page confirms
the mechanism (5-hour refresh, weekly cap, tiered multipliers: AI Plus 2x, AI Pro 4x, AI Ultra
5x–20x free) but does not state the free tier's baseline number. 📄 Secondary sources (pre-change)
cited the old fixed limits as up to 100 notebooks, 50 sources/notebook, 50 daily chat queries, 3
Audio Overviews/day — **these are stale as of 2026-09-02** and shouldn't be relied on going forward.
**Multiplies with more Google accounts** (account-scoped quota).

## 5. Kling AI

📄 **Free plan: 66 daily credits**, resetting daily with no rollover — enough for roughly 6
watermarked videos, 3–15 seconds each, native audio in 5 languages; 4K output available but
consumes more of the daily allowance. Newer/heavier models (Kling 3.0 Omni) consume more credits
per generation than older/lighter variants.
[Kling AI free plan](https://www.aitoolcurator.com/learn/kling-guide/free-plan-limits/),
[Kling AI pricing 2026](https://www.tyndallai.com/blog/kling-ai-pricing-free-credits)
✅ **The legacy-model retirement seen live tonight is real**: Kling's own in-product notice
(screenshot, 2026-09-15) confirms Image 1.0/1.5/2.0/2.0 New, Video 1.0/1.5/1.6/2.0 Master/2.1/2.1
Master, the Virtual Try-On API, and 119 video-effect templates retire **2026-09-15**, migrating to
Kling Image/Video 3.0 & 3.0 Omni. Content generated before retirement remains usable.
⚠ **Free-tier watermark is not removable**, and Kling's own terms reportedly prohibit commercial
use of free-tier output — relevant if any Kling-generated asset were to feed siteproof-uae
marketing material commercially; treat free-tier Kling output as personal/eval-only until
confirmed otherwise against Kling's actual ToS text (not independently fetched in this pass).
**Multiplies with more accounts** — no evidence of phone/payment gating found, but not
independently confirmed against Kling's own signup flow.

## 6. MiniMax / Hailuo (H3, H3 Max)

📄 **Multiple, inconsistent offers found, not reconciled against a single primary source**:
- Hailuo AI's own banner (seen live tonight): "3 free H3 trials and 3,000 credits" on downloading
  MiniMax Design.
- MiniMax's own direct signup: reportedly 50 credits (a 5s 768p or 2K test video).
- Third-party aggregator (AdSkull): 50 free credits, no card required.
- MiniMax3.org: daily check-in bonus, 10 credits/day up to 30 cumulative.
⚠ **The 3,000-credit figure is the platform's own marketing claim, not cross-verified against a
credits-to-generations conversion rate** — unclear how many actual video generations 3,000 credits
buys. Treat as an unverified headline number until tested live, same discipline as everything else
this session has done.
⚠ **Multiplies-with-accounts status unclear** — some MiniMax signup offers commonly gate on phone
number verification (not confirmed for MiniMax specifically in this pass), which would limit clean
scaling across multiple email-only accounts. Needs a live check before relying on it.

## 7. CapCut Web

📄 **Free plan: 550 AI credits/month** (vs. Pro's 1,200/month) — covers AI-driven tools broadly
(auto-captions, background removal, script-to-video, AI portraits, cutout tools, voices,
image-to-video, video-to-video effects, and the music-generation feature used tonight). No
confirmed separate daily cap found — monthly pool only.
[CapCut AI credits guide](https://capcutguide.com/capcut-ai-credits/)
⚠ The **"85" balance and "Free credits new" banner seen live tonight** don't map cleanly onto the
550/month figure — likely a promotional/bonus credit grant on top of the base monthly allowance,
not independently reconciled here.
**Multiplies with more accounts** — CapCut accounts are typically email/social-login based, no
evidence found of hard payment-method gating on the free tier.

## Synthesis — where multi-account actually helps

| Platform | Free quota (per account) | Refresh | Multiplies with more accounts? |
|---|---|---|---|
| Google Flow | 50 credits/day | Daily (on first use) | ✅ Yes — account-scoped |
| Google Vids | ~25 avatar/mo, ~50 Omni/mo | Monthly | ✅ Yes — account-scoped |
| Google Opal | Uncapped shell (underlying model quota applies) | N/A | ✅ Yes, bounded by underlying Gemini/Veo quota |
| Gemini Notebook | Compute-based, unpublished baseline | Every 5h, weekly cap | ✅ Yes — account-scoped |
| Kling AI | 66 credits/day (~6 watermarked clips) | Daily | ✅ Likely — not fully confirmed |
| MiniMax/Hailuo | 50–3,000 credits (conflicting reports) | Varies / one-time signup | ⚠ Unclear — possible phone-verification gating |
| CapCut Web | 550 AI credits/month | Monthly | ✅ Likely — email/social login only |

**Practical read**: every Google product here (Flow, Vids, Opal, Gemini Notebook) is cleanly
account-scoped with no payment-method gate on the free tier — this is where the "many Google
accounts" leverage mentioned in conversation genuinely multiplies capacity, N accounts = N× the
daily/monthly free allowance. Kling and CapCut look similarly clean but weren't independently
verified against their actual signup flows in this pass. MiniMax is the one platform worth
checking live before counting on it scaling with more accounts — the conflicting credit figures
and possible phone-verification gate are real open questions, not yet resolved.

## Sources

- [Manage your Google Flow credits](https://support.google.com/flow/answer/16526234?hl=en) ✅
- [Google Vids research (this repo)](2026-09-14-google-vids-research.md) ✅
- [Google Labs / Opal](http://labs.google/) ✅
- [Opal Tool overview](https://opaltool.com/) 📄
- [Gemini Notebook usage limits — Help Center](https://support.google.com/gemininotebook/answer/17670842?hl=en) ✅
- [9to5Google — Gemini Notebook usage limits, 2026-08-28](https://9to5google.com/2026/08/28/gemini-notebook-usage-limits/) 📄
- [Kling AI free plan limits](https://www.aitoolcurator.com/learn/kling-guide/free-plan-limits/) 📄
- [Kling AI pricing 2026](https://www.tyndallai.com/blog/kling-ai-pricing-free-credits) 📄
- [MiniMax H3 free credits](https://adskull.io/en/free/minimax-h3) 📄
- [CapCut AI credits guide](https://capcutguide.com/capcut-ai-credits/) 📄
