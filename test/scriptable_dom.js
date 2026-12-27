/* Attrappe der Scriptable-Widget-Schnittstelle für Chrome (Playwright): baut das Widget wie Scriptable aus Stacks, Spacern, Texten und Bildern
   und setzt es mit Flexbox so um, wie SwiftUI es anordnet – möglichst NICHT gutmütig:
   - ListWidget: senkrecht, Inhalt waagrecht UND senkrecht mittig (ohne Spacer wird alles klein in die Mitte gesetzt, wie auf dem iPhone).
   - Stack: waagrecht (Standard) oder senkrecht, Inhalt quer mittig; feste Grösse (size) schrumpft nie, Inhalt mittig; Spacer ohne Länge
     dehnt, und ein Stack mit dehnendem Spacer wird selbst in dieser Richtung «gierig» (nimmt die ganze Breite/Höhe der Eltern).
   - Text: bricht wie SwiftUI auch MITTEN IM WORT um, wenn der Platz fehlt (z. B. «WE» → «W» über «E»), ausser lineLimit 1 (dann «…»);
     minimumScaleFactor verkleinert erst, dann wird gekürzt. Schrift: Inter (Masse nahe SF Pro); pessimistisch: DejaVu Sans (breiter).
   - Device.language() meldet wie das echte Scriptable «en» (die App ist nur englisch), bevorzugte Sprachen und Region wie eingestellt.
   - DrawContext auf <canvas> (Pfade, Ellipsen, Striche), Bilder mit tintColor als Maske, imageOpacity, SF Symbols als einfache SVG-Nachbildung.
   Ergebnis: Bild des Widgets und eine Prüfliste (umgebrochene oder gekürzte Kürzel, Überlauf aus dem Widget, Texte, Ampeln: erste Füllfarbe
   des Lichts = Kernfarbe, bei Grau die Schattenfarbe).
   Nutzung: const { render } = require('./scriptable_dom.js'); await render(page, { src, fam:'medium', dark:false, data, ... }) */
'use strict';
const SIZES = { 430: { small: [170, 170], medium: [364, 170], large: [364, 382] }, 393: { small: [158, 158], medium: [338, 158], large: [338, 354] }, 375: { small: [155, 155], medium: [329, 155], large: [329, 345] },
  /* iPad (ungefähr nach Apple): 12,9″ und 11″ */ 1024: { small: [160, 160], medium: [356, 160], large: [356, 356], extraLarge: [742, 356] },
  /* 11″ quer, gemessen auf Davids iPad (20.12.2026) */ 834: { small: [136, 136], medium: [306, 136], large: [306, 306], extraLarge: [642, 306] } };

