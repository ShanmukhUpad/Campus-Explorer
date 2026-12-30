"""Turn a noisy roof height grid into a clean roof: flat decks, straight slopes, straight ridges and real steps.

A scan of a complicated roof (vents, ducts, scan noise) draped with triangles looks melted. Real roofs are made of a few
planes, so this finds them:
  1. Grow regions of cells that lie on one plane. Nearly level planes become exactly level, nearly equal decks get one
     height, slopes line up with the walls when they are close to it.
  2. Give every cell to the plane that fits it best, preferring the plane its neighbours have (no speckle), and drop patches
     too small to be a real part of the roof.
  3. Trace the patches as polygons that share their edges, straighten those edges and turn them parallel to the walls.
  4. Planes that meet at nearly the same height share a corner (ridges, valleys). Where they don't, there is a vertical step.
Every plane comes from the scan; nothing is added. Used by bake_roofs.py.
"""
import numpy as np, shapely
from scipy import ndimage
from shapely.geometry import Polygon, Point
from shapely.geometry.polygon import orient

G = 0.05  # all corners sit on this grid (m), the same step the file stores


def main_axis(p):
    """The building's main direction, 0 to 90 degrees (radians): the one most of its wall length follows."""
    c = np.array(p.exterior.coords); d = np.diff(c, axis=0); L = np.hypot(*d.T); a = np.arctan2(d[:, 1], d[:, 0])
    return float(np.angle((L * np.exp(4j * a)).sum()) / 4)


def fit(x, z, h):
    A = np.c_[np.ones(len(x)), x, z]
    return np.linalg.lstsq(A, h, rcond=None)[0]


def find_planes(H, sx, sz, res, use, gx, gz, cell, axis, small, tol, bend, known):
    planes, comps, free = [], [], use.copy()
    order = np.argsort(np.where(use, res, np.inf), axis=None)[:int(use.sum())]
    tries = 0
    for s in order:
        j, i = divmod(int(s), H.shape[1])
        if not free[j, i]: continue
        tries += 1
        if tries > 2500 or len(planes) >= 130: break
        c = np.array([H[j, i] - sx[j, i] * gx[j, i] - sz[j, i] * gz[j, i], sx[j, i], sz[j, i]]); comp = None
        for _ in range(3):
            z = c[0] + c[1] * gx + c[2] * gz; k = np.sqrt(1 + c[1] ** 2 + c[2] ** 2)
            cosine = (1 + c[1] * sx + c[2] * sz) / (k * np.sqrt(1 + sx * sx + sz * sz))
            m = free & (np.abs(H - z) < tol * k) & (cosine > bend); m[j, i] = True
            lab, _n = ndimage.label(m); new = lab == lab[j, i]
            if new.sum() < 6: comp = new; break
            comp = new; c = fit(gx[comp], gz[comp], H[comp])
        free &= ~comp
        slope = np.hypot(c[1], c[2])
        if comp.sum() * cell * cell < small or slope > 2.0: continue  # steeper than 63 degrees: a wall the scan smeared, not a roof
        rise = np.ptp(np.percentile(c[1] * gx[comp] + c[2] * gz[comp], [3, 97]))
        if slope < 0.09 or rise < 0.8: c = np.array([np.median(H[comp]), 0.0, 0.0])
        else:  # a slope that nearly runs square to a wall runs exactly square to it
            a = np.arctan2(c[2], c[1]) - axis; off = (a + np.pi / 4) % (np.pi / 2) - np.pi / 4
            if abs(off) < np.radians(11):
                a = a - off + axis; c[1], c[2] = slope * np.cos(a), slope * np.sin(a)
                c[0] = np.median(H[comp] - c[1] * gx[comp] - c[2] * gz[comp])
        planes.append(c); comps.append(comp)
    # On a flat-roofed building a small slope is nearly always the scan smearing a step or some equipment, not a roof.
    level_, tilted = (sum(m.sum() for c, m in zip(planes, comps) if (c[1] == 0 == c[2]) == t) for t in (True, False))
    if level_ > 3 * tilted and not known:
        keep = [k for k, (c, m) in enumerate(zip(planes, comps)) if c[1] == 0 == c[2] or m.sum() * cell * cell > max(45, 0.03 * use.sum() * cell * cell)]
        planes, comps = [planes[k] for k in keep], [comps[k] for k in keep]
    # Decks within a hand's width or two of each other are one deck.
    flat = sorted((k for k, c in enumerate(planes) if c[1] == 0 == c[2]), key=lambda k: planes[k][0]); group = []
    for k in flat + [None]:
        if k is not None and (not group or planes[k][0] - planes[group[0]][0] < 0.4): group.append(k); continue
        if group:
            w = [comps[g].sum() for g in group]; h = float(np.average([planes[g][0] for g in group], weights=w))
            for g in group: planes[g][0] = h
        group = [k]
    return planes, comps


