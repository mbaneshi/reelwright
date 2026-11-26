# DaVinci Resolve 21.1 FREE — what can be scripted, and how an outside agent could drive it

Date: 2026-10-01. Status: research only, no code, nothing changed in Resolve. Issue #105.

**Question.** On this Mac (DaVinci Resolve **21.1.0 build 17, free edition**, not Studio), what
scripting does the free edition still allow? Why don't our Python scripts show up in
Workspace > Scripts? And is there a sound way for Claude Code in a terminal to control the free
edition?

Every claim below links to the file, forum post or repo that backs it. "Staff" means a forum post
from an account marked *Blackmagic Design*. "Secondary" marks blogs and press coverage.
**(inference)** marks my own reasoning, and **not verified** marks anything I could not confirm.

---

## 1. Summary

- **Python is gone from the free edition in 21.1, on purpose.** The installer's own release notes
  say: "Advanced scripting now requires DaVinci Resolve Studio" and "We have moved the ability to
  script in Python to the Studio version. The Python API was being used to hack studio features
  into the free version" [L6]. The CHANGELOG line "Built-in Python support for script menu and
  console scripts" [L2] ships in the developer docs that both editions share. On free, it does not
  apply.
- **This explains our symptom exactly.** Our `.lua` script is listed in the Scripts menu and our
  `.py` twin is not (verified on this machine, 2026-10-01). Reports from Fedora, Windows and macOS
  on free 21.1 show the same split [W10, W21]. File permissions, quarantine and folder names are
  not the cause.
- **Studio-only, and long before 21.1:** external/terminal scripting (`scriptapp("Resolve")` from
  outside the app returns None), documented as Studio-only since at least Resolve 16
  [W4, W3, L1]; UIManager GUI scripts, since 19.1 [W1, W2]; and Workflow Integrations
  (Electron/JS) [L4, W8]. Studio 21.1 also has a **native MCP server** that Claude Code can use.
  Blackmagic's release does not name an edition for it, but the press says it is Studio-only
  [W7, W19 secondary].
- **What is left on free 21.1 is Lua running inside the app.** The Console takes Lua with a live
  `resolve` object [W10, W13]. Lua scripts launched from Workspace > Scripts also run on build
  21.1.0.17 (our build), but inside a sandbox: `print` output is hidden and `io`, `require` and
  `os.execute` are nil [W12, W14, W21]. Two reports on build 21.1.0.14 say menu-launched Lua does
  nothing at all [W10, W13], so behaviour may differ by build. **Not verified on our machine.**
- **Several projects already drive free 21.1 from an outside agent this way.** A Lua loop runs
  inside Resolve and polls for requests. It reads request files with `loadfile` and sends answers
  back through `Fusion.prefs` (AutoSubs, 4.3k stars [W14]; `saadk408/davinci-resolve-lua-mcp`
  [W12]). Another option is a Console-started Lua loop with an FFI loopback socket
  (`ET-sec/resolve-console-bridge` [W13]). Authors report that Resolve stays responsive while the
  loop runs.
- **Licence:** the 21.1 EULA explicitly allows "an artificial intelligence agent or control
  interface ('Automated Controller')" to operate the software, at your own risk [L7 §4]. It
  forbids using one to "circumvent, disable or attempt to defeat any security mechanism" [L7 §8(a)].
  An FFI socket rebuilds I/O that Blackmagic deliberately stripped from the sandbox, so it sits
  closer to that line than the file-mailbox pattern does **(inference, not legal advice)**.
- **Recommendation:**
  - **Try first:** the file-mailbox Lua bridge pattern on free. It has been measured on our exact
    build, needs no sockets and no FFI.
  - **Fallback that cannot be revoked:** build edits outside Resolve and import them as
    FCPXML/OTIO files.
  - **Durable answer:** Studio ($295 one-time [W8]). It brings back Python, external scripting and
    the native MCP server, and a Blackmagic point release cannot take them away.

## 2. What the free version allows in 21.x

