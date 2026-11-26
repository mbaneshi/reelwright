import { describe, expect, test } from "bun:test";
import {
  composerKeyAction, formatMeta, fromEveMessages, fromRows, fromUIMessages, isConversationId, isSessionId,
  isTurnId, lastTurn, lastUserText, storedTurns, toDirectMessages, toMsg, type Msg,
} from "./chat-state";

// #270: both backends now stream through upstream SDKs (AI SDK `useChat` for the claude CLI, eve's
// `useEveAgent`), and these adapters turn either message shape into one view model.

const luna = { model: "gpt-6-luna", provider: "avalai", units: 0.0005, ms: 900 };
const rows: Msg[] = [
  { role: "user", text: "hi" },
  { role: "assistant", text: "hello", meta: luna },
  { role: "user", text: "and?" },
  { role: "assistant", text: "cut off", stopped: true },
];

describe("Backend A (AI SDK UI messages)", () => {
  test("stored rows become useChat's initial messages, keeping meta and stopped", () => {
    const ms = toDirectMessages(rows);
    expect(ms.map((m) => m.role)).toEqual(["user", "assistant", "user", "assistant"]);
    expect(ms[1].parts).toEqual([{ type: "text", text: "hello" }]);
    expect(ms[1].metadata.meta).toEqual(luna);
    expect(ms[3].metadata.stopped).toBe(true);
    expect(new Set(ms.map((m) => m.id)).size).toBe(4);
  });

  test("round-trips into view messages; the streaming flag marks only the trailing assistant", () => {
    const view = fromUIMessages(toDirectMessages(rows.slice(0, 2)), true);
    expect(view.map((v) => [v.role, v.text, v.status])).toEqual([["user", "hi", undefined], ["assistant", "hello", "streaming"]]);
    expect(view[1].meta).toEqual(luna);
    expect(fromUIMessages(toDirectMessages(rows))[3].status).toBe("stopped");
  });

  test("text parts are joined, other parts and system messages ignored", () => {
    const view = fromUIMessages([
      { id: "s", role: "system", parts: [{ type: "text", text: "sys" }] },
      { id: "a", role: "assistant", parts: [{ type: "step-start" }, { type: "text", text: "a" }, { type: "reasoning", text: "r" }, { type: "text", text: "b" }] },
    ]);
    expect(view).toEqual([{ id: "a", role: "assistant", text: "ab", tools: [] }]);
  });

  test("lastUserText is what the route sends to the CLI", () => {
    expect(lastUserText(toDirectMessages(rows))).toBe("and?");
    expect(lastUserText([])).toBe("");
  });
});

describe("Backend B (eve messages)", () => {
  const eve = [
    { id: "u1", role: "user", parts: [{ type: "text", text: "list scenes" }], metadata: { turnId: "t1" } },
    { id: "a1", role: "assistant", parts: [{ type: "dynamic-tool", toolName: "obs_list_scenes" }], metadata: { turnId: "t1", status: "complete" } },
    { id: "a2", role: "assistant", parts: [{ type: "text", text: "3 scenes" }], metadata: { turnId: "t1", status: "complete" } },
    { id: "u2", role: "user", parts: [{ type: "text", text: "thanks" }], metadata: { turnId: "t2" } },
    { id: "a3", role: "assistant", parts: [{ type: "text", text: "you're" }, { type: "text", text: " welcome" }], metadata: { turnId: "t2", status: "streaming" } },
  ];

  test("each turn's cost lands on its last assistant message (matched by turnId); tools are listed", () => {
    const meta2 = { ...luna, units: 0.0002 };
    const view = fromEveMessages(eve, { t1: { meta: luna }, t2: { meta: meta2 } });
    expect(view.find((v) => v.id === "a1")).toMatchObject({ tools: ["obs_list_scenes"], text: "" });
    expect(view.find((v) => v.id === "a1")?.meta).toBeUndefined();
    expect(view.find((v) => v.id === "a2")?.meta).toEqual(luna);
    expect(view.find((v) => v.id === "a3")).toMatchObject({ text: "you're welcome", status: "streaming", meta: meta2 });
  });

  test("a turn that was never recorded doesn't shift the others (the bug position-matching had)", () => {
    const view = fromEveMessages(eve, { t2: { meta: luna, stopped: true } });
    expect(view.find((v) => v.id === "a2")?.meta).toBeUndefined();
    expect(view.find((v) => v.id === "a3")).toMatchObject({ meta: luna, status: "stopped" });
  });

  test("messages without a turnId get no turn info; failed status is kept", () => {
    const view = fromEveMessages([{ id: "x", role: "assistant", parts: [], metadata: { status: "failed" } }], { t1: { meta: luna } });
    expect(view[0]).toMatchObject({ status: "failed" });
    expect(view[0].meta).toBeUndefined();
  });

  test("lastTurn gives the user text, the assistant text after it, and eve's turnId", () => {
    expect(lastTurn(eve)).toEqual({ user: "thanks", assistant: "you're welcome", turnId: "t2" });
    expect(lastTurn(eve.slice(0, 3))).toEqual({ user: "list scenes", assistant: "3 scenes", turnId: "t1" });
    expect(lastTurn(eve.slice(0, 4))).toEqual({ user: "thanks", assistant: "", turnId: "t2" });
    expect(lastTurn([])).toEqual({ user: "", assistant: "" });
  });

  test("stored rows fall back to view messages; storedTurns keys meta/stopped by turnId", () => {
    expect(fromRows(rows).map((v) => v.status)).toEqual([undefined, undefined, undefined, "stopped"]);
    const withTurns: Msg[] = [{ role: "assistant", text: "a", meta: luna, turnId: "turn_0" }, { role: "assistant", text: "b", stopped: true, turnId: "turn_1" }, { role: "assistant", text: "old" }];
    expect(storedTurns(withTurns)).toEqual({ turn_0: { meta: luna }, turn_1: { stopped: true } });
  });
});

