"""Auswertung zum Versuch (versuch.py): Windfehler je Modell gegen gelernte Strasi-Verfahren, nur auf Tagen, die beim Lernen fehlten."""
import os, numpy as np
from sklearn.linear_model import Ridge
from sklearn.ensemble import HistGradientBoostingRegressor as HGB
Z = np.load('eich.npz'); F, O, MOD, Q = Z['F'], Z['O'], list(Z['mod']), Z['q']; nS, nM, nL, _, NH = F.shape; TEST = int(os.environ.get('TEST', '45')); hrs = np.arange(NH); hod = hrs % 24; w = O[:, 0].copy()
# Zeitbezug der Messung (Stundenmittel: Anfang oder Ende?) aus den Daten: Verschiebung mit der besten Übereinstimmung
for q in ('CH', 'EU'):
    I = np.where(Q == q)[0]; fm = np.nanmean(F[I][:, :, 0, 0], 1); c = {}
    for d in (-1, 0, 1):
        y = np.roll(w[I], d, 1); g = np.isfinite(y) & np.isfinite(fm); c[d] = np.corrcoef(y[g], fm[g])[0, 1]
    b = max(c, key=c.get); print('Zeitbezug', q, {k: round(v, 4) for k, v in c.items()}, '→', b); w[I] = np.roll(w[I], b, 1)
te = hrs >= NH - TEST * 24; tr = hrs < NH - TEST * 24 - 6 * 24; day = (hod >= 5) & (hod <= 19)
def cls(x): return np.where(x <= 8, 0, np.where(x <= 15, 1, 2))
def score(p, y): e = p - y; return np.mean(np.abs(e)), np.sqrt(np.mean(e * e)), np.mean(e), np.mean(cls(p) == cls(y)) * 100
def feats(li, s_ix, mods):
    ws = F[s_ix][:, mods, li, 0]; d = np.radians(F[s_ix][:, mods, li, 1]); g = F[s_ix][:, mods, li, 2]; u, v = -ws * np.sin(d), -ws * np.cos(d); X = [ws.transpose(0, 2, 1), np.nanmean(ws, 1)[..., None], np.nanstd(ws, 1)[..., None], np.nanmean(u, 1)[..., None], np.nanmean(v, 1)[..., None], np.nanmean(g, 1)[..., None], np.nanmax(g, 1)[..., None]]
    n = len(s_ix); H = np.stack([np.sin(hod * np.pi / 12), np.cos(hod * np.pi / 12), hod.astype(float)], 1); X.append(np.repeat(H[None], n, 0)); return np.concatenate(X, 2)
np.seterr(all='ignore'); import warnings; warnings.filterwarnings('ignore')
for name, IS in (('Schweiz', np.where(Q == 'CH')[0]), ('Europa (Flugplätze)', np.where(Q == 'EU')[0])):
    if not len(IS): continue
    print('\n=====', name, len(IS), 'Stationen, Prüfung an den letzten', TEST, 'Tagen (05–19 UTC). MAE | RMSE | Neigung km/h | Klasse ≤8/≤15/>15 richtig %')
    for li in range(nL):
        cov = np.isfinite(F[IS][:, :, li, 0]).mean((0, 2)); mods = [m for m in range(nM) if cov[m] > 0.7]; X = feats(li, IS, mods); Y = w[IS]; ok = np.isfinite(Y) & np.isfinite(X[..., :len(mods)]).all(2); M = ok & te & day; T = ok & tr; print('--- Tag', li + 1, ':', len(mods), 'Modelle,', int(M.sum()), 'Prüffälle'); y = Y[M]; R = {}
        for k, m in enumerate(mods): R[MOD[m]] = X[..., k][M]
        R['Mittel aller Modelle'] = X[..., len(mods)][M]
        kor = np.stack([X[..., k] * (np.nansum(np.where(T, Y, 0), 1) / np.maximum(np.nansum(np.where(T, X[..., k], 0), 1), 1))[:, None] for k in range(len(mods))], 2); R['Mittel, je Station korrigiert (heute)'] = kor.mean(2)[M]
        P = np.full(Y.shape, np.nan); A = np.nan_to_num(X)
        for s in range(len(IS)):
            if T[s].sum() > 500: P[s] = Ridge(alpha=300.0).fit(A[s][T[s]], Y[s][T[s]]).predict(A[s])
        R['Strasi neu A: je Station gelernt'] = np.maximum(P[M], 0)
        geo = np.stack([Z['la'][IS], Z['lo'][IS], Z['el'][IS]], 1); XG = np.concatenate([A, np.repeat(geo[:, None], NH, 1), np.repeat(np.arange(len(IS))[:, None, None], NH, 1)], 2).astype(np.float32); rng = np.random.default_rng(1)
        def fit(mask, X_, y_):
            ix = np.argwhere(mask); ix = ix[rng.permutation(len(ix))[:260000]]; return HGB(loss='absolute_error', max_iter=350, learning_rate=0.06, max_leaf_nodes=63, min_samples_leaf=80, l2_regularization=5).fit(X_[ix[:, 0], ix[:, 1]], y_[ix[:, 0], ix[:, 1]])
        base = np.nan_to_num(P); G = fit(T, XG, Y); pg = G.predict(XG[M]); R['Strasi neu B: alle Stationen gemeinsam (Bäume)'] = np.maximum(pg, 0); R['Strasi neu A+B'] = np.maximum((P[M] + pg) / 2, 0)
        # Startplatz ohne Station: 5 Gruppen von Stationen, je Gruppe ohne sie gelernt
        fo = np.arange(len(IS)) % 5; po = np.full(Y.shape, np.nan)
        for f in range(5):
            T2 = T & (fo != f)[:, None]; g2 = fit(T2, XG[..., :-1], Y); a = M & (fo == f)[:, None]; po[a] = g2.predict(XG[..., :-1][a])
        R['Strasi neu, Ort OHNE Station'] = np.maximum(po[M], 0)
        for k, p in sorted(R.items(), key=lambda kv: score(kv[1], y)[0]): a, b, c, d = score(p, y); print('%-46s %5.2f | %5.2f | %+5.2f | %4.1f' % (k, a, b, c, d))
