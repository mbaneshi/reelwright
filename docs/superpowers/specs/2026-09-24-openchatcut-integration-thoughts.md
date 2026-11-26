# OpenChatCut in mytodo — assessment & recommendation

Date: 2026-09-24 · Status: thinking / pre-RFC (nothing built, nothing run yet)
Clone: `~/OpenChatCut` (`gh repo clone 0xsline/OpenChatCut`, v0.2.14, AGPL-3.0)

## What OpenChatCut is

An open-source, local-first, CapCut-style video editor built to be driven by AI agents:
multi-track timeline, transcripts & captions, silence/filler removal, highlight finding,
9:16 auto-reframe, Remotion rendering to MP4, and 26 built-in editing playbooks ("skills",
e.g. `long-video-to-shorts`, `talking-head-guide`, `multi-clips-to-reels`). It runs as a
web app (`npm run dev`, port 5199) or an Electron desktop app, stores projects in
`~/.openchatcut/`, and exposes itself to outside agents.

## Bottom line

**Worth adopting — as the editing workbench, not as a fully automatic pipeline (yet).**
Wire it in lightly, let it earn its place, then automate the parts that turn out to repeat.

## Why it fits

- **It fills the one real gap.** Getting material *in* (DL Sidecar #71, OBS #59) and
  publishing are covered. Turning raw footage into a finished short is not. The
  first-video-production scope doc lists five separate tools for that step (auto-editor,
  whisper, reel.sh, captions burn-in, multi-ratio export); OpenChatCut does all of it in
  one place, with a timeline you can look at and fix.
- **Agent-native by design, not bolted on.** Almost everything is exposed to outside
  agents, with edit sessions, review/approval, and revision history — which fits eve far
  better than CapCut or Google Vids, which can only be clicked through.
- **Local.** Footage stays on the machine, no per-render cost, and it keeps working when
  a hosted platform changes its free tier (RFC #29 already hit that confusion).
- **Alive.** Updated daily, ~2k stars, already supports Claude Code as its own agent brain.
- **Same runtime.** Node 24 like mytodo; port 5199 clashes with nothing (eve 2000,
  DL Sidecar 17651).

## How eve could control it

| | `occ` CLI | MCP (outside-agent API) |
|---|---|---|
| Endpoint | `occ …` — works directly on saved projects, nothing running | `http://localhost:5199/api/external-mcp/mcp` (Streamable HTTP), `Authorization: Bearer <~/.openchatcut/mcp-token>` |
| Needs | Nothing running | The app running; for the "real" tools, **the editor open in a browser tab** (the tools execute inside the page) |
| Can do | create project, import files, trim/split/move, `set_aspect_ratio 9:16`, captions from an existing transcript, **render** (`occ render --out short.mp4 --resolution 1080p`) | all 122 tools, incl. **`transcribe_track`, `remove_silence`, `clean_script`, `find_highlights`, `auto_reframe`**, `submit_render_job` + `track_export` |
| Good for | dependable automated steps | the smart edits |

Other facts that shape the design:
- Import by path: `import_asset{path}` / `import_assets` (≤100) / `import_folder`,
  limited by `AGENT_IMPORT_ROOTS` — DL Sidecar's download folders must be allowed there.
- **No tool imports an existing SRT/VTT** — DL Sidecar's transcript can't be reused;
  OpenChatCut transcribes again (default AssemblyAI API key; local whisper only in the
  desktop app).
- Skills are guidance text, not macros: `load_skill` returns a playbook; the caller still
  calls the tools. There is **no natural-language "run agent" entry point** for outside
  callers — eve (or Claude Code) must call the tools itself.
- The built-in agent can use Anthropic/OpenAI/Gemini/…, Codex, **Claude Code**, or local
  Ollama/LM Studio.

## Concerns

1. **It's early (v0.2).** Docs and code already disagree on a safety behaviour: the README
   says "auto" edit sessions still require per-step confirmation for heavy tools
   (transcribe, render…), but `src/agent/external-bridge-runtime.ts` skips the
   confirmation in auto mode. Expect breakage on updates — pin a version.
2. **Smart edits need a browser tab.** Fully headless transcription/silence-cut/highlights
   isn't really available today. Accept it rather than fight it with headless-browser
   tricks: a person judges whether a short is good anyway, so being in the loop at the
   edit stage is fine.
3. **Overlap with RFC #29's direction.** If hosted platforms (Vids, CapCut, Flow) are
   adopted for generation and editing, this is a second editor. Split the roles instead:
   **hosted platforms generate** (avatars, B-roll, AI clips); **OpenChatCut assembles and
   cuts** (your real footage, captions, formats). They don't compete.
4. **AGPL-3.0.** Running it unmodified as a separate app and talking to it over MCP/CLI is
   ordinary use. Copying or importing its code into mytodo would put mytodo under the
   AGPL. Rule: `packages/occ` stays a pure API client.
5. **Double transcription** (see above) — a small cost in money or time per video.

## Recommended path

1. **Spike (~1 h, no mytodo code):** install and run OpenChatCut; push one real clip
   (e.g. a DL Sidecar download) through the whole loop — new 1080×1920 project → import →
   transcribe → remove silence/fillers → 9:16 → captions → render. Settle the
   auto-confirmation question and the transcription route with evidence.
2. **v1 — small, deliberately:** one chat tool, "make a short draft from this clip"
   (create 9:16 project → import → return the editor link), plus an **"Open in editor"**
   button next to "Run OBS". The cutting happens in the editor, helped by OpenChatCut's own
   agent.
3. **v2 — only if v1 gets used:** eve automates the steps that proved repeatable
   (silence cut, captions, render) and records exports as `content_assets`
   (`asset_type 'occ_export'`), via the watcher pattern from #71.
4. **Don't** build the fully automatic clip-to-published-short machine until ~5 shorts
   have been made by hand in it — that shows which steps really repeat.

Target pipeline once v2 exists:

```text
chat: "make a short from 10:00–12:00 of <url>"
 → dl_download (clip)                          ← exists (#71)
 → OpenChatCut: 1080×1920 project → import → transcribe
   → remove silence/fillers → 9:16 → captions → render MP4
 → content_assets 'occ_export'                  ← watcher pattern from #71
```

## The decision that's the owner's

How much editing should the machine do?
- **Mostly you, faster** → OpenChatCut as a workbench; v1 is enough.
- **Mostly the machine** → worth v2, and later the harder browser automation.

The north star ("the mechanics run through code, not manual repetition") points toward v2
eventually — but v1 is the cheap way to find out whether this is the right base for it.

## Next step if approved

Run the spike, then file an RFC (multi-system; choices with plausible-but-wrong options:
CLI vs MCP, transcription route, how much to automate) and a tracking issue on
`mbaneshi/mytodo`, with a design doc in the shape of #71's.
