"""Fetch building footprints and their floor/height tags from OpenStreetMap (Overpass API).

Overture's copy of OSM is older and the main bake only keeps a few fields, so this pulls the current tags
(building:levels, height, ...) straight from OSM. enrich_buildings.py matches them to campus.json footprints.

Output: data/osm_buildings.json = [{"id": "way/123", "tags": {...}, "rings": [[x, z, x, z, ...], ...]}, ...]
in meters around the Main Quad (same projection as bake_campus.py). Only outer rings are kept.

Usage: python tools/fetch_osm_levels.py data/osm_buildings.json
"""
import json, math, sys, time, requests
from shapely.geometry import LineString
from shapely.ops import polygonize, unary_union

OUT = sys.argv[1]
LAT, LON, R = 40.1074, -88.2272, 1000.0
KX = math.cos(math.radians(LAT)) * 111320.0
KY = 110540.0
def to_m(lon, lat): return ((lon - LON) * KX, -(lat - LAT) * KY)

FETCH_R = R + 150  # a little extra so buildings straddling the circle edge are complete
QUERY = (f'[out:json][timeout:120];(way["building"](around:{FETCH_R},{LAT},{LON});'
         f'relation["building"](around:{FETCH_R},{LAT},{LON}););out geom;')
SERVERS = ['https://overpass-api.de/api/interpreter',
           'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
           'https://overpass.kumi.systems/api/interpreter']
KEEP = ('name', 'building', 'building:levels', 'building:levels:underground', 'roof:levels', 'height', 'min_height',
        'building:min_level', 'roof:height', 'wikidata', 'wikipedia', 'start_date', 'ref')

def fetch():
    for attempt in range(3):
        for url in SERVERS:
            try:
                r = requests.post(url, data={'data': QUERY}, timeout=180, headers={'User-Agent': 'campus-table-prototype'})
                if r.ok and r.text.lstrip().startswith('{'):
                    return r.json()['elements']
                print('busy:', url, r.status_code)
            except requests.RequestException as e:
                print('failed:', url, e)
        time.sleep(5 * 2 ** attempt)
    sys.exit('All Overpass servers busy, try again later.')

def ring(pts): return [round(v, 2) for p in pts for v in to_m(p['lon'], p['lat'])]

out = []
for e in fetch():
    tags = {k: v for k, v in e.get('tags', {}).items() if k in KEEP}
    if e['type'] == 'way':
        g = e.get('geometry') or []
        if len(g) >= 4 and g[0] == g[-1]: out.append({'id': f"way/{e['id']}", 'tags': tags, 'rings': [ring(g[:-1])]})
    else:  # multipolygon relation: stitch the outer ways together
        lines = [LineString([to_m(p['lon'], p['lat']) for p in m['geometry']])
                 for m in e.get('members', []) if m.get('role') == 'outer' and m.get('geometry')]
        polys = list(polygonize(unary_union(lines))) if lines else []
        rings = [[round(v, 2) for xy in p.exterior.coords[:-1] for v in xy] for p in polys]
        if rings: out.append({'id': f"relation/{e['id']}", 'tags': tags, 'rings': rings})

json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print(len(out), 'OSM buildings;', sum('building:levels' in b['tags'] for b in out), 'with building:levels;',
      sum('height' in b['tags'] for b in out), 'with height')
