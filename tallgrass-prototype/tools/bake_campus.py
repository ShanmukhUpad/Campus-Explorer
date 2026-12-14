"""Turn Overture Maps parquet files into one small campus.json for the Tall Grass prototype.

Coordinates become meters around the site centre: x = east, z = south (three.js convention).
Everything is clipped to the site box from sitebox.py (instead of UIUC's 1 km circle).

Usage: python tools/bake_campus.py <folder with buildings/segments/landuse/water .parquet> data/campus.json
"""
import json, math, sys, pyarrow.parquet as pq
from shapely import wkb
from shapely.geometry import Point, Polygon, MultiPolygon, LineString, MultiLineString, mapping
from shapely.ops import transform

from sitebox import LAT, LON, RADIUS, NAME, OUTLINE, to_m, outline_flat

SRC = sys.argv[1]; OUT = sys.argv[2]
circle = OUTLINE  # the clip shape (kept the old name so the rest of the script reads the same)

def cat(c, s):
    if c in ('university','library','school','college') or s == 'education': return 'academic'
    if c in ('parking','garage','garages','carport'): return 'parking'
    if c in ('dormitory','apartments','house','detached','residential','semidetached_house') or s == 'residential': return 'residential'
    if c in ('retail','commercial','office','hotel') or s == 'commercial': return 'commercial'
    if s in ('civic','religious','entertainment','medical') or c in ('church','chapel','stadium','hospital','public'): return 'civic'
    return 'other'

def rings(poly):
    out = []
    for p in (poly.geoms if isinstance(poly, MultiPolygon) else [poly]):
        if p.is_empty or p.area < 4: continue
        p = p.simplify(0.4)
        if p.is_empty: continue
        out.append([[round(v, 1) for xy in p.exterior.coords[:-1] for v in xy]] +
                   [[round(v, 1) for xy in h.coords[:-1] for v in xy] for h in p.interiors])
    return out

def lines(g):
    gs = g.geoms if hasattr(g, 'geoms') else [g]
    return [[round(v, 1) for xy in l.simplify(0.4).coords for v in xy] for l in gs if isinstance(l, LineString) and l.length > 1]

buildings = []
for b in pq.read_table(f'{SRC}/buildings.parquet').to_pylist():
    g = transform(to_m, wkb.loads(b['geometry']))
    if not circle.contains(g.centroid): continue
    h = b['height'] or ((b['num_floors'] or 0) * 3.5) or (7 if b['subtype'] == 'residential' else 3 if b['class'] in ('garage','shed') else 9)
    for r in rings(g):
        buildings.append({'n': (b['names'] or {}).get('primary'), 'h': round(h, 1), 'c': cat(b['class'], b['subtype']),
                          'k': b['class'] or b['subtype'] or 'building', 'r': r})

WIDTH = {'primary': 12, 'secondary': 10, 'tertiary': 8, 'residential': 6, 'unclassified': 6, 'service': 4,
         'footway': 2, 'pedestrian': 3, 'path': 2, 'cycleway': 2, 'steps': 2, 'standard_gauge': 3, 'unknown': 4}
roads = []
for s in pq.read_table(f'{SRC}/segments.parquet').to_pylist():
    g = transform(to_m, wkb.loads(s['geometry'])).intersection(circle)
    if g.is_empty: continue
    k = s['class'] or 'unknown'
    kind = 'rail' if s['subtype'] == 'rail' else 'path' if k in ('footway','pedestrian','path','cycleway','steps') else 'road'
    name = (s['names'] or {}).get('primary')  # street name, for labels (None for most paths and driveways)
    for l in lines(g):
        r = {'t': kind, 'w': WIDTH.get(k, 4), 'p': l}
        if name and kind == 'road': r['n'], r['k'] = name, k
        roads.append(r)

def areas(file, keep):
    out = []
    for a in pq.read_table(f'{SRC}/{file}').to_pylist():
        if not keep(a): continue
        g = transform(to_m, wkb.loads(a['geometry'])).intersection(circle)
        if g.is_empty: continue
        if g.geom_type in ('Polygon', 'MultiPolygon'): out.append(('poly', rings(g)))
        else: out.append(('line', lines(g)))
    return out

grass = [r for kind, rs in areas('landuse.parquet', lambda a: a['subtype'] in ('managed','park','recreation','horticulture','cemetery')) if kind == 'poly' for r in rs]
water_polys, water_lines = [], []
for kind, rs in areas('water.parquet', lambda a: True):
    (water_polys if kind == 'poly' else water_lines).extend(rs)

out = {'name': NAME, 'center': [LAT, LON], 'radius': round(RADIUS, 1), 'outline': outline_flat(), 'source': 'Overture Maps Foundation 2026-11-18.0 (includes OpenStreetMap, ODbL)',
       'buildings': buildings, 'roads': roads, 'grass': grass, 'water': water_polys, 'streams': water_lines}
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print(len(buildings), 'buildings', len(roads), 'road pieces', len(grass), 'grass', len(water_polys), 'water', len(water_lines), 'streams')
