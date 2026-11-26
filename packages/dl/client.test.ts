import { test, expect } from "bun:test";
import {
  parseTimestamp,
  pickAudio,
  pickTranscript,
  summarizeResources,
  chatError,
  type Resource,
} from "./client";

const r = (over: Partial<Resource>): Resource => ({
  id: "r1",
  kind: "video",
  title: "Talk",
  label: "720p · MP4",
  filename: "Talk.mp4",
  size: null,
  size_estimated: false,
  duration_seconds: null,
  supported: true,
  unsupported_reason: null,
  details: {},
  ...over,
});

test("parseTimestamp accepts h:mm:ss, m:ss and seconds", () => {
  expect(parseTimestamp("90")).toBe(90);
  expect(parseTimestamp("10:00")).toBe(600);
  expect(parseTimestamp("1:02:03")).toBe(3723);
  expect(() => parseTimestamp("ten")).toThrow("isn't a time");
  expect(() => parseTimestamp("1:2:3:4")).toThrow("isn't a time");
});

test("pickAudio takes the first supported audio resource", () => {
  const list = [r({ id: "v" }), r({ id: "a1", kind: "audio", supported: false }), r({ id: "a2", kind: "audio" })];
  expect(pickAudio(list)?.id).toBe("a2");
  expect(pickAudio([r({})])).toBeNull();
});

test("pickTranscript prefers the requested language, then creator tracks over auto-generated", () => {
  const t = (id: string, lang: string, auto: boolean) =>
    r({ id, kind: "transcript", details: { subtitle_lang: lang, subtitle_auto: auto } });
  const list = [t("auto-en", "en-orig", true), t("de", "de", false), t("en", "en-US", false)];
  expect(pickTranscript(list, "de")?.id).toBe("de");
  expect(pickTranscript(list, "en")?.id).toBe("en");
  expect(pickTranscript(list)?.id).toBe("de");
  expect(pickTranscript([t("auto-en", "en-orig", true)], "fr")?.id).toBe("auto-en");
  expect(pickTranscript([r({})])).toBeNull();
});

test("summarizeResources is compact and chat-sized", () => {
  const lines = summarizeResources([
    r({ id: "r1", label: "1080p · MP4 · H.264", size: 268_000_000, size_estimated: true, duration_seconds: 635 }),
    r({ id: "r2", kind: "transcript", label: "English · TXT + SRT" }),
    r({ id: "r3", kind: "video", supported: false, label: "Protected", unsupported_reason: "DRM" }),
  ]);
  expect(lines).toEqual([
    "r1 · video · 1080p · MP4 · H.264 · ~268 MB · 10:35",
    "r2 · transcript · English · TXT + SRT",
    "r3 · video · Protected · unsupported: DRM",
  ]);
});

test("summarizeResources caps long lists", () => {
  const many = Array.from({ length: 40 }, (_, i) => r({ id: `r${i}` }));
  const lines = summarizeResources(many, 25);
  expect(lines).toHaveLength(26);
  expect(lines[25]).toBe("…and 15 more");
});

test("chatError turns failures into one actionable sentence", () => {
  expect(chatError({ unreachable: true }).message).toBe(
    "DL Sidecar isn't running — start it with `dl service start`.",
  );
  expect(chatError({ status: 401 }).message).toContain("rejected the token");
  expect(
    chatError({ status: 400, body: { error: { code: "blocked_target", message: "That address points at a private network.", hint: "Set allow_private_hosts." } } }).message,
  ).toBe("That address points at a private network. Set allow_private_hosts.");
  expect(chatError({ status: 500 }).message).toBe("DL Sidecar failed (HTTP 500).");
});
