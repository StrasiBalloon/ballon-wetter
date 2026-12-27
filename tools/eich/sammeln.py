"""Strasi-Archiv (David 27.12.2026: Ziel «das beste Wettermodell für Europa», 3–5 Tage voraus). Einmal am Tag die Prognosen vieler Modelle bis +120 h an allen
Strasi-Stationen ablegen, bei jedem Lauf die Messungen. Daraus lernt die Eichung (auswerten.py) später Gewichte und Korrekturen – die App nutzt davon noch nichts.
Modelle: globale (ECMWF IFS 9 km, ECMWF AIFS, GFS, ICON, ARPEGE, UKMO, GEM), feine regionale (ICON-CH1/CH2, ICON-D2, AROME, HARMONIE, ICON-2I) nur an Stationen in ihrem Gebiet,
dazu DWD MOSMIX (Open Data, GeoNutzV: stationsgenaue, statistisch korrigierte Vorhersage). Ablage im Cloudflare-Speicher (nicht öffentlich):
sa:f:<JJJJMMTTHH> {t0,h,ids,m:{modell:{i:[Stationsnummern], v:{w,d,g,p,sp,cl}}}} (gzip, base64), sa:o:<JJJJMMTT> Messungen des Tages. Aufbewahrung 200 Tage.
Protokoll öffentlich: nur Modellnamen und Anzahlen. Braucht CF_API_TOKEN, CF_ACCOUNT_ID, CF_KV_ID, OM_KEY."""
import os, sys, json, gzip, base64, time, math, io, zipfile, datetime as dt, urllib.parse
import xml.etree.ElementTree as ET
import requests
E = os.environ; S = requests.Session(); KVB = 'https://api.cloudflare.com/client/v4/accounts/%s/storage/kv/namespaces/%s' % (E.get('CF_ACCOUNT_ID'), E.get('CF_KV_ID')); HK = {'Authorization': 'Bearer ' + E.get('CF_API_TOKEN', '')}; KEY = E.get('OM_KEY', '')
if not (E.get('CF_API_TOKEN') and KEY): print('Zugang fehlt – kein Archiv.'); sys.exit(0)
def kget(k):
    r = S.get(KVB + '/values/' + urllib.parse.quote(k, safe=''), headers=HK, timeout=60); return r.json() if r.status_code == 200 else None
def klist(p):
    out, cur = [], ''
    while True:
        j = S.get(KVB + '/keys', headers=HK, params={'prefix': p, 'limit': 1000, 'cursor': cur}, timeout=60).json(); out += [x['name'] for x in j['result']]; cur = (j.get('result_info') or {}).get('cursor') or ''
        if not cur: return out
def kput(k, v):
    r = S.put(KVB + '/values/' + urllib.parse.quote(k, safe='') + '?expiration_ttl=%d' % (200 * 86400), headers=HK, data=json.dumps(v, separators=(',', ':')).encode(), timeout=180); r.raise_for_status()
now = dt.datetime.now(dt.timezone.utc); ST = {}
for k in klist('sw:t:'):
    t = kget(k)
    for i, s in ((t or {}).get('st') or {}).items(): ST[i] = s
print(len(ST), 'Stationen')
# ---- Messungen: der Lauf strasiwx.js hat sie eben abgelegt (st.o) ----
dk = 'sa:o:' + now.strftime('%Y%m%d'); D = kget(dk) or {}; new = 0
for i, s in ST.items():
    o = s.get('o')
    if not o or not o.get('t') or now.timestamp() * 1000 - o['t'] > 3 * 3600e3: continue
    L = D.setdefault(i, [])
    if any(x[0] == o['t'] for x in L): continue
    L.append([o['t']] + [o.get(c) for c in ('w', 'g', 'vis', 'rain', 'fog', 'low', 'sp')]); new += 1
