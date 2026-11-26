"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEveAgent } from "eve/react";
import { Button } from "@/components/ui/button";
import {
  composerKeyAction, formatMeta, fromEveMessages, fromRows, fromUIMessages, lastTurn,
  lastUserText, storedTurns, toDirectMessages,
  type DirectMetadata, type Mode, type Msg, type ReplyMeta, type TurnInfo, type ViewMsg,
} from "./chat-state";

export type ConversationItem = { id: string; mode: Mode; title: string; when: string };

/** The conversation a URL opens, as the page loads it. */
export type OpenConversation = { mode: Mode; conversationId: string; sessionId?: string; history: Msg[] };

const LABEL: Record<Mode, string> = { direct: "Backend A · direct", eve: "Backend B · via eve" };
const EMPTY: Record<Mode, string> = {
  direct: "Backend A: straight to Claude Code. Say something.",
  eve: "Backend B: routed through eve (AvalAI decides, tools act). Say something.",
};

type Pane = { key: string; conversationId?: string; sessionId?: string; history: Msg[] };
let fresh = 0;
const freshPane = (): Pane => ({ key: `new-${++fresh}`, history: [] });
const paneFor = (o: OpenConversation): Pane => ({ key: o.conversationId, conversationId: o.conversationId, sessionId: o.sessionId, history: o.history });

/**
 * Chat (#265, #270). A history list per backend, and one pane per backend, both mounted, so switching
 * keeps each backend's open conversation and in-flight reply:
 *   Backend A — `useChat` (AI SDK) over /api/chat/direct, which streams the claude CLI as a UI message stream.
 *   Backend B — `useEveAgent` (eve/react) straight to eve, same-origin through the /eve/v1 rewrite.
 * Conversations are addressable as /chat/<id> through the [[...rest]] catch-all; /chat/new starts one.
 */
