"""Measure the real roof shape of every campus building from the USGS lidar scan (April 2019).

For each building in campus.json with a usable lidar height:
  1. Take the building points (class 6) inside its footprint and make a height grid (0.8 m cells, 85th percentile
     per cell, so walls and dormer sides don't pull the roof down). Cells touching the outline are filled from inside.
  2. Clean the grid with a "piecewise plane" filter: around every cell, look at all the 5 x 5 or 7 x 7 windows that contain it,
     fit a plane to each and keep the prediction of the best-fitting one. Scan noise goes away while ridges, hips,
     domes and steps between wings stay sharp (a Kuwahara filter, but with planes instead of flat averages).
  3. Find the flat and sloped planes the roof is made of and build it from them (roof_planes.py): straight ridges, real steps.
  4. Domes and other free shapes, which planes don't fit: drape the grid with as few triangles as possible. Start with the outline, then keep adding the worst-fitting cell
     of every triangle until the surface is within TOL of the grid or the point budget is used up.
Buildings without a usable measurement (newer than the scan, or hidden by trees) get no entry and stay flat-topped.

Output data/roofs.bin.gz (gzip): "ROOF", uint32 header length, JSON header, then little-endian arrays:
  xz int16 (n, 2) in 5 cm steps, y uint16 centimeters above the ground at the building, tri uint16 (m, 3) per-building indices
Header "b" has one entry per building in campus.json order: 0 (flat) or [ring lengths..., total points, triangles].
Every building's points start with its outline rings in order (outer ring first), so the app can hang walls from them.

Usage: python tools/bake_roofs.py data/campus.json data/lidar_heights.json data/roofs.bin.gz
"""
import gzip, json, os, struct, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np, shapely
from scipy import ndimage
from scipy.spatial import Delaunay
from shapely.geometry import Polygon
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from roof_planes import plane_roof

CELL = 0.8
MAX_POINTS = 700   # interior points per building
S = 0.05           # stored xz step (m)


def poly(r):
    return Polygon(list(zip(r[0][0::2], r[0][1::2])), [list(zip(h[0::2], h[1::2])) for h in r[1:]])


def plane_filter(h, ok, WIN, passes=3):
    """Best-window plane prediction for every cell (h: heights, ok: measured cells)."""
    k = np.ones((WIN, WIN)); off = np.arange(WIN) - WIN // 2
    dx, dz = np.meshgrid(off, off); r = WIN // 2
    conv = lambda a, w: ndimage.correlate(a, w, mode='constant')
    for _ in range(passes):
        w = ok.astype(float); v = np.where(ok, h, 0.0)
        n, sx, sz = conv(w, k), conv(w, dx * k), conv(w, dz * k)
        sxx, szz, sxz = conv(w, dx * dx * k), conv(w, dz * dz * k), conv(w, dx * dz * k)
        sv, svx, svz, svv = conv(v, k), conv(v, dx * k), conv(v, dz * k), conv(v * v, k)
        M = np.stack([n + 1e-3, sx, sz, sx, sxx + 1e-2, sxz, sz, sxz, szz + 1e-2], -1).reshape(*h.shape, 3, 3)
        c = np.linalg.solve(M, np.stack([sv, svx, svz], -1)[..., None])[..., 0]
        res = (svv - c[..., 0] * sv - c[..., 1] * svx - c[..., 2] * svz) / np.maximum(n, 1)
        res = np.where(n >= 9, np.maximum(res, 0), np.inf) + 0.002 * (WIN * WIN - n)
        best, out = np.full(h.shape, np.inf), h.copy(); gx, gz = np.zeros(h.shape), np.zeros(h.shape)
        p = np.pad(res, r, constant_values=np.inf); pc = np.pad(c, ((r, r), (r, r), (0, 0)))
        for j in off:
            for i in off:  # window centred at (j, i) from the cell; the cell sits at (-i, -j) inside it
                rr = p[r + j:r + j + h.shape[0], r + i:r + i + h.shape[1]]
                cc = pc[r + j:r + j + h.shape[0], r + i:r + i + h.shape[1]]
                pred = cc[..., 0] - i * cc[..., 1] - j * cc[..., 2]
                rr = rr + 0.0005 * (i * i + j * j)
                m = rr < best; best[m] = rr[m]; out[m] = pred[m]; gx[m] = cc[..., 1][m]; gz[m] = cc[..., 2][m]
        h = np.where(np.isfinite(best), out, h)
        ok = ok | np.isfinite(best)
    return h, gx / CELL, gz / CELL, best


