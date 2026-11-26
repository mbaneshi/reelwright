# Google Vids research — features, avatar policy, pricing, docs

**Date:** 2026-09-14. **Confidence tags:** ✅ verified against a primary Google source (docs,
blog, product page, or policy text) · 📄 reported by a credible secondary source, not directly
confirmed here · ⚠ unverified / not found in the sources checked.

Context: tonight's session live-tested Google Flow (`flow.google.com`) building a photoreal
Character ("Shahab", from the user's own uploaded photos) via Nano Banana 2, then Veo 3.1 video
generation of that character. Veo repeatedly failed with a **"prominent people"** policy block
when the prompt contained an exact quoted spoken line, but passed (twice, with two other retries
still failing — so probabilistic, not deterministic) when the prompt used indirect description +
tone-direction instead of a literal script. This research asks whether Google Vids — which
markets an explicit business-avatar-with-scripted-dialogue product — is a viable second path.

## 1. Feature list

- **AI avatars — preset and custom.** ✅ Vids ships a library of preset avatars plus a
  "Design a custom avatar" flow. Custom avatars are built with **Nano Banana Pro** and assigned
  one of **30+ voices powered by Gemini Audio** ("increased expression, language support, and
  steering control over how they speak").
  [Google Workspace Updates, 2026-06-17](https://workspaceupdates.googleblog.com/2026/06/enhanced-ai-avatars-vids.html)
- **Custom-avatar creation methods** — ✅ per the official Help Center page, two paths: **"From
  Preset Image"** (pick a reference image, optionally add descriptive detail, generate) and
  **"From Scratch"** (choose gender, age, racial background, outfit; optionally upload a business
  logo for a branded spokesperson look). Each finished avatar needs a name and a voice before
  saving. [Use AI avatars in Google Vids — Docs Editors Help](https://support.google.com/docs/answer/16334946?hl=en)
  — ⚠ this page's own wording doesn't clearly describe the plain "upload your own photo" button we
  found live in the product tonight; the live UI and this help page don't fully match, which
  reads as the docs lagging a recent UI change rather than the upload option not existing (we
  directly observed the upload input in the running product).
- **Directed actions** — ✅ custom avatars can be instructed to "walk, talk, and use objects" via
  a text prompt, and appearance/voice are preserved across generations. Previously only preset
  avatars could be directed; custom avatars gained this in the June 2026 update.
  [Workspace Updates, 2026-06-17](https://workspaceupdates.googleblog.com/2026/06/enhanced-ai-avatars-vids.html)
- **Script/dialogue input** — ✅ users type the exact text the avatar speaks, with optional audio
  tags (pace, pauses, emotion, style, sounds — typed via `[` or auto-applied by AI) layered on
  top. [Docs Editors Help](https://support.google.com/docs/answer/16334946?hl=en)
- **Omni video generation/editing** — ✅ Google's video model inside Vids: generate a clip from a
  text prompt, reference images, or avatars; animate a static image; edit an uploaded video with
  natural-language instructions (video-to-video editing); multi-turn editing within one
  conversation; extend a clip; aspect-ratio control (matches an uploaded reference's ratio if one
  is supplied). Up to **7 reference images or avatars** can be combined as "ingredients" in one
  generation. [Use AI to generate video clips — Docs Editors Help](https://support.google.com/docs/answer/16143507?hl=en)
- **Docs/Slides-to-video, recording studio, templates, captions, sharing** — ✅ confirmed present
  from the product's own start screen (live-observed tonight: "Docs to video," "Slides to video,"
  "Record," "Templates," captions panel in the right rail) and corroborated by the Get Started
  guide. [Get started with Google Vids](https://support.google.com/docs/answer/15082958?hl=en)
- **Collaboration/sharing, YouTube export** — 📄 marketing copy confirms Workspace-style
  permissions (edit/comment/view roles) and "Export to YouTube," not independently re-verified
  against a Help Center page in this pass.

## 2. Video/clip technical specs (Omni)

✅ From the official generate-video-clips help page:
- Resolution **720p**, **24fps**.
- Aspect ratio: **landscape 16:9 or portrait 9:16**.
- Generated clips are **typically 8 seconds**; when editing/extending, the *edited* result is
  capped at the **last 10 seconds** if the total would otherwise run longer.
- Usage: **up to 50 video generations per month** for most users; resets 12 AM PT on the 1st of
  the month.
[Use AI to generate video clips — Docs Editors Help](https://support.google.com/docs/answer/16143507?hl=en)

**Avatar-specific limits** — ✅ same Help Center source family: **max 60 seconds per generated
avatar clip** (much longer per-generation ceiling than Omni's general 8s/10s), monthly avatar
generation limits **"typically up to 25 for many users"** (a separate quota from the 50/month
Omni figure — worth treating as two different budgets, not one shared pool).
[Use AI avatars in Google Vids](https://support.google.com/docs/answer/16334946?hl=en)

## 3. The content-policy question — the important one

This is where the research gets genuinely nuanced, not a clean "Vids is more permissive."

- ✅ **Vids' own avatar-safety framing, verbatim from Google's product page**: *"AI avatars use
  safety and fairness filters to ensure they avoid real and recognizable people."*
  [AI Avatars for Business — Google Workspace](https://workspace.google.com/products/vids/ai-avatars/)
  — **this is a real tension with the pipeline's goal.** The whole point of tonight's Flow work
  was a *recognizable* likeness (Shahab = the user, verified face-match against the reference
  photo). If Vids' custom-avatar pipeline deliberately steers *away* from producing a fully
  recognizable likeness — even from an uploaded photo of yourself — the resulting avatar may not
  actually look like "Shahab" the way the Flow-generated Character does. This needs a live test
  before assuming Vids is simply "the version that lets you script dialogue" — it may trade
  likeness fidelity for dialogue freedom, not give you both.
- ✅ Same product page: *"The AI avatars are created through generative AI and are not real
  people."* — Google's own framing treats every avatar (including custom ones) as a fictional
  generative construct, not a depiction of the uploader. This is likely *why* Vids doesn't carry
  Flow's "prominent people" style block on scripted dialogue: the product's policy model doesn't
  treat the output as "a video of a real person speaking," even when it started from your photo.
- ✅ Output carries a **SynthID watermark** ("enabling verification that it is AI-generated
  content") — same page. Relevant if this feeds commercial siteproof-uae material; unlike Flow,
  where we found a "Visible watermarking" toggle currently off, Vids' watermark appears to be a
  non-optional embedded marker (SynthID is typically invisible/detectable, not a visible overlay
  — worth distinguishing from Flow's *visible* watermark toggle, a different mechanism).
- ✅ **Governing policy**: both Omni and avatar generation are stated to be *"subject to the
  Generative AI Prohibited Use Policy"* — the same Google-wide policy, not a Vids-specific one.
  [Prohibited Use Policy](https://policies.google.com/terms/generative-ai/use-policy) — its
  impersonation clause reads: *"Impersonating an individual (living or dead) without explicit
  disclosure, in order to deceive."* That clause is about deceiving viewers into thinking they're
  watching someone else; it does not obviously apply to a person using their own likeness to
  represent themselves, and it doesn't mention "prominent people" at all. **This suggests Flow's
  "prominent people" message is a separate, Veo-specific automated safety classifier layered on
  top of the general policy, not a distinct written rule** — which is consistent with what we
  observed live: the same prompt pattern passed twice and failed twice, i.e. probabilistic
  classifier behavior, not a deterministic policy check against fixed text.
- ⚠ Not found in any source checked: an explicit statement that custom/uploaded-photo avatars in
  Vids are exempt from, or subject to, a "prominent people" check analogous to Flow's. The
  "avoid real and recognizable people" line above is the closest thing to a documented policy
  signal, and it cuts against fidelity, not against scripting.

## 4. Pricing / credits

- ✅ **Free tier**: "Anyone with a Google account can try preset and custom avatars in Vids at no
  cost." [Workspace AI Avatars page](https://workspace.google.com/products/vids/ai-avatars/)
- 📄 Free Gemini plan grants **100 monthly AI credits** for Flow/Whisk video generation; **Google
  AI Pro ($19.99/mo)** grants **1,000 monthly AI credits** and bundles Gemini Omni for video —
  this figure comes from third-party pricing aggregators (eesel.ai, finout.io, ai-toolbox.co,
  costbench.com), not directly re-verified against a Google pricing page in this pass; treat as
  reported, not verified.
- ✅ Gemini has been bundled into **all paid Google Workspace plans at no extra add-on cost**
  since January 2025; Business plans run roughly **$7 (Starter) / $14 (Standard) / $22 (Plus)**
  per user/month annual, Enterprise custom-quoted — 📄 reported by secondary pricing-comparison
  sites, not a primary Google pricing page fetch in this pass.
- ⚠ Whether Vids' avatar generations and Omni's general clip generations draw from the **same**
  credit pool as Flow's Veo credits, or a separate Workspace-specific quota, is not clearly
  stated in any source checked — the "50 Omni videos/month" and "25 avatar generations" figures
  read as Vids-specific quotas, distinct from Flow's "50 Flow credits/day" figure confirmed live
  tonight, but this is inferred from separate documentation pages, not a single source stating
  they're unrelated pools. Worth confirming empirically (check Vids' own credit display, same way
  we checked Flow's, before assuming either way).

## 5. Regional restrictions and recent changes

- ✅ **Real, documented regional restriction** (distinct from anything hit tonight): *"users in
  the EEA, UK, Switzerland, Illinois, and Texas cannot upload and edit personal videos — only
  AI-generated content"* for Omni's video-to-video editing. [Docs Editors Help](https://support.google.com/docs/answer/16143507?hl=en)
  Not applicable to this user (UAE-based), but worth knowing the shape of Google's regional
  gating — it's about *uploading real personal footage to edit*, not about avatar creation per se.
- ✅ **June 2026 update** (the most recent major avatar change found) added: custom avatars
  gaining "directed actions" (previously preset-avatar-only), 30+ Gemini Audio voices, and 16 new
  languages (Hindi, Bengali, Marathi, Tamil, Telugu, Arabic, Indonesian, Russian, Dutch, Polish,
  Thai, Turkish, Vietnamese, Romanian, Ukrainian) bringing the language total to **24**.
  [Workspace Updates, 2026-06-17](https://workspaceupdates.googleblog.com/2026/06/enhanced-ai-avatars-vids.html)
  — ⚠ one inconsistency worth flagging: the Docs Editors Help page states **28 languages** for
  avatars/voiceovers generally, while the June blog post's own math lands on 24. Not reconciled
  in this pass; note both figures rather than pick one.
- ⚠ No source checked states whether the **custom-avatar creation flow itself** (as opposed to
  Flow's separate native `@me` avatar feature) is region-gated anywhere. Live-tested tonight from
  this account (UAE-connected) and it was reachable and functional at the entry-screen level —
  that's a live observation, not a documentary confirmation that no region ever blocks it.

## 6. Official documentation locations

- **Get started with Google Vids** (overview, entry point): [support.google.com/docs/answer/15082958](https://support.google.com/docs/answer/15082958?hl=en) ✅
- **Use AI avatars in Google Vids** (avatar creation, scripting, voices): [support.google.com/docs/answer/16334946](https://support.google.com/docs/answer/16334946?hl=en) ✅
- **Use AI to generate video clips in Google Vids** (Omni specs, limits, prompt guidance): [support.google.com/docs/answer/16143507](https://support.google.com/docs/answer/16143507?hl=en) ✅
- **Plan your video with AI in Google Vids**: [support.google.com/docs/answer/15067819](https://support.google.com/docs/answer/15067819?hl=en) — ⚠ not fetched in this pass, listed for completeness.
- **Create your first video** (Workspace Learning Center): [support.google.com/a/users/answer/14819770](https://support.google.com/a/users/answer/14819770?hl=en) — ⚠ not fetched in this pass.
- **Workspace Updates blog post** (feature-change announcements, dated): [workspaceupdates.googleblog.com/2026/06/enhanced-ai-avatars-vids.html](https://workspaceupdates.googleblog.com/2026/06/enhanced-ai-avatars-vids.html) ✅
- **Generative AI Prohibited Use Policy** (governing policy for both Omni and avatars): [policies.google.com/terms/generative-ai/use-policy](https://policies.google.com/terms/generative-ai/use-policy) ✅
- **AI Avatars for Business product page** (marketing, but includes the safety-filter and SynthID statements cited above): [workspace.google.com/products/vids/ai-avatars](https://workspace.google.com/products/vids/ai-avatars/) ✅

There is no single canonical "user manual" PDF/page — documentation is spread across the Docs
Editors Help article set above (task-oriented, per-feature pages), same pattern as the rest of
Google Workspace's help system.

## Relevance to this pipeline

**Genuinely promising, but not a clean win — one real trade-off to test before committing.**

What Vids likely solves: the exact failure mode we hit in Flow (scripted dialogue for a named,
photoreal Character triggering a probabilistic "prominent people" block) doesn't appear to be a
documented restriction on Vids' avatar path — scripting dialogue is the explicit, advertised
purpose of that feature, and its governing framing ("not real people," safety filters tuned to
avoid recognizable people) suggests a structurally different policy posture than Veo's general
video generation, not just a looser version of the same check.

What Vids may cost you in exchange: its own stated safety design goal is to **avoid producing a
recognizable likeness**, even from an uploaded photo. That's the opposite of what made tonight's
Flow-generated "Shahab" useful — a verified face-match to the real reference photo. If Vids'
custom avatar comes out visibly *not* quite you, dialogue freedom won't matter for a pipeline
built around a specific, recognizable Dubai-founder persona.

**The concrete next step is a live test, same discipline as everything else tonight**: upload the
same reference photo used for Shahab into Vids' "Design a custom avatar" flow, generate the
avatar, and do a side-by-side likeness check against the Flow-generated portrait before writing
any script. If the likeness holds, Vids becomes the primary path for any clip that needs
scripted dialogue (siteproof-uae pitches, tutorial narration), with Flow/Veo reserved for
non-speaking cinematic shots. If the likeness doesn't hold, Flow's indirect-description-only
workaround (proven, if imperfectly reliable) stays the only path to a recognizable speaking
Shahab, and Vids becomes useful only for generic/stock-avatar content instead.
