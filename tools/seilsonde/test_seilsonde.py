"""Test der Seilsonden-Firmware am Rechner: Core2-Hardware wird nachgebildet, die erzeugte CSV-Datei
wird anschliessend vom Auswertungsmodul (sonde.js) eingelesen.  Aufruf:  python3 test_seilsonde.py"""
import os, sys, time, types, tempfile, subprocess, json
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
import sonde_core as C
fails = 0
def ok(c, m):
    global fails
    print(('ok   ' if c else 'FAIL ') + m)
    fails += (not c)

def nmea(body):
    x = 0
    for ch in body: x ^= ord(ch)
    return '$%s*%02X\r\n' % (body, x)
def gga(hms, lat, lon, alt, fix=1, sat=9):
    la = '%02d%07.4f' % (int(abs(lat)), (abs(lat) % 1) * 60); lo = '%03d%07.4f' % (int(abs(lon)), (abs(lon) % 1) * 60)
    return nmea('GNGGA,%s,%s,%s,%s,%s,%d,%d,1.0,%.1f,M,47.0,M,,' % (hms, la, 'N' if lat >= 0 else 'S', lo, 'E' if lon >= 0 else 'W', fix, sat, alt))
def rmc(hms, ddmmyy): return nmea('GNRMC,%s,A,4657.0000,N,00737.0000,E,0.1,10.0,%s,,,A' % (hms, ddmmyy))

# --- reiner Rechenteil
ok(C.nmea_ok(rmc('090000.00', '121226')) and not C.nmea_ok('$GNRMC,1,2*00'), 'NMEA-Prüfsumme')
t = C.parse_rmc(rmc('090000.00', '121226'))
ok(t == 1797066000.0, 'UTC-Zeit 12.12.2026 09:00 -> %s' % t)
ok(C.file_stamp(t) == '20261212_090000', 'Dateiname %s' % C.file_stamp(t))
g = C.parse_gga(gga('090000.00', 46.95, 7.62, 1234.5))
ok(abs(g['lat'] - 46.95) < 1e-6 and abs(g['lon'] - 7.62) < 1e-6 and g['alt'] == 1234.5 and g['sat'] == 9, 'GGA: Position und Höhe')
ok(C.parse_gga(gga('090000.00', 46.95, 7.62, 0, fix=0))['fix'] == 0, 'GGA ohne Fix erkannt')
ok(C.csv_row(1797066000, {'fix': 0, 'sat': 3}, 950.123, 5.5, 80.0) == '1797066000,,,,3,950.12,5.50,80.0\n', 'Zeile ohne Fix: Position leer')

# --- Firmware mit nachgebildeter Hardware
now_ms = [0]
time.ticks_ms = lambda: now_ms[0]
time.ticks_diff = lambda a, b: a - b
time.ticks_add = lambda a, b: a + b
def sleep_ms(ms): now_ms[0] += ms
time.sleep_ms = sleep_ms
class Lcd:
    shown = []
    @staticmethod
    def fillScreen(c): Lcd.shown = []
    setTextColor = staticmethod(lambda *a: None); setFont = staticmethod(lambda *a: None)
    @staticmethod
    def drawString(s, x, y): Lcd.shown.append(s)
M5 = types.ModuleType('M5'); M5.begin = lambda: None; M5.update = lambda: None; M5.Lcd = Lcd
M5.Widgets = types.SimpleNamespace(setBrightness=lambda b: None, FONTS=types.SimpleNamespace(DejaVu18=0))
M5.Lcd = Lcd
sys.modules['M5'] = M5
hw = types.ModuleType('hardware'); hw.I2C = lambda *a, **k: None; hw.Pin = lambda *a, **k: None; sys.modules['hardware'] = hw
class Env:
    def __init__(self, **k): self.k = 0
    def read_pressure(self): self.k += 1; return 950.0 - self.k * 0.1
    def read_temperature(self): return 6.0 - self.k * 0.01
    def read_humidity(self): return 90.0
un = types.ModuleType('unit'); un.ENVUnit = Env; sys.modules['unit'] = un
class Uart:
    def __init__(self, *a, **k): self.n = 0
    def read(self):
        s = 90000 + self.n // 50   # alle 50 Aufrufe (~1 s) neue Sätze
        out = b''
        if self.n % 50 == 0:
            k = self.n // 50
            hms = '09%02d%02d.00' % (k // 60, k % 60)
            out = (rmc(hms, '121226') + gga(hms, 46.95 + k * 1e-4, 7.62 + k * 2e-4, 600 + k * 3.0)).encode()
        self.n += 1
        return out
mc = types.ModuleType('machine'); mc.UART = Uart; mc.SDCard = lambda **k: None; sys.modules['machine'] = mc

tmp = tempfile.mkdtemp()
ns = {'SONDE_TEST': True, '__name__': 'sondemain'}
exec(compile(open(os.path.join(here, 'main.py')).read(), 'main.py', 'exec'), ns)
ns['LOG_DIR'] = tmp; ns['mount_sd'] = lambda: True
ns['run'](max_loops=20)
files = os.listdir(tmp)
ok(len(files) == 1 and files[0] == 'sonde_20261212_090001.csv' or (len(files) == 1 and files[0].startswith('sonde_20261212_0900')), 'eine Datei pro Start: %s' % files)
lines = open(os.path.join(tmp, files[0])).read().splitlines()
ok(lines[0] == 'ts,lat,lon,alt,sat,p,t,rh' and len(lines) >= 15, 'Kopfzeile und %d Datenzeilen' % (len(lines) - 1))
c = lines[-1].split(',')
ok(float(c[3]) > 600 and abs(float(c[1]) - 46.95) < 0.01 and float(c[5]) < 950, 'letzte Zeile: Höhe %s m, p %s hPa' % (c[3], c[5]))
ok(any('Sat 9' in s for s in Lcd.shown) and any('hPa' in s for s in Lcd.shown), 'Anzeige zeigt Sat und Druck')

# --- Gegenprobe: das Auswertungsmodul liest die Datei
js = "const S=require('../../sonde.js');const t=require('fs').readFileSync(process.argv[1],'utf8');const r=S.parseCsv(t);console.log(JSON.stringify({n:r.length,gps:r.filter(x=>x.gps).length,z:r[r.length-1].z,p:r[0].p}))"
o = subprocess.run(['node', '-e', js, os.path.join(tmp, files[0])], capture_output=True, text=True, cwd=here)
res = json.loads(o.stdout) if o.returncode == 0 else {}
ok(res.get('n', 0) >= 15 and res.get('gps', 0) >= 14, 'sonde.js liest die Firmware-Datei (%s)' % o.stdout.strip())
print('%d FEHLER' % fails if fails else 'alle Firmware-Tests bestanden')
sys.exit(1 if fails else 0)
