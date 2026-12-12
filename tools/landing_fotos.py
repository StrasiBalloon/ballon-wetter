"""Fotos der Einstiegsseite: landing/foto-src/*.jpg (Originale, NICHT im Repo) → landing/foto/<name>-800 und -1600 als WebP und JPG.
Entfernt alle Metadaten (EXIF, GPS, ICC-Kommentare), dreht nach EXIF-Ausrichtung, wählt die Qualität so, dass die Grenzen eingehalten werden:
Hero (dolomiten-blaser) 1600 px ≤ 190 KB, alle anderen 1600 px ≤ 140 KB, 800 px ≤ 70 KB. Aufruf: python3 tools/landing_fotos.py"""
import glob, io, os, sys
from PIL import Image, ImageOps
R = os.path.join(os.path.dirname(__file__), '..'); SRC = os.path.join(R, 'landing/foto-src'); OUT = os.path.join(R, 'landing/foto')
HERO = 'dolomiten-blaser'
# nur die auf der Seite verwendeten Fotos (Zuordnung in tools/landing.js, FOTO); Bilder mit Menschenmengen in Nahsicht bleiben aussen vor
USED = ['dolomiten-blaser', 'meer-blaser', 'see-start-blaser', 'felder-massenstart', 'gasballone-daemmerung', 'morgenglut-flamme', 'sonnenaufgang-blaser', 'himmel-voller-ballone', 'fiesta-aufstieg-blau', 'fiesta-luftbild']
os.makedirs(OUT, exist_ok=True)
def fit(im, fmt, lim):
    for q in range(82, 30, -4):
        b = io.BytesIO(); im.save(b, fmt, quality=q, **({'method': 6} if fmt == 'WEBP' else {'optimize': True, 'progressive': True}))
        if b.tell() <= lim: return b.getvalue(), q
    return b.getvalue(), q
for f in sorted(glob.glob(os.path.join(SRC, '*.jpg')) + glob.glob(os.path.join(SRC, '*.jpeg'))):
    n = os.path.splitext(os.path.basename(f))[0]
    if n not in USED: continue
    im = ImageOps.exif_transpose(Image.open(f)).convert('RGB')
    clean = Image.new('RGB', im.size); clean.paste(im)  # neues Bild ohne jegliche Metadaten
    for w in (800, 1600):
        lim = (190 if n == HERO else 140) * 1024 if w == 1600 else (95 if n == HERO else 70) * 1024
        for fmt, ext, l in (('WEBP', 'webp', lim), ('JPEG', 'jpg', int(lim * 1.35))):
            ww = w
            while True:  # sehr detailreiche Bilder: lieber etwas kleiner als matschig
                x = clean.resize((ww, round(clean.height * ww / clean.width)), Image.LANCZOS); data, q = fit(x, fmt, l)
                if len(data) <= l or ww < w * 0.6: break
                ww = int(ww * 0.88)
            open(os.path.join(OUT, '%s-%d.%s' % (n, w, ext)), 'wb').write(data)
    print(n, clean.size)
