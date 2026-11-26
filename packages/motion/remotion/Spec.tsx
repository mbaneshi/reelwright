// Draws an AnimationSpec at the current frame from frame.ts (the shared reviewed core). Text goes in
// as React children, never as HTML. Fonts are the vendored woff2 files, loaded before any frame renders.
import { useEffect, useMemo, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame } from "remotion";
import type { AnimationSpec } from "../../resolve/fusion/spec";
import { camel, dynamicCss, FONT_FILES, layout, stateAt, tracks } from "../frame";

const style = (css: Record<string, string>) => Object.fromEntries(Object.entries(css).map(([k, v]) => [camel(k), v])) as React.CSSProperties;

function useFonts(spec: AnimationSpec) {
  const [handle] = useState(() => delayRender("vendored fonts"));
  useEffect(() => {
    const fams = new Set<keyof typeof FONT_FILES>();
    for (const l of spec.layers) { if (l.kind === "text") fams.add(l.font.family); if (l.kind === "rect" && l.label) fams.add(l.label.font.family); }
    Promise.all([...fams].map((f) => new FontFace(f, `url("${staticFile(FONT_FILES[f])}") format("woff2")`, { weight: "100 900" }).load().then((ff) => document.fonts.add(ff))))
      .then(() => continueRender(handle))
      .catch((e) => { throw e; });
  }, [handle, spec]);
}

export const Spec: React.FC<{ spec: AnimationSpec }> = ({ spec }) => {
  useFonts(spec);
  const f = useCurrentFrame();
  const nodes = useMemo(() => layout(spec), [spec]);
  const trs = useMemo(() => tracks(spec), [spec]);
  const st = stateAt(spec, f, trs);
  return (
    <AbsoluteFill>
      {nodes.map((n) => (
        <div key={n.id} style={style({ ...n.css, ...dynamicCss(st[n.id]) })}>
          {n.textCss ? <span style={style(n.textCss)}>{n.text}</span> : n.text}
        </div>
      ))}
    </AbsoluteFill>
  );
};