function pageCode() {
  /* läuft im Browser */
  const SVG = {
    'location.fill': '<path d="M21 3 3 10.5l7.5 2.9L13.4 21z"/>',
    'mappin.and.ellipse': '<path d="M12 2a6 6 0 0 0-6 6c0 4.2 6 10 6 10s6-5.8 6-10a6 6 0 0 0-6-6zm0 8.3a2.3 2.3 0 1 1 0-4.6 2.3 2.3 0 0 1 0 4.6z"/><ellipse cx="12" cy="20.5" rx="7" ry="2" fill="none" stroke="currentColor" stroke-width="1.6"/>',
    'mappin': '<path d="M12 2a6 6 0 0 0-6 6c0 4.2 6 12 6 12s6-7.8 6-12a6 6 0 0 0-6-6z"/>',
    'mountain.2.fill': '<path d="M1 20 8.5 7l4 6.8L15.5 9 23 20z"/>', 'mountain.2': '<path d="M1 20 8.5 7l4 6.8L15.5 9 23 20z" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    'triangle.fill': '<path d="M12 3 22 20H2z"/>',
    'arrow.up.right': '<path d="M6 18 18 6M9 6h9v9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
    'arrow.right': '<path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
    'leaf.fill': '<path d="M20 3C9 3 4 8 4 15c0 2 .6 3.6 1.4 4.6L3 22l1.4 1 2.4-2.6C8 21.4 9.6 22 11.4 22 18 22 21 15 20 3zM7.5 18.5C10 14 13 11 17 8.5 13.5 12 11 15 9 19.5z"/>', 'leaf': '<path d="M20 3C9 3 4 8 4 15c0 4 3 7 7 7 7 0 10-7 9-19z" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    'balloon.fill': '<ellipse cx="12" cy="9.5" rx="7" ry="8"/><path d="M10.5 17.5h3l-1.5 2z"/><path d="M12 19.5c-1 1.5 1 2 0 3.5" fill="none" stroke="currentColor" stroke-width="1.3"/>',
    'balloon': '<ellipse cx="12" cy="9.5" rx="7" ry="8" fill="none" stroke="currentColor" stroke-width="1.8"/>', 'circle.fill': '<circle cx="12" cy="12" r="9"/>',
    'sunrise.fill': '<path d="M5 17a7 7 0 0 1 14 0z"/><path d="M2 19.5h20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 1.5v5M9.3 4.2 12 1.5l2.7 2.7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    'sunset.fill': '<path d="M5 17a7 7 0 0 1 14 0z"/><path d="M2 19.5h20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 1.5v5M9.3 3.8 12 6.5l2.7-2.7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    'wifi.slash': '<path d="M2 9a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16a5 5 0 0 1 6 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="19.5" r="1.6"/><path d="M4 3l16 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    'key.fill': '<circle cx="7.5" cy="12" r="5"/><path d="M12 10.5h10v3h-2v3h-3v-3h-5z"/>',
    'exclamationmark.triangle.fill': '<path d="M12 2 23 21H1z"/><path d="M12 9v6" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="18" r="1.3" fill="#fff"/>',
    'xmark': '<path d="M5 5l14 14M19 5 5 19" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>'
  };
  const M = window.SMOCK = {};
  M.setup = function (o) {
    const dark = !!o.dark, SC = 2, log = { texts: [], lamps: [], req: [], set: null, syms: [] };
    const cs = c => { if (!c) return null; if (c.dyn) c = c.dyn[dark ? 1 : 0]; const h = c.hex.replace('#', ''); const v = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); return 'rgba(' + v.join(',') + ',' + (c.a == null ? 1 : c.a) + ')' };
    class Color { constructor(h, a) { this.hex = h; this.a = a == null ? 1 : a } static dynamic(l, d) { const c = new Color(l.hex, l.a); c.dyn = [l, d]; return c } static white() { return new Color('#FFFFFF') } static black() { return new Color('#000000') } }
    class Size { constructor(w, h) { this.width = w; this.height = h } }
    class Point { constructor(x, y) { this.x = x; this.y = y } }
    class Rect { constructor(x, y, w, h) { this.x = x; this.y = y; this.width = w; this.height = h } }
    class LinearGradient { constructor() { this.colors = []; this.locations = []; this.startPoint = new Point(0, 0); this.endPoint = new Point(0, 1) } }
    const fnt = (w, r) => s => ({ w, s, r });
    const Font = { regularSystemFont: fnt(400), mediumSystemFont: fnt(500), semiboldSystemFont: fnt(600), boldSystemFont: fnt(700), heavySystemFont: fnt(800), blackSystemFont: fnt(900),
      regularRoundedSystemFont: fnt(400, 1), mediumRoundedSystemFont: fnt(500, 1), semiboldRoundedSystemFont: fnt(600, 1), boldRoundedSystemFont: fnt(700, 1), heavyRoundedSystemFont: fnt(800, 1), blackRoundedSystemFont: fnt(900, 1), systemFont: fnt(400) };
    const SFSymbol = { named(n) { if (!SVG[n] || (o.noSym || []).includes(n)) return null; log.syms.push(n); return { image: { kind: 'sym', name: n, w: 20, h: 20 }, applyFont() {} } } };
    class Path { constructor() { this.ops = [] } move(p) { this.ops.push(['M', p]) } addLine(p) { this.ops.push(['L', p]) } addCurve(p, c1, c2) { this.ops.push(['C', p, c1, c2]) } addQuadCurve(p, c) { this.ops.push(['Q', p, c]) }
      closeSubpath() { this.ops.push(['Z']) } addRect(r) { this.ops.push(['R', r]) } addEllipse(r) { this.ops.push(['E', r]) } addRoundedRect(r, a, b) { this.ops.push(['RR', r, a, b]) } }
    class DrawContext {
      constructor() { this.size = new Size(100, 100); this.opaque = true; this.respectScreenScale = false; this._q = []; this._fill = '#000'; this._stroke = '#000'; this._lw = 1; this._path = null; this._fills = [] }
      _ctx() { if (!this._c) { const c = document.createElement('canvas'); c.width = Math.round(this.size.width * SC); c.height = Math.round(this.size.height * SC); this._c = c; this._x = c.getContext('2d'); this._x.scale(SC, SC) } return this._x }
      setFillColor(c) { this._fill = cs(c); this._fills.push(c.hex) } setStrokeColor(c) { this._stroke = cs(c) } setLineWidth(w) { this._lw = w }
      fillEllipse(r) { const x = this._ctx(); x.fillStyle = this._fill; x.beginPath(); x.ellipse(r.x + r.width / 2, r.y + r.height / 2, r.width / 2, r.height / 2, 0, 0, 7); x.fill() }
      fillRect(r) { const x = this._ctx(); x.fillStyle = this._fill; x.fillRect(r.x, r.y, r.width, r.height) }
      addPath(p) { this._path = p }
      _trace() { const x = this._ctx(); x.beginPath(); for (const op of this._path.ops) { const [t, a, b, c] = op;
        if (t === 'M') x.moveTo(a.x, a.y); else if (t === 'L') x.lineTo(a.x, a.y); else if (t === 'C') x.bezierCurveTo(b.x, b.y, c.x, c.y, a.x, a.y); else if (t === 'Q') x.quadraticCurveTo(b.x, b.y, a.x, a.y);
        else if (t === 'Z') x.closePath(); else if (t === 'R') x.rect(a.x, a.y, a.width, a.height); else if (t === 'E') x.ellipse(a.x + a.width / 2, a.y + a.height / 2, a.width / 2, a.height / 2, 0, 0, 7); else if (t === 'RR') x.roundRect(a.x, a.y, a.width, a.height, b) } return x }
      fillPath() { const x = this._trace(); x.fillStyle = this._fill; x.fill() } strokePath() { const x = this._trace(); x.strokeStyle = this._stroke; x.lineWidth = this._lw; x.lineCap = 'round'; x.stroke() }
      getImage() { this._ctx(); return { kind: 'canvas', url: this._c.toDataURL(), w: this.size.width, h: this.size.height, fills: this._fills.slice() } }
    }
    class El { constructor(t) { this.t = t } applyFittingContentMode() { this.fit = 'contain' } applyFillingContentMode() { this.fit = 'cover' } centerAlignImage() { this.imAl = 'center' } }
    class Stack extends El { constructor(t) { super(t || 'stack'); this.kids = []; this.dir = 'h'; this.al = 'center'; this.pad = null; this.size = null; this.spacing = 0 }
      addStack() { const s = new Stack(); this.kids.push(s); return s } addText(x) { const t = new El('text'); t.text = String(x); t.lineLimit = 0; t.minimumScaleFactor = 1; t.font = { w: 400, s: 17 }; this.kids.push(t); log.texts.push(t); return t }
      addImage(i) { const e = new El('img'); e.image = i; this.kids.push(e); if (i && i.fills && i.fills.length > 3) log.lamps.push(e); return e } addSpacer(n) { const e = new El('sp'); e.len = n == null ? null : n; this.kids.push(e); return e }
      addDate(d) { return this.addText(String(d)) } layoutHorizontally() { this.dir = 'h' } layoutVertically() { this.dir = 'v' } topAlignContent() { this.al = 'flex-start' } centerAlignContent() { this.al = 'center' } bottomAlignContent() { this.al = 'flex-end' }
      setPadding(t, l, b, r) { this.pad = [t, l, b, r] } useDefaultPadding() { this.pad = null } }
    class ListWidget extends Stack { constructor() { super('widget'); this.dir = 'v' } async presentSmall() { log.set = this } async presentMedium() { log.set = this } async presentLarge() { log.set = this } async presentExtraLarge() { log.set = this } }
    const RealDate = Date, T0 = o.now || RealDate.now();
    class FDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(T0) } static now() { return T0 } }
    const store = o.cache ? { 'c/balloon-manager-widget.json': o.cache } : {};
    const G = {
      Color, Size, Point, Rect, LinearGradient, Font, SFSymbol, Path, DrawContext, ListWidget, Date: FDate,
      Device: { language: () => 'en', preferredLanguages: () => o.prefLangs || ['de-CH'], locale: () => o.locale || 'de_CH', screenSize: () => ({ width: o.screen || 430, height: 932 }), screenScale: () => 3, isUsingDarkAppearance: () => false },
      args: { widgetParameter: o.param == null ? null : o.param }, config: { runsInWidget: o.inWidget !== false, widgetFamily: o.fam },
      Script: { setWidget: w => { log.set = w }, complete: () => {} },
      Keychain: { contains: () => !!o.kc, get: () => o.kc, set: (k, v) => { log.kcSet = v } },
      Location: { setAccuracyToThreeKilometers: () => { log.locAcc = 3 }, current: async () => { log.locAsked = (log.locAsked || 0) + 1; if (!o.loc) throw new Error('Standort nicht erlaubt'); return { latitude: o.loc[0], longitude: o.loc[1] } } },
      Alert: class { constructor() { log.alert = this } addTextField() {} addAction() {} addCancelAction() {} async present() { return 0 } textFieldValue() { return o.typed || '' } },
      Request: class { constructor(u) { this.url = u; log.req.push(this) } async loadJSON() { if (o.fail) throw new Error('offline'); return o.data } async loadImage() { if (o.fail || !o.mapImg) throw new Error('kein Bild'); log.mapReq = this.url; return { kind: 'img', url: o.mapImg, w: 100, h: 100 } } },
      FileManager: { local: () => ({ cacheDirectory: () => 'c', joinPath: (a, b) => a + '/' + b, writeString: (p, s) => { store[p] = s; log.cacheW = s }, readString: p => store[p], fileExists: p => p in store }) }
    };
    return { G, log, cs, dark, SC };
  };
  /* Umsetzung in DOM */
  M.draw = function (env, W, H, font) {
    const { log, cs } = env, w = log.set; if (!w) throw new Error('kein Widget');
    const greedy = (n) => { if (n.t === 'sp') return { x: false, y: false }; if (n.t !== 'stack' && n.t !== 'widget') return { x: false, y: false };
      let x = false, y = false; for (const k of n.kids) { if (k.t === 'sp' && k.len == null) { if (n.dir === 'h') x = true; else y = true } const g = greedy(k); x = x || g.x; y = y || g.y }
      if (n.size && n.size.width > 0) x = false; if (n.size && n.size.height > 0) y = false; n._g = { x, y }; return n._g };
    greedy(w); const LC = [];
    const grad = g => { const dx = g.endPoint.x - g.startPoint.x, dy = g.endPoint.y - g.startPoint.y, ang = Math.atan2(dx, -dy) * 180 / Math.PI;
      return 'linear-gradient(' + ang + 'deg,' + g.colors.map((c, i) => cs(c) + ' ' + Math.round((g.locations[i] == null ? i / (g.colors.length - 1) : g.locations[i]) * 100) + '%').join(',') + ')' };
    const svg = (name, col) => '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="' + col + '" style="color:' + col + ';display:block">' + (window.SMOCK_SVG[name] || '') + '</svg>';
    function mk(n, parentDir) {
      const e = document.createElement('div'), st = e.style;
      if (n.t === 'stack' || n.t === 'widget') {
        st.display = 'flex'; st.flexDirection = n.dir === 'h' ? 'row' : 'column'; st.alignItems = n.t === 'widget' ? 'center' : n.al; st.justifyContent = 'center'; st.minWidth = '0'; st.minHeight = '0'; st.boxSizing = 'border-box';
        if (n.spacing) st.gap = n.spacing + 'px';
        if (n.pad) st.padding = n.pad.map(x => x + 'px').join(' ');
        if (n.backgroundColor) st.backgroundColor = cs(n.backgroundColor);
        if (n.backgroundGradient) st.backgroundImage = grad(n.backgroundGradient);
        if (n.backgroundImage) { st.backgroundImage = 'url(' + n.backgroundImage.url + ')'; st.backgroundSize = '100% 100%'; if ((n.backgroundImage.fills || []).length > 3) { e.dataset.lamp = n.backgroundImage.fills[0]; LC.push(n.backgroundImage.fills[0]) } }
        if (n.cornerRadius) { st.borderRadius = n.cornerRadius + 'px' }
        if (n.size) { if (n.size.width > 0) { st.width = n.size.width + 'px'; st.flexShrink = '0' } if (n.size.height > 0) { st.height = n.size.height + 'px'; st.flexShrink = '0' } }
        for (const k of n.kids) e.appendChild(mk(k, n.dir));
        e.dataset.k = 'stack';
      } else if (n.t === 'sp') { if (n.len == null) { st.flex = '1 1 0'; st.minWidth = '0'; st.minHeight = '0' } else { st.flex = '0 0 ' + n.len + 'px' } e.dataset.k = 'sp' }
      else if (n.t === 'text') {
        const f = n.font || { w: 400, s: 17 }; e.textContent = n.text; st.fontFamily = font; st.fontWeight = f.w; st.fontSize = f.s + 'px'; st.lineHeight = '1.2'; st.color = cs(n.textColor) || (env.dark ? '#fff' : '#000');
        st.minWidth = '0'; st.flexShrink = '1'; st.overflowWrap = 'anywhere'; st.wordBreak = 'break-word';
        if (n.lineLimit === 1) { st.whiteSpace = 'nowrap'; st.overflow = 'hidden'; st.textOverflow = 'ellipsis' }
        else if (n.lineLimit > 1) { st.display = '-webkit-box'; st.webkitBoxOrient = 'vertical'; st.webkitLineClamp = String(n.lineLimit); st.overflow = 'hidden' }
        if (n.shadowColor && n.shadowRadius) st.textShadow = (n.shadowOffset ? n.shadowOffset.x : 0) + 'px ' + (n.shadowOffset ? n.shadowOffset.y : 0) + 'px ' + n.shadowRadius + 'px ' + cs(n.shadowColor);
        e.dataset.k = 'text'; e.dataset.ll = n.lineLimit; e.dataset.ms = n.minimumScaleFactor; e.dataset.fs = f.s;
      } else if (n.t === 'img') {
        const i = n.image || { w: 10, h: 10 }, sw = n.imageSize ? n.imageSize.width : i.w, sh = n.imageSize ? n.imageSize.height : i.h; st.width = sw + 'px'; st.height = sh + 'px'; st.flexShrink = '0';
        if (n.imageOpacity != null) st.opacity = n.imageOpacity;
        const tint = cs(n.tintColor);
        if (i.kind === 'sym') e.innerHTML = svg(i.name, tint || (env.dark ? '#fff' : '#000'));
        else if (tint) { st.backgroundColor = tint; st.webkitMaskImage = st.maskImage = 'url(' + i.url + ')'; st.webkitMaskSize = st.maskSize = 'contain'; st.webkitMaskRepeat = 'no-repeat'; st.maskPosition = st.webkitMaskPosition = 'center' }
        else { st.backgroundImage = 'url(' + i.url + ')'; st.backgroundSize = 'contain'; st.backgroundRepeat = 'no-repeat'; st.backgroundPosition = 'center' }
        e.dataset.k = n.image && n.image.fills && n.image.fills.length > 3 ? 'lamp' : 'img'; if (e.dataset.k === 'lamp') LC.push(n.image.fills[0]);
      }
      if (n._g && parentDir) { const main = parentDir === 'h' ? n._g.x : n._g.y, cross = parentDir === 'h' ? n._g.y : n._g.x; if (main) { st.flexGrow = '1' } if (cross) st.alignSelf = 'stretch' }
      return e;
    }
    const root = document.createElement('div'); root.id = 'wroot'; const r = root.style; r.width = W + 'px'; r.height = H + 'px'; r.borderRadius = '22px'; r.overflow = 'hidden'; r.position = 'relative';
    r.background = w.backgroundGradient ? grad(w.backgroundGradient) : cs(w.backgroundColor) || (env.dark ? '#1c1c1e' : '#fff');
    const inner = mk(w, null); inner.style.width = '100%'; inner.style.height = '100%'; if (!w.pad) inner.style.padding = '16px'; inner.style.background = 'none';
    root.appendChild(inner); const host = document.getElementById('host'); host.innerHTML = ''; host.appendChild(root);
    /* genaue Textbreite (Range) statt gerundeter scrollWidth: sonst zeigt Chrome «…», ohne dass es gemessen wird */
    const overflows = t => { if (+t.dataset.ll === 1) { const rg = document.createRange(); rg.selectNodeContents(t); return rg.getBoundingClientRect().width > t.getBoundingClientRect().width + 0.01 } return t.scrollHeight > t.clientHeight + 0.5 };
    /* minimumScaleFactor: erst verkleinern, dann kürzen/umbrechen */
    for (const t of root.querySelectorAll('[data-k=text]')) { const fs = +t.dataset.fs, ms = +t.dataset.ms || 1; let s = fs;
      const over = () => overflows(t);
      while (over() && s > fs * ms + 0.01) { s = Math.max(fs * ms, s - 0.25); t.style.fontSize = s + 'px' } t.dataset.scale = (s / fs).toFixed(2) }
    /* Prüfliste */
    const R = root.getBoundingClientRect(), issues = [], texts = [];
    for (const t of root.querySelectorAll('[data-k=text]')) { const b = t.getBoundingClientRect(), lh = parseFloat(getComputedStyle(t).fontSize) * 1.2, lines = Math.round(b.height / lh);
      const cut = overflows(t); texts.push({ s: t.textContent, lines, cut, scale: +t.dataset.scale, w: b.width });
      if (+t.dataset.ll === 1 && cut) issues.push('gekürzt: «' + t.textContent + '»');
      if (+t.dataset.ll !== 1 && t.textContent.length <= 3 && lines > 1) issues.push('umgebrochen: «' + t.textContent + '»');
      if (b.width < 0.5 && t.textContent) issues.push('unsichtbar (0 breit): «' + t.textContent + '»');
      if (b.right > R.right + 0.5 || b.bottom > R.bottom + 0.5 || b.left < R.left - 0.5 || b.top < R.top - 0.5) issues.push('ausserhalb: «' + t.textContent + '»') }
    for (const i of root.querySelectorAll('[data-k=lamp],[data-k=img]')) { const b = i.getBoundingClientRect(); if (b.right > R.right + 0.5 || b.bottom > R.bottom + 0.5 || b.top < R.top - 0.5 || b.left < R.left - 0.5) issues.push('Bild ausserhalb') }
    /* Lampe muss in ihrer Stapel-Box mit fester Breite liegen (Fehler 20.12.2026: Lampen ragten im grossen Widget aus den Tagesspalten) */
    for (const i of root.querySelectorAll('[data-k=lamp]')) { const b = i.getBoundingClientRect(); let p = i.parentElement; while (p && p !== root && !(p.style && p.style.width)) p = p.parentElement;
      if (p && p !== root) { const q = p.getBoundingClientRect(); if (b.left < q.left - 0.5 || b.right > q.right + 0.5) { issues.push('Lampe ragt aus ihrer Spalte'); break } } }
    /* Inhalt über die Polsterung hinaus (Stack zu gross) */
    const ib = inner.getBoundingClientRect(); for (const s of inner.querySelectorAll('[data-k=stack]')) { const b = s.getBoundingClientRect(); if (b.width && (b.right > ib.right - (w.pad ? w.pad[3] : 16) + 1 || b.bottom > ib.bottom - (w.pad ? w.pad[2] : 16) + 1)) { issues.push('Stack über den Rand'); break } }
    return { issues, texts, lamps: LC.length, lampColors: LC };
  };
}

