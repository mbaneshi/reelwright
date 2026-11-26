import type { ExecutionContext } from "@reelwright/db";
import { addMessage, createConversation, getConversation, isRlsDenied, touchConversation } from "@/lib/data/chat";
import { monthKey, readMonth, replyMeta, type ReplyMeta } from "@reelwright/models";
import { isConversationId, isSessionId, isTurnId } from "@/app/[domain]/[[...rest]]/chat-state";
import { routeContext } from "@/lib/auth/context";

// Backend B bookkeeping (#270). Since #270 the browser talks to eve directly through `useEveAgent`
// (same-origin, via the /eve/v1 rewrite in next.config.ts), so there's no proxy route to persist the
// conversation on the way through. Instead the chat calls this route at three points, keeping
// chat.conversations / chat.messages, and so the history list, working for eve chats:
//   start   — before the first send, so a reload can find the chat even mid-reply
//   session — once eve has minted the durable session id (conversations.agent_session_id)
//   turn    — when a turn settles: the user text, the assistant text, its cost line (#266) and eve's
//             turnId, which lines the cost up with eve's own replay of the session
//
// eve runs in its own process, but every model call it makes goes through @reelwright/models, which logs
// a `call` record to <data dir>/spend/avalai-YYYY-MM.jsonl. A reply's meta is the orchestrator
// calls logged since the turn started.
// P1.5 (#357): reads and writes go through the data layer with the signed-in context (withDb, RLS);
// another org's conversation id is "unknown eve conversation". Single-user dashboard: two replies running at once would share
// a window; that's accepted and documented, not guarded.

type Body =
  | { action: "start"; title?: unknown }
  | { action: "session"; conversationId?: unknown; sessionId?: unknown }
  | { action: "turn"; conversationId?: unknown; user?: unknown; assistant?: unknown; startedIso?: unknown; stopped?: unknown; turnId?: unknown };

const bad = (error: string) => Response.json({ error }, { status: 400 });
const forbidden = () => Response.json({ error: "not allowed" }, { status: 403 });

function eveConversation(ctx: ExecutionContext, id: unknown) {
  return isConversationId(id) ? getConversation(ctx, id, "eve") : Promise.resolve(undefined);
}

export async function POST(req: Request) {
  const auth = await routeContext();
  if ("response" in auth) return auth.response;
  try {
    return await handle(req, auth.ctx);
  } catch (e) {
    if (isRlsDenied(e)) return forbidden(); // e.g. a viewer: the database refused the write
    throw e;
  }
}

async function handle(req: Request, ctx: ExecutionContext): Promise<Response> {
  const body = (await req.json().catch(() => ({}))) as Body;

  if (body.action === "start") {
    const title = typeof body.title === "string" && body.title.trim() ? body.title.trim().slice(0, 60) : "Untitled";
    const c = await createConversation(ctx, "eve", title);
    return Response.json({ conversationId: c.id });
  }

  if (body.action === "session") {
    const c = await eveConversation(ctx, body.conversationId);
    if (!c) return bad("unknown eve conversation");
    if (!isSessionId(body.sessionId)) return bad("invalid session id");
    if (c.agentSessionId !== body.sessionId && !(await touchConversation(ctx, c.id, { agentSessionId: body.sessionId }))) return forbidden();
    return Response.json({ ok: true });
  }

  if (body.action === "turn") {
    const c = await eveConversation(ctx, body.conversationId);
    if (!c) return bad("unknown eve conversation");
    const user = typeof body.user === "string" ? body.user : "";
    const assistant = typeof body.assistant === "string" ? body.assistant : "";
    const started = typeof body.startedIso === "string" && !Number.isNaN(Date.parse(body.startedIso)) ? body.startedIso : new Date().toISOString();
    const stopped = body.stopped === true;
    const turnId = isTurnId(body.turnId) ? body.turnId : undefined;

    let meta: ReplyMeta | null = null;
    try {
      meta = replyMeta(readMonth(monthKey(new Date())), started, "orchestrator");
    } catch (e) {
      console.error(`[chat/record] spend log read failed: ${(e as Error).message}`);
    }

    if (user) await addMessage(ctx, c.id, "user", { text: user });
    await addMessage(ctx, c.id, "assistant",
      { text: assistant, ...(meta ? { meta } : {}), ...(stopped ? { stopped: true } : {}), ...(turnId ? { turnId } : {}) }, "agent:eve");
    await touchConversation(ctx, c.id);
    return Response.json({ meta });
  }

  return bad("unknown action");
}
