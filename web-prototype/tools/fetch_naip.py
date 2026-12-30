"""Download the campus part of public-domain USGS/USDA NAIP aerial photos and line them up with our map meters.

2019 (September, 0.6 m) for roof colors and lawns; 2023 (11 August, 0.3 m) and 2025 (14 September, 0.6 m) for trees.
Source: Microsoft Planetary Computer (free, no account).
Output: tools/.cache/photo/<year>.npy = rows x columns x 4 bytes (red, green, blue, near-infrared), north to south, covering
the photo frame of area.py: pixel (i, j) is at x = FX0 + (j + .5) * p, z = FZ0 + (i + .5) * p, with p from area.PHOTO.

Usage: python tools/fetch_naip.py [2019 2023 2025]        (needs: pip install rasterio)
"""
import json, os, sys, urllib.request
import numpy as np, rasterio
from rasterio.transform import Affine
from rasterio.warp import Resampling, reproject, transform_bounds
from rasterio.windows import from_bounds
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from area import FH, FW, FX0, FZ0, KX, KY, PHOTO, lonlat

DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache', 'photo')
size = lambda p: (int(np.ceil(FH / p)), int(np.ceil(FW / p)))

def planetary(year):
    API = 'https://planetarycomputer.microsoft.com/api/'
    def get(path, body=None):
        head = {'User-Agent': 'campus-table-prototype', 'Content-Type': 'application/json'}
        return json.load(urllib.request.urlopen(urllib.request.Request(API + path, body and json.dumps(body).encode(), head), timeout=60))
    p = PHOTO[year]; h, w = size(p); west, north = lonlat(FX0, FZ0); east, south = lonlat(FX0 + w * p, FZ0 + h * p); img = np.zeros((4, h, w), 'u1')
    found = get('stac/v1/search', {'collections': ['naip'], 'bbox': [west, south, east, north], 'limit': 50})['features']
    for photo in (f for f in found if f['properties']['datetime'].startswith(str(year))):
        href = get('sas/v1/sign?href=' + photo['assets']['image']['href'])['href']; print(photo['id'], photo['properties']['datetime'][:10])
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR'), rasterio.open(href) as r:
            b = transform_bounds('EPSG:4326', r.crs, west, south, east, north)
            win = from_bounds(b[0] - 20, b[1] - 20, b[2] + 20, b[3] + 20, r.transform).round_offsets().round_lengths().intersection(rasterio.windows.Window(0, 0, r.width, r.height))
            one = np.zeros_like(img); reproject(r.read(window=win), one, src_transform=r.window_transform(win), src_crs=r.crs, dst_crs='EPSG:4326',
                      dst_transform=Affine(p / KX, 0, west, 0, -p / KY, north), resampling=Resampling.bilinear)
            img = np.where(img.any(0), img, one)
    return img.transpose(1, 2, 0)

if __name__ == '__main__':
    os.makedirs(DIR, exist_ok=True)
    for year in map(int, sys.argv[1:] or PHOTO):
        img = planetary(year); np.save(os.path.join(DIR, f'{year}.npy'), img)
        print(year, img.shape, f'{100 * (img.any(-1)).mean():.1f}% covered', flush=True)
