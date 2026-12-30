"""Bake the University's building signs: what each says and where it stands.

Words    names and addresses from the University's own building list (data/uiuc_floors.json, fetch_uiuc_floors.py). Houses the list
         only knows by their address take the name the map gives them. Where the list has two house numbers ("201/205") the sign has
         the first one, as on the real sign of the Siebel Center. "N", "S", "E" or "W" is added from the building's address or the
         street's name on the map where the list leaves it out. Urbana or Champaign: which side of the city limits on the map the
         building stands.
Place    beside the main entrance: OpenStreetMap entrance=main, else a door drawn from a photo (the hand-made fronts), else another
         mapped entrance, else the middle of the front that faces the street of the address. 3 to 6 m out from the wall where there
         is room, on grass, clear of walls, steps, streets, paths, tree trunks and the creek, facing the nearest path or street.
         These places are estimates. The Siebel Center's sign stands where the photo and the 2023 aerial photo show it.

Output data/signs.json: {"signs": [{id: UIUC building number, at: first corner of the building's outline, n: name, a: address, x, z,
turn: degrees (0 = the front looks south, 90 = east), by: how the place was found}]}

Usage: python tools/bake_signs.py [data/signs.json]      (needs node for the model's own fronts, and the streets from fetch_streets.py)
Entrances and city limits (c) OpenStreetMap contributors, ODbL, kept in tools/.cache/signs/.
"""
import collections, json, math, os, re, subprocess, sys, urllib.parse, urllib.request
import gzip, struct
import numpy as np
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import linemerge, nearest_points, polygonize, unary_union
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from area import bbox, to_m
ROOT = os.path.dirname(HERE); CACHE = os.path.join(HERE, '.cache', 'signs'); os.makedirs(CACHE, exist_ok=True)
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'data', 'signs.json')
load = lambda *p: json.load(open(os.path.join(ROOT, *p), encoding='utf8'))

def osm(name, query):
    f = os.path.join(CACHE, name + '.json')
    if not os.path.exists(f):
        req = urllib.request.Request('https://overpass-api.de/api/interpreter', urllib.parse.urlencode({'data': query}).encode(), {'User-Agent': 'campus-table-prototype'})
        with urllib.request.urlopen(req, timeout=120) as r: open(f, 'wb').write(r.read())
    return json.load(open(f, encoding='utf8'))['elements']
W, S, E, N = bbox(60)
entrances = osm('entrances', f'[out:json][timeout:90][bbox:{S},{W},{N},{E}];node["entrance"];out body;')
limits = osm('cities', '[out:json][timeout:90];rel["boundary"="administrative"]["admin_level"="8"]["name"~"^(Urbana|Champaign)$"](40.0,-88.4,40.2,-88.1);out geom;')
houses = osm('addresses', f'[out:json][timeout:90][bbox:{S},{W},{N},{E}];nwr["building"]["addr:street"]["addr:housenumber"];out tags center;')
fronts_file = os.path.join(CACHE, 'fronts.json'); subprocess.run(['node', 'tools/check_signs.mjs', '--fronts', fronts_file], cwd=ROOT, check=True)
fronts = json.load(open(fronts_file))
campus, listed, streets = load('data', 'campus.json'), load('data', 'uiuc_floors.json'), load('data', 'streets.json')
B = campus['buildings']; pairs = lambda f: list(zip(f[::2], f[1::2]))
P = [Polygon(pairs(b['r'][0])).buffer(0) for b in B]; walls = STRtree(P)

# ---- Which city: the limits are rings made of many pieces ----
CITY = {}
for rel in limits:
    line = lambda role: [LineString([to_m(q['lon'], q['lat']) for q in m['geometry']]) for m in rel['members'] if m['type'] == 'way' and m['role'] == role]
    area = lambda role: unary_union(list(polygonize(linemerge(line(role))))) if line(role) else Polygon()
    CITY[rel['tags']['name']] = area('outer').difference(area('inner'))
def city(p):
    hit = [k for k, g in CITY.items() if g.contains(p)]
    return hit[0] if len(hit) == 1 else min(CITY, key=lambda k: CITY[k].distance(p))

# ---- Street names from the map ----
LONG = {'Ave': 'Avenue', 'St': 'Street', 'Dr': 'Drive', 'Ct': 'Court', 'Rd': 'Road', 'Blvd': 'Boulevard'}; SIDE = {'North': 'N', 'South': 'S', 'East': 'E', 'West': 'W'}
named = collections.defaultdict(list); raw = json.load(open(os.path.join(HERE, '.cache', 'streets', 'osm.json'), encoding='utf8'))['elements']
at = {e['id']: to_m(e['lon'], e['lat']) for e in raw if e['type'] == 'node'}
for e in raw:
    if e['type'] == 'way' and e['tags'].get('name') and len(e['nodes']) > 1:
        m = re.match(r'(?:(North|South|East|West) )?(.+)$', e['tags']['name']); named[m[2]].append((m[1], LineString([at[k] for k in e['nodes']])))

