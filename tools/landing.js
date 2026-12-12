/* Erzeugt die Einstiegsseite in drei Sprachen: de/index.html, en/index.html, fr/index.html.
   Quelle der Texte: die deutschen Sätze hier, Übersetzungen aus i18n.json (fehlt eine, bricht das Skript ab).
   Pakete (Namen, Preise, Willkommensrabatt, Funktionsmatrix) kommen aus lib/plans.js – eine Stelle.
   Fotos: landing/foto/<name>-800|1600.webp|jpg (erzeugt von tools/landing_fotos.py aus landing/foto-src/, die Originale sind nicht im Repo).
   Fehlt ein Foto, steht an seiner Stelle eine gezeichnete Szene (SVG) – die Seite sieht mit und ohne Fotos sauber aus.
   Keine Drittanbieter-Skripte, keine Tracker, keine fremden Schriften. Aufruf: node tools/landing.js */
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
const D = JSON.parse(fs.readFileSync(path.join(R, 'i18n.json'), 'utf8'));
const LANGS = ['de', 'en', 'fr'], esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ORIGIN = 'https://www.balloonmanager.com';
const missing = new Set();
const tr = (s, l) => { if (l === 'de') return s; const k = s.replace(/[.:!?]+$/, ''), e = D[s] || D[k]; if (!e) { missing.add(s); return s } const t = e[l === 'en' ? 0 : 1]; return D[s] ? t : t + s.slice(k.length) };
/* Fotoplätze → Dateiname in landing/foto (ohne Grösse/Endung). Neutrale Alt-Texte, keine Orte. */
const FOTO = {
  hero: ['dolomiten-blaser', 'Heissluftballon über verschneiten Bergen'],
  planen: ['meer-blaser', 'Heissluftballon hoch über dem Meer'],
  start: ['see-start-blaser', 'Ballone beim Aufrüsten an einem See'],
  crew: ['felder-massenstart', 'Viele Ballone beim Start, aus der Luft gesehen'],
  gas: ['gasballone-daemmerung', 'Gasballone in der Dämmerung'],
  live: ['morgenglut-flamme', 'Heissluftballon mit Brennerflamme im Morgenrot'],
  vision: ['sonnenaufgang-blaser', 'Ballon über dem Wolkenmeer bei Sonnenaufgang'],
  netz1: ['himmel-voller-ballone', 'Himmel voller Heissluftballone'],
  netz2: ['fiesta-aufstieg-blau', 'Aufstieg vieler Ballone am Morgen'],
  netz3: ['fiesta-luftbild', 'Ballonfestival aus der Luft gesehen']
};
const FDIR = path.join(R, 'landing/foto');
/* Bildgrösse aus der JPG-Datei (SOF-Marke) – für width/height gegen Layoutsprung */
function jpgSize(f) { const b = fs.readFileSync(f); let i = 2; while (i < b.length) { if (b[i] !== 0xFF) { i++; continue } const m = b[i + 1], len = b.readUInt16BE(i + 2); if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + len } return [800, 600] }
const hasFoto = slot => FOTO[slot] && ['800', '1600'].every(w => ['webp', 'jpg'].every(x => fs.existsSync(path.join(FDIR, FOTO[slot][0] + '-' + w + '.' + x))));
/* gezeichnete Szene: Ballon vor Bergkette bei Sonnenaufgang (schwebt sanft, still bei «weniger Bewegung») */
const scene = (id, label) => `<svg class="scene" viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(label)}"><defs><linearGradient id="sk${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d3b73"/><stop offset=".55" stop-color="#3f7fc0"/><stop offset=".8" stop-color="#f3b27a"/><stop offset="1" stop-color="#fbd9a6"/></linearGradient><linearGradient id="bl${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e7eef6"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#9fc0e0"/></linearGradient></defs><rect width="1200" height="700" fill="url(#sk${id})"/><circle cx="300" cy="560" r="90" fill="#ffe2a8" opacity=".8"/><path d="M0 610 L140 470 L230 540 L360 390 L470 520 L560 430 L690 560 L820 410 L930 520 L1050 450 L1200 560 V700 H0Z" fill="#33496b"/><path d="M360 390 L330 430 L372 418 L395 440Z M820 410 L795 450 L830 438 L850 458Z" fill="#fff" opacity=".85"/><path d="M0 650 L180 560 L330 630 L520 540 L700 640 L900 560 L1200 650 V700 H0Z" fill="#1d2f4a"/><g class="float"><path d="M820 150 c-70 0 -112 52 -112 112 c0 70 64 118 92 156 h40 c28 -38 92 -86 92 -156 c0 -60 -42 -112 -112 -112Z" fill="url(#bl${id})"/><path d="M820 150 c-22 0 -36 52 -36 112 c0 70 20 118 30 156 h12 c10 -38 30 -86 30 -156 c0 -60 -14 -112 -36 -112Z" fill="#008bd2" opacity=".85"/><path d="M800 418 l6 30 h28 l6 -30" fill="none" stroke="#6b4b2a" stroke-width="3"/><rect x="805" y="448" width="30" height="22" rx="3" fill="#8a6136"/></g></svg>`;
function pic(slot, l, o) { o = o || {}; const f = FOTO[slot], alt = tr(f[1], l);
  if (!hasFoto(slot)) return scene(slot, alt);
  const [w, h] = jpgSize(path.join(FDIR, f[0] + '-800.jpg')), s = o.sizes || '(min-width: 900px) 50vw, 100vw', src = x => `/landing/foto/${f[0]}-800.${x} 800w, /landing/foto/${f[0]}-1600.${x} 1600w`;
  return `<picture><source type="image/webp" srcset="${src('webp')}" sizes="${s}"><img src="/landing/foto/${f[0]}-800.jpg" srcset="${src('jpg')}" sizes="${s}" alt="${esc(alt)}" width="${w}" height="${h}"${o.eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"${o.cls ? ' class="' + o.cls + '"' : ''}></picture>` }
