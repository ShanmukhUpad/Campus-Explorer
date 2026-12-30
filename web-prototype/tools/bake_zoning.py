"""City of Champaign zoning areas on the table: code, name, height limit, setbacks. Urbana publishes no open layer we could use, so
places outside these areas are 'not checked'. Limits are stored as published (feet), with the section of the city code they come from.

Output data/zoning.json: [{c: code, n: name, h: height limit ft or null, st: storeys or null, f, s, r: front, side street and rear setback ft or null, far, q: code section, p: [rings]}]
Usage: python tools/fetch_streets.py && python tools/bake_zoning.py data/zoning.json
"""
import json, os, re, sys
from shapely.geometry import Polygon
from area import AREA, to_m as to
num = lambda s: float(m[0].replace(',', '')) if s and (m := re.search(r'[\d,.]*\d', s)) else None
out = []; table = AREA.buffer(20)
for f in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache', 'streets', 'zoning.json'), encoding='utf8')):
    a = f['attributes']; whole = None
    for r in f['geometry']['rings']:
        q = Polygon([to(*p[:2]) for p in r]).buffer(0); whole = q if whole is None else whole.symmetric_difference(q)
    whole = whole.intersection(table).simplify(0.3)
    if whole.area < 20: continue
    rings = [[round(v, 1) for p in ring.coords[:-1] for v in p] for g in getattr(whole, 'geoms', [whole]) if g.geom_type == 'Polygon' for ring in (g.exterior, *g.interiors)]
    out.append({'c': a['ZONE_CODE'], 'n': a['ZONE_DESC'], 'h': num(a['HEIGHT_FT']), 'st': num(a['HEIGHT_ST']), 'f': num(a['FRONT_MIN']), 's': num(a['SIDE_STREET']), 'r': num(a['REAR_INTERIOR']), 'far': num(a['FAR']), 'q': a['STANDARDS'], 'p': rings})
json.dump(out, open(sys.argv[1], 'w', encoding='utf8'), separators=(',', ':'), ensure_ascii=False); print(len(out), 'areas', os.path.getsize(sys.argv[1]) // 1024, 'KB')
seen = {}
for z in out: seen.setdefault(z['c'], (z['n'], z['h'], z['st'], z['f'], z['s'], z['r'], z['far'], z['q']))
for k, v in seen.items(): print(k, v)
