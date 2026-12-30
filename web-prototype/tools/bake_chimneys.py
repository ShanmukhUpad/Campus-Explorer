"""Find real chimneys on the buildings whose fronts are modelled from photos (src/facades.js), in the USGS lidar scan.

The roof bake smooths small things away. Here a chimney is a block of points about 3 m above the roof around it and
at most 3.5 x 5 m wide. Only buildings listed in facades.js with `chimneys` are searched (a photo shows that they have
some), so roof machinery on other buildings isn't mistaken for chimneys.

Output data/chimneys.json: {building name: [[x, z, width, depth, bottom, top] in meters above the ground at the building]}
Usage: python tools/bake_chimneys.py data/campus.json src/facades.js,src/foundfacades.js,src/housefacades.js,src/morefacades.js data/chimneys.json
"""
import json, os, re, sys
import numpy as np, shapely
from scipy import ndimage
from shapely.geometry import Polygon
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lidar_ept import load

CELL = 0.5
CAMPUS, SPECS, OUT = sys.argv[1:4]
src = '\n'.join(open(p, encoding='utf8').read() for p in SPECS.split(','))  # one or more files, comma-separated
want = set(m[0] or m[1] for m in re.findall(r"""^  (?:'([^\n']+)'|"([^\n"]+)"): (?:kinley\(|\{[^\n]*chimneys:)""", src, re.M))
B = [b for b in json.load(open(CAMPUS, encoding='utf8'))['buildings'] if b['n'] in want]
P = load(); keep = P['h'] > 0; X, Z, H, C = P['x'], P['z'], P['h'], P['c']; order = np.argsort(X); xs = X[order]
out = {}
for b in B:
    r = b['r'][0]; p = Polygon(list(zip(r[0::2], r[1::2]))).buffer(0); x0, z0, x1, z1 = p.buffer(16).bounds
    i = order[np.searchsorted(xs, x0):np.searchsorted(xs, x1)]; i = i[(Z[i] > z0) & (Z[i] < z1)]
    ring = shapely.contains_xy(p.buffer(15).difference(p.buffer(3)), X[i], Z[i])
    ground = float(np.median(H[i[ring & (C[i] == 2)]]))
    q = i[shapely.contains_xy(p.buffer(0.6), X[i], Z[i]) & (H[i] > ground + 3) & np.isin(C[i], (1, 6))]
    gx, gz = ((X[q] - x0) / CELL).astype(int), ((Z[q] - z0) / CELL).astype(int)
    h = np.full((int((z1 - z0) / CELL) + 2, int((x1 - x0) / CELL) + 2), -1.0); np.maximum.at(h, (gz, gx), H[q] - ground)
    ok = h > 0; full = h[tuple(ndimage.distance_transform_edt(~ok, return_distances=False, return_indices=True))]
    base = ndimage.percentile_filter(full, 50, size=13); tall = ok & (full - base > 1.8); found = []
    while tall.any():  # highest first: everything within 1 m of its top, touching it, is one chimney
        j = np.unravel_index(np.argmax(np.where(tall, full, -1)), full.shape); top = full[j]
        lab, _ = ndimage.label(tall & (full > top - 1.0), np.ones((3, 3))); m = lab == lab[j]; jz, jx = np.where(m)
        around = ndimage.binary_dilation(m, iterations=5) & ~ndimage.binary_dilation(m, iterations=2)
        free = top - np.percentile(full[around], 80)  # how far it stands clear of everything next to it
        w, d = (np.ptp(jx) + 1) * CELL, (np.ptp(jz) + 1) * CELL
        if m.sum() >= 3 and w <= 5 and d <= 5 and min(w, d) <= 3.5 and 1 <= max(w, d) and free > 1.7 and top - np.median(base[m]) > 2.9 and not (min(w, d) < 1.2 and top - np.median(base[m]) > 8):
            found.append([round(float(x0 + (jx.min() + jx.max() + 1) / 2 * CELL), 1), round(float(z0 + (jz.min() + jz.max() + 1) / 2 * CELL), 1),
                          max(0.9, float(w)), max(0.9, float(d)), round(float(np.median(base[m])) - 2.0, 1), round(float(top), 1)])
        tall &= ~ndimage.binary_dilation(m, iterations=3)
    # A chimney with a hollow top can come out as two halves: keep the higher one, made at least 1.2 m wide.
    found = [c for n, c in enumerate(found) if not any(np.hypot(c[0] - e[0], c[1] - e[1]) < 3 for e in found[:n])]
    for c in found: c[2], c[3] = max(c[2], 1.2), max(c[3], 1.2)
    if found: out[b['n']] = found
json.dump(out, open(OUT, 'w', encoding='utf8'), separators=(',', ':'))
print({k: len(v) for k, v in out.items()}, 'none found:', sorted(want - set(out)))