def assign(H, planes, comps, use, gx, gz, cell, small):
    """Label every cell with a plane: fit + closeness to where that plane was found + agreement with the neighbours."""
    K = len(planes); cost = np.empty((K, *H.shape)); eight = np.ones((3, 3)); eight[1, 1] = 0
    for k, (c, m) in enumerate(zip(planes, comps)):
        far = ndimage.distance_transform_edt(~m) * cell
        e = np.minimum(np.abs(H - (c[0] + c[1] * gx + c[2] * gz)) / np.sqrt(1 + c[1] ** 2 + c[2] ** 2), 1.6)
        cost[k] = ndimage.uniform_filter(e, 3) + 0.07 * far
    lab = cost.argmin(0)
    for _ in range(10):
        same = np.stack([ndimage.correlate((lab == k).astype(float), eight, mode='nearest') for k in range(K)])
        new = (cost + 0.13 * (8 - same)).argmin(0)
        if (new == lab).all(): break
        lab = new
    for _ in range(4):  # patches that are too small or too thin join a neighbour
        bad = np.zeros(H.shape, bool)
        for k in np.unique(lab):
            m = lab == k; core = ndimage.binary_opening(m, np.ones((3, 3)))
            seg, n = ndimage.label(core); keep = np.zeros(n + 1, bool)
            if n: keep[1:] = ndimage.sum(core & use, seg, np.arange(1, n + 1)) * cell * cell >= small
            good = keep[seg]
            bad |= m & ~(ndimage.binary_dilation(good, np.ones((3, 3))) & m)
        if not bad.any() or bad.all(): break
        near = ndimage.distance_transform_edt(bad, return_distances=False, return_indices=True)
        lab = lab[tuple(near)]
    return lab


def straighten(polys, axis, corners=True):
    """Turn edges that nearly follow the walls exactly parallel to them, moving shared corners together."""
    c, s = np.cos(-axis), np.sin(-axis); ids, pts, rings = {}, [], []
    def vid(x, y):
        k = (round(x, 4), round(y, 4))
        if k not in ids: ids[k] = len(pts); pts.append((c * x - s * y, s * x + c * y))
        return ids[k]
    for p in polys:
        rings.append([[vid(*q) for q in r.coords[:-1]] for r in [p.exterior, *p.interiors]])
    P = np.array(pts); new = P.copy()
    for ax in (0, 1):  # edges along the other axis keep one value on this one
        parent = list(range(len(P)))
        def find(i):
            while parent[i] != i: parent[i] = parent[parent[i]]; i = parent[i]
            return i
        w = np.zeros(len(P))
        for rs in rings:
            for r in rs:
                for a, b in zip(r, r[1:] + r[:1]):
                    d = np.abs(P[a] - P[b]); L = d[1 - ax]
                    if L > 1.0 and d[ax] < 0.36 * L and d[ax] < 1.5: parent[find(a)] = find(b); w[a] += L; w[b] += L
        roots = np.array([find(i) for i in range(len(P))])
        for r in np.unique(roots):
            m = np.where(roots == r)[0]
            if len(m) > 1:
                v = np.average(P[m, ax], weights=w[m] + 1e-6)
                if np.abs(P[m, ax] - v).max() < 1.6: new[m, ax] = v
    # A short slanted edge between two square ones is a corner the grid clipped: put the corner back.
    near = {}
    for rs in rings:
        for r in rs:
            for a, b in zip(r, r[1:] + r[:1]): near.setdefault(a, set()).add(b); near.setdefault(b, set()).add(a)
    kind = lambda a, b: 0 if abs(new[a, 1] - new[b, 1]) < 0.02 else 1 if abs(new[a, 0] - new[b, 0]) < 0.02 else 2
    done = set()
    for rs in rings if corners else []:
        for r in rs:
            for i in range(len(r)):
                a, b, d, e = r[i - 1], r[i], r[(i + 1) % len(r)], r[(i + 2) % len(r)]
                if len({a, b, d, e}) < 4 or {b, d} & done or len(near[b]) != 2 or len(near[d]) != 2: continue
                k0, k1, k2 = kind(a, b), kind(b, d), kind(d, e)
                if k1 != 2 or {k0, k2} != {0, 1} or np.hypot(*(new[b] - new[d])) > 5: continue
                q = np.array([new[d, 0], new[b, 1]] if k0 == 0 else [new[b, 0], new[d, 1]])
                if np.dot(q - new[b], new[b] - new[a]) < 0 or np.dot(q - new[d], new[d] - new[e]) < 0: continue
                new[b] = new[d] = q; done |= {b, d}
    out = np.c_[c * new[:, 0] + s * new[:, 1], -s * new[:, 0] + c * new[:, 1]]
    slim = lambda r: [q for i, q in enumerate(map(tuple, np.round(out[r], 6))) if i == 0 or q != tuple(np.round(out[r[i - 1]], 6))]
    if any(len(set(slim(r))) < 3 for rs in rings for r in rs): return polys
    res = [Polygon(slim(rs[0]), [slim(r) for r in rs[1:]]) for rs in rings]
    return res if all(q.is_valid and q.area > 0 for q in res) else polys


