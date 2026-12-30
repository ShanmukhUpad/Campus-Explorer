"""Turn the bus routes and stops mapped in OpenStreetMap into lines that lie on the model's own streets (data/streets.json).

Only OpenStreetMap is used (ODbL, already credited). The transit agency's own schedule files are left alone: their terms limit what they may be used for.
So there is no timetable here, and only what volunteers mapped: today that is nearly all weekday daytime routes, one Saturday route, no evening or Sunday ones.

A "line" is what riders call one route: the relations "22N", "22S" and "22N Limited" are the runs of line 22, the Illini. Danville's bus and runs outside the box are left out.
A "piece" is a street of streets.json, or a stretch of another road (a campus drive, the bus terminal) that is not an editable street.

Output data/buses.json:
  asof     when OpenStreetMap was read
  lines    [{ref, name, colour, edited, runs: [[ref, which way, when, last edited], ...]}, ...]
  streets  {street id: [[line, runs, from, to], ...]}  from left to right seen from the street's end a to b; runs: bit k = run k of that line;
           from, to: share of the street's length, left out when the line uses all of it
  roads    [{p: [x, z, ...], l: [[line, runs], ...]}, ...]
  links    [[piece, end, piece, end, [line, ...]], ...]  who goes on where: piece = street id or index of a road, end = 0, 1 or a share of its length
  stops    [[name, x, z, [line, ...]], ...]
  room     {piece: how wide a line may be drawn (m)} where two carriageways with buses run side by side

The left-to-right order is chosen so that lines cross each other as rarely as possible at corners.

Usage: python tools/bake_buses.py data/streets.json data/buses.json [osm.json] [preview.png]     (osm.json is downloaded if it is not there)
"""
import collections, itertools, json, math, os, random, re, sys, urllib.parse, urllib.request
import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import nearest_points, substring
from area import AREA, bbox, inside, to_m
STREETS, OUT = sys.argv[1:3]; RAW = sys.argv[3] if len(sys.argv) > 3 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache', 'buses', 'osm.json')
W, S, E, N = bbox(60); QUERY = f'''[out:json][timeout:90];rel["route"="bus"]({S},{W},{N},{E})->.r;.r out meta geom({S},{W},{N},{E});node["highway"="bus_stop"]({S},{W},{N},{E});out meta;'''

if not os.path.exists(RAW):
    os.makedirs(os.path.dirname(RAW), exist_ok=True); err = None
    for host in ('https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'):
        try:
            with urllib.request.urlopen(urllib.request.Request(host, urllib.parse.urlencode({'data': QUERY}).encode(), {'User-Agent': 'campus-table-prototype'}), timeout=120) as r: got = json.load(r)
            json.dump(got, open(RAW, 'w', encoding='utf8')); break
        except Exception as e: err = e
    else: raise err
raw = json.load(open(RAW, encoding='utf8')); net = json.load(open(STREETS, encoding='utf8')); street = {s['id']: s for s in net['streets']}
line_of = {k: LineString(np.array(s['p']).reshape(-1, 2)) for k, s in street.items()}

# ---- which runs belong to one line, by their names ----
def about(t):
    """'22 Illini North: Weekday - Day' or 'MTD 5E Green Hopper Weekday - Daytime' -> line number, name, which way, when."""
    m = re.match(r'(?:MTD )?(\d+)([A-Z]?) ([A-Z][a-z]+)\s*(.*)', t['name'])
    if not m: return None
    no, letter, name, rest = m.groups(); rest = rest.replace('Greenhopper', 'Hopper')
    if name.startswith('Greenhop'): name, rest = 'Green', 'Hopper ' + rest
    way, _, when = rest.partition(':') if ':' in rest else re.match(r'(.*?)\s*((?:Weekday|Saturday|Sunday|Daily).*|$)', rest).expand(r'\1|\2').partition('|')
    way, when = way.strip(), when.strip(); kind = [w for w in ('Hopper', 'Limited') if w in way]
    way = way.replace('Hopper', '').replace('Limited', '').strip().lower() or {'N': 'north', 'S': 'south', 'E': 'east', 'W': 'west'}.get(letter, '')
    way = {'urbana': 'to Urbana', 'champaign': 'to Champaign'}.get(way, way) or {'clockwise': 'clockwise', 'anticlockwise': 'counterclockwise'}.get(t.get('direction'), 'loop' if t.get('roundtrip') == 'yes' else '')
    day, _, part = when.partition(' - '); part = {'Day': 'daytime', 'Daytime': 'daytime', 'Daytime AM': 'mornings', 'Daytime PM': 'afternoons'}.get(part, part.lower())
    # 'Limited' runs only in university breaks and summer, says its description; the Hopper leaves the line early.
    return no, name, way, ' '.join([day if day in ('Saturday', 'Sunday') else day.lower(), part] + [{'Limited': '(only in university breaks and summer)', 'Hopper': '(Hopper)'}[k] for k in kind]).strip()

