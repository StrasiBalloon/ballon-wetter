/* Anmeldungen Emmentaler Ballontage 2027 (ebt.html). Der Schlüssel steht hinter # in der Adresse (#k=…) und geht nur als Kopf «X-EBT-Key» an /api/ebt.
   Alle Angaben werden über textContent ausgegeben, nichts wird als HTML eingesetzt. Bilder laden mit Schlüssel-Kopf und erscheinen als Blob-Adresse. */
(function () {
  'use strict';

  var EINS = ['Aufbau Lastwagenhalle 05.05.2027', 'Aufbau Schützenmatte 06. + 07.05.2027', 'Messteam Fiesta + Swiss Cup', 'Ausschank Schützenmatte Freitag ab 14 Uhr', 'Ausschank Schützenmatte Samstag ab 14 Uhr', 'Abbautage 09.+10.05.2027'];
  var NATIONS = ['Schweiz', 'Deutschland', 'Luxemburg', 'Frankreich', 'Österreich', 'USA', 'Belgien', 'Dänemark', 'Finnland', 'Griechenland', 'Grossbritannien', 'Irland', 'Italien', 'Japan', 'Kanada', 'Kroatien', 'Liechtenstein', 'Niederlande', 'Norwegen', 'Polen', 'Portugal', 'Schweden', 'Slowakei', 'Slowenien', 'Spanien', 'Tschechien', 'Ungarn', 'Andere'];
  var PLABEL = [['pilot', 'Pilot'], ['email', 'E-Mail'], ['tel', 'Telefon'], ['lizenz', 'Lizenznummer'], ['medical', 'Medical'], ['kennzeichen', 'Kennzeichen'], ['groesse', 'Ballongrösse'], ['arc', 'ARC'], ['versicherung', 'Versicherung'], ['police', 'Police'], ['kategorie', 'Kategorie'], ['training', 'Training'], ['sensor', 'Sensor'], ['sensor_id', 'Sensor-ID'], ['watchmefly', 'WatchMeFly'], ['fahrten', 'Fahrten'], ['nightglow', 'Nightglow'], ['passagiere', 'Passagiere'], ['passagiere_anzahl', 'Anzahl Passagiere'], ['passagiere_starts', 'Passagier-Starts'], ['crew', 'Crew'], ['fondue', 'Käsefondue'], ['fondue_personen', 'Personen Fondue'], ['brunch', 'Brunch'], ['brunch_personen', 'Personen Brunch'], ['bemerkung', 'Bemerkung']];
  var HLABEL = [['name', 'Name'], ['mobil', 'Mobil'], ['email', 'E-Mail'], ['meldungen', 'Meldung'], ['fondue', 'Käsefondue'], ['fondue_personen', 'Personen Fondue'], ['brunch', 'Brunch'], ['brunch_personen', 'Personen Brunch'], ['bemerkung', 'Bemerkung']];
  var KEY = (function () { var m = /(?:^|[#&])k=([^&]+)/.exec(location.hash || ''); try { return m ? decodeURIComponent(m[1]) : ''; } catch (e) { return ''; } })();
  var S = { admin: false, upd: 0, pilots: [], helfer: [], meta: {}, files: {}, key: null };
  var urls = [];
  var MAXB = 4 * 1024 * 1024;

  function $(id) { return document.getElementById(id); }
  function el(tag, props) {
    var n = document.createElement(tag), i, kids = [];
    for (i = 2; i < arguments.length; i++) kids = kids.concat(arguments[i]);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') n.className = v;
      else if (k.indexOf('on') === 0) n.addEventListener(k.slice(2), v);
      else if (k === 'disabled' || k === 'hidden' || k === 'checked') n[k] = !!v;
      else n.setAttribute(k, v === true ? '' : String(v));
    });
    kids.forEach(function (c) { if (c === null || c === undefined || c === false) return; n.appendChild(c instanceof Node ? c : document.createTextNode(String(c))); });
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }
  var yes = function (v) { return v === true || (typeof v === 'string' && /^(ja|yes|x|true|1)\b/i.test(v.trim())); };
  var num = function (v) { var n = parseInt(String(v == null ? '' : v).replace(/[^\d]/g, ''), 10); return isNaN(n) ? 0 : n; };
  var val = function (v) { return v === true ? 'ja' : v === false ? 'nein' : (v === null || v === undefined || v === '') ? '–' : String(v); };
  function zeit(t) { return t ? new Date(t).toLocaleString('de-CH', { timeZone: 'Europe/Zurich', dateStyle: 'medium', timeStyle: 'short' }) : ''; }

  function msg(text, warn) { var b = $('msg'); b.textContent = text; b.className = 'box' + (warn ? ' warn' : ''); b.hidden = !text; b.classList.toggle('hide', !text); }
  function fehlerText(e) {
    if (e.status === 404 || e.status === 401) return 'Dieser Link ist nicht gültig. Bitte den aktuellen Link vom Ballontage-Team verwenden.';
    if (e.status === 429) return 'Zu viele Versuche – bitte einen Moment warten.';
    return e.message || 'Es ist ein Fehler aufgetreten.';
  }

  function api(path, body) {
    var h = {}; if (KEY) h['X-EBT-Key'] = KEY; if (body) h['content-type'] = 'application/json';
    return fetch(path, { method: body ? 'POST' : 'GET', headers: h, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin', cache: 'no-store', referrerPolicy: 'no-referrer' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.reason || ('Fehler ' + r.status)); e.status = r.status; throw e; } return j; }); });
  }
  function imgUrl(pid, id) {
    return fetch('/api/ebt?img=' + encodeURIComponent(pid + ':' + id), { headers: KEY ? { 'X-EBT-Key': KEY } : {}, credentials: 'same-origin', cache: 'no-store', referrerPolicy: 'no-referrer' })
      .then(function (r) { if (!r.ok) throw new Error('Datei nicht lesbar'); return r.blob(); })
      .then(function (b) { var u = URL.createObjectURL(b); urls.push(u); return u; });
  }

  function load() {
    return api('/api/ebt').then(function (j) {
      S = { admin: !!j.admin, upd: j.upd || 0, pilots: j.pilots || [], helfer: j.helfer || [], meta: j.meta || {}, files: j.files || {}, key: j.key || null };
      $('stand').textContent = (S.upd ? 'Stand der Daten: ' + zeit(S.upd) : 'Noch keine Daten eingespielt') + ' · Anmeldeschluss 12.02.2027 · Wettbewerb «Swiss Cup» (im Formular «Swiss Cup (CAT2)»)';
      document.querySelectorAll('.adm').forEach(function (n) { n.classList.toggle('hide', !S.admin); });
      msg('');
      render();
    }).catch(function (e) {
      $('stand').textContent = '';
      msg(fehlerText(e), true);
      clear($('t-piloten')).appendChild(el('p', { class: 'mut' }, 'Keine Anmeldungen sichtbar.'));
    });
  }

  function render() {
    renderKz(); renderPiloten(); renderBazl(); renderHelfer(); if (S.admin) renderAdmin();
  }

  /* ---------- Kennzahlen ---------- */
  function tile(titel, zeilen) {
    return el('div', null, el('small', null, titel), zeilen);
  }
  function renderKz() {
    var box = clear($('kz')); box.classList.remove('hide');
    var P = S.pilots, H = S.helfer;
    var swiss = P.filter(function (p) { return /swiss/i.test(String(p.kategorie || '')); }).length;
    var fiesta = P.filter(function (p) { return /fiesta/i.test(String(p.kategorie || '')); }).length;
    function essen(feld, pers) {
      var t = P.filter(function (p) { return yes(p[feld]); }), h = H.filter(function (x) { return yes(x[feld]); });
      var pt = t.reduce(function (s, p) { return s + num(p[pers]); }, 0), ph = h.reduce(function (s, x) { return s + num(x[pers]); }, 0);
      var ohne = t.concat(h).filter(function (x) { return num(x[pers]) === 0; }).length;
      return { teams: pt, helfer: ph, summe: pt + ph, ohne: ohne, zusagen: t.length + h.length };
    }
    var f = essen('fondue', 'fondue_personen'), b = essen('brunch', 'brunch_personen');
    var crew = P.reduce(function (s, p) { return s + Math.max(0, num(p.crew) - 4); }, 0);
    box.appendChild(tile('Swiss Cup (Plätze von 25)', [el('b', null, swiss + ' / 25'), el('div', { class: 'zus' }, 'frei: ' + Math.max(0, 25 - swiss))]));
    box.appendChild(tile('Fiesta (Plätze von 25)', [el('b', null, fiesta + ' / 25'), el('div', { class: 'zus' }, 'frei: ' + Math.max(0, 25 - fiesta))]));
    box.appendChild(tile('Käsefondue – Personen', [el('b', null, f.summe), el('div', { class: 'zus' }, 'Teams ' + f.teams + ' · Helfer ' + f.helfer + (f.ohne ? ' · Zusage ohne Personenzahl: ' + f.ohne : ''))]));
    box.appendChild(tile('Brunch – Personen', [el('b', null, b.summe), el('div', { class: 'zus' }, 'Teams ' + b.teams + ' · Helfer ' + b.helfer + (b.ohne ? ' · Zusage ohne Personenzahl: ' + b.ohne : ''))]));
    box.appendChild(tile('Zusätzliche Crewmitglieder', [el('b', null, crew), el('div', { class: 'zus' }, 'Crew über 4 je Pilot')]));
    box.appendChild(tile('Helfer', [el('b', null, H.length), el('div', { class: 'zus' }, 'Anmeldungen Piloten: ' + P.length)]));
  }

  /* ---------- Anmeldungen ---------- */
  function renderPiloten() {
    var box = clear($('t-piloten'));
    if (!S.pilots.length) { box.appendChild(el('p', { class: 'mut' }, 'Noch keine Anmeldungen eingespielt.')); return; }
    box.appendChild(el('p', { class: 'mut' }, S.pilots.length + ' Piloten. Ein Klick zeigt alle Angaben und die Bilder.'));
    S.pilots.forEach(function (p) {
      var tags = [];
      if (yes(p.fondue)) tags.push(el('span', { class: 'tag y' }, 'Fondue' + (num(p.fondue_personen) ? ' ' + num(p.fondue_personen) : '')));
      if (yes(p.brunch)) tags.push(el('span', { class: 'tag b' }, 'Brunch' + (num(p.brunch_personen) ? ' ' + num(p.brunch_personen) : '')));
      if (num(p.crew) > 4) tags.push(el('span', { class: 'tag g' }, 'Crew ' + num(p.crew)));
      var n = (S.files[p.id] || []).length;
      if (n) tags.push(el('span', { class: 'tag' }, n + (n === 1 ? ' Datei' : ' Dateien')));
      box.appendChild(el('button', { type: 'button', class: 'zeile', onclick: function () { openDetail(p) } },
        el('span', null, el('b', null, val(p.pilot)), el('span', { class: 'sub' }, [p.kategorie, p.kennzeichen].filter(function (x) { return x !== undefined && x !== null && x !== '' }).map(String).join(' · '))),
        el('span', null, tags)));
    });
  }

  function openDetail(p) {
    var d = clear($('dtl'));
    d.appendChild(el('h2', null, val(p.pilot)));
    var dl = el('dl', { class: 'det' });
    PLABEL.forEach(function (pair) { if (pair[0] in p) { dl.appendChild(el('dt', null, pair[1])); dl.appendChild(el('dd', null, val(p[pair[0]]))); } });
    d.appendChild(dl);
    d.appendChild(el('h3', null, 'Bilder und Unterlagen'));
    var grid = el('div', { class: 'bilder' }), files = S.files[p.id] || [];
    if (!files.length) grid.appendChild(el('p', { class: 'mut' }, 'Noch keine Dateien.'));
    d.appendChild(grid);
    files.forEach(function (f) {
      var fig = el('figure', null), inhalt;
      if (f.type === 'application/pdf') {
        inhalt = el('div', { class: 'mut', style: 'height:140px;display:flex;align-items:center;justify-content:center' }, 'PDF');
        imgUrl(p.id, f.id).then(function (u) { inhalt.textContent = ''; inhalt.appendChild(el('a', { class: 'akt', href: u, target: '_blank', rel: 'noopener' }, 'PDF öffnen')); }).catch(function () { inhalt.textContent = 'PDF nicht lesbar'; });
      } else {
        inhalt = el('img', { alt: f.name || 'Bild', loading: 'lazy' });
        imgUrl(p.id, f.id).then(function (u) { inhalt.src = u; }).catch(function () { inhalt.alt = 'nicht lesbar'; });
      }
      fig.appendChild(inhalt);
      fig.appendChild(el('figcaption', null, f.name || ''));
      if (S.admin) fig.appendChild(el('button', { type: 'button', class: 'ghost noprint', onclick: function () { if (confirm('Datei «' + (f.name || '') + '» löschen?')) post({ action: 'imgdel', pid: p.id, id: f.id }, p.id) } }, 'Löschen'));
      grid.appendChild(fig);
    });
    if (S.admin) {
      var inp = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,application/pdf' });
      d.appendChild(el('div', { class: 'row noprint' }, el('label', null, 'Bild oder PDF hochladen: '), inp, el('small', { class: 'mut' }, 'Bilder werden auf 1800 px verkleinert, höchstens 4 MB')));
      inp.addEventListener('change', function () { if (inp.files && inp.files[0]) upload(p, inp.files[0]) });
    }
    var dlg = $('detail');
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }
  $('dclose').addEventListener('click', function () { $('detail').close ? $('detail').close() : $('detail').removeAttribute('open') });

  function prepare(file) {
    if (file.type === 'application/pdf') {
      if (file.size > MAXB) return Promise.reject(new Error('PDF zu gross (höchstens 4 MB)'));
      return Promise.resolve({ blob: file, type: 'application/pdf', name: file.name });
    }
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return Promise.reject(new Error('Nur Bilder (JPEG, PNG, WebP) oder PDF'));
    return createImageBitmap(file).then(function (bmp) {
      var s = Math.min(1, 1800 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
      c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      return new Promise(function (res) { c.toBlob(res, 'image/jpeg', 0.85) }).then(function (blob) {
        if (!blob || blob.size > MAXB) throw new Error('Bild auch verkleinert zu gross (höchstens 4 MB)');
        return { blob: blob, type: 'image/jpeg', name: file.name.replace(/\.[^.]+$/, '') + '.jpg' };
      });
    });
  }
  function b64(blob) {
    return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(String(fr.result).split(',')[1]) }; fr.onerror = rej; fr.readAsDataURL(blob) });
  }
  function upload(p, file) {
    msg('Datei wird hochgeladen …');
    prepare(file).then(function (x) { return b64(x.blob).then(function (d) { return { pid: p.id, name: x.name, type: x.type, data: d } }) })
      .then(function (body) { body.action = 'img'; return api('/api/ebt', body) })
      .then(function () { return load().then(function () { var q = S.pilots.filter(function (z) { return z.id === p.id })[0]; if (q) openDetail(q); msg('Datei gespeichert.'); }) })
      .catch(function (e) { msg(fehlerText(e), true) });
  }
  function post(body, pid) {
    return api('/api/ebt', body).then(function () { return load().then(function () { if (pid) { var q = S.pilots.filter(function (z) { return z.id === pid })[0]; if (q && $('detail').open) openDetail(q) } }) })
      .catch(function (e) { msg(fehlerText(e), true) });
  }

  /* ---------- BAZL-Liste ---------- */
  function renderBazl() {
    var box = clear($('t-bazl'));
    box.appendChild(el('div', { class: 'row noprint' }, el('button', { type: 'button', class: 'akt', onclick: function () { window.print() } }, 'Drucken'), el('span', { class: 'mut' }, 'Nation ' + (S.admin ? 'wählen (nur Admin)' : ''))));
    box.appendChild(el('h2', null, 'BAZL-Liste'));
    if (!S.pilots.length) { box.appendChild(el('p', { class: 'mut' }, 'Noch keine Piloten.')); return; }
    var tb = el('tbody'), tab = el('table', null, el('thead', null, el('tr', null, el('th', null, 'Pilot'), el('th', null, 'Kennzeichen'), el('th', null, 'Lizenznummer'), el('th', null, 'Nation'))), tb);
    S.pilots.forEach(function (p) {
      var nat = (S.meta[p.id] && S.meta[p.id].nation) || '';
      var cell;
      if (S.admin) {
        var sel = el('select', { 'aria-label': 'Nation für ' + val(p.pilot), onchange: function () { post({ action: 'meta', pid: p.id, nation: sel.value }) } }, el('option', { value: '' }, '– wählen –'));
        NATIONS.forEach(function (n) { sel.appendChild(el('option', { value: n }, n)) });
        sel.value = nat; cell = el('td', null, sel);
      } else cell = el('td', null, nat || '–');
      tb.appendChild(el('tr', { class: nat ? '' : 'leer' }, el('td', null, val(p.pilot)), el('td', null, val(p.kennzeichen)), el('td', null, val(p.lizenz)), cell));
    });
    box.appendChild(el('div', { style: 'overflow-x:auto' }, tab));
  }

  /* ---------- Helfer ---------- */
  function renderHelfer() {
    var box = clear($('t-helfer'));
    box.appendChild(el('h2', null, 'Helfer pro Einsatz'));
    var frei = 0;
    EINS.forEach(function (e) {
      var namen = S.helfer.filter(function (h) { return (h.einsaetze || []).indexOf(e) >= 0 }).map(function (h) { return val(h.name) });
      if (!namen.length) frei++;
      box.appendChild(el('div', { class: 'einsatz' + (namen.length ? '' : ' frei') },
        el('h3', null, e, namen.length ? null : el('span', { class: 'tag' }, ' unbesetzt')),
        el('div', null, namen.length ? namen.join(', ') : el('span', { class: 'mut' }, 'Noch niemand eingetragen'))));
    });
    var sonst = {};
    S.helfer.forEach(function (h) { (h.einsaetze || []).forEach(function (e) { if (EINS.indexOf(e) < 0) sonst[e] = (sonst[e] || []).concat(val(h.name)) }) });
    Object.keys(sonst).forEach(function (e) { box.appendChild(el('div', { class: 'einsatz' }, el('h3', null, e), el('div', null, sonst[e].join(', ')))) });
    box.appendChild(el('p', { class: 'mut' }, frei ? frei + ' Einsätze sind noch unbesetzt.' : 'Alle Einsätze sind besetzt.'));
    box.appendChild(el('h2', null, 'Alle Helfer'));
    if (!S.helfer.length) { box.appendChild(el('p', { class: 'mut' }, 'Noch keine Helfer eingetragen.')); return; }
    var tb = el('tbody');
    S.helfer.forEach(function (h) {
      tb.appendChild(el('tr', null, el('td', null, val(h.name)), el('td', null, val(h.mobil)), el('td', null, val(h.email)), el('td', null, (h.einsaetze || []).join(' · ') || '–'), el('td', null, [yes(h.fondue) ? 'Fondue ' + (num(h.fondue_personen) || '') : '', yes(h.brunch) ? 'Brunch ' + (num(h.brunch_personen) || '') : ''].filter(Boolean).join(', ') || '–')));
    });
    box.appendChild(el('div', { style: 'overflow-x:auto' }, el('table', null, el('thead', null, el('tr', null, el('th', null, 'Name'), el('th', null, 'Mobil'), el('th', null, 'E-Mail'), el('th', null, 'Einsätze'), el('th', null, 'Verpflegung'))), tb)));
  }

  /* ---------- Admin ---------- */
  function renderAdmin() {
    var box = clear($('t-admin'));
    box.appendChild(el('h2', null, 'Link und Schlüssel'));
    if (S.key) {
      var url = location.origin + '/ebt.html#k=' + S.key;
      var inp = el('input', { type: 'text', readonly: true, value: url, style: 'width:100%', 'aria-label': 'Link zum Kopieren' });
      box.appendChild(el('p', { class: 'mut' }, 'Dieser Link gibt Lesezugang. Nur an die OK-Kollegen weitergeben. Ein neuer Schlüssel macht ihn sofort ungültig.'));
      box.appendChild(inp);
      box.appendChild(el('div', { class: 'row' }, el('button', { type: 'button', class: 'akt', onclick: function () { inp.select(); (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { msg('Link kopiert.') }, function () { document.execCommand && document.execCommand('copy'); msg('Link markiert – bitte mit Strg+C kopieren.') }) } }, 'Link kopieren')));
    } else box.appendChild(el('p', { class: 'box warn' }, 'Noch kein Schlüssel. Bitte unten einen neuen Schlüssel erzeugen.'));
    box.appendChild(el('div', { class: 'row' }, el('button', { type: 'button', class: 'ghost gefahr', onclick: function () { if (confirm('Neuer Schlüssel? Der alte Link ist dann sofort ungültig.')) post({ action: 'newkey' }).then(function () { msg('Neuer Schlüssel erzeugt – den neuen Link weitergeben.') }) } }, S.key ? 'Neuer Schlüssel' : 'Schlüssel erzeugen')));

    box.appendChild(el('h2', null, 'Daten einspielen'));
    box.appendChild(el('p', { class: 'mut' }, 'JSON mit «pilots» und «helfer». Die Liste ersetzt die bisherigen Anmeldedaten vollständig. Bilder und Nationen bleiben, solange die Piloten-id gleich bleibt.'));
    var ta = el('textarea', { 'aria-label': 'Anmeldedaten als JSON' });
    ta.value = JSON.stringify({ pilots: S.pilots, helfer: S.helfer }, null, 1);
    box.appendChild(ta);
    box.appendChild(el('div', { class: 'row' }, el('button', { type: 'button', class: 'akt', onclick: function () {
      var j; try { j = JSON.parse(ta.value) } catch (e) { msg('Das JSON ist nicht gültig: ' + e.message, true); return }
      if (!confirm('Anmeldedaten jetzt ersetzen?')) return;
      api('/api/ebt', { action: 'data', pilots: j.pilots || [], helfer: j.helfer || [] }).then(function (r) { return load().then(function () { msg('Gespeichert: ' + r.pilots + ' Piloten, ' + r.helfer + ' Helfer.') }) }).catch(function (e) { msg(fehlerText(e), true) });
    } }, 'Daten speichern')));
  }

  /* ---------- Reiter ---------- */
  document.querySelectorAll('nav.tabs [data-tab]').forEach(function (b) {
    b.addEventListener('click', function () {
      var t = b.getAttribute('data-tab');
      document.querySelectorAll('nav.tabs [data-tab]').forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false') });
      ['piloten', 'bazl', 'helfer', 'admin'].forEach(function (n) { $('t-' + n).classList.toggle('hide', n !== t) });
    });
  });
  window.addEventListener('pagehide', function () { urls.forEach(function (u) { URL.revokeObjectURL(u) }) });
  load();
})();
