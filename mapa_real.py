"""Trae un pueblo o barrio real de España y lo deja listo para el juego.
Uso: python -X utf8 mapa_real.py LAT LON RADIO_M CARPETA [AÑO]
Con AÑO (por ejemplo 1950) marca aparte lo construido después («moderno») y baja además la foto aérea de
1956 (orto1956.jpg).
Deja: mapa.json      casas (huella y plantas), calles, agua, murallas, verde y lugares con nombre
       relieve.json  alturas en rejilla de 5 m (ver SKILL.md para el formato)
       orto.jpg      foto aérea, SOLO para comprobar y medir
       control.png   todo superpuesto: mirarlo siempre antes de seguir
       citas.txt     textos de licencia para los créditos
Mundo: x = metros al este, z = metros al sur, origen en LAT,LON. Metros reales, norte de la cuadrícula
UTM.
Necesita: numpy, scipy, Pillow y curl."""
import sys, os, re, json, math, gzip, base64, subprocess
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from scipy import ndimage as nd
from PIL import Image, ImageDraw
if len(sys.argv) < 5 or sys.argv[1] in ('-h', '--help'):
    print(__doc__); sys.exit(0 if len(sys.argv) > 1 and sys.argv[1] in ('-h', '--help') else 2)
LAT, LON, R = map(float, sys.argv[1:4]); D = sys.argv[4]; AÑO = int(sys.argv[5]) if len(sys.argv) > 5 else 0; os.makedirs(D, exist_ok=True)
ZONA = int((LON + 180) // 6) + 1; SRS = 25800 + ZONA
def utm(la, lo):
    a = 6378137; f = 1 / 298.257222101; e = f * (2 - f); ep = e / (1 - e); p = np.radians(la); l = np.radians(lo - (ZONA * 6 - 183))
    N = a / np.sqrt(1 - e * np.sin(p) ** 2); T = np.tan(p) ** 2; C = ep * np.cos(p) ** 2; A = l * np.cos(p)
    M = a * ((1 - e / 4 - 3 * e * e / 64 - 5 * e ** 3 / 256) * p - (3 * e / 8 + 3 * e * e / 32 + 45 * e ** 3 / 1024) * np.sin(2 * p) + (15 * e * e / 256 + 45 * e ** 3 / 1024) * np.sin(4 * p) - 35 * e ** 3 / 3072 * np.sin(6 * p))
    return 500000 + .9996 * N * (A + (1 - T + C) * A ** 3 / 6), .9996 * (M + N * np.tan(p) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24))
X0, Y0 = map(float, utm(LAT, LON))
def geo(x, z): # del mundo a latitud y longitud, por aproximaciones
    la = LAT - z / 111100; lo = LON + x / (111320 * math.cos(math.radians(LAT)))
    for _ in range(4):
        u, v = utm(la, lo); la = la + (Y0 - z - v) / 111100; lo = lo + (X0 + x - u) / (111320 * math.cos(math.radians(LAT)))
    return la, lo
def baja(url, f, datos=None, opcional=False):
    if os.path.exists(f) and os.path.getsize(f) > 400: return f
    c = ['curl', '-sSL', '-m', '50', '-A', 'mapa-juego/1.0', '-o', f, url]
    if datos: c += ['--data-urlencode', 'data=' + datos]
    r = subprocess.run(c, capture_output=True, text=True)
    if r.returncode or not os.path.exists(f):
        if opcional: print('aviso: no baja', os.path.basename(f)); return None
        sys.exit(f'No baja {os.path.basename(f)}: {r.stderr[:200]}')
    return f
r2 = lambda v: round(float(v), 2)
# --- casas: Catastro, por cuadros porque el servicio limita la superficie de cada consulta
casas = {}; año = {}; n = max(1, math.ceil(2 * R / 260)); c = 2 * R / n
def cuadro(k): # baja los cuadros de tres en tres; los repetidos ya están en la carpeta
    i, j, tipo = k; a, b = X0 - R + i * c, Y0 - R + j * c
    return baja(f'https://ovc.catastro.meh.es/INSPIRE/wfsBU.aspx?service=wfs&version=2&request=getfeature&Typenames=BU.{tipo}&SRSname=EPSG::{SRS}&bbox={a:.0f},{b:.0f},{a + c:.0f},{b + c:.0f}', f'{D}/{tipo}_{i}_{j}.gml', opcional=True)