| Capability | Free 21.1 | Studio 21.1 | Source |
|---|---|---|---|
| Workspace > Console, Lua | Yes. A single Lua console with no Py3 tab; `resolve`, `fusion` and `bmd` are injected | Yes (Lua + Python) | [W10] (comments by neojakey and liquidguru), [W13] |
| Workspace > Console, Python 3 | **No** (no Py3 tab) | Yes, bundled Python 3.14 | [L6], [L2], [W10] |
| Scripts menu lists `.lua` | Yes | Yes | verified locally; [W10], [W12] |
| Scripts menu lists `.py` | **No.** Silently skipped, no error | Yes | verified locally; [L6], [W10], [W21 secondary] |
| Scripts-menu Lua actually executes | Yes on 21.1.0.17, in a sandbox (`print` hidden; `io`, `require`, `package`, `os.execute`, `ffi` nil). Two reports on 21.1.0.14 say it does nothing | Yes | [W12], [W14], [W21]; contrary: [W10] (fjalaf, liquidguru), [W13]. **Not verified locally** |
| Lua sandbox in the Console | `io`, `require`, `package`, `debug` nil; `ffi`, `bit`, `jit`, `loadfile`, `dofile`, `bmd.wait`, `bmd.fileexists`, `bmd.readstring`/`writestring` present; `os` without `execute` | n/a | [W13] (21.1.0.14 macOS), [W10] (liquidguru, Windows 21.1.0.14) |
| Render start/end scripts (Deliver > Advanced) | **Not verified.** The README lists the feature without naming an edition. For Python it is presumably gone **(inference)** | Yes | [L1] |
| Fusion in-tool scripts / expressions | **Not verified on 21.1 free** | Yes | [L1] "Composition Logic" |
| UIManager GUI windows (`fusion.UIManager`, `bmd.UIDispatcher`) | **No**, since 19.1 | Yes | [W1] (staff), [W2] (staff) |
| Workflow Integrations (Electron/JS plugins, WI scripts) | **No.** The docs address "DaVinci Resolve Studio" only | Yes | [L4], [W8], [W1] |
| External scripting (terminal, `fuscript`, own Python): None / Local / Network | **No.** The preference does not exist in free | Yes, port 1144 | [L1], [W3] (staff), [W4] (staff) |
| Native MCP server (File > Setup AI Assistants) | No (press reports) | Yes | [W7] (no edition stated), [W19] secondary, [W20] secondary |
| Studio-only API calls (AI analysis, transcription, etc.) | Return False / error | Yes | [L1] "Studio and AI Scripting APIs" |

### Version history (where behaviour changed)

| Version | Change for the free edition | Source |
|---|---|---|
| ≤16 (2020) | Manual: "External Scripting Using: (Resolve Studio only)". Free = Console and in-app scripts only | [W4] staff, quoting manual p.125 |
| 16–18 | In-app scripts worked on free if they reused the injected object (`resolve` / `app:GetResolve()`). Opening a new `scriptapp()` connection failed | [W5] community |
| 18.6 (2024) | Staff: "You will need the Studio version to run scripts from the terminal. For the free version, the Console window from the workspace and the scripts folder are the options available." | [W3] staff |
| 19.0.2 | Workflow Integrations switched to sandboxed Electron | [L4] |
| 19.1 (Nov 2024) | UIManager blocked on free ("You have reached a limitation"). Staff: "UIManager based scripts and workflows need DaVinci Resolve Studio or Fusion Studio to be accessible." | [W1] Peter Chamberlain 2024-11-21, [W2] Brendan Dower 2026-01-05 |
| 20.1 | Workflow Integrations moved to Electron 36 and gained Promise APIs (still Studio) | [L5] |
| 21.0.x | Python scripts in the Scripts menu still ran on free and got the live `resolve` (measured on free 21.0.3.7) | [W9] |
| 21.1 (2026-09-08) | Python moved to Studio; Lua sandboxed; Python 2 dropped; native MCP server (Studio) | [L6], [L2], [W7], [W10] |

## 3. Why a script may not appear in the Scripts menu

### What happened here

