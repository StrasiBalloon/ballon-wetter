/* Momentaufnahme der meteoblue-Daten einer Fahrt (nur für Konten mit meteoblue, sonst tut save() nichts).
   Die App hat die Daten für die Fahrt ohnehin geladen (app.js loadMB: fd.mbRows = { lats, lons, rows }) – hier wird nur abgelegt, es gibt KEINEN zusätzlichen meteoblue-Abruf.
   Aufruf:  BWSNAP.save(tripId, { t0, t1, lats, lons, rows })  – t0/t1 in ms (Start/Ende der Fahrt). Gibt true zurück, wenn gespeichert wurde.
   «Nachrechnen» (nach.js archCmp) liest die Momentaufnahme über /api/wxsnap als Prognose vor dem Start. */
(function () { 'use strict';
  const ok = x => x && x.lats && x.lons && x.rows && x.t0 < x.t1;
  window.BWSNAP = {
    async save(trip, sel) {
      if (!ok(sel) || window.BWSNAP.off) return false;
      try { const r = await fetch('/api/wxsnap', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ trip: String(trip || ''), t0: sel.t0, t1: sel.t1, lats: sel.lats, lons: sel.lons, rows: sel.rows }) });
        if (r.status === 403) window.BWSNAP.off = true; /* nicht im Paket: nicht nochmals versuchen */
        return r.ok } catch (e) { return false }
    }
  };
})();
