import { defineTool } from "eve/tools";
import { once } from "eve/tools/approval";
import { z } from "zod";
import { spawn } from "node:child_process";

// Claude Code as an eve tool, not a parallel harness (RFC #16). Same
// CLI-subprocess mechanism as Backend A (apps/web/.../api/chat/direct),
// wrapped in eve's async-generator streaming shape: each yield replaces the
// previous snapshot, the final yield is the tool result eve hands back to
// the root model (the @reelwright/models `orchestrator` job: AvalAI first, local
// Ollama as the fallback — d-016).
//
// Experimental simplification: session continuity is an in-memory map
// keyed by eve's session id, not persisted to Postgres yet — this tool
// exists to test the eve-mediated harness itself, not to duplicate Backend
// A's already-proven DB persistence. Promote to shared @reelwright/db storage
// once this path is confirmed worth keeping.

const sessionsByEveSession = new Map<string, string>();

export default defineTool({
  description:
    "Ask Claude Code a question or have a conversation. Use this for anything that isn't task management — Claude Code is the actual reasoning/answering engine.",
  inputSchema: z.object({ message: z.string().min(1) }),
  label: {
    start: ({ message }) => `Ask Claude Code: ${message.slice(0, 40)}`,
  },
  // #284 risk class: R2 paid (spends Claude Code usage) -> once(): a person approves the first call in a session.
  approval: once(),
  async *execute({ message }, ctx) {
    const priorSessionId = sessionsByEveSession.get(ctx.session.id);

    const args = [
      "-p",
      message,
      "--output-format",
      "stream-json",
      "--verbose",
      "--include-partial-messages",
      "--permission-mode",
      "default",
      "--allowedTools",
      "Read,WebSearch,WebFetch",
      "--disallowedTools",
      "Bash,Write,Edit",
    ];
    if (priorSessionId) args.push("--resume", priorSessionId);

    const child = spawn("claude", args, {
      env: { ...process.env, CLAUDE_CODE_OAUTH_TOKEN: process.env.CLAUDE_CODE_OAUTH_TOKEN },
      stdio: ["ignore", "pipe", "pipe"],
    });

    let text = "";
    let buffer = "";
    let claudeSessionId: string | undefined;
    const chunks: string[] = [];
    let resolveChunk: (() => void) | null = null;

    child.stdout.on("data", (data: Buffer) => {
      buffer += data.toString("utf8");
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const event = JSON.parse(line);
          if (event.type === "stream_event" && event.event?.type === "content_block_delta") {
            chunks.push(event.event.delta?.text ?? "");
            resolveChunk?.();
          } else if (event.type === "result") {
            claudeSessionId = event.session_id;
            if (typeof event.result === "string" && event.result) {
              text = event.result;
            }
          }
        } catch {
          // partial line, next chunk completes it
        }
      }
    });

    const done = new Promise<void>((resolve) => child.on("close", () => resolve()));

    while (true) {
      if (chunks.length > 0) {
        text += chunks.shift();
        yield { text };
        continue;
      }
      const raced = await Promise.race([
        done.then(() => "done" as const),
        new Promise<"chunk">((resolve) => (resolveChunk = () => resolve("chunk"))),
      ]);
      if (raced === "done" && chunks.length === 0) break;
    }

    if (claudeSessionId) sessionsByEveSession.set(ctx.session.id, claudeSessionId);
    yield { text };
  },
});
