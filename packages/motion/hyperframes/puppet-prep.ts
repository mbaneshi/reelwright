// bun packages/motion/hyperframes/puppet-prep.ts <voice.wav> <outDir> — cuts the three EP02 puppet shots from the voice and
// writes rows/puppet.json (envelopes computed here, by code; the shot list is the only "data").
import { join } from "node:path";
import { cutVoice, validateRows } from "./catalog";

const [voice, outDir] = process.argv.slice(2);
const shots = [
  { name: "puppet-1", pose: "neutral", bg: "gold", line: "یک جمله، چند قدم؟", from: 0.0, to: 4.64 },
  { name: "puppet-2", pose: "point", bg: "teal", line: "ابزار = عمل", from: 30.46, to: 36.21 },
  { name: "puppet-3", pose: "think", bg: "purple", line: "قسمت بعد: context", from: 39.6, to: 42.94 },
];
const rows = shots.map(({ from, to, ...s }) => {
  const seconds = +(to - from + 0.4).toFixed(2), audio = `${s.name}.wav`;
  return { ...s, audio, seconds, envelope: cutVoice(voice, from, seconds, join(outDir, audio)) };
});
validateRows("puppet", rows);
await Bun.write(join(import.meta.dir, "rows/puppet.json"), JSON.stringify(rows, null, 1));
console.log(rows.map((r) => `${r.name} ${r.seconds}s ${r.envelope.slice(0, 40)}…`).join("\n"));
