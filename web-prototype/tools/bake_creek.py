"""Bake the valley of Boneyard Creek from the 2019 lidar scan, so the creek lies as deep between its banks as it does in
real life, and only where it runs in the open (elsewhere it is in a pipe under the streets and is not drawn).

For every open stretch of the mapped creek: take the ground around it, work out how high the land would be without the
valley (a smooth surface spanned between its edges), and keep the difference. The model's ground is flat, so that difference
is exactly how far to push it down. Water lies at the lowest level found nearby; bare gaps in the scan (water swallows
the laser) are water too. Buildings and streets keep the ground flat, so the creek ends in a wall where a street crosses.
Output data/creek.bin.gz (gzip): "CREK", uint32 header length, JSON {cell, block, blocks: [[i, j], ...]}, then for every block
block x block grid points: int16 ground depth (cm), int16 water level (cm, 32767 = none), uint8 lawn (0-255), uint8 stone, uint8 reeds.

Usage: python tools/bake_creek.py data/campus.json data/creek.bin.gz [preview.png]
"""
import gzip, json, os, struct, sys
import numpy as np
from scipy import ndimage
from scipy.interpolate import LinearNDInterpolator
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
import shapely
from shapely.geometry import LineString, Polygon, Point, box
from shapely.ops import linemerge, unary_union
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from area import inside as within
from ground_map import read
from lidar_ept import blocks, load

CELL, BLOCK, REACH, OPEN = 0.75, 16, 24.0, 1.5
# The terrace of Engineering Hall is built by src/porch.js (same place as here); the ground below it is taken from beside it.
PORCH = unary_union([Point(18.1, -420.3).buffer(9.25, 64).intersection(box(0, -440, 40, -420.2))])
FLOOR = -1.0  # level of the terrace floor below the walk, as measured; also in src/porch.js
YARD = box(-14, -432, 52, -410.7)  # between the creek and the building: the terrace lies a stair below the walk
D = json.load(open(sys.argv[1], encoding='utf8'))
pts = lambda f: np.array(f, float).reshape(-1, 2)

# ---- where is the creek open? ----
line = linemerge([LineString(pts(s)) for s in D['streams'] if len(s) >= 4]); lines = list(getattr(line, 'geoms', [line]))
beside = unary_union(lines).buffer(60); shapely.prepare(beside); got = []  # ground points near a stream only
for b in blocks(500, 15):
    if not beside.intersects(box(*b)): continue
    P = load(b, 'xzhc'); g = np.nonzero(P['c'] == 2)[0]; g = g[shapely.contains_xy(beside, P['x'][g], P['z'][g])]; got.append([P[k][g].astype(float) for k in 'xzh'])
gx, gz, gh = (np.concatenate(v) for v in zip(*got)); near = cKDTree(np.c_[gx, gz])
S, W = [], []
for l in lines:
    st = [l.interpolate(t) for t in np.arange(0, l.length, 3.0)]; q = np.array([[p.x, p.y] for p in st])
    low, land = np.full(len(q), np.nan), np.full(len(q), np.nan)
    for i, p in enumerate(q):
        if not within(*p, 5): continue
        a, b = near.query_ball_point(p, 7), near.query_ball_point(p, REACH)
        if len(a) > 8: low[i], land[i] = np.percentile(gh[a], 3), np.percentile(gh[b], 75)
    ok = np.nan_to_num(land - low) > OPEN
    ok = ndimage.binary_opening(ndimage.binary_closing(ok, iterations=2), iterations=2)  # skip gaps under 12 m (bridges) and single hits
    lev = np.where(ok, low, np.nan); i = np.arange(len(q)); f = np.isfinite(lev)
    if f.sum() < 3: continue
    lev = ndimage.median_filter(np.interp(i, i[f], lev[f]), 9)
    S.append(q[ok]); W.append(ndimage.gaussian_filter1d(lev, 3)[ok] + 0.04)
S, W = np.vstack(S), np.concatenate(W); stations = cKDTree(S)
print(f'{len(S) * 3} m of open creek of {sum(l.length for l in lines):.0f} m mapped')

