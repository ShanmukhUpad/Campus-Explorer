"""Give every building in campus.json the best floor count and height we can back up, and say where each came from.

Run after bake_campus.py, fetch_uiuc_floors.py, fetch_osm_levels.py and measure_lidar.py.

Floors (f = floors at or above ground, ground floor included; fb = levels below ground), first source that has it:
  uiuc  UIUC Facilities & Services floor list (Archibus), data/uiuc_floors.json. Penthouses, attics, mezzanines,
        roofs and library stack decks are not floors. Leased entries are skipped (they may list only the rented floors).
        fg = 1 when the list has a "Ground" floor below "First" (so f = ground floor + floors 1..n).
  web   hand-checked published figure with its source URL, tools/floors_lookup.csv
  osm   OpenStreetMap building:levels (+ building:levels:underground), data/osm_buildings.json
  est   estimate: measured lidar roof height / typical storey height for that building type (calibrated below from
        the buildings that have both a real floor count and a lidar height). Shown as "about N floors".
Height (h, meters, hs = source):
  lidar  measured from the April 2019 USGS lidar (data/lidar_heights.json), unless the building was not finished yet
  osm    OpenStreetMap height tag
  web    published height from tools/floors_lookup.csv
  floors real floor count x typical floor-to-roof height for that building type
  overture  the height already in campus.json (Overture Maps; may be an estimate) when nothing better exists

Usage: python tools/enrich_buildings.py data/campus.json
"""
import csv, json, math, os, re, sys
from collections import Counter, defaultdict
from statistics import median
import shapely
from shapely.geometry import Point, Polygon

CAMPUS = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, '..', 'data')
data = json.load(open(CAMPUS, encoding='utf8'))
B = data['buildings']
# Names people use today, where the facilities list and OpenStreetMap still carry the old one (housing.illinois.edu).
TODAY = {'Food Service Building': 'Illinois Street Residence Halls (ISR)'}
for b in B: b['n'] = {v: k for k, v in TODAY.items()}.get(b['n'], b['n'])  # so running this again finds the same records
uiuc = json.load(open(os.path.join(DATA, 'uiuc_floors.json')))
osm = json.load(open(os.path.join(DATA, 'osm_buildings.json'), encoding='utf8'))
# Listed under the old Hydrosystems Laboratory's year (1970), but the scan caught its new wing as an unfinished shell.
HALF_BUILT = {'Civil and Environmental Engineering Building'}
lidar = json.load(open(os.path.join(DATA, 'lidar_heights.json')))
lookup = {}
with open(os.path.join(HERE, 'floors_lookup.csv'), newline='', encoding='utf-8') as fh:
    for row in csv.DictReader(r for r in fh if not r.startswith('#')):
        lookup[row['name'].strip()] = row

def poly(r):
    return Polygon(list(zip(r[0][0::2], r[0][1::2])), [list(zip(h[0::2], h[1::2])) for h in r[1:]]).buffer(0)
polys = [poly(b['r']) for b in B]
assert len(lidar) == len(B) and all(abs(l['c'][0] - p.centroid.x) < 0.2 and abs(l['c'][1] - p.centroid.y) < 0.2
                                    for l, p in zip(lidar, polys)), 'lidar_heights.json is stale: re-run measure_lidar.py'

def words(s): return set(re.findall(r'[a-z0-9]+', (s or '').lower())) - {'the', 'of', 'and', 'hall', 'building', 'center', 'for', 'a'}
def similar(a, b):
    wa, wb = words(a), words(b)
    return len(wa & wb) / max(1, min(len(wa), len(wb))) if wa and wb else 0

# ---- UIUC official floor lists -------------------------------------------------------------------------------
ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh',
       'twelfth', 'thirteenth', 'fourteenth', 'fifteenth']
ABOVE = set(ORD) | {'ground', 'main'}
BELOW = {'basement', 'sub-basement', 'sub basement'}
NOT_FLOOR = re.compile(r'penthouse|attic|mezz|roof|deck|balcony|machine|mechanical|fan room|elevator|platform|garage|booth|grid|foundation')
def uiuc_levels(floors):
    above = below = odd = 0
    names = {n.strip().lower() for _, n in floors}
    for _, name in floors:
        n = name.strip().lower()
        if n in ABOVE: above += 1
        elif n in BELOW: below += 1
        elif not NOT_FLOOR.search(n): odd += 1  # named levels like "Stage", "Upper Concourse": no clean floor count
    starts = 'first' in names or 'ground' in names  # a list like just "Fourth" is a part of a building, not all of it
    return (above, below, int('ground' in names and 'first' in names)) if above and odd == 0 and starts else None

