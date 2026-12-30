"""Give every building in campus.json its real roof colour and, where published, its real wall material.

Roofs: colours are read from a public-domain aerial photo (USGS/USDA NAIP, September 2019, 0.6 m) over the roof shapes
in roofs.bin.gz, separately for flat and sloped parts. The median of the sunlit, non-tree pixels is matched to the
nearest of eight paint colours (ROOFS here and ROOF_PAINT in src/campus.js), like choosing paints for a model.
Walls: tools/materials_lookup.csv lists buildings whose material is published (source URL per row). All others get a
material that is typical for their type and are marked as such; it is NOT known.

Fields written per building: rc = [flat, sloped] roof paint index, rs = "photo" | "typ",
wm = wall material, ws = "osm" | "web" | "typ".

Usage: python tools/bake_colors.py data/campus.json data/roofs.bin.gz tools/materials_lookup.csv
"""
import csv, gzip, json, os, struct, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lidar_ept import merc, LAT, LON
import math

CAMPUS, ROOFFILE, LOOKUP = sys.argv[1:4]
PHOTO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache', 'naip', 'naip.npz')
HALF, K, PX = 1020, 4, 850  # meters covered each way; fetched as K x K pictures of PX x PX pixels
URL = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPPlus/ImageServer/exportImage'
# What each roof paint looks like in the (hazy) aerial photo.
ROOFS = {'charcoal': (105, 94, 110), 'grey': (150, 146, 153), 'white': (220, 222, 227), 'gravel': (180, 169, 158),
         'terracotta': (182, 129, 118), 'brown': (138, 111, 108), 'copper': (168, 178, 178), 'steel': (142, 154, 175)}


def photo():
    if not os.path.exists(PHOTO):
        half = HALF / math.cos(math.radians(LAT)); cx, cy = merc(LON, LAT); w = 2 * half / K
        def get(a):
            r, c = a; x0, y1 = cx - half + c * w, cy + half - r * w
            for _ in range(4):
                try:
                    q = requests.get(URL, params=dict(bbox=f'{x0},{y1 - w},{x0 + w},{y1}', bboxSR=3857, imageSR=3857, size=f'{PX},{PX}',
                                     format='bip', pixelType='U8', f='image'), headers={'User-Agent': 'campus-table-prototype'}, timeout=40)
                    if q.ok and len(q.content) >= PX * PX * 4: return np.frombuffer(q.content[:PX * PX * 4], np.uint8).reshape(PX, PX, 4)
                except requests.RequestException: pass
                time.sleep(2)
            raise SystemExit('could not fetch the aerial photo')
        with ThreadPoolExecutor(4) as ex: t = list(ex.map(get, [(r, c) for r in range(K) for c in range(K)]))
        os.makedirs(os.path.dirname(PHOTO), exist_ok=True)
        np.savez_compressed(PHOTO, img=np.vstack([np.hstack(t[r * K:r * K + K]) for r in range(K)]))
    return np.load(PHOTO)['img'].astype(float)


