"""Strasi-Eichung am Archiv – Versuch (David 27.12.2026: «genauer als alle anderen Modelle, für die nächsten 3–5 Tage»).
Prognosen jedes Modells mit festem Vorlauf 1–5 Tage (Open-Meteo Previous Runs API, seit 2024) gegen Stundenmessungen von MeteoSchweiz (OGD SMN) und
Flugplätzen (METAR-Archiv Iowa Environmental Mesonet). Gelernt wird auf den älteren Tagen, geprüft auf den letzten TEST Tagen (Lücke 6 Tage) –
und zusätzlich an Stationen, die beim Lernen fehlten (wie ein Startplatz ohne Station). Protokoll öffentlich: nur Modellnamen und Zahlen, nie Adressen mit Schlüssel."""
import os, sys, json, time, io, csv, math, datetime as dt
import numpy as np, requests
KEY = os.environ.get('OM_KEY', ''); BASE = ('https://customer-previous-runs-api.open-meteo.com' if KEY else 'https://previous-runs-api.open-meteo.com') + '/v1/forecast'
DAYS = int(os.environ.get('DAYS', '200')); TEST = int(os.environ.get('TEST', '45')); NCH = int(os.environ.get('NCH', '45')); NEU = int(os.environ.get('NEU', '40')); LEADS = [1, 2, 3, 4, 5]
CAND = ['meteoswiss_icon_ch1', 'meteoswiss_icon_ch2', 'icon_d2', 'icon_eu', 'icon_global', 'ecmwf_ifs', 'ecmwf_ifs025', 'ecmwf_aifs025_single', 'gfs_global', 'gfs_graphcast025', 'meteofrance_arpege_europe', 'meteofrance_arome_france', 'meteofrance_arome_france_hd', 'ukmo_global_deterministic_10km', 'ukmo_uk_deterministic_2km', 'gem_global', 'knmi_harmonie_arome_europe', 'dmi_harmonie_arome_europe', 'italia_meteo_arpae_icon_2i', 'geosphere_arome_austria', 'metno_nordic']
end = dt.date.today() - dt.timedelta(days=2); start = end - dt.timedelta(days=DAYS); S = requests.Session(); weight = [0.0]
def om(params, nvar, nloc):
    if KEY: params['apikey'] = KEY
    why = 'keine Antwort'
    for k in range(3):
        try:
            r = S.get(BASE, params=params, timeout=180)
            if r.status_code == 200: weight[0] += max(1, nvar / 10) * max(1, ((end - start).days + 1) / 14) * nloc if 'start_date' in params else nvar / 10 * nloc; return r.json()
            if r.status_code == 400: return {'fehler': str(r.json().get('reason', ''))[:120]}
            if r.status_code == 429: time.sleep(65); continue
            why = 'HTTP %d %s' % (r.status_code, (r.text or '')[:160].replace(KEY or '\0', '…').replace('\n', ' '))
            if r.status_code in (401, 402, 403, 404): break
        except Exception as e: why = type(e).__name__
        time.sleep(5 * (k + 1))
    return {'fehler': why}
def get(url, **k):
    for i in range(4):
        try:
            r = S.get(url, timeout=120, **k)
            if r.status_code == 200: return r
            if r.status_code == 404: return None
        except Exception: pass
        time.sleep(6 * (i + 1))
    return None
# ---- Modelle, die es im Archiv gibt (Ort Bern) ----
D0, D1 = start.isoformat(), end.isoformat(); T0 = dt.datetime.combine(start, dt.time(), dt.timezone.utc); NH = ((end - start).days + 1) * 24; have = {}
for m in CAND:
    j = om({'latitude': 46.99, 'longitude': 7.46, 'models': m, 'hourly': ','.join('wind_speed_10m_previous_day%d' % l for l in LEADS), 'start_date': D0, 'end_date': D1, 'timezone': 'GMT', 'wind_speed_unit': 'kmh'}, 5, 1)
    if 'fehler' in j:
        print('Modell', m, '–', j['fehler'])
        if 'HTTP 4' in j['fehler'] or 'Error' in j['fehler'] or 'keine' in j['fehler']: print('Archiv nicht zugänglich – Abbruch'); sys.exit(1)
        continue
    c = [round(np.mean([v is not None for v in j['hourly']['wind_speed_10m_previous_day%d' % l]]) * 100) for l in LEADS]; print('Modell', m, 'Abdeckung % Tag 1–5:', c, 'Gitterhöhe', j.get('elevation'))
    if max(c) >= 60: have[m] = c
MOD = list(have); print(len(MOD), 'Modelle nutzbar')
if os.environ.get('NUR') == 'modelle': sys.exit(0)
# ---- Messungen ----
def smn_list():
    b = get('https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/ogd-smn_meta_stations.csv').content.decode('cp1252'); return list(csv.DictReader(io.StringIO(b), delimiter=';'))
