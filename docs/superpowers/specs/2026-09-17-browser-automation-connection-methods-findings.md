# Browser automation connection methods — findings

**Date:** 2026-09-17. Feeds RFC #43 / discussion #44 (multi-account browser automation
substrate). Confidence tags: ✅ verified directly on this machine tonight (CLI `--help` output,
live test results) · 📄 reported/documented elsewhere, not independently re-verified here.

Context: Phase 0 (one deterministic script, one platform — ChatGPT images — against an
already-configured account) hit real connection problems building it live tonight. This
resolves the confusion about which of three connection methods actually does what.

## 1. Playwright's `chromium.connectOverCDP()`

> **Correction, 2026-10-01 (#112, research #150).** Two conclusions in this section were wrong:
>
> 1. **The `connectOverCDP` timeout is a Bun problem, not a Chrome 153 one.** The same
>    `connectOverCDP("http://127.0.0.1:9227")` times out in the WebSocket handshake under Bun 1.3.14,
>    but attaches in ~50 ms under Node 24 against the same running Chrome.
> 2. **`launchPersistentContext` is not a safe workaround on a real profile.** Playwright always
>    adds `--use-mock-keychain` and `--password-store=basic` on macOS, so the profile's
>    Keychain-encrypted cookies can't be decrypted and the account comes up logged out. Running it on
>    `baneshispace` lost that profile's ChatGPT session, and a human had to log in again.
>
> **Current pattern:** `chrome-up` launches real Chrome; the adapter attaches over **raw CDP using
> Bun's native WebSocket** (`apps/agent/adapters/chatgpt-images.ts`). Full analysis:
> `2026-10-01-browser-automation-architecture-research.md`.


✅ **Requires Chrome to be launched with `--remote-debugging-port` from a cold start.** Cannot
attach to an already-running instance that wasn't started with that flag — the browser has to be
fully quit and relaunched with it present from the beginning. Not a workaround-able limitation;
this is how the CDP debugging port gets opened in the first place for this connection style.

✅ **Also has a real, separate compatibility problem, independent of the above**: live-tested
tonight against this machine's Chrome (`153.0.8010.48`) via `playwright-core@1.63.0` —
`connectOverCDP()` timed out after 30s during the WebSocket handshake (`<ws connecting>` step),
even with `--remote-allow-origins="*"` added to the Chrome launch. Confirmed the CDP endpoint
itself was fully healthy at the time — a raw WebSocket JSON-RPC call
(`Browser.getVersion` via a plain `new WebSocket(...)`) succeeded instantly against the exact
same debugger URL Playwright was failing to reach. So this is a `playwright-core`-specific
handshake incompatibility with this Chrome build, not a Chrome config or network issue.

✅ **Workaround found and verified**: `chromium.launchPersistentContext(profileDir, {
executablePath, headless: false })` — Playwright owns the browser process directly instead of
attaching to a separately-running one — connects cleanly against the same profile directories
and preserves whatever login session already exists there. This is what Phase 0's script now
uses instead of `connectOverCDP`.

## 2. `chrome-devtools-mcp` (this session's `chrome-real` tool) — the actually-useful third option

✅ **This is Google's own official Chrome DevTools MCP server**, configured in this session as
`chrome-real` with the `--autoConnect` flag. Confirmed via its own `--help` output:

> `--autoConnect`: automatically connects to a browser (**Chrome 144+**) running locally from the
> user data directory identified by the channel param (default channel is stable). **Requires the
> remote debugging server to be started in the Chrome instance via
> `chrome://inspect/#remote-debugging`.**

**This is a genuinely different, better mechanism than method 1**: modern Chrome has an
in-browser toggle (`chrome://inspect/#remote-debugging`) that opens the CDP debugging port on an
**already-running instance**, no quitting, no command-line flag needed at launch. This machine's
Chrome (`153.0.8010.48`) is well past the `144+` requirement.

✅ Also supports the classic explicit-endpoint modes (`--browserUrl`, `--wsEndpoint`) for
connecting to an instance that *was* launched with the flag — same shape as method 1's connection
target, but implemented on Puppeteer rather than `playwright-core`, so the specific handshake
incompatibility found in §1 may not apply here (not independently tested against this Chrome
build in this pass — worth confirming before relying on it).

## 3. Separate `--user-data-dir` profile directories

✅ **Confirmed behavior, live-tested**: a genuinely separate/new profile directory starts
**completely fresh** — no cookies, no login session, nothing carried over. This is isolation
working as designed (verified against the secondary-account alias's freshly-split profile from
`~/smart-standalone-harvestor` — landed on ChatGPT's logged-out state, "Log in / Sign up for
free"), not a bug. Every new isolated profile pays a one-time manual-login cost, same "login is
never automated" rule already established by `creditmill`'s design.

⚠ **Real risk, not yet tested but worth stating plainly**: pointing an automation launcher's
`--user-data-dir` directly at the **live, real default Chrome profile** (not a copy) risks
profile-lock conflicts or automation-oriented flags stripping preferences on the actual daily
browser. Every method here should target either (a) a genuine separate copy, or (b) the real
profile via method 2's attach-to-running-instance mechanism — never a fresh launch pointed
straight at the real profile's directory.

## Two distinct use cases, not one — worth keeping separate going forward

- **(a) Quickly using whatever's already logged in, right now** — no new login needed, no
  isolation required. **Method 2** (`chrome-devtools-mcp` / `chrome-real`'s `--autoConnect`,
  after enabling `chrome://inspect/#remote-debugging` once) is the right tool.
- **(b) The actual multi-account pool at scale** (RFC #43's end state — many accounts, usable
  simultaneously, owner-isolated) — **method 3** is still required; the one-time-login-per-profile
  cost is inherent to true isolation and doesn't go away by picking a different connection method.

Method 1 (Playwright `connectOverCDP`) doesn't currently have a clear use case here given its
live-confirmed incompatibility with this machine's Chrome build — `launchPersistentContext`
covers what it was meant to do for case (b), and method 2 covers case (a) more directly than
`connectOverCDP` ever would have.
