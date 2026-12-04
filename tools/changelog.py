#!/usr/bin/env python3
"""Erzeugt changelog.json aus der Git-Historie (ohne Bot-Commits). Aufruf im Repo: python3 tools/changelog.py"""
import json, os, re, subprocess
SEP = '\x1e'
raw = subprocess.run(['git', 'log', '--date=format-local:%Y-%m-%dT%H:%M', '--format=%ad\x1f%an\x1f%s\x1f%b' + SEP],
                     capture_output=True, text=True, check=True, env=dict(os.environ, TZ='Europe/Zurich')).stdout
out = []
for rec in raw.split(SEP):
    rec = rec.strip('\n')
    if not rec:
        continue
    t, a, s, b = (rec.split('\x1f') + ['', '', '', ''])[:4]
    if a.endswith('-Bot') or s in ('Initial commit',) or s.startswith('Merge '):
        continue
    body = '\n'.join(l for l in b.splitlines() if l.strip() and not re.match(r'(Co-Authored-By|Claude-Session|Signed-off-by):', l))
    m = re.match(r'v(\d+\.\d+\.\d+):\s*(.*)', s)
    out.append({'t': t, 'v': m.group(1) if m else '', 'm': m.group(2) if m else s, 'b': body})
json.dump(out, open('changelog.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'Einträge')