K = [(i, j, t) for t in (['BUILDINGPART', 'BUILDING'] if AÑO else ['BUILDINGPART']) for i in range(n) for j in range(n)]
with ThreadPoolExecutor(3) as ex: F = dict(zip(K, ex.map(cuadro, K)))
FALTAN = sum(v is None for v in F.values())
if FALTAN: print('aviso: faltan', FALTAN, 'cuadros del Catastro; repetir la misma orden para completarlos')
for i in range(n):
    for j in range(n):
        f = F[i, j, 'BUILDINGPART']
        if AÑO:
            g = F[i, j, 'BUILDING']
            for t in (open(g, encoding='latin1').read().split('<bu-ext2d:Building ')[1:] if g else []):
                k = re.search(r'gml:id="([^"]+)"', t); y = re.search(r'beginning>(\d{4})', t)
                if k and y: año[k.group(1)] = int(y.group(1))
        for t in (open(f, encoding='latin1').read().split('<bu-ext2d:BuildingPart ')[1:] if f else []):
            k = re.search(r'gml:id="([^"]+)"', t).group(1); m = re.search(r'<gml:posList[^>]*>([^<]*)', t); h = re.search(r'numberOfFloorsAboveGround>(\d+)', t)
            if not m: continue
            v = list(map(float, m.group(1).split())); q = [[r2(v[s] - X0), r2(Y0 - v[s + 1])] for s in range(0, len(v) - 2, 2)]
            casas[k] = {'plantas': int(h.group(1)) if h else 1, 'p': q}
            y = año.get(k.split('_part')[0])
            if y: casas[k]['año'] = y
            if AÑO and y and y > AÑO: casas[k]['moderno'] = 1
# --- calles y lo demás: OpenStreetMap
s, o = geo(-R, R); no, e = geo(R, -R)
q = f'[out:json][timeout:80];(way({s:.6f},{o:.6f},{no:.6f},{e:.6f});node[name]({s:.6f},{o:.6f},{no:.6f},{e:.6f}););out geom;'
d = json.load(open(baja('https://overpass-api.de/api/interpreter', D + '/osm.json', q), encoding='utf8'))
M = {'casas': list(casas.values()), 'calles': [], 'agua': [], 'murallas': [], 'verde': [], 'singulares': [], 'lugares': []}
def mun(la, lo): u, v = utm(la, lo); return [r2(u - X0), r2(Y0 - v)]
for w in d['elements']:
    t = w.get('tags', {})
    if w['type'] == 'node': M['lugares'].append({'n': t.get('name', ''), 'p': mun(w['lat'], w['lon'])}); continue
    if not w.get('geometry'): continue
    g = {'n': t.get('name', ''), 'p': [mun(a['lat'], a['lon']) for a in w['geometry']]}
    if 'highway' in t: M['calles'].append({**g, 't': t['highway']})
    elif t.get('natural') == 'water' or 'waterway' in t: M['agua'].append(g)
    elif t.get('barrier') in ('wall', 'city_wall', 'retaining_wall'): M['murallas'].append(g)
    elif 'historic' in t or t.get('amenity') == 'place_of_worship' or t.get('building') in ('church', 'castle', 'chapel', 'cathedral'): M['singulares'].append(g)
    elif t.get('landuse') in ('forest', 'grass', 'orchard', 'meadow', 'farmland') or t.get('natural') in ('wood', 'scrub') or t.get('leisure') in ('park', 'garden'): M['verde'].append({**g, 't': t.get('landuse') or t.get('natural') or t.get('leisure')})
if not M['casas']: # sin Catastro (caído, Navarra, País Vasco o fuera de España): casas de OpenStreetMap
    print('aviso: casas de OpenStreetMap, no del Catastro')
    for w in d['elements']:
        t = w.get('tags', {})
        if w['type'] == 'way' and 'building' in t and w.get('geometry'):
            try: pl = max(1, int(float(t.get('building:levels', 2))))
            except ValueError: pl = 2
            M['casas'].append({'plantas': pl, 'p': [mun(a['lat'], a['lon']) for a in w['geometry']][:-1]})
