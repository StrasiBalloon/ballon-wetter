/* Balloon Manager – Texte der E-Mails an Nutzer in der Sprache des Nutzers (Wunsch David 25.12.2026): Deutsch, Englisch, Französisch.
   Sprache: ausdrücklich gewählte Sprache aus den abgeglichenen Einstellungen (pref:<E-Mail>, Feld «lang») → Sprache bei der Registrierung (u.lang) → Deutsch.
   Mails an den Betreiber (notify, Wochenbericht) bleiben deutsch. Keine Abhängigkeit zu lib/auth.js (wird von dort eingebunden). */
import { PLAN_CFG } from './plans.js';
export const MLANGS = ['de', 'en', 'fr'];
export const mlang = x => { x = String(x == null ? '' : x).toLowerCase().slice(0, 2); return MLANGS.includes(x) ? x : '' };
export const langOf = (u, pref) => mlang(pref && pref.f && pref.f.lang && pref.f.lang.v) || mlang(u && u.lang) || 'de';
export const planName = (p, l) => (PLAN_CFG[p] && PLAN_CFG[p].name[l]) || (PLAN_CFG[p] && PLAN_CFG[p].name.de) || p;
const LOC = { de: 'de-CH', en: 'en-GB', fr: 'fr-CH' };
export const dateIn = (t, l) => new Date(t).toLocaleDateString(LOC[l] || 'de-CH', l === 'de' ? undefined : { day: 'numeric', month: 'long', year: 'numeric' });
const hi = (u, l) => ({ de: 'Hallo ', en: 'Hello ', fr: 'Bonjour ' })[l] + ((u && u.vorname) || '');
const days = (n, l) => l === 'de' ? n + (n === 1 ? ' Tag' : ' Tagen') : l === 'fr' ? n + (n === 1 ? ' jour' : ' jours') : n + (n === 1 ? ' day' : ' days');
const BYE = { de: 'Gut Land!\nBalloon Manager', en: 'Happy landings!\nBalloon Manager', fr: 'Bons vols !\nBalloon Manager' };

export const verifyMail = (u, l, link) => ({
  de: { subject: 'Balloon Manager – E-Mail-Adresse bestätigen', text: hi(u, l) + '\n\nwillkommen bei Balloon Manager. Bestätige bitte deine E-Mail-Adresse, dann ist dein Konto freigeschaltet (Link 3 Tage gültig):\n\n' + link + '\n\nWenn du dich nicht registriert hast, kannst du diese Nachricht ignorieren – das Konto bleibt gesperrt.\n\nBalloon Manager' },
  en: { subject: 'Balloon Manager – confirm your email address', text: hi(u, l) + '\n\nwelcome to Balloon Manager. Please confirm your email address to activate your account (link valid for 3 days):\n\n' + link + '\n\nIf you did not register, you can ignore this message – the account stays locked.\n\nBalloon Manager' },
  fr: { subject: 'Balloon Manager – confirme ton adresse e-mail', text: hi(u, l) + '\n\nbienvenue sur Balloon Manager. Confirme ton adresse e-mail pour activer ton compte (lien valable 3 jours) :\n\n' + link + '\n\nSi tu ne t’es pas inscrit, tu peux ignorer ce message – le compte reste bloqué.\n\nBalloon Manager' } })[l];

export const teamMail = (u, l, link) => ({
  de: { subject: 'Balloon Manager – Team-Zugang bestätigen', text: hi(u, l) + '\n\ndeine E-Mail-Adresse gehört zu einer Domain des Blaser Ballooning Teams. Bestätige sie, dann ist für dich alles frei – kostenlos und ohne Ablauf.\n\n1. Bei Balloon Manager anmelden (falls du es nicht schon bist)\n2. Diesen Link öffnen (7 Tage gültig):\n\n' + link + '\n\nWenn du dich nicht registriert hast, kannst du diese Nachricht ignorieren.\n\nBalloon Manager' },
  en: { subject: 'Balloon Manager – confirm team access', text: hi(u, l) + '\n\nyour email address belongs to a domain of the Blaser Ballooning Team. Confirm it and everything is unlocked for you – free of charge and without expiry.\n\n1. Sign in to Balloon Manager (if you are not already)\n2. Open this link (valid for 7 days):\n\n' + link + '\n\nIf you did not register, you can ignore this message.\n\nBalloon Manager' },
  fr: { subject: 'Balloon Manager – confirme l’accès équipe', text: hi(u, l) + '\n\nton adresse e-mail appartient à un domaine du Blaser Ballooning Team. Confirme-la et tout est débloqué pour toi – gratuitement et sans échéance.\n\n1. Connecte-toi à Balloon Manager (si ce n’est pas déjà fait)\n2. Ouvre ce lien (valable 7 jours) :\n\n' + link + '\n\nSi tu ne t’es pas inscrit, tu peux ignorer ce message.\n\nBalloon Manager' } })[l];