def lab(c):
    c = np.asarray(c, float) / 255; c = np.where(c > .04045, ((c + .055) / 1.055) ** 2.4, c / 12.92)
    x = c @ np.array([[.4124, .2126, .0193], [.3576, .7152, .1192], [.1805, .0722, .9505]]) / [.9505, 1, 1.089]
    f = np.where(x > .008856, np.cbrt(x), 7.787 * x + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


IMG = photo(); N = IMG.shape[0]
def sample(x, z):  # local meters -> pixel (north-south meters differ by 0.7% between our projection and the photo's)
    j = ((x + HALF) / (2 * HALF) * N).astype(int).clip(0, N - 1); i = ((z * 1.00705 + HALF) / (2 * HALF) * N).astype(int).clip(0, N - 1)
    return IMG[i, j]

EDGE = ndimage.gaussian_gradient_magnitude(IMG[..., :3].mean(-1), 1.2)
def lean(ring):
    """Tall buildings lean in aerial photos: find the shift (up to 6 m) that puts the roof outline on the photo's edges."""
    P = np.array(ring).reshape(-1, 2); Q = np.roll(P, -1, 0); m = np.hypot(*(Q - P).T)
    pts = np.vstack([a + (b - a) * np.linspace(0, 1, max(2, int(l / 1.0)))[:, None] for a, b, l in zip(P, Q, m)])
    best, out = -1, (0, 0)
    for dz in np.arange(-6, 6.1, 0.6):
        for dx in np.arange(-6, 6.1, 0.6):
            j = ((pts[:, 0] + dx + HALF) / (2 * HALF) * N).astype(int).clip(0, N - 1); i = (((pts[:, 1] + dz) * 1.00705 + HALF) / (2 * HALF) * N).astype(int).clip(0, N - 1)
            v = np.minimum(EDGE[i, j], 25).mean() - 0.12 * math.hypot(dx, dz)
            if v > best: best, out = v, (dx, dz)
    return out

names = list(ROOFS); REF = lab(list(ROOFS.values()))
def paint(px):
    """Nearest paint for a set of photo pixels, plus their median colour."""
    r, nir = px[:, 0], px[:, 3]
    px = px[(nir - r) / (nir + r + 1) < -0.12, :3]  # leave out trees: vegetation reflects a lot of near-infrared
    if len(px) < 12: return None, None
    lum = px.sum(1); lo, hi = np.percentile(lum, [15, 72])  # leave out shadows and glints
    m = np.median(px[(lum >= lo) & (lum <= hi)], 0)
    return int((((lab(m) - REF) * [0.7, 1.6, 1.6]) ** 2).sum(1).argmin()), m.round().astype(int).tolist()

raw = gzip.open(ROOFFILE).read(); n = struct.unpack('<I', raw[4:8])[0]; H = json.loads(raw[8:8 + n]); o = 8 + n
XZ = np.frombuffer(raw, '<i2', H['points'] * 2, o).reshape(-1, 2) * H['step']; o += H['points'] * 4
Y = np.frombuffer(raw, '<u2', H['points'], o) / 100; o += H['points'] * 2
T = np.frombuffer(raw, '<u2', H['triangles'] * 3, o).reshape(-1, 3)

data = json.load(open(CAMPUS, encoding='utf8')); B = data['buildings']; assert len(B) == H['n']
look = {r['name']: r for r in csv.DictReader(open(LOOKUP, encoding='utf8'))}
rng = np.random.default_rng(3); p = t = 0; count = {}; seen = set(); shown = {}
for b, h in zip(B, H['b']):
    flat, slope = [], []
    if h:
        np_, nt = h[-2], h[-1]; q, y, tr = XZ[p:p + np_], Y[p:p + np_], T[t:t + nt]; p += np_; t += nt
        A, U, V = np.c_[q[tr[:, 0]], y[tr[:, 0]]], np.c_[q[tr[:, 1]], y[tr[:, 1]]], np.c_[q[tr[:, 2]], y[tr[:, 2]]]
        nr = np.cross(U - A, V - A); L = np.linalg.norm(nr, axis=1) + 1e-9; up = np.abs(nr[:, 2]) / L
        k = np.minimum(200, np.ceil(L * up / 2 / 0.6).astype(int) + 1); who = np.repeat(np.arange(nt), k)  # points per triangle, by area
        r1, r2 = np.sqrt(rng.random(len(who))), rng.random(len(who))
        S = (1 - r1)[:, None] * A[who] + (r1 * (1 - r2))[:, None] * U[who] + (r1 * r2)[:, None] * V[who]
        dx, dz = lean(b['r'][0]); px = sample(S[:, 0] + dx, S[:, 1] + dz); u = up[who]
        flat, slope = px[u > 0.985], px[(u < 0.97) & (u > 0.5)]
        # A low-pitched roof (about 8 to 18 degrees) sits on the line between flat and sloped: one paint for all of it, or it turns patchy.
        if np.mean((u > 0.95) & (u < 0.99)) > 0.25: flat = slope = px[u > 0.5]
    f = paint(flat) if len(flat) else (None, None); s = paint(slope) if len(slope) else (None, None)
    if f[0] is None and s[0] is None:
        # no measured roof: the 2019 photo may show an older building or a tree, so use a typical colour
        f = s = (1 if b['c'] in ('parking', 'other') else 2, None); b['rs'] = 'typ'
    else: b['rs'] = 'photo'
    f = f if f[0] is not None else s; s = s if s[0] is not None else f
    b['rc'] = [f[0], s[0]]
    if b['n']: shown.setdefault(b['n'], ((round(float(dx), 1), round(float(dz), 1)) if h else None, names[f[0]], f[1], names[s[0]], s[1]))
    r = look.get(b['n'])
    if r: b['wm'], b['ws'] = r['material'], 'osm' if 'openstreetmap' in r['source_url'] else 'web'; seen.add(b['n'])
    else:
        b['ws'] = 'typ'
        b['wm'] = {'academic': 'brick', 'civic': 'brick', 'commercial': 'buff', 'parking': 'concrete'}.get(b['c']) or \
                  ('wood' if b['h'] < 13 and b['c'] == 'residential' else 'brick' if b['c'] == 'residential' and b['h'] < 30 else 'buff' if b['h'] >= 30 else 'stucco')
    count[(b['wm'], b['ws'])] = count.get((b['wm'], b['ws']), 0) + 1
json.dump(data, open(CAMPUS, 'w', encoding='utf8'), separators=(',', ':'), ensure_ascii=False)
print('roof colours from the photo:', sum(b['rs'] == 'photo' for b in B), 'of', len(B))
print('flat:', {names[i]: sum(b['rc'][0] == i for b in B) for i in range(8)}, '\nsloped:', {names[i]: sum(b['rc'][1] == i for b in B) for i in range(8)})
print('walls:', count, '\nlookup rows not found on the map:', set(look) - seen)
for k in ('Altgeld Hall', 'Foellinger Auditorium', 'Illini Union', 'Lincoln Hall', 'English Building', 'Henry Administration Building', 'Noyes Laboratory',
          'Main Library', 'Engineering Hall', 'Beckman Institute', 'Grainger Engineering Library', 'Smith Memorial Hall', 'Davenport Hall', 'Krannert Center for the Performing Arts'): print(' ', k, shown.get(k))