def series(): return {k: np.full(NH, np.nan) for k in ('w', 'g', 'p', 't', 'td', 'dir')}
def put(o, k, t, v):
    i = int((t - T0).total_seconds() // 3600)
    if 0 <= i < NH: o[k][i] = v
def smn(ab):
    o = series(); n = 0
    for part in ('historical_2020-2029', 'recent'):
        r = get('https://data.geo.admin.ch/ch.meteoschweiz.ogd-smn/%s/ogd-smn_%s_h_%s.csv' % (ab.lower(), ab.lower(), part))
        if not r: continue
        for x in csv.DictReader(io.StringIO(r.content.decode('cp1252')), delimiter=';'):
            try: t = dt.datetime.strptime(x['reference_timestamp'], '%d.%m.%Y %H:%M').replace(tzinfo=dt.timezone.utc)
            except Exception: continue
            if t < T0: continue
            for c, k in (('fu3010h0', 'w'), ('fu3010h1', 'g'), ('rre150h0', 'p'), ('tre200h0', 't'), ('tde200h0', 'td'), ('dkl010h0', 'dir')):
                if x.get(c) not in (None, ''): put(o, k, t, float(x[c])); n += c == 'fu3010h0'
    return o if n > NH * 0.7 else None
def metar(ic):
    r = get('https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py', params={'station': ic, 'data': 'sknt,gust,tmpc,dwpc,drct', 'year1': start.year, 'month1': start.month, 'day1': start.day, 'year2': end.year, 'month2': end.month, 'day2': end.day, 'tz': 'Etc/UTC', 'format': 'onlycomma', 'latlon': 'yes', 'elev': 'yes', 'missing': 'empty', 'trace': 'empty', 'report_type': '3'}); time.sleep(1.2)
    if not r: return None
    o = series(); n = 0; la = lo = el = None; best = {}
    for x in csv.DictReader(io.StringIO(r.text)):
        try: t = dt.datetime.strptime(x['valid'], '%Y-%m-%d %H:%M').replace(tzinfo=dt.timezone.utc)
        except Exception: continue
        h = (t + dt.timedelta(minutes=30)).replace(minute=0); d = abs((t - h).total_seconds())
        if not x.get('sknt') or (h in best and best[h] <= d): continue
        best[h] = d; la, lo, el = float(x['lat']), float(x['lon']), float(x['elevation'] or 0); put(o, 'w', h, float(x['sknt']) * 1.852); n += 1
        for c, k in (('tmpc', 't'), ('dwpc', 'td'), ('drct', 'dir')):
            if x.get(c): put(o, k, h, float(x[c]))
    return (o, la, lo, el) if n > NH * 0.6 else None
ST = []; meta = [x for x in smn_list() if x.get('station_height_masl') and float(x['station_height_masl']) <= 1600]; used = set()
for cs in (3, 5):
    for x in sorted(meta, key=lambda x: x['station_abbr']):
        if len(ST) >= NCH: break
        la, lo = float(x['station_coordinates_wgs84_lat']), float(x['station_coordinates_wgs84_lon']); c = (cs, int(la * cs), int(lo * cs))
        if c in used or any(s['id'] == x['station_abbr'] for s in ST): continue
        o = smn(x['station_abbr'])
        if o: used.add(c); ST.append({'id': x['station_abbr'], 'la': la, 'lo': lo, 'el': float(x['station_height_masl']), 'o': o, 'q': 'CH'})
EU = 'LSZH LFSB EDDS EDDM EDDF EDDL EDDH EDDB EDDN EDDP LOWW LOWI LOWS LOWG LFLL LFPG LFBO LFRS LFST LFML LIMC LIPZ LIRF LIME LIPB LEMD LEBL LEZL LPPT EHAM EBBR ELLX EGLL EGCC EGPH EIDW EKCH ESSA ENGM EFHK EPWA EPKK LKPR LHBP LZIB LJLJ LDZA LROP LBSF LGAV'.split(); k0 = len(ST)
for ic in EU:
    if len(ST) - k0 >= NEU: break
    r = metar(ic)
    if r: ST.append({'id': ic, 'la': r[1], 'lo': r[2], 'el': r[3], 'o': r[0], 'q': 'EU'})
print(k0, 'Stationen MeteoSchweiz,', len(ST) - k0, 'Flugplätze')
# ---- Prognosen ----
VAR = ['wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m']; F = np.full((len(ST), len(MOD), len(LEADS), len(VAR), NH), np.nan, np.float32); EL = np.zeros((len(ST), len(MOD)))
for mi, m in enumerate(MOD):
    for a in range(0, len(ST), 10):
        P = ST[a:a + 10]; j = om({'latitude': ','.join('%.4f' % s['la'] for s in P), 'longitude': ','.join('%.4f' % s['lo'] for s in P), 'elevation': ','.join('%d' % s['el'] for s in P), 'models': m, 'hourly': ','.join('%s_previous_day%d' % (v, l) for v in VAR for l in LEADS), 'start_date': D0, 'end_date': D1, 'timezone': 'GMT', 'wind_speed_unit': 'kmh'}, 15, len(P))
        if isinstance(j, dict): j = [j]
        for k, x in enumerate(j):
            h = x.get('hourly') if isinstance(x, dict) else None
            if not h: continue
            for vi, v in enumerate(VAR):
                for li, l in enumerate(LEADS):
                    y = h.get('%s_previous_day%d' % (v, l))
                    if y: F[a + k, mi, li, vi, :len(y)] = [np.nan if q is None else q for q in y[:NH]]
print('gewichtete Abrufe rund', round(weight[0]))
np.savez_compressed('eich.npz', F=F, O=np.stack([[s['o'][k] for k in ('w', 'g', 'p', 't', 'td', 'dir')] for s in ST]).astype(np.float32), la=[s['la'] for s in ST], lo=[s['lo'] for s in ST], el=[s['el'] for s in ST], q=[s['q'] for s in ST], id=[s['id'] for s in ST], mod=MOD, t0=T0.timestamp())