runs, left = [], []
for r in raw['elements']:
    if r['type'] != 'relation' or r['tags'].get('type') != 'route': continue
    t = r['tags']; ways = []
    for m in r['members']:
        g = [to_m(p['lon'], p['lat']) if p else None for p in m.get('geometry') or []] if m['type'] == 'way' else []
        if any(p and inside(*p) for p in g): ways.append((m['ref'], g))
    a = about(t) if 'name' in t else None
    if 'Danville' in t.get('operator', '') + t['name'] or not a or not ways: left.append(f"{t.get('ref')} {t['name']}: {'Danville' if 'Danville' in t['name'] else 'no geometry here' if a else 'name not understood'}"); continue
    if not re.fullmatch(r'#[0-9a-fA-F]{6}', t.get('colour', '')): left.append(f"{t['name']}: no colour"); continue
    runs.append({'line': int(a[0]), 'ref': t['ref'], 'name': a[1], 'way': a[2], 'when': a[3], 'colour': t['colour'].lower(), 'op': t.get('network') or t.get('operator', ''), 'edited': r['timestamp'][:10], 'ways': ways, 'stops': {m['ref'] for m in r['members'] if m['type'] == 'node'}})
runs.sort(key=lambda r: (r['line'], 'only' in r['when'], 'Hopper' in r['when'], r['ref'], r['when'])); lines = []
for no in sorted({r['line'] for r in runs}):
    mine = [r for r in runs if r['line'] == no]; assert len({r['name'] for r in mine}) == 1 and len({r['colour'] for r in mine}) == 1, f'line {no} has two names or colours'
    for k, r in enumerate(mine): r['l'], r['k'] = len(lines), k
    lines.append({'ref': str(no), 'name': mine[0]['name'], 'colour': mine[0]['colour'], 'edited': max(r['edited'] for r in mine), 'runs': [[r['ref'], r['way'], r['when'], r['edited']] for r in mine]})

# ---- every mapped way -> the streets it runs along, in its own direction ----
A, B, ID, ONE = [], [], [], []
for k, s in street.items():
    c = np.array(s['p']).reshape(-1, 2); A.append(c[:-1]); B.append(c[1:]); ID += [k] * (len(c) - 1); ONE += [s.get('o', 0)] * (len(c) - 1)
A, B, ID, ONE = np.concatenate(A), np.concatenate(B), np.array(ID, object), np.array(ONE); U = B - A; LEN2 = (U ** 2).sum(1); DIR = U / np.sqrt(LEN2)[:, None]
NEAR = 8.0  # the map's line and ours differ by the shift to the middle of the pavement (1.5 m) and by joined junctions
def match(x, z, dx, dz):
    t = np.clip(((x - A[:, 0]) * U[:, 0] + (z - A[:, 1]) * U[:, 1]) / LEN2, 0, 1); d = np.hypot(A[:, 0] + U[:, 0] * t - x, A[:, 1] + U[:, 1] * t - z); across = np.abs(dx * DIR[:, 1] - dz * DIR[:, 0]); against = ONE * (dx * DIR[:, 0] + dz * DIR[:, 1] < 0)  # a one-way street is mapped in the direction it runs
    cost = np.where((d < NEAR) & (across < 0.57), d + 6 * across + 5 * against, np.inf); i = int(cost.argmin()); return ID[i] if cost[i] < np.inf else None