- `mbaneshi-hello.py` sits in both `Scripts/Utility` and `Scripts/Edit`. After a full restart it
  is **absent** from the menu.
- `mbaneshi-hello-lua.lua`, sitting in the same two folders, shows up **twice at the menu root**
  (one entry per folder) when you are on the Edit page. The menu root also has Comp / Color /
  Deliver submenus.

All the files carry `com.apple.provenance` and have mode `-rw-r--r--`, because they were written
by a terminal process. The `.lua` copies have the same attributes and still list, so neither the
xattr nor the permissions is what hides the `.py` files [L11].

**Root cause.** On free 21.1 the menu does not enumerate Python at all [L6, W10]. Blackmagic's
release notes only say the Python *ability* moved to Studio. The silent skip is a field
observation from three OSes, not something Blackmagic documented.

A second reason would also have hidden the `.py` files on older builds. Pre-21.1 Resolve on macOS
looks for Python 3 via `PYTHON3HOME`, then `/usr/local/bin/python3` [W9, W11]. On this Mac neither
exists (checked: `launchctl getenv PYTHON3HOME` is empty and `/usr/local/bin/python3` is missing).
`fusionscript.so` in 21.1 also contains the string `ResolvePython`, next to `PYTHON3HOME` and
`/usr/local/bin/python3` [L9]. That suggests 21.1 can also find its bundled interpreter
**(inference)**. Making Python discoverable would therefore not bring `.py` back on free 21.1.

### Menu scan rules (documented)

From the bundled README [L1]:

- Resolve scans the subfolders **on startup**, so a restart is needed after adding files.
- The folders are `Utility` (listed on all pages), `Comp` and `Tool` (Fusion page), and `Edit`,
  `Color`, `Deliver` (those pages). `Deliver` scripts also appear in the render start/end lists.
- On macOS the roots are `/Library/Application Support/Blackmagic Design/DaVinci Resolve/Fusion/Scripts`
  (all users) and `~/Library/Application Support/Blackmagic Design/DaVinci Resolve/Fusion/Scripts`
  (this user). The app bundle has a third, empty tree under `Contents/Resources/Fusion/Scripts`.
  `Fusion.prefs` maps `Scripts:` → `UserPaths:Scripts` with
  `UserPaths: = UserData:;AllData:;Fusion:;ResolveCloud:` [L8], so all roots get merged.

The README does **not** describe the menu layout. That on the Edit page both Utility and Edit
scripts appear at the root, with other pages' folders as submenus, is what we saw here, not a
documented rule. Whether Edit scripts disappear on the Color page is **not verified**.

### Troubleshooting checklist (free 21.1, macOS)

1. **Check the edition and build first.** Run `print(resolve:GetVersionString(), resolve:IsStudio())`
   in the Console [L3]. On free 21.1, stop expecting `.py` to list.
2. **Use `.lua`** with a lowercase extension, in `Fusion/Scripts/Utility` under the user root.
   Fully quit Resolve (Cmd-Q) and relaunch, because the menu is scanned only at startup [L1].
3. **Test with a visible side effect, not `print`.** Menu-launched Lua output is hidden on
   21.1.0.17 [W12, W21], so a `print`-only hello script looks dead even when it ran. Two side
   effects you can see:
   - create a Media Pool bin: `resolve:GetProjectManager():GetCurrentProject():GetMediaPool():AddSubFolder(root, "probe-"..os.time())`;
   - write a Fusion pref with `fusion:SetPrefs("Global.Probe.T", os.time()); fusion:SavePrefs()`, then grep `Fusion.prefs`.
4. **Don't call `bmd.scriptapp("Resolve")` / `Resolve()` in-app.** Use the injected `resolve`
   global. On free, opening a new connection historically failed [W5]. Our hello script already
   falls back correctly.
5. **Don't use `io.*`, `require` or `os.execute`** in menu scripts. They are nil on 21.1 free
   [W12, W14]. Use `bmd.fileexists`, `loadfile` / `dofile` and Fusion prefs instead.
