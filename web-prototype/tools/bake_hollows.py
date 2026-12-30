"""Bake sunken places on campus from the 2019 lidar scan: lawns that slope down to a patio below the level of the land around.
The model's ground is flat elsewhere, so each place needs a named level ("land") to measure its depth from.
Output data/hollows.bin.gz, the same format as data/creek.bin.gz (see bake_creek.py); src/creek.js reads both. Depths are in mm here
('unit': 1000 per metre), because whole centimetres show as a grid on a gentle lawn.

Usage: python tools/bake_hollows.py data/campus.json data/hollows.bin.gz
"""
import gzip, json, os, struct, sys
import numpy as np
from scipy import ndimage
from scipy.interpolate import LinearNDInterpolator
import shapely
from shapely.geometry import Polygon, box
from shapely.ops import unary_union
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ground_map import read
from lidar_ept import load

CELL, BLOCK = 0.75, 16  # as in bake_creek.py
PLACES = [  # area to look at, height of the land around it (m above sea level), paved floor (also in src/courtyard.js) and its level
    dict(name='Siebel Center courtyard', area=box(186.5, -764, 247, -716), land=221.35, level=-3.3,
         floor=[(200.7, -726.4), (201.3, -729.6), (202.5, -733), (204, -736.3), (206, -738.6), (208.5, -740.1), (211.5, -740.9), (214.3, -740.4), (217.4, -736), (218.5, -730), (219.2, -726), (202, -721.5)]),
]
D = json.load(open(sys.argv[1], encoding='utf8')); out, blocks = [], []
green = read(os.path.join(os.path.dirname(sys.argv[2]) or '.', 'ground.bin.gz'))[1]
ring = lambda f: np.array(f, float).reshape(-1, 2)
grass = unary_union([Polygon(ring(r[0] if isinstance(r[0], list) else r)).buffer(0) for r in D['grass']]); shapely.prepare(grass)
for S in PLACES:
    x0, z0, x1, z1 = S['area'].bounds; W = CELL * BLOCK
    i0, j0, i1, j1 = int(np.floor(x0 / W)), int(np.floor(z0 / W)), int(np.ceil(x1 / W)), int(np.ceil(z1 / W))
    X, Z = np.meshgrid(np.arange(i0 * BLOCK, i1 * BLOCK + 1) * CELL, np.arange(j0 * BLOCK, j1 * BLOCK + 1) * CELL)
    P = load((X.min() - 9, Z.min() - 9, X.max() + 9, Z.max() + 9), 'xzhc'); g = P['c'] == 2; gx, gz, gh = (P[k][g].astype(float) for k in ('x', 'z', 'h'))
    houses = unary_union([Polygon(ring(b['r'][0])) for b in D['buildings'] if S['area'].intersects(Polygon(ring(b['r'][0])))])
    H = LinearNDInterpolator(np.c_[gx, gz], gh)(X, Z); inside = shapely.contains_xy(houses, X, Z)
    use = np.isfinite(H) & ~inside; H = H[tuple(ndimage.distance_transform_edt(~use, return_indices=True)[1])]  # under a wall: as deep as just outside it
    dip = np.minimum(H - S['land'], 0); dip *= np.clip((-dip - 0.12) / 0.4, 0, 1); dip = ndimage.gaussian_filter(dip, 0.7)
    dip *= shapely.contains_xy(S['area'].difference(houses.buffer(-3)), X, Z)
    floor = shapely.contains_xy(Polygon(S['floor']).buffer(0.3), X, Z); dip[floor] = S['level'] - 0.2
    dip[0] = dip[-1] = 0; dip[:, 0] = dip[:, -1] = 0
    lawn = green(X, Z)
    lawn = np.maximum(np.maximum(lawn, shapely.contains_xy(grass, X, Z)), np.clip((-dip - 0.3) / 0.4, 0, 1)); deep = ndimage.binary_dilation(dip < -0.01, iterations=2); n = 0
    for j in range(j1 - j0):
        for i in range(i1 - i0):
            s = np.s_[j * BLOCK:(j + 1) * BLOCK, i * BLOCK:(i + 1) * BLOCK]
            if not deep[j * BLOCK:(j + 1) * BLOCK + 1, i * BLOCK:(i + 1) * BLOCK + 1].any(): continue
            none = np.zeros((BLOCK, BLOCK), 'u1'); blocks.append([i0 + i, j0 + j]); n += 1
            out.append(np.round(dip[s] * 1000).astype('<i2').tobytes() + np.full((BLOCK, BLOCK), 32767, '<i2').tobytes() + (np.clip(lawn[s], 0, 1) * 255).astype('u1').tobytes() + none.tobytes() * 2)
    print(f"{S['name']}: {n} blocks, deepest {dip.min():.1f} m; lawn 8 m from the patio {dip[int((-746 - Z[0, 0]) / CELL), int((208 - X[0, 0]) / CELL)]:.1f} m, 16 m {dip[int((-754 - Z[0, 0]) / CELL), int((208 - X[0, 0]) / CELL)]:.1f} m")
head = json.dumps({'unit': 1000, 'cell': CELL, 'block': BLOCK, 'blocks': blocks}, separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
with gzip.GzipFile(sys.argv[2], 'wb', 9, mtime=0) as f: f.write(b'CREK' + struct.pack('<I', len(head)) + head + b''.join(out))
print(f'{os.path.getsize(sys.argv[2]) / 1024:.1f} KB')