roads, road_no, TABLE = [], {}, AREA.buffer(-0.02)
def pieces(way, g):
    """[(street id or index of a road, from, to)] along the way; from and to are shares of the piece's length."""
    out = []; cut = []; part = []
    for p in g + [None]:  # points outside the download are missing
        if p is not None: part.append(p)
        else:
            if len(part) > 1: cut += [q for q in getattr(LineString(part).intersection(TABLE), 'geoms', [LineString(part).intersection(TABLE)]) if q.length > 1]
            part = []
    for L in cut:
        n = max(2, int(L.length / 2)); s = np.linspace(0, L.length, n + 1); hit = []
        for v in s:
            q, a, b = L.interpolate(v), L.interpolate(max(0, v - 1)), L.interpolate(min(L.length, v + 1)); l = math.hypot(b.x - a.x, b.y - a.y) or 1; hit.append(match(q.x, q.y, (b.x - a.x) / l, (b.y - a.y) / l))
        run = [[k, *(lambda v: (v[0], v[-1]))(list(v))] for k, v in itertools.groupby(range(len(s)), key=lambda i: hit[i])]; clean = []
        for k, i, j in run:
            size = s[j] - s[i]
            if k is None and size < 14 and len(run) > 1: continue  # crossing a junction
            if k is not None and size < 9 and size < line_of[k].length * 0.5: continue  # brushing past a side street
            if clean and clean[-1][0] == k: clean[-1][2] = j
            else: clean.append([k, i, j])
        for k, i, j in clean:
            if k is None:
                piece = substring(L, s[i], s[j]); mid = piece.interpolate(0.5, normalized=True); key = (*np.round(np.array(piece.coords)[[0, -1]].ravel()), round(piece.length / 4), round(mid.x / 4), round(mid.y / 4))
                back = key[2:4] + key[:2] + key[4:]
                if key in road_no: out.append((road_no[key], 0.0, 1.0))
                elif back in road_no: out.append((road_no[back], 1.0, 0.0))
                else: road_no[key] = len(roads); roads.append(piece.simplify(0.3)); out.append((road_no[key], 0.0, 1.0))
            else:
                at = [line_of[k].project(L.interpolate(s[q]), normalized=True) for q in (i, j)]; out.append((k, *at))
    return out
seen = {}
for r in runs:
    for way, g in r['ways']:
        if way not in seen: seen[way] = pieces(way, g)

# ---- each run as a path over the pieces ----
size = lambda k: roads[k].length if isinstance(k, int) else line_of[k].length
point = lambda k, t: (roads[k] if isinstance(k, int) else line_of[k]).interpolate(t, normalized=True)
def snap(k, t): return 0.0 if t * size(k) < min(16, size(k) * 0.45) else 1.0 if (1 - t) * size(k) < min(16, size(k) * 0.45) else t
use, links, loose = collections.defaultdict(dict), collections.defaultdict(set), []
where = lambda e: (street[e[0]]['b' if e[1] else 'a'] if isinstance(e[0], str) and e[1] in (0, 1) else None, point(*e))
def straight(p, q):
    """1 when going from end p to end q is straight on, -1 when it is a U-turn."""
    d = []
    for k, t in (p, q): a, b = point(k, t), point(k, t + (15 / size(k) if t < 0.5 else -15 / size(k))); d.append(((b.x - a.x), (b.y - a.y)))
    return -(d[0][0] * d[1][0] + d[0][1] * d[1][1]) / ((math.hypot(*d[0]) * math.hypot(*d[1])) or 1)