6. **Use the Console when the menu fails.** `dofile("/abs/path/script.lua")` in Workspace >
   Console runs the same file [W10 liquidguru, W13]. The Console is Lua-only: `help` is not a Lua
   global (as seen here). Fusion's `==expr` shorthand **may** work but is **not verified**.
7. **A modal dialog blocks the whole scripting API** until it is closed [W13].
8. **The xattr and permissions are not the cause here.** No source I found says Resolve skips
   files with `com.apple.provenance`, and our `.lua` files with that xattr list fine. The
   quarantine xattr was not present.

## 4. Community landscape

Last activity is GitHub `pushed_at`, pulled 2026-10-01.

| Project | Last push | ★ | Needs | How it connects | Works on free 21.1? |
|---|---|---|---|---|---|
| [samuelgursky/davinci-resolve-mcp](https://github.com/samuelgursky/davinci-resolve-mcp) | 2026-09-30 | 3264 | Studio (external), or free ≤21.0.x via its Python in-app bridge | External API, or an HMAC-signed loopback socket from a `.py` Scripts-menu bridge | Its Python bridge does **not** run on free 21.1; the README says so [W9, W10]. The server is reused by ET-sec's Lua bridge |
| [ET-sec/resolve-console-bridge](https://github.com/ET-sec/resolve-console-bridge) | 2026-09-19 | 2 | Free 21.1 | Lua pasted into the Console (`dofile`), FFI sockets, speaks samuelgursky's protocol | Yes, measured on 21.1.0.14 macOS: 20–90 ms reads, UI responsive at about 13% of one core [W13] |
| [saadk408/davinci-resolve-lua-mcp](https://github.com/saadk408/davinci-resolve-lua-mcp) | 2026-09-29 | 3 | Free 21.1; Node server (packaged for Claude Desktop) | Scripts-menu Lua loop: polls a `next.lua` request file (`bmd.fileexists` + `loadfile`), answers via `fusion:SetPrefs`/`SavePrefs`. No network | Yes, measured on **21.1.0.17** (our build): about 60 ms/call, "Resolve stays responsive" [W12] |
| [tmoroney/auto-subs](https://github.com/tmoroney/auto-subs) | 2026-09-30 | 4302 | Free or Studio | Same file-mailbox + `Fusion.prefs` pattern. Its socket server was dropped for 21.1 | Yes, per its integration doc [W14] |
| [jweisfeld-byte/davinci-resolve-mcp](https://github.com/jweisfeld-byte/davinci-resolve-mcp) | 2026-09-19 | 0 | Free | File-polling Lua bridge (menu or Console) | Tested on 21.0.0.48. It uses `io.open`, which is nil in the 21.1 menu sandbox, so it likely breaks there **(inference)** |
| [hiteshK03/davinci-resolve-mcp](https://github.com/hiteshK03/davinci-resolve-mcp) | 2026-03-28 | 109 | Free ≤21.0 | `CursorBridge.py` HTTP server (port 9876) from the Scripts menu | No: it is a `.py`, and pre-dates 21.1 **(inference)** |
| [wassermanproductions/unofficial-davinci-mcp](https://github.com/wassermanproductions/unofficial-davinci-mcp) | 2026-07-20 | 36 | Studio for live control; free for interchange | External API, or generated FCPXML 1.9 / EDL / LUT files you import | Interchange tier yes (no scripting needed) [W17] |
| [emircbngl/davinci-resolve-mcp-free](https://github.com/emircbngl/davinci-resolve-mcp-free) | 2026-07-29 | 2 | Free | FCPXML/OTIO export + pasteable Lua snippets + macOS Accessibility (osascript) | Interchange yes; the UI-automation claims are **not verified** |
| [apvlv](https://github.com/apvlv/davinci-resolve-mcp), [lordhoell](https://github.com/lordhoell/davinci-resolve-mcp), [Tooflex](https://github.com/Tooflex/davinci-resolve-mcp), [DigitalWorkflowCompany/resolve-mcp](https://github.com/DigitalWorkflowCompany/resolve-mcp) | 2026-04 to 2026-07 | 2–78 | Studio (external scripting) | External API (`fusionscript`) | No |
| [pedrolabonia/pydavinci](https://github.com/pedrolabonia/pydavinci) | 2026-04-01 | 181 | Studio for external use | Python wrapper | No (Python) |
| [X-Raym/DaVinci-Resolve-Scripts](https://github.com/X-Raym/DaVinci-Resolve-Scripts), [VilleOlof/Toolbox](https://github.com/VilleOlof/Toolbox) (archived) | 2025-10 / 2024-09 | 97 / 61 | Mostly UIManager | In-app | UI parts no on free since 19.1 [W2] |
| Reactor (WeSuckLess package manager) | not checked | — | UIManager | In-app | X-Raym's 19.1 thread lists it among broken UI scripts [W2]. **Not verified** |

Notes:

- Every free-21.1 path depends on behaviour **Blackmagic does not document**: the Lua sandbox
  contents and Fusion prefs as a return channel. Each author says a point release could break it
  [W12, W13].
- **Hard-won pitfalls**, recorded by AutoSubs [W14]:
  - Never start a long-lived loop via `fusion:Execute`. It holds Fusion's shared script executor
    for the whole session, which broke macro controls and text focus. `bmd.wait` does not release
    it.
  - Avoid writing prefs while idle. A queued prefs event during shutdown crashed Resolve in
    `FusionApp::PrefsChanged`.
- samuelgursky's design notes add that Resolve's API is not thread-safe, so all calls must be
  serialised [W9 `src/utils/resolve_bridge.py`].

## 5. Ways to drive the free version from outside

| Approach | Works on free 21.1? | Evidence | Risks / effort |
|---|---|---|---|
| (a) Long-running in-app loop with a **localhost socket** | Yes from the **Console** (Lua + FFI); not from the menu (FFI is nil there) | ET-sec measured on 21.1.0.14, UI stays responsive [W13] | Must be pasted into the Console each session. Rebuilds sockets via FFI that the menu sandbox removes, so it is closest to the EULA §8(a)(iv) line **(inference)**. Most likely to be closed next |
| (b) **File mailbox** polled by an in-app Lua loop | **Yes**, from the Scripts menu on 21.1.0.17 | saadk408 on our exact build; AutoSubs in production [W12, W14] | One click per Resolve launch. Writes `Fusion.prefs` on every response (back it up; shutdown-crash caveat [W14]). About 60 ms/call. Low effort: reuse the pattern |
| (c) Fusion scripting / UIManager panels | UIManager **no**; plain Fusion Lua yes (= a or b) | [W1], [W2] staff | UIManager is Studio-only since 19.1. A Fusion "timer/event" mechanism to avoid a polling loop is **not verified**; `bmd.wait` polling is what working projects use |
| (d) Workflow Integrations (Electron) | **No** | [L4], [W8] | Studio only |
| (e) GUI automation (AppleScript / Accessibility / keystrokes) | Possible in principle | Only emircbngl's claims [repo]. **Not verified** how much of Resolve's Qt UI the Accessibility tree exposes | Brittle across UI changes; needs the Accessibility permission; last resort |
| (f) **Interchange files** (FCPXML / OTIO / EDL, LUT `.cube`, SRT) built in code, then File > Import | Yes, no scripting involved | wassermanproductions, emircbngl [W17]; FCPXML 1.8–1.10 and OTIO are supported import/export types [L3] | Needs one manual import per build; no live read-back; rendering is manual (or via a saved render preset) |
| (g) Buy **Studio** | n/a | External scripting [L1], Python [L6], native MCP [W7, W19] | $295 one-time [W8]; the sanctioned, stable path |

## 6. Recommendation for our setup

**Primary (now, on free):** a **file-mailbox Lua bridge** launched from Workspace > Scripts. Copy
the pattern from `saadk408/davinci-resolve-lua-mcp` and AutoSubs, either by reusing saadk408's
server or by writing a small Bun-side client in mytodo.

- It is the only approach measured on our exact build (21.1.0.17).
- It needs no FFI, no sockets and no Python, and does not unlock Studio features. That fits the
  EULA's explicit allowance for Automated Controllers [L7 §4].
- saadk408's server is a stdio Node MCP server. Registering it with Claude Code via
  `claude mcp add` (instead of Claude Desktop) should work but is **not verified**.

**Fallback (cannot be revoked by an update):** generate **FCPXML/OTIO** timelines plus markers and
SRT from mytodo, then import them by hand. Use this if a point release closes the Lua path.

**Upgrade trigger:** if Resolve becomes a daily step in the content pipeline, buy **Studio**. One
licence restores Python, external scripting and the native MCP server, and removes the dependency
on undocumented sandbox behaviour.

**Next steps:**

1. Prove menu-launched Lua actually *executes* on this install, using a side effect rather than
   `print`. Create a bin named `probe-<time>`, or set and save a Fusion pref and grep `Fusion.prefs`
   (checklist item 3). This settles the 21.1.0.14 vs 21.1.0.17 contradiction for us.
2. Back up `~/Library/Application Support/Blackmagic Design/DaVinci Resolve/Fusion/Profiles/Default/Fusion.prefs`
   before running any mailbox bridge.
3. Read `saadk408/.../bridge/resolve_mcp_bridge.lua` in full before installing it (the house rule
   for third-party code that runs inside the editor). Then trial it against a throwaway project.
4. Delete the dead `mbaneshi-hello.py` copies, or keep them only as Studio-era references.
5. Record the decision (free + mailbox vs Studio) in the ledger once step 1 has a result.

## 7. Open questions / not verified

- Whether menu-launched Lua executes on **our** install (21.1.0.17). Two reports say yes, on
  .0.17; two say no, on .0.14.
- Whether render start/end scripts and Fusion in-tool scripts/expressions still run on free 21.1,
  and in which language.
- Whether `ffi` is present in the Console on **macOS** 21.1.0.17. Reports cover macOS and Windows
  21.1.0.14.
- Whether a blocking Lua loop started from the menu runs in-process or as a `fuscript` child.
  Projects report responsiveness but do not state which.
- Blackmagic's own Studio-only statement for the native MCP server. The press release [W7] does
  not name an edition; only secondary press does [W19, W20].
- How menu placement behaves for `Edit/` scripts on other pages.
- Whether any Blackmagic staff post addresses third-party in-app bridges on free 21.1. None found.

## 8. Sources

Local (read 2026-10-01):

- [L1] `/Library/Application Support/Blackmagic Design/DaVinci Resolve/Developer/Scripting/README.md` (Last Updated 31 Aug 2026)
- [L2] `/Library/Application Support/Blackmagic Design/DaVinci Resolve/Developer/Scripting/CHANGELOG.md` (§21.1)
- [L3] `/Library/Application Support/Blackmagic Design/DaVinci Resolve/Developer/Scripting/DaVinciResolveScript.pyi` (`IsStudio`, export types)
- [L4] `/Library/Application Support/Blackmagic Design/DaVinci Resolve/Developer/Workflow Integrations/README.txt`
- [L5] `/Library/Application Support/Blackmagic Design/DaVinci Resolve/Developer/Workflow Integrations/CHANGELOG.txt`
- [L6] `/Applications/DaVinci Resolve/Documents/ReadMe.rtf` (free 21.1 release notes, "Updated September 10, 2026")
- [L7] `/Applications/DaVinci Resolve/Documents/License.rtf` (§4 Automated Controller, §8(a))
- [L8] `~/Library/Application Support/Blackmagic Design/DaVinci Resolve/Fusion/Profiles/Default/Fusion.prefs` (`Paths.Map`, `Script` block)
- [L9] `strings` of `/Applications/DaVinci Resolve/DaVinci Resolve.app/Contents/Libraries/Fusion/fusionscript.so`
- [L10] `/Applications/DaVinci Resolve/DaVinci Resolve.app/Contents/Info.plist` (21.1.0, build 21.1.00017)
- [L11] `ls -l@` of `~/Library/Application Support/Blackmagic Design/DaVinci Resolve/Fusion/Scripts/{Utility,Edit}`

Web:

- [W1] Peter Chamberlain (staff), 2024-11-21 — https://forum.blackmagicdesign.com/viewtopic.php?f=21&t=149311&p=1100366#p1100366
- [W2] "UIManager has been disabled in Resolve Free in v19.1" (X-Raym; Brendan Dower, staff, 2026-01-05) — https://forum.blackmagicdesign.com/viewtopic.php?t=213158
- [W3] "scriptapp("Resolve") returns None" (Shrinivas Ramani, staff, 2024-05-31 / 2024-07-19) — https://forum.blackmagicdesign.com/viewtopic.php?f=12&t=202325
- [W4] "Scripts only run from the console" (Dwaine Maggart, staff, 2020-09-16/18) — https://forum.blackmagicdesign.com/viewtopic.php?f=21&t=121798
- [W5] "Scripting in the free version?" (roger.magnusson, community, 2020) — https://forum.blackmagicdesign.com/viewtopic.php?f=21&t=113252
- [W6] "Python Scripts not showing up in Workspace/Scripts menu" (Resolve 20, 2025) — https://forum.blackmagicdesign.com/viewtopic.php?f=21&t=224266
- [W7] Blackmagic media release, 2026-09-08 — https://www.blackmagicdesign.com/media/partial/release/20260908-03
- [W8] DaVinci Resolve Studio product page (Scripting; Workflow Integration Plug-ins) — https://www.blackmagicdesign.com/products/davinciresolve/studio
- [W9] samuelgursky/davinci-resolve-mcp README "Free edition (in-app bridge)" and `src/utils/resolve_bridge.py` @ f85f1bd — https://github.com/samuelgursky/davinci-resolve-mcp
- [W10] samuelgursky/davinci-resolve-mcp issue #203 and comments — https://github.com/samuelgursky/davinci-resolve-mcp/issues/203
- [W11] samuelgursky/davinci-resolve-mcp issue #182 — https://github.com/samuelgursky/davinci-resolve-mcp/issues/182
- [W12] saadk408/davinci-resolve-lua-mcp README and `bridge/resolve_mcp_bridge.lua` — https://github.com/saadk408/davinci-resolve-lua-mcp
- [W13] ET-sec/resolve-console-bridge README and `docs/HOW_IT_WORKS.md` — https://github.com/ET-sec/resolve-console-bridge
- [W14] tmoroney/auto-subs `Resolve-Integration/README.md` — https://github.com/tmoroney/auto-subs/blob/main/Resolve-Integration/README.md
- [W15] jweisfeld-byte/davinci-resolve-mcp — https://github.com/jweisfeld-byte/davinci-resolve-mcp
- [W16] hiteshK03/davinci-resolve-mcp — https://github.com/hiteshK03/davinci-resolve-mcp
- [W17] wassermanproductions/unofficial-davinci-mcp — https://github.com/wassermanproductions/unofficial-davinci-mcp
- [W18] Other repos in §4 (links inline; READMEs grepped for edition requirements)
- [W19] *Secondary:* Digital Production, "Resolve 21.1 Adds MCP…", 2026-09-08 — https://digitalproduction.com/2026/09/08/resolve-21-1-adds-mcp-and-finally-gets-presets/
- [W20] *Secondary:* CineD, DaVinci Resolve 21.1 released — https://www.cined.com/davinci-resolve-21-1-released-ai-assistant-integration-via-mcp-individual-hdr-trims-and-python-scripting-moves-to-studio/
- [W21] *Secondary:* xere.my, "DaVinci Resolve 21.1 Silently Removed Python from the Free Edition" (measured 21.1.0.17 macOS) — https://xere.my/journal/davinci-resolve-21-1-free-python-scripting-removed-lua-benchmark/
- [W22] *Secondary:* Puget Systems, 2026-09-10 — https://www.pugetsystems.com/blog/2026/09/10/how-davinci-resolve-free-v21-1-scripting-changes-affect-puget-bench/
