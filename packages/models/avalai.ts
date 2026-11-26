// AvalAI connection facts (issue #232). OpenAI-compatible surface at /v1; account API at /user/v1
// (~/aval-ai/MASTERY.md "Three API surfaces"). The key comes only from the environment
// (AVALAI_API_KEY, kept in ~/.secrets) — never logged, never written anywhere.
export const AVALAI_BASE_URL = "https://api.avalai.ir/v1";
export const AVALAI_USER_URL = "https://api.avalai.ir/user/v1";

export function avalaiKey(env: Record<string, string | undefined> = process.env): string {
  const key = env.AVALAI_API_KEY;
  if (!key) throw new Error("AVALAI_API_KEY is not set — add `export AVALAI_API_KEY=…` to ~/.secrets and restart the process");
  return key;
}

export const hasAvalaiKey = (env: Record<string, string | undefined> = process.env) => Boolean(env.AVALAI_API_KEY);
