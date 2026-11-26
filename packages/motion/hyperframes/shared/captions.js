// Word-level Persian captions for HyperFrames templates (#323). Plain script, no imports: loaded
// with <script src="captions.js"> and exposed as window.HFCaptions. Text is always set with
// textContent. CSS classes: .page, .ltr, .w, .w.on, .w.done (styled by the template).
(function (root) {
  const END = /[.؟?!؛،:]$/;
  const LATIN = /^[A-Za-z0-9]/;

  // Pages of up to `max` words, breaking after sentence punctuation; a one-word page is folded
  // into the page before it when that stays short, so the line doesn't jump for one word.
  function paginate(words, max = 5) {
    const pages = []; let cur = [];
    for (const w of words) { cur.push(w); if (cur.length >= max || END.test(w.w)) { pages.push(cur); cur = []; } }
    if (cur.length) pages.push(cur);
    for (let i = pages.length - 1; i > 0; i--) if (pages[i].length === 1 && pages[i - 1].length < max + 1) { pages[i - 1].push(...pages[i]); pages.splice(i, 1); }
    return pages;
  }

  // Builds the pages inside `host` and schedules them on `tl`. `offset` shifts every timing.
  function mount(tl, host, words, opts = {}) {
    const offset = opts.offset || 0, max = opts.max || 5, doc = host.ownerDocument;
    const pages = paginate(words, max);
    pages.forEach((page, pi) => {
      const el = doc.createElement("div"); el.className = "page"; el.style.opacity = 0;
      // Consecutive Latin words share one LTR group so "Claude Code" keeps its order in an RTL line;
      // a Latin word ending in punctuation is isolated RTL so the mark sits on the Persian side.
      const spans = []; let ltr = null;
      page.forEach((w) => {
        const s = doc.createElement("span"); s.className = "w"; s.textContent = w.w; spans.push(s);
        if (LATIN.test(w.w)) {
          if (/[^A-Za-z0-9]$/.test(w.w)) { s.dir = "rtl"; s.style.unicodeBidi = "isolate"; }
          if (!ltr) { ltr = doc.createElement("span"); ltr.className = "ltr"; ltr.dir = "ltr"; el.appendChild(ltr); }
          ltr.appendChild(s);
        } else { ltr = null; el.appendChild(s); }
      });
      host.appendChild(el);
      const start = offset + page[0].s, end = offset + (pages[pi + 1] ? pages[pi + 1][0].s : page[page.length - 1].e + 0.4);
      tl.set(el, { opacity: 1 }, start).set(el, { opacity: 0 }, end);
      tl.fromTo(el, { y: 18 }, { y: 0, duration: 0.18, ease: "power2.out", immediateRender: false }, start);
      page.forEach((w, i) => {
        tl.set(spans[i], { className: "w on" }, offset + w.s).set(spans[i], { className: "w done" }, offset + w.e);
        tl.fromTo(spans[i], { scale: 1.12 }, { scale: 1, duration: 0.2, ease: "power2.out", immediateRender: false }, offset + w.s);
      });
    });
    return pages.length;
  }

  root.HFCaptions = { paginate, mount };
})(typeof window !== "undefined" ? window : globalThis);