export const regExistsMail = (u, l, link) => ({
  de: { subject: 'Balloon Manager – Registrierung mit deiner Adresse', text: hi(u, l) + '\n\nmit deiner E-Mail-Adresse wollte sich gerade jemand neu registrieren. Du hast schon ein Konto – melde dich einfach an oder setze das Passwort zurück:\n\n' + link + '\n\nWarst du es nicht, kannst du diese Nachricht ignorieren.\n\nBalloon Manager' },
  en: { subject: 'Balloon Manager – registration with your address', text: hi(u, l) + '\n\nsomeone just tried to register again with your email address. You already have an account – simply sign in or reset your password:\n\n' + link + '\n\nIf it was not you, you can ignore this message.\n\nBalloon Manager' },
  fr: { subject: 'Balloon Manager – inscription avec ton adresse', text: hi(u, l) + '\n\nquelqu’un vient d’essayer de s’inscrire à nouveau avec ton adresse e-mail. Tu as déjà un compte – connecte-toi simplement ou réinitialise ton mot de passe :\n\n' + link + '\n\nSi ce n’était pas toi, tu peux ignorer ce message.\n\nBalloon Manager' } })[l];

export const forgotMail = (u, l, link) => ({
  de: { subject: 'Balloon Manager – neues Passwort vergeben', text: hi(u, l) + '\n\nfür dein Konto bei Balloon Manager wurde ein neues Passwort angefordert.\nÜber diesen Link vergibst du es (60 Minuten gültig, nur einmal verwendbar):\n\n' + link + '\n\nWenn du das nicht warst, kannst du diese Nachricht ignorieren – dein Passwort bleibt unverändert.\n\nBalloon Manager' },
  en: { subject: 'Balloon Manager – set a new password', text: hi(u, l) + '\n\na new password was requested for your Balloon Manager account.\nUse this link to set it (valid for 60 minutes, single use):\n\n' + link + '\n\nIf this was not you, you can ignore this message – your password stays unchanged.\n\nBalloon Manager' },
  fr: { subject: 'Balloon Manager – définir un nouveau mot de passe', text: hi(u, l) + '\n\nun nouveau mot de passe a été demandé pour ton compte Balloon Manager.\nUtilise ce lien pour le définir (valable 60 minutes, utilisable une seule fois) :\n\n' + link + '\n\nSi ce n’était pas toi, tu peux ignorer ce message – ton mot de passe reste inchangé.\n\nBalloon Manager' } })[l];

/* Ende der Testphase. o: { kind 'b'|'a', left, cur, pm:{pro,full} Monatspreise, py:{pro,full} Jahrespreise, pct, ip:{pro,full} Einführungspreise, others: [Währungen], link } */
export const trialSubject = (l, kind, left) => kind === 'b'
  ? ({ de: 'Balloon Manager – noch ' + left + (left === 1 ? ' Tag' : ' Tage') + ' alles frei', en: 'Balloon Manager – ' + left + (left === 1 ? ' day' : ' days') + ' of full access left', fr: 'Balloon Manager – encore ' + left + (left === 1 ? ' jour' : ' jours') + ' d’accès complet' })[l]
  : ({ de: 'Balloon Manager – deine Testphase ist vorbei', en: 'Balloon Manager – your trial has ended', fr: 'Balloon Manager – ta période d’essai est terminée' })[l];
