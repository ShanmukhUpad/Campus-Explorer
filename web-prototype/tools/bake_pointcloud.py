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
  6. Thinning for the browser: one point per small 3D cube (voxel) so 82 million points become a few million while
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
from area import X0, X1, Z0, Z1
from lidar_ept import blocks, load, DATASET

OUT, STATS_CSV = sys.argv[1], sys.argv[2]
VOXEL = 2.3  # m; smaller = more points and a bigger download
CELL = 2.5
CLASS_NAMES = {1: 'Unclassified', 2: 'Ground', 3: 'Low vegetation', 4: 'Medium vegetation', 5: 'High vegetation',
               6: 'Building', 7: 'Low noise', 9: 'Water', 17: 'Bridge deck', 18: 'High noise'}

nx, nz = int(round((X1 - X0) / CELL)), int(round((Z1 - Z0) / CELL))
n_all = first = last = single = 0; classes, returns = np.zeros(256, int), np.zeros(16, int); some = []; rng = np.random.default_rng(7)
sums, cnt = np.zeros(nx * nz), np.zeros(nx * nz); thin = []
for b in blocks(VOXEL * 200):  # whole voxels per block
    P = load(b, 'xzhcrn'); n_all += len(P['x']); classes += np.bincount(P['c'], minlength=256); returns += np.bincount(P['r'], minlength=16)[:16]
    first += int((P['r'] == 1).sum()); last += int((P['r'] == P['n']).sum()); single += int((P['n'] == 1).sum()); some.append(P['h'][::50])
    keep = ~np.isin(P['c'], (7, 18)); x, z, h, c = (P[k][keep] for k in 'xzhc')  # noise points (birds, multipath) are not drawn
    # ---- 4. DEM from the ground points
    g = c == 2; k = np.clip((z[g] - Z0) / CELL, 0, nz - 1).astype(int) * nx + np.clip((x[g] - X0) / CELL, 0, nx - 1).astype(int)
    sums += np.bincount(k, h[g], nx * nz); cnt += np.bincount(k, minlength=nx * nz)
    # ---- 6. Thinning: a random point of every voxel
    o = rng.permutation(len(x)); x, z, h = x[o], z[o], h[o]
    key = (((z - Z0) / VOXEL).astype(np.int64) * 4000 + ((x - X0) / VOXEL).astype(np.int64)) * 1000 + (h / VOXEL).astype(np.int64)
    i = np.unique(key, return_index=True)[1]; thin.append((x[i], z[i], h[i]))
print(f'{n_all:,} points in the rectangle')

# ---- 5. LAS dataset statistics (all points, before noise removal and thinning) ----------------------------------
area = (X1 - X0) * (Z1 - Z0); H = np.concatenate(some)
classes = {int(c): int(classes[c]) for c in np.nonzero(classes)[0]}
stats = {'points': n_all, 'area_m2': round(area), 'density_per_m2': round(n_all / area, 1),
         'first_return_pct': round(100 * first / n_all, 1), 'last_return_pct': round(100 * last / n_all, 1),
         'single_return_pct': round(100 * single / n_all, 1),
         'ground_pct': round(100 * classes.get(2, 0) / n_all, 1),
         'elevation_m': [round(float(np.percentile(H, 0.1)), 1), round(float(np.percentile(H, 99.9)), 1)],
         'classes': {CLASS_NAMES.get(c, f'Class {c}'): {'code': c, 'points': k, 'pct': round(100 * k / n_all, 2)}
                     for c, k in sorted(classes.items())}}
with open(STATS_CSV, 'w', newline='') as fh:
    w = csv.writer(fh)
    w.writerow(['Category', 'Item', 'Code', 'Points', 'Percent'])
    for name, v in stats['classes'].items(): w.writerow(['Classification', name, v['code'], v['points'], v['pct']])
    for r in range(1, int(np.nonzero(returns)[0].max()) + 1):
        k = int(returns[r]); w.writerow(['Return', f'Return {r}', r, k, round(100 * k / n_all, 2)])
    w.writerow(['Return', 'First return', '', first, stats['first_return_pct']])
    w.writerow(['Return', 'Last return', '', last, stats['last_return_pct']])
    w.writerow(['Return', 'Single return', '', single, stats['single_return_pct']])
    w.writerow(['Summary', 'All points', '', n_all, 100])
    w.writerow(['Summary', f'Density (points per m2) over {area / 1e6:.2f} km2', '', '', stats['density_per_m2']])
    w.writerow(['Summary', 'Elevation range m (0.1-99.9 pct)', '', '', f"{stats['elevation_m'][0]} - {stats['elevation_m'][1]}"])
    w.writerow(['Source', DATASET['name'], '', '', f"captured {DATASET['captured']}"])

dem = np.full(nx * nz, np.nan); dem[cnt > 0] = sums[cnt > 0] / cnt[cnt > 0]
dem = dem.reshape(nz, nx)
void = np.isnan(dem)
near = ndimage.distance_transform_edt(void, return_distances=False, return_indices=True)
dem = dem[tuple(near)]                                    # voids take the nearest ground cell's elevation
smooth = ndimage.uniform_filter(dem, 5)
dem = np.where(void, smooth, ndimage.uniform_filter(dem, 3))  # smooth filled areas more than measured ones
print(f'DEM {nx}x{nz} at {CELL} m: {100 * void.mean():.1f}% of cells filled (no ground points: buildings)')

zref = float(np.median(dem))
X, Z, H = (np.concatenate(v) for v in zip(*thin))
# Store in spatial order (rows of 8 m strips) so neighbouring values are similar and gzip squeezes them well.
sel = np.lexsort((X, ((Z - Z0) / 8).astype(np.int64)))
n = len(sel)
print(f'voxel {VOXEL} m: {n:,} points kept')

# ---- encode ---------------------------------------------------------------------------------------------------------
arrays = {
    'x': np.round(X[sel] * 10).astype('<i2'),
    'z': np.round(Z[sel] * 10).astype('<i2'),
    'y': np.round((H[sel] - zref) * 100).clip(-32768, 32767).astype('<i2'),
}
dmin = float(dem.min())
arrays['dem'] = np.round((dem - dmin) * 100).astype('<u2').ravel()
header = {'n': n, 'voxel_m': VOXEL, 'zref': round(zref, 2), 'box': [X0, Z0, X1, Z1], 'source': DATASET, 'stats': stats,
          'scale': {'x': 0.1, 'z': 0.1, 'y': 0.01},
          'dem': {'nx': nx, 'nz': nz, 'cell': CELL, 'origin': [X0, Z0], 'min': round(dmin, 2), 'scale': 0.01,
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
