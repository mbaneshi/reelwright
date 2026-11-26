import { Composition, Still } from "remotion";
import { Captions, captionsSchema } from "./comps/Captions";
import { Chart, chartSchema } from "./comps/Chart";
import { Episode, episodeSchema, Long, longSchema, LowerThird, lowerThirdSchema } from "./comps/Extras";
import { formatSchema, Hook, hookSchema } from "./comps/Hook";
import { LottieProbe } from "./comps/LottieProbe";
import { Loop, loopSchema } from "./comps/Loop";
import { Puppet, puppetSchema } from "./comps/Puppet";
import { Slide, slideSchema } from "./comps/Slide";
import { Terminal, terminalSchema } from "./comps/Terminal";

// Catalog compositions (#323). Each declares its own strict Zod schema (comps/registry.ts); the runner
// (remotion/catalog.ts) validates props against it before rendering, because Remotion itself does not.
// The model supplies data; these reviewed components render it.
const hookDefaults = { pill: "Claude Code از صفر تا agent · قسمت ۲", title: "یک جمله، چند قدم؟", dir: "rtl" as const };
const formats = { story: [1080, 1920], square: [1080, 1080], wide: [1920, 1080] } as const;

export const CatalogCompositions: React.FC = () => (
  <>
    <Composition id="Hook" component={Hook} schema={hookSchema} defaultProps={hookDefaults} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="HookFormat" component={Hook} schema={formatSchema} defaultProps={{ ...hookDefaults, format: "story" as const }} durationInFrames={90} fps={30} width={1080} height={1920}
      calculateMetadata={({ props }) => ({ width: formats[props.format][0], height: formats[props.format][1] })} />
    <Composition id="Captions" component={Captions} schema={captionsSchema} defaultProps={{ combineMs: 1200 }} durationInFrames={369} fps={30} width={1080} height={1920} />
    <Composition id="Loop" component={Loop} schema={loopSchema} durationInFrames={270} fps={30} width={1080} height={1920}
      defaultProps={{ top: "GATHER CONTEXT", center: "TASK", left: "TAKE ACTION", right: "VERIFY RESULTS", repeat: "REPEAT", done: "DONE", laps: 2 }} />
    <Composition id="Chart" component={Chart} schema={chartSchema} durationInFrames={120} fps={30} width={1080} height={1920}
      defaultProps={{ title: "mytodo در عدد", note: "منبع: GitHub و ledger.jsonl", rows: [{ label: "PR ادغام‌شده", value: 1, chip: "intro" as const }] }} />
    <Composition id="Terminal" component={Terminal} schema={terminalSchema} durationInFrames={300} fps={30} width={1080} height={1920}
      defaultProps={{ command: 'claude "fix the failing tests"', lines: [
        { at: 70, phase: "gather" as const, text: "Bash npm test" }, { at: 95, phase: "result" as const, text: "✗ 2 failed · cart.test.ts" },
        { at: 120, phase: "gather" as const, text: "Search \"applyDiscount\"" }, { at: 145, phase: "gather" as const, text: "Read src/cart/pricing.ts" },
        { at: 175, phase: "action" as const, text: "Update src/cart/pricing.ts (+4 −2)" }, { at: 210, phase: "verify" as const, text: "Bash npm test" },
        { at: 240, phase: "result" as const, text: "✓ all tests passed" } ] }} />
    <Composition id="LowerThird" component={LowerThird} schema={lowerThirdSchema} defaultProps={{ name: "مهدی بانشی", role: "Technical Builder · mbaneshi.ir" }} durationInFrames={90} fps={30} width={1080} height={1920} />
    <Composition id="LottieProbe" component={LottieProbe} durationInFrames={60} fps={30} width={1080} height={1080} />
    <Composition id="Episode" component={Episode} schema={episodeSchema} durationInFrames={654} fps={30} width={1080} height={1920}
      defaultProps={{ pill: hookDefaults.pill, title: hookDefaults.title, next: "context چطور پر می‌شه؟" }} />
    <Composition id="Long" component={Long} schema={longSchema} durationInFrames={654} fps={30} width={1080} height={1920}
      defaultProps={{ repeats: 1, pill: hookDefaults.pill, title: hookDefaults.title, next: "context چطور پر می‌شه؟" }}
      calculateMetadata={({ props }) => ({ durationInFrames: 654 * props.repeats })} />
    <Composition id="Puppet" component={Puppet} schema={puppetSchema} durationInFrames={120} fps={30} width={1080} height={1920}
      defaultProps={{ pose: "wave" as const, chip: "intro" as const, caption: "یک جمله به Claude Code می‌دی", audioFromSec: 0.2 }} />
    <Still id="Slide" component={Slide} schema={slideSchema} width={1080} height={1350}
      defaultProps={{ index: 1, total: 4, eyebrow: "حلقهٔ agentic", title: "یک جمله، چند قدم؟", body: "Claude Code کار را در سه مرحله انجام می‌دهد." }} />
  </>
);
