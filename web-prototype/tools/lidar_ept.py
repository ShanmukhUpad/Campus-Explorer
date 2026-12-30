"""Download the campus lidar points from USGS 3DEP and cache them (shared by all scripts that measure from the scan).

Dataset: IL_8County_PlusChampaign_B3_QL1_2019, the City of Champaign-Urbana flight of 16 April 2019 (quality level 1,
classified LAS 1.4 points, public domain). USGS serves 3DEP point clouds as Entwine Point Tiles (EPT) on AWS: an
octree of small LAZ files, so we only fetch the part over campus instead of whole download tiles. It is the same data
The National Map downloader hands out as LAZ tiles.

load(box) returns a dict of numpy arrays, one entry per point, for box = (x0, z0, x1, z1) or everything:
  x, z  meters around the Main Quad (x east, z south; see area.py)
  h     elevation in meters (NAVD88)
  c     ASPRS classification (1 unclassified, 2 ground, 3/4/5 low/medium/high vegetation, 6 building,
        7 low noise, 9 water, 17 bridge deck, 18 high noise)
  i     intensity (laser return strength)
  r, n  return number and number of returns of the pulse (r == 1: first return, r == n: last return)
The cache is one plain file per field, sorted by 100 m tile, so a script can read a block at a time without
filling the memory (about 100 million points).
"""
import io, math, os
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests
from area import LAT, LON, KX, KY, X0, Z0, X1, Z1

EPT = 'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/IL_8County_PlusChampaign_B3_QL1_2019'
DATASET = {'name': 'USGS 3DEP IL_8County_PlusChampaign_B3_QL1_2019', 'captured': '2019-04-16', 'quality': 'QL1',
           'url': EPT, 'license': 'Public domain (USGS)'}
MAX_DEPTH = 8  # cube span 128: depth 8 is ~0.9 m point spacing in Web Mercator (~0.7 m on the ground)
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache', f'lidar_d{MAX_DEPTH}')
PAD, TILE = 60.0, 100.0  # margin around the area, tile size (m)
NX, NZ = (int(math.ceil((v + 2 * PAD) / TILE)) for v in (X1 - X0, Z1 - Z0))
FIELDS = {'x': 'f4', 'z': 'f4', 'h': 'f4', 'c': 'u1', 'i': 'u2', 'r': 'u1', 'n': 'u1'}

def merc(lon, lat):  # EPSG:3857
    return lon * 20037508.342789244 / 180, math.log(math.tan((90 + lat) * math.pi / 360)) * 6378137

def to_local(mx, my):  # EPSG:3857 -> meters around the Main Quad
    lon = mx / 20037508.342789244 * 180
    lat = np.degrees(2 * np.arctan(np.exp(my / 6378137)) - math.pi / 2)
    return (lon - LON) * KX, -(lat - LAT) * KY

def tile_of(x, z):
    return ((z - Z0 + PAD) / TILE).astype(np.int64) * NX + ((x - X0 + PAD) / TILE).astype(np.int64)

def download():
    import laspy
    s = requests.Session(); s.headers['User-Agent'] = 'campus-table-prototype'
    s.mount('https://', requests.adapters.HTTPAdapter(pool_maxsize=16, max_retries=4))
    b = s.get(f'{EPT}/ept.json').json()['bounds']; size0 = b[3] - b[0]
    lon = lambda x: LON + x / KX; lat = lambda z: LAT - z / KY
    lo, hi = merc(lon(X0 - PAD), lat(Z1 + PAD)), merc(lon(X1 + PAD), lat(Z0 - PAD)); aoi = (*lo, *hi)

    def hierarchy(key): return s.get(f'{EPT}/ept-hierarchy/{key}.json').json()
    nodes, todo = [], hierarchy('0-0-0-0')
    while todo:
        sub = {}
        for key, count in todo.items():
            d, x, y, _ = map(int, key.split('-'))
            if d > MAX_DEPTH: continue
            size = size0 / 2 ** d; x0, y0 = b[0] + x * size, b[1] + y * size
            if x0 > aoi[2] or x0 + size < aoi[0] or y0 > aoi[3] or y0 + size < aoi[1]: continue
            if count == -1: sub.update(hierarchy(key))  # this branch lives in its own hierarchy file
            elif count > 0: nodes.append(key)
        todo = {k: v for k, v in sub.items() if k not in nodes}
    print(len(nodes), 'EPT nodes to download', flush=True); done = [0]

    def get(key):
        r = s.get(f'{EPT}/ept-data/{key}.laz'); r.raise_for_status(); las = laspy.read(io.BytesIO(r.content))
        x, z = to_local(np.asarray(las.x), np.asarray(las.y))
        k = (x >= X0 - PAD) & (x < X1 + PAD) & (z >= Z0 - PAD) & (z < Z1 + PAD); done[0] += 1
        if done[0] % 200 == 0: print(done[0], flush=True)
        part = dict(x=x, z=z, h=las.z, c=las.classification, i=las.intensity, r=las.return_number, n=las.number_of_returns)
        return {f: np.asarray(v)[k].astype(FIELDS[f]) for f, v in part.items()}
    with ThreadPoolExecutor(12) as pool: parts = list(pool.map(get, nodes))
    t = np.concatenate([tile_of(p['x'], p['z']) for p in parts]); order = np.argsort(t, kind='stable')
    os.makedirs(CACHE, exist_ok=True)
    np.save(os.path.join(CACHE, 'start.npy'), np.searchsorted(t[order], np.arange(NX * NZ + 1))); del t
    for f in FIELDS:
        np.save(os.path.join(CACHE, f + '.npy'), np.concatenate([p.pop(f) for p in parts])[order])
    print(f'{len(order):,} points kept')

def load(box=None, fields='xzhcirn'):
    if not os.path.exists(os.path.join(CACHE, 'n.npy')): download()
    start = np.load(os.path.join(CACHE, 'start.npy')); d = {f: np.load(os.path.join(CACHE, f + '.npy'), mmap_mode='r') for f in fields}
    if box is None: return {f: np.array(v) for f, v in d.items()}
    x0, z0, x1, z1 = box; i0, i1 = (min(NX - 1, max(0, int((v - X0 + PAD) // TILE))) for v in (x0, x1))
    j0, j1 = (min(NZ - 1, max(0, int((v - Z0 + PAD) // TILE))) for v in (z0, z1))
    rows = [slice(start[j * NX + i0], start[j * NX + i1 + 1]) for j in range(j0, j1 + 1)]
    p = {f: np.concatenate([v[r] for r in rows]) for f, v in d.items()}
    k = (p['x'] >= x0) & (p['x'] < x1) & (p['z'] >= z0) & (p['z'] < z1)
    return {f: v[k] for f, v in p.items()}

def blocks(size=500.0, pad=0.0):
    """The area (and pad meters around it) cut into blocks, for scripts that work through it piece by piece."""
    z = Z0 - pad
    while z < Z1 + pad:
        x = X0 - pad
        while x < X1 + pad: yield x, z, min(x + size, X1 + pad), min(z + size, Z1 + pad); x += size
        z += size

if __name__ == '__main__': print(f"{len(load(fields='c')['c']):,} points")