for r in runs:
    path, last = [], None
    for i, (way, g) in enumerate(r['ways']):
        P = [p for p in g if p]; a, b = P[0], P[-1]; near = lambda p, q: math.dist(p, q) < 0.5
        after = [p for p in (r['ways'][i + 1][1] if i + 1 < len(r['ways']) else []) if p]; ahead = [after[0], after[-1]] if after else []
        back = near(last, b) if last and (near(last, a) != near(last, b)) else any(near(a, q) for q in ahead) and not any(near(b, q) for q in ahead)
        last = a if back else b
        for k, t0, t1 in ([(k, t1, t0) for k, t0, t1 in reversed(seen[way])] if back else seen[way]):
            if path and path[-1][0] == k and (path[-1][2] - path[-1][1]) * (t1 - t0) > 0 and abs(path[-1][2] - t0) * size(k) < 30: path[-1][2] = t1
            else: path.append([k, t0, t1])
    path = [[k, snap(k, t0), snap(k, t1)] for k, t0, t1 in path]; path = [p for p in path if p[1] != p[2]]; ends = set(); joined = set()
    def join(p, q): links[tuple(sorted((p, q), key=str))].add(r['l']); joined.update((p, q))
    for k, t0, t1 in path:
        mask, a, b = use[k].get(r['l'], (0, 9, -9)); use[k][r['l']] = (mask | 1 << r['k'], min(a, t0, t1), max(b, t0, t1)); ends.update(((k, t0), (k, t1)))
    for p, q in zip(path, path[1:]):
        if p[0] == q[0]: continue
        # Which way a run goes along a short stretch can be guessed wrong, so of the four pairs of ends the closest one counts.
        far, _, i, j = min((point(p[0], p[i]).distance(point(q[0], q[j])), i != 2 or j != 1, i, j) for i in (1, 2) for j in (1, 2))
        n, m = where((p[0], p[i]))[0], where((q[0], q[j]))[0]
        if far < 16 and (n is None or m is None or n == m): join((p[0], p[i]), (q[0], q[j]))
    # Many of these relations list their streets in no particular order, so ends still open are joined where they meet: straight on first.
    open_ = sorted((e for e in ends - joined if inside(*point(*e).coords[0], 3)), key=str); pairs = []  # (not where the table ends)
    for p in open_:
        for q in ends:
            if p[0] == q[0] or (q in joined and p in joined) or not inside(*point(*q).coords[0], 3): continue
            (n, a), (m, b) = where(p), where(q); d = a.distance(b)
            if (n is not None and n == m) or d < 16: pairs.append((n is None or n != m, q in joined, -straight(p, q) + d / 16, str(p), str(q), p, q))
    for *_, p, q in sorted(pairs, key=lambda v: v[:5]):
        if p not in joined: join(p, q)
    for k, t in ends - joined:  # a stretch beside a street the line also uses (a stop off the road): it leaves and rejoins it
        if not isinstance(k, int): continue
        p = point(k, t); near = [(line_of[q].distance(p), q) for q in use if isinstance(q, str) and r['l'] in use[q] and line_of[q].distance(p) < 12]
        if near: q = min(near)[1]; join((k, t), (q, snap(q, line_of[q].project(p, normalized=True))))
    loose += [(r['ref'], *e) for e in ends - joined if inside(*point(*e).coords[0], 14) and not use[e[0]][r['l']][1] + 0.01 < e[1] < use[e[0]][r['l']][2] - 0.01]
# ---- left to right: as few crossings at corners as possible ----
key = lambda k, t: (k, round(t, 3)); up = {}
def find(a):
    while up.get(a, a) != a: a = up[a]
    return a
for (a, b) in links: up[find(key(*a))] = find(key(*b))
for s in street.values():
    for end, n in ((0.0, s['a']), (1.0, s['b'])):
        if (s['id'], end) in {find((s['id'], end))} | set(up): up[find((s['id'], end))] = find(('node', s[('a', 'b')[int(end)]]))
corner = collections.defaultdict(lambda: {'arms': {}, 'links': []})
for (a, b), ls in links.items():
    c = corner[find(key(*a))]; c['links'] += [(key(*a), key(*b), l) for l in ls]
    for k, t in (a, b):
        g = roads[k] if isinstance(k, int) else line_of[k]; q, away = g.interpolate(t, normalized=True), g.interpolate((t * g.length + (15 if t < 0.5 else -15)) / g.length, normalized=True)
        c['arms'][key(k, t)] = (q.x, q.y, away.x, away.y, 1 if t < 0.5 else -1)
for c in corner.values():
    mx, mz = np.mean([a[:2] for a in c['arms'].values()], 0); c['ring'] = sorted(c['arms'], key=lambda a: math.atan2(c['arms'][a][3] - mz, c['arms'][a][2] - mx))
