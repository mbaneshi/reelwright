import { expect, test } from "bun:test";
import { claudeArgs, claudeCli } from "../backends/claude-cli";
import { ollama } from "../backends/ollama";
import { getBackend } from "../backends";

test("claude args never allow write tools; web tools only when asked", () => {
  const plain = claudeArgs("p", []);
  expect(plain).toContain("--output-format");
  const disallowed = plain[plain.indexOf("--disallowedTools") + 1].split(",");
  for (const t of ["Bash", "Write", "Edit", "NotebookEdit", "WebSearch", "WebFetch"]) expect(disallowed).toContain(t);
  expect(plain).not.toContain("--allowedTools");

  const web = claudeArgs("p", ["WebSearch", "WebFetch"]);
  expect(web[web.indexOf("--allowedTools") + 1]).toBe("WebSearch,WebFetch");
  const webDisallowed = web[web.indexOf("--disallowedTools") + 1].split(",");
  expect(webDisallowed).not.toContain("WebSearch");
  expect(webDisallowed).toContain("Bash");

  expect(plain).toContain("--strict-mcp-config");
  expect(plain).toContain("--safe-mode");
  expect(plain[plain.indexOf("--tools") + 1]).toBe("");
  expect(web[web.indexOf("--tools") + 1]).toBe("WebSearch,WebFetch");
  const mixed = claudeArgs("p", ["WebSearch", "Bash"]);
  expect(mixed[mixed.indexOf("--tools") + 1]).toBe("WebSearch");
  expect(mixed[mixed.indexOf("--allowedTools") + 1]).toBe("WebSearch");
});

test("claude backend rejects with a clear error when the binary is missing", async () => {
  const b = claudeCli({ bin: "/nonexistent/claude-binary" });
  await expect(b.complete({ prompt: "x", tools: [], timeoutMs: 5_000 })).rejects.toThrow("claude backend");
});

test("ollama backend posts to /api/chat and returns message content", async () => {
  let body: any;
  const fetchImpl = (async (url: string, init: any) => {
    body = { url, ...JSON.parse(init.body) };
    return new Response(JSON.stringify({ message: { content: '{"ok":true}' } }));
  }) as unknown as typeof fetch;
  const b = ollama({ model: "gemma4:26b", host: "http://h:1", fetchImpl });
  expect(await b.complete({ prompt: "hi", tools: [], timeoutMs: 1_000 })).toBe('{"ok":true}');
  expect(body).toMatchObject({ url: "http://h:1/api/chat", model: "gemma4:26b", format: "json", stream: false });
});

test("ollama backend refuses tool stages", async () => {
  const b = ollama({ fetchImpl: (async () => new Response("{}")) as unknown as typeof fetch });
  await expect(b.complete({ prompt: "x", tools: ["WebSearch"], timeoutMs: 1_000 })).rejects.toThrow("ollama backend cannot use tools");
});

test("registry has claude and ollama; unknown throws", () => {
  expect(getBackend("claude").name).toBe("claude");
  expect(getBackend("ollama").name).toBe("ollama");
  expect(() => getBackend("nope")).toThrow('unknown LLM backend "nope"');
});

test("avalai backend: registered, refuses tools, delegates to the draft job chain", async () => {
  const { avalai } = await import("../backends/avalai");
  expect(getBackend("avalai").name).toBe("avalai");
  let seen: any;
  const b = avalai({ complete: async (job, prompt, o) => { seen = { job, prompt, o }; return '{"ok":true}'; } });
  expect(b.model).toMatch(/^avalai:.+ → ollama:gemma4:26b$/);
  await expect(b.complete({ prompt: "p", tools: ["WebSearch"], timeoutMs: 1000 })).rejects.toThrow(/cannot use tools/);
  expect(await b.complete({ prompt: "p", tools: [], timeoutMs: 1000 })).toBe('{"ok":true}');
  expect(seen).toEqual({ job: "draft", prompt: "p", o: { timeoutMs: 1000 } });
});
