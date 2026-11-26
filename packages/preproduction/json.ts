/** Pull the first JSON value out of model output that may wrap it in prose or code fences. */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.search(/[[{]/);
  if (start < 0) throw new Error(`no JSON in model output: ${text.slice(0, 200)}`);
  for (let end = body.length; end > start; end--) {
    const ch = body[end - 1];
    if (ch !== "}" && ch !== "]") continue;
    try {
      return JSON.parse(body.slice(start, end));
    } catch {
      // keep shrinking
    }
  }
  throw new Error(`no JSON in model output: ${text.slice(0, 200)}`);
}
