# Browser-driven AI asset generation — a better architecture (research)

**Date:** 2026-10-01 · **Issue:** #150 · **Feeds:** RFC #43 / discussion #44 · **Builds on:**
`2026-09-17-browser-automation-connection-methods-findings.md`,
`2026-09-17-multi-account-browser-automation-substrate-design.md`, and decision `d-012`
(generation accounts are never brand or publishing accounts).

**Confidence tags** (used throughout Parts A–C): ✅ verified at a primary source (source code,
official docs, ToS, or a read-only command on this Mac) · 📄 secondary, or a primary page that
blocked fetching · ⚠ unverified or inferred.

**How this was produced.** Three parallel research passes, each against primary sources, merged
here unedited as Parts A–C. Section 1 is the synthesis. Nothing in this research drove a browser,
launched Chrome, or touched `~/.chrome_profiles`.

## 0. Why this research exists

#112 was meant to run the Phase 0 adapter (`apps/agent/adapters/chatgpt-images.ts`) once, end to
end, against the `baneshispace` generation profile. The profile was logged into ChatGPT when opened
normally, but came up **logged out** when the adapter launched it through Playwright's
`launchPersistentContext`. The cause is now confirmed in source code (Part A §A.0, Part B §1):
Playwright, and Puppeteer's `launch()`, always add `--use-mock-keychain` and `--password-store=basic`
on macOS. Chrome then derives its cookie key from the literal string `"mock_password"` instead of the
"Chrome Safe Storage" Keychain secret, so every real cookie is undecryptable. The real session is
**probably intact**: Chromium skips undecryptable rows rather than deleting them (⚠ inferred from
source, Part B §1.3). One plain `chrome-up` launch will confirm it.

Launch mode also flips `navigator.webdriver = true`, because it uses the pipe transport (Part B
§1.6). So "a script launches Chrome on a real profile" is both broken and more detectable.

## 1. Synthesis — the recommended architecture

### 1.1 The six rules

1. **Launch and attach are different jobs, done by different code.** Only the harvestor's
   `chrome-up` ever launches Chrome: real Chrome, real Keychain, per-account `--user-data-dir`, and
   a fixed `--remote-debugging-port`. Adapters **only attach**, using Puppeteer `connect`,
   `chrome-devtools-mcp --browserUrl`, or raw CDP. Make it a test/lint that no adapter calls
   `launch*`. Playwright `connectOverCDP` can come back once its Chrome 153 handshake timeout is
   re-diagnosed (Part B §1.7). Every maintained ChatGPT/Flow automation project already converges on
   "human logs in once, script attaches" (Part A).
2. **API first, browser second, vision last.** Before each adapter, check the first-party API:
   Veo 3.1 in the Gemini API and OpenAI's Images API. OpenAI's terms forbid programmatically
   extracting Output from the UI (📄), which pushes ChatGPT images to the API. The browser is
   justified only by free/subscription quota or UI-only features (Vids avatars). Vision or computer
   use is a fallback for canvas UIs where the accessibility tree fails.
3. **Adapter = deterministic script + LLM repair step + evidence capture.**
   - An agent does the first pass. Playwright MCP `--codegen typescript` or Stagehand `observe()`
     harvests the steps, and they are committed as plain code.
   - On failure, an agent finishes the job and proposes a patch.
   - A `doctor` step saves the accessibility snapshot, a screenshot, the HAR and the step, then opens
     an issue.
   - Results come from network interception, never download buttons.

   Skyvern, Browser Use and Stagehand all keep this record-replay-self-heal loop inside their paid
   clouds, so it gets built here (Part A §A.1).
4. **One writer per profile, owned by one long-lived service.** A single pool service (launchd,
   exposing HTTP/MCP to eve and Claude Code) holds each profile's lock. Claude sessions never
   spawn their own browsers. Every hosted vendor documents the same rule (Part A, Part B §2.3).
5. **A governor decides *when*.** A launchd agent samples memory-pressure level, swap-out rate,
   thermal state, AC power and user idle time every 15 s, all without root. It sets a mode, and
   each mode carries a slot budget:
   PAUSE 0 · ACTIVE 1 · AWAY 3 · NIGHT 4 browser slots.
   It extends the idle gate already running on this Mac (`screenshot-idle-gate.sh`). Jobs queue in
   **pg-boss** on the existing Supabase Postgres, with per-account quota and cooldown leases.
   Renders run under `taskpolicy -c utility`, and every job is wrapped in `caffeinate -i -w`
   (Part C §5).
6. **Safety is structural, not a comment.**
   - **d-012 in code:** a `role` column, brand aliases never in `chrome-profiles.conf`, and the pool
     refuses `role = 'brand'`.
   - **Human-only states:** `needs_login`, `challenged` and `paused`, checked by a pre-flight probe
     before every job. Login loss and CAPTCHAs stop the job and notify a human; never auto-login,
     never solve.
   - **Kill switch and trail:** a global pause file and an append-only audit log.
   - **Minimal exposure:** generation profiles are logged in to nothing but their target platform,
     and the agent runs with domain allowlists (chrome-devtools-mcp `--allowedUrlPattern`).
   - **No anti-detect tooling:** no anti-detect browsers, no fingerprint spoofing. Their value is
     evasion, which is the ToS-violating part (Part B §2.2, §3).

### 1.2 Shape

```
   eve / Claude Code ──enqueue──▶ pg-boss (Supabase Postgres)
                                        │  jobs: platform, kind, prompt, account lease
                                        ▼
   governor (launchd, 15 s) ──slots──▶ worker(s) ──attach CDP──▶ pool service (launchd)
     pressure·swap·thermal·AC·idle      │                         owns profile locks,
                                        │                         chrome-up per alias
                                        ▼                         (real Chrome, real Keychain)
                       adapter: script → network capture → asset + provenance → content_assets
                                 └─ on failure: doctor evidence → LLM repair → issue
                                 └─ needs_login / challenged → pause account → notify human
```

### 1.3 What this changes in existing plans

| Item | Change |
|---|---|
| #112 Phase 0 | Verify `baneshispace` with one plain `chrome-up`, then rewrite the adapter to attach over CDP. No `launchPersistentContext`. |
| #113 generator contract | Add the failure outcomes `needs_login`, `challenged`, `ui_changed`, and a `doctor` evidence pointer. |
| #114 Suno | **Downgraded.** Suno's terms forbid robots and multiple free-tier accounts (✅). The main OSS client depends on paid CAPTCHA solving and has been broken since 2026-08. At most one paid account, or use an API alternative (ElevenLabs Music, Lyria). |
| RFC #43 design §3.2 | The "max 4 Chrome instances" constant becomes the NIGHT ceiling of a dynamic governor budget. |
| macOS VMs (cua/Lume, Tart) | **Not** the multi-account scaling path. Apple caps it at 2 concurrent guests, and the licence's permitted purposes don't clearly cover commercial production. If off-screen isolation is needed, use Linux + Xvfb for browser-only jobs. |

### 1.4 Open questions — need a spike, not more reading

- Does attaching to a Chrome window the user isn't looking at get throttled (background or occluded
  tab)? Playwright and Puppeteer's `--disable-background*` flags apply only when they launch
  Chrome themselves.
- The Playwright `connectOverCDP` handshake timeout on Chrome 153: diagnose it under
  `DEBUG=pw:protocol`, or settle on Puppeteer.
- The real memory per Chrome profile instance on this Mac (planning estimate 0.5–1.5 GB, ⚠).
- Device Bound Session Credentials arriving in macOS Chrome. `storageState` exports become
  short-lived, so the durable backup is a closed-browser copy of the profile directory.

### 1.5 Gaps in this research

OpenAI's and Perplexity's help centres returned 403, so OpenAI terms wording and some product
history are 📄 (search extracts). The vendor model IDs quoted in Part A were read through a
summarising fetch on 2026-10-01. The `ignoreDefaultArgs` workaround for the keychain switches is
untested (⚠), and the attach architecture makes it unnecessary anyway.

---

## Part A — The driving layer and prior art

**Researched:** 2026-10-01. Star counts, licences and last-push dates come from `gh api repos/<owner>/<repo>` on that date.
**Builds on** `2026-09-17-browser-automation-connection-methods-findings.md` (connectOverCDP handshake failure on Chrome 153, `chrome-devtools-mcp --autoConnect`, separate profiles start logged out) and `2026-09-17-multi-account-browser-automation-substrate-design.md` (deterministic adapters, with a model only at judgment points). Neither finding is repeated here.
**Confidence tags:** ✅ verified at the primary source (README, source code, official docs) · 📄 secondary, or a primary page that blocked fetching · ⚠ unverified or inferred.

### A.0 Root cause of the #112 logout, confirmed in source

