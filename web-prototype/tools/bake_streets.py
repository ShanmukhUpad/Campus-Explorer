"""Turn open street data into a network the planning tool can edit: junctions, and the streets between them with their cross-section.

What comes from where:
  lines, names, lanes, one-way, speed, bike lanes, parking, signals, stop signs, crossings: OpenStreetMap
  width between the kerbs: measured in the City of Champaign's outlines of the street surface; elsewhere (Urbana) an estimate:
         the usual width of measured streets of the same kind
  cars per day: Illinois Department of Transportation
Every street says which of these it had (ws: width measured/typical, xs: lanes from the map or a typical guess).

Output data/streets.json: {nodes: [{id, x, z, c}], streets: [{id, a, b, p, n, k, w, ws, x, xs, sp, t, za, zb, sa, sb}], drop: [index of the line in
campus.json 'roads' that a street replaces]}. a, b: junctions; p: line x, z, x, z ...; x: strips from left to right seen from a to b, [type, width, direction];
types: l lane, t turning lane, b bike lane, p parking, m median, u bus lane, h shoulder. z: marked crossing at that end, zm: others in between (share of the length),
s: stop sign there, lm 0: no lane paint. Junctions: c signal, all (all-way stop), stop or '', r corner radius measured from the city's outlines (m).

Usage: python tools/fetch_streets.py && python tools/bake_streets.py data/campus.json data/streets.json [preview.png]
"""
import collections, json, math, os, re, sys
import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from area import FH, FW, FX0, FZ0, inside as within, to_m as to
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache', 'streets'); read = lambda n: json.load(open(os.path.join(HERE, n + '.json'), encoding='utf8'))
D = json.load(open(sys.argv[1])); el = read('osm')['elements']
P = {e['id']: to(e['lon'], e['lat']) for e in el if e['type'] == 'node'}; T = {e['id']: e['tags'] for e in el if e['type'] == 'node' and 'tags' in e}
KIND = ('primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'busway')
ways = [e for e in el if e['type'] == 'way' and e['tags'].get('highway') in KIND and e['tags'].get('area') != 'yes' and len(e['nodes']) > 1]
b36 = lambda n: (b36(n // 36) if n >= 36 else '') + '0123456789abcdefghijklmnopqrstuvwxyz'[n % 36]
num = lambda s, d=None: float(re.match(r'[\d.]+', s)[0]) if s and re.match(r'[\d.]+', s) else d

# ---- split the ways where they meet ----
use = collections.Counter(n for w in ways for n in w['nodes']); ends = {n for w in ways for n in (w['nodes'][0], w['nodes'][-1])}
E = []  # [node, node, [points as node ids], tags, way id]
for w in ways:
    cut = 0
    for i, n in enumerate(w['nodes']):
        if i and (use[n] > 1 or i == len(w['nodes']) - 1): E.append([w['nodes'][cut], n, w['nodes'][cut:i + 1], w['tags'], w['id']]); cut = i
# only what lies on the table; lines that leave it end at its rim
rim = {}; new = -1; out = []
for a, b, l, t, i in E:
    inside = [within(*P[n]) for n in l]; run = []
    def close(run):
        if len(run) > 1: out.append([run[0], run[-1], run, t, i])
    for k, n in enumerate(l):
        if k and inside[k] != inside[k - 1]:
            p, q = np.array(P[l[k - 1]]), np.array(P[n]); lo, hi = 0.0, 1.0
            for _ in range(40):
                m = (lo + hi) / 2; ok = within(*(p + (q - p) * m))
                if ok == inside[k - 1]: lo = m
                else: hi = m
            c = p + (q - p) * lo; P[new] = tuple(c); rim[new] = True
            if inside[k - 1]: close(run + [new]); run = []
            else: run = [new]
            new -= 1
        if inside[k]: run.append(n)
    close(run)
E = out
length = lambda l: sum(math.dist(P[a], P[b]) for a, b in zip(l, l[1:]))

# ---- one junction instead of several close together (streets with two carriageways, small offsets) ----
up = {}
def find(n):
    while up.get(n, n) != n: n = up[n]
    return n
deg = collections.Counter(n for e in E for n in (e[0], e[1]))
for a, b, l, t, i in E:
    if length(l) < 13 and deg[a] > 2 and deg[b] > 2 and a not in rim and b not in rim: up[find(a)] = find(b)
group = collections.defaultdict(list)
for n in deg: group[find(n)].append(n)
at = {g: tuple(np.mean([P[n] for n in ns], 0)) for g, ns in group.items()}
E = [[find(a), find(b), [at[find(a)]] + [P[n] for n in l[1:-1]] + [at[find(b)]], t, i] for a, b, l, t, i in E if find(a) != find(b)]
# ---- join pieces that only meet each other ----
KEEP = ('name', 'highway', 'oneway', 'lanes')
again = True
while again:
    again = False; inc = collections.defaultdict(list)
    for e in E: inc[e[0]].append(e); inc[e[1]].append(e)
    for n, es in inc.items():
        if len(es) != 2 or es[0] is es[1] or n in rim: continue
        e, f = es
        if any(e[3].get(k) != f[3].get(k) for k in ('name', 'highway')) or (e[3].get('oneway') == 'yes') != (f[3].get('oneway') == 'yes'): continue
        if e[1] == n and f[0] == n: pass
        elif f[1] == n and e[0] == n: e, f = f, e
        elif e[3].get('oneway') == 'yes': continue
        elif e[1] == n and f[1] == n: f = [f[1], f[0], f[2][::-1], dict(f[3], turned='1'), f[4]]
        else: e = [e[1], e[0], e[2][::-1], dict(e[3], turned='1'), e[4]]
        longer = max((e, f), key=lambda q: LineString(q[2]).length); new_edge = [e[0], f[1], e[2] + f[2][1:], longer[3], min(e[4], f[4])]
        if new_edge[0] == new_edge[1]: continue
        E = [q for q in E if not any(q is o for o in es)] + [new_edge]; again = True; break
E = [e for e in E if LineString(e[2]).length > 4]

# ---- width between the kerbs, measured across the city's outlines ----
def poly(f):
    rings = [Polygon([to(*p[:2]) for p in r]) for r in f['geometry']['rings'] if len(r) > 3]; o = rings[0].buffer(0)
    for r in rings[1:]: o = o.symmetric_difference(r.buffer(0))
    return o
street = [poly(f) for f in read('pavement') if f['attributes']['BlockStreet']]; paved = unary_union(street).buffer(0.05); shapely.prepare(paved); allpaved = unary_union([poly(f) for f in read('pavement')])
def across(line):
    got = []; L = line.length
    for s in np.arange(min(L * .3, 14), max(L - 14, L * .7), 3.0):
        p, q = line.interpolate(s - .5), line.interpolate(s + .5); dx, dz = q.x - p.x, q.y - p.y; l = math.hypot(dx, dz) or 1; c = line.interpolate(s)
        cut = LineString([(c.x - dz / l * 18, c.y + dx / l * 18), (c.x + dz / l * 18, c.y - dx / l * 18)]).intersection(paved)
        for g in getattr(cut, 'geoms', [cut]):
            if g.length > 3 and g.distance(c) < 1.5: got.append((g.length, ((g.centroid.x - c.x) * -dz + (g.centroid.y - c.y) * dx) / l))
    if len(got) < 3: return None
    w = np.array([g[0] for g in got]); return float(np.median(w)), float(np.median([g[1] for g in got]))

# ---- the strips of a street ----
def section(t, width):
    """Returns strips from left to right, and where the lanes come from. OSM's 'left' and 'right' are seen along the way's own direction."""
    one, back = t.get('oneway') == 'yes', t.get('turned') == '1'; L, Rr = ('right', 'left') if back else ('left', 'right')
    n = num(t.get('lanes')); src = 'osm' if n else 'typical'; n = int(n or (1 if one else 2)); fwd, bwd, mid = n, 0, 0
    if not one:
        mid = int(num(t.get('lanes:both_ways'), 0)); f, b = num(t.get('lanes:forward')), num(t.get('lanes:backward')); fwd = int(f if f is not None else math.ceil((n - mid) / 2)); bwd = int(b if b is not None else max(0, n - mid - fwd))
        if not mid and n % 2 and f is None and b is None and n >= 3: mid, fwd, bwd = 1, n // 2, n // 2
        if back: fwd, bwd = bwd, fwd
    any_ = lambda side, key: t.get(f'{key}:{side}') or t.get(f'{key}:both') or (t.get(key) if key == 'cycleway' else None)
    bike = {s: str(any_(s, 'cycleway')).split(';')[0] in ('lane', 'track', 'opposite_lane') for s in (L, Rr)}
    park = {s: str(any_(s, 'parking')).split(';')[0] in ('lane', 'street_side', 'parallel') or bool(t.get(f'parking:lane:{s}') or t.get('parking:lane:both')) and 'no' not in str(t.get(f'parking:lane:{s}') or t.get('parking:lane:both')) for s in (L, Rr)}
    slant = {s: 'diagonal' in str(t.get(f'parking:{s}:orientation')) + str(t.get(f'parking:lane:{s}')) for s in (L, Rr)}
    bus = t['highway'] == 'busway'; strips = []
    if park[L]: strips.append(['p', 4.6 if slant[L] else 2.2, 0])
    if bike[L]: strips.append(['b', 1.6, 1 if one else -1])
    strips += [['l', 3.2, -1]] * bwd + [['t', 3.2, 0]] * mid + [['u' if bus else 'l', 3.2, 1]] * fwd
    if bike[Rr]: strips.append(['b', 1.6, 1])
    if park[Rr]: strips.append(['p', 4.6 if slant[Rr] else 2.2, 0])
    strips = [list(s) for s in strips]
    if width:  # share the measured width out: the lanes take up the slack, within reason; what is left over is an unmarked edge
        cars = [s for s in strips if s[0] in 'ltu']; rest = width - sum(s[1] for s in strips if s[0] not in 'ltu'); w = rest / len(cars)
        for s in cars: s[1] = min(3.9, max(2.6, w))
        spare = width - sum(s[1] for s in strips)
        if spare < -0.05:
            k = width / sum(s[1] for s in strips)
            for s in strips: s[1] *= k
        elif spare > 0.8 and not one or spare > 1.6: strips = [['h', spare / 2, 0]] + strips + [['h', spare / 2, 0]]
        elif spare > 0:
            for s in cars: s[1] += spare / len(cars)
    for s in strips: s[1] = round(s[1], 2)
    return strips, src

signals = np.array([P[n] for n, t in T.items() if t.get('highway') == 'traffic_signals' or t.get('crossing') == 'traffic_signals' or t.get('crossing:signals') == 'yes'] or [(9e9, 9e9)])
stops = [P[n] for n, t in T.items() if t.get('highway') == 'stop']; zebra = [P[n] for n, t in T.items() if t.get('highway') == 'crossing' and (t.get('crossing') in ('uncontrolled', 'marked', 'traffic_signals', 'zebra') or t.get('crossing:markings', 'no') != 'no')]
counts = [(LineString([to(*p) for p in path]), f['attributes']) for f in read('aadt') for path in f['geometry'].get('paths', []) if len(path) > 1 and f['attributes']['AADT']]
word = lambda s: set(re.sub(r'\b(street|st|avenue|ave|drive|dr|road|rd|north|south|east|west|n|s|e|w)\b', '', (s or '').lower()).split())

# Streets nobody measured get the usual width of measured ones of the same kind (its median), as an estimate.
E = [(*e, across(LineString(e[2]).simplify(0.15))) for e in sorted(E, key=lambda e: (e[4], e[2][0]))]; kinds = collections.defaultdict(list)
sort = lambda t: (t['highway'], int(num(t.get('lanes'), 1 if t.get('oneway') == 'yes' else 2)))
for *_, t, way, m in E:
    if m: kinds[sort(t)].append(m[0])
usual = {k: float(np.median(v)) for k, v in kinds.items() if len(v) > 2}; print('usual widths', {f'{k[0]} {k[1]}': (round(v, 1), len(kinds[k])) for k, v in usual.items()})
nodes, streets, pieces = {}, [], collections.Counter(e[4] for e in E)
for a, b, pts, t, way, m in E:
    line = LineString(pts).simplify(0.15); least = sum(s[1] for s in section(t, None)[0]); strips, src = section(t, min(m[0], 32) if m else max(least, usual.get(sort(t), 0)))
    if m and abs(m[1]) < 1.5 and abs(m[1]) > 0.3 and line.length > 30:  # the map's line runs beside the middle of the real street: shift it, but leave the junctions alone
        c = np.array(line.segmentize(12).coords); d = np.gradient(c, axis=0); l = np.hypot(*d.T)[:, None]; s = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]; ease = np.clip(np.minimum(s, s[-1] - s) / 12, 0, 1)[:, None]
        line = LineString(c + np.c_[-d[:, 1], d[:, 0]] / l * m[1] * ease).simplify(0.1)
    c = np.array(line.coords); half = sum(s[1] for s in strips) / 2; near = lambda ps, end, r: any(math.dist(p, end) < r and line.distance(Point(p)) < half + 1.5 for p in ps)
    ident = 'e' + b36(way) + ('' if pieces[way] == 1 else ('.r' if a < 0 else '.') + b36(abs(a)))  # named after the junction it starts at, so saved plans keep fitting when the model grows
    e = {'id': ident, 'a': a, 'b': b, 'p': [round(float(v), 1) for v in c.ravel()], 'n': t.get('name', ''), 'k': t['highway'], 'w': round(sum(s[1] for s in strips), 1), 'ws': 'measured' if m else 'typical', 'x': strips, 'xs': src}
    if t.get('maxspeed'): e['sp'] = int(num(t['maxspeed'], 0))
    if t.get('oneway') == 'yes': e['o'] = 1
    if t.get('lane_markings') == 'no': e['lm'] = 0
    between = sorted({round(line.project(Point(q), normalized=True), 3) for q in zebra if line.distance(Point(q)) < 1.5 and 26 <= line.project(Point(q)) <= line.length - 26})
    if between: e['zm'] = [v for i, v in enumerate(between) if not i or v - between[i - 1] > 8 / line.length]
    for k, end in (('a', c[0]), ('b', c[-1])):
        if near(zebra, end, 26): e['z' + k] = 1
        if near(stops, end, 24): e['s' + k] = 1
    best = None
    for l, q in counts:
        mid = line.interpolate(.5, normalized=True); d = l.distance(mid)
        if d < 15 and word(q['ROAD_NAME']) & word(t.get('name')) and (best is None or d < best[0]): best = (d, q)
    if best: e['t'] = [int(best[1]['AADT']), int(best[1]['AADT_YR'])]
    streets.append(e)
    for n, p in ((a, c[0]), (b, c[-1])): nodes[n] = p
deg = collections.Counter(n for e in streets for n in (e['a'], e['b'])); names = {n: ('r' if n in rim else 'n') + b36(abs(n)) for n in nodes}; N = []
for n, p in nodes.items():
    es = [e for e in streets if n in (e['a'], e['b'])]; q = {'id': names[n], 'x': round(float(p[0]), 1), 'z': round(float(p[1]), 1)}
    s = sum(1 for e in es if e.get('sa' if e['a'] == n else 'sb'))
    if n in rim: q['rim'] = 1
    elif deg[n] > 2: q['c'] = 'signal' if np.hypot(*(signals - p).T).min() < 24 else 'all' if s == deg[n] else 'stop' if s else ''
    N.append(q)
for e in streets: e['a'], e['b'] = names[e['a']], names[e['b']]
# ---- corner radius: how much more pavement a junction has than its bare streets; one rounded square corner adds r^2 (1 - pi/4) ----
shape = {e['id']: LineString(np.array(e['p']).reshape(-1, 2)).buffer(e['w'] / 2, cap_style='flat') for e in streets}
for q in N:
    es = [e for e in streets if q['id'] in (e['a'], e['b'])]
    if len(es) < 3 or any(e['ws'] != 'measured' for e in es): continue
    disc = Point(q['x'], q['z']).buffer(24); bare = unary_union([shape[e['id']] for e in es]); dirs = []
    for e in es:
        c = np.array(e['p']).reshape(-1, 2); c = c if e['a'] == q['id'] else c[::-1]; f = LineString(c).interpolate(min(14, LineString(c).length)); dirs.append(math.degrees(math.atan2(f.y - q['z'], f.x - q['x'])) % 360)
    dirs.sort(); corners = sum(45 < (b - a) % 360 < 135 for a, b in zip(dirs, dirs[1:] + dirs[:1])); reach = bare.buffer(9)
    extra = allpaved.intersection(disc).intersection(reach).area - bare.intersection(disc).intersection(allpaved.buffer(.5)).area
    if corners and extra > 0: q['r'] = round(min(15, max(2, math.sqrt(extra / corners / 0.2146))), 1)
radii = [q['r'] for q in N if 'r' in q]; print('corner radius', len(radii), 'junctions, median', np.median(radii), 'middle half', np.percentile(radii, [25, 75]).round(1))
for e in streets:  # junction points moved a little when lines were shifted: make the ends meet again
    for k, i in (('a', 0), ('b', -2)):
        q = next(q for q in N if q['id'] == e[k]); e['p'][i if i == 0 else len(e['p']) - 2], e['p'][1 if i == 0 else len(e['p']) - 1] = q['x'], q['z']
# ---- which lines of campus.json these replace ----
net = unary_union([LineString(np.array(e['p']).reshape(-1, 2)) for e in streets]); shapely.prepare(net); drop = []
for i, r in enumerate(D['roads']):
    if r['t'] != 'road' or len(r['p']) < 4: continue
    l = LineString(np.array(r['p']).reshape(-1, 2)); d = [net.distance(l.interpolate(f, normalized=True)) for f in np.linspace(.02, .98, 15)]
    if np.mean(np.array(d) < 4.5) > 0.8: drop.append(i)
json.dump({'nodes': N, 'streets': streets, 'drop': drop}, open(sys.argv[2], 'w', encoding='utf8'), separators=(',', ':'), ensure_ascii=False)
c = collections.Counter; print(f"{len(N)} junctions {dict(c(q.get('c', 'end') for q in N))}, {len(streets)} streets, {sum(LineString(np.array(e['p']).reshape(-1, 2)).length for e in streets) / 1000:.1f} km; width {dict(c(e['ws'] for e in streets))}, lanes {dict(c(e['xs'] for e in streets))}, traffic {sum('t' in e for e in streets)}, crossings {sum(e.get('za', 0) + e.get('zb', 0) for e in streets)}; replaces {len(drop)} of {sum(r['t'] == 'road' for r in D['roads'])} lines; {os.path.getsize(sys.argv[2]) / 1024:.0f} KB")
for nm in ('Green Street', 'Wright Street', 'Springfield Avenue', 'Goodwin Avenue', 'Lincoln Avenue', 'Sixth Street', 'Daniel Street'):
    for e in [e for e in streets if nm in e['n']][:3]: print(e['n'], e['w'], e['ws'], ' '.join(f'{s[0]}{s[1]}{"-" if s[2] < 0 else ""}' for s in e['x']), e.get('t'), e.get('sp'))
if len(sys.argv) > 3:
    from PIL import Image, ImageDraw
    k = 1.0; im = Image.new('RGB', (int(FW * k), int(FH * k)), 'white'); d = ImageDraw.Draw(im); f = lambda p: [((p[i] - FX0) * k, (p[i + 1] - FZ0) * k) for i in range(0, len(p), 2)]
    for i, r in enumerate(D['roads']):
        if r['t'] == 'road': d.line(f(r['p']), fill='#e88' if i not in drop else '#ddd', width=2)
    for e in streets: d.line(f(e['p']), fill={'measured': '#06a', 'typical': '#a60'}[e['ws']], width=max(1, int(e['w'] * k / 2)))
    for q in N: x, y = f([q['x'], q['z']])[0]; d.ellipse([x - 5, y - 5, x + 5, y + 5], fill={'signal': 'red', 'all': 'purple', 'stop': 'orange'}.get(q.get('c'), 'black'))
    im.save(sys.argv[3])