describe("composerKeyAction", () => {
  test("Enter sends", () => expect(composerKeyAction({ key: "Enter", shiftKey: false })).toBe("send"));
  test("Shift+Enter is a newline", () => expect(composerKeyAction({ key: "Enter", shiftKey: true })).toBe("none"));
  test("Enter while an IME is composing (Persian input) does not send", () =>
    expect(composerKeyAction({ key: "Enter", shiftKey: false, isComposing: true })).toBe("none"));
  test("other keys do nothing", () => expect(composerKeyAction({ key: "a", shiftKey: false })).toBe("none"));
});

describe("formatMeta / toMsg / isConversationId", () => {
  test("formatMeta shows only what's present", () => {
    expect(formatMeta({ model: "gpt-6-luna", provider: "avalai", units: 0.000514, ms: 1240 })).toBe("gpt-6-luna · avalai · 0.00051 u · 1.2 s");
    expect(formatMeta({ model: "claude", provider: "claude-cli", ms: 800 })).toBe("claude · claude-cli · 800 ms");
  });
  test("toMsg reads stored rows, skips tool rows, keeps valid meta only", () => {
    expect(toMsg("user", { text: "hi" })).toEqual({ role: "user", text: "hi" });
    expect(toMsg("tool", { text: "x" })).toBeNull();
    expect(toMsg("assistant", { text: "a", meta: { model: "m", provider: "p" } })?.meta).toEqual({ model: "m", provider: "p" });
    expect(toMsg("assistant", { text: "a", meta: { model: 1 } })?.meta).toBeUndefined();
    expect(toMsg("assistant", null)).toEqual({ role: "assistant", text: "" });
  });
  test("toMsg keeps the stopped flag and a valid turnId", () => {
    expect(toMsg("assistant", { text: "a", stopped: true, turnId: "turn_3" })).toEqual({ role: "assistant", text: "a", stopped: true, turnId: "turn_3" });
    expect(toMsg("assistant", { text: "a", stopped: "yes", turnId: "x y" })).toEqual({ role: "assistant", text: "a" });
  });
  test("isTurnId accepts eve turn ids only", () => {
    expect(isTurnId("turn_12")).toBe(true);
    for (const bad of ["", "a b", "x';drop", 5]) expect(isTurnId(bad)).toBe(false);
  });
  test("isSessionId accepts eve-style ids only", () => {
    expect(isSessionId("ses_01HZ8abcDEF-12")).toBe(true);
    for (const bad of ["", "a b", "x';drop", "short", 42, "a".repeat(200)]) expect(isSessionId(bad)).toBe(false);
  });
  test("isConversationId accepts uuids only", () => {
    expect(isConversationId("516c4fd1-f12a-40f7-9436-fc93c5328461")).toBe(true);
    for (const bad of ["new", "x' or 1=1", "__proto__", "", undefined]) expect(isConversationId(bad)).toBe(false);
  });
});
