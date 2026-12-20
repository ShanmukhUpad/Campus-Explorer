"""Turn the USGS lidar scan of campus into a point cloud the web app can show (data/campus_points.bin.gz).

The steps follow the ArcGIS Pro point cloud workflow (michaelminn.net/tutorials/arcgis-pro-point-clouds), done in
Python instead:
  1. Acquire the data: USGS 3DEP lidar (LAZ), the same source as The National Map downloader. lidar_ept.py fetches
     only the campus part, from the USGS Entwine Point Tiles copy on AWS. Metadata: captured 16 April 2019.
  2. Convert LAS: read the LAZ points (laspy) and reproject them to the app's meters around the Main Quad.
  3. Symbolize: the app shows all points (noise classes 7 and 18 removed) coloured by elevation. Classification and
     return numbers are used here, for the DEM and the statistics, but not shipped to the browser.
  4. Digital elevation model ("LAS Dataset to Raster" with the Ground filter): ground points are binned into a
     2.5 m grid (average elevation per cell); cells with no ground points (under buildings) are filled from the
     nearest ground cells and lightly smoothed. The app can show it as a shaded surface.
  5. LAS dataset statistics: point counts per class and per return, written to data/lidar_statistics.csv.
  6. Thinning for the browser: one point per small 3D cube (voxel) so ~45 million points become ~2.5 million while
     ground, roofs, walls and trees all stay evenly covered.

Output file (gzip): "CPC1", uint32 header length, JSON header (offsets of each array, scales, statistics,
DEM grid), then little-endian arrays:
  x, z int16 decimeters (east, south)   y int16 centimeters above zref (median ground elevation)
  dem uint16 centimeters above dem.min, row-major (z rows, x columns)

Usage: python tools/bake_pointcloud.py data/campus_points.bin.gz data/lidar_statistics.csv
"""
import csv, gzip, json, os, struct, sys
import numpy as np
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lidar_ept import load, DATASET, R

OUT, STATS_CSV = sys.argv[1], sys.argv[2]
TARGET = 2_500_000
CELL = 2.5
CLASS_NAMES = {1: 'Unclassified', 2: 'Ground', 3: 'Low vegetation', 4: 'Medium vegetation', 5: 'High vegetation',
               6: 'Building', 7: 'Low noise', 9: 'Water', 17: 'Bridge deck', 18: 'High noise'}

P = load()
inside = P['x'] ** 2 + P['z'] ** 2 < R ** 2
P = {k: v[inside] for k, v in P.items()}
n_all = len(P['x'])
print(f'{n_all:,} points inside the 1 km circle')

# ---- 5. LAS dataset statistics (all points, before noise removal and thinning) ----------------------------------
area = np.pi * R ** 2
classes = {int(c): int(k) for c, k in zip(*np.unique(P['c'], return_counts=True))}
first = int((P['r'] == 1).sum()); last = int((P['r'] == P['n']).sum()); single = int((P['n'] == 1).sum())
stats = {'points': n_all, 'area_m2': round(area), 'density_per_m2': round(n_all / area, 1),
         'first_return_pct': round(100 * first / n_all, 1), 'last_return_pct': round(100 * last / n_all, 1),
         'single_return_pct': round(100 * single / n_all, 1),
         'ground_pct': round(100 * classes.get(2, 0) / n_all, 1),
         'elevation_m': [round(float(np.percentile(P['h'], 0.1)), 1), round(float(np.percentile(P['h'], 99.9)), 1)],
         'classes': {CLASS_NAMES.get(c, f'Class {c}'): {'code': c, 'points': k, 'pct': round(100 * k / n_all, 2)}
                     for c, k in sorted(classes.items())}}
with open(STATS_CSV, 'w', newline='') as fh:
    w = csv.writer(fh)
    w.writerow(['Category', 'Item', 'Code', 'Points', 'Percent'])
    for name, v in stats['classes'].items(): w.writerow(['Classification', name, v['code'], v['points'], v['pct']])
    for r in range(1, int(P['r'].max()) + 1):
        k = int((P['r'] == r).sum()); w.writerow(['Return', f'Return {r}', r, k, round(100 * k / n_all, 2)])
    w.writerow(['Return', 'First return', '', first, stats['first_return_pct']])
    w.writerow(['Return', 'Last return', '', last, stats['last_return_pct']])
    w.writerow(['Return', 'Single return', '', single, stats['single_return_pct']])
    w.writerow(['Summary', 'All points', '', n_all, 100])
    w.writerow(['Summary', f'Density (points per m2) over {area / 1e6:.2f} km2', '', '', stats['density_per_m2']])
    w.writerow(['Summary', 'Elevation range m (0.1-99.9 pct)', '', '', f"{stats['elevation_m'][0]} - {stats['elevation_m'][1]}"])
    w.writerow(['Source', DATASET['name'], '', '', f"captured {DATASET['captured']}"])

# Noise points (classes 7 and 18: birds, multipath) are not drawn.
keep = ~np.isin(P['c'], (7, 18))
P = {k: v[keep] for k, v in P.items()}