/* bewegte Bildschirmaufnahme: Standbild sofort (lazy), Film erst sichtbar und ohne «weniger Bewegung» (landing.js) */
const loop = (name, label, l, w, h) => `<figure class="loop"><img src="/landing/${name}.webp" alt="${esc(tr(label, l))}" width="${w}" height="${h}" loading="lazy" decoding="async"><video muted loop playsinline preload="none" aria-hidden="true" data-webm="/landing/${name}.webm" data-mp4="/landing/${name}.mp4"></video><figcaption>${esc(tr(label, l))} · ${esc(tr('Beispieldaten', l))}</figcaption></figure>`;

(async () => {
  const P = await import(path.join(R, 'lib/plans.js')), { PLAN_CFG, ORDER, GRACE_DAYS, MATRIX, hasFeat, introPct, introPrice, priceOf, CURS } = P;
  const pct = introPct({}), ip = (k, c) => introPrice({}, k, c), fmt = v => v.toFixed(2);
  const PROMISE = [['Trajektorien aus mehreren Wettermodellen', 'ICON, ECMWF, GFS und meteoblue nebeneinander – mit Ampel nach deinen Grenzwerten.'],
    ['Vom Startplatz bis über die Alpen', 'Heissluft und Gas, Weit- und Nachtfahrt, Eco Flight.'],
    ['Live an Bord und für die Crew', 'Das Handy sendet die Fahrt, Crew und Freunde verfolgen sie.']];
  const BLOCKS = [['region', 'Region', 'Fahrfenster am Startplatz mit Ampel nach deinen Grenzwerten, Trajektorien in allen Höhen und Messstationen in der Nähe.', 'Region: Trajektorien ab dem Startplatz in allen Höhen', 640, 308],
    ['wind', 'Wetterkarte', 'Wind in Bewegung vom Boden bis FL200, Isobaren, Wolken und Regen – 72 Stunden, mehrere Wettermodelle.', 'Wetterkarte: Wind in Bewegung', 816, 333],
    ['alpen', 'Alpenüberquerung', 'Findet Tage und Startzeiten, an denen ein Heissluftballon über die Alpen kommt – mit Vertikalprofil, Sauerstoff, Lufträumen und Landung im Süden.', 'Alpenüberquerung: Vertikalprofil mit Gelände, Wolken und Wind', 640, 306],
    ['live', 'Live-Cockpit und Live', 'Das Handy an Bord sendet die Fahrt; die Crew und Freunde verfolgen sie live, mit Modellvergleich und Push.', 'Fahrt verfolgen: eine Live-Fahrt mit laufend neuen Punkten', 400, 720]];
  const MORE = [['Weit- und Nachtfahrt', 'Die weiteste Fahrt bis zum Sonnenuntergang oder durch die Nacht, mit Fahrhöhen-Strategie und Grenzen.'],
    ['Gasballon', 'Mehrtägige Gasballonfahrten mit Ballast, Taktik und Sperrgebieten.'],
    ['Eco Flight', 'Möglichst lange und weit mit wenig Gas: Fahrtplanung für Dauer- und Streckenwettbewerbe.'],
    ['Strasi-Modell', 'Lernt aus echten Fahrten, welches Wettermodell den Wind wo am besten trifft, und mischt die Modelle danach.'],
    ['Tragkraft', 'Wie viel dein Ballon bei Temperatur und Höhe trägt – mit Personen, Flaschen und Ausrüstung.'],
    ['Nachrechnen', 'Deine echte Spur gegen die damalige Prognose aller Modelle – daraus lernt das Strasi-Modell.']];
  const VISION = [['done', 'M4 12l5 5 11-11', 'Fahrtplanung und Live', 'Wetter, Trajektorien, Tragkraft und Live-Verfolgung – heute verfügbar.'],
    ['', 'M8 7a4 4 0 118 0 4 4 0 01-8 0M4 21c0-4 4-6 8-6s8 2 8 6', 'Passagierverwaltung', 'Passagiere, Gewichte und Kontaktangaben an einem Ort.'],
    ['', 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4', 'Terminierung und Buchung', 'Fahrtermine planen und Plätze vergeben.'],
    ['', 'M14 7l3-3 3 3-3 3M4 20l9-9M15 13l-2 2', 'Wartung und Instandhaltung', 'Ballone, Hüllen, Körbe, Brenner und Flaschen mit ihren Prüffristen.'],
    ['', 'M7 10a3 3 0 110-6 3 3 0 010 6M17 10a3 3 0 110-6 3 3 0 010 6M2 20c0-3 2-5 5-5s5 2 5 5M12 20c0-3 2-5 5-5s5 2 5 5', 'Mit Crew und Pilotenfreunden planen', 'Die Fahrt gemeinsam mit der eigenen Crew und den Pilotenfreunden im Netzwerk planen.'],
    ['', 'M4 5h16v14H4zM8 15l3-3 2 2 3-4 3 5', 'Erinnerungsseite für Passagiere', 'Fahrtdokumentation mit Bildern und Videos – eine eigene Seite je Fahrt.'],
    ['', 'M5 12h.01M12 12h.01M19 12h.01', 'Und vieles mehr', 'Was als Nächstes kommt, richtet sich nach den Rückmeldungen der Piloten.']];
  const FAQ = [['Muss ich etwas installieren?', 'Nein. Balloon Manager läuft im Browser auf Handy, Tablet und Computer. Auf dem Handy kannst du es zum Home-Bildschirm hinzufügen.'],
    ['Was passiert nach den 30 Tagen?', 'Du fährst gratis mit «Startwiese» weiter (Region, Tragkraft, Nachrechnen). «Aufwind» und «Höhenflug» buchst du für einen Monat oder ein Jahr.'],
    ['Wie funktioniert der Willkommensrabatt?', 'Wer noch nie bezahlt hat und ein Jahr wählt, zahlt im ersten Jahr weniger. Die Verlängerung kostet den vollen Preis; Monatsabos sind ohne Rabatt.'],
    ['Verlängert sich ein Paket automatisch?', 'Nein. Es wird nie etwas abgebucht. Vor Ablauf bekommst du eine Zahlungsaufforderung per E-Mail; nach Ablauf hast du noch ' + GRACE_DAYS + ' Tage Zeit.'],
    ['Woher kommen die Wetterdaten?', 'Aus Open-Meteo (ICON, ECMWF, GFS, AROME und weitere) und meteoblue, dazu gemessene Werte von Wetterstationen. Das Strasi-Modell mischt sie nach ihrer Treffsicherheit.'],
    ['Ersetzt Balloon Manager die Flugvorbereitung?', 'Nein. Es ist eine Planungshilfe; die Entscheidungen vor und während der Fahrt liegen beim Piloten.']];
  /* Demo: erfundene Windschichten (Höhe m, Richtung woher °, km/h) – alles im Browser, kein Abruf */
  const DEMO = [[300, 200, 8], [800, 235, 14], [1500, 275, 26], [2500, 305, 40], [3500, 330, 55]];
  /* erfundener Start in einer Hügellandschaft am Alpenrand (kein echter Startplatz) */
  const DEMO_START = [47.62, 10.02];
  for (const l of LANGS) {
    const t = s => esc(tr(s, l)), base = '/' + l + '/', N = k => esc(PLAN_CFG[k].name[l]);
    const cta = (cls) => `<a class="cta big${cls ? ' ' + cls : ''}" href="/login.html#registrieren">${t('Kostenlos starten – 30 Tage alles testen')}</a>`;
    /* Preise in allen drei Währungen fest aus lib/plans.js; sichtbar ist CHF, landing.js schaltet ohne Netzabruf um (data-v: Währung → Laufzeit → Text) */
    const V = o => ' data-v="' + esc(JSON.stringify(o)) + '"', VC = o => ' data-vc="' + esc(JSON.stringify(o)) + '"', C0 = 'CHF';
    const per2 = f => Object.fromEntries(CURS.map(c => [c, { m: f(c, 'm'), y: f(c, 'y') }]));
    const plans = ORDER.map(k => { const c = PLAN_CFG[k], pm = cu => priceOf({}, k, 'm', cu), py = cu => priceOf({}, k, 'y', cu), save = cu => pm(cu) * 12 - py(cu);
      const big = per2((cu, p) => p === 'm' ? String(pm(cu)) : pct ? fmt(ip(k, cu)) : String(py(cu))), was = per2((cu, p) => p === 'm' ? '' : String(py(cu)));
      const sv = per2((cu, p) => p === 'm' ? tr('oder', l) + ' ' + cu + ' ' + py(cu) + ' ' + tr('pro Jahr', l) : pct ? tr('danach', l) + ' ' + cu + ' ' + py(cu) + ' ' + tr('pro Jahr', l) : tr('spart', l) + ' ' + cu + ' ' + save(cu) + ' ' + tr('gegenüber 12 Monaten', l));
      return '<article class="pk' + (k === 'pro' ? ' hot' : '') + ' rv" data-k="' + k + '">' + (k === 'pro' ? '<span class="pop">' + t('Beliebt') + '</span>' : '') + '<h3>' + N(k) + '</h3>' +
        (k === 'std' ? '<p class="pr"><b>0</b> ' + t('kostenlos') + '</p><p class="sv">' + t('für immer, ohne Ablauf') + '</p>' :
          '<p class="pr">' + (pct ? '<s class="was"' + V(was) + '>' + was[C0].y + '</s> ' : '') + '<b' + V(big) + '>' + big[C0].y + '</b> <span class="cu">' + C0 + '</span> <span class="per" data-m="' + t('pro Monat') + '" data-y="' + (pct ? t('im ersten Jahr') : t('pro Jahr')) + '">' + (pct ? t('im ersten Jahr') : t('pro Jahr')) + '</span></p>' +
          '<p class="sv"' + V(sv) + '>' + esc(sv[C0].y) + '</p>') +
        '<ul>' + c.feat[l].map(f => '<li>' + esc(f) + '</li>').join('') + '</ul><a class="cta' + (k === 'std' ? ' ghost' : '') + '" href="/login.html?paket=' + k + '#registrieren">' + t(k === 'std' ? 'Kostenlos starten' : '30 Tage gratis testen') + '</a></article>' }).join('');
    const ck = '<svg viewBox="0 0 24 24" class="ck" aria-label="' + t('enthalten') + '"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>', no = '<span class="no" aria-label="' + t('nicht enthalten') + '">–</span>';
    const matrix = `<div class="mx rv"><table><caption>${t('Was steckt in welchem Paket?')}</caption><thead><tr><th scope="col">${t('Funktion')}</th>${ORDER.map(k => `<th scope="col"${k === 'pro' ? ' class="hot"' : ''}>${N(k)}</th>`).join('')}</tr></thead><tbody>${MATRIX.map(r => `<tr><th scope="row">${esc(r[l])}</th>${ORDER.map(k => `<td${k === 'pro' ? ' class="hot"' : ''}>${hasFeat(k, r) ? ck : no}</td>`).join('')}</tr>`).join('')}
<tr class="mxp"><th scope="row">${t('Preis')}</th>${ORDER.map(k => `<td${k === 'pro' ? ' class="hot"' : ''}>${k === 'std' ? '0' : '<span class="cu">' + C0 + '</span> <span' + VC(Object.fromEntries(CURS.map(c => [c, String(priceOf({}, k, 'm', c))]))) + '>' + priceOf({}, k, 'm', C0) + '</span> / ' + t('Monat') + '<br>' + (pct ? '<s' + VC(Object.fromEntries(CURS.map(c => [c, String(priceOf({}, k, 'y', c))]))) + '>' + priceOf({}, k, 'y', C0) + '</s> <b' + VC(Object.fromEntries(CURS.map(c => [c, fmt(ip(k, c))]))) + '>' + fmt(ip(k, C0)) + '</b>' : '<span' + VC(Object.fromEntries(CURS.map(c => [c, String(priceOf({}, k, 'y', c))]))) + '>' + priceOf({}, k, 'y', C0) + '</span>') + ' / ' + t('Jahr')}</td>`).join('')}</tr></tbody></table></div>`;
    const demoTxt = { to: tr('nach', l) };
    const html = `<!DOCTYPE html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#003a75">
<title>${t('Balloon Manager – Wetter, Trajektorien und Live-Tracking für Ballonfahrer')}</title>
<meta name="description" content="${t('Fahrfenster, Trajektorien, Alpenüberquerung, Weit- und Gasballonfahrten, Wetterkarte mit Wind in Bewegung und Live-Tracking – von Ballonpiloten für Ballonpiloten. 30 Tage alles kostenlos testen.')}">
<meta name="robots" content="index,follow"><link rel="canonical" href="${ORIGIN}${base}">${LANGS.map(x => `<link rel="alternate" hreflang="${x}" href="${ORIGIN}/${x}/">`).join('')}<link rel="alternate" hreflang="x-default" href="${ORIGIN}/de/">
<meta property="og:type" content="website"><meta property="og:title" content="Balloon Manager"><meta property="og:description" content="${t('Wetter, Trajektorien und Live-Tracking für Heissluft- und Gasballone.')}"><meta property="og:image" content="${ORIGIN}/landing/og.jpg"><meta property="og:url" content="${ORIGIN}${base}"><meta property="og:locale" content="${{ de: 'de_CH', en: 'en_GB', fr: 'fr_CH' }[l]}">
<link rel="icon" type="image/svg+xml" href="/bm_mark.svg"><link rel="icon" type="image/png" href="/favicon.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">${hasFoto('hero') ? `<link rel="preload" as="image" type="image/webp" imagesrcset="/landing/foto/${FOTO.hero[0]}-800.webp 800w, /landing/foto/${FOTO.hero[0]}-1600.webp 1600w" imagesizes="100vw">` : ''}<link rel="stylesheet" href="/landing/landing.css"><script>document.documentElement.classList.add('js')</script></head>
<body><header class="top"><a class="brand" href="${base}"><img src="/bm_mark.svg" alt="" width="36" height="36"><span>Balloon Manager</span></a><nav class="lang" aria-label="${t('Sprache')}">${LANGS.map(x => `<a href="/${x}/" hreflang="${x}"${x === l ? ' aria-current="page"' : ''}>${x.toUpperCase()}</a>`).join('')}</nav><a class="in" href="/login.html">${t('Anmelden')}</a></header>
<main>
<section class="hero${hasFoto('hero') ? ' foto' : ''}"><div class="hbg">${pic('hero', l, { eager: true, sizes: '100vw' })}</div><div class="hx"><h1>${t('Wann und wohin fährt dein Ballon?')}</h1><p class="lead">${t('Balloon Manager rechnet Fahrfenster und Trajektorien aus mehreren Wettermodellen – vom Startplatz bis über die Alpen, für Heissluft und Gas.')}</p>
<p>${cta()}</p></div></section>
<section class="prom"><ul>${PROMISE.map((p, i) => `<li class="rv"><span class="pn">${i + 1}</span><h2>${t(p[0])}</h2><p>${t(p[1])}</p></li>`).join('')}</ul></section>
<section class="demo" id="demo" data-layers="${esc(JSON.stringify(DEMO))}" data-start="${DEMO_START.join(',')}" data-t="${esc(JSON.stringify(demoTxt))}"><div class="dx rv"><h2>${t('Schieb den Ballon durch die Schichten')}</h2><p>${t('In jeder Höhe weht der Wind anders. Zieh den Ballon im Höhenprofil nach oben oder unten – die Karte zeigt die Fahrt der nächsten 90 Minuten.')}</p></div>
<div class="dg rv"><div class="dmapw"><div class="dmap" id="dmap" role="img" aria-label="${t('Karte mit Startpunkt und Fahrtlinien je Höhe (Beispiel)')}"><svg class="dbg" viewBox="0 0 640 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="dgr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e3eedb"/><stop offset="1" stop-color="#cfe0c2"/></linearGradient></defs><rect width="640" height="420" fill="url(#dgr)"/><path d="M0 330 C120 290 200 340 300 300 S480 250 640 290 V420 H0Z" fill="#c4d6b4"/><path d="M0 380 C150 350 260 395 400 360 S560 330 640 350 V420 H0Z" fill="#b5ca9f"/><path d="M60 90 C140 60 220 120 300 90 S470 40 560 80" fill="none" stroke="#a9c3d9" stroke-width="5" stroke-linecap="round"/><g stroke="#ffffff" stroke-opacity=".55">${[1, 2, 3, 4, 5].map(k => `<line x1="${k * 107}" y1="0" x2="${k * 107}" y2="420"/>`).join('')}${[1, 2, 3].map(k => `<line x1="0" y1="${k * 105}" x2="640" y2="${k * 105}"/>`).join('')}</g></svg><div class="dtiles" id="dtiles" aria-hidden="true"></div><svg class="dov" id="dov" viewBox="0 0 640 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true"></svg><p class="datt" id="datt" hidden>© OpenStreetMap-Mitwirkende, SRTM | Kartendarstellung © OpenTopoMap (CC-BY-SA)</p></div></div>
<div class="dprof"><svg id="dpf" viewBox="0 0 220 420" aria-label="${t('Höhenprofil: Ballon nach oben oder unten ziehen')}" role="slider" aria-valuemin="300" aria-valuemax="3500" aria-valuenow="1500" tabindex="0"></svg><label class="dl"><span class="vh">${t('Fahrhöhe')}</span><input type="range" id="dr" min="300" max="3500" step="50" value="1500"></label></div>
<div class="dk" aria-live="polite"><div><span>${t('Fahrhöhe')}</span><b id="dz">1500 m</b></div><div><span>${t('Wind aus')}</span><b id="dw">–</b></div><div><span>${t('Stärke')}</span><b id="ds">–</b></div><div><span>${t('Strecke in 90 min')}</span><b id="dd">–</b></div></div></div>
<p class="small rv">${t('Erfundene Beispieldaten – in der App kommen sie aus den Wettermodellen.')}</p></section>
<section class="feat"><h2 class="rv">${t('Alles für die Fahrtplanung')}</h2>${BLOCKS.map((b, i) => `<div class="fb rv${i % 2 ? ' rev' : ''}">${loop(b[0], b[3], l, b[4], b[5])}<div><h3>${t(b[1])}</h3><p>${t(b[2])}</p></div></div>`).join('')}
<div class="fg">${MORE.map(f => `<article class="rv"><h3>${t(f[0])}</h3><p>${t(f[1])}</p></article>`).join('')}</div></section>
<section class="band"><div class="bi rv">${pic('planen', l)}</div><div class="bi rv">${pic('gas', l)}</div><div class="bi rv">${pic('start', l)}</div><div class="bt rv"><h2>${t('Für Heissluft und Gas')}</h2><p>${t('Vom Abendfahrt-Fenster am eigenen Startplatz bis zur mehrtägigen Gasballonfahrt: dieselbe Rechnung, dieselben Wettermodelle.')}</p></div></section>
<section class="pakete" id="pakete"><h2 class="rv">${t('Pakete')}</h2>${pct ? `<p class="intro rv"><b>${pct} %</b> ${t('im ersten Jahr bei Jahresabschluss')} – ${t('für alle, die noch nie bezahlt haben. Danach voller Preis.')}</p>` : ''}<div class="segs"><div class="seg" role="radiogroup" aria-label="${t('Laufzeit')}"><button type="button" data-per="m" aria-pressed="false">${t('Monat')}</button><button type="button" data-per="y" aria-pressed="true">${t('Jahr')}</button></div><div class="seg" role="radiogroup" aria-label="${t('Währung')}">${CURS.map(c => `<button type="button" data-cur="${c}" aria-pressed="${c === 'CHF'}">${c}</button>`).join('')}</div></div>
<div class="pg">${plans}</div>${matrix}<p class="small">${t('Feste Preise in CHF, EUR oder USD. Bezahlt wird je Laufzeit einmal mit PayPal (Twint nur in CHF), nichts verlängert sich automatisch. Mitglieder des Blaser Ballooning Teams haben alles frei.')}</p><p class="ctaw">${cta()}</p></section>
<section class="vision${hasFoto('vision') ? ' foto' : ''}"><div class="vbg">${pic('vision', l, { sizes: '100vw' })}</div><div class="vx"><h2 class="rv">${t('Wohin die Reise geht')}</h2><p class="vnote rv">${t('Vision: in Planung, Reihenfolge und Umfang können sich ändern.')}</p>
<ol class="tl">${VISION.map(v => `<li class="rv${v[0] ? ' done' : ''}"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${v[1]}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span><div><h3>${t(v[2])}${v[0] ? ` <span class="tag">${t('heute')}</span>` : ''}</h3><p>${t(v[3])}</p></div></li>`).join('')}</ol>
<p class="rv">${t('Sag uns, was du brauchst: nach der Anmeldung über «Problem melden» im Konto-Menü.')}</p></div></section>
<section class="netz"><div class="ng">${['netz1', 'netz2', 'netz3'].map(k => `<div class="rv">${pic(k, l, { sizes: '(min-width: 900px) 33vw, 100vw' })}</div>`).join('')}</div><div class="rv"><h2>${t('Mit Freunden in der Luft')}</h2><p>${t('Meine Piloten: sieh, wer gerade fährt, und lass dich beim Start deiner Freunde benachrichtigen.')}</p></div></section>
<section class="faq"><h2 class="rv">${t('Häufige Fragen')}</h2>${FAQ.map(q => `<details class="rv"><summary>${t(q[0])}</summary><p>${t(q[1])}</p></details>`).join('')}</section>
<section class="end${hasFoto('live') ? ' foto' : ''}"><div class="ebg">${pic('live', l, { sizes: '100vw' })}</div><div class="ex"><h2>${t('Bereit für die nächste Fahrt?')}</h2><p>${cta()}</p></div></section>
</main>
<footer><nav><a href="/impressum.html">${t('Impressum')}</a><a href="/datenschutz.html">${t('Datenschutz')}</a><a href="/agb.html">${t('Nutzungsbedingungen')}</a><a href="mailto:david@strasmann.eu">${t('Kontakt')}</a></nav>
<p>${t('Privat betrieben und kostendeckend. Gekaufte Laufzeiten werden nicht zurückerstattet.')}</p><p>© Balloon Manager · ${t('Planungshilfe – die Entscheidungen in der Luft liegen beim Piloten.')}</p></footer>
<script src="/landing/landing.js" defer></script></body></html>
`;
    fs.mkdirSync(path.join(R, l), { recursive: true }); fs.writeFileSync(path.join(R, l, 'index.html'), html);
  }
  if (missing.size) { console.error('Übersetzung fehlt in i18n.json:\n' + [...missing].join('\n')); process.exit(1) }
  console.log('Einstiegsseite geschrieben: ' + LANGS.map(l => l + '/index.html').join(', ') + ' · Fotos: ' + Object.keys(FOTO).filter(hasFoto).length + ' von ' + Object.keys(FOTO).length);
})();
