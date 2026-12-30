"""Bake where the ground is green (lawns, beds, under trees) and where it is paved, from the 2019 NAIP aerial photo
and, under tree crowns, the lidar scan.

Plants reflect near-infrared strongly, so NDVI = (nir - red) / (nir + red), helped by plain greenness, separates them from
paving. The cut-off sits between OpenStreetMap's lawns and its roads and roofs in this photo. The mask is cleaned
of specks (cars, bushes), softened a little, so the app can draw smooth edges, and stored with 16 levels.
Output data/ground.bin.gz (gzip): "GRND", uint32 size, float32 half width (m), then size x size bytes (rows north to south).

Usage: python tools/bake_ground.py data/ground.bin.gz        (run bake_colors.py first: it downloads the photo)
"""
import gzip, os, struct, sys
import numpy as np
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lidar_ept import load
OUT = sys.argv[1]; SIZE, HALF = 1360, 1020
img = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache', 'naip', 'naip.npz'))['img'].astype(np.float32)
r, nir = img[..., 0], img[..., 3]
rgb = img[..., :3].sum(-1) + 1
ndvi = ndimage.gaussian_filter((nir - r) / (nir + r + 1) + 2 * (3 * img[..., 1] / rgb - 1), 1.0)
k = img.shape[0] / SIZE  # 1.5 m cells; north-south meters differ 0.7% between the two projections
c = (np.arange(SIZE) + .5) / SIZE * 2 * HALF - HALF
i = (c * 1.00705 + HALF) / (2 * HALF) * img.shape[0] - .5; j = (c + HALF) / (2 * HALF) * img.shape[0] - .5
v = ndimage.map_coordinates(ndvi, np.meshgrid(i, j, indexing='ij'), order=1, mode='nearest')
print('greenness percentiles', np.percentile(v, [5, 25, 50, 75, 95]).round(2))
T = -0.27
P = load(); veg = (P['c'] == 4) | (P['c'] == 5)  # ground under tree crowns is in shade in the photo: count it as planted
a, b = (((P[q][veg] + HALF) / (2 * HALF) * SIZE).astype(int).clip(0, SIZE - 1) for q in ('z', 'x'))
crown = ndimage.median_filter((np.bincount(a * SIZE + b, minlength=SIZE * SIZE).reshape(SIZE, SIZE) > 3).astype(np.uint8), 3) > 0
m = ndimage.median_filter(((v > T) | crown).astype(np.uint8), 5).astype(bool)
for a in (m, ~m):  # drop patches under ~100 square meters, green ones and paved ones
    lab, n = ndimage.label(a); size = np.bincount(lab.ravel()); small = (size < 45)[lab] & a; m[small] = ~m[small]
s = np.round(ndimage.gaussian_filter(m.astype(float), 1.1) * 15) * 17
with gzip.GzipFile(OUT, 'wb', 9, mtime=0) as f: f.write(b'GRND' + struct.pack('<If', SIZE, HALF) + s.astype('u1').tobytes())
g = np.hypot(*np.meshgrid(c, c)) < 1000
print(f'green: {100 * m[g].mean():.0f}% of the circle, {os.path.getsize(OUT) / 1024:.0f} KB')
try:
    from PIL import Image
    Image.fromarray(s[380:1000, 380:1000].astype('u1')).save(sys.argv[2])
except (ImportError, IndexError): pass
