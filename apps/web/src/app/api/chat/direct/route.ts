import { spawn } from "node:child_process";
import { createUIMessageStream, createUIMessageStreamResponse } from "ai";
import { addMessage, createConversation, getConversation, isRlsDenied, touchConversation } from "@/lib/data/chat";
import { appendRecord, type ReplyMeta } from "@reelwright/models";
import { isConversationId, type DirectMetadata } from "@/app/[domain]/[[...rest]]/chat-state";
import { routeContext } from "@/lib/auth/context";

// Backend A (RFC #15/#16) — spawns the actual `claude` CLI as a subprocess on your subscription
// (the keychain login, or CLAUDE_CODE_OAUTH_TOKEN when set), NOT the Agent SDK library. The SDK's
// own docs prohibit subscription auth for products built on it; the CLI is Claude Code itself.
//
// Read-only tools only for v1 — every message here can otherwise trigger a real Bash/Write/Edit on
// this machine.
//
// #270: the reply streams as the AI SDK's standard UI message stream (read by `useChat`), so both
// backends render through one message component. The conversation id rides on the `start` chunk's
// message metadata, and what answered and what it cost (#266) on the `finish` chunk's.
// #269: Stop ends the reply server-side. `useChat().stop()` aborts the request, `req.signal` fires,
// and the CLI child is killed. The partial reply is saved, marked stopped.
// P1.5 (#357): every read and write goes through the data layer with the signed-in context (withDb,
// RLS): a conversation id from another org is simply not found, and a new one is created instead.

export async function POST(req: Request) {
  const auth = await routeContext();
  if ("response" in auth) return auth.response;
  const { ctx } = auth;
  const body = (await req.json()) as { conversationId?: unknown; message?: unknown };
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) return Response.json({ error: "empty message" }, { status: 400 });

  let convo = isConversationId(body.conversationId) ? await getConversation(ctx, body.conversationId, "direct") : undefined;
  try {
    if (!convo) convo = await createConversation(ctx, "direct", message.slice(0, 60));
    await addMessage(ctx, convo.id, "user", { text: message });
  } catch (e) {
    // A viewer, for one: the database refuses the write, so nothing is sent to the claude CLI.
    if (isRlsDenied(e)) return Response.json({ error: "not allowed" }, { status: 403 });
    throw e;
  }

  const args = [
    "-p",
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
  if (convo.agentSessionId) args.push("--resume", convo.agentSessionId);
  // `prompt` is a trailing positional in the claude CLI's own arg parser — a message that itself
  // starts with "-" (e.g. "-start recording") gets misread as an unknown option unless "--" marks
  // the end of real options.
  args.push("--", message);

  const conversationId = convo.id;
  const previousSessionId = convo.agentSessionId;

  const stream = createUIMessageStream<{ id: string; role: "assistant"; parts: []; metadata: DirectMetadata }>({
    execute: ({ writer }) =>
      new Promise<void>((resolve) => {
        // Writes after the browser disconnected (Stop, reload) have nowhere to go; never let one throw.
        const write = (chunk: Parameters<typeof writer.write>[0]) => {
          try {
            writer.write(chunk);
          } catch {
            /* the client is gone */
          }
        };

        const child = spawn("claude", args, { env: process.env, stdio: ["ignore", "pipe", "pipe"] });
        let stopped = false;
        const onAbort = () => {
          stopped = true;
          child.kill("SIGTERM");
        };
        if (req.signal.aborted) onAbort();
        else req.signal.addEventListener("abort", onAbort, { once: true });

        const TEXT = "t0";
        let textOpen = false;
        let buffer = "";
        let assistantText = "";
        let stderr = "";
        let sessionId: string | undefined;
        // #266: the CLI's init event names the model; its result event carries total_cost_usd and
        // duration_ms. On a subscription that cost is notional (nothing is billed).
        let model: string | undefined;
        let costUsd: number | undefined;
        let durationMs: number | undefined;
        const startedAt = Date.now();

        const emitText = (delta: string) => {
          if (!delta) return;
          if (!textOpen) {
            write({ type: "text-start", id: TEXT });
            textOpen = true;
          }
          write({ type: "text-delta", id: TEXT, delta });
        };

        write({ type: "start", messageMetadata: { conversationId } });

        child.stdout.on("data", (chunk: Buffer) => {
          buffer += chunk.toString("utf8");
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.trim()) continue;
            let event: any;
            try {
              event = JSON.parse(line);
            } catch {
              continue; // partial/non-JSON line — the next chunk completes it
            }
            if (event.type === "stream_event" && event.event?.type === "content_block_delta") {
              const delta = event.event.delta?.text ?? "";
              assistantText += delta;
              emitText(delta);
            } else if (event.type === "system" && event.subtype === "init") {
              if (typeof event.model === "string") model = event.model;
            } else if (event.type === "result") {
              sessionId = event.session_id;
              if (typeof event.total_cost_usd === "number") costUsd = event.total_cost_usd;
              if (typeof event.duration_ms === "number") durationMs = event.duration_ms;
              // A reply with no streamed deltas (an auth error, a tool-only turn) still has a result.
              if (typeof event.result === "string" && event.result && !assistantText) {
                assistantText = event.result;
                emitText(event.result);
              }
            }
          }
        });

        child.stderr.on("data", (chunk: Buffer) => {
          stderr = (stderr + chunk.toString()).slice(-2000);
        });

        child.on("error", (err) => {
          write({ type: "error", errorText: `could not start the claude CLI: ${err.message}` });
          req.signal.removeEventListener("abort", onAbort);
          resolve();
        });

        child.on("close", async (code) => {
          req.signal.removeEventListener("abort", onAbort);
          if (textOpen) write({ type: "text-end", id: TEXT });
          if (!stopped && code !== 0 && !assistantText) {
            write({ type: "error", errorText: stderr.trim() || `the claude CLI exited with code ${code}` });
          }

          const meta: ReplyMeta = {
            model: model ?? "claude-cli",
            provider: "claude-cli",
            ...(costUsd !== undefined ? { units: costUsd } : {}),
            ms: durationMs ?? Date.now() - startedAt,
          };
          try {
            await addMessage(ctx, conversationId, "assistant",
              { text: assistantText, meta, ...(stopped ? { stopped: true } : {}) }, "agent:claude-cli");
            // A stopped reply has no result event, so keep the session id the CLI last resumed.
            await touchConversation(ctx, conversationId, { agentSessionId: sessionId ?? previousSessionId });
          } catch (e) {
            console.error(`[chat/direct] saving the reply failed: ${(e as Error).message}`);
          }
          try {
            appendRecord({
              type: "call", ts: new Date().toISOString(), job: "chat-direct", model: meta.model, provider: "claude-cli",
              request_id: sessionId ?? null, usage: {}, estimate_units: costUsd ?? null, ms: meta.ms, notional: true,
            });
          } catch (e) {
            console.error(`[chat/direct] spend log write failed: ${(e as Error).message}`);
          }

          write({ type: "finish", messageMetadata: { conversationId, meta, ...(stopped ? { stopped: true } : {}) } });
          resolve();
        });
      }),
    onError: (e) => (e instanceof Error ? e.message : String(e)),
  });

  return createUIMessageStreamResponse({ stream });
}
