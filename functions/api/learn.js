import { J, DB } from '../../lib/auth.js';
/* Strasi-Lernmodell: Korrektur des Modellwinds aus allen nachgerechneten Fahrten (wöchentlich neu berechnet, liegt unter cfg:learn).
   Enthält nur zusammengefasste Zahlen, keine Angaben zu einzelnen Nutzern oder Fahrten. */
export async function onRequestGet({ env }) { return J({ learn: (await DB(env).get('cfg:learn', { type: 'json' }).catch(() => null)) || null }) }