mapped = [(Point(*to_m(h.get('lon') or h['center']['lon'], h.get('lat') or h['center']['lat'])), h['tags']) for h in houses]
def address(text, i):
    """('201 N Goodwin Ave', the lines of that street) from the list's address of building i."""
    p, where = P[i].representative_point(), city(P[i].representative_point()); cut = 0.02 < P[i].intersection(CITY['Urbana']).area / P[i].area < 0.98
    first = text.split(',')[0].strip(); m = re.match(r'(\d+)(?:/\d{2,})?( 1/2)? (?:([NSEW]) )?(.+?) (Ave|St|Dr|Ct|Rd|Blvd)$', first)
    if not m: return None, [], where
    num, half, side, street, kind = m.groups(); lines = named.get(f'{street} {LONG[kind]}', []); count = 'West' if int(num) >= 800 else 'East'
    if not side: # first the map's own address of this building, then the nearest piece of the street with a direction in its name. West is Urbana, East is Champaign
        fits = lambda s: s in SIDE
        own = [h['addr:street'].split()[0] for q, h in mapped if P[i].contains(q) and h['addr:housenumber'] == num and h['addr:street'].split()[1:2] == street.split()[:1]]
        near = [s for _, s in sorted((g.distance(p), s) for s, g in lines if s and g.distance(p) < 900)]
        side = next((SIDE[s] for s in own + near if fits(s)), None)
        # House numbers on the streets that run east and west meet at the city limits: up to 700 East from Champaign, down from 1400 West in
        # Urbana. A building cut by the limits goes with its number; a number that doesn't fit the city gets no direction, as in the list.
        if side in ('E', 'W'):
            if cut: where = 'Urbana' if count == 'West' else 'Champaign'
            side = count[0] if (count == 'West') == (where == 'Urbana') else None
    return ' '.join(filter(None, [num + (half or ''), side, street, kind])), [g for _, g in lines], where

# ---- Who gets a sign ----
NOT = re.compile(r'Greenhouse|Garage|Shed\b|Storage|Warehouse|Substation|Cellular|Concessions|Locker|Press Box|Air Conditioning|Regulating|Telecommunications|Parking', re.I) # sheds, plant and stands
skipped = collections.defaultdict(list); chosen = []
numbered = collections.defaultdict(list)
for i, b in enumerate(B):
    if b.get('id'): numbered[b['id']].append(i)
for q in listed:
    name, p = q['name'].strip(), Point(q['x'], q['z']); skip = lambda why: skipped[why].append(f"{q['id']} {name}")
    if q['status'] != 'Active' or q['own'] not in ('Owned', 'P3'): skip('not an active building of the University'); continue
    mine = numbered.get(q['id']) or [i for i in walls.query(p) if P[i].distance(p) < 3 and not B[i].get('id')]
    if not mine: skip('not in the model'); continue
    if not q.get('addr'): skip('no address'); continue
    if NOT.search(name): skip('service building, stand or parking deck'); continue
    i = max(mine, key=lambda i: (B[i].get('n') == name, P[i].area))
    if P[i].area < 75: skip('smaller than 75 m2'); continue
    addr, lines, where = address(q['addr'], i)
    if not addr: skip(f"address not understood ({q['addr']})"); continue
    name = re.sub(r'\s+-\s+' + re.escape(q['addr'].strip()) + '$', '', name); src = 'list'
    if re.match(r'\d+(/\d+)?( 1/2)? .*(Ave|St|Dr|Ct)$', name): # the list has no name for this house
        if not B[i].get('n'): skip('house without a name'); continue
        name, src = B[i]['n'], 'map'
    chosen.append(dict(q=q, i=int(i), n=name, src=src, a=addr, lines=lines, city=where))

# ---- What a sign must stay clear of ----
data = gzip.decompress(open(os.path.join(ROOT, 'data', 'trees_lidar.bin.gz'), 'rb').read()); k = struct.unpack('<I', data[4:8])[0]; head = json.loads(data[8:8 + k])
trunks = np.frombuffer(data, '<i2', head['n'] * 2, 8 + k).reshape(-1, 2) / 10
gone = set(streets['drop']); ways = [(r['t'], LineString(pairs(r['p'])), r['w']) for j, r in enumerate(campus['roads']) if j not in gone and len(r['p']) >= 4]
tri = lambda t: Polygon([(t[0], t[1]), (t[2], t[3]), (t[4], t[5])]).buffer(0.01)
blocked = [g.buffer(1.4) for g in P] + [g.buffer(w / 2 + (0.35 if t == 'path' else 0.95)) for t, g, w in ways] + [Polygon(pairs(r)).buffer(0).buffer(0.3) for r in fronts['streets']] \
    + [tri(t).buffer(0.7) for f in fronts['fronts'] for t in f['low']] + [tri(t).buffer(0.9) for t in fronts['parts']] + [Point(x, z).buffer(0.9) for x, z in trunks] \
    + [Point(x, z).buffer(fronts['step']) for x, z in fronts['valley']] + [Polygon(pairs(w[0])).buffer(1.5) for w in campus['water']]