export function ChatView({
  conversations,
  open,
  openKey,
  newMode,
}: {
  conversations: ConversationItem[];
  /** The conversation the URL points at (or the latest one for bare /chat); null for /chat/new. */
  open: OpenConversation | null;
  /** Changes whenever the server opens a different conversation (its id, or "new"). */
  openKey: string;
  newMode: Mode;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(open?.mode ?? newMode);
  const [panes, setPanes] = useState<Record<Mode, Pane>>(() => {
    const p: Record<Mode, Pane> = { direct: freshPane(), eve: freshPane() };
    if (open) p[open.mode] = paneFor(open);
    return p;
  });
  const [busy, setBusy] = useState<Record<Mode, boolean>>({ direct: false, eve: false });
  const modeRef = useRef(mode);
  modeRef.current = mode;

  // The server opened a different conversation (history click, back/forward, /chat/new, a refresh).
  const lastKey = useRef(openKey);
  useEffect(() => {
    if (openKey === lastKey.current) return;
    lastKey.current = openKey;
    if (open) {
      setMode(open.mode);
      // A refresh after our own reply re-opens the conversation that pane already shows; keep it.
      setPanes((p) => (p[open.mode].conversationId === open.conversationId ? p : { ...p, [open.mode]: paneFor(open) }));
    } else {
      setMode(newMode);
      // Already a fresh chat on that backend (New chat, then a refresh): keep it, so a first reply
      // still streaming into it isn't thrown away.
      setPanes((p) => (p[newMode].conversationId ? { ...p, [newMode]: freshPane() } : p));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openKey]);

  function switchMode(next: Mode) {
    if (next === mode) return;
    setMode(next);
    const id = panes[next].conversationId;
    window.history.replaceState(null, "", id ? `/chat/${id}` : `/chat/new?mode=${next}`);
  }

  function newChat() {
    setPanes((p) => ({ ...p, [mode]: freshPane() }));
    window.history.pushState(null, "", `/chat/new?mode=${mode}`);
  }

  /** A pane learned (or settled) its conversation: make it linkable and refresh the history list. */
  const onConversation = useCallback(
    (m: Mode, id: string, opts: { refresh?: boolean } = {}) => {
      setPanes((p) => (p[m].conversationId === id ? p : { ...p, [m]: { ...p[m], conversationId: id } }));
      if (modeRef.current === m) window.history.replaceState(null, "", `/chat/${id}`);
      if (opts.refresh) router.refresh();
    },
    [router],
  );
  const onBusy = useCallback((m: Mode, b: boolean) => setBusy((s) => (s[m] === b ? s : { ...s, [m]: b })), []);

  const list = conversations.filter((c) => c.mode === mode);
  const activeId = panes[mode].conversationId;

  return (
    <div className="flex h-[calc(100dvh-2.5rem)] w-full max-w-6xl gap-6 md:h-[calc(100dvh-4rem)]">
      <aside className="hidden w-60 shrink-0 flex-col md:flex">
        <Button variant="outline" size="sm" onClick={newChat} className="mb-3 w-full">
          New chat
        </Button>
        <p className="mb-2 px-1 font-mono text-xs uppercase tracking-wider text-muted-foreground">
          {list.length} {list.length === 1 ? "conversation" : "conversations"}
        </p>
        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto pe-1 [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin]">
          {list.length === 0 && <p className="px-1 text-sm text-muted-foreground">No history on this backend yet.</p>}
          {list.map((c) => {
            const active = c.id === activeId;
            return (
              <Link
                key={c.id}
                href={`/chat/${c.id}`}
                aria-current={active ? "page" : undefined}
                className={
                  active
                    ? "block rounded-md bg-accent/10 px-2 py-1.5 text-accent"
                    : "block rounded-md px-2 py-1.5 text-foreground hover:bg-muted/50"
                }
              >
                <span className="block truncate text-sm" dir="auto">{c.title}</span>
                <span className="block font-mono text-[11px] text-muted-foreground">{c.when}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <span className="brand-pill">Workspace</span>
            <h1 className="text-4xl font-medium">Chat</h1>
          </div>
          <div className="flex gap-1 rounded-md border border-border p-1 text-xs">
            {(["direct", "eve"] as const).map((m) => (
              <button
                key={m}
                onClick={() => switchMode(m)}
                className={
                  mode === m
                    ? "rounded bg-accent/10 px-2 py-1 font-medium text-accent"
                    : "rounded px-2 py-1 text-muted-foreground hover:text-foreground"
                }
              >
                {LABEL[m]}
                {busy[m] && mode !== m ? " ·" : ""}
              </button>
            ))}
          </div>
        </div>

        {/* Both panes stay mounted: switching backend keeps the other one's conversation and reply. */}
        <div className={mode === "direct" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
          <DirectPane key={panes.direct.key} pane={panes.direct} onConversation={onConversation} onBusy={onBusy} />
        </div>
        <div className={mode === "eve" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
          <EvePane key={panes.eve.key} pane={panes.eve} onConversation={onConversation} onBusy={onBusy} />
        </div>
      </section>
    </div>
  );
}

type PaneProps = {
  pane: Pane;
  onConversation: (m: Mode, id: string, opts?: { refresh?: boolean }) => void;
  onBusy: (m: Mode, busy: boolean) => void;
};

type DirectMessage = UIMessage<DirectMetadata>;

/** Backend A: the claude CLI, streamed as the AI SDK UI message stream and read by `useChat`. */
function DirectPane({ pane, onConversation, onBusy }: PaneProps) {
  const conversationId = useRef(pane.conversationId);
  const transport = useMemo(
    () =>
      new DefaultChatTransport<DirectMessage>({
        api: "/api/chat/direct",
        // The CLI keeps its own session (--resume), so only the new user message is sent.
        prepareSendMessagesRequest: ({ messages }) => ({
          body: { conversationId: conversationId.current, message: lastUserText(messages) },
        }),
      }),
    [],
  );
  const initial = useMemo(() => toDirectMessages(pane.history) as DirectMessage[], [pane.history]);
  const chat = useChat<DirectMessage>({
    id: pane.key,
    messages: initial,
    transport,
    onFinish: ({ message }) => {
      const id = message.metadata?.conversationId;
      if (!id) return;
      conversationId.current = id;
      onConversation("direct", id, { refresh: true });
    },
  });
  const busy = chat.status === "submitted" || chat.status === "streaming";
  useEffect(() => onBusy("direct", busy), [busy, onBusy]);
  // Opening another conversation unmounts this pane: end its reply, server-side too (#269).
  const stopRef = useRef(chat.stop);
  stopRef.current = chat.stop;
  useEffect(() => () => void stopRef.current(), []);

  const view = useMemo(() => fromUIMessages(chat.messages, busy), [chat.messages, busy]);
  return (
    <>
      <MessageList messages={view} empty={EMPTY.direct} busy={busy} error={chat.error?.message} />
      <Composer
        busy={busy}
        onSend={(text) => void chat.sendMessage({ text })}
        onStop={() => void chat.stop()}
      />
    </>
  );
}

/** Backend B: eve's frontend SDK. Durable sessions: a reload mid-reply resumes the running turn. */
function EvePane({ pane, onConversation, onBusy }: PaneProps) {
  const conversationId = useRef(pane.conversationId);
  const savedSession = useRef(pane.sessionId);
  // The turn this tab started, recorded in chat.messages when it settles (eve keeps its own transcript).
  const pending = useRef<{ user: string; startedIso: string; stopped: boolean } | null>(null);
  // A turn this tab re-attached to after a reload (resuming → streaming): the tab that started it is
  // gone, so this one records it when it settles. Its cost line covers the calls since re-attaching.
  const resumed = useRef<string | null>(null);
  const mountedIso = useRef(new Date().toISOString());
  const [turns, setTurns] = useState<Record<string, TurnInfo>>(() => storedTurns(pane.history));
  const [error, setError] = useState<string | undefined>();

  const agent = useEveAgent({
    initialSession: pane.sessionId ? { sessionId: pane.sessionId, streamIndex: 0 } : undefined,
    resume: Boolean(pane.sessionId),
    onSessionChange: (s) => {
      if (!s || !conversationId.current || savedSession.current === s.sessionId) return;
      savedSession.current = s.sessionId;
      void record({ action: "session", conversationId: conversationId.current, sessionId: s.sessionId });
    },
    onFinish: (snapshot) => {
      const id = conversationId.current;
      const p = pending.current;
      const resumedFrom = resumed.current;
      pending.current = null;
      resumed.current = null;
      if (!id || (!p && !resumedFrom)) return; // nothing this tab owns (a settled replay)
      const turn = lastTurn(snapshot.data.messages);
      const stopped = p?.stopped ?? false;
      void record({
        action: "turn", conversationId: id, turnId: turn.turnId, stopped,
        user: p?.user ?? turn.user, assistant: turn.assistant, startedIso: p?.startedIso ?? resumedFrom,
      }).then((r: { meta?: ReplyMeta | null } | undefined) => {
        if (turn.turnId) {
          const tid = turn.turnId;
          setTurns((t) => ({ ...t, [tid]: { ...(r?.meta ? { meta: r.meta } : {}), ...(stopped ? { stopped } : {}) } }));
        }
        onConversation("eve", id, { refresh: true });
      });
    },
    onError: (e) => setError(e.message),
  });

  const busy = agent.status === "submitted" || agent.status === "streaming";
  const resuming = agent.status === "resuming";
  const prevStatus = useRef(agent.status);
  useEffect(() => {
    if (prevStatus.current === "resuming" && agent.status === "streaming" && !pending.current) resumed.current = mountedIso.current;
    prevStatus.current = agent.status;
  }, [agent.status]);
  useEffect(() => onBusy("eve", busy), [busy, onBusy]);
  // Opening another conversation unmounts this pane: end its durable turn (#269), like Backend A.
  const live = useRef({ busy, cancel: agent.cancel });
  live.current = { busy, cancel: agent.cancel };
  useEffect(() => () => { if (live.current.busy) void live.current.cancel().catch(() => {}); }, []);

  async function send(text: string) {
    setError(undefined);
    if (!conversationId.current) {
      // Create the chat row first, so a reload right after Send finds it and resumes the turn.
      const r = await record({ action: "start", title: text.slice(0, 60) });
      if (!r?.conversationId) {
        setError("couldn't create the conversation");
        return;
      }
      conversationId.current = r.conversationId;
      onConversation("eve", r.conversationId);
    }
    pending.current = { user: text, startedIso: new Date().toISOString(), stopped: false };
    try {
      await agent.send(text);
    } catch (e) {
      pending.current = null;
      setError((e as Error).message);
    }
  }

  async function stop() {
    if (pending.current) pending.current.stopped = true;
    try {
      await agent.cancel();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  // eve replays the durable session; a conversation eve can no longer replay falls back to its rows.
  const view: ViewMsg[] = useMemo(
    () => (agent.data.messages.length || !pane.history.length ? fromEveMessages(agent.data.messages, turns) : fromRows(pane.history)),
    [agent.data.messages, turns, pane.history],
  );

  return (
    <>
      <MessageList messages={view} empty={EMPTY.eve} busy={busy} error={error ?? agent.error?.message} />
      <Composer busy={busy} disabled={resuming} disabledHint="Reconnecting to the running reply…" onSend={(t) => void send(t)} onStop={() => void stop()} />
    </>
  );
}

async function record(body: Record<string, unknown>): Promise<any> {
  try {
    const res = await fetch("/api/chat/record", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.ok ? await res.json() : undefined;
  } catch {
    return undefined;
  }
}

function MessageList({ messages, empty, busy, error }: { messages: ViewMsg[]; empty: string; busy: boolean; error?: string }) {
  const bottom = useRef<HTMLDivElement>(null);
  const last = messages[messages.length - 1];
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length, last?.text.length]);

  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pe-1 [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin]">
      {messages.length === 0 && <p className="text-muted-foreground">{empty}</p>}
      {messages.map((m, i) => {
        const streaming = m.status === "streaming" || (busy && i === messages.length - 1 && m.role === "assistant");
        return (
          <div key={m.id} className={m.role === "user" ? "text-end" : "text-start"}>
            <span
              dir="auto"
              className={
                m.role === "user"
                  ? "inline-block max-w-[80%] whitespace-pre-wrap rounded-md bg-accent/10 px-3 py-2 text-start text-sm text-foreground"
                  : "inline-block max-w-[80%] whitespace-pre-wrap rounded-md border border-border px-3 py-2 text-start text-sm text-foreground"
              }
            >
              {m.text ||
                (streaming ? (
                  "…"
                ) : m.role === "assistant" ? (
                  <span className="text-muted-foreground">(no text reply: a tool ran, or the reply was stopped)</span>
                ) : (
                  ""
                ))}
            </span>
            {m.role === "assistant" && (m.tools.length > 0 || m.meta || m.status === "stopped" || m.status === "failed") && (
              <span className="mt-1 block font-mono text-[11px] text-muted-foreground">
                {[
                  m.tools.length ? `tools: ${[...new Set(m.tools)].join(", ")}` : "",
                  m.meta ? formatMeta(m.meta) : "",
                  m.status === "stopped" ? "stopped" : m.status === "failed" ? "failed" : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            )}
          </div>
        );
      })}
      {error && <p className="font-mono text-xs text-destructive">{error}</p>}
      <div ref={bottom} />
    </div>
  );
}

function Composer({
  busy, disabled = false, disabledHint, onSend, onStop,
}: { busy: boolean; disabled?: boolean; disabledHint?: string; onSend: (text: string) => void; onStop: () => void }) {
  const [input, setInput] = useState("");
  function send() {
    const text = input.trim();
    if (!text || busy || disabled) return;
    setInput("");
    onSend(text);
  }
  return (
    <form className="mt-4 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <textarea
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (composerKeyAction({ key: e.key, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing }) === "send") {
            e.preventDefault();
            send();
          }
        }}
        disabled={disabled}
        rows={Math.min(8, Math.max(1, input.split("\n").length))}
        placeholder={
          disabled
            ? disabledHint
            : busy
              ? "Reply streaming… you can keep typing"
              : "Message… (Enter sends, Shift+Enter for a new line)"
        }
        dir="auto"
        aria-label="Message"
        className="min-h-10 w-full min-w-0 resize-none rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60 dark:bg-input/30"
      />
      {busy ? (
        <Button type="button" variant="outline" onClick={onStop} className="h-10">
          Stop
        </Button>
      ) : (
        <Button type="submit" disabled={!input.trim() || disabled} className="h-10">
          Send
        </Button>
      )}
    </form>
  );
}
