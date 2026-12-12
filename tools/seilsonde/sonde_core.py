# Seilsonde – reiner Rechenteil (läuft auf dem Core2 und am Rechner, ohne Hardware)
# NMEA lesen, UTC-Zeit in Unix-Sekunden umrechnen, CSV-Zeilen formatieren.

def nmea_ok(s):
    """Prüfsumme einer NMEA-Zeile ($....*HH) kontrollieren."""
    if not s or s[0] != '$' or '*' not in s:
        return False
    body, _, cs = s[1:].partition('*')
    x = 0
    for ch in body:
        x ^= ord(ch)
    try:
        return x == int(cs[:2], 16)
    except ValueError:
        return False


def _deg(v, hemi):
    if not v:
        return None
    dot = v.index('.')
    d = int(v[:dot - 2])
    m = float(v[dot - 2:])
    r = d + m / 60.0
    return -r if hemi in ('S', 'W') else r


def parse_gga(s):
    """-> dict(lat, lon, fix, sat, alt) oder None. alt = Höhe über Meer (m)."""
    if not nmea_ok(s):
        return None
    f = s.split('*')[0].split(',')
    if len(f) < 10 or not f[0].endswith('GGA'):
        return None
    try:
        fix = int(f[6] or 0)
        sat = int(f[7] or 0)
        if fix < 1:
            return {'fix': 0, 'sat': sat, 'lat': None, 'lon': None, 'alt': None}
        return {'fix': fix, 'sat': sat, 'lat': _deg(f[2], f[3]), 'lon': _deg(f[4], f[5]), 'alt': float(f[9])}
    except (ValueError, IndexError):
        return None


def days_from_civil(y, m, d):
    y -= m <= 2
    era = (y if y >= 0 else y - 399) // 400
    yoe = y - era * 400
    doy = (153 * (m + (-3 if m > 2 else 9)) + 2) // 5 + d - 1
    doe = yoe * 365 + yoe // 4 - yoe // 100 + doy
    return era * 146097 + doe - 719468


def epoch(y, mo, d, h, mi, s):
    """UTC -> Unix-Sekunden (unabhängig von der Epoche des Controllers)."""
    return days_from_civil(y, mo, d) * 86400 + h * 3600 + mi * 60 + s


def parse_rmc(s):
    """-> Unix-Sekunden (float) oder None, solange keine gültige Zeit/Datum da ist."""
    if not nmea_ok(s):
        return None
    f = s.split('*')[0].split(',')
    if len(f) < 10 or not f[0].endswith('RMC') or len(f[1]) < 6 or len(f[9]) != 6:
        return None
    try:
        t, dt = f[1], f[9]
        y = 2000 + int(dt[4:6])
        if y < 2024:
            return None
        return epoch(y, int(dt[2:4]), int(dt[0:2]), int(t[0:2]), int(t[2:4]), 0) + float(t[4:])
    except (ValueError, IndexError):
        return None


def fmt(v, n):
    return '' if v is None else ('%.' + str(n) + 'f') % v


def csv_header():
    return 'ts,lat,lon,alt,sat,p,t,rh\n'


def csv_row(ts, gps, p, t, rh):
    """gps: dict aus parse_gga oder None. Ohne Fix bleiben lat/lon/alt leer."""
    g = gps if gps and gps.get('fix') else {'lat': None, 'lon': None, 'alt': None, 'sat': (gps or {}).get('sat', 0)}
    return '%d,%s,%s,%s,%d,%.2f,%.2f,%.1f\n' % (int(ts), fmt(g['lat'], 6), fmt(g['lon'], 6), fmt(g['alt'], 1), g.get('sat') or 0, p, t, rh)


def file_stamp(ts):
    """Unix-Sekunden -> 'YYYYMMDD_HHMMSS' (UTC)."""
    t = int(ts)
    days, rem = divmod(t, 86400)
    z = days + 719468
    era = (z if z >= 0 else z - 146096) // 146097
    doe = z - era * 146097
    yoe = (doe - doe // 1460 + doe // 36524 - doe // 146096) // 365
    y = yoe + era * 400
    doy = doe - (365 * yoe + yoe // 4 - yoe // 100)
    mp = (5 * doy + 2) // 153
    d = doy - (153 * mp + 2) // 5 + 1
    m = mp + (3 if mp < 10 else -9)
    y += m <= 2
    return '%04d%02d%02d_%02d%02d%02d' % (y, m, d, rem // 3600, rem % 3600 // 60, rem % 60)