wall_of = {j: g for j, g in enumerate(P)}; block = STRtree(blocked)
walk = [g for _, g, _ in ways] + [LineString(pairs(s['p'])) for s in streets['streets']]; walks = STRtree(walk)
raw = gzip.decompress(open(os.path.join(ROOT, 'data', 'ground.bin.gz'), 'rb').read()); NX, NZ, GX, GZ, CELL = struct.unpack('<IIfff', raw[4:24]); green = np.frombuffer(raw, 'u1', NX * NZ, 24).reshape(NZ, NX)
is_green = lambda x, z: green[min(NZ - 1, max(0, int((z - GZ) / CELL))), min(NX - 1, max(0, int((x - GX) / CELL)))] / 255
STRIP = (2.5, 0.5) # the concrete strip under a sign, m
def strip(x, z, tx, tz, grow=0.0):
    a, b = STRIP[0] / 2 + grow, STRIP[1] / 2 + grow; return Polygon([(x + tx * u * a - tz * v * b, z + tz * u * a + tx * v * b) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
drives = [g.buffer(w / 2) for t, g, w in ways if t != 'path'] + [Polygon(pairs(r)).buffer(0) for r in fronts['streets']]; drive = STRtree(drives)
free = lambda g: not any(blocked[j].intersects(g) for j in block.query(g))

def edges(i):
    """Walls of a building: (middle x, z, direction along, outward, length)."""
    r = pairs(B[i]['r'][0]); out = []
    for (x0, z0), (x1, z1) in zip(r, r[1:] + r[:1]):
        l = math.hypot(x1 - x0, z1 - z0)
        if l < 0.4: continue
        tx, tz = (x1 - x0) / l, (z1 - z0) / l; nx, nz = -tz, tx
        if P[i].contains(Point((x0 + x1) / 2 + nx * 0.2, (z0 + z1) / 2 + nz * 0.2)): nx, nz = -nx, -nz
        out.append((x0, z0, x1, z1, tx, tz, nx, nz, l))
    return out
def wall_at(i, x, z):
    p = Point(x, z); return min(edges(i), key=lambda e: LineString([e[:2], e[2:4]]).distance(p) - min(e[8], 4) * 0.05)

def doors(c):
    """Places a sign could stand beside, best first: (x, z, outward x, z, half width, how it was found)."""
    i = c['i']; street = min(c['lines'], key=lambda g: g.distance(P[i])) if c['lines'] and min(g.distance(P[i]) for g in c['lines']) < 130 else walk[walks.nearest(P[i])]
    def to_street(x, z, nx, nz): # low is good: near the street of the address and looking at it
        q = nearest_points(street, Point(x, z))[0]; d = math.hypot(q.x - x, q.y - z) or 1
        return d * 0.05 - 3 * ((q.x - x) * nx + (q.y - z) * nz) / d
    out = []
    for t in entrances:
        x, z = to_m(t['lon'], t['lat']); d = P[i].exterior.distance(Point(x, z)); kind = t['tags']['entrance']
        if d < 2.5 and kind in ('main', 'yes'):
            e = wall_at(i, x, z); out.append((0 if kind == 'main' else 2, to_street(x, z, e[6], e[7]), (x, z, e[6], e[7], 1.2, 'main entrance' if kind == 'main' else 'entrance')))
    for x, z, nx, nz, w, sill in fronts['fronts'][i]['doors']: out.append((1, to_street(x, z, nx, nz) - w * 0.4, (x, z, nx, nz, w / 2, 'door in a photo')))
    def front(e): # long, near the street and looking at it, with a lawn before it rather than a yard
        x, z = (e[0] + e[2]) / 2, (e[1] + e[3]) / 2; lawn = np.mean([is_green(x + e[6] * o + e[4] * u, z + e[7] * o + e[5] * u) for o in (3, 5, 7) for u in (-6, 0, 6)])
        return min(e[8], 40) * 0.12 - to_street(x, z, e[6], e[7]) + 4 * lawn
    best = max(edges(i), key=front)
    out.append((3, 0, ((best[0] + best[2]) / 2, (best[1] + best[3]) / 2, best[6], best[7], 1.2, 'front to the street')))
    return [q[2] for q in sorted(out, key=lambda q: q[:2])]

def place(c):
    own = P[c['i']]; taken = [strip(s['x'], s['z'], *s['t'], 0.8) for s in done]
    for reach, wide in ((6, 9), (9, 14), (14, 20)):
        for x0, z0, nx, nz, half, by in doors(c):
            best = None; tx, tz = nz, -nx
            for out in np.arange(3, reach + 0.1, 0.5):
                for side in np.arange(-wide, wide + 0.1, 0.5):
                    if abs(side) < half + 0.9 + STRIP[0] / 2: continue # leave the way to the door open
                    x, z = x0 + nx * out + tx * side, z0 + nz * out + tz * side; p = Point(x, z)
                    if own.distance(p) < 2.6: continue
                    near = walk[walks.nearest(p)]; q = nearest_points(near, p)[0]; dx, dz = q.x - x, q.y - z; d = math.hypot(dx, dz) or 1
                    # The sign looks at the path or street next to it, square to the building.
                    a, b = dx * nx + dz * nz, dx * tx + dz * tz; fx, fz = (nx * math.copysign(1, a), nz * math.copysign(1, a)) if abs(a) >= abs(b) else (tx * math.copysign(1, b), tz * math.copysign(1, b))
                    g = strip(x, z, fz, -fx)
                    if not free(g) or any(g.intersects(t) for t in taken): continue
                    if any(drives[j].intersects(LineString([(x, z), (x - nx * out, z - nz * out)])) for j in drive.query(g.buffer(out))): continue # not across a drive from its building
                    cost = 0.5 * abs(abs(side) - half - 2.4) + 0.4 * abs(out - 4.5) + 7 * (1 - is_green(x, z)) + 0.35 * max(0, d - 4.5) + 0.2 * (side < 0)
                    if best is None or cost < best[0]: best = (cost, dict(x=round(x, 1), z=round(z, 1), t=(fz, -fx), turn=round(math.degrees(math.atan2(fx, fz))) % 360, by=by, out=own.distance(p), green=is_green(x, z)))
            if best and (best[1]['green'] > 0.4 or reach > 8): return best[1]
    return None

# The sign in the project owner's photo: its concrete strip shows in the 2023 aerial photo, south-east of the building, across the walk's direction.
KNOWN = {'0563': dict(n='Siebel Center for Computer Science', x=260.4, z=-696.2, turn=180, by='photo')}
done = []
for c in chosen:
    k = KNOWN.get(c['q']['id'])
    if k: c['n'] = k['n']; done.append({**c, **k, 't': (1.0, 0.0), 'out': P[c['i']].distance(Point(k['x'], k['z'])), 'green': is_green(k['x'], k['z'])}); continue
    s = place(c)
    if s: done.append({**c, **s})
    else: skipped['no room near an entrance'].append(f"{c['q']['id']} {c['n']}")
signs = []
for s in sorted(done, key=lambda s: s['q']['id']):
    where = s['city']; side = re.search(r'\d (E|W) ', s['a'])
    if side and (side[1] == 'E') != (where == 'Champaign'): print('!', s['n'], s['a'], where, ': the direction does not fit the city')
    signs.append(dict(id=s['q']['id'], at=B[s['i']]['r'][0][:2], n=s['n'], a=f"{s['a']}, {where}", x=s['x'], z=s['z'], turn=s['turn'], by=s['by'], **({'src': 'map'} if s['src'] == 'map' else {})))
def compare(): # our addresses beside the map's, for the buildings that have both
    same, other = 0, []
    for s, d in zip(signs, sorted(done, key=lambda s: s['q']['id'])):
        for q, h in mapped:
            if P[d['i']].contains(q) and h.get('addr:city'):
                words = h['addr:street'].split(); theirs = f"{h['addr:housenumber']} {' '.join([SIDE.get(words[0], words[0])] + words[1:])}, {h['addr:city']}"; ours = re.sub(r'\b(Ave|St|Dr|Ct)\b', lambda m: LONG[m[1]], s['a'])
                if ours == theirs: same += 1
                else: other.append(f'{ours} / {theirs}')
    print(f'{same} addresses are the same on the map, {len(other)} differ:', '; '.join(other))
compare()
with open(OUT, 'w', encoding='utf8', newline='\n') as f:
    f.write('{"source":"Names and addresses: UIUC Facilities & Services. Places: estimated from entrances (OpenStreetMap, photos)","signs":[\n' + ',\n'.join(json.dumps(s, ensure_ascii=False, separators=(',', ':')) for s in signs) + '\n]}\n')
print(len(signs), 'signs:', dict(collections.Counter(s['by'] for s in signs)), '| from the wall: median %.1f m, most %.1f m' % (np.median([s['out'] for s in done]), max(s['out'] for s in done)), '| on paving:', [s['n'] for s in done if s['green'] < 0.4])
for why, who in skipped.items(): print(f'  no sign, {why}: {len(who)}', '; '.join(who))
