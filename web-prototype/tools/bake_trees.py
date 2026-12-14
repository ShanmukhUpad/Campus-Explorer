"""Fetch campus trees from OpenStreetMap (Overpass API) and save them as data/trees.json.

Output: [[x, z, h], ...] in meters around the Main Quad (same projection as bake_campus.py).
h is the tree's height tag in meters, or 0 when unknown (the app then picks a size).

Only real, individually mapped trees (natural=tree points) are kept. Nothing is invented:
no scattering inside wooded areas and no filling in along tree rows.

Usage: python tools/bake_trees.py data/trees.json
"""
import json, math, sys, time, requests

OUT = sys.argv[1]
LAT, LON, R = 40.1074, -88.2272, 1000.0
KX = math.cos(math.radians(LAT)) * 111320.0
KY = 110540.0
def to_m(lon, lat): return ((lon - LON) * KX, -(lat - LAT) * KY)

QUERY = f'[out:json][timeout:90];node["natural"="tree"](around:{R},{LAT},{LON});out;'
SERVERS = ['https://overpass-api.de/api/interpreter',
           'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
           'https://overpass.kumi.systems/api/interpreter']

def fetch():
    for attempt in range(3):
        for url in SERVERS:
            try:
                r = requests.post(url, data={'data': QUERY}, timeout=120, headers={'User-Agent': 'campus-table-prototype'})
                if r.ok and r.text.lstrip().startswith('{'):
                    return r.json()['elements']
                print('busy:', url, r.status_code)
            except requests.RequestException as e:
                print('failed:', url, e)
        time.sleep(5 * 2 ** attempt)  # back off before trying the servers again
    sys.exit('All Overpass servers busy, try again later.')

def height(tags):
    try: return round(float(tags.get('height', '0').split()[0]), 1)
    except ValueError: return 0

trees = []
for e in fetch():
    x, z = to_m(e['lon'], e['lat'])
    if math.hypot(x, z) <= R: trees.append([round(x, 1), round(z, 1), height(e.get('tags', {}))])

json.dump(trees, open(OUT, 'w'), separators=(',', ':'))
print(len(trees), 'mapped trees written to', OUT)
