"""Schrift für das Android-Widget-Bild (lib/widget.js): Umrisse von Inter (SIL Open Font License 1.1, (c) The Inter Project Authors,
https://github.com/rsms/inter) als Vielecke, nur die Zeichen, die das Bild braucht. Erzeugt lib/widgetfont.js.
Aufruf: python3 tools/widgetfont.py [Pfad zu Inter-Bold.otf] [Pfad zu Inter-SemiBold.otf]"""
import sys, math
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen

CHARS = ''.join(chr(c) for c in range(32, 127)) + 'ÄÖÜäöüéèàçâêîôûÉÀ«»·–’…→'
B = 90
def enc(v):
    v = int(round(v)) + 2000
    assert 0 <= v < B * B, v
    return chr(35 + v // B) + chr(35 + v % B)

class Flat(BasePen):
    def __init__(self, gs, k):
        super().__init__(gs); self.k = k; self.cs = []; self.cur = None
    def _moveTo(self, p): self.cur = [p]; self.cs.append(self.cur)
    def _lineTo(self, p): self.cur.append(p)
    def _curveToOne(self, a, b, c):
        p0 = self.cur[-1]; L = math.dist(p0, a) + math.dist(a, b) + math.dist(b, c); n = max(2, min(14, int(L * self.k / 45)))
        for i in range(1, n + 1):
            t = i / n; u = 1 - t
            self.cur.append((u**3*p0[0]+3*u*u*t*a[0]+3*u*t*t*b[0]+t**3*c[0], u**3*p0[1]+3*u*u*t*a[1]+3*u*t*t*b[1]+t**3*c[1]))
    def _qCurveToOne(self, a, b):
        p0 = self.cur[-1]; n = 4
        for i in range(1, n + 1):
            t = i / n; u = 1 - t
            self.cur.append((u*u*p0[0]+2*u*t*a[0]+t*t*b[0], u*u*p0[1]+2*u*t*a[1]+t*t*b[1]))
    def _closePath(self): pass

def font(path):
    f = TTFont(path); gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f['head'].unitsPerEm; k = 1000 / upm; out = {}
    for ch in CHARS:
        g = cmap.get(ord(ch))
        if not g: continue
        p = Flat(gs, k); gs[g].draw(p)
        cs = []
        for c in p.cs:
            pts = [(x * k, y * k) for x, y in c]
            if len(pts) > 2 and math.dist(pts[0], pts[-1]) < 0.5: pts.pop()
            if len(pts) >= 3: cs.append(''.join(enc(x) + enc(y) for x, y in pts))
        out[ch] = enc(gs[g].width * k) + '~'.join(cs)
    return out

def js(d):
    import json
    return json.dumps(d, ensure_ascii=False, separators=(',', ':'))

b = font(sys.argv[1] if len(sys.argv) > 1 else '/usr/share/fonts/opentype/inter/Inter-Bold.otf')
s = font(sys.argv[2] if len(sys.argv) > 2 else '/usr/share/fonts/opentype/inter/Inter-SemiBold.otf')
with open('lib/widgetfont.js', 'w', encoding='utf8') as fh:
    fh.write('/* Erzeugt von tools/widgetfont.py – nicht von Hand ändern. Schrift: Inter Bold und SemiBold (SIL Open Font License 1.1,\n'
             '   (c) The Inter Project Authors, https://github.com/rsms/inter), nur die Umrisse der Zeichen für das Widget-Bild, als Vielecke.\n'
             '   Je Zeichen: Vorschub, dann Umrisse («~»-getrennt), je Wert zwei Zeichen (Basis 90 ab «#», minus 2000), Einheit 1/1000 Geviert. */\n')
    fh.write('export const FB = ' + js(b) + ';\nexport const FS = ' + js(s) + ';\n')
print('ok', len(b), len(s))
