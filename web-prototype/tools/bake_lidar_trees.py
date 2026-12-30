"""Find the real trees on campus: treetops in the USGS lidar scan (April 2019) that are still there in the newest aerial
photos (August 2023 and September 2025). Writes data/trees_lidar.bin.gz.

  1. Canopy height = highest vegetation point (classes 4 and 5) per 1 m cell minus the ground there. Lone spikes (birds,
     cranes, stray echoes) and a 1.2 m strip along buildings (wall edges often get classified as vegetation) are removed.
  2. A treetop is the highest cell within a window that grows with the tree's height, at least 3.5 m up.
  3. Crown width = area of the canopy cells that belong to each treetop, as a radius in a believable range.
  4. Photo check. A classifier learns what tree crowns look like from above (colour, near-infrared, texture), using the
     scan as the answer key. Each 170 m block is judged by a model that never saw that block. A tree stays only if both
     photos show a crown at its place.
  5. OpenStreetMap trees within 4 m lend their species. OSM trees without a treetop are kept only when the scan shows
     vegetation there, the photos show a crown, and they aren't under a crown we already have.

What it can't do: trees planted after 2019 that nobody mapped are missing. The scan was flown before most leaves were
out, so crowns may measure slightly small.

Output (gzip): "TREE", uint32 header length, JSON header, then per tree: x, z int16 (decimeters), height, radius uint8
(decimeters / 2 and decimeters), group uint8 (index into header "groups"; 0 = species unknown).

Usage: python tools/bake_lidar_trees.py data/campus.json data/trees_lidar.bin.gz
       (needs the 2023 and 2025 photos from tools/fetch_naip.py, and scikit-learn)
"""
import gzip, json, os, struct, sys
import numpy as np, requests, shapely
from scipy import ndimage
from scipy.spatial import cKDTree
from shapely.geometry import Polygon
from shapely.ops import unary_union
from sklearn.ensemble import HistGradientBoostingClassifier
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lidar_ept import load, LAT, LON, KX, KY, R

CAMPUS, OUT = sys.argv[1:3]
SPECIES = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache', 'osm_trees_species.json')
GROUPS = ['unknown', 'maple', 'oak', 'elm', 'ginkgo', 'honeylocust', 'tulip', 'conifer', 'flowering', 'other']
GENUS = {'Acer': 1, 'Quercus': 2, 'Ulmus': 3, 'Zelkova': 3, 'Celtis': 3, 'Ginkgo': 4, 'Gleditsia': 5, 'Gymnocladus': 5,
         'Liriodendron': 6, 'Pinus': 7, 'Picea': 7, 'Abies': 7, 'Tsuga': 7, 'Juniperus': 7, 'Thuja': 7, 'Taxus': 7,
         'Pseudotsuga': 7, 'Malus': 8, 'Cercis': 8, 'Prunus': 8, 'Pyrus': 8, 'Magnolia': 8, 'Cornus': 8, 'Crataegus': 8,
         'Amelanchier': 8, 'Syringa': 8}  # Taxodium and Larix lose their needles, so they count as 'other'


def osm_trees():
    if not os.path.exists(SPECIES):
        q = f'[out:json][timeout:60];node["natural"="tree"](around:{R:.0f},{LAT},{LON});out;'
        r = requests.post('https://overpass-api.de/api/interpreter', data={'data': q}, headers={'User-Agent': 'campus-table-prototype'}, timeout=90)
        r.raise_for_status()
        json.dump([[e['lon'], e['lat'], e['tags']] for e in r.json()['elements']], open(SPECIES, 'w'))
    out = []
    for lon, lat, t in json.load(open(SPECIES)):
        g = (t.get('genus') or t.get('species') or '').split(' ')[0]
        k = GENUS.get(g, 9 if g else 7 if t.get('leaf_type') == 'needleleaved' else 0)
        out.append(((lon - LON) * KX, -(lat - LAT) * KY, k))
    return np.array(out)