# ---- the strip along it, as a grid ----
x0, z0 = (np.floor(S.min(0) - REACH - 24) // (CELL * BLOCK)) * CELL * BLOCK; nx, nz = (np.ceil((S.max(0) + REACH + 24 - (x0, z0)) / (CELL * BLOCK)) * BLOCK).astype(int) + 1
X, Z = np.meshgrid(x0 + np.arange(nx) * CELL, z0 + np.arange(nz) * CELL); dist, st = stations.query(np.c_[X.ravel(), Z.ravel()], distance_upper_bound=46)
dist = dist.reshape(X.shape); level = np.r_[W, np.nan][st].reshape(X.shape); band = np.isfinite(dist)
solid = unary_union([Polygon(pts(r)).buffer(1.1) for b in D['buildings'] for r in b['r'][:1]] + [LineString(pts(r['p'])).buffer(r['w'] / 2 + 0.6, cap_style='flat') for r in D['roads'] if r['t'] != 'path' and len(r['p']) >= 4])
shapely.prepare(solid)
inside = np.zeros_like(band); inside[band] = ~shapely.contains_xy(solid, X[band], Z[band]); inside &= ((dist < REACH) | shapely.contains_xy(YARD, X, Z)) & within(X, Z, 10)
sel = stations.query(np.c_[gx, gz], distance_upper_bound=48)[0] < 1e9
H = np.full(X.shape, np.nan); H[band] = LinearNDInterpolator(np.c_[gx[sel], gz[sel]], gh[sel])(X[band], Z[band])
gap = np.full(X.shape, 0.0); gap[band] = near.query(np.c_[X[band], Z[band]])[0]
porch = np.zeros_like(band); porch[band] = shapely.contains_xy(PORCH, X[band], Z[band])
bad = ~np.isfinite(H) | porch
H = np.where(bad, H[tuple(ndimage.distance_transform_edt(bad, return_indices=True)[1])], H)
wet = band & (dist < 9) & ((H < level + 0.10) | ((gap > 0.8) & (H < level + 0.45)))
wet = ndimage.binary_opening(ndimage.binary_closing(wet, iterations=2) | wet) & ~porch  # stones and branches in the stream are not land
lab, n = ndimage.label(~wet); size = np.bincount(lab.ravel()); wet |= (size < 60)[lab] & (dist < 5) & ~porch
wet |= (dist < 2.6) & (H < level + 0.9) & ~porch; wet = ndimage.binary_closing(wet, iterations=2) & ~porch & (H < level + 0.9)
H = np.where(wet, np.minimum(H, level - 0.5), H)

# ---- the land without the valley: a smooth surface between the edges of the strip ----
idx = -np.ones(X.shape, int); idx[inside] = np.arange(inside.sum()); edge = np.where(inside, 0, ndimage.uniform_filter(np.where(band, H, 0), 5) / np.maximum(ndimage.uniform_filter(band.astype(float), 5), 1e-6))
a, b = np.nonzero(inside); rows, cols, vals, rhs = [], [], [], np.zeros(len(a)); n = np.zeros(len(a))
for da, db in ((0, 1), (0, -1), (1, 0), (-1, 0)):
    p, q = np.clip(a + da, 0, nz - 1), np.clip(b + db, 0, nx - 1); k = idx[p, q]; use = (k >= 0) | band[p, q]
    n += use; m = k >= 0; rows.append(np.nonzero(m)[0]); cols.append(k[m]); vals.append(-np.ones(m.sum())); o = use & ~m; rhs[o] += edge[p, q][o]
rows.append(np.arange(len(a))); cols.append(np.arange(len(a))); vals.append(n)
land = edge.copy(); land[inside] = spsolve(coo_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols)))).tocsr(), rhs)
dip = np.where(inside, np.minimum(H - land, 0), 0); soft = np.clip((-dip - 0.12) / 0.4, 0, 1); dip *= soft  # ripples under a hand's width stay flat
dip = np.where(wet | porch, dip, ndimage.gaussian_filter(dip, 0.5) * inside)
floor = shapely.contains_xy(box(8.7, -420.6, 27.5, -417.2), X, Z) | porch; dip[floor] = np.minimum(dip[floor], FLOOR - 0.3)
water = np.where(ndimage.binary_dilation(wet, iterations=3) & inside, np.minimum(level - land, -0.6), np.nan)
sy, sx = np.gradient(dip, CELL); slope = np.hypot(sx, sy); above = H - level
stone = np.clip((slope - 0.62) / 0.3, 0, 1); stone = np.maximum(stone, ndimage.binary_dilation(wet, iterations=2) & (slope > 0.3)); stone = np.where(wet, 0.35, stone)
reeds = ((above > 0.12) & (above < 1.1) & (slope < 0.3) & ~wet & (dip < -1.8)).astype(float); reeds = ndimage.binary_opening(reeds > 0); lab, n = ndimage.label(reeds); reeds &= (np.bincount(lab.ravel()) > 150)[lab]; reeds = ndimage.gaussian_filter(reeds.astype(float), 0.7)
# lawn: the aerial photo's map, the mapped lawns, and everything below the edge of the valley (the photo is in shade there)
lawn = read(os.path.join(os.path.dirname(sys.argv[2]) or '.', 'ground.bin.gz'))[1](X, Z)
grass = unary_union([Polygon(pts(r[0] if isinstance(r[0], list) else r)).buffer(0) for r in D['grass']]); shapely.prepare(grass)
m = np.zeros_like(band); m[band] = shapely.contains_xy(grass, X[band], Z[band]); lawn = np.maximum(np.maximum(lawn, m), np.clip((-dip - 0.3) / 0.4, 0, 1))

