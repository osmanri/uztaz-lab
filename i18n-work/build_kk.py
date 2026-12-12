import json, re, glob, sys
import os
W = os.path.dirname(os.path.abspath(__file__)).replace(chr(92), '/') + '/'
OUT = W + '../assets/js/kk.js'
frags = json.load(open(W + 'frags.json', encoding='utf-8'))  # [[page, ru], ...] index = idx

# corrections for kk_6 where I wrote shifted indexes: written -> actual
FIX6 = {1253: 1252, 1254: 1253, 1255: 1254, 1256: 1255, 1257: 1256,
        1269: 1268, 1270: 1269, 1274: 1273, 1275: 1274,
        1280: 1279, 1281: 1280, 1282: 1281, 1283: 1282, 1284: 1283, 1285: 1284, 1286: 1285,
        1288: 1287, 1289: 1288, 1290: 1289, 1291: 1290, 1292: 1291, 1293: 1292, 1294: 1293,
        1295: 1294, 1296: 1295, 1297: 1296, 1298: 1297, 1300: 1299, 1301: 1300, 1302: 1301,
        1303: 1302, 1304: 1303, 1305: 1304, 1306: 1305}
kk = {}
for n in range(6):
    for line in open(W + f'kk_{n}.txt', encoding='utf-8'):
        line = line.rstrip('\n')
        if not line.strip(): continue
        i, t = line.split('\t', 1)
        kk[int(i)] = t
seen1252 = 0
for line in open(W + 'kk_6.txt', encoding='utf-8'):
    line = line.rstrip('\n')
    if not line.strip(): continue
    i, t = line.split('\t', 1); i = int(i)
    if i == 1252:
        seen1252 += 1
        if seen1252 == 1: i = 1251
        else: continue
    elif i in FIX6: i = FIX6[i]
    kk[i] = t
kk[1108] = 'Курсқа немесе семинарға жазылу:'
kk[1277] = 'Атыңыз'
kk[25] = 'Тезірек дайындаңыз:'

U = {}
miss = []
for i, (page, ru) in enumerate(frags):
    t = kk.get(i)
    if t is None:
        miss.append((i, ru)); continue
    U[ru] = t
# extras (by Russian text) and cross-page apps strings
try:
    extra = json.load(open(W + 'kk_extra.json', encoding='utf-8'))
    U.update(extra)
except FileNotFoundError:
    pass
import os as _os
if _os.path.exists(W + 'kk_new.txt'):
    for _l in open(W + 'kk_new.txt', encoding='utf-8'):
        _l = _l.rstrip(chr(10))
        if chr(9) in _l and not _l.startswith('#'):
            _a, _b = _l.split(chr(9), 1); U[_a] = _b
pat = []
for line in open(W + 'kk_patterns.txt', encoding='utf-8'):
    line = line.rstrip('\n')
    if not line or line.startswith('#'): continue
    a, b = line.split('\t', 1); pat.append([a, b])
# tool dictionaries -> separate kk-app.js
A = {}
try:
    A.update(json.load(open(W + 'kk_common.json', encoding='utf-8')))
except FileNotFoundError:
    pass
units = json.load(open(W + 'apps_units.json', encoding='utf-8'))
for f in sorted(glob.glob(W + 'apps_kk_*.txt')):
    for line in open(f, encoding='utf-8'):
        line = line.rstrip(chr(10))
        if not line.strip() or chr(9) not in line: continue
        i, t = line.split(chr(9), 1)
        if i.isdigit() and int(i) < len(units): A[units[int(i)][1]] = t
import re as _re
for _f in glob.glob(W + '../app/*.html'):
    _t = open(_f, encoding='utf-8').read()
    for _m in _re.finditer('(\u00a9 Ұстаз Лаб — Образовательное веб-приложение «([^»]+)»)', _t):
        _nm = _m.group(2)
        A[_m.group(1)] = '© Ұстаз Лаб — «' + A.get(_nm, _nm) + '» білім беру веб-қосымшасы'
for _line in open(W + 'apps_direct.txt', encoding='utf-8') if __import__('os').path.exists(W + 'apps_direct.txt') else []:
    _line = _line.rstrip(chr(10))
    if chr(9) in _line and not _line.startswith('#'):
        _a, _b = _line.split(chr(9), 1); A[_a] = _b
js = 'window.UL_KK=' + json.dumps({'u': U, 're': pat}, ensure_ascii=False, separators=(',', ':')) + ';' + chr(10) + 'UL_I18N.run();' + chr(10)
open(OUT, 'w', encoding='utf-8').write(js)
jsa = 'window.UL_KK=' + json.dumps({'u': A, 're': pat}, ensure_ascii=False, separators=(',', ':')) + ';' + chr(10) + 'UL_I18N.run();' + chr(10)
open(OUT.replace('kk.js', 'kk-app.js'), 'w', encoding='utf-8').write(jsa)
print('site entries', len(U), 'app entries', len(A), 'patterns', len(pat), 'untranslated frags', len(miss))
