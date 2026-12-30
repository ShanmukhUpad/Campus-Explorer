"""Download the open street and zoning data that bake_streets.py and bake_zoning.py use, into tools/.cache/streets/.

  osm.json       streets, crossings, signals and stop signs (OpenStreetMap contributors, ODbL)
  pavement.json  measured outlines of the street surface (City of Champaign GIS open data)
  zoning.json    zoning areas with height limits and setbacks (City of Champaign GIS open data)
  aadt.json      average cars per day (Illinois Department of Transportation)

Usage: python tools/fetch_streets.py [name ...]   (default: everything that is not there yet)
"""
import json, os, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from area import bbox
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache', 'streets'); os.makedirs(OUT, exist_ok=True)
W, S, E, N = bbox(60); BOX, HEAD = f'{W},{S},{E},{N}', {'User-Agent': 'campus-table-prototype'}
CITY = 'https://gisportal.champaignil.gov/ms/rest/services/Open_Data/Open_Data/MapServer/'
STATE = 'https://gis1.dot.illinois.gov/arcgis/rest/services/AdministrativeData/AADT_Historical/MapServer/2025'
OSM = f'''[out:json][timeout:60][bbox:{S},{W},{N},{E}];(way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|busway|pedestrian)(_link)?$"];
node["highway"~"crossing|traffic_signals|stop|give_way|mini_roundabout"];);out body;>;out skel qt;'''

def get(url, data=None):
    with urllib.request.urlopen(urllib.request.Request(url, data, HEAD), timeout=90) as r: return json.load(r)
def layer(url):  # all features in the box, page by page
    out, step = [], 1000
    while True:
        q = dict(where='1=1', geometry=BOX, geometryType='esriGeometryEnvelope', inSR=4326, outSR=4326, spatialRel='esriSpatialRelIntersects', outFields='*', returnGeometry='true', f='json', resultOffset=len(out), resultRecordCount=step)
        d = get(url + '/query?' + urllib.parse.urlencode(q))
        if 'error' in d: raise RuntimeError(d['error'])
        out += d['features']
        if not d.get('exceededTransferLimit') or not d['features']: return out
def osm():
    for host in ('https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'):
        try: return get(host, urllib.parse.urlencode({'data': OSM}).encode())
        except Exception as e: err = e
    raise err
JOBS = {'osm': osm, 'pavement': lambda: layer(CITY + '32'), 'zoning': lambda: layer(CITY + '15'), 'aadt': lambda: layer(STATE)}
def run(name):
    f = os.path.join(OUT, name + '.json'); d = JOBS[name](); json.dump(d, open(f, 'w', encoding='utf8')); return f"{name}: {len(d['elements'] if name == 'osm' else d)} items, {os.path.getsize(f) // 1024} KB"
if __name__ == '__main__':
    want = sys.argv[1:] or [n for n in JOBS if not os.path.exists(os.path.join(OUT, n + '.json'))]
    with ThreadPoolExecutor(4) as ex:
        for r in ex.map(run, want): print(r)