export function trialBody(u, l, o) {
  const N = p => planName(p, l), F = p => PLAN_CFG[p].feat[l] || PLAN_CFG[p].feat.de, fp = (p, per) => o.cur + ' ' + (per === 'm' ? o.pm[p] : o.py[p]);
  const T = { de: { b: 'deine 30 Tage mit allem (' + N('full') + ') enden in ' + days(o.left, l) + '. Danach bleibt «' + N('std') + '» kostenlos – oder du wählst ein Paket.', a: 'deine Testphase ist vorbei. Dein Konto läuft jetzt kostenlos mit «' + N('std') + '» weiter – deine Daten und Fahrten bleiben.', free: ' – kostenlos: ', mo: ' im Monat oder ', yr: ' im Jahr: dazu ',
      intro: 'Willkommensrabatt: Wählst du jetzt ein Jahr, kostet das erste Jahr ' + o.pct + ' % weniger – ', inst: ' statt ', also: ' (Preise auch in ', and: ' und ', after: '). Danach verlängerst du zum vollen Preis; nichts wird automatisch abgebucht.' },
    en: { b: 'your 30 days with everything (' + N('full') + ') end in ' + days(o.left, l) + '. After that «' + N('std') + '» stays free – or you choose a package.', a: 'your trial has ended. Your account now continues free of charge with «' + N('std') + '» – your data and flights are kept.', free: ' – free: ', mo: ' per month or ', yr: ' per year: adds ',
      intro: 'Welcome discount: if you choose a year now, the first year costs ' + o.pct + ' % less – ', inst: ' instead of ', also: ' (prices also in ', and: ' and ', after: '). After that you renew at the full price; nothing is charged automatically.' },
    fr: { b: 'tes 30 jours avec tout (' + N('full') + ') se terminent dans ' + days(o.left, l) + '. Ensuite «' + N('std') + '» reste gratuit – ou tu choisis un forfait.', a: 'ta période d’essai est terminée. Ton compte continue gratuitement avec «' + N('std') + '» – tes données et tes vols sont conservés.', free: ' – gratuit : ', mo: ' par mois ou ', yr: ' par an : en plus ',
      intro: 'Remise de bienvenue : si tu choisis un an maintenant, la première année coûte ' + o.pct + ' % de moins – ', inst: ' au lieu de ', also: ' (prix aussi en ', and: ' et ', after: '). Ensuite tu renouvelles au prix normal ; rien n’est débité automatiquement.' } }[l];
  return hi(u, l) + '\n\n' + T[o.kind === 'b' ? 'b' : 'a'] + '\n\n' +
    '· ' + N('std') + T.free + F('std').join(', ') + '\n' +
    '· ' + N('pro') + ' – ' + fp('pro', 'm') + T.mo + fp('pro', 'y') + T.yr + F('pro').slice(1).join(', ') + '\n' +
    '· ' + N('full') + ' – ' + fp('full', 'm') + T.mo + fp('full', 'y') + T.yr + F('full').slice(1).join(', ') + '\n\n' +
    (o.pct > 0 ? T.intro + N('pro') + ' ' + o.cur + ' ' + o.ip.pro + T.inst + o.py.pro + ', ' + N('full') + ' ' + o.cur + ' ' + o.ip.full + T.inst + o.py.full + T.also + o.others.join(T.and) + T.after + '\n\n' : '') +
    o.link + '\n\n' + BYE[l];
}