ubl = [u for u in uiuc if u['floors'] and u.get('own') != 'Leased']
upts = [Point(u['x'], u['z']) for u in ubl]
utree = shapely.STRtree(upts)
def plausible(name, u, inside):
    sim = similar(name, u['name'])
    if u.get('own') is None and sim < 0.6: return False  # not on today's building list (sold or demolished): name must match
    if name and u['name'] and not u['name'][0].isdigit() and sim == 0: return False  # both named, nothing in common
    return inside or sim >= 0.6
def match_uiuc(i):
    p, name = polys[i], B[i]['n']
    inside = [j for j in utree.query(p) if p.contains(upts[j])]
    near = [j for j in utree.query(p.buffer(30)) if j not in inside]
    cands = [(2 + similar(name, ubl[j]['name']), j) for j in inside if plausible(name, ubl[j], True)]
    cands += [(similar(name, ubl[j]['name']), j) for j in near if plausible(name, ubl[j], False)]
    if not cands: return None
    if len(inside) > 1 and name:  # several University buildings inside one footprint: need a name match
        cands = [c for c in cands if c[0] >= 2.5] or cands
    return ubl[max(cands)[1]]

# ---- OSM ----------------------------------------------------------------------------------------------------------
opolys = [Polygon(list(zip(o['rings'][0][0::2], o['rings'][0][1::2]))).buffer(0) for o in osm]
otree = shapely.STRtree(opolys)
def match_osm(i):
    p = polys[i]; best, score = None, 0
    for j in otree.query(p):
        q = opolys[j]
        iou = p.intersection(q).area / max(1e-9, p.union(q).area)
        if iou < 0.5 and not q.contains(p.representative_point()): continue
        if iou > score or best is None: best, score = j, max(iou, 0.01)
    return osm[best]['tags'] if best is not None else {}

def num(v):
    try: return float(str(v).split(';')[0].replace('m', '').strip())
    except (TypeError, ValueError): return None

# ---- pass 1: collect sources --------------------------------------------------------------------------------------
rows = []
for i, b in enumerate(B):
    u, t, l = match_uiuc(i), match_osm(i), lidar[i]
    web = lookup.get(b['n'] or '')
    r = {'i': i, 'cat': b['c'], 'kind': b['k'], 'uiuc': u, 'osm': t, 'web': web, 'lidar': l}
    f = fb = fs = None; fg = 0
    lv = uiuc_levels(u['floors']) if u else None
    if lv: (f, fb, fg), fs = lv, 'uiuc'
    elif web and web.get('floors'): f, fb, fs = int(web['floors']), int(web.get('below') or 0), 'web'
    elif num(t.get('building:levels')): f, fb, fs = int(num(t['building:levels'])), int(num(t.get('building:levels:underground')) or 0), 'osm'
    if fs == 'osm' and l['ok'] and l['mid'] and l['mid'] / f > (6 if b['c'] == 'residential' else 9):
        r['osm_rejected'] = f'OSM building:levels {f} but lidar roof {l["mid"]} m'; f = fb = fs = None
    r.update(f=f, fb=fb, fs=fs, fg=fg)
    # Lidar is used unless the building was unfinished in April 2019: too little roof, or far too low for its floors. A
    # building known to be older than the scan keeps its measured height: a low main roof then just means a wide low part
    # beside a taller one, or a floor list that belongs to the whole complex (Lincoln/Allen Dining Hall).
    year = str((u or {}).get('year') or ''); old = year.isdigit() and int(year) <= 2017 and l['cover'] >= 0.85
    lid_ok = l['ok'] and l['top'] is not None and l['top'] >= 2
    r['low'] = bool(lid_ok and f and l['mid'] / f < 2.3)
    if b['n'] in HALF_BUILT: lid_ok = False; r['lidar_note'] = 'half built in April 2019'
    if r['low'] and not old: lid_ok = False; r['lidar_note'] = 'too low for its floors (built after 2019?)'
    r['lid_ok'] = lid_ok
    rows.append(r)

# ---- calibrate storey heights per category from buildings with both real floors and lidar ------------------------
per_mid, per_top = defaultdict(list), defaultdict(list)
for r in rows:
    c = polys[r['i']].centroid  # campus proper only: strip malls and houses farther out are built differently
    if r['fs'] and r['lid_ok'] and not r['low'] and r['f'] >= 1 and math.hypot(c.x, c.y) < 1000:
        per_mid[r['cat']].append(r['lidar']['mid'] / r['f']); per_top[r['cat']].append(r['lidar']['top'] / r['f'])
