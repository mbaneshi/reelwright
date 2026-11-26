import type { Backend } from "../types";

/** Free local fallback. No tool use, so stages that need web research can't run on it. */
export function ollama(opts: { model?: string; host?: string; fetchImpl?: typeof fetch } = {}): Backend {
  const model = opts.model ?? "gemma4:26b";
  const host = opts.host ?? process.env.OLLAMA_HOST ?? "http://127.0.0.1:11434";
  const f = opts.fetchImpl ?? fetch;
  return {
    name: "ollama",
    model,
    async complete({ prompt, tools, timeoutMs }) {
      if (tools.length) throw new Error(`ollama backend cannot use tools (${tools.join(", ")}); use the claude backend for this stage`);
      let res: Response;
      try {
        res = await f(`${host}/api/chat`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }], format: "json", stream: false }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (e) {
        throw new Error(`ollama backend unreachable at ${host}: ${(e as Error).message}`);
      }
      if (!res.ok) throw new Error(`ollama backend HTTP ${res.status}`);
      const json = (await res.json()) as { message?: { content?: string } };
      return json.message?.content ?? "";
    },
  };
}