/* Zahlungsaufforderung vor Ablauf. o: { plan, per 'm'|'y', left, until, cur, amt, intro, grace, link } */
export function renewMail(u, l, o) {
  const P = planName(o.plan, l), S = planName('std', l), bis = dateIn(o.until, l), m = o.per === 'm';
  return ({
    de: { subject: 'Balloon Manager – bitte «' + P + '» verlängern (läuft am ' + bis + ' ab)', text: hi(u, l) + '\n\ndein Paket «' + P + '» (' + (m ? 'Monat' : 'Jahr') + ') läuft in ' + days(o.left, l) + ' ab, am ' + bis + '. Es verlängert sich nicht von selbst – es wird nichts abgebucht.\n\n' +
      'Weiterfahren: ' + o.cur + ' ' + o.amt + ' für ' + (m ? 'einen weiteren Monat' : 'ein weiteres Jahr') + ', bezahlt mit PayPal' + (o.cur === 'CHF' ? ' oder Twint' : '') + ' (andere Währung beim Bezahlen wählbar).' + (o.intro ? ' Der Willkommensrabatt galt nur für das erste Jahr – die Verlängerung kostet den vollen Preis.' : '') + ' Die neue Laufzeit schliesst nahtlos an:\n\n' + o.link + '\n\n' +
      'Ohne Verlängerung hast du noch ' + o.grace + ' Tage Zeit, danach fällt dein Konto auf «' + S + '» zurück (Region, Tragkraft, Nachrechnen). Deine Daten und Fahrten bleiben.\n\n' + BYE.de },
    en: { subject: 'Balloon Manager – please renew «' + P + '» (expires on ' + bis + ')', text: hi(u, l) + '\n\nyour package «' + P + '» (' + (m ? 'monthly' : 'yearly') + ') expires in ' + days(o.left, l) + ', on ' + bis + '. It does not renew by itself – nothing is charged.\n\n' +
      'To continue: ' + o.cur + ' ' + o.amt + ' for ' + (m ? 'another month' : 'another year') + ', paid with PayPal' + (o.cur === 'CHF' ? ' or Twint' : '') + ' (another currency can be chosen when paying).' + (o.intro ? ' The welcome discount applied to the first year only – the renewal costs the full price.' : '') + ' The new period follows on seamlessly:\n\n' + o.link + '\n\n' +
      'Without renewal you have ' + o.grace + ' more days, then your account falls back to «' + S + '» (Region, Lift, Recalculate). Your data and flights are kept.\n\n' + BYE.en },
    fr: { subject: 'Balloon Manager – merci de renouveler «' + P + '» (expire le ' + bis + ')', text: hi(u, l) + '\n\nton forfait «' + P + '» (' + (m ? 'mensuel' : 'annuel') + ') expire dans ' + days(o.left, l) + ', le ' + bis + '. Il ne se renouvelle pas tout seul – rien n’est débité.\n\n' +
      'Pour continuer : ' + o.cur + ' ' + o.amt + ' pour ' + (m ? 'un mois de plus' : 'une année de plus') + ', payé avec PayPal' + (o.cur === 'CHF' ? ' ou Twint' : '') + ' (autre devise possible au paiement).' + (o.intro ? ' La remise de bienvenue ne valait que pour la première année – le renouvellement est au prix normal.' : '') + ' La nouvelle période s’enchaîne sans interruption :\n\n' + o.link + '\n\n' +
      'Sans renouvellement, il te reste ' + o.grace + ' jours, puis ton compte revient à «' + S + '» (Région, Force ascensionnelle, Recalcul). Tes données et tes vols sont conservés.\n\n' + BYE.fr } })[l];
}

export function subFailMail(u, l, plan) { const P = planName(plan, l), S = planName('std', l); return ({
  de: { subject: 'Balloon Manager – Abbuchung für dein Abo ist fehlgeschlagen', text: hi(u, l) + '\n\nPayPal konnte den Betrag für dein Abo «' + P + '» nicht abbuchen. PayPal versucht es in den nächsten Tagen noch einmal. Bitte prüfe in deinem PayPal-Konto die Zahlungsquelle.\n\nKlappt die Abbuchung nicht, endet das Abo und dein Konto fällt nach Ablauf der bezahlten Zeit auf «' + S + '» zurück. Deine Daten und Fahrten bleiben.\n\n' + BYE.de },
  en: { subject: 'Balloon Manager – the payment for your subscription failed', text: hi(u, l) + '\n\nPayPal could not collect the amount for your subscription «' + P + '». PayPal will try again over the next few days. Please check the payment source in your PayPal account.\n\nIf the payment does not go through, the subscription ends and your account falls back to «' + S + '» once the paid period is over. Your data and flights are kept.\n\n' + BYE.en },
  fr: { subject: 'Balloon Manager – le prélèvement de ton abonnement a échoué', text: hi(u, l) + '\n\nPayPal n’a pas pu prélever le montant de ton abonnement «' + P + '». PayPal réessaiera dans les prochains jours. Merci de vérifier le moyen de paiement dans ton compte PayPal.\n\nSi le prélèvement échoue, l’abonnement prend fin et ton compte revient à «' + S + '» à la fin de la période payée. Tes données et tes vols sont conservés.\n\n' + BYE.fr } })[l] }

/* Ersatz-Mail für eine Mitteilung «Pilot ist gestartet» (lib/track.js), wenn kein Gerät die Mitteilung annimmt. title kommt bereits in der Sprache des Empfängers. */
export const followMail = (l, title, link) => ({ subject: 'Balloon Manager – ' + title, text: title + '.\n\n' + link + '\n\n' + ({ de: 'Diese Nachricht kommt, weil du diesen Piloten in «Fahrt verfolgen» als Favoriten markiert hast.', en: 'You receive this message because you marked this pilot as a favourite in «Follow a flight».', fr: 'Tu reçois ce message parce que tu as marqué ce pilote comme favori dans « Suivre un vol ».' })[l] });