# Pieces that carry the same lines one after the other get the same order: group[k] = (its first piece, 1 or -1 when it runs the other way).
group = {k: (k, 1) for k in use}
for (a, b), ls in sorted(links.items(), key=str):
    (ga, sa), (gb, sb) = group[a[0]], group[b[0]]
    if ga == gb or not (set(ls) == set(use[a[0]]) == set(use[b[0]])) or {a[1], b[1]} - {0, 1}: continue
    turn = sa * sb * (1 if a[1] != b[1] else -1)
    for k, (g, sign) in list(group.items()):
        if g == gb: group[k] = (ga, sign * turn)
order = {g: sorted(use[g]) for g, _ in group.values()}; touch = {g: [] for g in order}
for c in corner.values():
    for g in {group[a[0]][0] for a in c['arms']}: touch[g].append(c)
def crossings(c):
    at, n = {}, 0
    for a in c['ring']:
        g, sign = group[a[0]]
        for l in order[g][::sign * c['arms'][a][4]]: at[a, l] = n; n += 1
    ch = [tuple(sorted((at[a, l], at[b, l]))) for a, b, l in c['links']]
    return sum(p[0] < q[0] < p[1] < q[1] or q[0] < p[0] < q[1] < p[1] for p, q in itertools.combinations(ch, 2))
