"""Bake where the ground is green (lawns, beds, under trees) and where it is paved, from the 2019 NAIP aerial photo
and, under tree crowns, the lidar scan.

Plants reflect near-infrared strongly, so NDVI = (nir - red) / (nir + red), helped by plain greenness, separates them from
paving. The cut-off sits between OpenStreetMap's lawns and its roads and roofs in this photo. The mask is cleaned
of specks (cars, bushes), softened a little, so the app can draw smooth edges, and stored with 16 levels.
Output data/ground.bin.gz (gzip): "GRND", uint32 columns, uint32 rows, float32 x0, z0, cell (m), then a byte per cell (rows north to south).

Usage: python tools/bake_ground.py data/ground.bin.gz        (needs the 2019 photo from fetch_naip.py)
"""
import gzip, os, struct, sys
import numpy as np
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lidar_ept import load, blocks
from area import EDGE, FH, FW, FX0, FZ0, PHOTO
OUT, CELL, PX = sys.argv[1], 1.5, PHOTO[2019]
NZ, NX = int(np.ceil(FH / CELL)), int(np.ceil(FW / CELL))
img = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache', 'photo', '2019.npy')).astype(np.float32)
r, nir = img[..., 0], img[..., 3]
rgb = img[..., :3].sum(-1) + 1
ndvi = ndimage.gaussian_filter((nir - r) / (nir + r + 1) + 2 * (3 * img[..., 1] / rgb - 1), 1.0)
i, j = ((np.arange(n) + .5) * CELL / PX - .5 for n in (NZ, NX))
v = ndimage.map_coordinates(ndvi, np.meshgrid(i, j, indexing='ij'), order=1, mode='nearest')
print('greenness percentiles', np.percentile(v, [5, 25, 50, 75, 95]).round(2))
T = -0.27
count = np.zeros(NZ * NX, int)  # ground under tree crowns is in shade in the photo: count it as planted
for b in blocks(500, EDGE):
    P = load(b, 'xzc'); veg = (P['c'] == 4) | (P['c'] == 5)
    k = ((P['z'][veg] - FZ0) / CELL).astype(int).clip(0, NZ - 1) * NX + ((P['x'][veg] - FX0) / CELL).astype(int).clip(0, NX - 1); count += np.bincount(k, minlength=NZ * NX)
crown = ndimage.median_filter((count.reshape(NZ, NX) > 3).astype(np.uint8), 3) > 0
m = ndimage.median_filter(((v > T) | crown).astype(np.uint8), 5).astype(bool)
for a in (m, ~m):  # drop patches under ~100 square meters, green ones and paved ones
    lab, n = ndimage.label(a); size = np.bincount(lab.ravel()); small = (size < 45)[lab] & a; m[small] = ~m[small]
s = np.round(ndimage.gaussian_filter(m.astype(float), 1.1) * 15) * 17
with gzip.GzipFile(OUT, 'wb', 9, mtime=0) as f: f.write(b'GRND' + struct.pack('<IIfff', NX, NZ, FX0, FZ0, CELL) + s.astype('u1').tobytes())
print(f'green: {100 * m.mean():.0f}% of the land, {os.path.getsize(OUT) / 1024:.0f} KB')
if len(sys.argv) > 2:
    from PIL import Image
    Image.fromarray(s.astype('u1')).save(sys.argv[2])

