// Pure chat helpers (#265, #270) — kept out of the client components so they're unit-testable.
//
// Since #270 the two backends stream through upstream SDKs instead of a hand-written SSE parser:
//   Backend A (direct, the claude CLI) — the AI SDK's UI message stream, read by `useChat`.
//   Backend B (eve) — eve's own frontend SDK, `useEveAgent` from `eve/react`.
// Both message shapes are adapted here into one `ViewMsg`, so one component renders either backend.

export type Mode = "direct" | "eve";

/** What answered a reply and what it cost (#266/#267): model, provider, units, ms. */
export type ReplyMeta = { model: string; provider: string; units?: number; ms?: number };

/** A stored chat.messages row, as the page hands it to the client. `turnId` is eve's id for the turn
 *  an assistant row answered (Backend B, since #270), which lines stored costs up with eve's replay. */
export type Msg = { role: "user" | "assistant"; text: string; meta?: ReplyMeta; stopped?: boolean; turnId?: string };

/** What we know about one eve turn that eve itself doesn't: its cost line and whether it was stopped. */
export type TurnInfo = { meta?: ReplyMeta; stopped?: boolean };

/** One rendered message, whichever backend produced it. */
export type ViewMsg = {
  id: string;
  role: "user" | "assistant";
  text: string;
  /** Tools the agent called in this message (eve), shown as a quiet mono line. */
  tools: string[];
  meta?: ReplyMeta;
  status?: "streaming" | "stopped" | "failed";
};

/** Backend A's AI SDK message metadata, set by /api/chat/direct on the stream's start/finish chunks. */
export type DirectMetadata = { conversationId?: string; meta?: ReplyMeta; stopped?: boolean };

/** The parts of an AI SDK `UIMessage` this module reads (structural, so tests need no SDK). */
type UIMessageLike = {
  id: string;
  role: string;
  parts: readonly { type: string; text?: string }[];
  metadata?: unknown;
};

/** The parts of eve's `EveMessage` this module reads. */
type EveMessageLike = {
  id: string;
  role: string;
  parts: readonly { type: string; text?: string; toolName?: string }[];
  metadata?: { status?: string; turnId?: string };
};

const textOf = (parts: readonly { type: string; text?: string }[]) =>
  parts.flatMap((p) => (p.type === "text" && typeof p.text === "string" ? [p.text] : [])).join("");

/** Stored rows → the initial messages `useChat` starts from (Backend A history). */
export function toDirectMessages(rows: Msg[]) {
  return rows.map((m, i) => ({
    id: `h${i}`,
    role: m.role,
    parts: [{ type: "text" as const, text: m.text }],
    metadata: { meta: m.meta, stopped: m.stopped } satisfies DirectMetadata,
  }));
}

/** AI SDK messages (Backend A) → view messages. */
export function fromUIMessages(ms: readonly UIMessageLike[], streaming = false): ViewMsg[] {
  const out: ViewMsg[] = [];
  ms.forEach((m, i) => {
    if (m.role !== "user" && m.role !== "assistant") return;
    const md = (m.metadata ?? {}) as DirectMetadata;
    const last = i === ms.length - 1;
    out.push({
      id: m.id,
      role: m.role,
      text: textOf(m.parts),
      tools: [],
      ...(md.meta ? { meta: md.meta } : {}),
      ...(md.stopped ? { status: "stopped" as const } : streaming && last && m.role === "assistant" ? { status: "streaming" as const } : {}),
    });
  });
  return out;
}

/**
 * eve messages (Backend B) → view messages. eve doesn't know our per-reply cost or that a reply was
 * stopped, so `turns` (keyed by eve's turnId: stored rows plus each new turn) is attached to the last
 * assistant message of its turn. Matching by turnId, not position, keeps it right when a turn was
 * never recorded (a closed tab) or an old chat has no costs stored at all.
 */
export function fromEveMessages(ms: readonly EveMessageLike[], turns: Readonly<Record<string, TurnInfo>> = {}): ViewMsg[] {
  const lastOfTurn = new Map<string, number>(); // turnId → index of its last assistant message
  ms.forEach((m, i) => {
    const turnId = m.metadata?.turnId;
    if (m.role === "assistant" && turnId) lastOfTurn.set(turnId, i);
  });
  const infoAt = new Map<number, TurnInfo>();
  for (const [turnId, i] of lastOfTurn) if (Object.hasOwn(turns, turnId)) infoAt.set(i, turns[turnId]);

  const out: ViewMsg[] = [];
  ms.forEach((m, i) => {
    if (m.role !== "user" && m.role !== "assistant") return;
    const tools = m.parts.flatMap((p) => (p.type === "dynamic-tool" && p.toolName ? [p.toolName] : []));
    const s = m.metadata?.status;
    const info = infoAt.get(i);
    const status = info?.stopped ? "stopped" : s === "streaming" || s === "submitted" ? "streaming" : s === "failed" ? "failed" : undefined;
    const meta = info?.meta;
    out.push({
      id: m.id,
      role: m.role,
      text: textOf(m.parts),
      tools,
      ...(meta ? { meta } : {}),
      ...(status ? { status } : {}),
    });
  });
  return out;
}

