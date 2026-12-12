# Seilsonde für M5Stack Core2 (UIFlow2 / MicroPython)
# Misst Druck, Temperatur und Feuchte (ENV III am Seil, Port A) und loggt sie mit GPS-Position und -Höhe
# jede Sekunde als CSV auf die SD-Karte: /sd/SONDE/sonde_YYYYMMDD_HHMMSS.csv
# Auswertung: Datei im Balloon Manager unter Einstellungen → Seilsonde laden (nur Admin).
#
# Aufspielen: main.py UND sonde_core.py auf den Core2 kopieren, in UIFlow2 «Download» (nicht nur «Run»),
# dann startet das Programm nach jedem Einschalten von selbst.
import os
import time
import M5
from M5 import *
from hardware import I2C, Pin
from unit import *
import sonde_core as C

# ---------------- Einstellungen ----------------
ENV_SDA, ENV_SCL = 32, 33          # Port A (rot) am Core2
GPS_RX, GPS_TX = 13, 14            # GPS-Modul an der M-Bus-Leiste; gleiche Pins wie im DAST Flight Display
GPS_BAUD = 9600
SD_SLOT, SD_SCK, SD_MISO, SD_MOSI, SD_CS = 2, 18, 38, 23, 4
LOG_DIR = '/sd/SONDE'
PERIOD_MS = 1000                   # eine Zeile pro Sekunde
FLUSH_MS = 5000                    # alle 5 s auf die Karte schreiben (bei Kabelbruch/Absturz gehen höchstens 5 s verloren)
# -----------------------------------------------


class Gps:
    def __init__(self, uart):
        self.u = uart
        self.buf = b''
        self.fix = None          # letzte GGA
        self.t_unix = None       # Zeit aus der letzten RMC
        self.t_tick = 0          # ticks_ms zu dieser Zeit

    def poll(self):
        d = self.u.read()
        if d:
            self.buf += d
            if len(self.buf) > 2000:
                self.buf = self.buf[-500:]
        while b'\n' in self.buf:
            line, _, self.buf = self.buf.partition(b'\n')
            try:
                s = line.decode().strip()
            except Exception:
                continue
            if 'GGA' in s:
                g = C.parse_gga(s)
                if g:
                    self.fix = g
            elif 'RMC' in s:
                t = C.parse_rmc(s)
                if t is not None:
                    self.t_unix = t
                    self.t_tick = time.ticks_ms()

    def now(self):
        """UTC in Unix-Sekunden; zwischen zwei RMC-Sätzen mit der Systemuhr fortgeschrieben."""
        if self.t_unix is None:
            return None
        return self.t_unix + time.ticks_diff(time.ticks_ms(), self.t_tick) / 1000.0


def mount_sd():
    try:
        from machine import SDCard
        sd = SDCard(slot=SD_SLOT, sck=SD_SCK, miso=SD_MISO, mosi=SD_MOSI, cs=SD_CS, freq=10000000)
        try:
            os.mount(sd, '/sd')
        except OSError:
            pass                      # schon eingehängt
        try:
            os.mkdir(LOG_DIR)
        except OSError:
            pass
        return True
    except Exception as e:
        print('SD-Fehler:', e)
        return False


def screen(st):
    Lcd.fillScreen(0x000000)
    Lcd.setTextColor(0xFFFFFF, 0x000000)
    Lcd.setFont(Widgets.FONTS.DejaVu18)
    y = 6
    for line in st:
        Lcd.drawString(line, 6, y)
        y += 26


def run(max_loops=None):
    M5.begin()
    Widgets.setBrightness(120)
    ok_sd = mount_sd()
    i2c = I2C(0, scl=Pin(ENV_SCL), sda=Pin(ENV_SDA), freq=100000)
    env = ENVUnit(i2c=i2c, type=3)
    from machine import UART
    gps = Gps(UART(2, baudrate=GPS_BAUD, tx=GPS_TX, rx=GPS_RX))
    f = None
    name = ''
    rows = 0
    nxt = time.ticks_ms()
    last_flush = nxt
    n = 0
    while max_loops is None or n < max_loops:
        M5.update()
        gps.poll()
        if time.ticks_diff(time.ticks_ms(), nxt) >= 0:
            nxt = time.ticks_add(nxt, PERIOD_MS)
            n += 1
            ts = gps.now()
            try:
                p, t, rh = env.read_pressure(), env.read_temperature(), env.read_humidity()
            except Exception as e:
                p = t = rh = None
                print('Sensorfehler:', e)
            if ts is not None and ok_sd and p is not None:
                if f is None:                       # erste Zeile: Datei nach der GPS-Zeit benennen
                    name = '%s/sonde_%s.csv' % (LOG_DIR, C.file_stamp(ts))
                    f = open(name, 'w')
                    f.write(C.csv_header())
                f.write(C.csv_row(ts, gps.fix, p, t, rh))
                rows += 1
                if time.ticks_diff(time.ticks_ms(), last_flush) >= FLUSH_MS:
                    f.flush()
                    last_flush = time.ticks_ms()
            g = gps.fix or {}
            screen([
                'T %.1f C   RH %.0f %%' % (t, rh) if t is not None else 'Sensor fehlt!',
                'p %.1f hPa' % p if p is not None else '',
                'Hoehe %s m' % (('%.0f' % g['alt']) if g.get('alt') is not None else '--'),
                'Sat %d   %s' % (g.get('sat') or 0, 'FIX' if g.get('fix') else 'kein Fix'),
                'GPS-Zeit: ' + ('ok' if ts is not None else 'warte ...'),
                ('SD: %d Zeilen' % rows) if ok_sd else 'SD FEHLT!',
            ])
        time.sleep_ms(20)
    if f:
        f.close()


if not globals().get('SONDE_TEST'):
    while True:
        try:
            run()
        except Exception as e:           # nach jedem Fehler 3 s warten und neu starten
            print('Absturz:', e)
            time.sleep(3)