# ---- write the blocks that are not flat ----
out, blocks = [], []
deep = ndimage.binary_dilation(dip < -0.01, iterations=2)
for j in range((nz - 1) // BLOCK):
    for i in range((nx - 1) // BLOCK):
        s = np.s_[j * BLOCK:(j + 1) * BLOCK, i * BLOCK:(i + 1) * BLOCK]
        if not deep[j * BLOCK:(j + 1) * BLOCK + 1, i * BLOCK:(i + 1) * BLOCK + 1].any(): continue
        blocks.append([int(round(x0 / CELL / BLOCK)) + i, int(round(z0 / CELL / BLOCK)) + j])
        out.append(b''.join([np.round(dip[s] * 100).astype('<i2').tobytes(), np.where(np.isfinite(water[s]), np.round(np.nan_to_num(water[s]) * 100), 32767).astype('<i2').tobytes(), *((np.clip(v[s], 0, 1) * 255).astype('u1').tobytes() for v in (lawn, stone, reeds))]))
head = json.dumps({'cell': CELL, 'block': BLOCK, 'blocks': blocks}, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
with gzip.GzipFile(sys.argv[2], 'wb', 9, mtime=0) as f: f.write(b'CREK' + struct.pack('<I', len(head)) + head + b''.join(out))
print(f'{len(blocks)} blocks, deepest {dip.min():.1f} m, water {wet.sum() * CELL ** 2:.0f} m2, {os.path.getsize(sys.argv[2]) / 1024:.0f} KB')
k = lambda x, z: (int(round((z - z0) / CELL)), int(round((x - x0) / CELL)))
for z in (-411.5, -413, -415, -417, -424, -430, -434, -438, -443, -446, -449, -453, -458): print('x=20 z', z, 'depth %.2f' % dip[k(20, z)], 'x=6 %.2f' % dip[k(6, z)], 'water' if wet[k(20, z)] else '')
if len(sys.argv) > 3:
    from PIL import Image
    c = np.stack([np.clip(255 + dip * 50, 0, 255), 255 * np.clip(lawn, 0, 1), 255 * stone], -1).astype('u1'); c[wet] = (0, 90, 255); c[reeds > .5] = (255, 200, 0); c[~band] = 0
    s = np.s_[k(0, -500)[0]:k(0, -395)[0], k(-140, 0)[1]:k(130, 0)[1]]; Image.fromarray(c[s]).resize((1480, 576), 0).save(sys.argv[3])