# ---- 4. DEM from the ground points ----------------------------------------------------------------------------
nd = int(round(2 * R / CELL))
g = P['c'] == 2
gx = np.clip(((P['x'][g] + R) / CELL).astype(int), 0, nd - 1); gz = np.clip(((P['z'][g] + R) / CELL).astype(int), 0, nd - 1)
idx = gz * nd + gx
sums = np.bincount(idx, P['h'][g], nd * nd); cnt = np.bincount(idx, minlength=nd * nd)
dem = np.full(nd * nd, np.nan); dem[cnt > 0] = sums[cnt > 0] / cnt[cnt > 0]
dem = dem.reshape(nd, nd)
void = np.isnan(dem)
near = ndimage.distance_transform_edt(void, return_distances=False, return_indices=True)
dem = dem[tuple(near)]                                    # voids take the nearest ground cell's elevation
smooth = ndimage.uniform_filter(dem, 5)
dem = np.where(void, smooth, ndimage.uniform_filter(dem, 3))  # smooth filled areas more than measured ones
print(f'DEM {nd}x{nd} at {CELL} m: {100 * void.mean():.1f}% of cells filled (no ground points: buildings)')

cx, cz = np.meshgrid(np.arange(nd) * CELL - R + CELL / 2, np.arange(nd) * CELL - R + CELL / 2)
zref = float(np.median(dem[cx ** 2 + cz ** 2 < R ** 2]))

# ---- 6. Voxel thinning ----------------------------------------------------------------------------------------------
rng = np.random.default_rng(7)
order = rng.permutation(len(P['x']))
P = {k: v[order] for k, v in P.items()}
def thin(voxel):
    vx = ((P['x'] + R) / voxel).astype(np.int64); vz = ((P['z'] + R) / voxel).astype(np.int64)
    vy = ((P['h'] - zref + 100) / voxel).astype(np.int64)
    return np.unique((vz * 4000 + vx) * 1000 + vy, return_index=True)[1]  # the first (random) point in each voxel
lo_v, hi_v = 0.8, 3.0  # binary search for the voxel size that keeps about TARGET points
for _ in range(6):
    voxel = round((lo_v * hi_v) ** 0.5, 2); first_idx = thin(voxel)
    print(f'  voxel {voxel} m -> {len(first_idx):,} points')
    if abs(len(first_idx) - TARGET) < 0.06 * TARGET: break
    if len(first_idx) > TARGET: lo_v = voxel
    else: hi_v = voxel
sel = np.sort(first_idx)
# Store in spatial order (rows of 8 m strips) so neighbouring values are similar and gzip squeezes them well.
row = ((P['z'][sel] + R) / 8).astype(np.int64)
sel = sel[np.lexsort((P['x'][sel], row))]
n = len(sel)
print(f'voxel {voxel} m: {n:,} points kept')

# ---- encode ---------------------------------------------------------------------------------------------------------
arrays = {
    'x': np.round(P['x'][sel] * 10).astype('<i2'),
    'z': np.round(P['z'][sel] * 10).astype('<i2'),
    'y': np.round((P['h'][sel] - zref) * 100).clip(-32768, 32767).astype('<i2'),
}
dmin = float(dem.min())
arrays['dem'] = np.round((dem - dmin) * 100).astype('<u2').ravel()
header = {'n': n, 'voxel_m': voxel, 'zref': round(zref, 2), 'radius': R, 'source': DATASET, 'stats': stats,
          'scale': {'x': 0.1, 'z': 0.1, 'y': 0.01},
          'dem': {'n': nd, 'cell': CELL, 'origin': [-R, -R], 'min': round(dmin, 2), 'scale': 0.01,
                  'method': 'ground points, binning (average), voids filled from nearest ground'},
          'classes': {str(c): CLASS_NAMES[c] for c in CLASS_NAMES}}
# offsets: arrays start after the header, each aligned to its element size
offsets, pos = {}, 0
for k, a in arrays.items():
    pos = (pos + a.itemsize - 1) // a.itemsize * a.itemsize
    offsets[k] = [pos, a.dtype.str, len(a)]; pos += a.nbytes
header['arrays'] = offsets
hjson = json.dumps(header, separators=(',', ':')).encode()
hjson += b' ' * (-(8 + len(hjson)) % 8)  # keep the data 8-byte aligned
blob = bytearray(b'CPC1' + struct.pack('<I', len(hjson)) + hjson)
base = len(blob); blob += bytes(pos)
for k, a in arrays.items(): blob[base + offsets[k][0]: base + offsets[k][0] + a.nbytes] = a.tobytes()
with gzip.open(OUT, 'wb', compresslevel=9) as fh: fh.write(blob)
print(f'{OUT}: {len(blob) / 1e6:.1f} MB raw, {os.path.getsize(OUT) / 1e6:.1f} MB gzipped; zref {zref:.1f} m')
print(json.dumps({k: v for k, v in stats.items() if k != 'classes'}))