total = lambda: sum(crossings(c) for c in corner.values()); random.seed(7); best = None; first = total(); names = sorted(order, key=str)
for attempt in range(25):
    if attempt:  # shake it a little and try again
        order = {k: list(v) for k, v in best[1].items()}
        for k in random.sample(names, len(order) // 6): order[k].reverse() if random.random() < 0.6 else random.shuffle(order[k])
    better = True
    while better:
        better = False
        for k in random.sample(names, len(names)):
            o, cost = order[k], lambda: sum(crossings(c) for c in touch[k])
            if len(o) < 2 or not (now := cost()): continue
            n = len(o); tries = [o[::-1]]
            for i in range(n):  # move a few neighbours together, as they are or turned around
                for j in range(i + 1, n + 1):
                    block, rest = o[i:j], o[:i] + o[j:]
                    for at in range(len(rest) + 1): tries += [rest[:at] + block + rest[at:], rest[:at] + block[::-1] + rest[at:]] if j - i > 1 else [rest[:at] + block + rest[at:]]
            for q in tries if n < 6 or attempt < 6 else random.sample(tries, min(len(tries), 60)):
                order[k] = q
                if (c := cost()) < now: now, o, better = c, q, True
            order[k] = o
    if best is None or total() < best[0]: best = (total(), {k: list(v) for k, v in order.items()})
order = best[1]; order = {k: order[g][::sign] for k, (g, sign) in group.items()}
print(f'crossings at corners: {first} at first, {best[0]} in the order chosen')
# Two carriageways side by side share the room between them: how wide a line may get there (m).
room = {}
for k in use:
    g = roads[k] if isinstance(k, int) else line_of[k]; mid = g.interpolate(0.5, normalized=True)
    for q in use:
        h = roads[q] if isinstance(q, int) else line_of[q]
        if q == k or h.distance(mid) > 16: continue
        d = h.distance(mid); t = h.project(mid); a, b = h.interpolate(max(0, t - 3)), h.interpolate(min(h.length, t + 3)); c, e = g.interpolate(max(0, g.length / 2 - 3)), g.interpolate(min(g.length, g.length / 2 + 3))
        if 2 < t < h.length - 2 and d > 1.5 and abs((b.x - a.x) * (e.x - c.x) + (b.y - a.y) * (e.y - c.y)) > 0.8 * math.hypot(b.x - a.x, b.y - a.y) * math.hypot(e.x - c.x, e.y - c.y):
            w = 2 * d / (len(use[k]) + len(use[q])); room[k] = min(room.get(k, 9), w); room[q] = min(room.get(q, 9), w)

# ---- stops, and out ----
r1 = lambda v: round(float(v), 1); r3 = lambda v: int(v) if v in (0, 1) else round(float(v), 3); serves = collections.defaultdict(set); stops = []
for r in runs:
    for n in r['stops']: serves[n].add(r['l'])
homes = [Polygon(np.array(b['r'][0]).reshape(-1, 2)).buffer(0) for b in json.load(open(os.path.join(os.path.dirname(STREETS), 'campus.json'), encoding='utf8'))['buildings']]; beside = 0
for n in raw['elements']:
    if n['type'] != 'node': continue
    x, z = to_m(n['lon'], n['lat'])
    for h in homes:  # mapped inside a shelter or under a canopy: the marker goes to its edge, toward the street if one is near
        if not h.contains(Point(x, z)): continue
        road = min(line_of.values(), key=lambda g: g.distance(Point(x, z))); e = nearest_points(h.exterior, road if road.distance(Point(x, z)) < 16 else Point(x, z))[0]; dx, dz = e.x - x, e.y - z; l = math.hypot(dx, dz) or 1
        x, z = e.x + dx / l * 0.7, e.y + dz / l * 0.7; beside += 1; break
    if inside(x, z, 1): stops.append([n['tags'].get('name', ''), r1(x), r1(z), sorted(serves[n['id']])])
stops.sort(key=lambda s: (s[0], s[1])); used = sorted(k for k in use if isinstance(k, int)); new = {k: i for i, k in enumerate(used)}; ident = lambda k: new[k] if isinstance(k, int) else k
def entry(k, l):
    m, a, b = use[k][l]; return [l, m] if a == 0 and b == 1 else [l, m, r3(a), r3(b)]
out = {'asof': raw['osm3s']['timestamp_osm_base'][:10], 'lines': lines, 'streets': {k: [entry(k, l) for l in order[k]] for k in street if k in use},
       'roads': [{'p': [r1(v) for q in roads[k].coords for v in q], 'l': [entry(k, l)[:2] for l in order[k]]} for k in used],
       'links': [[ident(a[0]), r3(a[1]), ident(b[0]), r3(b[1]), sorted(ls)] for (a, b), ls in sorted(links.items(), key=str)], 'stops': stops, 'room': {str(ident(k)): round(v, 2) for k, v in room.items() if v < 3}}
json.dump(out, open(OUT, 'w', encoding='utf8'), separators=(',', ':'), ensure_ascii=False)
km = sum(LineString(np.array(street[k]['p']).reshape(-1, 2)).length * max(v[2] - v[1] for v in use[k].values()) for k in use if isinstance(k, str)) / 1000
for l, q in zip(lines, range(99)): print(f"{l['ref']:>3} {l['name']:<9}{l['colour']}  {sum(q in v for v in use.values()):3d} pieces, {sum(q in s[3] for s in stops):3d} stops, last edited {l['edited']}:  " + ' | '.join(' '.join(filter(None, r[:3])) for r in l['runs']))
print('left out:', '; '.join(left)); print('open ends on the table:', ', '.join(f"{a} at {'other road' if isinstance(k, int) else street[k]['n'] or k} ({point(k, t).x:.0f}, {point(k, t).y:.0f})" for a, k, t in loose) or 'none')
print(f"{len(lines)} lines, {len(runs)} runs; {len(out['streets'])} streets ({km:.1f} km, at most {max(map(len, out['streets'].values()))} lines on one), {len(used)} stretches of other roads ({sum(roads[k].length for k in used) / 1000:.1f} km), {len(links)} joints, {len(stops)} stops ({sum(not s[3] for s in stops)} without a mapped line, {beside} moved to the edge of a shelter or roof); OpenStreetMap as of {out['asof']}, runs last edited {min(r['edited'] for r in runs)} to {max(r['edited'] for r in runs)}; {os.path.getsize(OUT) / 1024:.0f} KB")
if len(sys.argv) > 4:
    from PIL import Image, ImageDraw
    from area import FH, FW, FX0, FZ0
    im = Image.new('RGB', (int(FW), int(FH)), 'white'); d = ImageDraw.Draw(im); f = lambda p: [((x - FX0), (z - FZ0)) for x, z in p]
    for g in line_of.values(): d.line(f(g.coords), fill='#ddd', width=8)
    for k, v in order.items():
        g = roads[k] if isinstance(k, int) else line_of[k]
        for i, l in enumerate(v):
            h = g.parallel_offset(3 * (i - (len(v) - 1) / 2), 'right') if len(v) > 1 else g
            for q in getattr(h, 'geoms', [h]): d.line(f(q.coords), fill=lines[l]['colour'], width=3)
        if isinstance(k, int): d.line(f(g.coords), fill='#f0f', width=1)
    im.save(sys.argv[4])
