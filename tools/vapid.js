/* VAPID-Schlüsselpaar für Web Push erzeugen – NUR LOKAL ausführen: node tools/vapid.js (OPTIONAL: ohne Eintrag erzeugt der Server beim ersten Gebrauch selbst eines und legt es im Speicher ab)
   Die Ausgabe in Cloudflare Pages → Einstellungen → Umgebungsvariablen eintragen (VAPID_PRIVATE als «Secret»), dazu VAPID_SUBJECT=mailto:<Adresse des Betreibers>.
   Nie ins Repository, nie in eine GitHub-Aktion oder ein Protokoll kopieren. Ein neues Paar macht alle bestehenden Abos ungültig. */
if (process.env.CI || process.env.GITHUB_ACTIONS) { console.log('Nicht in CI ausführen – Schlüssel gehören nicht in Protokolle.'); process.exit(1) }
(async () => {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pub = Buffer.from(await crypto.subtle.exportKey('raw', kp.publicKey)).toString('base64url'), jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
  console.log('VAPID_PUBLIC=' + pub + '\nVAPID_PRIVATE=' + jwk.d + '\n\n(nur lokal sichtbar – in Cloudflare eintragen, nicht speichern oder weitergeben)');
})();