json.dump({'lat': LAT, 'lon': LON, 'radio': R, **M}, open(D + '/mapa.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
# --- relieve: MDT05 del IGN, rejilla de 5 m
Q = 5; W = int(2 * R / Q) + 1; x = -R + np.arange(W) * Q; X, Z = np.meshgrid(x, x); la, lo = geo(X, Z); mg = .0006
a0, a1, o0, o1 = la.min() - mg, la.max() + mg, lo.min() - mg, lo.max() + mg
f = baja(f'https://servicios.idee.es/wcs-inspire/mdt?SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCoverage&COVERAGEID=Elevacion4258_5&SUBSET=Lat({a0:.6f},{a1:.6f})&SUBSET=Long({o0:.6f},{o1:.6f})&FORMAT=image/tiff', D + '/mdt.tif')
H = np.array(Image.open(f)).astype(float); H[H < -50] = 0; h, w = H.shape
A = nd.map_coordinates(H, [(a1 - la) / (a1 - a0) * h - .5, (lo - o0) / (o1 - o0) * w - .5], order=1, mode='nearest')
REF = float(A[W // 2, W // 2]); A = nd.gaussian_filter(A, 1.2) - REF
I = np.round(A * 50).astype(np.int16); by = np.diff(I, axis=1, prepend=np.int16(0)).astype('<i2').ravel().view(np.uint8).reshape(-1, 2).T.tobytes()
json.dump({'x0': -R, 'z0': -R, 'q': Q, 'w': W, 'h': W, 'e': .02, 'cota': REF, 'd': base64.b64encode(gzip.compress(by, 9)).decode()}, open(D + '/relieve.json', 'w'))
# --- foto aérea y estampa de control
P = 1600; f = baja(f'https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=OI.OrthoimageCoverage&STYLES=&CRS=EPSG:{SRS}&FORMAT=image/jpeg&WIDTH={P}&HEIGHT={P}&BBOX={X0 - R:.1f},{Y0 - R:.1f},{X0 + R:.1f},{Y0 + R:.1f}', D + '/orto.jpg')
im = Image.open(f).convert('RGB').resize((P, P)); dr = ImageDraw.Draw(im); px = lambda L: [((a + R) / 2 / R * P, (b + R) / 2 / R * P) for a, b in L]
for v in M['casas']: dr.line(px(v['p'] + v['p'][:1]), fill=(150, 150, 160) if 'moderno' in v else [(255, 235, 60), (255, 150, 40), (255, 70, 60), (255, 70, 220)][min(3, max(0, v['plantas'] - 1))], width=2)
for k, co in (('calles', (60, 220, 255)), ('murallas', (255, 255, 255)), ('agua', (40, 90, 255)), ('singulares', (120, 255, 120))):
    for v in M[k]:
        if len(v['p']) > 1: dr.line(px(v['p']), fill=co, width=2)
im.save(D + '/control.png')
if AÑO: baja(f'https://www.ign.es/wms/pnoa-historico?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=AMS_1956-1957&STYLES=&CRS=EPSG:{SRS}&FORMAT=image/jpeg&WIDTH={P}&HEIGHT={P}&BBOX={X0 - R:.1f},{Y0 - R:.1f},{X0 + R:.1f},{Y0 + R:.1f}', D + '/orto1956.jpg', opcional=True)
open(D + '/citas.txt', 'w', encoding='utf8').write('Calles y lugares: © colaboradores de OpenStreetMap, ODbL 1.0 (openstreetmap.org/copyright), modificado. La base derivada (mapa.json) se ofrece con la misma licencia.\nHuellas y plantas de los edificios: Dirección General del Catastro, transformadas.\nRelieve: MDT05, CC BY 4.0 scne.es (Instituto Geográfico Nacional), transformado.\nFoto aérea para comprobar: PNOA, CC BY 4.0 scne.es (Instituto Geográfico Nacional).\n')
print({k: len(v) for k, v in M.items()}, 'con año', sum('año' in v for v in M['casas']), 'modernas', sum('moderno' in v for v in M['casas']), 'cota', round(REF, 1), 'desnivel', round(float(A.min()), 1), 'a', round(float(A.max()), 1), 'm')