P = load(); x, z, h, c = P['x'], P['z'], P['h'], P['c']
E = R + 20; n = int(2 * E)
cell = lambda m, s: (((z[m] + E) / s).astype(int).clip(0, int(n / s) - 1), ((x[m] + E) / s).astype(int).clip(0, int(n / s) - 1))
i, j = cell(c == 2, 2); N = n // 2; k = i * N + j
s, q = np.bincount(k, h[c == 2], N * N), np.bincount(k, minlength=N * N)
g = np.where(q > 0, s / np.maximum(q, 1), np.nan).reshape(N, N)
g = g[tuple(ndimage.distance_transform_edt(np.isnan(g), return_distances=False, return_indices=True))]
g = np.kron(ndimage.gaussian_filter(g, 1), np.ones((2, 2)))
m = (c == 4) | (c == 5); i, j = cell(m, 1)
can = np.full(n * n, -1e9); np.maximum.at(can, i * n + j, h[m]); can = can.reshape(n, n) - g
can[can < 0] = 0; can = np.where(can > 42, 0, can)  # above any local tree: cranes, birds
gx, gz = np.meshgrid(np.arange(n) + .5 - E, np.arange(n) + .5 - E)
poly = lambda r: Polygon(list(zip(r[0][0::2], r[0][1::2]))).buffer(0)
B = unary_union([poly(b['r']) for b in json.load(open(CAMPUS, encoding='utf8'))['buildings']]).buffer(1.2); shapely.prepare(B)
veg = can > 2; can[veg] = np.where(shapely.contains_xy(B, gx[veg], gz[veg]), 0, can[veg])
can = np.minimum(can, ndimage.grey_opening(can, size=(2, 2)) + 1.5)  # a real crown is wider than one cell
cnt = ndimage.uniform_filter(np.bincount(i * n + j, minlength=n * n).reshape(n, n).astype(float), 3) * 9
can[cnt < 6] = 0
sm = ndimage.gaussian_filter(can, 1.0)

peak = np.zeros((n, n), bool)
for lo, hi, w in ((3.5, 9, 5), (9, 15, 7), (15, 50, 9)):  # taller trees have wider crowns
    peak |= (sm >= lo) & (sm < hi) & (sm == ndimage.maximum_filter(sm, size=w))
peak &= np.hypot(gx, gz) < R - 3
pi, pj = np.nonzero(peak); T = np.c_[gx[pi, pj], gz[pi, pj]]
H = ndimage.maximum_filter(can, 3)[pi, pj]
cells = np.nonzero(can > 2); C = np.c_[gx[cells], gz[cells]]
d, who = cKDTree(T).query(C); mine = (d < 0.5 * H[who] + 1) & (can[cells] > 0.45 * H[who])
rad = np.sqrt(np.bincount(who[mine], minlength=len(T)) / np.pi)
rad = np.clip(rad, 0.17 * H + 0.6, 0.42 * H + 1.2)

# ---- Photo check ----
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache')
def crowns_in(year, dx, dz):
    """Probability per 1 m cell that the photo shows a tree crown. dx, dz: how far the photo sits off the map (m)."""
    img = np.load(os.path.join(CACHE, f'naip{year}', 'img.npz'))['img'].astype(np.float32); k = img.shape[0] / 2040
    fine = [ndimage.gaussian_filter(img[..., b], 0.35 * k) for b in range(4)]
    lum = sum(fine[:3]); a = (np.arange(n) + .5 - E + 1020) * k - .5; at = np.meshgrid(a + dz * k, a + dx * k, indexing='ij')
    grab = lambda q: ndimage.map_coordinates(q, at, order=1, mode='nearest')
    f = [grab(q) for q in fine] + [grab(np.abs(lum - ndimage.uniform_filter(lum, int(2 * k)))), grab(ndimage.generic_gradient_magnitude(lum, ndimage.sobel))]
    red, green, blue, nir = f[:4]; tot = red + green + blue + 1
    f += [(nir - red) / (nir + red + 1), green / tot, blue / tot]
    f += [ndimage.gaussian_filter(q, s) for s in (1.5, 4) for q in (f[0], f[1], f[3], f[4], f[5], f[6], f[7])]
    X = np.stack(f, -1).reshape(-1, len(f)).astype(np.float32)
    truth = (sm > 4).ravel(); clear = ((sm > 4) | (ndimage.maximum_filter(can, 5) < 2)).ravel()  # skip the fuzzy crown edges
    fold = ((np.floor(gx / 170) + np.floor(gz / 170)) % 2).astype(int).ravel(); inside = (np.hypot(gx, gz) < R).ravel()
    P, rng = np.zeros(n * n, np.float32), np.random.default_rng(1)
    for q in (0, 1):
        t = np.nonzero(clear & inside & (fold != q))[0]
        t = np.concatenate([rng.choice(t[truth[t] == v], 40000) for v in (True, False)])
        P[fold == q] = HistGradientBoostingClassifier(max_iter=120, random_state=1).fit(X[t], truth[t]).predict_proba(X[fold == q])[:, 1]
    ok = clear & inside
    print(f'{year}: right on {100 * ((P > .5) == truth)[ok].mean():.0f}% of cells it never trained on; crowns {100 * (P > .5)[ok & truth].mean():.0f}%, no crown {100 * (P < .5)[ok & ~truth].mean():.0f}%')
    return P.reshape(n, n)