allmid = [v for vs in per_mid.values() for v in vs]; alltop = [v for vs in per_top.values() for v in vs]
STOREY = {c: median(per_mid[c]) if len(per_mid[c]) >= 8 else median(allmid) for c in set(b['c'] for b in B)}
TOPPER = {c: median(per_top[c]) if len(per_top[c]) >= 8 else median(alltop) for c in set(b['c'] for b in B)}
NO_FLOORS = {'roof', 'carport', 'shelter', 'canopy', 'bridge', 'tower', 'stadium', 'grandstand', 'construction'}

LOW = {'shelter': 2.7, 'roof': 4.5}  # bus shelters and open roofs nobody measured: a usual height (Overture fills in 9 m)

# ---- pass 2: write ----------------------------------------------------------------------------------------------
disagree = []
for r in rows:
    b, l, t, web = B[r['i']], r['lidar'], r['osm'], r['web']
    old = b['h']
    if r['lid_ok']: h, hs = l['top'], 'lidar'
    elif num(t.get('height')): h, hs = num(t['height']), 'osm'
    elif web and num(web.get('height_m')): h, hs = num(web['height_m']), 'web'
    elif r['f']: h, hs = round(r['f'] * TOPPER[r['cat']], 1), 'floors'
    elif b['k'] in LOW: h, hs = LOW[b['k']], 'typ'
    else: h, hs = old, 'overture'
    if r['lid_ok'] and num(t.get('height')) and abs(num(t['height']) - l['top']) > 0.3 * l['top']:
        disagree.append((b['n'], f"OSM height {t['height']} vs lidar {l['top']}"))
    if r['fs'] in ('uiuc',) and num(t.get('building:levels')) and int(num(t['building:levels'])) != r['f']:
        disagree.append((b['n'], f"UIUC {r['f']} floors (incl. ground) vs OSM building:levels {t['building:levels']}"))
    f, fs, fb = r['f'], r['fs'], r['fb']
    if not f and b['k'] not in NO_FLOORS:
        base = l['mid'] if r['lid_ok'] else None
        if base: f, fs = max(1, round(base / STOREY[r['cat']])), 'est'
    for k in ('f', 'fs', 'fb', 'fg', 'hs', 'y', 'id'): b.pop(k, None)
    b['h'] = round(max(2.0, h), 1); b['hs'] = hs
    if f: b['f'] = int(f); b['fs'] = fs
    if fb: b['fb'] = int(fb)
    if r['fg'] and fs == 'uiuc': b['fg'] = 1
    if r['lid_ok'] and f and fs != 'est' and not 1.8 <= l['mid'] / f <= 9:
        disagree.append((b['n'], f"{f} floors ({fs}) but lidar roof {l['mid']} m: check the match"))
    u = r['uiuc']
    if u and u.get('year') and str(u['year']).isdigit(): b['y'] = int(u['year'])
    if u: b['id'] = u['id']  # UIUC building number

data['heights'] = ('Floors: UIUC Facilities & Services (Archibus), OpenStreetMap building:levels, published sources '
                   '(tools/floors_lookup.csv), else estimated. Heights: USGS 3DEP lidar, April 2019 '
                   '(IL_8County_PlusChampaign_B3_QL1_2019), else OSM/published, else floors x typical storey.')
for b in B:
    b['n'] = TODAY.get(b['n'], b['n'])
    if b['n'] == 'Illinois Street Residence Halls (ISR)': b['c'], b['yr'] = 'residential', 2020  # yr: rebuilt (fs.illinois.edu)
json.dump(data, open(CAMPUS, 'w', encoding='utf8'), separators=(',', ':'), ensure_ascii=False)

# ---- report ---------------------------------------------------------------------------------------------------------
print('storey height used for estimates (median lidar roof / floors):',
      {c: round(v, 2) for c, v in sorted(STOREY.items())}, '\nroof height per floor:', {c: round(v, 2) for c, v in sorted(TOPPER.items())})
print('floors source:', Counter(b.get('fs', 'none') for b in B))
print('height source:', Counter(b['hs'] for b in B))
named = [b for b in B if b['n']]
print('named buildings:', len(named), 'floors source:', Counter(b.get('fs', 'none') for b in named))
print('\nOSM floor counts not used (too few floors for the measured height):')
for r in rows:
    if 'osm_rejected' in r: print(' ', B[r['i']]['n'], '-', r['osm_rejected'])
print('\nDisagreements (first 40):'); [print(' ', *d) for d in disagree[:40]]
print(len(disagree), 'disagreements total')
for n in ['Icon', 'Illini Union', 'Burnham 310', 'Altgeld Hall', 'Loomis Laboratory of Physics', 'Campus Instructional Facility',
          'Thomas M. Siebel Center for Computer Science', 'Grainger Engineering Library']:
    for b in B:
        if b['n'] == n: print(f"  {n}: {b.get('f')} floors ({b.get('fs')}), +{b.get('fb', 0)} below, {b['h']} m ({b['hs']})"); break
