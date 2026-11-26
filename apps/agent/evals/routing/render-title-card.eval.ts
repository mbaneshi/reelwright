import { defineEval } from "eve/evals";

// Issue #111: the router (a small local model) has to pick render_title_card from a plain
// request, in Persian or English, and hand it clean data. Found by running this for real: gemma
// once sent the title with a literal "\n" in it, which rendered as visible "n\".
const cases = [
  {
    name: "persian-reel-hook",
    prompt: "یک کارت تیتر برای ریلز بساز با این متن: «اگر داده‌هایت پراکنده باشد، هوش مصنوعی همان آشفتگی را به ارث می‌برد»",
    title: /داده‌هایت پراکنده/,
  },
  {
    name: "english-square-card",
    prompt: 'Make a square title card for LinkedIn that says "Foundation first: fix your data before AI"',
    title: /Foundation first/,
    aspect: "1:1",
  },
];

export default cases.map((c) =>
  defineEval({
    description: `routes "${c.name}" to render_title_card`,
    tags: ["routing", "blender"],
    async test(t) {
      await t.send(c.prompt);
      t.succeeded();
      t.notCalledTool("ask_claude_code");
      t.calledTool("render_title_card", {
        count: 1,
        input: {
          title: (v: unknown) => typeof v === "string" && c.title.test(v) && !v.includes("\\n"),
          ...(c.aspect ? { aspect: c.aspect } : {}),
        },
        output: (o: any) => o?.ok === true && typeof o.asset_id === "string",
      });
    },
  }),
);