/** Stored rows → view messages (an eve conversation eve itself can no longer replay). */
export function fromRows(rows: Msg[]): ViewMsg[] {
  return rows.map((m, i) => ({
    id: `r${i}`,
    role: m.role,
    text: m.text,
    tools: [],
    ...(m.meta ? { meta: m.meta } : {}),
    ...(m.stopped ? { status: "stopped" as const } : {}),
  }));
}

/** What's stored per eve turn (assistant rows that carry a turnId). */
export function storedTurns(rows: Msg[]): Record<string, TurnInfo> {
  const out: Record<string, TurnInfo> = {};
  for (const m of rows) {
    if (m.role !== "assistant" || !m.turnId) continue;
    out[m.turnId] = { ...(m.meta ? { meta: m.meta } : {}), ...(m.stopped ? { stopped: true } : {}) };
  }
  return out;
}

/** The latest user message's text: what /api/chat/direct sends to the CLI (which resumes the rest). */
export function lastUserText(ms: readonly UIMessageLike[]): string {
  for (let i = ms.length - 1; i >= 0; i--) if (ms[i].role === "user") return textOf(ms[i].parts);
  return "";
}

/** The latest eve turn, for its DB rows: the user's text, the assistant text (everything after the
 *  last user message), and eve's turnId. */
export function lastTurn(ms: readonly EveMessageLike[]): { user: string; assistant: string; turnId?: string } {
  let i = ms.length - 1;
  const texts: string[] = [];
  let turnId: string | undefined;
  for (; i >= 0 && ms[i].role !== "user"; i--) {
    if (ms[i].role !== "assistant") continue;
    texts.unshift(textOf(ms[i].parts));
    turnId ??= ms[i].metadata?.turnId;
  }
  const user = i >= 0 ? textOf(ms[i].parts) : "";
  turnId ??= i >= 0 ? ms[i].metadata?.turnId : undefined;
  return { user, assistant: texts.filter(Boolean).join("\n\n"), ...(turnId ? { turnId } : {}) };
}

/** Composer keys: Enter sends, Shift+Enter is a newline, and Enter while an IME is composing
 *  (Persian/Arabic input) is left alone so it can commit the word. */
export function composerKeyAction(e: { key: string; shiftKey: boolean; isComposing?: boolean }): "send" | "none" {
  if (e.key !== "Enter" || e.shiftKey || e.isComposing) return "none";
  return "send";
}

/** "gpt-6-luna · avalai · 0.00051 u · 1.2 s" — only the parts that are present. */
export function formatMeta(m: ReplyMeta): string {
  const parts = [m.model, m.provider];
  if (typeof m.units === "number") parts.push(`${m.units < 0.01 ? m.units.toPrecision(2) : m.units.toFixed(3)} u`);
  if (typeof m.ms === "number") parts.push(m.ms < 1000 ? `${Math.round(m.ms)} ms` : `${(m.ms / 1000).toFixed(1)} s`);
  return parts.join(" · ");
}

/** Reads a stored message row's jsonb content into a Msg (meta and stopped are optional). */
export function toMsg(role: string, content: unknown): Msg | null {
  if (role !== "user" && role !== "assistant") return null; // tool rows aren't shown
  const c = (content ?? {}) as { text?: unknown; meta?: unknown; stopped?: unknown; turnId?: unknown };
  const msg: Msg = { role, text: typeof c.text === "string" ? c.text : "" };
  const meta = c.meta as Partial<ReplyMeta> | undefined;
  if (meta && typeof meta.model === "string" && typeof meta.provider === "string") msg.meta = meta as ReplyMeta;
  if (c.stopped === true) msg.stopped = true;
  if (isTurnId(c.turnId)) msg.turnId = c.turnId;
  return msg;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A conversation id from the URL or a request body — validated before it reaches a query. */
export const isConversationId = (s: unknown): s is string => typeof s === "string" && UUID.test(s);

/** An eve session id as eve mints it (validated before it's stored). */
export const isSessionId = (s: unknown): s is string => typeof s === "string" && /^[A-Za-z0-9_-]{6,128}$/.test(s);

/** An eve turn id (stored on assistant rows). */
export const isTurnId = (s: unknown): s is string => typeof s === "string" && /^[A-Za-z0-9_:.-]{1,128}$/.test(s);
