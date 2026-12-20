"""Measure every campus building's height from USGS 3DEP lidar (a laser scan flown from a plane).

Dataset: IL_8County_PlusChampaign_B3_QL1_2019 (City of Champaign-Urbana, flown 16 April 2019, QL1, classified points).
It is public domain and served as Entwine Point Tiles (EPT) from the USGS public lidar bucket on AWS.

For each footprint in campus.json:
  ground = median height of ground points (class 2) in a 3-15 m ring around the building, other buildings cut out
  roof   = building points (class 6) inside the footprint shrunk by 1 m
  h_top  = 95th percentile of roof - ground   (the building's height, as shown in the app)
  h_mid  = median of roof - ground            (typical roof level, ignores penthouses and spires; used to estimate floors)
  cover  = share of points inside the footprint that are building points
  bare   = share of points inside the footprint that are at ground level (ground class, or unclassified < 2 m up)
  ok     = the measurement is used: >= 20 roof points, bare < 0.25, and roof points make up at least half of the
           non-tree points. A building still under construction or not built yet in April 2019 fails this (bare
           ground or low unclassified points inside), while a house under trees passes (tree points are left out).

Output: data/lidar_heights.json = [{"c": [x, z], "top": m, "mid": m, "cover", "bare", "ok", "n": points}, ...], one entry per
building in campus.json order; "c" is the footprint centroid, so a stale file (campus.json re-baked) is caught.
The points come from lidar_ept.py, which caches them in tools/.cache/ (gitignored) so re-runs are fast.

Usage: python tools/measure_lidar.py data/campus.json data/lidar_heights.json
"""
import json, os, sys
import numpy as np, shapely
from shapely.geometry import Polygon
from shapely.ops import unary_union
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lidar_ept import load

CAMPUS, OUT = sys.argv[1], sys.argv[2]
pts = load(); X, Z, H, C = pts['x'], pts['z'], pts['h'], pts['c']
print(f'{len(X):,} lidar points; classes:', dict(zip(*np.unique(C, return_counts=True))))

# Bucket points into 10 m cells so each building only looks at points near it.
CELL = 10.0
ix = np.floor((X + 1200) / CELL).astype(np.int64); iz = np.floor((Z + 1200) / CELL).astype(np.int64)
NC = 240; key = iz * NC + ix
order = np.argsort(key, kind='stable'); key = key[order]
X, Z, H, C = X[order], Z[order], H[order], C[order]

def near(minx, minz, maxx, maxz):
    idx = []
    for r in range(int((minz + 1200) // CELL), int((maxz + 1200) // CELL) + 1):
        a = np.searchsorted(key, r * NC + int((minx + 1200) // CELL))
        b = np.searchsorted(key, r * NC + int((maxx + 1200) // CELL), side='right')
        idx.append(np.arange(a, b))
    return np.concatenate(idx) if idx else np.zeros(0, np.int64)

def poly(r):
    outer = list(zip(r[0][0::2], r[0][1::2]))
    holes = [list(zip(h[0::2], h[1::2])) for h in r[1:]]
    return Polygon(outer, holes).buffer(0)

buildings = json.load(open(CAMPUS))['buildings']
polys = [poly(b['r']) for b in buildings]
tree = shapely.STRtree(polys)
out = []
for i, (b, p) in enumerate(zip(buildings, polys)):
    c = p.centroid; cen = [round(c.x, 1), round(c.y, 1)]
    ring = p.buffer(15).difference(p.buffer(3))
    others = [polys[j] for j in tree.query(ring) if j != i]
    if others: ring = ring.difference(unary_union(others).buffer(1))
    inner = p.buffer(-1) if p.buffer(-1).area > 0.3 * p.area else p
    idx = near(*ring.bounds) if not ring.is_empty else near(*p.bounds)
    x, z, h, cl = X[idx], Z[idx], H[idx], C[idx]
    g = cl == 2
    gin = shapely.contains_xy(ring, x[g], z[g]) if not ring.is_empty else np.zeros(g.sum(), bool)
    inside = shapely.contains_xy(inner, x, z)
    n_in = int(inside.sum()); roof = h[inside & (cl == 6)]
    if gin.sum() < 5 or n_in < 5:
        out.append({'c': cen, 'top': None, 'mid': None, 'cover': 0, 'bare': None, 'ok': False, 'n': n_in}); continue
    ground = float(np.median(h[g][gin]))
    ci, hi = cl[inside], h[inside]
    cover = len(roof) / n_in
    bare = float(((ci == 2) | ((ci == 1) & (hi - ground < 2))).sum()) / n_in
    nonveg = max(1, int((~np.isin(ci, (3, 4, 5))).sum()))
    ok = len(roof) >= 20 and bare < 0.25 and len(roof) / nonveg >= 0.5
    top = float(np.percentile(roof, 95) - ground) if len(roof) >= 5 else None
    mid = float(np.median(roof) - ground) if len(roof) >= 5 else None
    out.append({'c': cen, 'top': None if top is None else round(top, 1), 'mid': None if mid is None else round(mid, 1),
              'cover': round(cover, 2), 'bare': round(bare, 2), 'ok': bool(ok), 'n': n_in})

json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print(len(out), 'footprints measured;', sum(v['ok'] for v in out), 'with a usable lidar height')