✅ Playwright adds `--password-store=basic` and `--use-mock-keychain` to every Chromium launch, persistent contexts included, through its default switches ([chromiumSwitches.ts L83-84](https://github.com/microsoft/playwright/blob/main/packages/playwright-core/src/server/chromium/chromiumSwitches.ts)). The same list also adds `--disable-extensions` and `--disable-sync`. A real Chrome profile on macOS stores its cookie-encryption key in the login Keychain. A browser started with a mock keychain cannot decrypt those cookies, so the session reads as logged out. This is why `launchPersistentContext` "preserving the session", as reported on 2026-09-17, holds only for profiles that Playwright itself created and logged into. It does not hold for a profile created by the user's own Chrome. ⚠ (inference) `ignoreDefaultArgs: ['--use-mock-keychain','--password-store=basic']` would probably restore decryption. It is still a fresh launch against a live profile, which the 09-17 findings already warned against.

✅ Since Chrome 136, `--remote-debugging-port` and `--remote-debugging-pipe` are ignored when they point at the **default** user-data-dir. Google made the change because attackers were using the debug port to steal cookies after App-Bound Encryption shipped ([Chrome blog, 2025-03-17](https://developer.chrome.com/blog/remote-debugging-port)). Google's stated alternatives are a non-default `--user-data-dir` or Chrome for Testing. Taken together with the point above, **"script launches Chrome on my real profile" is closed off from both directions.** Three supported ways remain:
1. An **in-browser extension** that drives the user's real Chrome (Claude in Chrome, Playwright MCP `--extension`, Nanobrowser).
2. **`chrome://inspect/#remote-debugging`**, a toggle that works on Chrome 144 and later. The user opens it in the running browser and approves a permission dialog ([chrome-devtools-mcp advanced-usage](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/advanced-usage.md)). It connects to the *default* profile only and exposes every open window ✅.
3. A **dedicated non-default `--user-data-dir`**, logged into by hand once, then attached over CDP. Almost every platform-specific open-source tool below uses this method.

### A.1 Three ways to drive, and how the field combines them

| Method | What the model sees | Strength | Weakness | Representative |
|---|---|---|---|---|
| **Deterministic script** | nothing (no model) | fast, free, reproducible | breaks when the UI changes | Playwright, Puppeteer, raw CDP |
| **LLM agent on DOM / a11y tree** | serialised accessibility tree with element refs | cheap per step, precise targets, no vision model needed | trees can be huge; canvas or custom widgets are invisible | Playwright MCP, chrome-devtools-mcp, browser-use, Stagehand |
| **Vision / computer use** | screenshots, returns pixel coordinates | works on anything rendered, including canvas and native apps | slow, expensive, coordinate drift, most exposed to prompt injection | Anthropic computer use, OpenAI computer tool, Gemini computer use, OmniParser, Skyvern (vision-first) |

The industry has settled on a **hybrid** of the three. The recurring patterns are:

- **act / extract / observe primitives.** The agent gets small, typed verbs instead of a free-form loop. Stagehand defines `act()` (natural-language action), `extract()` (Zod or schema-validated data), `observe()` (returns real selectors without acting) and `agent()` ✅ ([Stagehand README](https://github.com/browserbase/stagehand), [v4 intro](https://docs.stagehand.dev/v4/first-steps/introduction)). Skyvern has `page.act`, `page.extract`, `page.agent.run_task` and `page.agent.login` ✅ ([Skyvern README](https://github.com/Skyvern-AI/skyvern)). chrome-devtools-mcp's design principles say "Small, Deterministic Blocks: Give agents composable tools (Click, Screenshot), not magic buttons" ✅ ([design-principles.md](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/design-principles.md)).
- **Selector first, AI fallback.** Skyvern accepts `page.click("#submit-btn", prompt="Click the Submit button")`, which "tries selector first, falls back to AI if it fails" ✅ ([Skyvern README](https://github.com/Skyvern-AI/skyvern)). Stagehand's README reads: "observe() returns real selectors, so credentials never reach the model … act() self-heals when the site redesigns" ✅.
- **Record (agent run) then replay (code), with self-healing on a miss.** This is the main pattern now and it appears in four places:
  - **Skyvern code caching.** The first run uses `run_with="agent"` and Skyvern records the successful actions as generated Playwright code. Later runs use `run_with="code"` and skip the LLM. "If the cached code fails because a page changed, Skyvern falls back to the agent automatically and regenerates the cache." Caching is per block. ✅ [docs](https://www.skyvern.com/docs/developers/features/code-caching). The docs describe it as a Cloud feature; whether it exists in the open-source build is not stated ⚠.
  - **Browser Use "deterministic rerun".** The agent writes a standalone script after its first run. On failure, "ask the agent to check the live result and self-heal the script". This is Cloud API only; "Skills" were retired in its favour ✅ ([cache-script docs](https://docs.browser-use.com/cloud/agent/cache-script)). **workflow-use** is the open-source counterpart: it records a human demonstration into JSON workflows and falls back to the browser-use agent. It describes itself as "very early development … don't recommend using this in production" and is AGPL-3.0 ✅ ([repo](https://github.com/browser-use/workflow-use)).
  - **Stagehand caching.** v3 had a local `cacheDir` keyed on instruction, URL, viewport and a11y snapshot, with self-healing on a miss. **v4 removed local caching.** "the local `enableCaching`/`cacheDir` options are gone … Caching needs a Browserbase browser" ✅ ([v4 migration](https://github.com/browserbase/stagehand/blob/main/packages/docs/v4/migrations/v3.mdx), [v4 caching](https://docs.stagehand.dev/v4/best-practices/caching)). The cache key comes from the instruction, the page content and the options; on replay, "If the recorded selector no longer resolves, Stagehand falls back to full inference" ✅.
  - **Playwright MCP `--codegen typescript`** (the default) emits Playwright code for each action the agent takes ✅ ([README options table](https://github.com/microsoft/playwright-mcp)). That makes an MCP exploration session a free first draft of a deterministic adapter.
  - **Takeaway.** Every vendor that ships record-and-replay with self-healing has moved it behind its own cloud. A local, open-source equivalent has to be built in-house, but the pattern is simple: a script per platform, plus an LLM repair step when the script fails.
- **Accessibility tree versus screenshot.** Playwright MCP: "Uses Playwright's accessibility tree, not pixel-based input … No vision models needed". Vision is opt-in through `--caps=vision` ✅. chrome-devtools-mcp does the same, with coordinate tools behind `--experimentalVision`, which "usually requires a computer-use model" ✅ ([configuration.md](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/configuration.md)). Microsoft now says coding agents should use **Playwright CLI + Skills** instead of MCP because "CLI invocations are more token-efficient … avoid loading large tool schemas and verbose accessibility trees" ✅ ([playwright-mcp README](https://github.com/microsoft/playwright-mcp)). UFO² uses a "hybrid UIA + vision pipeline": native accessibility first, OmniParser-style vision for custom controls ✅ ([UFO² README](https://github.com/microsoft/UFO/blob/main/ufo/README.md)).
- **Native API before GUI ("Computer-Use 2.0").** UFO² "chooses native APIs when available, falls back to clicks/keystrokes when not" ✅. Cua describes "an agent moving between code, APIs, and graphical interfaces within the same task" ✅ ([cua README](https://github.com/trycua/cua)). OpenAI's computer-use guide now *recommends* the code-execution path, where the model writes Playwright or PyAutoGUI code, over raw click actions ✅ ([OpenAI guide](https://developers.openai.com/api/docs/guides/tools-computer-use)). For media generation the equivalent is **network interception**: flow-py waits for the real button click and then captures the `aisandbox-pa.googleapis.com` response instead of scraping the DOM for a download button ✅ ([flow-py README](https://github.com/eddie-fqh/flow-py)).

### A.2 Project-by-project

| Project | Driving method | Authenticated-session attach | Licence | ★ (2026-10-01) | Last push | Maturity | Fit for this use case |
|---|---|---|---|---|---|---|---|
| [browser-use/browser-use](https://github.com/browser-use/browser-use) | LLM agent loop, DOM + screenshots | `Browser.from_system_chrome()` reuses a real profile. "You may need to fully close Chrome first" ✅ ([docs](https://docs.browser-use.com/customize/browser/real-browser)). `cdp_url`, plus cloud profile sync (cookies only, "not local storage, IndexedDB") ✅ | MIT | 116,895 | 2026-09-30 | high, very active | Medium. An agent for every generation is wasteful, but it works as the fallback "repair" agent. Its real-profile launch runs into the same keychain/136 trap |
| [browserbase/stagehand](https://github.com/browserbase/stagehand) | act/extract/observe/agent over CDP. v4 dropped the Playwright dependency ✅ | `localBrowser.launch({userDataDir})` (its own profile) or CDP ✅ | MIT | 25,502 | 2026-10-01 | high. v3.7.3 shipped 2026-08-28, v4 docs are live | **High, as a library.** `observe()` returns a selector you can store, which is a DIY cache. v4's auto-cache runs on Browserbase only |
| [Skyvern-AI/skyvern](https://github.com/Skyvern-AI/skyvern) | vision LLM + DOM, Playwright-compatible SDK | `BROWSER_TYPE=cdp-connect` through the `chrome://inspect/#remote-debugging` toggle. Also offers a Cloud→local-Chrome tunnel and Bitwarden/1Password/2FA login ✅ | **AGPL-3.0** | 23,114 | 2026-10-01 | high | Medium. It has the best documented record-then-replay with fallback, but AGPL and a cloud-centred design |
| [microsoft/playwright-mcp](https://github.com/microsoft/playwright-mcp) | a11y snapshot + refs, vision opt-in | Persistent profile under `~/Library/Caches/ms-playwright/mcp-*`; `--extension` attaches to the running Chrome through the "Playwright Extension"; `--cdp-endpoint`; `--storage-state`. "A persistent profile can only be used by one browser instance at a time" ✅ | Apache-2.0 | 37,737 | 2026-09-28 | high (Microsoft) | **High for exploration and codegen.** `--extension` is a no-CDP way into the real profile |
| [ChromeDevTools/chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp) | a11y snapshot (uids) + screenshots, built on Puppeteer | `--autoConnect` (Chrome 144+, permission dialog, default profile only), `--browserUrl/--wsEndpoint`, `--isolated` ✅ | Apache-2.0 | 52,836 | 2026-10-01 | high (Google) | **High.** Already configured as `chrome-real`, and the best option for "drive what I'm already logged into" |
| [microsoft/UFO](https://github.com/microsoft/UFO) | UIA + Win32/COM + vision, speculative multi-action | Windows only | MIT | 9,887 | 2026-09-29 | research → product (UFO³ "Galaxy", Nov 2025) | Low (Windows). Worth borrowing its *API-first, GUI-fallback* and *speculative batching* ideas |
| [microsoft/OmniParser](https://github.com/microsoft/OmniParser) | screenshot → structured elements (YOLO detector + captioner) | n/a (perception layer only) | Code MIT. Older Ultralytics detector weights are AGPL; the 2026-07 `icon_detect_v3` is MIT ✅ | 25,483 | 2026-07-20 | research | Low. Only useful if a canvas UI ever defeats the a11y tree |
| [trycua/cua](https://github.com/trycua/cua) | Driver (macOS/Win/Linux app control via CLI/MCP/SDK), Lume VMs, cloud Fleets, CUA-S1 small models | Lume runs macOS/Linux VMs on Apple Silicon through Virtualization.framework ✅ | MIT | 27,643 | 2026-10-01 | active, fast-moving | Medium. It is *the* option for a sandboxed macOS VM that holds dedicated accounts (overlaps slice on VMs) |
| [nanobrowser/nanobrowser](https://github.com/nanobrowser/nanobrowser) | Chrome-extension multi-agent (Planner + Navigator) | Runs inside the user's own browser, so uses the real session ✅ | Apache-2.0 | 13,854 | 2026-08-18 | moderate | Low-medium. Shows the extension model, but it is interactive and not built to be driven by a pipeline |
| [steel-dev/steel-browser](https://github.com/steel-dev/steel-browser) | browser API (sessions, CDP) | Sessions keep cookies/localStorage; stealth and fingerprint plugins; self-host via `docker run ghcr.io/steel-dev/steel-browser` ✅ | Apache-2.0 | 7,717 | 2026-09-28 | moderate | Low locally (Linux container, its own profiles). Prior art for a session API |
| Browserbase (hosted) | cloud Chromium | **Contexts** persist cookies, localStorage and IndexedDB, encrypted at rest. "Avoid having multiple sessions using the same Context at once. Sites may force a log out." ✅ ([docs](https://docs.browserbase.com/features/contexts)) | commercial | — | — | GA | Low (a cloud IP plus a Google login means extra challenges ⚠). The concurrency rule carries over |
| Kernel (hosted; [kernel-images](https://github.com/kernel/kernel-images) Apache-2.0, 1,073★) | cloud Chromium | **Profiles** with `save_changes`; "Only one browser can safely write to a profile at a time … Give each writer its own profile"; Managed Auth refreshes profiles ✅ ([docs](https://www.kernel.sh/docs/browsers/profiles)) | commercial + OSS images | — | 2026-10-01 | GA | Same lesson: **one writer per profile** |
| Hyperbrowser (hosted; [HyperAgent](https://github.com/hyperbrowserai/HyperAgent) 1,584★) | cloud Chromium + agent | Profiles = "a saved snapshot of a browser's user data directory", `persistChanges` ✅ ([docs](https://hyperbrowser.ai/docs/sessions/profiles)) | commercial | — | 2026-05-11 | GA | Low |
| [browser-use/workflow-use](https://github.com/browser-use/workflow-use) | record human demo → JSON workflow → agent fallback | via browser-use | AGPL-3.0 | 4,199 | 2026-10-01 | "very early … not production" ✅ | Pattern reference only |
| [anthropics/anthropic-quickstarts](https://github.com/anthropics/anthropic-quickstarts) `computer-use-demo` | screenshots → coordinates | Docker + Xvfb desktop, no user profile ✅ | MIT | 17,775 | 2026-09-30 | reference | Reference only |
| [google/computer-use-preview](https://github.com/google/computer-use-preview) | Gemini CU + Playwright | its own browser | Apache-2.0 | 3,213 | 2026-07-28 | reference | Reference only |
| [openai/openai-cua-sample-app](https://github.com/openai/openai-cua-sample-app) | OpenAI computer tool | sample envs | MIT | 1,883 | 2026-09-04 | reference | Reference only |

#### Platform-specific open source (ChatGPT, Suno, Flow/Veo)

| Repo | ★ / licence / dates | How it authenticates | How it breaks, or defends against breakage |
|---|---|---|---|
| [gcui-art/suno-api](https://github.com/gcui-art/suno-api) | 3,247 / LGPL-3.0 / created 2024-03, last push **2026-03-06** | A `SUNO_COOKIE` pasted from DevTools ✅ | Suno "constantly request[s] hCaptcha", so the project buys solves from **2Captcha** and uses rebrowser-patches. The README notes "macOS systems usually get fewer CAPTCHAs" ✅. 26 issues mention captcha. The 2026-08-29 issue reads "All audio download paths return forbidden / encrypted content" ([search](https://github.com/gcui-art/suno-api/issues?q=forbidden)) ✅. **Reverse-engineered APIs decay; this one looks stale.** |
| [eddie-fqh/flow-py](https://github.com/eddie-fqh/flow-py) | 15 / MIT / 2026-03 | `flow login` (its own profile) or `cdp_url="http://127.0.0.1:9222"` to attach ✅ | "Flow AI's generation endpoints are protected by **reCAPTCHA Enterprise**. Tokens generated programmatically are rejected with 403. The only way to get valid tokens is through **real UI button clicks**." It works around this with a hybrid: a real UI click plus network interception (`UIInterceptor`) ✅ |
| [vynnlee/google-flow-mcp](https://github.com/vynnlee/google-flow-mcp) | 3 / MIT / 2026-08 | A dedicated `--user-data-dir` + `--remote-debugging-port=9333`, logged into by hand once; raw-WebSocket CDP, no Playwright ✅ | Exposes `flow://credits` live telemetry as an MCP resource. Disclaimer: "no liability … for any account suspension … terms-of-service enforcement" ✅ |
| [BRPLia/google-flow-skill-v1](https://github.com/BRPLia/google-flow-skill-v1) | 6 / MIT / pushed 2026-09-29 | `flow.py login`, then a private profile in `session/flowbot-profile/` ✅ | Packaged as an agent **Skill** (SKILL.md) with batch JSON. Needs a local visible Chrome; "`status` only detects the profile, it doesn't prove the session is still authenticated" ✅ |
| [Octo-Lex/ChatGPT-Web2API](https://github.com/Octo-Lex/ChatGPT-Web2API) | 69 / MIT / pushed 2026-09-21 | Launches Chrome on :9222 and waits for a human login on first run, driving the real browser so Turnstile/PoW pass ✅ | "ChatGPT changes its web API over time, which can silently break driver functions." It ships a **`doctor`** command that records evidence when breakage happens and prints it for an AI coding agent to propose the fix, with `--verify` against the live account ✅. **This is the best "how it breaks" design found.** |
| [kev489/gpt-tool-use](https://github.com/kev489/gpt-tool-use) | 0 / none / pushed 2026-09-28 | Its own Playwright profile `chatgpt_profile/`, logged in once ✅ | One profile lock means "only one session can use image gen at a time". It fixes this with a **single long-lived HTTP MCP server under launchd** that every client shares ✅. This matches our architecture closely |

Common threads ✅: (1) **every** maintained tool uses a *dedicated* profile logged in once by a human, never the user's daily profile. (2) The ones still working drive the **real UI in a headed real Chrome**, because Flow (reCAPTCHA Enterprise), ChatGPT (Turnstile/PoW) and Suno (hCaptcha) all gate generation on browser-attested tokens. (3) The pure reverse-engineered API clients (suno-api) are the ones decaying.

### A.3 How the giants build it

| Product | Architecture (public) | Session model | Conf. |
|---|---|---|---|
| **Anthropic computer use API** | Tool `computer_toolset_20260801` (GA, no beta header; Opus 5.5 / Sonnet 5.5 and later). The older `computer_20251124` is beta. Actions include screenshot, `zoom`, clicks, drag, `key`, `type`, `scroll`, `wait`. The reference implementation runs Docker + Xvfb + Mutter ([docs](https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool)) | The docs say to *avoid* giving the model "account login information" and to run in a dedicated VM. Classifiers scan screenshots for prompt injection | ✅ |
| **Claude in Chrome / Claude Code `--chrome`** | Extension + native-messaging host (`com.anthropic.claude_code_browser_extension.json`). Opens its own tab group. "shares your browser's login state … When Claude encounters a login page or CAPTCHA, it pauses and asks you to handle it" ([docs](https://code.claude.com/docs/en/chrome)). Attack success rate was 23.6% without mitigations and 11.2% with them ([blog](https://claude.com/blog/claude-for-chrome)) | **The real daily profile, through the extension (no CDP).** Per-site permissions | ✅ |
| **OpenAI computer tool** | Tool type `"computer"`. Current sample models are `gpt-6-astra` / `gpt-6.1-sol`, migrated from `computer-use-preview`. The **code-execution path (model writes Playwright) is recommended** ([guide](https://developers.openai.com/api/docs/guides/tools-computer-use)) | "Use an isolated browser or VM"; "Treat screen content as untrusted" | ✅ |
| **Operator → ChatGPT agent → ChatGPT Atlas** | Operator was shut down 2025-08-31 and folded into ChatGPT agent (a cloud virtual browser with "take over" for logins, where screenshots are *not* captured while the user controls it). Reports say ChatGPT agent itself was removed in early Aug 2026. Atlas's agent mode runs in the user's local browser in "logged-in" or "logged-out" mode ([help](https://help.openai.com/en/articles/11752874-chatgpt-agent), [Atlas help](https://help.openai.com/en/articles/12628199-using-ask-chatgpt-sidebar-and-chatgpt-agent-on-atlas)) | Cloud VM + human takeover for login, then moved to a local browser with an explicit logged-out mode | 📄 (help.openai.com returns 403 to fetch; claims are from search snippets of first-party pages, and the Aug-2026 removal is secondary only) |
| **Gemini computer use** | Browser, Android and desktop environments; 1000×1000 normalised coordinates; `safety_decision: require_confirmation`; `excluded_predefined_functions` lets you swap in custom tools. The page lists `gemini-3.8-flash` as recommended ([docs](https://ai.google.dev/gemini-api/docs/computer-use)); the Playwright reference is [google/computer-use-preview](https://github.com/google/computer-use-preview) | client-side Playwright, your own browser | ✅ (model IDs as rendered on the page on 2026-10-01) |
| **Project Mariner → Chrome auto browse / Gemini Spark** | Mariner was shut down around 2026-05-04 and its technology moved into Gemini Agent and Chrome ([AndroidHeadlines](https://www.androidheadlines.com/2026/05/google-shuts-down-project-mariner-ai-agent.html)) 📄. Chrome **auto browse** (Gemini 3, AI Pro/Ultra, US preview) "can use Google Password Manager … even if a sign-in is required" and pauses for purchases and posts ✅ ([blog.google](https://blog.google/products-and-platforms/products/chrome/gemini-3-auto-browse/)). At I/O 2026 (2026-05-19): "Spark will operate directly within Chrome, acting as your agentic browser", and **Google Flow got its own agent** ✅ ([keynote](https://blog.google/innovation-and-ai/sundar-pichai-io-2026/)) | in-browser, the user's own profile | mixed |
| **Perplexity Comet** | Chromium fork. The agent is driven by Perplexity's backend through built-in extensions; browsing data stays local. "Personal Computer on Mac" (Apr 2026) extends it to the OS | in-browser, the user's own profile | 📄 (help centre returns 403; [Zenity reversing](https://labs.zenity.io/post/perplexity-comet-a-reversing-story)) |
| **Microsoft Edge Copilot Mode "Actions"** | Uses the signed-in Edge profile plus screenshots, with opt-in permission and confirmation before irreversible actions | in-browser, the user's own profile | 📄 ([windowsforum](https://windowsforum.com/news/copilot-mode-in-edge-ai-powered-agentic-browsing-with-journeys-and-actions.386569/)); no first-party page found |

**Pattern across the giants:** they have converged on *two* topologies. (a) A **cloud/VM sandbox with no user credentials**, with a human takeover for login: Anthropic API, OpenAI computer tool, ChatGPT agent. (b) **An agent inside the user's own browser**, where the browser vendor owns the trust boundary: Claude in Chrome, Atlas, Chrome auto browse, Comet, Edge. Nobody ships "an external script relaunches your real profile". Chrome 136 now blocks that path on purpose.

### Implications for RFC #43

1. **Retire `launchPersistentContext` on any human-created profile.** Its default `--use-mock-keychain`/`--password-store=basic` switches are the proven cause of the #112 logout ([source](https://github.com/microsoft/playwright/blob/main/packages/playwright-core/src/server/chromium/chromiumSwitches.ts)). Instead, *we* launch real Chrome on a **dedicated non-default `--user-data-dir` per account** with `--remote-debugging-port`, a human logs in once, and the adapter **attaches**. Every maintained Flow/ChatGPT tool converges on this (flow-py, google-flow-mcp, Web2API). Attach with a CDP-native client: Puppeteer, `chrome-devtools-mcp --browserUrl`, Stagehand v4 or raw CDP. This sidesteps the playwright-core handshake failure from 09-17.
2. **Keep the daily profile for interactive use only**, through Claude in Chrome or `chrome-devtools-mcp --autoConnect`. Both need a human present (a permission dialog or a CAPTCHA handoff), so neither fits an unattended pipeline. The RFC's two use cases (a) and (b) map one-to-one onto the giants' two topologies.
3. **Adapter = deterministic script + LLM repair step.** Build each adapter with an agent-assisted first pass: Playwright MCP `--codegen typescript`, or Stagehand `observe()` to harvest selectors. Commit it as plain code. On failure, call an agent (Claude via chrome-devtools-mcp or Stagehand `act`) to finish the job *and* propose a patch. We have to build this ourselves, because Skyvern, Browser Use and Stagehand v4 all keep auto-cache and self-healing in their clouds.
4. **Capture breakage evidence, not just retries.** Copy Web2API's `doctor`: on failure, save the a11y snapshot, a screenshot, the network HAR and the step, then open an issue. UI drift is the main failure mode for consumer web apps, so make it cheap to diagnose.
5. **Fetch results by network interception, not DOM download buttons.** Flow's generation is gated by reCAPTCHA Enterprise and must be a real click in headed real Chrome. After the click, capture the API response (flow-py's `UIInterceptor` pattern). Expect the same token gating on ChatGPT (Turnstile/PoW) and Suno (hCaptcha). **No headless mode, no hosted cloud browsers** for these accounts.
6. **One writer per profile, enforced by the Browser Pool Manager.** Kernel, Browserbase and Playwright MCP all document this rule ("Sites may force a log out"). Run a single long-lived adapter service (an HTTP MCP or queue worker under launchd, as kev489/gpt-tool-use does) that owns each profile's lock, instead of each Claude session spawning its own browser.
7. **Vision/computer use is only the last-resort fallback.** Reach for it when the a11y tree fails, for example on canvas editors in Vids or Flow's timeline. Run it through `chrome-devtools-mcp --experimentalVision`, or Anthropic's `computer_toolset_20260801` inside a cua/Lume macOS VM if it has to touch native apps. Anthropic's own guidance is not to put real-account logins in front of an unsandboxed computer-use loop.
8. **Re-check the API option per platform before building each adapter.** Veo 3.1 is in the Gemini API ([docs](https://ai.google.dev/gemini-api/docs/video)) and OpenAI has a first-party image API. The browser adapter is justified only by free consumer credits or UI-only features. Reverse-engineered API clients (gcui-art/suno-api, last push 2026-03) are the tier that decays fastest; do not depend on them.

---

## Part B — Authenticated sessions, multi-account management, safety

Research slice for issue #150 (feeds RFC #43). Date: 2026-10-01. This builds on
`docs/superpowers/specs/2026-09-17-browser-automation-connection-methods-findings.md` (the "attach,
don't relaunch" advice and the `chrome://inspect` toggle) and
`docs/superpowers/specs/2026-09-17-multi-account-browser-automation-substrate-design.md` (the
inventory, pool manager and router). It does not repeat them.

Confidence tags: ✅ primary-verified (I read the source code, spec, ToS or first-party doc myself) ·
📄 secondary (search-engine extract of a primary page I could not fetch, or a third-party write-up) ·
⚠ unverified or inferred (my reasoning from primary sources, not live-tested). No browser was driven
and `~/.chrome_profiles` was not touched.

### 1. Root cause of the #112 logout

#### 1.1 Playwright's launch flags swap the macOS keychain for a fake one

- ✅ Every Playwright Chromium launch prepends `chromiumSwitches()`. That list includes
  `'--password-store=basic'`, `'--use-mock-keychain'` and `'--disable-sync'`, plus
  `--disable-extensions` and `--disable-component-update`.
  [chromiumSwitches.ts](https://github.com/microsoft/playwright/blob/main/packages/playwright-core/src/server/chromium/chromiumSwitches.ts)
- ✅ `launchPersistentContext` adds `--user-data-dir=<dir>` and **`--remote-debugging-pipe`**. It
  refuses a user-supplied `--user-data-dir` or `--remote-debugging-pipe`.
  [chromium.ts `defaultArgs` / `_innerDefaultArgs`](https://github.com/microsoft/playwright/blob/main/packages/playwright-core/src/server/chromium/chromium.ts)
- ✅ Puppeteer's `launch()` does the same thing. Its defaults include `--use-mock-keychain`,
  `--password-store=basic`, `--disable-sync` and also `--enable-automation`. Its `connect()` starts
  no process, so it adds no flags.
  [ChromeLauncher.ts](https://github.com/puppeteer/puppeteer/blob/main/packages/puppeteer-core/src/node/ChromeLauncher.ts)

#### 1.2 How Chrome on macOS encrypts cookies, and what the mock keychain changes

- ✅ Chrome's cookie key comes from a macOS Keychain generic password. The service is
  `"Chrome Safe Storage"` and the account is `"Chrome"` (Chromium uses `"Chromium Safe Storage"`).
  If the item is missing, Chrome generates a random 128-bit password and adds it.
  [keychain_password_mac.mm](https://chromium.googlesource.com/chromium/src/+/main/components/os_crypt/common/keychain_password_mac.mm)
- ✅ The AES-128-CBC key is derived with PBKDF2-HMAC-SHA1 (salt `"saltysalt"`, 1003 iterations).
  Values carry the `v10` tag. When `--use-mock-keychain` is present, Chrome uses an in-memory
  `FakeKeychainV2` instead of the real Keychain.
  [keychain_key_provider.mm](https://chromium.googlesource.com/chromium/src/+/main/components/os_crypt/async/browser/keychain_key_provider.mm)
- ✅ `FakeKeychainV2::FindGenericPassword` returns the constant `"mock_password"`.
  [fake_keychain_v2.mm](https://chromium.googlesource.com/chromium/src/+/main/crypto/apple/fake_keychain_v2.mm)
- **Result:** under Playwright, Chrome derives its key from `"mock_password"`. Every cookie the real
  Chrome wrote, keyed from the random Keychain secret, then fails to decrypt. The session looks
  logged out. This is the #112 symptom, and it is deterministic, not flaky.
- ✅ The key is per app, not per profile. The service name is a fixed constant and does not depend
  on `--user-data-dir`, so all ten `~/.chrome_profiles/<alias>` directories share one
  "Chrome Safe Storage" secret on macOS. *Nuance:* the Chrome 136 blog says a non-default data
  directory "uses different encryption". That refers to Windows App-Bound Encryption; the macOS
  code path above has no per-directory key. ⚠ I am inferring this from the source.

#### 1.3 Did the mock-keychain run overwrite the real session?

Short answer: **probably not**. I read this from Chromium source and did not live-test it.

- ✅ On load, a row that fails to decrypt is recorded as `kDecryptFailed` and skipped with
  `continue`. It is not deleted. (Only *non-canonical* cookies are queued for deletion.)
  [sqlite_persistent_cookie_store.cc ~L1046–1120](https://chromium.googlesource.com/chromium/src/+/main/net/extras/sqlite/sqlite_persistent_cookie_store.cc)
- ✅ New cookies are written with a plain `INSERT INTO cookies …`, encrypted with the current
  (mock) key, against a `UNIQUE INDEX cookies_unique_index`. A delete is only issued for cookies
  the in-memory store knows about. (Same file, ~L689 and ~L1308.)
- ⚠ Inference from those two facts:
  - The undecryptable real rows survive.
  - A mock-session cookie with the same (name, host, path, …) key as a real row should hit the
    unique index and fail to insert (`CookieCommitProblem`), so the original wins.
  - Mock-session cookies with *new* keys are stored under the mock key. Real Chrome later skips
    them as undecryptable. That is harmless junk.
  - Saved passwords (`Login Data`) follow the same OSCrypt path.
  - Server-side, a logged-out visit sends no session cookies, so it cannot revoke anything.
- **Verification (safe, 30 seconds):** launch that alias the normal harvestor way, with no
  Playwright, and check whether ChatGPT is logged in. Do this before assuming re-login is needed.

#### 1.4 Chrome 136+: debugging flags are ignored on the default data directory

- ✅ "From Chrome 136, the `--remote-debugging-port` and `--remote-debugging-pipe` switches will no
  longer be respected if attempting to debug the default Chrome data directory." The stated reason
  is infostealers abusing the flags to extract cookies. For automation, the blog points to a
  non-standard `--user-data-dir` or Chrome for Testing. (17 Mar 2025)
  [Chrome blog](https://developer.chrome.com/blog/remote-debugging-port)
- ✅ Playwright's docs say: "automating the default Chrome user profile is not supported. Pointing
  `userDataDir` to Chrome's main 'User Data' directory … may result in pages not loading or the
  browser exiting."
  [BrowserType docs](https://playwright.dev/docs/api/class-browsertype)
- The harvestor already uses non-default `--user-data-dir` values, so `--remote-debugging-port`
  still works there. The 136 rule only bites the user's daily browser.

#### 1.5 The sanctioned way to attach to the daily browser: the `chrome://inspect` toggle

- ✅ chrome-devtools-mcp `--autoConnect` (Chrome 144+) "will connect to an active Chrome instance and
  request a remote debugging session", after you enable `chrome://inspect/#remote-debugging`.
  "Every time the Chrome DevTools MCP server requests a remote debugging session, Chrome will show
  a dialog to the user." The "controlled by automated test software" banner is shown during the
  session. (11 Dec 2025)
  [Chrome blog](https://developer.chrome.com/blog/chrome-devtools-mcp-debug-your-browser-session)
- ✅ **New since the 09-17 findings:** Playwright ≥1.60 (PR #40177, merged 2026-04-12) accepts a
  channel name: `chromium.connectOverCDP('chrome')`. It reads `DevToolsActivePort` from the
  default user-data-dir and connects to `ws://localhost:<port>/devtools/browser`. On failure it
  tells you to tick "Allow remote debugging for this browser instance" in `chrome://inspect`.
  [PR #40177](https://github.com/microsoft/playwright/pull/40177),
  [chromium.ts `resolveChannelEndpoint`](https://github.com/microsoft/playwright/blob/main/packages/playwright-core/src/server/chromium/chromium.ts)
- ✅ Also new: `connectOverCDP(url, { noDefaults: true })` (PR #40185, merged 2026-04-21). It skips
  the default context's `setDownloadBehavior`, focus emulation and media emulation. Use it to avoid
  disturbing a human's real browser.
  [PR #40185](https://github.com/microsoft/playwright/pull/40185)
- ✅ Playwright documents that `connectOverCDP` "is significantly lower fidelity than the Playwright
  protocol connection".
  [BrowserType docs](https://playwright.dev/docs/api/class-browsertype)
- ⚠ The 09-17 `connectOverCDP` handshake timeout against Chrome 153 / playwright-core 1.63 is
  still unexplained. Re-test with `DEBUG=pw:protocol,pw:browser` before writing the method off.
  The newer chrome-devtools-mcp v1.10.1 (Puppeteer) is the known-good attach path.

#### 1.6 `navigator.webdriver`: Playwright's launch sets it, a fixed debug port does not

- ✅ Chromium's `runtime_features.cc` sets `EnableAutomationControlled` (`navigator.webdriver ===
  true`) for any of:
  - `--enable-automation`
  - `--headless`
  - `--remote-debugging-pipe`
  - `--remote-debugging-port=0`

  For a *specific* port, the comment reads: "this is more likely for attaching a debugger, so we
  should leave EnableAutomationControlled unset to ensure the browser behaves as it does when not
  under automation control."
  [runtime_features.cc ~L341–399](https://chromium.googlesource.com/chromium/src/+/main/content/child/runtime_features.cc)
- **Consequences:**
  - `launchPersistentContext`, which uses a pipe, **always** shows `navigator.webdriver = true`.
  - The harvestor's `--remote-debugging-port=<fixed>` plus attach shows `false`.
  - That is a second reason, independent of the keychain, to attach rather than launch.
- ✅ Google blocks sign-in from browsers "being controlled through software automation rather than a
  human". So logins must happen in a plain human-launched window, which the harvestor already does.
  [Google Account Help 7675428](https://support.google.com/accounts/answer/7675428?hl=en)

#### 1.7 Recommended pattern: launch with the harvestor, attach with code

| Option | Keychain | `webdriver` | Verdict |
|---|---|---|---|
| Playwright `launchPersistentContext(realProfile)` | mock key, so logged out | true (pipe) | **Never** on a real profile |
| …same, with `ignoreDefaultArgs: ['--use-mock-keychain','--password-store=basic']` | real key (⚠ may prompt for Keychain access) | still true | Workaround only; "Dangerous option" per docs |
| `chrome-up <alias>` (real Chrome, `--user-data-dir`, fixed port), then Playwright `connectOverCDP('http://127.0.0.1:<port>', {noDefaults:true})` | real | false | **Default for the pool**, once the handshake issue is resolved |
| Same launch, then Puppeteer `connect({browserURL})` / chrome-devtools-mcp `--browserUrl` | real | false | **Default fallback.** Known working on this machine |
| Raw CDP over WebSocket | real | false | Fine for health probes (`Storage.getCookies`, `Target.getTargets`) |
| Daily browser via the `chrome://inspect` toggle, then `--autoConnect` or `connectOverCDP('chrome')` | real | false (⚠ banner shown) | Ad-hoc use case (a) only. Never for the generation pool (d-012) |

Rules that follow:

- Chrome is always started by the harvestor shell script, never by the automation library.
- The library only attaches.
- Disconnect with `browser.close()` on a CDP-attached browser only after reading Playwright's
  semantics. ⚠ For `connectOverCDP`, close disconnects; it does not kill the user's Chrome.
  Prefer an explicit `disconnect` in Puppeteer.

#### 1.8 `storageState` as a backup, and its limits

- ✅ `storageState` saves "cookies, local storage, IndexedDB and passkey (WebAuthn) based
  authentication". Session storage is not persisted. "The browser state file may contain sensitive
  cookies and headers that could be used to impersonate you". Keep it out of git.
  [playwright.dev/docs/auth](https://playwright.dev/docs/auth)
- ✅ Device Bound Session Credentials went public for Windows on Chrome 146 and is "expanding to
  macOS in an upcoming Chrome release". With DBSC, exported cookies "quickly expire and become
  useless" off-device, because they are bound to a Secure Enclave key. (9 Apr 2026)
  [Google blog](https://blog.google/security/protecting-cookies-with-device-bound-session-credentials/)
- **Design consequences:**
  - Treat a `storageState` export as a short-lived, same-machine convenience snapshot, not a
    durable backup of Google sessions.
  - The durable backup is the profile directory itself, copied while Chrome is closed, plus the
    human re-login runbook.
  - Store exports at `<data dir>/secrets/sessions/<alias>.json` with `chmod 600`, never in a
    repo, and ideally encrypted (`age`).

### 2. Multi-account and profile management

#### 2.1 Open source

- ✅ **Plain Chrome with one `--user-data-dir` per account** (current harvestor). Chromium documents
  that two running instances cannot share one user-data-dir.
  [user_data_dir.md](https://chromium.googlesource.com/chromium/src/+/main/docs/user_data_dir.md)
  - Strongest isolation available without a VM: separate process, cookies, cache and port per
    account.
  - On macOS all directories still share one Keychain secret (§1.2), so the isolation is about
    sessions, not cryptography.
- ⚠ **`--profile-directory="Profile N"` inside one user-data-dir** puts all profiles in one browser
  process. A single debug port then exposes every account, which breaks d-012 and owner
  isolation. Reject it for the pool.
- ✅ **Camoufox** (Firefox fork, MPL-2.0, ~12.2k★, active 2026-09-30).
  [repo](https://github.com/daijro/camoufox)
  - It is driven over Juggler rather than CDP to avoid CDP leaks.
  - "Every run gets a fresh identity drawn from the real-world distribution of devices."
  - That is the opposite of what a long-lived, logged-in Google account wants: fingerprint drift
    on an authenticated account is itself a risk signal (⚠).
  - Built for scraping. Not recommended here.
- ✅ **Patchright** (Apache-2.0, ~4.7k★) and **rebrowser-patches** (~1.4k★, last push 2025-05)
  patch Playwright/Puppeteer to avoid the `Runtime.enable` / `Console.enable` CDP leaks and the
  `//# sourceURL=pptr:` marker. **nodriver** is AGPL-3.0, ~4.8k★.
  [patchright](https://github.com/Kaliiiiiiiiii-Vinyzu/patchright) ·
  [rebrowser-patches](https://github.com/rebrowser/rebrowser-patches) ·
  [nodriver](https://github.com/ultrafunkamsterdam/nodriver)
  - 📄 These leak claims are the projects' own and not confirmed by Google.
  - Their stated purpose is bypassing bot defences, which runs into the "bypass protective
    measures" clauses in §3. **Not recommended.** The honest posture is a real Chrome, human-paced,
    visibly automated.

#### 2.2 Commercial anti-detect browsers

| Product | Profile model | Automation hook | Source |
|---|---|---|---|
| Multilogin X | Cloud-synced profiles, custom cores (Mimic/Stealthfox), per-profile proxy | Local launcher `https://launcher.mlx.yt:45001/api/v2/profile/f/{folder}/p/{id}/start?automation_type=playwright`, returns a port; then `connectOverCDP` / `puppeteer.connect` | 📄 [Multilogin help](https://multilogin.com/help/en_US/playwright-automation-example) (docs host unreachable from here) |
| AdsPower | Local profiles + proxy | Local API `http://local.adspower.net:50325/api/v1/browser/start?user_id=…`, returns `ws.puppeteer` / `ws.selenium`; Bearer token | ✅ [AdsPower Local API](https://localapi-doc-en.adspower.com/docs/K4IsTq) |
| GoLogin | Profiles store "fingerprint data", "cookies", "proxy settings"; Orbita browser, local or cloud | Puppeteer/Playwright connect via API; ships an MCP server | ✅ [GoLogin quickstart](https://gologin.com/docs/api-reference/introduction/quickstart) |

What all three have in common:

- A profile is user-data-dir + spoofed fingerprint + proxy, and you attach over CDP. That is
  exactly the harvestor's shape, minus the spoofing.
- What you would pay for is fingerprint/proxy masking. For *owned* accounts that are not hiding
  their link to each other, that buys ToS risk ("bypassing protective measures"), not safety.
- **Not recommended.**

#### 2.3 Hosted infrastructure: how it persists logins (useful as design reference)

- ✅ **Browserbase Contexts** persist "Cookies, localStorage, IndexedDB, Session Storage, Service
  Workers…" and are "uniquely encrypted at rest".
  - `persist: true` writes changes back.
  - "One Context per site, per login."
  - Avoid "simultaneous logins" with the same Context, because "sites may force a log out".
  - Wait a few seconds after close before reuse.

  [docs](https://docs.browserbase.com/features/contexts)
- ✅ **Kernel profiles**:
  - "Only one browser can safely write to a profile at a time."
  - "Saving replaces the complete profile; it doesn't merge."
  - Encrypted with a per-organisation key.
  - "Managed Auth can create and refresh authentication state", and Vaults let agents sign in
    "without accessing raw credentials".

  [docs](https://www.kernel.sh/docs/browsers/profiles)
- ✅ **Steel** exposes `GET /v1/sessions/{id}/context` (cookies + localStorage), which "can only be
  captured from live sessions", plus a Profiles API. Pair it with "Dedicated IPs" if reuse triggers
  verification.
  [docs](https://docs.steel.dev/overview/sessions-api/reusing-auth-context)
- **Lessons to copy locally:**
  - one profile per account, with a single-writer lock;
  - encrypted at rest;
  - stable egress IP per account;
  - a settle delay after close;
  - credentials never exposed to the agent.

  Don't rent the infrastructure. Hosted IPs are datacentre IPs, so a Google account that suddenly
  logs in from them is worse off than on the home IP (⚠ inference).

#### 2.4 Session health, expiry detection, re-auth

These are design recommendations built on the facts above.

1. **Pre-flight probe per job, read-only.** Attach over CDP, open the platform home and classify
   the page into one of three states: logged-in UI marker present, "Sign in" / login wall present,
   or challenge/CAPTCHA present.
   - Write the result to `account_platform_status` as `active` / `needs_login` / `challenged` with
     `last_checked_at`.
   - Optional cheap signal: `Storage.getCookies` and check that the platform's session cookie
     exists and is unexpired. ⚠ Cookie names are undocumented and change, so treat this as a hint
     and the UI marker as the truth.
2. **Never auto-login.** `needs_login` and `challenged` are terminal for automation.
   - The router skips the account and posts a human task: issue or notification "log in to
     `<alias>` on `<platform>`".
   - The human runs `chrome-up <alias>` (no automation attached), logs in, closes the window.
   - The next probe flips the status back.
   - This matches Google's automation sign-in block (§1.6) and the creditmill "login is never
     automated" rule.
3. **Detect mid-job expiry.** Every adapter step that sees a login wall aborts the job as
   `auth_lost`, not as a retry, and marks the account. Retrying auth failures is how accounts get
   flagged.
4. **Single-writer lock per profile** (Kernel's rule): a lockfile in the profile dir, plus a
   harvestor `chrome-status` check, before attach.

### 3. Safety and ToS

#### 3.1 What the terms say

| Platform | Clause | Tag |
|---|---|---|
| OpenAI (ChatGPT) | You may not "Automatically or programmatically extract data or Output". You may not interfere with services, "including circumvent any rate limits or restrictions or bypass any protective measures or safety mitigations". | 📄 search extract of [openai.com/policies/row-terms-of-use](https://openai.com/policies/row-terms-of-use/); a direct fetch returned 403 |
| OpenAI (its own agent) | "ChatGPT agent users are not allowed to bypass rate limits, restrictions, or safety measures" | 📄 [Using ChatGPT agent in line with our policies](https://openai.com/policies/using-chatgpt-agent-in-line-with-our-policies/) |
| Google (all, incl. Flow / Gemini) | Don't abuse services, including "bypassing systems or protective measures"; "using automated means to access content … in violation of the machine-readable instructions on our web pages (for example, robots.txt …)"; "jailbreaking, adversarial prompting, or prompt injection"; "fake accounts". Suspension if you "materially or repeatedly breach". Effective 30 Jul 2026. | ✅ [policies.google.com/terms](https://policies.google.com/terms?hl=en-US) |
| Google GenAI Prohibited Use | "Circumvention of abuse protections or safety filters" | ✅ [use-policy](https://policies.google.com/terms/generative-ai/use-policy) (modified 17 Dec 2024) |
| Google Flow | Governed by its own additional ToS. Needs Google AI Plus/Pro/Ultra or a qualifying Workspace plan (Workspace: 50 daily credits). "After you've made a large number of generations in a day, the number of generations you can make within a minute will decrease." | ✅ [Flow Help 16353333](https://support.google.com/flow/answer/16353333?hl=en) |
| Google Vids (Workspace) | Google Cloud/Workspace AUP: no use "to alter, disable, interfere with or circumvent any aspect of the Services". Avatar limits are per plan, and personal accounts get 6/month combined with AI clips. | ✅ [AUP](https://workspace.google.com/terms/use_policy/) · 📄 [Vids avatars help](https://support.google.com/docs/answer/16334946?hl=en) |
| Suno | No "data mining, robots, scraping, or similar data gathering or extraction methods". "You may not create more than one account to benefit from the free tier". No circumventing blocks. (Effective 3 Sep 2026) | ✅ [suno.com/terms](https://suno.com/terms) |

**Reading these honestly:**

- **Suno's "more than one account to benefit from the free tier" directly prohibits a multi-account
  free-tier pool.** Any Suno use must be one paid account.
- **OpenAI's "programmatically extract … Output"** squarely covers scripted image generation and
  download in ChatGPT, whatever the account. The compliant path for ChatGPT images is the OpenAI
  Images API. The browser path is a knowing ToS risk.
- **Google's generic ToS** is narrower: automation is tied to robots.txt, bypassing protective
  measures and fake accounts. But Flow and Vids are quota-gated per account. Spreading work across
  ~10 accounts to multiply free quota is the pattern the "bypass protective measures/limits"
  language targets (⚠ interpretation, not a Google statement).
- Google ships Veo through the Gemini API / Vertex AI, which is the sanctioned programmatic route
  (see slice A/C).
- The d-012 rule (generation accounts are never brand or publishing accounts) is the right blast
  radius control: assume any generation account can be terminated.

#### 3.2 Bot-detection signals and the honest posture

- ✅ `navigator.webdriver` (§1.6) comes from `--enable-automation`, `--headless`, the pipe, or port 0.
- ✅ Playwright's headless mode adds `--hide-scrollbars`, `--mute-audio` and
  `--blink-settings=primaryHoverType=2,…primaryPointerType=4`, which are fingerprintable
  pointer/hover media features.
  [chromium.ts](https://github.com/microsoft/playwright/blob/main/packages/playwright-core/src/server/chromium/chromium.ts)
- 📄 `Runtime.enable` and `Console.enable` CDP side effects are page-detectable, per
  rebrowser and patchright (§2.1).
- ✅ Chrome shows "controlled by automated test software" during inspect-toggle sessions (§1.5).
  This is visible to the user, not to pages.

**Recommended posture:**

- A real Chrome binary, headed, and a fixed debug port, so no `webdriver` flag.
- Human-paced: randomised delays measured in seconds, ≤1 concurrent job per account, and a daily
  cap below the platform quota.
- No stealth patches, no fingerprint spoofing, no CAPTCHA solving.
- A challenge means stop, mark the account `challenged`, and notify the human.

#### 3.3 Operational safety controls

- **Per-account kill switch:** `account_platform_status.status = 'paused'`, which the router honours.
  Add a global `AUTOMATION_PAUSED` flag file the pool manager checks before every attach.
- **Audit log:** append-only JSONL or a `content_assets`-adjacent table with one row per
  attach/action/job, recording `alias`, `platform`, `url`, `action`, `screenshot_path` and
  `result`. Enough to reconstruct what was done as the account.
- **d-012 enforced in code, not convention:**
  - The inventory has a `role` column (`generation` | `brand`).
  - The pool manager refuses to attach to any `brand` alias.
  - Brand accounts must not even exist in `chrome-profiles.conf`.
- **Egress:** a stable home IP per account. No rotating proxies, which are an abuse signal on
  logged-in accounts (⚠).

#### 3.4 Safety of the agent itself (prompt injection)

- ✅ **Anthropic:** "No browser agent is immune to prompt injection." Opus 4.5 reaches about 1% attack
  success, which "still represents meaningful risk". Defences are RL training, classifiers that
  scan untrusted content, and red-teaming.
  [anthropic.com/research/prompt-injection-defenses](https://www.anthropic.com/research/prompt-injection-defenses)
- ✅ **Anthropic computer-use guidance** recommends:
  - a "dedicated virtual machine or container with minimal privileges";
  - "Avoiding giving the model access to sensitive data, such as account login information";
  - "Limiting internet access to an allowlist of domains";
  - asking a human to confirm consequential actions, including "agreeing to terms of service".

  [computer-use tool docs](https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool)
- ✅ **Google Chrome agent** (8 Dec 2025):
  - "Agent Origin Sets" split read-only from read-writable origins.
  - A separate "User Alignment Critic" model, isolated from page content, vets each action.
  - Confirmations are required before signing in or paying.
  - "the model does not have direct access to stored passwords."

  [blog.google](https://blog.google/security/architecting-security-for-agentic/)
- 📄 **OpenAI Atlas:**
  - "logged-out mode", where the agent "won't use any pre-existing cookies" unless approved;
  - "Watch Mode", which pauses on sensitive sites when the tab isn't active;
  - continuous RL red-teaming.

  [hardening Atlas](https://openai.com/index/hardening-atlas-against-prompt-injection/) ·
  [Atlas help](https://help.openai.com/en/articles/12628199-using-ask-chatgpt-sidebar-and-chatgpt-agent-on-atlas)
- ✅ **Tool-level allowlists exist:**
  - chrome-devtools-mcp `--allowedUrlPattern` (Chrome 149+) / `--blockedUrlPattern`, enforced on
    navigations and subresources;
  - Playwright MCP `--allowed-origins`, which "*does not* serve as a security boundary and *does
    not* affect redirects";
  - Playwright MCP "is **not** a security boundary";
  - Playwright MCP `--secrets` masks values in tool output, "a convenience and not a security
    feature".

  [chrome-devtools-mcp configuration](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/configuration.md) ·
  [playwright-mcp README](https://github.com/microsoft/playwright-mcp)
- ✅ chrome-devtools-mcp "exposes content of the browser instance to the MCP clients allowing them to
  inspect, debug, and modify any data in the browser". Anything logged in on an attached profile
  (Gmail, Drive) is reachable by the agent.
  [README](https://github.com/ChromeDevTools/chrome-devtools-mcp)
- **Applied here:**
  - Generation profiles are logged in to *only* the generation platform (no Gmail tabs, no
    Drive/Photos usage), so injection payloads have nothing to exfiltrate.
  - Deterministic adapters do the driving. An LLM sees page text only at judgment points, and its
    outputs are constrained to an enum (accept / reject / retry), not free tool calls.
  - When an LLM does drive, run it with `--allowedUrlPattern` scoped to the platform's origins.
  - Passwords never live in the automation's reach; humans log in.
  - The agent can never touch brand accounts (d-012) or the daily browser.

#### Implications for RFC #43

- **Ban `launch*` against real profiles.** Playwright and Puppeteer launch defaults inject
  `--use-mock-keychain`. That key derives from the literal `"mock_password"`, so every real
  cookie is undecryptable. Their pipe transport also sets `navigator.webdriver = true`. The
  harvestor `chrome-up` launches; adapters only *attach* over a fixed `--remote-debugging-port`.
  Make this a lint/test, not a comment.
- **Verify #112's profile before re-logging in.** Per Chromium's cookie store, undecryptable rows
  are skipped, not deleted. Same-key inserts hit a UNIQUE index. The real session is likely
  intact; one plain `chrome-up` launch confirms it.
- **Attach library order:**
  1. Puppeteer `connect` / chrome-devtools-mcp `--browserUrl` (known working on Chrome 153).
  2. Playwright `connectOverCDP(url, {noDefaults:true})` once the handshake timeout is
     re-diagnosed under `DEBUG=pw:protocol`.

  The `chrome://inspect` / `connectOverCDP('chrome')` path is for the human's daily browser only,
  never the pool.
- **Keep the per-alias `--user-data-dir` model.** Reject `--profile-directory` (one process exposes
  all accounts) and anti-detect products (Multilogin, GoLogin, AdsPower, Camoufox, patchright):
  their value is evasion, which is the ToS-violating part. Copy the hosted vendors' hygiene
  instead: a single-writer lock, encrypted-at-rest exports, a stable IP per account.
- **Add `needs_login | challenged | paused` statuses and a pre-flight probe** to
  `account_platform_status`. Auth loss and CAPTCHAs are terminal: notify a human, never auto-login
  or solve. Add a global pause file and an append-only per-action audit log.
- **Narrow the platform scope on ToS grounds:**
  - Suno forbids multiple free-tier accounts and robots outright, so one paid account at most.
  - OpenAI forbids programmatic Output extraction, so prefer the Images API.
  - For Google, prefer the Gemini/Vertex Veo API.
  - Browser automation of Flow/Vids is a deliberate, documented risk taken only on disposable
    d-012 generation accounts.
- **Enforce d-012 structurally:** a `role` column in the inventory; brand aliases never appear in
  `chrome-profiles.conf`; the pool manager refuses `role = 'brand'`. Generation profiles stay
  logged in to nothing but the target platform, which shrinks the prompt-injection blast radius.
- **Treat `storageState` exports as short-lived same-machine snapshots** (DBSC is coming to macOS
  Chrome and binds Google cookies to the Secure Enclave). The durable backup is a closed-browser
  copy of the profile dir plus the human re-login runbook. Exports live `chmod 600` outside any
  repo.

---

## Part C — OS-level automation + resource-aware scheduling on macOS

Slice C of the #150 research (questions 4 and 5). Target machine, verified locally on 2026-10-01:
Apple M4 Max, 14 cores (10 performance + 4 efficiency), 36 GiB RAM, macOS 26.6.2 (25G83). It is
also the user's daily workstation.

Commands used: `sysctl -n hw.memsize hw.ncpu machdep.cpu.brand_string hw.perflevel0.logicalcpu
hw.perflevel1.logicalcpu` and `sw_vers`.

Confidence tags: ✅ primary source or verified locally · 📄 secondary · ⚠ unverified or inference.

The substrate spec (`docs/superpowers/specs/2026-09-17-multi-account-browser-automation-substrate-design.md`
§2, §3.2 and §7) already requires the design to be "resource-aware by construction": profiles
launch on demand into a bounded pool, and the cap should be "tuned empirically … not guessed". This
document supplies the sensors, the scheduler options, and a governor design that makes that cap
dynamic.

---

### 1. What is already on this Mac (local inventory)

| Item | State | Evidence |
|---|---|---|
| Hammerspoon.app 1.1.1 (latest release 2026-02-26) | installed, `~/.hammerspoon/init.lua` (59 lines) loads `hs.ipc`; `hs` CLI at `/opt/homebrew/bin/hs` | ✅ `ls /Applications`, `which hs`, `grep hs.ipc ~/.hammerspoon/init.lua`, `gh api repos/Hammerspoon/hammerspoon/releases/latest` |
| `osascript`, `shortcuts`, `caffeinate`, `taskpolicy`, `powermetrics` | present (system) | ✅ `which …` |
| OBS, DaVinci Resolve, Blender, Chrome, Raycast | installed | ✅ `ls /Applications` |
| Lume / Tart / cua / pueue | **not installed** | ✅ `which lume tart cua pueue` → not found |
| 41 user LaunchAgents | 7 already use `ProcessType`, `LowPriorityIO` or `Nice` | ✅ `ls ~/Library/LaunchAgents`, `grep -l -E "ProcessType\|LowPriorityIO\|Nice"` |
| **Idle-gate prior art**: `com.bm.screenshot-idle.plist` runs `~/bin/screenshot-idle-gate.sh` every 60 s (`StartInterval`). The script reads `HIDIdleTime` and fires an n8n webhook once per away-period when idle is at least 900 s, re-arming once idle drops below 60 s. | live | ✅ `plutil -p ~/Library/LaunchAgents/com.bm.screenshot-idle.plist`, `cat ~/bin/screenshot-idle-gate.sh` |
| Background load right now: screenpipe, cloudflared, GitHub Actions runners, openclaw, plus about 83 Chrome processes using about 9.4 GB RSS (75 renderers, about 113 MB average) | live | ✅ `ps -axo rss=,command= \| grep "Google Chrome"` (summed) |

**Takeaway:** the idle-gate pattern (launchd tick → read sensor → once-per-period latch) already
works on this machine. The governor should generalise it, not invent something new.

---

### 2. OS-level automation options and their MCP surfaces

| Tool | What it drives | Programmatic or MCP surface | Focus behaviour | Notes |
|---|---|---|---|---|
| **AppleScript / JXA** via `osascript` | Scriptable apps (Finder, Chrome's AppleScript dictionary, Resolve is *not* well covered), and System Events UI scripting | `osascript -l JavaScript -e …`; JXA can call Cocoa through `ObjC.import` (verified: read `NSProcessInfo.thermalState` this way) | Apple Events do not need focus; System Events UI scripting usually does | ✅ local run. `steipete/macos-automator-mcp` (884★, MIT) wraps AppleScript/JXA plus a script knowledge base for MCP, but **the repo is archived** (`gh api repos/steipete/macos-automator-mcp --jq .archived` → `true`, last push 2026-09-13) |
| **Shortcuts CLI** | User-built Shortcuts | `shortcuts run <name> --input-path - --output-path -` (stdin and stdout) | depends on the shortcut | ✅ `man shortcuts`. Shortcuts can only be authored in the GUI, so this is a thin escape hatch, not a substrate |
| **Hammerspoon** (16.2k★, MIT) | Lua with access to windows, apps, the HID layer, power and caffeinate events, HTTP | `hs -c '<lua>'` CLI via `hs.ipc`; `hs.httpserver.new` can expose a local HTTP endpoint; `hs.task.new` runs subprocesses | windows and apps can be focused or unfocused explicitly | ✅ bundled `docs.json`: `hs.host.idleTime` ("Returns the number of seconds the computer has been idle"), `hs.caffeinate.watcher` (`screensDidLock`, `screensaverDidStart`, `systemWillSleep`), `hs.battery.powerSource`, `hs.application.watcher.activated`. No official MCP server; Hammerspoon is best used as an **event source** (lock, sleep, app-focus) feeding the governor |
| **launchd** | Process supervision and timing | plist keys `StartCalendarInterval`, `StartInterval`, `ProcessType`, `Nice`, `LowPriorityIO`, `LowPriorityBackgroundIO`, `ThrottleInterval` | n/a | ✅ `man launchd.plist`, details in §4 |
| **Accessibility API (AXUIElement)** | Any app's UI tree (Resolve, OBS, Blender UI) | C or Swift; consumed through Peekaboo or cua-driver rather than directly | reading the tree needs no focus; synthetic input depends on the tool | ✅ `AXUIElement.h` (`developer.apple.com/documentation/applicationservices/axuielement_h`). Needs the Accessibility TCC grant, plus Screen Recording for screenshots |
| **Peekaboo** (`openclaw/Peekaboo`, formerly `steipete/Peekaboo`; 5.2k★, MIT, v4.7.0, pushed 2026-10-01) | Screen capture, AX inspection, native UI automation; CLI, menu-bar app and MCP | `npx -y @steipete/peekaboo` MCP; `peekaboo see --app X --json` returns a structured UI map | README: "Targeted semantic and typed CLI input uses **background delivery** … so the app does not have to become frontmost"; agents and MCP need "explicit foreground consent" for targetless chords | ✅ `gh api repos/openclaw/Peekaboo/readme`. macOS 15+ |
| **cua-driver** (part of `trycua/cua`, 27.6k★, MIT) | Native macOS apps through AX | `claude mcp add --transport stdio cua-driver -- cua-driver mcp`; `--claude-code-computer-use-compat` mode screenshots one window by `pid` and `window_id` | README: "drives native macOS apps **without stealing focus**". The permission grant attaches to `CuaDriver.app` (TCC follows the responsible app) | ✅ `libs/cua-driver/README.md` |
| Others (smaller, less maintained) | — | `mediar-ai/terminator` (1.6k★, MIT, last push 2026-06), `ashwwwin/automation-mcp` (415★, last push 2025-06), `joshrutkowski/applescript-mcp` (394★, last push 2025-04), `CursorTouch/MacOS-MCP` (188★), `baryhuang/mcp-remote-macos-use` (490★, VNC-based) | — | ✅ `gh api repos/O/R` (stars and push dates as of 2026-10-01). Treat these as stale or secondary |

**For the creative tools specifically, a scripting API beats GUI automation every time.** Resolve
already has a working Lua-bridge MCP in this estate (`mcp__resolve__*`), Blender runs headless
(`packages/blender`), OBS has obs-websocket, and ffmpeg is a CLI. Use AX/vision tools (Peekaboo,
cua-driver) only for the gaps, such as Resolve modal dialogs, which the Resolve MCP's own
instructions note "the bridge cannot answer". This matches the existing memory note "prefer
code/API over GUI".

#### 2.1 Computer-use sandboxes: macOS VMs

| Option | Facts |
|---|---|
| **Lume** (now inside `trycua/cua/libs/lume`; `trycua/lume` redirects to `trycua/cua`) | Apple Virtualization.framework VMs. Unattended install from an IPSW with `sequoia` and `tahoe` presets (`lume create macos-tahoe --ipsw … --unattended tahoe`). Tahoe is "E2E verified from a local IPSW". ✅ `libs/lume/README.md` |
| **Tart** (7.3k★) | Virtualization.framework macOS and Linux VMs on Apple Silicon. **Licence is FSL-1.1-ALv2 (Fair Source), not OSI open source**, with "Copyright 2022-2026 OpenAI". The docs link to `github.com/openai/tart`, which suggests a change of ownership. ✅ `gh api repos/cirruslabs/tart/license`, `docs/faq.md`. The FAQ says a headless VM needs an auto-login GUI session or `security unlock-keychain` for the login keychain, which matters for Chrome cookie encryption |
| **Apple's 2-VM licence limit** | macOS Tahoe 26 SLA §2B(iii): "up to two (2) additional copies or instances … within virtual operating system environments on each Apple-branded computer … for purposes of: (a) software development; (b) testing during software development; (c) using macOS Server; or (d) personal, non-commercial use." It also excludes "service bureau, time-sharing … relay service". ✅ `https://www.apple.com/legal/sla/docs/macOSTahoe.pdf`, quoted from the downloaded PDF via `pdftotext` |
| **The limit is technically enforced** | `VZError.Code.virtualMachineLimitExceeded`: "Unable to create an additional VM." (macOS 12+). ✅ `developer.apple.com/tutorials/data/documentation/virtualization/vzerror/code/virtualmachinelimitexceeded.json`. The "2 macOS guests at once; Linux guests unaffected" detail and a kernel `hv_apple_isa_vm_quota` are 📄 `khronokernel.com/macos/2023/08/08/AS-VM.html` and UTM issue #5563 |

**Can a VM run Chrome automation without stealing the user's screen or focus?** Yes, in principle.
The guest has its own WindowServer, and input goes to the guest framebuffer, not the host. That is
the point of Lume and Tart in CI. ⚠ This is inference from the architecture; this machine has not
tested it.

The costs:

1. **At most 2 concurrent macOS guests**, so a VM does not scale "one per account". It can host
   one isolated "automation desktop" running several Chrome profiles.
2. **Licence purpose.** Automated *commercial content production* fits none of (a) to (d) cleanly.
   "Personal, non-commercial" is doubtful once the north star is income. ⚠ This is a legal reading,
   not legal advice. Flag it in the RFC.
3. RAM. Each guest needs its own macOS plus Chrome, likely 6 to 8 GB or more out of 36 GB. ⚠ This
   is an estimate, not a measurement.
4. Logins and keychains are per guest, which is in fact a *benefit* for account isolation.
5. Linux guests have no 2-VM limit (📄) and no Apple licence issue. A Linux VM or container running
   Chrome under Xvfb or noVNC is the cheaper "don't touch my screen" sandbox for *browser-only*
   jobs. Native macOS apps (Resolve, OBS) cannot move there.

**Non-VM focus avoidance on the host.** Drive Chrome over CDP, which needs no OS focus at all, and
the native apps through scripting APIs. Use background-delivery AX tools (Peekaboo, cua-driver)
only as a fallback.

One caveat about attaching to an already-running Chrome: Chrome throttles background and occluded
windows unless it was launched with `--disable-background-timer-throttling`,
`--disable-backgrounding-occluded-windows` and `--disable-renderer-backgrounding`. Puppeteer and
Playwright pass all three by default (✅ `puppeteer-core/src/node/ChromeLauncher.ts` L225–238;
`playwright-core/src/server/chromium/chromiumSwitches.ts` L59–78). An *attached* daily-driver
Chrome won't have them, so jobs in a hidden window may stall on timers. ⚠ This is inference; a
spike should test it.

---

### 3. Resource sensors (read from code, no root)

All values below were read on this Mac on 2026-10-01 with the system on AC power, idle about
160 s, and thermal state nominal.

| Signal | Command or API | Sample output | Notes |
|---|---|---|---|
| **Memory pressure level** | `sysctl -n kern.memorystatus_vm_pressure_level` | `1` | 1 = normal, 2 = warn, 4 = critical (⚠ value mapping from xnu `kern_memorystatus`, not in a man page). The best single RAM gate |
| Memory "free %" | `memory_pressure -Q` → "System-wide memory free percentage: 75%"; `sysctl kern.memorystatus_level` → `75` | 75 | ✅ `man memory_pressure`. **Misleading on its own:** at the same moment `top -l 1` showed `PhysMem: 34G used … 780M unused` and `sysctl vm.swapusage` showed **10.3 GB swap used**. "Free" counts inactive and purgeable pages |
| Swap and compressor trend | `sysctl -n vm.swapusage`; `vm_stat` (page-ins, page-outs, "Pages occupied by compressor") | 10300M used | ✅ local. Gate on the *rate* of swapouts between ticks, not the absolute value |
| CPU | `sysctl -n vm.loadavg` → `{ 3.35 3.60 3.89 }`; `top -l 1 -n 0` → `81.0% idle`; perf vs efficiency cores via `hw.perflevel{0,1}.logicalcpu` (10 and 4) | — | ✅ local. Normalise load by the 10 performance cores |
| **Thermal** | `NSProcessInfo.processInfo.thermalState` (`nominal`, `fair`, `serious`, `critical`; Apple: serious = "The thermal state is high", critical = "significantly impacting the performance … needs to cool down"). From shell: `osascript -l JavaScript -e 'ObjC.import("Foundation"); $.NSProcessInfo.processInfo.thermalState'` → `0` | 0 | ✅ Apple doc JSON plus a local run. `pmset -g therm` → "No thermal warning level has been recorded" (✅ `man pmset`: "thermal conditions that affect CPU speed") |
| Low Power Mode | `NSProcessInfo.isLowPowerModeEnabled` (macOS 12+) → `false`; `pmset -g` `powermode 0` | false | ✅ |
| **AC or battery** | `pmset -g ps` → "Now drawing from 'AC Power' … 100%; charged"; `hs.battery.powerSource()` | AC | ✅ |
| **User idle** | `ioreg -c IOHIDSystem -d 4 \| awk '/HIDIdleTime/{print int($NF/1e9);exit}'` (nanoseconds → seconds; ran in 4 ms); `hs.host.idleTime()` | 160 s | ✅ local plus Hammerspoon docs |
| Screen locked or asleep | `hs.caffeinate.watcher` events `screensDidLock` and `systemWillSleep` | — | ✅ Hammerspoon `docs.json` |
| Existing sleep assertions | `pmset -g assertions` (e.g. `caffeinate` holding `PreventUserIdleSystemSleep`); `pmset -g` → "sleep 1 (sleep prevented by caffeinate, coreaudiod, Resolve, powerd)" | — | ✅. Note that Resolve holds a sleep assertion while open |
| Detailed power and thermal | `powermetrics` | — | ✅ present, but **requires root**, so it is out of scope for an unprivileged governor |

#### 3.1 Per-process limits

| Mechanism | What it does | Source |
|---|---|---|
| `taskpolicy -c utility\|background\|maintenance` (QoS clamp), `-b` (`PRIO_DARWIN_BG`), `-d throttle` (disk I/O), `-m <MiB>` (memory limit), `-p <pid>` (change a running process, `-b`/`-B` to move in or out of background) | Children inherit the policy. Ideal for ffmpeg, Blender and render jobs. `PRIO_DARWIN_BG` on Apple Silicon tends to push work onto efficiency cores (⚠) | ✅ `man taskpolicy` |
| launchd `ProcessType=Background` | "resource limits … intended to prevent them from disrupting the user experience"; `Standard` is equivalent to unset and still gets "light resource limits … throttling its CPU usage and I/O bandwidth"; `Interactive` has none | ✅ `man launchd.plist` |
| launchd `Nice`, `LowPriorityIO`, `LowPriorityBackgroundIO` | nice(3) value; low-priority filesystem I/O | ✅ `man launchd.plist`. The man page says `ProcessType` "is preferable to" `Nice` and the resource-limit keys |
| `nice`/`renice` | Classic priority control; weaker than QoS on macOS | ✅ `man nice` |
| App Nap | macOS naps occluded or invisible apps; opt out per app with `NSProcessInfo.beginActivity(options:reason:)` or `defaults write <bundle> NSAppSleepDisabled -bool YES` | 📄 Apple Energy Efficiency Guide (archive), `developer.apple.com/library/archive/documentation/Performance/Conceptual/power_efficiency_guidelines_osx/AppNap.html` |
| `caffeinate -i -w <pid>` / `-s` (AC only) | Holds an idle-sleep assertion for the life of a job. `-s` "is valid only when system is running on AC power" | ✅ `man caffeinate`. Programmatic equivalent: `IOPMAssertionCreateWithName` ("Dynamically requests a system behavior from the power management system", ✅ Apple doc JSON) |

**Important trap:** putting *Chrome* under `ProcessType=Background` or `taskpolicy -b` will make
browser jobs slow and may push them into timeouts. Apply the clamp to CPU-heavy *post-processing*
(ffmpeg, Blender, Resolve render), not to the interactive browser. ⚠ Inference.

#### 3.2 Chrome memory per profile

Measured locally (✅ `ps`): the user's live Chrome has 83 processes using about 9.4 GB RSS in
total, with 75 renderers averaging about 113 MB. RSS double-counts shared pages, so this is an
**upper bound**. Each additional *profile instance* (separate `--user-data-dir`) adds a browser
process, a GPU process, a network service and at least one renderer per tab. A practical planning
figure for one generator tab per profile is **about 0.5 to 1.5 GB**. AI generator tabs (video
previews, WebGL canvases) sit at the top of that range. ⚠ This is an estimate. **Measure it in
Phase 2:** sample `ps -o rss` grouped by `--user-data-dir` per pool slot. I did not find an official
per-profile figure from a primary Chromium source.

---

### 4. Scheduling: "run on spare capacity, at the right time"

#### 4.1 Timing primitives

* **launchd `StartCalendarInterval`** has crontab-like semantics. Unlike cron, a calendar job
  missed during sleep runs on wake (⚠ documented in Apple's archived "Scheduling Timed Jobs"
  guide, not re-verified). **`StartInterval`** firings missed during sleep are dropped "due to
  shortcomings in kqueue(3)". ✅ `man launchd.plist`.
* **`ThrottleInterval`** defaults to "not … spawned more than once every 10 seconds". ✅
* **Hammerspoon events** (`screensDidLock`, `systemWillSleep`, `application.watcher.activated`)
  give a push signal: "the user just left" or "the user just opened Resolve, so back off". ✅

#### 4.2 Job queues (Bun/TS plus Postgres; stars from `gh api repos/O/R`, 2026-10-01)

| Project | ★ | License | Infra | Fit |
|---|---|---|---|---|
| **pg-boss** (`timgit/pg-boss`) | 4,010 | MIT | **Postgres only**; README: "Node 22.12 or higher, **or Bun**" | `SKIP LOCKED`, retries with exponential backoff, dead-letter queues, priority, cron and RRULE schedules, deferral, "queue storage policies … rate limiting, debouncing, and concurrency", LISTEN/NOTIFY, a dashboard package. ✅ README. **Best fit**: it reuses the self-hosted Supabase Postgres |
| **graphile-worker** | 2,403 | MIT | Postgres only | Named queues run in series, `job_key` dedupe, `run_at`, crontab, retries (default 25 over about 3 days), LISTEN/NOTIFY. Docs say Node. ✅ `worker.graphile.org/docs`. Bun support ⚠ unverified |
| BullMQ | 9,462 | MIT | **Redis** | A new stateful service on a bind-mount-sensitive machine. Skip |
| Temporal | 23,399 | MIT | Temporal server and its own database | Durable workflows; heavy for one Mac |
| Inngest | 5,903 | **SSPL, Apache-2.0 future** (✅ LICENSE) | dev server or cloud | Overkill and licence-encumbered |
| Trigger.dev | 16,451 | Apache-2.0 | its own platform stack | Overkill for local |
| **pueue** | 6,356 | Apache-2.0 | Rust daemon | Shell-job queue with groups and per-group parallelism. A good *stopgap* for ffmpeg and Blender batches; not installed |

#### 4.3 Where Claude Code fits

* **`claude -p` headless** (✅ `code.claude.com/docs/en/headless`): it exits non-zero on failure,
  `--output-format json` includes `total_cost_usd`, and `--json-schema` gives structured output.
  `--permission-mode` / `--permission-prompts none` support unattended runs. `--bare` skips hooks,
  MCP and CLAUDE.md, so MCP servers must be passed explicitly with `--mcp-config`. SIGTERM exits
  with 143 and kills child Bash trees. That makes it a well-behaved **job body** a queue worker can
  spawn and time out.
* **Scheduling options** (✅ `code.claude.com/docs/en/scheduled-tasks`):
  * Cloud Routines have a 1 h minimum and run from a fresh clone **with no local files or
    browser**, so they are useless for Chrome jobs.
  * Desktop scheduled tasks run locally with a 1 min minimum.
  * `/loop` and `CronCreate` are session-scoped, carry up to 30 min of jitter on recurring tasks,
    and expire after 7 days.

  **None of them is resource-aware.** The right split is that the *queue plus governor* owns *when*
  and Claude is invoked *per job* (`claude -p` or the Agent SDK) for steps that need judgment.
* **Hooks** (`SessionStart` and `SessionEnd`) can register or release a pool slot. ⚠ Design idea.

---

### 5. Governor design sketch

A small Bun process (`apps/agent/governor` or an eve tool), supervised by a launchd LaunchAgent
with `ProcessType=Background` (the governor itself is cheap). It **does not run jobs**. It
publishes a capacity budget, and the queue workers consult it before claiming work.

#### 5.1 Inputs (sampled every 15 s, all unprivileged)

| Input | Source | Cost |
|---|---|---|
| `idleSec` | `ioreg -c IOHIDSystem` HIDIdleTime (or a Hammerspoon push) | about 4 ms |
| `locked` / `asleepSoon` | Hammerspoon `caffeinate.watcher` → POST to the governor | event |
| `memLevel` (1, 2 or 4) plus `swapoutRate` | `sysctl kern.memorystatus_vm_pressure_level`, `vm_stat` delta | cheap |
| `thermal` (0 to 3), `lowPower` | JXA one-liner, or a 20-line Swift helper that subscribes to `thermalStateDidChangeNotification` | cheap |
| `onAC`, `battPct` | `pmset -g ps` | cheap |
| `load1 / perfCores` | `sysctl vm.loadavg`, `hw.perflevel0.logicalcpu` | cheap |
| `focusApp` | `hs.application.watcher` (e.g. Resolve, OBS or Blender frontmost means a creative session) | event |
| `window` | config: night window (e.g. 01:00–07:00) plus "never" windows (recording slots) | — |
| `quota[platform][account]` | Postgres: jobs or credits used per rolling 24 h vs the configured cap; per-account cooldown after error or captcha | query |

#### 5.2 Decision → a budget, not a boolean

```
mode =
  PAUSE   if memLevel>=4 || thermal>=3 || (!onAC && battPct<30) || lowPower || OBS recording
  DEFER   if memLevel==2 || thermal==2 || swapoutRate>θ || focusApp∈{Resolve,OBS,Blender} && idleSec<300
  NIGHT   if window==night && onAC                      → browserSlots=4, renderSlots=2
  AWAY    if idleSec>=900 || locked                     → browserSlots=3, renderSlots=1
  ACTIVE  else (user at keyboard)                       → browserSlots=1 (headless/CDP only), renderSlots=0
```

Hysteresis prevents flapping: entering AWAY needs idle ≥ 900 s, and leaving it happens below 60 s,
the same arm/re-arm latch already in `screenshot-idle-gate.sh`. Downgrades must hold for at least
2 consecutive ticks before upgrading again. The slot numbers are **starting values** to be tuned
from Phase 2 measurements (spec §7).

#### 5.3 How it gates the browser-job queue

1. The governor writes `capacity(mode, browser_slots, render_slots, reason, at)` to Postgres and
   `NOTIFY`s on change. Every transition is logged, so "why didn't my job run?" can be answered.
2. Workers use pg-boss queues `browser.<platform>` and `render`. Before `fetch`, a worker checks
   `running(browser) < browser_slots` **and** the per-account quota or cooldown (using pg-boss's
   singleton/throttle policies, or a `SELECT … FOR UPDATE SKIP LOCKED` on an `account_lease` row).
   Otherwise it does not claim. The job stays queued, so no retry budget is burned.
3. On **PAUSE or DEFER while running**:
   * Browser jobs get a cooperative checkpoint signal. Generators are mid-request, so let the
     current step finish, then release the lease and close the *profile instance* (not the user's
     Chrome).
   * Render jobs get `taskpolicy -b -p <pid>`, or SIGSTOP and SIGCONT for ffmpeg.
4. Every job runs under `caffeinate -i -w <pid>`, so the Mac doesn't sleep mid-generation but can
   sleep when the queue drains. Use `-s` only on AC.
5. Render and post-processing jobs launch under `taskpolicy -c utility` (or `background` in ACTIVE
   mode). Browser instances stay unclamped.
6. Jobs that need judgment spawn `claude -p --bare --mcp-config … --output-format json
   --permission-prompts none` with a wall-clock timeout. The worker records `total_cost_usd` on the
   job row.

---

#### Implications for RFC #43

- **Make the pool cap dynamic, not a constant.** Spec §3.2's "at most 4 Chrome instances" becomes
  the NIGHT ceiling. The governor lowers it to 3, 1 or 0 by mode (ACTIVE, AWAY, PAUSE), driven by
  `kern.memorystatus_vm_pressure_level`, `thermalState`, AC power and HIDIdleTime, all readable
  without root (verified on this Mac).
- **Never gate on "free RAM %".** This machine reported 75% "free" while having 780 MB truly unused
  and 10.3 GB of swap. Gate on the pressure level plus the swap-out rate.
- **Use pg-boss on the existing Supabase Postgres** as the job queue (MIT, explicitly supports Bun,
  `SKIP LOCKED`, retries with backoff, dead-letter queues, cron, rate and concurrency policies).
  Don't add Redis (BullMQ) or a workflow server (Temporal, Inngest, Trigger.dev). Per-account
  quotas and cooldowns live as lease rows next to the account inventory.
- **Supervise everything with launchd and generalise `screenshot-idle-gate.sh`.** The once-per-away-period
  latch with re-arm hysteresis is proven locally. Add Hammerspoon as an *event source* (lock,
  sleep, "Resolve/OBS frontmost") rather than as an automation layer.
- **Drive Chrome over CDP and creative apps through their scripting APIs** (Resolve Lua MCP,
  headless Blender, obs-websocket, ffmpeg). Reserve AX/vision MCPs for gaps: Peekaboo (MIT, active,
  background delivery) or cua-driver (MIT, "without stealing focus"). Do not adopt the now-archived
  macos-automator-mcp.
- **macOS VMs are not the multi-account scaling answer.** Apple enforces at most 2 concurrent macOS
  guests (`VZError.virtualMachineLimitExceeded`; SLA §2B(iii)), and the SLA's permitted purposes do
  not obviously cover commercial production. Tart is now FSL (Fair Source) licensed. If isolation
  from the user's screen is needed, prefer a Linux container or VM running Chrome under Xvfb for
  browser-only jobs, and record the macOS-VM licence question as an explicit RFC risk.
- **Clamp post-processing, not the browser.** Run ffmpeg, Blender and Resolve renders under
  `taskpolicy -c utility` (or a `ProcessType=Background` agent) and wrap every job in
  `caffeinate -i -w <pid>`. When attaching to a running Chrome, spike-test whether background and
  occluded-window throttling stalls jobs, because Playwright and Puppeteer's
  `--disable-background*` flags only apply when *they* launch Chrome.
- **Claude Code is a job body, not the scheduler.** Built-in schedulers (Routines, Desktop tasks,
  `/loop`) are not resource-aware, and cloud Routines can't reach local Chrome. Workers invoke
  `claude -p --bare --output-format json` per judgment step, with a timeout and cost capture.
