"""Download the campus lidar points from USGS 3DEP and cache them (shared by measure_lidar.py and bake_pointcloud.py).

Dataset: IL_8County_PlusChampaign_B3_QL1_2019, the City of Champaign-Urbana flight of 16 April 2019 (quality level 1,
classified LAS 1.4 points, public domain). USGS serves 3DEP point clouds as Entwine Point Tiles (EPT) on AWS: an
octree of small LAZ files, so we only fetch the part over campus instead of whole download tiles. It is the same data
The National Map downloader hands out as LAZ tiles.

load() returns a dict of numpy arrays, one entry per point:
  x, z  meters around the Main Quad (x east, z south; same projection as bake_campus.py)
  h     elevation in meters (NAVD88)
  c     ASPRS classification (1 unclassified, 2 ground, 3/4/5 low/medium/high vegetation, 6 building,
        7 low noise, 9 water, 17 bridge deck, 18 high noise)
  i     intensity (laser return strength)
  r, n  return number and number of returns of the pulse (r == 1: first return, r == n: last return)
"""
import io, math, os
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests, laspy

EPT = 'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/IL_8County_PlusChampaign_B3_QL1_2019'
DATASET = {'name': 'USGS 3DEP IL_8County_PlusChampaign_B3_QL1_2019', 'captured': '2019-04-16', 'quality': 'QL1',
           'url': EPT, 'license': 'Public domain (USGS)'}
LAT, LON, R = 40.1074, -88.2272, 1000.0
KX = math.cos(math.radians(LAT)) * 111320.0
KY = 110540.0
MAX_DEPTH = 8  # cube span 128: depth 8 is ~0.9 m point spacing in Web Mercator (~0.7 m on the ground)
CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache', f'lidar_full_d{MAX_DEPTH}.npz')

def merc(lon, lat):  # EPSG:3857
    return lon * 20037508.342789244 / 180, math.log(math.tan((90 + lat) * math.pi / 360)) * 6378137

def to_local(mx, my):  # EPSG:3857 -> meters around the Main Quad
    lon = mx / 20037508.342789244 * 180
    lat = np.degrees(2 * np.arctan(np.exp(my / 6378137)) - math.pi / 2)
    return (lon - LON) * KX, -(lat - LAT) * KY

def download():
    s = requests.Session(); s.headers['User-Agent'] = 'campus-table-prototype'
    meta = s.get(f'{EPT}/ept.json').json()
    b = meta['bounds']; size0 = b[3] - b[0]
    half = (R + 60) / math.cos(math.radians(LAT))  # 1 km circle plus a margin, Mercator stretch included
    cx, cy = merc(LON, LAT); aoi = (cx - half, cy - half, cx + half, cy + half)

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
    print(len(nodes), 'EPT nodes to download')

    def get(key):
        las = laspy.read(io.BytesIO(s.get(f'{EPT}/ept-data/{key}.laz').content))
        mx, my = np.asarray(las.x), np.asarray(las.y)
        k = (mx >= aoi[0]) & (mx <= aoi[2]) & (my >= aoi[1]) & (my <= aoi[3])
        return (mx[k], my[k], np.asarray(las.z)[k], np.asarray(las.classification)[k], np.asarray(las.intensity)[k],
                np.asarray(las.return_number)[k], np.asarray(las.number_of_returns)[k])
    with ThreadPoolExecutor(16) as pool: parts = list(pool.map(get, nodes))
    mx, my, h, c, i, r, n = (np.concatenate([p[j] for p in parts]) for j in range(7))
    x, z = to_local(mx, my)
    os.makedirs(os.path.dirname(CACHE), exist_ok=True)
    np.savez_compressed(CACHE, x=x.astype(np.float32), z=z.astype(np.float32), h=h.astype(np.float32),
                        c=c.astype(np.uint8), i=i.astype(np.uint16), r=r.astype(np.uint8), n=n.astype(np.uint8))

def load():
    if not os.path.exists(CACHE): download()
    d = np.load(CACHE)
    return {k: d[k] for k in d.files}
