import { continueRender, delayRender, staticFile } from "remotion";
import { FONT_FILES } from "../../frame";

// Load the repo's brand fonts (the vendored variable woff2 files) before the first frame renders.
const FONTS = Object.entries(FONT_FILES) as [string, string][]; // served from packages/carousel/fonts (publicDir)
let loaded = false;
export function loadFonts() {
  if (loaded || typeof document === "undefined") return;
  loaded = true;
  const h = delayRender("brand fonts");
  Promise.all(
    FONTS.map(([family, file]) => {
      const f = new FontFace(family, `url(${staticFile(file)}) format("woff2")`, { weight: "100 900" });
      return f.load().then((ff) => document.fonts.add(ff));
    }),
  ).then(() => continueRender(h), (e) => { console.error(e); continueRender(h); });
}