def plane_roof(*args):
    """Strict first; roofs crowded with dormers and equipment get a second, more forgiving look."""
    return attempt(*args, 0.32, 0.965, 0.6 if args[-1] else 1.0, 0.55) or attempt(*args, 0.6, 0.90, 0.6, 0.85)


def attempt(p, H, sx, sz, res, ok, gx, gz, cell, low, known, tol, bend, share, limit):
    """p: outline; H, sx, sz, res: filtered heights, slopes and fit error per cell. known: its level decks were read off an aerial
    photo (roof_hints.json), so every slope found is real. Returns rings, points, heights, triangles, or None."""
    use = shapely.contains_xy(p.buffer(0.2), gx, gz) & np.isfinite(H); axis = main_axis(p)
    small = share * (6 if p.area < 400 else 14 if p.area < 1500 else 26)
    if use.sum() < 12: return None
    planes, comps = find_planes(H, sx, sz, res, use & ok, gx, gz, cell, axis, small, tol, bend, known)
    # Towers: few scan points, so no clean plane, but they stand far above everything else. They get a level top.
    if planes:
        done = np.any(comps, axis=0); rest = use & ok & ~done & (H > np.percentile(H[done], 95) + 5); seg, n = ndimage.label(rest)
        for k in range(1, n + 1):
            m = seg == k
            if m.sum() * cell * cell >= 14: planes.append(np.array([np.percentile(H[m], 85), 0.0, 0.0])); comps.append(m)
    if not planes: return None
    lab = assign(H, planes, comps, use, gx, gz, cell, small)
    # Merge labels with identical planes, then check the result still says what the scan says.
    names = {}; lab = np.array([names.setdefault(tuple(np.round(c, 4)), k) for k, c in enumerate(planes)])[lab]
    C = np.array(planes); Z = C[lab, 0] + C[lab, 1] * gx + C[lab, 2] * gz
    err = np.abs(H - Z)[use & ok] / np.sqrt(1 + C[lab, 1] ** 2 + C[lab, 2] ** 2)[use & ok]
    if np.percentile(err, 75) > limit: return None  # a dome or a very free shape: the draped mesh does it better
    # Patches as polygons with shared edges.
    ex = gx[0, 0] + (np.arange(gx.shape[1] + 1) - .5) * cell; ez = gz[0, 0] + (np.arange(gx.shape[0] + 1) - .5) * cell  # shared exactly by neighbours
    boxes = shapely.box(*np.meshgrid(ex[:-1], ez[:-1]), *np.meshgrid(ex[1:], ez[1:])); polys, names = [], []
    for k in np.unique(lab):
        u = shapely.coverage_union_all(boxes[lab == k])
        for q in shapely.get_parts(u): polys.append(q); names.append(k)
    if len(polys) > 1:
        simple = list(shapely.coverage_simplify(np.array(polys), 1.9 if p.area < 400 else 2.7))
        if all(q.geom_type == 'Polygon' and q.is_valid and not q.is_empty for q in simple):
            for corners in (True, False):
                r = build(p, straighten(simple, axis, corners), names, C, H, use, gx, gz, cell, low)
                if r: return r
            r = build(p, simple, names, C, H, use, gx, gz, cell, low)
            if r: return r
    return build(p, polys, names, C, H, use, gx, gz, cell, low)


