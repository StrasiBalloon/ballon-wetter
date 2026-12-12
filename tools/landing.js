/* Erzeugt die Einstiegsseite in drei Sprachen: de/index.html, en/index.html, fr/index.html.
   Quelle der Texte: die deutschen Sätze hier, Übersetzungen aus i18n.json (fehlt eine, bricht das Skript ab).
   Pakete (Namen, Preise, Funktionen) kommen aus lib/plans.js – eine Stelle. Keine Drittanbieter-Skripte, keine Tracker.
   Aufruf: node tools/landing.js */
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
const D = JSON.parse(fs.readFileSync(path.join(R, 'i18n.json'), 'utf8'));
const LANGS = ['de', 'en', 'fr'], esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ORIGIN = 'https://www.balloonmanager.com';
const missing = new Set();
const tr = (s, l) => { if (l === 'de') return s; const k = s.replace(/[.:!?]+$/, ''), e = D[s] || D[k]; if (!e) { missing.add(s); return s } const t = e[l === 'en' ? 0 : 1]; return D[s] ? t : t + s.slice(k.length) };

(async () => {
  const { PLAN_CFG, ORDER, GRACE_DAYS } = await import(path.join(R, 'lib/plans.js'));
  const FEAT = [
    ['region', 'Region', 'Fahrfenster am Startplatz mit Ampel nach deinen Grenzwerten, Trajektorien in allen Höhen und Messstationen in der Nähe.'],
    ['wetter', 'Wetterkarte', 'Wind in Bewegung vom Boden bis FL200, Isobaren, Wolken und Regen – 72 Stunden, mehrere Wettermodelle.'],
    ['alpen', 'Alpenüberquerung', 'Findet Tage und Startzeiten, an denen ein Heissluftballon über die Alpen kommt – mit Sauerstoff, Lufträumen und Landung im Süden.'],
    ['weit', 'Weit- und Nachtfahrt', 'Die weiteste Fahrt bis zum Sonnenuntergang oder durch die Nacht, mit Fahrhöhen-Strategie und Grenzen.'],
    ['gas', 'Gasballon', 'Mehrtägige Gasballonfahrten mit Ballast, Taktik und Sperrgebieten – wie beim Gordon Bennett.'],
    ['eco', 'Eco Flight', 'Möglichst lange und weit mit wenig Gas: Fahrtplanung für Dauer- und Streckenwettbewerbe.'],
    ['live', 'Live-Cockpit und Live', 'Das Handy an Bord sendet die Fahrt; die Crew und Freunde verfolgen sie live, mit Modellvergleich und Push.'],
    ['strasi', 'Strasi-Modell', 'Lernt aus echten Fahrten, welches Wettermodell den Wind wo am besten trifft, und mischt die Modelle danach.']];
  const FAQ = [
    ['Muss ich etwas installieren?', 'Nein. Balloon Manager läuft im Browser auf Handy, Tablet und Computer. Auf dem Handy kannst du es zum Home-Bildschirm hinzufügen.'],
    ['Was passiert nach den 30 Tagen?', 'Du fährst gratis mit «Startwiese» weiter (Region, Tragkraft, Nachrechnen). «Aufwind» und «Höhenflug» buchst du für einen Monat oder ein Jahr.'],
    ['Verlängert sich ein Paket automatisch?', 'Nein. Es wird nie etwas abgebucht. Vor Ablauf bekommst du eine Zahlungsaufforderung per E-Mail; nach Ablauf hast du noch ' + GRACE_DAYS + ' Tage Zeit.'],
    ['Woher kommen die Wetterdaten?', 'Aus Open-Meteo (ICON, ECMWF, GFS, AROME und weitere) und meteoblue, dazu gemessene Werte von Wetterstationen. Das Strasi-Modell mischt sie nach ihrer Treffsicherheit.'],
    ['Ersetzt Balloon Manager die Flugvorbereitung?', 'Nein. Es ist eine Planungshilfe; die Entscheidungen vor und während der Fahrt liegen beim Piloten.']];
  const SHOTS = [['region.webp', 'Region: Trajektorien ab dem Startplatz in allen Höhen', 960, 478], ['region-m.webp', 'Region auf dem Handy', 360, 779], ['wetter-m.webp', 'Wetterkarte auf dem Handy', 360, 779], ['live-m.webp', 'Fahrt verfolgen: wer gerade live ist', 360, 686], ['fenster-m.webp', 'Fenster einer Live-Fahrt mit Karte und Modellen', 360, 686]];
  for (const l of LANGS) {
    const t = s => esc(tr(s, l)), base = '/' + l + '/';
    const plans = ORDER.map(k => { const c = PLAN_CFG[k], pr = c.price, save = pr.m * 12 - pr.y;
      return '<article class="pk' + (k === 'full' ? ' hot' : '') + '" data-k="' + k + '"><h3>' + esc(c.name[l]) + '</h3>' +
        (k === 'std' ? '<p class="pr"><b>0</b> ' + t('kostenlos') + '</p>' : '<p class="pr"><b data-m="' + pr.m + '" data-y="' + pr.y + '">' + pr.y + '</b> CHF/EUR <span class="per" data-m="' + t('pro Monat') + '" data-y="' + t('pro Jahr') + '">' + t('pro Jahr') + '</span></p><p class="sv" data-m="' + t('oder') + ' ' + pr.y + ' ' + t('pro Jahr') + '" data-y="' + t('spart') + ' ' + save + ' CHF/EUR ' + t('gegenüber 12 Monaten') + '">' + t('spart') + ' ' + save + ' CHF/EUR ' + t('gegenüber 12 Monaten') + '</p>') +
        '<ul>' + c.feat[l].map(f => '<li>' + esc(f) + '</li>').join('') + '</ul><a class="cta' + (k === 'std' ? ' ghost' : '') + '" href="/login.html?paket=' + k + '#registrieren">' + t(k === 'std' ? 'Kostenlos starten' : '30 Tage gratis testen') + '</a></article>' }).join('');
    const html = `<!DOCTYPE html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#003a75">
<title>${t('Balloon Manager – Wetter, Trajektorien und Live-Tracking für Ballonfahrer')}</title>
<meta name="description" content="${t('Fahrfenster, Trajektorien, Alpenüberquerung, Weit- und Gasballonfahrten, Wetterkarte mit Wind in Bewegung und Live-Tracking – von Ballonpiloten für Ballonpiloten. 30 Tage alles kostenlos testen.')}">
<meta name="robots" content="index,follow"><link rel="canonical" href="${ORIGIN}${base}">${LANGS.map(x => `<link rel="alternate" hreflang="${x}" href="${ORIGIN}/${x}/">`).join('')}<link rel="alternate" hreflang="x-default" href="${ORIGIN}/de/">
<meta property="og:type" content="website"><meta property="og:title" content="Balloon Manager"><meta property="og:description" content="${t('Wetter, Trajektorien und Live-Tracking für Heissluft- und Gasballone.')}"><meta property="og:image" content="${ORIGIN}/landing/og.jpg"><meta property="og:url" content="${ORIGIN}${base}"><meta property="og:locale" content="${{ de: 'de_CH', en: 'en_GB', fr: 'fr_CH' }[l]}">
<link rel="icon" type="image/svg+xml" href="/bm_mark.svg"><link rel="icon" type="image/png" href="/favicon.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="stylesheet" href="/landing/landing.css"></head>
<body><header class="top"><a class="brand" href="${base}"><img src="/bm_mark.svg" alt="" width="40" height="40"><span>Balloon Manager</span></a><nav class="lang" aria-label="${t('Sprache')}">${LANGS.map(x => `<a href="/${x}/" hreflang="${x}"${x === l ? ' aria-current="page"' : ''}>${x.toUpperCase()}</a>`).join('')}</nav><a class="in" href="/login.html">${t('Anmelden')}</a></header>
<main>
<section class="hero"><div class="hx"><h1>${t('Wann und wohin fährt dein Ballon?')}</h1><p class="lead">${t('Balloon Manager rechnet Fahrfenster und Trajektorien aus mehreren Wettermodellen – vom Startplatz bis über die Alpen, für Heissluft und Gas.')}</p>
<p><a class="cta big" href="/login.html#registrieren">${t('Kostenlos registrieren')}</a></p><p class="small">${t('30 Tage alles testen, danach gratis weiter mit «Startwiese».').replace('Startwiese', esc(PLAN_CFG.std.name[l])).replace('Launch Field', esc(PLAN_CFG.std.name[l]))}</p></div>
<figure class="hv"><video id="wind" autoplay muted loop playsinline preload="none" poster="/landing/wind.webp" width="816" height="333" aria-label="${t('Wetterkarte: Wind in Bewegung über der Schweiz (Beispieldaten)')}"><source src="/landing/wind.webm" type="video/webm"><source src="/landing/wind.mp4" type="video/mp4"></video><figcaption>${t('Wetterkarte mit Wind in Bewegung (Beispieldaten)')}</figcaption></figure></section>
<section class="feat"><h2>${t('Alles für die Fahrtplanung')}</h2><div class="fg">${FEAT.map(f => `<article><h3>${t(f[1])}</h3><p>${t(f[2])}</p></article>`).join('')}</div></section>
<section class="shots"><h2>${t('So sieht es aus')}</h2><div class="sl" tabindex="0" aria-label="${t('Bilder aus der App (Beispieldaten)')}">${SHOTS.map(s => `<figure><img src="/landing/${s[0]}" alt="${t(s[1])}" width="${s[2]}" height="${s[3]}" loading="lazy" decoding="async"><figcaption>${t(s[1])}</figcaption></figure>`).join('')}</div><p class="small">${t('Alle Bilder: echte App, erfundene Beispieldaten.')}</p></section>
<section class="pakete" id="pakete"><h2>${t('Pakete')}</h2><div class="seg" role="radiogroup" aria-label="${t('Laufzeit')}"><button type="button" data-per="m" aria-pressed="false">${t('Monat')}</button><button type="button" data-per="y" aria-pressed="true">${t('Jahr')}</button></div>
<div class="pg">${plans}</div><p class="small">${t('Preise in CHF oder EUR. Bezahlt wird je Laufzeit einmal mit PayPal oder Twint, nichts verlängert sich automatisch. Mitglieder des Blaser Ballooning Teams haben alles frei.')}</p></section>
<section class="faq"><h2>${t('Häufige Fragen')}</h2>${FAQ.map(q => `<details><summary>${t(q[0])}</summary><p>${t(q[1])}</p></details>`).join('')}</section>
<section class="end"><h2>${t('Bereit für die nächste Fahrt?')}</h2><p><a class="cta big" href="/login.html#registrieren">${t('Kostenlos registrieren')}</a></p></section>
</main>
<footer><nav><a href="/impressum.html">${t('Impressum')}</a><a href="/datenschutz.html">${t('Datenschutz')}</a><a href="/agb.html">${t('Nutzungsbedingungen')}</a><a href="mailto:david@strasmann.eu">${t('Kontakt')}</a></nav>
<p>${t('Privat betrieben und kostendeckend. Gekaufte Laufzeiten werden nicht zurückerstattet.')}</p><p>© Balloon Manager · ${t('Planungshilfe – die Entscheidungen in der Luft liegen beim Piloten.')}</p></footer>
<script src="/landing/landing.js" defer></script></body></html>
`;
    fs.mkdirSync(path.join(R, l), { recursive: true }); fs.writeFileSync(path.join(R, l, 'index.html'), html);
  }
  if (missing.size) { console.error('Übersetzung fehlt in i18n.json:\n' + [...missing].join('\n')); process.exit(1) }
  console.log('Einstiegsseite geschrieben: ' + LANGS.map(l => l + '/index.html').join(', '));
})();