def score(P, T, rad):
    """Mean crown probability inside each tree's crown, best of small shifts (tall things lean in aerial photos)."""
    best = np.zeros(len(T)); a = np.arange(16) * 2.4; q = np.sqrt((np.arange(16) + .5) / 16) * 0.75
    for sx in (-2, 0, 2):
        for sz in (-2, 0, 2):
            px = T[:, :1] + sx + np.outer(rad, q * np.cos(a)); pz = T[:, 1:] + sz + np.outer(rad, q * np.sin(a))
            best = np.maximum(best, P[(pz + E).astype(int).clip(0, n - 1), (px + E).astype(int).clip(0, n - 1)].mean(1) - 0.02 * (abs(sx) + abs(sz)))
    return best

seen = [crowns_in(2023, 0, 0.6), crowns_in(2025, -2.4, 0.6)]
# A low top inside a taller tree's crown is a side branch or undergrowth, not a tree of its own.
near = cKDTree(T); under = np.zeros(len(T), bool)
for a, (p, r) in enumerate(zip(T, rad)):
    for b in near.query_ball_point(p, 0.75 * r):
        if H[b] < H[a] - 0.5: under[b] = True
s23, s25 = (score(P, T, rad) for P in seen); still = (s23 > 0.5) & (s25 > 0.5) | (s23 > 0.85) & (s25 > 0.42)
O = osm_trees(); d, w = cKDTree(O[:, :2]).query(T); known = d < 3
print(f'{len(T)} treetops: {under.sum()} are part of a taller crown, {(~still & ~under).sum()} not in the photos (2023: {(s23 <= .5).sum()}, 2025: {(s25 <= .5).sum()}). '
      f'Check: {100 * still[known].mean():.0f}% of the treetops OSM also maps pass')
if os.environ.get('DEBUG'): np.savez(os.environ['DEBUG'], T=T, H=H, rad=rad, under=under, s23=s23, s25=s25, P23=seen[0], P25=seen[1])
T, H, rad = (q[still & ~under] for q in (T, H, rad))
grp = np.zeros(len(T), int)
d, near = cKDTree(T).query(O[:, :2]); hit = d < 4
for a in np.nonzero(hit)[0][np.argsort(-d[hit])]:
    if O[a, 2]: grp[near[a]] = int(O[a, 2])
extra = O[~hit]; ij = ((extra[:, 1] + E).astype(int).clip(0, n - 1), (extra[:, 0] + E).astype(int).clip(0, n - 1))
eh = ndimage.maximum_filter(can, 5)[ij]; keep = (eh > 2) & (np.hypot(extra[:, 0], extra[:, 1]) < R - 3) & ~shapely.contains_xy(B, extra[:, 0], extra[:, 1])
d, w = cKDTree(T).query(extra[:, :2]); keep &= d > 0.9 * rad[w]
for P in seen: keep &= score(P, extra[:, :2], np.full(len(extra), 1.5)) > 0.5
eh = eh.clip(2.5, 9)[keep]; extra = extra[keep]
T = np.vstack([T, extra[:, :2]]); H = np.r_[H, eh]; rad = np.r_[rad, 0.25 * eh + 0.5]; grp = np.r_[grp, extra[:, 2].astype(int)]
o = np.lexsort((T[:, 0], np.floor(T[:, 1] / 250), np.floor(T[:, 0] / 250)))
T, H, rad, grp = T[o], H[o], rad[o], grp[o]

meta = json.dumps({'n': len(T), 'groups': GROUPS, 'source': 'USGS 3DEP lidar, 16 April 2019, checked against NAIP photos of 11 August 2023 and 14 September 2025; species: OpenStreetMap'}).encode()
meta += b' ' * (-len(meta) % 4)
with gzip.GzipFile(OUT, 'wb', 9, mtime=0) as f:
    f.write(b'TREE' + struct.pack('<I', len(meta)) + meta + np.round(T * 10).astype('<i2').tobytes()
            + np.round(H * 5).clip(0, 255).astype('u1').tobytes() + np.round(rad * 10).clip(0, 255).astype('u1').tobytes()
            + grp.astype('u1').tobytes())
print(f'{len(T):,} trees ({len(extra)} from OSM only), heights p10/50/90 {np.percentile(H, [10, 50, 90]).round(1)}, '
      f'radius {np.percentile(rad, [10, 50, 90]).round(1)}, {os.path.getsize(OUT) / 1024:.0f} KB')
print({GROUPS[a]: int(b) for a, b in zip(*np.unique(grp, return_counts=True))}, '| OSM trees matched:', int(hit.sum()), 'of', len(O))