async function render(page, o) {
  const fam = o.fam || 'medium', scr = o.screen || 430, [W, H] = (SIZES[scr] || SIZES[430])[fam];
  if (!(await page.evaluate(() => !!window.SMOCK))) {
    await page.setContent('<html><body style="margin:0;background:' + (o.dark ? '#000' : '#e9eef4') + '"><div id="host" style="display:inline-block;padding:20px"></div></body></html>');
    await page.addScriptTag({ content: '(' + pageCode.toString() + ')();window.SMOCK_SVG=' + JSON.stringify(svgTable()) + ';' });
  }
  await page.evaluate(d => { document.body.style.background = d ? '#000' : '#e9eef4' }, !!o.dark);
  const res = await page.evaluate(async ({ src, o, W, H }) => {
    const env = window.SMOCK.setup(o), names = Object.keys(env.G);
    const AF = Object.getPrototypeOf(async function () {}).constructor;
    try { await new AF(...names, src)(...names.map(n => env.G[n])) } catch (e) { return { err: String(e && e.stack || e) } }
    const out = window.SMOCK.draw(env, W, H, o.font || 'Inter');
    const L = env.log; return Object.assign(out, { req: L.req.map(r => ({ url: r.url, headers: r.headers })), url: L.set && L.set.url, urls: L.set ? L.set.kids.map(k => k.url).filter(Boolean) : [], kcSet: L.kcSet || null, alert: !!L.alert, allTexts: L.texts.map(t => t.text), syms: L.syms, cacheW: !!L.cacheW, locAsked: L.locAsked || 0, mapReq: L.mapReq || null, bgImg: !!(L.set && L.set.backgroundImage), fitImg: !!(L.set && L.set.kids.some(k => k.t === 'img' && k.image && k.image.kind === 'img' && k.fit === 'contain' && k.imAl === 'center'))});
  }, { src: o.src, o: Object.assign({}, o, { src: undefined }), W, H });
  if (res.err) throw new Error(res.err);
  if (o.shot) await page.locator('#wroot').screenshot({ path: o.shot, omitBackground: false });
  return Object.assign(res, { W, H });
}
/* SVG-Tabelle einmal aus pageCode lesen (gleiche Quelle) */
function svgTable() { const m = /const SVG = (\{[\s\S]*?\n  \});/.exec(pageCode.toString()); return m ? Function('return ' + m[1])() : {} }
module.exports = { render, SIZES };
