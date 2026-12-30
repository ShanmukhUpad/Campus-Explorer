"""Download the campus part of a public-domain USGS/USDA NAIP aerial photo and line it up with our map meters.

Source: Microsoft Planetary Computer (free, no account). Years with 4 bands (red, green, blue, near-infrared):
2025 (14 September, 0.6 m), 2023 (11 August, 0.3 m), 2021, 2019.
Output: .npz with img = N x N x 4 bytes, covering 2,040 x 2,040 m around the Main Quad, rows north to south.

Usage: python tools/fetch_naip.py 2023 6800 tools/.cache/naip2023/img.npz
       python tools/fetch_naip.py 2025 3400 tools/.cache/naip2025/img.npz        (needs: pip install rasterio)
"""
import json, os, sys, urllib.request
import numpy as np, rasterio
from rasterio.transform import Affine
from rasterio.warp import Resampling, reproject, transform_bounds
from rasterio.windows import from_bounds
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lidar_ept import LAT, LON, KX, KY

year, N, out, HALF = sys.argv[1], int(sys.argv[2]), sys.argv[3], 1020
API = 'https://planetarycomputer.microsoft.com/api/'

def get(path, body=None):
    head = {'User-Agent': 'campus-table-prototype', 'Content-Type': 'application/json'}
    return json.load(urllib.request.urlopen(urllib.request.Request(API + path, body and json.dumps(body).encode(), head), timeout=60))

found = get('stac/v1/search', {'collections': ['naip'], 'intersects': {'type': 'Point', 'coordinates': [LON, LAT]}, 'limit': 50})['features']
photo = next(f for f in found if f['properties']['datetime'].startswith(year))
href = get('sas/v1/sign?href=' + photo['assets']['image']['href'])['href']
west, east, south, north = LON - HALF / KX, LON + HALF / KX, LAT - HALF / KY, LAT + HALF / KY
img = np.zeros((4, N, N), 'u1')
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR'), rasterio.open(href) as r:
    b = transform_bounds('EPSG:4326', r.crs, west, south, east, north)
    w = from_bounds(b[0] - 20, b[1] - 20, b[2] + 20, b[3] + 20, r.transform).round_offsets().round_lengths()
    reproject(r.read(window=w), img, src_transform=r.window_transform(w), src_crs=r.crs, dst_crs='EPSG:4326',
              dst_transform=Affine((east - west) / N, 0, west, 0, (south - north) / N, north), resampling=Resampling.bilinear)
os.makedirs(os.path.dirname(out) or '.', exist_ok=True)
np.savez_compressed(out, img=img.transpose(1, 2, 0)); print(photo['id'], img.shape)