if new: kput(dk, D)
print('Messungen abgelegt:', new)
# ---- Prognosen: einmal am Tag, sobald die 00-UTC-Läufe da sind ----
day = now.strftime('%Y%m%d'); done = [k for k in klist('sa:f:' + day)]
if (done or not 8 <= now.hour <= 20) and not E.get('SAMMELN'): print('Prognosen: heute schon abgelegt oder noch nicht fällig.'); sys.exit(0)
ids = sorted(ST); T0 = now.replace(minute=0, second=0, microsecond=0); T0 -= dt.timedelta(hours=T0.hour % 3); HR = list(range(0, 121, 3)); OUT = {}; weight = 0
BOX = {'meteoswiss_icon_ch1': (43.2, 49.5, 1.5, 16.5), 'meteoswiss_icon_ch2': (43.2, 49.5, 1.5, 16.5), 'icon_d2': (44, 57.5, -2, 19.5), 'meteofrance_arome_france_hd': (38.5, 53, -7, 14), 'knmi_harmonie_arome_europe': (40, 62, -10, 25), 'dmi_harmonie_arome_europe': (40, 65, -10, 25), 'italia_meteo_arpae_icon_2i': (34.5, 48.5, 4, 21.5), 'geosphere_arome_austria': (43, 51, 6, 21)}
MODS = ['ecmwf_ifs', 'ecmwf_aifs025_single', 'gfs_global', 'icon_eu', 'icon_global', 'meteofrance_arpege_europe', 'ukmo_global_deterministic_10km', 'gem_global'] + list(BOX); VARS = ['wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'precipitation', 'temperature_2m', 'dew_point_2m', 'cloud_cover_low']
def om(m, P):
    q = {'latitude': ','.join('%.3f' % s['la'] for s in P), 'longitude': ','.join('%.3f' % s['lo'] for s in P), 'models': m, 'hourly': ','.join(VARS), 'start_hour': T0.strftime('%Y-%m-%dT%H:00'), 'end_hour': (T0 + dt.timedelta(hours=122)).strftime('%Y-%m-%dT%H:00'), 'timezone': 'GMT', 'wind_speed_unit': 'kmh', 'apikey': KEY}
    for k in range(4):
        try:
            r = S.get('https://customer-api.open-meteo.com/v1/forecast', params=q, timeout=120)
            if r.status_code == 200: j = r.json(); return j if isinstance(j, list) else [j]
            if r.status_code == 400: return str(r.json().get('reason', ''))[:100]
        except Exception: pass
        time.sleep(8 * (k + 1))
    return 'keine Antwort'
rn = lambda v, n=0: None if v is None or not math.isfinite(v) else (round(v, n) if n else int(round(v)))
for m in MODS:
    b = BOX.get(m); I = [n for n, i in enumerate(ids) if not b or (b[0] <= ST[i]['la'] <= b[1] and b[2] <= ST[i]['lo'] <= b[3])]; R = {'i': [], 'v': {c: [] for c in ('w', 'd', 'g', 'p', 'sp', 'cl')}}; err = ''; calls = 0
    Q = [I[a:a + 60] for a in range(0, len(I), 60)]
    while Q:
        P = Q.pop(0); j = om(m, [ST[ids[n]] for n in P])
        if isinstance(j, str):
            # liegt ein Ort ausserhalb des Modellgebiets, lehnt der Dienst den ganzen Abruf ab: halbieren, einzelne Orte weglassen
            if 'No data' in j and len(P) > 1 and calls < 160: calls += 1; Q[:0] = [P[:len(P) // 2], P[len(P) // 2:]]
            elif 'No data' not in j: err = j; break
            continue
        weight += len(P)
        for n, x in zip(P, j):
            h = x.get('hourly') or {}; g = lambda c: h.get(c) or [None] * 123; w = g('wind_speed_10m')
            if sum(v is not None for v in w) < 20: continue
            at = lambda c, k: (g(c)[k] if k < len(g(c)) else None); R['i'].append(n); pr = g('precipitation')
            R['v']['w'].append([rn(at('wind_speed_10m', k), 1) for k in HR]); R['v']['d'].append([rn(at('wind_direction_10m', k)) for k in HR]); R['v']['g'].append([rn(at('wind_gusts_10m', k)) for k in HR])
            R['v']['p'].append([rn(max([v for v in pr[max(0, k - 1):k + 1] if v is not None], default=None), 1) for k in HR]); R['v']['cl'].append([rn(at('cloud_cover_low', k)) for k in HR])
            R['v']['sp'].append([rn(at('temperature_2m', k) - at('dew_point_2m', k), 1) if at('temperature_2m', k) is not None and at('dew_point_2m', k) is not None else None for k in HR]); time.sleep(0)
    if R['i']: OUT[m] = R
    print('Modell', m, len(R['i']), 'Stationen', err)
# ---- DWD MOSMIX_S: alle Stationen, nächste im Umkreis von 6 km und 150 m Höhe zählt nicht als Ersatz, sondern als eigenes «Modell» ----
try:
    r = S.get('https://opendata.dwd.de/weather/local_forecasts/mos/MOSMIX_S/all_stations/kml/MOSMIX_S_LATEST_240.kmz', timeout=300); r.raise_for_status(); z = zipfile.ZipFile(io.BytesIO(r.content)); f = z.open(z.namelist()[0]); steps = []; best = {}; tag = lambda e: e.tag.rsplit('}', 1)[-1]
    grid = {}
    for n, i in enumerate(ids): grid.setdefault((round(ST[i]['la'] * 5), round(ST[i]['lo'] * 5)), []).append(n)
    for ev, e in ET.iterparse(f):
        t = tag(e)
        if t == 'TimeStep': steps.append(dt.datetime.fromisoformat(e.text.replace('Z', '+00:00')))
        elif t == 'Placemark':
            c = next((x for x in e.iter() if tag(x) == 'coordinates'), None)
            if c is not None:
                lo, la = [float(v) for v in c.text.split(',')[:2]]; near = None
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        for n in grid.get((round(la * 5) + dy, round(lo * 5) + dx), []):
                            s = ST[ids[n]]; km = math.hypot((s['la'] - la) * 111.2, (s['lo'] - lo) * 111.2 * math.cos(math.radians(la)))
                            if km <= 6 and (near is None or km < near[0]): near = (km, n)
                if near and (near[1] not in best or best[near[1]][0] > near[0]):
                    V = {}
                    for x in e.iter():
                        if tag(x) == 'Forecast':
                            nm = next(iter(x.attrib.values()))
                            if nm in ('FF', 'DD', 'FX1', 'TTT', 'Td', 'RR1c', 'N05', 'Neff'): V[nm] = [None if q == '-' else float(q) for q in next(y for y in x if tag(y) == 'value').text.split()]
                    best[near[1]] = (near[0], V)
            e.clear()
    ix = {t: k for k, t in enumerate(steps)}; H = [ix.get(T0 + dt.timedelta(hours=k)) for k in HR]; R = {'i': [], 'v': {c: [] for c in ('w', 'd', 'g', 'p', 'sp', 'cl')}}
    for n, (km, V) in sorted(best.items()):
        g = lambda c, k: V[c][k] if k is not None and c in V and k < len(V[c]) else None; ms = lambda c, k: None if g(c, k) is None else g(c, k) * 3.6
        if sum(g('FF', k) is not None for k in H) < 20: continue
        R['i'].append(n); R['v']['w'].append([rn(ms('FF', k), 1) for k in H]); R['v']['d'].append([rn(g('DD', k)) for k in H]); R['v']['g'].append([rn(ms('FX1', k)) for k in H]); R['v']['p'].append([rn(g('RR1c', k), 1) for k in H])
        R['v']['sp'].append([rn(g('TTT', k) - g('Td', k), 1) if g('TTT', k) is not None and g('Td', k) is not None else None for k in H]); R['v']['cl'].append([rn(g('N05', k)) for k in H])
    if R['i']: OUT['dwd_mosmix'] = R
    print('Modell dwd_mosmix', len(R['i']), 'Stationen')
except Exception as e: print('MOSMIX nicht verfügbar:', type(e).__name__)
if len(OUT) < 4: print('Zu wenige Modelle – nicht abgelegt.'); sys.exit(1)
b = base64.b64encode(gzip.compress(json.dumps(OUT, separators=(',', ':')).encode(), 9)).decode(); kput('sa:f:' + T0.strftime('%Y%m%d%H'), {'t0': int(T0.timestamp() * 1000), 'h': HR, 'ids': ids, 'z': b})
print('Prognosen abgelegt:', len(OUT), 'Modelle,', round(len(b) / 1024), 'kB, rund', weight, 'gewichtete Abrufe')