def ring_points(coords, sample, tol):
    """Outline points: the real corners, plus extra ones where the roof edge rises or falls along a wall."""
    out = []
    for a, b in zip(coords[:-1], coords[1:]):
        a, b = np.array(a), np.array(b); L = np.hypot(*(b - a))
        if L < 1e-6: continue
        t = np.linspace(0, 1, max(2, int(L / 0.8) + 1)); hs = sample(a + (b - a) * t[:, None])
        keep = {0, len(t) - 1}; todo = [(0, len(t) - 1)]
        while todo:  # Douglas-Peucker on the height profile
            i, j = todo.pop()
            if j - i < 2: continue
            e = np.abs(hs[i:j + 1] - np.interp(t[i:j + 1], [t[i], t[j]], [hs[i], hs[j]])); m = int(e.argmax()) + i
            if e.max() > tol: keep.add(m); todo += [(i, m), (m, j)]
        out += [a + (b - a) * t[i] for i in sorted(keep)[:-1]]
    return np.array(out)


def roof(args):
    r, x, z, h, ground, lx, lz, lh, decks = args
    p = orient(poly(r), 1.0)
    if not p.is_valid or p.is_empty: return None
    x0, z0, x1, z1 = p.bounds; nx, nz = int((x1 - x0) / CELL) + 3, int((z1 - z0) / CELL) + 3
    x0 -= CELL; z0 -= CELL
    gx, gz = np.meshgrid(x0 + (np.arange(nx) + .5) * CELL, z0 + (np.arange(nz) + .5) * CELL)
    def raster(x, z, h):  # 85th percentile height per cell
        i = ((z - z0) / CELL).astype(int); j = ((x - x0) / CELL).astype(int)
        m = (i >= 0) & (i < nz) & (j >= 0) & (j < nx); k, v = (i * nx + j)[m], (h - ground)[m]
        o = np.lexsort((v, k)); k, v = k[o], v[o]
        ids, start, cnt = np.unique(k, return_index=True, return_counts=True)
        g = np.full(nx * nz, np.nan); g[ids] = v[start + ((cnt - 1) * 0.85).astype(int)]
        return g.reshape(nz, nx)
    H, v = raster(x, z, h), h - ground
    inner = p.buffer(-0.5); inner = p if inner.is_empty else inner
    ok = np.isfinite(H) & shapely.contains_xy(inner, gx, gz) & (H > 1.5)
    if ok.sum() < 12: return None
    # Entrance terraces and courtyards that are part of the mapped outline: no roof points, but clear ground-level ones.
    # Only areas at least ~4 m across count, so a small offset between map and scan can't cut into the walls.
    L = raster(lx, lz, lh); pit = ndimage.binary_closing(np.isfinite(L) & (L < 4), np.ones((3, 3))) & ~ndimage.binary_dilation(ok) & shapely.contains_xy(p, gx, gz)
    pit = ndimage.binary_opening(pit, np.ones((5, 5)))
    if pit.any():
        L = L[tuple(ndimage.distance_transform_edt(~(np.isfinite(L) & (L < 4)), return_distances=False, return_indices=True))]
        H = np.where(pit, np.maximum(L, 0.15), H); ok = ok | pit
    near = ndimage.distance_transform_edt(~ok, return_distances=False, return_indices=True)
    H = H[tuple(near)]
    H = np.where(ok, ndimage.median_filter(H, 3), H)
    H, sx, sz, res = plane_filter(H, ok, 5 if p.area < 400 else 7); low = 0.15 if pit.any() else 2.0
    H = np.minimum(np.maximum(H, low), np.nanmax(v) + 0.5)
    for a, b, c, d in decks:  # roof_hints.json
        m = (gx > a) & (gx < c) & (gz > b) & (gz < d) & ok; H[m] = np.median(H[m]); sx[m] = sz[m] = 0; res[m] = 0
    try: clean = plane_roof(p, H, sx, sz, res, ok, gx, gz, CELL, low, bool(decks))
    except (shapely.errors.GEOSException, ValueError, StopIteration, KeyError): clean = None
    if clean: return (*clean, 1)
    def sample(q):
        return ndimage.map_coordinates(H, [(q[:, 1] - z0) / CELL - .5, (q[:, 0] - x0) / CELL - .5], order=1, mode='nearest')
    tol = 0.3 if p.area < 400 else 0.4 if p.area < 3000 else 0.5
    rings = [ring_points(list(c.coords), sample, tol) for c in [p.exterior, *p.interiors]]
    rings = [q for q in rings if len(q) >= 3]
    # Make sure every outline edge is an edge of the triangulation (split the ones that aren't).
    for _ in range(6):
        P = np.vstack(rings); T = Delaunay(P)
        E = {tuple(sorted(e)) for s in T.simplices for e in ((s[0], s[1]), (s[1], s[2]), (s[2], s[0]))}
        new, base, split = [], 0, False
        for q in rings:
            n, nq = len(q), []
            for a in range(n):
                b = (a + 1) % n; nq.append(q[a])
                if tuple(sorted((base + a, base + b))) not in E and np.hypot(*(q[a] - q[b])) > 0.4:
                    nq.append((q[a] + q[b]) / 2); split = True
            base += n; new.append(np.array(nq))
        rings = new
        if not split: break
    P = np.vstack(rings); nb = len(P); Y = sample(P)
    inside = shapely.contains_xy(p.buffer(-0.35), gx, gz)
    Q = np.c_[gx[inside], gz[inside]]; QH = H[inside]
    budget = min(MAX_POINTS, 60 + int(p.area / 4))
    if len(Q):
        T = Delaunay(P)
        for _ in range(40):
            s = T.find_simplex(Q); good = s >= 0
            tr = T.transform[s]; d = np.einsum('nij,nj->ni', tr[:, :2], Q - tr[:, 2]); bc = np.c_[d, 1 - d.sum(1)]
            e = np.where(good, np.abs((bc * Y[T.simplices[s]]).sum(1) - QH), 0); e[~np.isfinite(e)] = 0
            o = np.argsort(-e); o = o[e[o] > tol]
            _, first = np.unique(s[o], return_index=True); add = o[np.sort(first)][:max(8, (len(P) // 2))]
            add = add[:nb + budget - len(P)]
            if not len(add): break
            P = np.vstack([P, Q[add]]); Y = np.r_[Y, QH[add]]; T = Delaunay(P)
    tri = Delaunay(P).simplices; c = P[tri].mean(1)
    tri = tri[shapely.contains_xy(p, c[:, 0], c[:, 1])]
    a, b, cc = P[tri[:, 0]], P[tri[:, 1]], P[tri[:, 2]]
    area = (b[:, 0] - a[:, 0]) * (cc[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (cc[:, 0] - a[:, 0])
    tri = tri[np.abs(area) > 1e-3]; area = area[np.abs(area) > 1e-3]
    tri[area > 0] = tri[area > 0][:, ::-1]  # facing up once z points south
    cover = float(np.abs(area).sum() / 2 / p.area)
    if len(P) > 65000 or cover < 0.9: return None
    return [len(q) for q in rings], P, Y, tri, 0


def main():
    from lidar_ept import load
    CAMPUS, HEIGHTS, OUT = sys.argv[1:4]
    B = json.load(open(CAMPUS, encoding='utf8'))['buildings']; L = json.load(open(HEIGHTS))
    pts = load(); X, Z, H, C = pts['x'], pts['z'], pts['h'], pts['c']
    m = (C == 6) | (C == 2) | (C == 1); X, Z, H, C = X[m], Z[m], H[m], C[m]
    key = np.floor((Z + 1200) / 10).astype(np.int64) * 240 + np.floor((X + 1200) / 10).astype(np.int64)
    o = np.argsort(key, kind='stable'); key, X, Z, H, C = key[o], X[o], Z[o], H[o], C[o]
    def near(b):
        c0, c1 = int((b[0] + 1200) // 10), int((b[2] + 1200) // 10)
        return np.concatenate([np.arange(np.searchsorted(key, r * 240 + c0), np.searchsorted(key, r * 240 + c1, 'right'))
                               for r in range(int((b[1] + 1200) // 10), int((b[3] + 1200) // 10) + 1)])
    hints = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'roof_hints.json')))
    polys = [poly(b['r']).buffer(0) for b in B]; tree = shapely.STRtree(polys); jobs, who = [], []
    for i, (b, p, l) in enumerate(zip(B, polys, L)):
        c = p.centroid
        assert abs(c.x - l['c'][0]) < 0.2 and abs(c.y - l['c'][1]) < 0.2, 'lidar_heights.json does not match campus.json'
        if not l['ok'] or b.get('hs') != 'lidar': continue
        ring = p.buffer(15).difference(p.buffer(3))
        others = [polys[j] for j in tree.query(ring) if j != i]
        if others: ring = ring.difference(unary_union(others).buffer(1))
        idx = near(p.buffer(16).bounds); g = idx[C[idx] == 2]
        g = g[shapely.contains_xy(ring, X[g], Z[g])]
        if len(g) < 5: continue
        q = idx[C[idx] == 6]; q = q[shapely.contains_xy(p.buffer(0.3), X[q], Z[q])]
        w = idx[C[idx] != 6]; w = w[shapely.contains_xy(p, X[w], Z[w])]
        jobs.append((b['r'], X[q].astype(float), Z[q].astype(float), H[q].astype(float), float(np.median(H[g])),
                     *(a[w].astype(float) for a in (X, Z, H)), hints.get(b['n'], []))); who.append(i)
    if len(sys.argv) > 4: import pickle; pickle.dump([(B[i]['n'], j) for i, j in zip(who, jobs)], open(sys.argv[4], 'wb'))  # to try things out on a few
    head = [0] * len(B); xz, ys, ts = [], [], []; worst = []; made = []
    with ProcessPoolExecutor() as ex:
        for i, r in zip(who, ex.map(roof, jobs, chunksize=8)):
            if r is None: continue
            rings, P, Y, tri, clean = r; made.append((clean, B[i]['n'], polys[i].area))
            head[i] = [*rings, len(P), len(tri)]
            xz.append(np.round(P / S)); ys.append(np.round(Y * 100)); ts.append(tri); worst.append((len(tri), B[i]['n']))
    xz = np.vstack(xz).astype('<i2'); ys = np.concatenate(ys).clip(0, 65535).astype('<u2'); ts = np.vstack(ts).astype('<u2')
    meta = json.dumps({'n': len(B), 'step': S, 'points': len(xz), 'triangles': len(ts), 'b': head,
                       'source': 'USGS 3DEP lidar, 16 April 2019'}, separators=(',', ':')).encode()
    meta += b' ' * (-len(meta) % 4)
    with gzip.GzipFile(OUT, 'wb', 9, mtime=0) as f:
        f.write(b'ROOF' + struct.pack('<I', len(meta)) + meta + xz.tobytes() + ys.tobytes() + ts.tobytes())
    print(f"{sum(h != 0 for h in head)} roofs shaped, {sum(h == 0 for h in head)} left flat; {len(xz):,} points, "
          f"{len(ts):,} triangles, {os.path.getsize(OUT) / 1024:.0f} KB")
    print(sum(m[0] for m in made), 'from planes; draped:', [m[1] or '?' for m in sorted(made, key=lambda m: -m[2]) if not m[0]][:60])
    print('most triangles:', sorted(worst, key=lambda w: -w[0])[:6])


if __name__ == '__main__': main()