def build(p, polys, names, C, H, use, gx, gz, cell, low):
    """Patches and their planes -> outline rings, corners, heights, triangles (None if the pieces don't fit together)."""
    # Cut them to the building's outline. Corners that fall next to a corner of the outline move onto it.
    corners = shapely.MultiPoint([q for r in [p.exterior, *p.interiors] for q in r.coords[:-1]])
    lines = shapely.union_all([q.boundary for q in polys]).intersection(p.buffer(1))
    lines = shapely.snap(lines, corners, 0.6)
    net = shapely.union_all([lines, p.boundary], grid_size=G)
    tree = shapely.STRtree(polys); faces = []
    for f in shapely.get_parts(shapely.polygonize([net])) if net.geom_type == 'LineString' else shapely.get_parts(shapely.polygonize(shapely.get_parts(net))):
        q = f.representative_point()
        if f.area < 0.02 or not p.contains(q): continue
        hit = tree.query(q, predicate='intersects')
        k = names[hit[0]] if len(hit) else names[tree.nearest(q)]
        faces.append((orient(f, 1.0), k))
    if not faces or abs(sum(f.area for f, _ in faces) - p.area) > 0.03 * p.area: return None
    # Heights at every corner, shared between planes that meet there.
    key = lambda q: (int(round(q[0] / G)), int(round(q[1] / G)))
    top = ndimage.maximum_filter(np.where(use, H, -np.inf), 5); bot = ndimage.minimum_filter(np.where(use, H, np.inf), 5)
    x0, z0 = gx[0, 0], gz[0, 0]; at = {}
    for f, k in faces:
        for r in [f.exterior, *f.interiors]:
            for q in r.coords[:-1]: at.setdefault(key(q), set()).add(k)
    level = {}
    for v, ks in at.items():
        x, z = v[0] * G, v[1] * G; hs = []
        j = min(max(int(round((z - z0) / cell)), 0), H.shape[0] - 1); i = min(max(int(round((x - x0) / cell)), 0), H.shape[1] - 1)
        for k in ks:
            c = C[k]; s = float(np.hypot(c[1], c[2])); h = c[0] + c[1] * x + c[2] * z
            if s > 0 and np.isfinite(top[j, i]): h = min(max(h, bot[j, i] - 0.5), top[j, i] + 0.5)
            hs.append((max(h, low), s, k))
        hs.sort(); group = [hs[0]]
        for h in hs[1:] + [None]:
            g = group[-1]
            if h is not None and h[0] - g[0] <= (0.25 if h[1] == 0 == g[1] else 0.5 + 0.8 * max(h[1], g[1])): group.append(h); continue
            decks = sorted({q[0] for q in group if q[1] == 0})  # level decks stay level: slopes come to them
            for q in group: level[v, q[2]] = round(float(min(decks, key=lambda d: abs(d - q[0])) if decks else np.mean([q[0] for q in group])), 2)
            group = [h]
    P, ids, tris = [], {}, []
    def pid(v, h):
        if (v, h) not in ids: ids[v, h] = None; P.append((v, h)); ids[v, h] = len(P) - 1
        return ids[v, h]
    edges = {}
    for n, (f, k) in enumerate(faces):
        for r in [f.exterior, *f.interiors]:
            c = [key(q) for q in r.coords]
            for a, b in zip(c[:-1], c[1:]):
                if a != b: edges[a, b] = k
    # The outline, as loops of edges that only one face has. Where the roof steps along a wall, that spot is listed twice.
    rim = {}
    for (a, b), k in edges.items():
        if (b, a) not in edges:
            if a in rim: return None
            rim[a] = (b, k)
    rings, todo = [], dict(rim)
    for r in [p.exterior, *p.interiors]:
        c = [key(q) for q in r.coords[:-1]]; start = next((v for v in c if v in todo), None)
        if start != c[0]: return None
        loop, v = [], start; before = next(k for (a, (b, k)) in rim.items() if b == start)
        while v in todo:
            b, k = todo.pop(v); h0, h1 = level[v, before], level[v, k]
            if h0 != h1 and loop: loop.append((v, h0))
            loop.append((v, h1)); before = k; v = b
        if v != start or not set(c) <= {q for q, _ in loop}: return None
        if level[start, before] != loop[0][1]: loop.append((start, level[start, before]))
        rings.append(loop)
    if todo: return None
    base = []
    for loop in rings: base += loop
    for q in base: P.append(q); ids.setdefault(q, len(P) - 1)
    for f, k in faces:
        for t in shapely.get_parts(shapely.constrained_delaunay_triangles(f)):
            v = [key(q) for q in orient(t, 1.0).exterior.coords[:-1]]
            if len(set(v)) == 3: tris.append([pid(q, level[q, k]) for q in v][::-1])  # facing up, because z points south
    for (a, b), k in edges.items():
        g = edges.get((b, a))
        if g is None or a > b: continue
        fa, fb, ga, gb = level[a, k], level[b, k], level[a, g], level[b, g]
        if fa == ga and fb == gb: continue
        A0, B0, A1, B1 = pid(a, ga), pid(b, gb), pid(a, fa), pid(b, fb)
        if fb != gb: tris.append([A0, B1, B0])  # faces the lower side, whichever that is
        if fa != ga: tris.append([A0, A1, B1])
    XY = np.array([v for v, _ in P], float) * G; Y = np.array([h for _, h in P])
    return [len(r) for r in rings], XY, Y, np.array(tris)
