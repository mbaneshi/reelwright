import { execFileSync } from "node:child_process";
import { dataRoot as resolveDataRoot } from "@reelwright/media";
import { existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { defineEval } from "eve/evals";

// Issue #117: a plain request about a screen recording has to reach render_device_mockup with
// the path, the trim and the device the user asked for.
const REC = join(resolveDataRoot(), "fixtures/blender/eval-demo.mp4");

export default defineEval({
  description: "routes a laptop-mockup request with a trim to render_device_mockup",
  tags: ["routing", "blender"],
  async test(t) {
    if (!existsSync(REC)) {
      mkdirSync(dirname(REC), { recursive: true });
      execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=s=1920x1080:r=30:d=8",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", REC]);
    }
    await t.send(`Put the screen recording ${REC} into a laptop mockup, just the part from 0:02 to 0:04.`);
    t.succeeded();
    t.notCalledTool("ask_claude_code");
    t.calledTool("render_device_mockup", {
      count: 1,
      input: { recording: REC, device: "laptop" },
      output: (o: any) => o?.ok === true && typeof o.asset_id === "string"
        && o.outputs?.some((x: any) => x.role === "deliverable" && x.frames === 60),
    });
  },
});
