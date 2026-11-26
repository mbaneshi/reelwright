# SEO → GEO: what clients need to know, and how to plan the "GEO from zero" series (research)

**Date:** 2026-10-02 · **Issue:** #158 · **Feeds:** the "GEO from zero" series. Its first pre-production
pilot (#154, run `2032a7ac…`) is parked at the angles gate.
**Confidence tags** (Parts A–C): ✅ primary source · 📄 secondary · ⚠ unverified or inferred.
Three parallel research passes, merged here unedited as Parts A–C. §1–3 are the synthesis.

## 1. The story in one paragraph

For twenty years, search returned a list of links and SEO meant ranking on that list. From 2023 to 2026
that changed:
- Google moved from SGE (2023) to AI Overviews (US, May 2024) and AI Mode (May 2025; over 1B monthly
  users by May 2026).
- ChatGPT search launched (Oct 2024; ChatGPT passed 900M weekly users by Feb 2026), alongside Perplexity
  and Gemini.

More and more searches now end inside an **answer**:
- When an AI summary appears, people click a result about half as often (8% vs 15%, Pew).
- Only about 1% click a link inside the summary.

AI referrals are growing fast (+117% year on year) but are still only about 0.1–1% of a typical site's
traffic. Visibility is therefore shifting from *ranking* to **being mentioned, cited and recommended**
inside answers. That is GEO, Generative Engine Optimization (Part A).

## 2. The honest version of GEO (what the evidence supports)

1. **There is no secret file or markup.** Google says AI features need "no additional requirements".
   llms.txt is not used by any major system, according to Google's John Mueller (2025). The SEO
   fundamentals still apply: be crawlable and indexable, and write helpful, people-first content.
   *(A, B)*
2. **Get mentioned elsewhere, not just on your own site.** AI engines cite **third-party coverage about
   82% of the time** vs 18% for brand-owned pages (Toronto study). Brand and YouTube mentions correlate
   far more strongly with AI visibility than backlinks do (about 0.7 vs about 0.3, Ahrefs; correlation,
   not cause). Reddit and YouTube are top-cited everywhere. *(A, B)*
3. **On-page tweaks help less than the hype says.** The original GEO paper (KDD 2024) found that adding
   quotations, statistics and sources lifted visibility by 28–43% *in a simulated engine*. The 2025
   follow-up benchmark (C-SEO Bench, NeurIPS) found **most such tricks don't help, or hurt, in realistic
   settings**. So: write clear, sourced, quotable content because it is good content, not as a hack.
   *(A, C)*
4. **Keep your facts right everywhere.** AI answers get facts wrong. The EBU/BBC study found 45% of AI
   news answers had significant errors. A business should keep one consistent fact sheet across its
   site, Google Business Profile and directories. *(A, B)*
5. **Crawler access is a business decision.** Blocking a *training* bot (GPTBot, Google-Extended) does
   **not** remove you from AI *search*: OAI-SearchBot and normal Googlebot govern that. Google-Extended
   does not opt you out of AI Overviews. *(A, B)*
6. **Measure, because answers are unstable.** The same brand list came back in under 1% of repeated runs
   (SparkToro, ~3k runs). Measure a **visibility percentage over many runs** (at least 7–8 per prompt,
   aggregated over 2–4 weeks), never a "rank". 2026 brought free first-party data:
   - Search Console has a Generative AI report (impressions only).
   - Bing Webmaster Tools has an AI Performance report (citations and grounding queries).
   - GA4 has an "AI Assistant" channel, which excludes AI Overviews and AI Mode.

   Clicks from AI Overviews or AI Mode still can't be separated out. *(B)*

**Red flags to warn clients about:** "AI ranking" guarantees; tools claiming internal Google metrics
(Google says to distrust them); llms.txt as a must-have; fake mentions; keyword stuffing.

## 3. The series: "GEO from zero" (6 parts, measurement as the spine)

The owner's favourite topic is **measuring GEO**, and the evidence says measurement is what separates
real GEO from snake oil. So measurement runs through the whole series:
- Ep 1 seeds a **5-prompt self-test**;
- Ep 5 delivers the full framework with the owner's own data;
- Ep 6 turns it into a monthly routine.

The arc follows Part C's blueprint, adjusted for the C-SEO Bench evidence.

| # | Title | Arc stage | Single takeaway | Measurement thread | CTA rung |
|---|---|---|---|---|---|
| 1 | **Search changed: from 10 links to one answer** | Awareness | People get an *answer*, not a list. Being cited in it is the new visibility | "Ask ChatGPT and Perplexity 5 questions your customers ask. Are you there?" | Follow the series |
| 2 | **How AI engines choose whom to cite** | Mechanism | Engines fan out into sub-questions and lean on third-party sources (about 82%) | Note *which sources* get cited instead of you | Save + share |
| 3 | **What works, and what's hype** | Evidence | No magic file. Mentions and accuracy beat on-page tricks (C-SEO Bench) | Why a "rank" is meaningless: answers change on every run | Checklist lead magnet |
| 4 | **Get mentioned + fix one page** | Hands-on | One citable page plus three earned mentions (reviews, community, YouTube) | Re-run the 5 prompts from Ep 1 | Template |
| 5 | **How to measure GEO** ★ | System | Track mention rate, citation rate, share of voice and accuracy over at least 5 runs per prompt, plus GSC, Bing and GA4 AI reports | The full free framework plus the owner's real before/after data | Tracking-sheet lead magnet + free audit for 3 businesses |
| 6 | **Your 30-day GEO system** | Action | A monthly loop: fact sheet → content → mentions → measure | 3-month rolling average; act only on changes of ±15 points sustained for 2 months | Paid GEO audit |

**Format and organisation** (Part C):
- Name: "GEO from zero — Part N/6" (FA: «GEO از صفر — قسمت N از ۶»), weekly.
- Where each part lives: a YouTube Show in serial mode (Shorts), an Instagram Highlight (Guides were
  retired in 2023), a LinkedIn newsletter, a Telegram pinned index, and one hub page linking every part.
- Every part ends with an open loop to the next. Unfinished things pull people back, though they aren't
  remembered better.
- **Persian versions:** keep the same arc with localized examples. Avoid hands-on steps that need a paid
  API signup (Iran isn't on OpenAI's or Anthropic's supported lists). AI Mode added Persian in Feb 2026,
  but availability inside Iran is unconfirmed.

**Next step in the system:** each episode becomes one pre-production run (#154) with this table's row as
its notes. A "series" recipe (idea → episode plan → one run per episode) is the natural next recipe.

---


---

## Part A — The SEO → GEO transition: history, mechanics, impact, problems

Research for mytodo issue #158. Compiled 2026-10-02. Facts are "as of" the date given next to them.

**Confidence tags:** ✅ primary source (vendor doc/blog, the paper itself, the original study) · 📄 credible secondary (trade press or third-party summary; used only where no primary was reachable) · ⚠ unverified or contested.

---

### 1. Timeline: from ten blue links to AI answers

| Date | Event | Why it matters | Source |
|---|---|---|---|
| 1998–2011 | The "ten blue links" era: a ranked list of web pages, and the user clicks through to read | SEO meant ranking a page in that list | (background, no single source) |
| 2012-05-16 | Google launches the **Knowledge Graph** ("things, not strings"). Entity panels answer questions on the results page | First large step toward Google answering without a click. Entities (who/what you are) start to matter | 📄 https://www.techmeme.com/120516/p38 (indexes Amit Singhal's Official Google Blog post) |
| 2014 → 2018-01-30 | **Featured snippets** (an extracted answer box above result #1). Google explains them publicly in Jan 2018 | "Position zero". The answer is lifted from a page and shown above the links | ✅ https://blog.google/products-and-platforms/products/search/reintroduction-googles-featured-snippets/ |
| 2022-12 | **Perplexity** launches as an "answer engine" with inline citations | First mainstream cite-as-you-answer product | 📄 https://en.wikipedia.org/wiki/Perplexity_AI |
| 2023-02-07 | **Microsoft's new Bing** with chat (later Copilot), built on OpenAI models | First major search engine to put an LLM chat on top of its index | ✅ https://blogs.microsoft.com/blog/2023/02/07/reinventing-search-with-a-new-ai-powered-microsoft-bing-and-edge-your-copilot-for-the-web/ |
| 2023-05-10 | Google I/O: **Search Generative Experience (SGE)** in Search Labs (US, opt-in) | Google's AI-answer experiment, the forerunner of AI Overviews | 📄 https://9to5google.com/2023/05/25/google-search-generative-experience/ |
| 2023-11-16 | **"GEO: Generative Engine Optimization"** paper on arXiv (Princeton / IIT Delhi / Allen AI); published at **KDD 2024** | Coins the term "GEO" (see §4) | ✅ https://arxiv.org/abs/2311.09735 |
| 2024-05-14 | **AI Overviews** roll out to all US users. Google targets "over a billion people by the end of the year" and claims that "links included in AI Overviews get more clicks" | AI answers become the default on Google, not opt-in | ✅ https://blog.google/products/search/generative-ai-google-search-may-2024/ |
| 2024-10-28 | AI Overviews expand to **100+ countries**, >1B monthly users. In-line links are added; ads appear in AI Overviews (US mobile) | Global reach | ✅ https://blog.google/products-and-platforms/products/search/ai-overviews-search-october-2024/ |
| 2024-10-31 | **ChatGPT search** launches for Plus/Team users. It uses third-party search providers plus partner content | The biggest chatbot becomes a search engine | ✅ https://openai.com/index/introducing-chatgpt-search/ (the page returned 403 to the fetcher; content confirmed via search snippet) |
| 2024-12 → 2025-02-05 | ChatGPT search opens to free logged-in users (Dec 2024), then to **everyone, no login** (5 Feb 2025) | Search is available to ChatGPT's whole audience | 📄 https://www.engadget.com/ai/chatgpt-search-no-longer-requires-an-openai-account-to-use-205538282.html |
| 2025-03-05 | **AI Mode** debuts as a Labs experiment | A full chat-style search tab inside Google | 📄 https://techcrunch.com/2025/03/05/google-searchs-new-ai-mode-lets-users-ask-complex-multi-part-questions/ |
| 2025-05-20 | I/O 2025: **AI Mode for all US users** (Gemini 2.5), using "query fan-out". Google says AI Overviews drove "over 10% increase in usage" for the query types that show them | Fan-out becomes the official mechanism | ✅ https://blog.google/products-and-platforms/products/search/google-search-ai-mode-update/ |
| 2025-07-22 | **Pew Research** click study published (see §3) | First rigorous, independent behavioural evidence | ✅ https://www.pewresearch.org/short-reads/2025/07/22/google-users-are-less-likely-to-click-on-links-when-an-ai-summary-appears-in-the-results/ |
| 2025-08-06 | Google (Liz Reid): total organic clicks are "relatively stable"; Google sends "slightly more quality clicks" | Google's official counter-narrative | ✅ https://blog.google/products-and-platforms/products/search/ai-search-driving-more-queries-higher-quality-clicks/ |
| 2025-09 | **Penske Media** (Rolling Stone, Variety) sues Google over AI Overviews | Publishers turn to the courts | 📄 https://www.axios.com/2025/09/14/penske-media-sues-google-ai |
| 2025-12-09 | **European Commission** opens a formal antitrust investigation into Google's use of publisher and YouTube content for AI Overviews and AI Mode | Regulatory scrutiny | 📄 https://www.cnbc.com/2025/12/09/google-hit-with-eu-antitrust-probe-over-use-of-online-content-for-ai.html |
| 2026-01-27 | **Gemini 3** becomes the default model for AI Overviews globally. Users can jump from an AI Overview into an AI Mode conversation | The model upgrade may have shifted which sources get cited (see §4) | ✅ https://blog.google/innovation-and-ai/products/google-ai-updates-january-2026/ · 📄 https://techcrunch.com/2026/01/27/google-now-lets-users-jump-from-ai-overviews-into-ai-mode-conversations/ |
| 2026-02 | AI Mode adds **53 languages, including Persian (Farsi)**, for just under 100 in total | Relevant to the Persian audience. ⚠ Availability inside Iran is not confirmed; Google service restrictions there may still apply | 📄 https://www.seroundtable.com/google-expands-ai-mode-to-53-new-languages-40958.html |
| 2026-02-27 | OpenAI: ChatGPT passes **900M weekly active users** | Scale of the non-Google answer channel | 📄 https://almcorp.com/blog/chatgpt-900-million-weekly-active-users/ (reports OpenAI's announcement) |
| 2026-05-07 | ChatGPT shows more prominent clickable brand links in answers. Similarweb measures ChatGPT referrals +157.7% week over week | AI referrals jump | 📄 via Similarweb, summarised at https://aisearch.similarweb.com/blog/gen-ai-stats/ (⚠ the original Similarweb post now 404s) |
| 2026-05-15 / updated 2026-07-10 | Google publishes its **official guide to optimizing for generative AI in Search**: SEO "continue[s] to be relevant"; no llms.txt or special markup is needed; it warns about tools claiming "internal" metrics | Google's formal position on "GEO" | ✅ https://developers.google.com/search/docs/fundamentals/ai-optimization-guide · ✅ https://developers.google.com/search/blog/2026/05/a-new-resource-for-optimizing |
| 2026-05-19 | I/O 2026: **AI Mode passes 1B monthly users**; queries "more than doubled every quarter"; Gemini 3.5 Flash is the default; search agents and agentic booking announced | AI Mode is mainstream, a year after launch | ✅ https://blog.google/products-and-platforms/products/search/search-io-2026/ |
| 2026-08-28 | AI Overviews **auto-expand to full length** for some queries. The follow-up box pulls users into AI Mode and pushes organic results further down | Even less space for blue links | 📄 https://9to5google.com/2026/08/31/google-search-ai-overviews-bigger/ (Google spokesperson quoted by Search Engine Roundtable) |
| 2026-09-14 | Google confirms an invite-only **"AI contribution pilot"**: Search Console pays some publishers when their content "contributes significantly" to answers in Gemini, AI Overviews or AI Mode. A citation alone does not qualify | First sign of a payment model for AI use of content | 📄 https://www.seroundtable.com/google-al-contribution-pilot-42076.html |
| 2026-10-01 | Judge Mehta **dismisses the Penske (and Chegg) antitrust suits**: "An expectation is not an agreement" | Publishers lose the first legal round in the US | 📄 https://pressgazette.co.uk/news/penske-ai-overviews-lawsuit-dismissed-because-no-formal-bargain-struck-with-google/ |

**Where things stand (2026-10-02):** a Google results page now often starts with an AI answer, sometimes fully expanded, that hands off to AI Mode (1B+ monthly users). ChatGPT (900M+ weekly users) is the main source of AI referral clicks. Perplexity, Gemini, Copilot and Claude are smaller referral channels.

---

### 2. How AI answer engines choose and cite sources

#### 2.1 The general mechanism: retrieval-augmented generation (RAG)
- Google says its AI features use **retrieval-augmented generation (RAG) and query fan-out**: "Our systems then review the specific information from those retrieved pages to generate a more reliable and helpful response, showing prominent, clickable links." ✅ https://developers.google.com/search/docs/fundamentals/ai-optimization-guide
- In plain terms, the engine first **searches** (its own index or a partner's), then **reads** the top passages, then **writes** an answer and attaches links. If a page is not retrievable, it cannot be cited.

#### 2.2 Query fan-out (Google AI Overviews and AI Mode)
- AI Mode "breaks down your question into subtopics and issu[es] a multitude of queries simultaneously." ✅ https://blog.google/products-and-platforms/products/search/google-search-ai-mode-update/
- Deep Search "issues hundreds of searches" to build a cited report. ✅ (same post)
- Google's AI features documentation says fan-out lets them "display a wider and more diverse set of helpful links." Eligibility: the page must be **indexed and eligible for a snippet**. "There are no additional technical requirements." ✅ https://developers.google.com/search/docs/appearance/ai-features (updated 2025-12-10)
- Consequence: a page can be cited for a sub-question it ranks for, even when it does not rank for the user's original query. This is one proposed explanation for the falling overlap between citations and the top 10 (see §4.3).

#### 2.3 Crawlers: who reads your site, and why

Each vendor now separates **training** crawlers from **search/answer** crawlers. Blocking one does not block the other.

| Vendor | Token | Purpose | robots.txt | Source |
|---|---|---|---|---|
| Google | **Googlebot** | Search index. This is also what feeds AI Overviews and AI Mode | Blocking it removes you from Search | ✅ https://developers.google.com/search/docs/appearance/ai-features |
| Google | **Google-Extended** | Gemini model training plus grounding in Gemini Apps and Vertex AI. "does not impact a site's inclusion in Google Search nor is it used as a ranking signal" | Not a crawler, just a control token. **It does not opt you out of AI Overviews or AI Mode**; only `nosnippet`/`noindex`-type controls affect those | ✅ https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers |
| OpenAI | **OAI-SearchBot** | "used to surface websites in search results in ChatGPT's search features" | Block it and you will not appear in ChatGPT search answers | ✅ https://developers.openai.com/api/docs/bots |
| OpenAI | **GPTBot** | Training foundation models | Blocking it means your content "should not be used in training" | ✅ same |
| OpenAI | **ChatGPT-User** | Fetches a page when a user asks | "robots.txt rules may not apply" because the fetch is user-initiated | ✅ same |
| OpenAI | OAI-AdsBot | Checks landing pages submitted as ChatGPT ads | Visits submitted ad pages only | ✅ same |
| Perplexity | **PerplexityBot** | Indexes sites for Perplexity search; "not used to crawl content for AI foundation models" | Allow it to appear in Perplexity | ✅ https://docs.perplexity.ai/guides/bots |
| Perplexity | **Perplexity-User** | User-initiated fetches | Generally ignores robots.txt | ✅ same |
| Anthropic | **ClaudeBot** | Training | Respects robots.txt | ✅ https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler |
| Anthropic | **Claude-SearchBot** | Indexing for Claude's search answers. Blocking it "may reduce your site's visibility" | Respects robots.txt | ✅ same |
| Anthropic | **Claude-User** | User-initiated fetches | Respects robots.txt | ✅ same |

The common pattern in 2026 is to **allow the search and answer bots and decide separately about the training bots**.

⚠ **Compliance is not guaranteed.** In Aug 2025 Cloudflare accused Perplexity of using undeclared "stealth" crawlers to get around no-crawl directives; Perplexity disputed this. 📄/⚠ https://blog.cloudflare.com/perplexity-is-using-stealth-undeclared-crawlers-to-evade-website-no-crawl-directives/

#### 2.4 Index dependence
- ChatGPT search "leverages third-party search providers, as well as content provided directly by partners." ✅ https://openai.com/index/introducing-chatgpt-search/
- Bing's index has long been reported as one of those providers. ⚠ OpenAI does not publish a current list, so treat "rank in Bing to be seen in ChatGPT" as **plausible but unconfirmed**.

---

### 3. Impact data: clicks, traffic, and AI referrals

#### 3.1 Zero-click was already the norm before AI
- **SparkToro/Datos 2024:** **58.5%** of US and 59.7% of EU Google searches ended with no click. Only **360 of every 1,000** US searches sent a click to the open web (a non-Google, non-advertiser site). Panel data Sep 2022 to May 2024, so this is mostly before AI Overviews. ✅ https://sparktoro.com/blog/2024-zero-click-search-study-for-every-1000-us-google-searches-only-374-clicks-go-to-the-open-web-in-the-eu-its-360/

#### 3.2 AI Overviews and click-through: independent studies

| Study | Date | Finding | Caveats | Source |
|---|---|---|---|---|
| **Pew Research Center** | data Mar 2025, publ. 2025-07-22 | 900 US adults, 68,879 searches. With an AI summary, users clicked a result **8%** of the time vs **15%** without one. Only **1%** clicked a link *inside* the summary. Sessions ended **26%** vs 16% of the time. AI summaries appeared on 18% of searches, and on 60% of question-style queries | US only, one month, panel of volunteers. The two groups saw different queries, so this is a correlation | ✅ https://www.pewresearch.org/short-reads/2025/07/22/google-users-are-less-likely-to-click-on-links-when-an-ai-summary-appears-in-the-results/ |
| **Ahrefs** | Apr 2025 → update Dec 2025 | Position-1 CTR fell **34.5%** (Apr 2025), then about **58%** lower (Dec 2025 vs Dec 2023) on keywords with an AI Overview | Vendor study built on Search Console data; keyword sets differ over time | ✅ https://ahrefs.com/blog/ai-overviews-reduce-clicks/ · ✅ https://ahrefs.com/blog/ai-overviews-reduce-clicks-update |
| **Seer Interactive** | Sep 2025 | Informational queries with an AI Overview: organic CTR **−61%** (1.76% → 0.61%), paid CTR −68%. Brands **cited** in the AI Overview got **+35% organic CTR** vs uncited ones | 42 client organisations; informational queries only | ✅ https://www.seerinteractive.com/insights/aio-impact-on-google-ctr-september-2025-update |

#### 3.3 Google's position
- 2024-05: "links included in AI Overviews get more clicks than if the page had appeared as a traditional web listing." ✅ https://blog.google/products/search/generative-ai-google-search-may-2024/
- 2025-08-06: "total organic click volume … relatively stable year-over-year". Google says it sends "slightly more quality clicks" and calls third-party reports of "dramatic declines" inaccurate, while conceding that trends are "resulting in decreased traffic to some sites and increased traffic to others." ✅ https://blog.google/products-and-platforms/products/search/ai-search-driving-more-queries-higher-quality-clicks/
- **Caveat:** Google has published no data behind these claims, and "quality click" is its own undefined metric. The aggregate claim can be true while specific businesses lose heavily.

#### 3.4 Publisher pain
- Penske reported affiliate revenue down more than a third from peak after AI Overviews launched. Its suit was dismissed on 2026-10-01. 📄 https://pressgazette.co.uk/news/penske-ai-overviews-lawsuit-dismissed-because-no-formal-bargain-struck-with-google/
- **Cloudflare crawl-to-refer ratios (HTML pages crawled per visitor sent back), Jan → Jul 2025:** Google 3.8 → 5.4; OpenAI 1,217 → 1,091; Perplexity 54 → 195; Anthropic 286,930 → 38,065. About 80% of AI-bot crawling is for training. ✅ https://blog.cloudflare.com/crawlers-click-ai-bots-training/

#### 3.5 AI referral traffic: fast growth from a small base
- **Similarweb:** AI platforms sent **770.7M referral visits per month** on average (Jun 2025 to May 2026), **+117.4% YoY**. Every industry tracked at least doubled. Its report says "AI favors large, multi-category platforms over smaller, vertical-specific sites." ✅ https://aisearch.similarweb.com/blog/ai-referral-traffic-by-industry/
- **BrightEdge (2026-09-24):** ChatGPT referrals +101% from Jan to Aug 2026, giving ChatGPT a **95.1% share** of AI referrals. Gemini 2.4%, Perplexity 1.1%, Claude 0.8%. ✅ (press release) https://www.globenewswire.com/news-release/2026/09/24/3368345/0/en/brightedge-data-chatgpt-referral-traffic-more-than-doubles-in-2026-reaching-record-95-1-share-of-ai-traffic.html
- **Share of total traffic is still small:** about **1.08%** across 13,770 enterprise domains (Conductor, May–Sep 2025) vs about **0.1%** across 82,000 sites (Ahrefs). Sample choice explains most of the gap. 📄 https://www.tryanalyze.ai/blog/ai-traffic-research (summarises both)
- **Caveat:** Similarweb and BrightEdge disagree on ChatGPT's share (92.4% vs 95.1%) because they use different panels and definitions. Present growth **direction** confidently and exact shares loosely. Much AI influence produces **no click at all**: the user reads the answer and later searches the brand directly. That influence is invisible in referral data.

---

### 4. The academic origin of "GEO" and follow-up research

#### 4.1 Aggarwal et al., "GEO: Generative Engine Optimization" (KDD 2024, arXiv 2311.09735)
- **Authors:** Pranjal Aggarwal, Vishvak Murahari, Tanmay Rajpurohit, Ashwin Kalyan, Karthik Narasimhan, Ameet Deshpande (Princeton, IIT Delhi, Allen Institute for AI). ✅ https://arxiv.org/abs/2311.09735
- **GEO-bench:** **10,000 queries** from diverse domains, each paired with relevant web sources.
- **Visibility metrics:** *Position-Adjusted Word Count* (how much of the answer comes from your source, weighted by position) and *Subjective Impression* (an LLM-judged measure of relevance, influence and uniqueness).
- **Headline result:** GEO methods can raise visibility "by up to 40%". The best method varies by domain.
- **Nine methods tested** (PAWC / Subjective Impression change vs baseline; ✅ https://arxiv.org/html/2311.09735):

| Method | PAWC | SI |
|---|---|---|
| **Quotation Addition** | **+42.6%** (best) | +23.2% |
| **Statistics Addition** | +32.8% | +23.0% |
| Fluency Optimization | +28.7% | +21.1% |
| **Cite Sources** | +27.7% | +20.7% |
| Authoritative tone | +22.9% | +22.7% |
| Technical Terms | +18.5% | +20.8% |
| Easy-to-Understand | +13.8% | +20.1% |
| Unique Words | +6.2% | +20.2% |
| **Keyword Stuffing** | **−8.8%** (worst) | +4.1% |

- **Small sites benefit most:** Cite Sources raised visibility of the **5th-ranked** site by **+115.1%**, while the top-ranked site lost about 30.3% on average.
- **Real engine:** on **Perplexity.ai**, Quotation Addition gave about +22% PAWC and Statistics Addition about +37% SI.
- **Caveats to state honestly:** this is a lab benchmark. The researchers rewrote one source among about five retrieved candidates and measured how the generator quoted it. **It does not test whether a page gets retrieved in the first place.** Retrieval depends on ranking, crawling and fan-out, which the paper takes as given. It also used 2023-era models.

#### 4.2 Follow-up research (a sceptical counterweight)
- **C-SEO Bench (Puerto et al., NeurIPS 2025 Datasets & Benchmarks, arXiv 2506.11097):** in realistic multi-actor settings, "most current C-SEO methods are largely ineffective or even detrimental", and "traditional SEO remains paramount." ✅ https://arxiv.org/abs/2506.11097 This is the strongest academic warning against GEO tricks.
- **Chen, Wang, Chen & Koudas (Univ. of Toronto), "GEO: How to Dominate AI Search" (arXiv 2509.08919, 2025):** AI search shows a "systematic and overwhelming bias towards **Earned media**" (third-party coverage) over brand-owned and social content. Example from US automotive queries: Google's mix was 39.5% brand / 15.4% social / 45.1% earned; AI engines returned 81.9% earned / 18.1% brand / 0% social. The paper also finds a "big brand bias". ✅ https://arxiv.org/pdf/2509.08919
- **Kumar & Lakkaraju (Harvard), "Manipulating LLMs to Increase Product Visibility" (arXiv 2404.07981):** a hidden "strategic text sequence" on a product page pushed a product to the top of LLM recommendations. This is evidence that adversarial manipulation works in lab settings, and the source of "prompt-injection SEO" fears. ✅ https://arxiv.org/pdf/2404.07981

#### 4.3 Industry studies on source bias and overlap with organic rankings
- **Pew:** Wikipedia, YouTube and Reddit together appear in 15% of AI summaries vs 17% of standard results. .gov sites appear in 6% of summaries vs 2% of standard results. ✅ (Pew link above)
- **Ahrefs, Jul 2025:** **76%** of AI Overview citations ranked in the top 10 for that query. ✅ https://ahrefs.com/blog/search-rankings-ai-citations
- **Ahrefs, Mar 2026:** only **38%** did (863k keywords, 4M citations). Ahrefs offers three possible explanations: better citation detection, fan-out, and the Gemini 3 upgrade. "Covering a topic across related angles and formats appears to carry more weight than holding a single top-10 position." 📄 https://www.searchenginejournal.com/google-ai-overview-citations-from-top-ranking-pages-drop-sharply/568637/ (original: https://ahrefs.com/blog/ai-overview-citations-top-10/)
- BrightEdge reports figures from about 17% to 54% overlap depending on method. 📄 (same SEJ article)
- **Most-cited domains:** aggregator "indexes" put Reddit, Wikipedia, YouTube and LinkedIn at the top across engines. ⚠ These are meta-analyses by marketing firms with inconsistent methods (one says 15 domains get 68% of citations, another says the top 10 get 12%). **Use only the direction:** UGC and encyclopedic sites are over-represented. Not the percentages. e.g. 📄 https://searchengineland.com/ai-search-engines-cite-reddit-youtube-and-linkedin-most-study-473138

---

### 5. Challenges and problems for businesses

1. **Lost traffic and lost attribution.** CTR falls 34–61% on queries with an AI Overview (§3.2), and only 1% of users click a link inside the summary (Pew). The influence is real but often leaves no click, so analytics show a decline even when the brand was mentioned. Evidence: **strong** on direction, **mixed** on size; Google disputes the aggregate picture.
2. **Non-deterministic answers.** SparkToro and Gumshoe ran 2,961 prompts across ChatGPT, Claude and Google AI (Nov–Dec 2025). There was a <1 in 100 chance of getting the same brand list twice and about 1 in 1,000 of the same order. **Aggregate visibility %** across many runs was stable, though. ✅ https://sparktoro.com/blog/new-research-ais-are-highly-inconsistent-when-recommending-brands-or-products-marketers-should-take-care-when-tracking-ai-visibility/ Evidence: **strong** for brand-list prompts, untested for most other query types.
3. **Wrong or outdated information.** EBU/BBC (22 broadcasters, 18 countries, 14 languages, 3,000+ answers, Jun–Jul 2025): **45%** of AI news answers had at least one significant issue, **31%** had sourcing problems and **20%** had accuracy problems. Gemini was worst, at 76%. ✅ https://www.ebu.ch/news/2025/10/ai-s-systemic-distortion-of-news-is-consistent-across-languages-and-territories-international-study-by-public-service-broadcaste · ✅ report PDF https://www.ebu.ch/Report/MIS-BBC/NI_AI_2025.pdf. ⚠ This covers *news*. Systematic data on hallucinated **brand facts** (prices, hours, features) for small businesses is mostly anecdotal or vendor-produced. Evidence: **weak for SMB brand facts specifically.**
4. **Bias toward big brands, earned media and UGC.** See the Toronto paper (earned media 82% vs brand 18%), Similarweb ("AI favors large, multi-category platforms"), and the over-representation of Reddit and Wikipedia. The only counter-evidence is lab-level: the original GEO paper found lower-ranked sites gained most from citations and quotes. Evidence: **moderate.**
5. **Measurement gaps.** Google Search Console merges AI Overview and AI Mode clicks into overall "Web" search data, with no separate AI filter. ✅ https://developers.google.com/search/docs/appearance/ai-features. No vendor shares impression or mention data for chat answers. Third-party trackers sample prompts, so results inherit the non-determinism in (2). Referral counts miss influence that produces no click. (Slice on measurement will go deeper.)
6. **Snake oil and misinformation about GEO.**
   - Google: "Be wary of third-party tools that promise ranking success or claim to use 'internal' Google metrics. No third-party tool has access to our internal ranking or AI systems." It also says no llms.txt, special markup or content chunking is needed. ✅ https://developers.google.com/search/docs/fundamentals/ai-optimization-guide
   - Sullivan and Mueller (Jan 2026): GEO/AEO hires and tools are "helpful, but … not required", and "domain scores" are not something Google uses. 📄 https://www.seroundtable.com/google-hiring-geo-aeo-ai-optimization-tools-40729.html
   - "Good SEO is good GEO." Danny Sullivan, 2025. 📄 https://searchengineland.com/google-danny-sullivan-good-seo-good-geo-461464
   - Academic: C-SEO Bench found most "conversational SEO" tricks ineffective or harmful.
   - Red flags to teach clients: "guaranteed #1 in ChatGPT", any "AI rank position" metric (statistically meaningless per SparkToro), hidden-text or prompt-injection tactics, and llms.txt sold as a must-have.
   - **Note:** Google speaks only for Google. ChatGPT, Perplexity and Claude have published no comparable "just do SEO" guidance, so ranking factors outside Google are **largely unknown**.
7. **Shrinking space for organic results.** AI Overviews auto-expand (Aug 2026), ads appear inside AI Overviews and ChatGPT runs an ads pilot. Paid CTR fell too: −68% per Seer.
8. **Unclear rights and compensation.** Opting out of Google's AI answers effectively means opting out of snippets in Search (Google-Extended does not do it). The EU probe (Dec 2025) targets exactly this. The US suits were dismissed (Oct 2026). Google is piloting payments to a few dozen publishers (Sep 2026).

---

#### What clients need to know (plain language)

- **Search now often answers the question itself.** On Google, ChatGPT and others, people increasingly get a written answer with a few links, and most never click those links. In one study, people clicked a link inside Google's AI summary only 1% of the time.
- **Fewer clicks doesn't mean fewer customers. It means the shop window moved.** Your business can be recommended inside an AI answer and win the customer without a website visit showing up in your analytics.
- **The basics still decide whether you're in the answer.** The AI first *searches* and then *summarises* what it found. If search engines can't find, crawl or trust your pages, the AI can't mention you. Google says plainly that good SEO is the foundation.
- **Being cited beats just ranking.** In one 2025 study, businesses named inside Google's AI Overview got about a third more clicks than those that weren't.
- **What others say about you matters more than what you say about yourself.** AI engines lean heavily on reviews, press, Reddit-style discussions, Wikipedia and YouTube, so reputation outside your website counts.
- **Clear facts, real numbers, quotes and sources help.** The original GEO research found that pages with statistics, quotations and citations got noticeably more visibility. Stuffing keywords made things worse.
- **The answers change every time.** Ask an AI the same question twice and you'll often get a different list. Ignore anyone who quotes you an "AI ranking #1". Look at how *often* you appear across many questions.
- **AI can get your details wrong.** One major study found significant errors in 45% of AI news answers. Keep your own information (website, Google Business Profile, directories) consistent and current, and check what the AIs say about you.
- **Watch out for "guaranteed AI ranking" offers.** Google says no outside tool can see its internal AI systems, and research shows most quick "AI SEO" tricks don't work. Some can hurt you.
- **It's early, but growing fast.** AI-referred visits roughly doubled in a year but are still only about 0.1–1% of most sites' traffic. Build the foundation now, and don't abandon what already works.

---

## Part B — GEO solutions (evidence vs hype) and measurement

Research for mytodo #158. Compiled 2026-10-02. Audience: a solo consultant explaining GEO to small-business clients; series theme "how to measure GEO".

Tags: ✅ primary (engine vendor / the paper itself / the tool's own site) · 📄 secondary (industry study, press, vendor research about the market) · ⚠ unverified (couldn't confirm from a primary page, or single-source claim).

---

### 1. The one-paragraph answer

The engines themselves say the same thing: there is no secret AI file or markup. Google says "There are no additional requirements to appear in AI Overviews or AI Mode, nor other special optimizations necessary" and that no "AI text files" are needed. OpenAI and Perplexity say: let their search crawlers in. So the levers that actually work are (a) be crawlable and indexed, (b) be talked about by other people (reviews, Reddit, YouTube, press, directories), because brand-mention signals correlate far more strongly with AI visibility than backlinks do, and (c) write pages that are useful and easy to quote: sources, numbers, named quotes, clear facts. Measurement is possible, but noisy. AI answers almost never repeat the same list, so you measure **how often** you show up across many repeated runs (a visibility %), not a "rank".

---

### 2. What the engines officially say

#### Google (AI Overviews, AI Mode)
- ✅ **No special optimization.** "There are no additional requirements to appear in AI Overviews or AI Mode, nor other special optimizations necessary." … "You don't need to create new machine readable files, AI text files, or markup to appear in these features." The page was last updated 2025-12-10. https://developers.google.com/search/docs/appearance/ai-features
- ✅ **Controls are the normal Search controls.** robots.txt for Googlebot, plus `nosnippet`, `data-nosnippet`, `max-snippet` and `noindex`. These limit what can be shown in AI features, and they also limit what classic snippets can show. Same page.
- ✅ **Google's dedicated guide (updated 2026-07-10)** says AI features use core ranking systems through RAG and "query fan-out". Pages "must be indexed". It explicitly debunks these hacks:
  - llms.txt: "Google Search itself doesn't use them."
  - chunking: "There's no requirement to break your content into tiny pieces."
  - structured data: "Structured data isn't required for generative AI search, and there's no special schema.org markup you need to add." It is still recommended for rich results.
  - fake mentions: "Seeking inauthentic 'mentions' across the web isn't as helpful as it might seem."
  - On the positive side it says: "Using products like Merchant Center and Google Business Profiles can help your products and services to be visible in both AI responses and other Google Search results". It also recommends high-quality images and video, and unique first-hand content: "Don't just recycle what others on the internet have already said."
  https://developers.google.com/search/docs/fundamentals/ai-optimization-guide
- ✅ **Google-Extended does NOT control AI Overviews.** "Google-Extended does not impact a site's inclusion in Google Search nor is it used as a ranking signal in Google Search." It governs Gemini model training and grounding in Gemini Apps and Vertex AI. To stay out of AI Overviews you would have to use Search controls (nosnippet/noindex), which also hurt classic Search. https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers

#### OpenAI (ChatGPT search)
- ✅ Three agents. **OAI-SearchBot** "is used to surface websites in search results in ChatGPT's search features". **GPTBot** crawls for model training. **ChatGPT-User** does user-triggered fetches. "To help ensure your site appears in search results, we recommend allowing OAI-SearchBot in your site's robots.txt file." This means you can block GPTBot (training) and still allow OAI-SearchBot (visibility). https://developers.openai.com/api/docs/bots
- ✅ ChatGPT appends `utm_source=chatgpt.com` to referral links, and publishers who allow OAI-SearchBot can track that traffic in analytics. This comes from OpenAI's Publishers & Developers FAQ. Note: our fetcher got a 403 on that page, so this was confirmed via the help-center search index. https://help.openai.com/en/articles/12627856-publishers-and-developers-faq

#### Perplexity
- ✅ **PerplexityBot** is "designed to surface and link websites in search results on Perplexity. It is not used to crawl content for AI foundation models." Perplexity recommends allowing it. **Perplexity-User** handles user-triggered fetches and "generally ignores robots.txt rules." https://docs.perplexity.ai/guides/bots

#### Microsoft (Copilot / Bing)
- ✅ Copilot and Bing AI summaries are grounded in Bing. Bing Webmaster Tools launched an **AI Performance** report as a public preview on 2026-02-10. It shows total citations, cited pages, grounding queries and page-level citation trends across Copilot, Bing AI summaries and partner integrations. https://blogs.bing.com/webmaster/February-2026/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview
- 📄 A June 2026 expansion added Intents, Topics, Citation Share and Compare. It reports citations, not clicks. https://www.searchinfluence.com/blog/bing-ai-performance-report-copilot-citations/

---

### 3. What the research says moves visibility

#### Content traits: the GEO paper (Aggarwal et al., KDD 2024)
- ✅ The paper says "GEO can boost visibility by up to 40% in generative engine responses." https://arxiv.org/abs/2311.09735
- ✅ The best methods were **Quotation Addition** (about +41% position-adjusted word count, +28% subjective impression), **Statistics Addition** and **Cite Sources** (roughly +30–40%), and Fluency Optimization (+15–30%). **Keyword stuffing** gave "little to no improvement". Lower-ranked sites gained most: Cite Sources gave "115.1% increase in visibility for websites ranked fifth in SERP." https://arxiv.org/html/2311.09735v3
- **Caveat for clients:** most tests ran on a simulated engine (GPT-3.5 summarising the top-5 Google results). On real Perplexity the gains were smaller but still positive (Quotation +22%, Statistics +37% subjective impression). The paper measures visibility *inside an answer once a page is retrieved*. It does not show that a page gets retrieved in the first place.

#### Follow-ups
- ✅ Chen et al. 2025, "GEO: How to Dominate AI Search", found that AI search shows a "systematic and overwhelming bias towards Earned media" (third-party sources) over brand-owned and social content, plus a "big brand bias" against niche players. https://arxiv.org/abs/2509.08919
- ✅ Zhang et al. (Apr 2026) studied 602 prompts and more than 21k citations. Being *cited* and being *absorbed* (actually used in the answer) are different things. The pages that get absorbed are long, well structured and contain extractable definitions and numbers. Perplexity and Google cite more sources, while ChatGPT cites fewer but each citation weighs more. https://arxiv.org/abs/2604.25707

#### Brand mentions and entities
- 📄 Ahrefs studied 75k brands (2025-12-12). Correlations with AI visibility were: YouTube mentions about 0.737, branded web mentions 0.66–0.71, backlinks and Domain Rating only about 0.2–0.4, page count about 0.19. ChatGPT is the least biased toward big brands, so it may be the best entry point for small brands. **Correlation, not causation:** famous brands have both. https://ahrefs.com/blog/ai-brand-visibility-correlations/
- 📄 Peec AI analysed 30M cited sources (US, published 2026-09-29). Reddit, YouTube, LinkedIn, Wikipedia and Forbes are the top cited domains, and Reddit and YouTube are top sources on all five engines. Google's AI surfaces lean toward social and review sites. https://peec.ai/blog/top-domains-cited-by-ai-search-analysis-based-on-30m-sources
- 📄 Freshness: Ahrefs analysed 17M citations. AI assistants cite URLs about 25.7% fresher than organic results, and ChatGPT shows the strongest preference. AI Overviews behave almost like normal Search. https://ahrefs.com/blog/do-ai-assistants-prefer-to-cite-fresh-content
- ⚠ Wikipedia/Wikidata and consistent NAP (name/address/phone) for local businesses are widely recommended. Our evidence is indirect: Wikipedia ranks among the top cited domains (above), and Google names Business Profile explicitly. We found no engine statement that says "a Wikidata entry gets you cited". Most small businesses are not notable enough for Wikipedia, and attempting one can backfire.

---

### 4. Evidence vs hype table

| Tactic | Verdict | Evidence |
|---|---|---|
| Be indexed and crawlable (Googlebot, Bingbot) | ✅ **Works / prerequisite** | Google: pages "must be indexed" ([guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)). Copilot is grounded in Bing ([Bing](https://blogs.bing.com/webmaster/February-2026/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview)) |
| Allow OAI-SearchBot and PerplexityBot in robots.txt | ✅ **Works / prerequisite** | [OpenAI](https://developers.openai.com/api/docs/bots), [Perplexity](https://docs.perplexity.ai/guides/bots) |
| Blocking GPTBot / Google-Extended to "protect" content | Neutral for visibility | These control training/Gemini, not ChatGPT search or AI Overviews ([Google](https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers)) |
| Cite sources, add statistics, add expert quotes | ✅ **Evidence (lab)** | GEO paper +30–41% in simulation, smaller on Perplexity ([arXiv](https://arxiv.org/html/2311.09735v3)) |
| Earned mentions: reviews, press, Reddit, YouTube, directories | 📄 **Strong correlation** | Ahrefs 0.66–0.74 correlations, Chen et al. earned-media bias, Peec top domains |
| Google Business Profile / Merchant Center (local, ecommerce) | ✅ **Recommended by Google** | [guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) |
| Fresh, updated content | 📄 **Moderate** (more for ChatGPT than AIO) | [Ahrefs freshness](https://ahrefs.com/blog/do-ai-assistants-prefer-to-cite-fresh-content) |
| Unique first-hand content, images/video | ✅ **Google's stated advice** | [guide](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) |
| Structured data / schema | Useful for rich results, **not required** for AI | Google: "no special schema.org markup you need to add" |
| **llms.txt** | ❌ **HYPE (unproven)** | Google: "Google Search itself doesn't use them". Mueller (2025-06-17): "no AI system currently uses llms.txt" ([SER](https://www.seroundtable.com/google-ai-llms-txt-39607.html)). No major engine confirms using it |
| "Chunk" content into tiny pieces for AI | ❌ **HYPE** per Google | "no requirement to break your content into tiny pieces" |
| Keyword stuffing | ❌ **Doesn't work** | GEO paper: "little to no improvement" |
| Buying or faking mentions, AI-spam Reddit posts | ❌ **Risky / ineffective** | Google: inauthentic mentions "isn't as helpful as it might seem" |
| "We guarantee #1 rank in ChatGPT" | ❌ **HYPE** | Lists repeat in under 1% of runs, so "any tool that gives a 'ranking position in AI' is full of baloney" ([SparkToro](https://sparktoro.com/blog/new-research-ais-are-highly-inconsistent-when-recommending-brands-or-products-marketers-should-take-care-when-tracking-ai-visibility/)) |
| Special "AI version" of the site (e.g. Scrunch AXP) | ⚠ **Unproven** | Vendor feature ([Scrunch](https://scrunch.com/pricing)). Google says no special formatting is needed |

---

### 5. Measurement: what can and cannot be measured

#### Why it's hard (the core teaching point)
- 📄 **Non-determinism.** SparkToro and Gumshoe (2026-01-28) had 600 volunteers run 12 prompts 2,961 times. ChatGPT and AI Overviews returned the same brand list under 1% of the time, and in the same order about 1 in 1,000. The recommended metric is **visibility % across many runs**, not position. https://sparktoro.com/blog/new-research-ais-are-highly-inconsistent-when-recommending-brands-or-products-marketers-should-take-care-when-tracking-ai-visibility/
- ✅ **How many runs?** Schulte et al. (arXiv, 2026-04-08) tested ChatGPT, Gemini, AI Mode and Perplexity:
  - Cited sources overlap only 34–42% between consecutive days. Brand mentions are steadier at 45–59%.
  - Same-day variation is almost as big as day-to-day variation.
  - About **7–8 runs per prompt** are needed for a per-brand detection standard error under 0.10.
  - Use **rolling aggregation over 2–4 weeks**. A 21-day window gave SE 0.053.
  https://arxiv.org/html/2604.07585
- ✅ Being cited is not the same as being used in the answer ("citation selection vs absorption"). https://arxiv.org/abs/2604.25707

#### What you CAN measure (free)

| Source | What it gives | Limits |
|---|---|---|
| **Manual prompt panel** (you typing prompts) | Mention rate, citation rate, recommended-first, sentiment, fact accuracy, competitors named | Noisy, labour-heavy, and logged-out may differ from logged-in |
| **Google Search Console, Generative AI performance report** (launched 2026-06-03, all sites since 2026-08-31) | **Impressions** of your links in AI Overviews and AI Mode, by page, country, device and date ([blog](https://developers.google.com/search/blog/2026/06/gen-ai-performance-reports), [help](https://support.google.com/webmasters/answer/16984139?hl=en)) | Impressions only, no clicks or queries mentioned. Two links in one feature count as one impression. Small sites need "sufficient impressions". AI data also remains inside the normal "Web" totals ([ai-features](https://developers.google.com/search/docs/appearance/ai-features)) |
| **Bing Webmaster Tools, AI Performance** | Citation counts, cited pages and **grounding queries** for Copilot and Bing AI | Citations only, no clicks. Public preview |
| **GA4 "AI Assistant" default channel** (added May 2026) | Sessions from ChatGPT, Gemini, Deepseek, Copilot and Grok, auto-labelled medium `ai-assistant` ([GA4 help](https://support.google.com/analytics/answer/9756891?hl=en)) | **Excludes AI Overviews and AI Mode**, which show up as Google organic. 📄 Perplexity reportedly not covered, and some AI visits arrive as Direct ([Clique](https://cliquestudios.com/university/resources/ga4-ai-assistant-channel)). Fix: a custom channel group with a regex on referrers such as `perplexity\.ai`, `chatgpt\.com`, `gemini\.google\.com`, `copilot\.microsoft\.com`, `claude\.ai` |
| **`utm_source=chatgpt.com`** | Separates ChatGPT clicks even when the referrer is lost | ChatGPT only |
| **Server / CDN logs** | Hits from OAI-SearchBot, ChatGPT-User, PerplexityBot, Perplexity-User, Bingbot and Googlebot. These show whether you are reachable, and user-fetcher hits show real-time use in answers | Needs log access (Cloudflare and most hosts provide it). Crawls ≠ citations. Verify bot IPs because user agents can be spoofed |

#### What you CANNOT measure (be honest with clients)
- Clicks from Google AI Overviews and AI Mode as a separate number. 📄 These arrive as google.com organic (AI Mode reportedly uses noreferrer in some cases). https://searchengineland.com/googles-ai-mode-traffic-untrackable-455883
- The real prompts people type into ChatGPT. Nobody has this. "Prompt volume" figures from tools are modelled estimates.
- Answers seen by people who never click (zero-click influence). Watch branded search and "how did you hear about us" as proxies.
- A stable "rank". It does not exist (SparkToro).

#### Pitfalls
- **Personalization:** ChatGPT memory and history change answers. Use a logged-out session or **Temporary Chat** (✅ https://help.openai.com/en/articles/8914046-temporary-chat-in-chatgpt). Google signed-in state also matters, so use an incognito window.
- **Location:** local intent ("near me", "in Tehran", "in Berlin") depends on IP and set location. Keep the location fixed and record it.
- **Model / version drift:** engines swap models silently. Log the date and model label shown in the UI. Treat a big jump in one month with suspicion until it repeats.
- **Sample size:** follow Schulte et al.: at least 7 runs per prompt, aggregated over 2–4 weeks. Fewer than about 5 runs means a single lucky answer can swing your % by 20 points.
- **Ads:** ChatGPT now carries ads (✅ https://help.openai.com/en/articles/20001207-ads-in-chatgpt-the-basics). Don't count sponsored placements as organic mentions.
- **Prompt wording:** small paraphrases change results (Chen et al.). Fix the wording and add paraphrases deliberately instead of improvising.

---

### 6. Tools landscape (checked on vendor sites, 2026-10-02)

| Tool | What it measures | Engines | Price tier (own site) |
|---|---|---|---|
| **Google Search Console, Gen AI report** | AI Overviews / AI Mode impressions per page | Google | **Free** ✅ |
| **Bing Webmaster Tools, AI Performance** | Citations, grounding queries | Copilot, Bing | **Free** ✅ |
| **GA4 AI Assistant channel** | AI referral sessions | ChatGPT, Gemini, Copilot, etc. | **Free** ✅ |
| **Ahrefs free AI Overviews tracker** | One-off snapshot: AIO mention count, top topics, cited domains and pages. No signup | AI Overviews | **Free** (limited) ✅ https://ahrefs.com/ai-overviews-tracker |
| **Ahrefs Brand Radar** | Mentions and citations across a large prompt database, custom prompts | ChatGPT, AIO, AI Mode, Gemini, Perplexity, Copilot (per tier) | €179/mo (pick platforms) to €654/mo (all) ✅ same URL |
| **Otterly.AI** | Prompt tracking, brand reports, citations | ChatGPT, AIO, Perplexity, Copilot (+ add-ons: Claude, AI Mode, Gemini) | **$29/mo Lite (15 prompts)**, $189 (100), $489 (400). Free trial ✅ https://otterly.ai/pricing |
| **Semrush (SEO + AI Search plans)** | AI visibility, prompt tracking, AI-ready site audit | Google, ChatGPT, Perplexity, Gemini | From about $165/mo annual (50 prompts) ✅ https://www.semrush.com/prices/ (📄 a $99/mo standalone toolkit was reported earlier in 2026; we didn't see it on the current page) |
| **Peec AI** | Visibility, position, sentiment, sources, competitor gaps | ChatGPT, Perplexity, Gemini (+ more on higher tiers) | Starter/Pro/Advanced/Enterprise. Prices not rendered to our fetcher ⚠ https://peec.ai/pricing |
| **Scrunch** | Prompts, citations, personas, page audits, "Agent Experience Platform" | ChatGPT, Claude, Gemini, Perplexity, AI Mode, AIO, Meta | $250–300/mo Starter, $417–500 Growth ✅ https://scrunch.com/pricing |
| **Profound** | Daily prompt tracking, agent analytics (crawler logs), "AI Marketer" | Up to 9 engines incl. ChatGPT, Perplexity, Gemini, Copilot, Claude, DeepSeek, AIO | Free 7-day trial, then **Enterprise (custom)** ✅ https://www.tryprofound.com/pricing |
| **BrightEdge AI Catalyst** | Brand presence and sentiment in AI answers within an enterprise SEO suite | AIO, ChatGPT, Perplexity | **Enterprise**, no public price ✅ https://www.brightedge.com/ai-catalyst |

**Budget note:** the owner can't pay now. GSC, Bing WMT, GA4, server logs and Ahrefs' free AIO snapshot cost nothing. Everything else does the same job as a manual prompt panel, just automated. Otterly Lite ($29, 15 prompts) is the cheapest paid step if a client wants automation later.

---

#### The free GEO measurement framework

A monthly routine a small business (or the consultant for them) can run with a spreadsheet and about 2–3 hours a month.

**Step 0: one-time setup (about 1 hour)**
1. Check robots.txt: allow Googlebot, Bingbot, OAI-SearchBot and PerplexityBot. Blocking GPTBot or Google-Extended is a separate, optional choice about training.
2. Verify the site in **Google Search Console** and **Bing Webmaster Tools**. Turn on the GSC Generative AI report and Bing AI Performance.
3. In **GA4**, confirm the AI Assistant channel shows up. Add a custom channel group "AI (all)" with a referrer regex: `chatgpt\.com|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com|claude\.ai|deepseek|grok`.
4. Write down a **fact sheet**: the canonical name, services, prices, location, hours and founder. You will score AI answers for accuracy against it.

**Step 1: design the prompt set (once, then freeze it)**
- 15–20 prompts in 4 buckets:
  - **Category / discovery**, 6–8 prompts, e.g. "best family dentist in [city]" or "who can build a Shopify store for a small bakery".
  - **Problem / how-to**, 4–5 prompts, e.g. "how do I fix X".
  - **Comparison**, 2–3 prompts, e.g. "[you] vs [competitor]" or "alternatives to [competitor]".
  - **Brand facts**, 2–3 prompts, e.g. "what does [brand] charge", "is [brand] reliable", "where is [brand] located".
- Write them the way a customer would, in the customers' language(s). Freeze the wording, give each prompt an ID, and only add new prompts as new IDs.
- List 3–5 named competitors to track alongside you.

**Step 2: run protocol (monthly, in the same week each month)**
- Engines: ChatGPT (logged out or Temporary Chat), Perplexity (logged out), Google (incognito; capture the AI Overview and also try AI Mode), and Gemini or Copilot if the audience uses them.
- **Runs:** 3 runs per prompt per engine in one session, plus 2 more on another day that week, for **5 runs per month**. Your rolling 2-month view then has 10 runs, which roughly meets the at-least-7-runs guidance (Schulte et al. 2026).
- Keep the device, browser, location and language fixed, and record them.
- Save every answer. Pasting the text and source URLs into the sheet is enough; screenshots are optional.

**Step 3: scoring sheet columns (one row per run)**
`date | engine | model label shown | logged-in? | location | prompt_id | bucket | run_no | brand_mentioned (0/1) | brand_cited_link (0/1) | which_url_cited | position_in_list (1..n or blank) | recommended_first (0/1) | sentiment (-1/0/+1) | facts_correct (0/1/NA) | error_note | competitors_mentioned (comma list) | sources_cited (domains)`

**Step 4: monthly metrics (sheet formulas)**
- **Mention rate (share of answers)** = runs where you are mentioned ÷ total runs. This is the headline number.
- **Citation rate** = runs linking to your site ÷ total runs.
- **Share of voice** = your mentions ÷ (your mentions + all tracked competitors' mentions).
- **Top-pick rate** = recommended_first ÷ runs where you are mentioned. Read it only as a rate across many runs, never as a "rank".
- **Accuracy rate** = correct-fact runs ÷ fact-prompt runs. Every error goes on a fix list.
- **Sentiment** = average of the −1/0/+1 scores.
- **Source map** = the most frequent `sources_cited` domains. This is your outreach list: the review sites, Reddit threads, directories and press the engines trust in your niche.

Add the free platform numbers to the same sheet:
- GSC Gen AI impressions (month total and top pages)
- Bing AI citations and grounding queries
- GA4 AI-channel sessions and conversions
- branded-search clicks in GSC
- OAI-SearchBot / PerplexityBot / ChatGPT-User hits from logs, where available

**Step 5: track change over time**
- Chart each metric **per engine** as a 3-month rolling average. Single months are noise.
- Call something a change only if it moves more than about 15 points and stays there for 2 consecutive months. With about 10 runs per cell, smaller moves are inside the error bars.
- Keep a **change log** of what you did and when (new reviews push, Reddit answer, updated pricing page, new stats added to a guide) so you can link actions to movements later.
- Each quarter, review the prompt set. Retire nothing; add new IDs only.

**Step 6: act on it (the loop)**
- If a fact is wrong, fix the source page plus your Business Profile and directories so they say the same thing.
- If you are absent but competitors are present, look at *their* cited sources and aim to be on those pages (reviews, lists, Reddit threads, YouTube).
- If you are mentioned but not linked, improve the page that should be cited: add sources, statistics, quotes and clear definitions (GEO paper).
- If GSC AI impressions rise but GA4 clicks don't, that's normal. Report impressions honestly as visibility, not traffic.

---

## Part C — Series design and high-value content principles (for "GEO from zero")

Research for issue #158. Retrieved 2026-10-02.
Tags: ✅ primary (platform/Google/paper) · 📄 secondary (press, vendor blogs; practice, not fact) · ⚠ unverified / speculation.

### 1. Series design: sequencing, episode anatomy, platform series features

#### 1.1 Sequencing an educational arc

- **No platform publishes a "correct" educational arc.** Arcs like *awareness → concept → hands-on → system → action* or *problem → agitation → solution (PAS)* come from copywriting and course-design practice, not platform evidence. Treat them as craft conventions. 📄 (practice)
- **What the platforms do say is that consistency is what makes a "series".** YouTube defines a show as "a collection of high-quality episodes with a clear connection across episodes". It asks for a "Consistent story or topic" and a "Consistent look or feel: Use the same intro, same style of thumbnails, and same video format". ✅ https://support.google.com/youtube/answer/16590581?hl=en
- **Serial vs non-serial is an explicit YouTube choice.** *Serial* shows list episodes oldest to newest, for sequential viewing. *Non-serial* episodes are watchable in any order and list newest first. ✅ same URL. "GEO from zero" is a **serial** arc, so mark it serial.
- **Practical recommendation (synthesis).** Each episode should build on the previous one *and* make sense alone, because most viewers arrive mid-series from recommendations. That follows from the non-serial default above and from Instagram's staged distribution to non-followers (see §1.3). Put a 1-line recap at the start, add "Part N/6" in the title, and make the takeaway self-contained. 📄 (synthesis)

#### 1.2 Episode anatomy: hook, single takeaway, open loop

- **Hook.** Instagram distributes eligible content "to small audiences first, then expands to wider groups based on engagement". 📄 TechCrunch reporting Instagram's April 2024 ranking change: https://techcrunch.com/2024/04/30/instagram-is-updating-its-ranking-systems-to-surface-more-content-from-smaller-original-creators. So the first second or slide decides whether the piece gets a second audience. Vendor guidance ("If the first frame doesn't earn attention, the rest of the carousel doesn't get seen") is 📄 practice: https://sproutsocial.com/insights/instagram-carousel/
- **Single takeaway.** Google asks whether, "After reading your content, will someone leave feeling they've learned enough about a topic to help achieve their goal?" ✅ https://developers.google.com/search/docs/fundamentals/creating-helpful-content. Its May 2025 AI-search post tells creators to answer the specific, longer questions users now ask. ✅ https://developers.google.com/search/blog/2025/05/succeeding-in-ai-search. "One idea per piece" itself is 📄 practice ("Give each slide a single role", Sprout Social, URL above).
- **Open loop ("next episode: …").** The usual justification is the *Zeigarnik effect*, the idea that unfinished tasks are remembered better. **That justification is weak.** A 2025 meta-analysis of 37 studies found **no memory advantage** for interrupted tasks (ratio ≈ 0.99). It did find a reliable tendency to *resume* them (the **Ovsiankina effect**, ≈ 67% resumption). ✅ https://www.nature.com/articles/s41599-025-05000-w. Implication: an open loop works as a "**come back and finish this**" prompt, not as a memory trick. Close it in the next episode and link it explicitly.
- **Consistent naming.** YouTube asks for the same intro, thumbnail style and format (✅ shows URL above). Use one series name in all places ("GEO from zero — Part 3/6: …"). For AI engines, the same naming discipline helps entity consistency (§3). ⚠ That link to AI citation is an inference, not tested.

#### 1.3 Platform series containers (what exists today)

| Platform | Container | Key facts | Source |
|---|---|---|---|
| YouTube | **Shows** (seasons/episodes; serial or non-serial) | Can be built from playlists. Shorts-only shows are allowed: "the playlist must only contain Shorts… maximum duration of 180 seconds". Shows "may be eligible to appear in search as well as under 'Recommended shows' and 'Continue watching'". Shorts series get a "watch series" button. | ✅ https://support.google.com/youtube/answer/16590581?hl=en |
| YouTube | **Series playlists** (older mechanism) | Official set of videos to be viewed together, "featured and recommended when someone is viewing a video in the series". A video can be in only one series playlist. Requires a verified account. | ✅ https://support.google.com/youtube/answer/6084043?hl=en |
| YouTube | **Related video on a Short** | Lets a Short link to your long-form video, live stream or another Short in the Shorts player. Needs advanced-feature access. | ✅ https://support.google.com/youtube/answer/14075157?hl=en |
| YouTube | End screens / cards | Can point to a playlist. Not available on Shorts. | 📄 https://chapter-generator.com/blog/youtube-end-screens-and-cards-guide (confirm against YouTube Help before publishing) |
| Instagram | **Story Highlights** | Stories saved to the profile below the bio, named, with a cover image. They stay until you remove them. | ✅ https://help.instagram.com/813938898787367 · ✅ https://about.instagram.com/blog/announcements/introducing-stories-highlights-and-stories-archive |
| Instagram | **Guides: retired** | Removed 15 Dec 2023 and converted to private Collections. **Do not plan around Guides.** | 📄 https://www.socialmediatoday.com/news/instagrams-retiring-guides-posting-option-next-month/699984/ |
| Instagram | **Carousels up to 20 frames** | Mosseri: "you can now add up to 20 pics or videos to a carousel" (Aug 2024). | ✅ https://www.threads.com/@mosseri/post/C-c-E5FppV_?hl=en |
| Instagram | **Originality ranking** | Original content replaces reposts in recommendations. Aggregator accounts are dropped from recommendations. | 📄 TechCrunch (URL above). Instagram announced this on Mosseri's account; no standalone help page was found ⚠ |
| LinkedIn | **Newsletters** | "All LinkedIn members have access to create a newsletter". Subscribers are "notified about each article that is published in that newsletter". New followers automatically get an invitation to subscribe. | ✅ https://www.linkedin.com/help/linkedin/answer/a517914 |
| Telegram / Medium | Pinned index post · Medium series/lists | Not researched in this slice. Use a pinned "series index" post as the hub. | ⚠ |

#### 1.4 Cadence

- **Primary sources don't state an optimal posting frequency.** YouTube's guidance is *consistency* of topic, look and format (✅ shows URL), not a schedule. Any "post 3× per week" rule is 📄 practice.
- **Recommendation.** Pick a cadence you can sustain for all 6 episodes before launch, for example 1 episode per week across all platforms. Batch-produce at least 3 episodes first so the open loops can be honoured on time. 📄 (synthesis)

#### 1.5 Pillar / hub-and-spoke / cluster models

- **Topic cluster model (HubSpot, Mimi An et al., 2017; page updated 2026).** It works like this: "Topic clusters organize a group of related content pieces (cluster pages) around one central pillar page. The pillar page covers a broad subject at a high level, and the surrounding cluster pages each address a specific subtopic." Internal links run cluster → pillar and back. ✅ (originator's own explanation) https://blog.hubspot.com/marketing/topic-clusters-seo. HubSpot's ranking gains are self-reported. 📄
- **COPE — Create Once, Publish Everywhere (NPR, Daniel Jacobson, 2009).** The principles: separate content from display, keep content modular, keep content portable. This is the engineering origin of "one core asset → many formats". ✅ https://www.programmableweb.com/news/cope-create-once-publish-everywhere/2009/10/13
- **Google's AI-search post recommends multimodal content** (images and video alongside text). ✅ https://developers.google.com/search/blog/2025/05/succeeding-in-ai-search
- **Applied to GEO from zero.**
  - **Pillar (hub):** one long-form canonical page (blog or Medium) titled "GEO from zero: the complete guide". It contains definitions, the 6 parts, and an FAQ.
  - **Spokes:** each episode in each format (reel/Short, carousel, LinkedIn newsletter issue, Telegram post). Every spoke links back to the hub.
  - **Indexes:** the YouTube show, the Instagram Highlight "GEO 0→6", and a pinned Telegram post.

### 2. High-value content principles

#### 2.1 Google: helpful, reliable, people-first content ✅

Source: https://developers.google.com/search/docs/fundamentals/creating-helpful-content (updated 2025-12-10). Selected self-assessment questions, quoted:

- "Does the content provide original information, reporting, research, or analysis?"
- "Does the content provide a substantial, complete, or comprehensive description of the topic?"
- "Does the content provide insightful analysis or interesting information that is beyond the obvious?"
- If the content draws on other sources, does it avoid "simply copying or rewriting those sources", and does it add value instead?
- Do headings stay "descriptive, helpful" rather than "exaggerating or being shocking"?
- "Does the content present information in a way that makes you want to trust it?"
- "If someone researched the site producing the content, would they come away with an impression that it is well-trusted…?"
- Is the content written by an "expert or enthusiast who demonstrably knows the topic well"? Is it free of "easily-verified factual errors"?
- People-first questions: Does the content "clearly demonstrate first-hand expertise and a depth of knowledge"? Will someone, "after reading your content… leave feeling they've learned enough about a topic"?
- **Who / How / Why.** *Who* means a self-evident author, with a byline and background. *How* means explaining the process and being transparent "if automation… AI-generation was used". *Why* means the content should exist "primarily to help people". The *How* point matters for an AI-automated creator: disclose the pipeline.

#### 2.2 E-E-A-T ✅

- E-E-A-T stands for **Experience, Expertise, Authoritativeness, Trust**. "Trust is most important." ✅ (same helpful-content page)
- Experience was added in Dec 2022. It means first-hand use: having actually used the product, visited the place, or communicated what a person experienced. Rater guidelines "don't directly influence ranking" but help self-assessment. ✅ https://developers.google.com/search/blog/2022/12/google-raters-guidelines-e-e-a-t
- The full Search Quality Rater Guidelines PDF is the long-form source; the latest version found is Sept 2025. ✅ https://guidelines.raterhub.com/searchqualityevaluatorguidelines.pdf (version and date from search snippets ⚠, not opened)

#### 2.3 Information gain / originality

- **Primary:** Google asks for "original information, reporting, research, or analysis" (✅ above) and for "unique, non-commodity content" in AI search (✅ May 2025 post). Instagram ranks original content over reposts (📄 TechCrunch).
- **"Information gain" as a ranking *score*** usually traces to Google's patent "Contextual estimation of link information gain". A patent does not prove it is used in ranking. ⚠ speculation. Use the *concept* (say something the top results don't), not the claim that it is a ranking factor.

#### 2.4 Showing proof (practice drawn from E-E-A-T "Experience")

These items put the ✅ "first-hand expertise" and "Who/How" questions into practice. The specific forms are 📄 practice:

- **Screenshots** of your own dashboards: Search Console, GA4 AI-referral segment, an AI answer citing a client.
- **Your own numbers:** a small, dated experiment ("I asked 5 engines 20 prompts on 1 Oct 2026").
- **Process reveal:** show the prompt list, the tracking sheet, the before/after page.
- **Dated and versioned claims.** AI answers are non-deterministic, so always show a date.

#### 2.5 One core asset → many formats

COPE (✅ NPR, above) plus Google's multimodal advice (✅) support one well-researched master script/page per episode. Derivatives are cut from it: a 45–90 s reel/Short, a carousel of 8–12 frames (≤20 allowed ✅), a LinkedIn newsletter issue, a Telegram post and a section of the hub page. Instagram's originality policy (📄) means **you** should post the native version on each platform rather than cross-posting another account's content.

### 3. What makes content citable by AI engines (bridge to GEO)

#### 3.1 Evidence: the GEO paper (Aggarwal et al., KDD 2024) ✅

https://arxiv.org/abs/2311.09735 · results from https://arxiv.org/html/2311.09735v3

- The paper tested 9 methods on GEO-bench: Authoritative, Statistics Addition, Keyword Stuffing, Cite Sources, Quotation Addition, Easy-to-Understand, Fluency Optimization, Unique Words and Technical Terms. Headline: "GEO can boost visibility by up to 40%".
- Best on Position-Adjusted Word Count:

  | Method | Score | Note |
  |---|---|---|
  | Baseline | 19.5 | — |
  | **Quotation Addition** | 27.8 | ~41% relative gain |
  | **Statistics Addition** | 25.9 | — |
  | Fluency Optimization | 25.1 | — |
  | **Cite Sources** | 24.9 | — |
  | **Keyword stuffing** | 17.8 | **below baseline** |

- The effects are **domain-dependent**: "the efficacy of these strategies varies across domains". Cite Sources helped most for Statement/Facts/Law & Gov. Statistics Addition helped most for Law & Gov/Debate/Opinion. Quotation Addition helped most for People & Society/Explanation/History.
- **Lower-ranked sources gain most.** Cite Sources gave +115.1% for rank-5 sites and −30.3% for rank-1 sites. This is the "small creator can compete" message.
- On **Perplexity.ai**: Quotation Addition gave ~22% gain; Statistics Addition gave ~37% on subjective impression.
- **Caveats** ⚠: the main results are on a research setup (GPT-3.5-era generative engine plus a fixed source set), and the methods rewrite *source* text. Production engines in 2026 differ and change often. Treat the paper as directional evidence, not a guarantee.

#### 3.2 Google's own position ✅

- "There are no additional requirements to appear in AI Overviews or AI Mode, nor other special optimizations necessary." Also: "You don't need to create new machine readable files, AI text files, or markup". This is relevant to llms.txt hype. ✅ https://developers.google.com/search/docs/appearance/ai-features
- AI features use "query fan-out", which means "issuing multiple related searches across subtopics and data sources". **This favours content that covers sub-questions clearly**, which is an argument for FAQ-style sections and the cluster model. ✅ same URL. The FAQ inference is ⚠ (reasonable, not tested by Google).
- AI-feature traffic is counted inside Search Console's Performance report, "Web" search type, and is not broken out separately. ✅ same URL
- Structured data should match visible content. Google also recommends multimodal content and page experience. ✅ https://developers.google.com/search/blog/2025/05/succeeding-in-ai-search

#### 3.3 Checklist for citable content

| Technique | Evidence level |
|---|---|
| Statistics with a named source and a date | ✅ GEO paper (Statistics Addition, Cite Sources) |
| Quotable lines / expert quotations | ✅ GEO paper (Quotation Addition) |
| Fluent, easy-to-read prose | ✅ GEO paper (Fluency); Easy-to-Understand also tested |
| Original data / first-hand experiments | ✅ Google ("original information… research"; "non-commodity") |
| Clear one-sentence definitions at the top ("GEO is …") | ⚠ practice; consistent with the GEO paper's Explanation domain results, but not directly tested |
| FAQ / sub-question headings | ⚠ inferred from query fan-out ✅. FAQ rich results are a separate, restricted feature, so don't promise them |
| Consistent entity naming (your name, series name, brand) across platforms | ⚠ practice / speculation; no primary test found |
| Keyword stuffing | ❌ evidenced to hurt (GEO paper) |
| llms.txt / special AI files | ❌ Google says they are not needed for its AI features (✅). Effect on other engines unproven ⚠ |

### 4. Bilingual (EN + FA) considerations

- **Same arc, localized examples.** Keep the 6-part structure, numbering, series name and visual identity identical in both languages; that matches YouTube's consistency guidance ✅. Swap the *examples* for local ones: Persian businesses, Persian-language queries, and engines Iranian users can actually reach. 📄 synthesis
- **Separate native posts per language rather than mixed captions.** This keeps each piece "original" for its audience under Instagram's originality policy 📄, and keeps the takeaway single. 📄 practice
- **Access restrictions are a real constraint for the FA audience.**
  - OpenAI's API country list does **not** include Iran: "Accessing or offering access to our services outside of the countries and territories listed below may result in your account being blocked or suspended." ✅ https://developers.openai.com/api/docs/supported-countries
  - Anthropic's supported-countries list does **not** include Iran. ✅ https://www.anthropic.com/supported-countries
  - **Implication:** in FA episodes, don't build exercises around paid API signups. Use free web UIs where available, publicly visible checks (searching your own brand in an engine), and spreadsheets. Never instruct viewers to circumvent provider terms. Instagram itself is filtered in Iran (since 2022) and audiences use VPNs ⚠ (widely reported; not verified here). Telegram reach is likewise affected ⚠.
- **Search-behaviour data for Persian-language AI usage was not found** in primary sources ⚠. Gather it as original data: run a small poll in Telegram/Instagram. That is itself "information gain" content.
- **RTL design.** Carousels need mirrored layouts, and English technical terms (GEO, AI Overviews, llms.txt) should be kept in Latin script inside Persian text, for consistent entity naming. 📄 practice

### 5. CTA / lead-magnet ladder (practice, 📄)

No primary source prescribes a CTA ladder. The principle comes from Google's "Why" test ✅: content should exist primarily to help, so CTAs must not hollow out the takeaway. Escalate commitment gradually:

1. Ep 1–2: **follow / save / subscribe** (the YouTube show, LinkedIn newsletter, Telegram channel).
2. Ep 3–4: **free tool** (lead magnet), e.g. a "GEO prompt-tracking sheet" or "AI visibility self-audit checklist". Exchange: DM keyword or email.
3. Ep 5: **proof plus a soft offer**: a case study, and "I'll run this audit on 3 businesses for free — reply".
4. Ep 6: **direct offer**: a paid GEO audit / setup, or a consult call booking. The hub page carries the permanent CTA.

#### Series blueprint: GEO from zero

Naming: **"GEO from zero — Part N/6: <title>"** (FA: «GEO از صفر — قسمت N از ۶»). Setup:

- **YouTube:** one *serial* Show (Shorts-only, ≤180 s) plus an optional long-form show.
- **Instagram:** Highlight "GEO 0→6".
- **LinkedIn:** newsletter "GEO from zero".
- **Telegram:** pinned index post.
- **Hub:** Medium/blog pillar page.
- **Cadence:** weekly.

Format codes: R = reel / YouTube Short; C = carousel; L = LinkedIn newsletter issue / long post; T = Telegram post; M = Medium section of the hub.

| # | Title (working) | Episode goal (arc stage) | Single takeaway | Format per platform | Open loop → next | CTA rung |
|---|---|---|---|---|---|---|
| 1 | **Search changed: from 10 blue links to answers** | Awareness: why this matters now | "People increasingly get an *answer*, not a list. Being *cited in the answer* is the new visibility." | R: 60 s hook-led explainer. C: timeline of 10 links → snippets → AI Overviews / AI Mode / ChatGPT / Perplexity. L: long post with sourced timeline. T: same with FA examples. M: hub intro | "So how does an AI engine *choose* whom to cite? Part 2." | Follow / subscribe to show + newsletter |
| 2 | **How AI engines pick sources** | Concept: mechanism | "Engines fan out into sub-questions and cite pages that answer them clearly; no special AI file is required." (Google ✅) | R: screen-recorded demo of one query plus its citations. C: "query fan-out" diagram. L: Google quotes plus GEO paper summary. M: definitions plus FAQ | "Which page changes actually raise citations? There's a study. Part 3." | Save + share |
| 3 | **What the evidence says works (and what's hype)** | Concept → evidence: GEO paper plus Google guidance | "Add sourced statistics, quotable lines and citations; keyword stuffing *hurts*; llms.txt is not required by Google." | C: 10-frame evidence carousel with numbers (✅ GEO paper). R: "3 things that work, 1 myth". L: deep dive with table. T: FA version with local examples | "Let's apply it to a real page, live. Part 4." | **Lead magnet:** "Citable-content checklist" (DM keyword / email) |
| 4 | **Hands-on: rewrite one page to be citable** | Hands-on: before/after | "One page, rewritten with definition-first + stats + quotes + FAQ, is measurably easier for AI to quote." | R: before/after timelapse. C: annotated before/after slides. L: step-by-step plus screenshots (proof). M: worked example in hub | "But did it work? You can't improve what you don't measure. Part 5." | Download template page / checklist |
| 5 | **Measure it: share of answer, citations, AI referrals** | System: tracking loop | "Track a fixed prompt set across engines on dated runs, plus AI referrals in analytics. Search Console blends AI features into 'Web'." (✅) | R: show own tracking sheet. C: metric definitions. L: original data from own experiment (information gain). T: FA poll results | "Now turn this into a weekly routine for your business. Final part." | **Lead magnet 2:** prompt-tracking sheet; soft offer "free audit for 3 businesses" |
| 6 | **Your GEO system: a 30-day plan** | Action: plan + offer | "GEO = helpful, original, sourced content + entity consistency + a measurement loop, run monthly." | R: 30-day plan in 60 s. C: checklist carousel (save-bait). L: newsletter recap linking all parts. M: hub completed with FAQ. T: pinned index | Season close: "Season 2: GEO for <niche> — tell me which niche" (Ovsiankina-style resumption prompt) | **Direct offer:** paid GEO audit / consult booking; hub page permanent CTA |

Cross-linking rules:

- Every Short sets its **related video** to the next or previous part ✅.
- Every carousel's last frame says "Part N+1 →".
- Every LinkedIn issue links the hub.
- The hub links all spokes.
- The FA and EN versions cross-reference each other only on the hub page.
