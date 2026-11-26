"""Persian/Arabic text for Blender FONT objects (issue #111).

Blender 5.2's text objects do no complex-script shaping: raw Persian renders unjoined and in
reverse order, and there is no upstream work in flight to fix that. So text is shaped here,
before it reaches Blender: arabic-reshaper picks each letter's joined presentation form,
python-bidi reorders it into display order.

Verified on Blender 5.2.2 LTS with Vazirmatn: joining, ZWNJ, گ چ پ ژ ک ی, Persian digits and
embedded Latin all render correctly. Known limits of this approach (a HarfBuzz → curves
engine would lift them; see the research doc):
  - harakat (vowel marks) are dropped: Blender can't position combining marks, and kept marks
    advance like letters and break spacing
  - no OpenType contextual forms or kerning
Wrapping must happen on the *logical* string, with bidi applied per line afterwards —
applying bidi first and letting Blender wrap puts the last words on the first line.
"""
import re

import arabic_reshaper
from bidi import get_display

_RTL = re.compile("[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]")
_RESHAPER = arabic_reshaper.ArabicReshaper()  # default config deletes harakat, on purpose
_LATIN = re.compile("[A-Za-z]")
_FA_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")


def is_rtl(text):
    return bool(_RTL.search(text))


def normalize(text, persian_digits=True):
    # «هٔ» (heh + combining hamza) would lose its hamza with the harakat; the precomposed «ۀ»
    # is a letter, not a mark, so it survives.
    text = text.replace("\u0647\u0654", "\u06C0")
    if not persian_digits:
        return text
    # Only digits in Persian words: "v2", "HTTP/2" or a URL keep their Latin digits.
    return " ".join(w if _LATIN.search(w) else w.translate(_FA_DIGITS) for w in text.split(" "))


def visual(line):
    """One logical line → the string to put in a FONT curve's body."""
    if not is_rtl(line):
        return line
    v = get_display(_RESHAPER.reshape(line))
    # Vazirmatn has no isolated-form glyph for ۀ (U+FBA4) but does have U+06C0 itself.
    return v.replace("\uFBA4", "\u06C0")


def wrap(text, fits):
    """Greedy word wrap in logical order. `fits(logical_line)` measures the shaped line."""
    lines, cur = [], []
    for word in text.split():
        if cur and not fits(" ".join(cur + [word])):
            lines.append(" ".join(cur))
            cur = [word]
        else:
            cur.append(word)
    if cur:
        lines.append(" ".join(cur))
    return lines
