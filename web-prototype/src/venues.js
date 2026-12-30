// Sports venues, round barns, Research Park and the two city buildings at the old model's edge. Same format and rules as
// facades.js: photos were only looked at (data/facade_photos.json), sizes come from the scan, the map and the 2025 aerial
// photo; sides nobody photographed keep the building's material without windows.

import * as THREE from 'three';
import { MAT } from './facade.js';
import { LOOK } from './facadekit.js';
import { glaze } from './morefacades.js';

const block = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z); // y = bottom
const box = (k, x0, x1, y0, y1, z0, z1, look) => k.add(block(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, y0, (z0 + z1) / 2), look);
/** A surface around a middle point: rows of [radius, height] at n steps around, at(i, j) -> [r, y]. */
const around = (k, cx, cz, n, rows, at, look) => {
  const P = [], v = (i, j) => { const [r, y] = at(i, j % n), a = (2 * Math.PI * j) / n; return [cx + r * Math.sin(a), y, cz + r * Math.cos(a)]; };
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < n; j++) { const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1); P.push(...a, ...b, ...c, ...a, ...c, ...d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); k.add(g, look);
};
const lathe = (k, cx, cz, pts, look, n = 32) => k.add(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n).translate(cx, 0, cz), look);

// ---------- State Farm Center: folded concrete dome on a folded bowl, glass between the ribs ----------
const DOME = [[2.6, 32.4], [10, 31.6], [18, 30.8], [26, 29.6], [34, 28], [42, 25.2], [49, 21.9], [55, 18.2], [59, 15.2], [61.6, 12.9]]; // radius, height: from the scan
const arena = (at, k) => {
  const X = -741.3, Z = 1232.3, N = 96, wave = (j) => (j % 2 ? 1 : -1);
  around(k, X, Z, N, DOME.length, (i, j) => { const [r, y] = DOME[i]; return [r, y + wave(j) * [0, 0.35, 0.65, 0.9, 1.1, 1.2, 1.2, 1, 0.6, 0][i]]; }, 'white');
  lathe(k, X, Z, [[2.8, 32.2], [2.8, 32.9], [0.01, 33.1]], 'white', 16);
  lathe(k, X, Z, [[60.6, 11.1], [62.1, 11.2], [62.3, 13], [61.4, 13.1]], 'concrete', 96); // rim
  around(k, X, Z, N, 3, (i, j) => [[61.2, 11.3], [56.2 + (j % 2 ? 0 : 1.7), 8.4], [51.6 + (j % 2 ? 0 : 2), 4.9 + (j % 2 ? 0 : 2)]][i], 'concrete'); // ribs under the bowl
  around(k, X, Z, 48, 2, (i) => [[55.6, 9], [49.5, 2]][i], 'pane');
  for (const [r, y] of [[50.7, 3.4], [51.9, 4.8], [53.1, 6.3]]) lathe(k, X, Z, [[r, y - 0.07], [r + 0.16, y], [r, y + 0.07]], 'silver', 48);
  for (let j = 0; j < N; j++) { // glazing bars
    const a = (2 * Math.PI * (j + 0.5)) / N, g = new THREE.BoxGeometry(0.12, 7, 0.14).rotateX(Math.atan2(5.5, 6.6)).translate(0, 5, 52.05).rotateY(a).translate(X, 0, Z); k.add(g, 'silver');
  }
};

// ---------- Gies Memorial Stadium: colonnades along both sides, brick towers at the four corners ----------
const colonnade = (f) => {
  const h = f.L / 2, n = 32, p = f.L / n; f.patch(-h, h, 0, 0.9, 'stone', 0.12).box(-h, h, 12.9, 13.9, 0, 0.7, 'stone').patch(-h, h, 13.9, 21.4, 'dark', 0.06);
  f.columns(Array.from({ length: n }, (_, i) => -h + (i + 0.5) * p), 13.9, 21.4, 0.55, 0.45, 'stone'); f.box(-h, h, 21.4, 23.6, 0, 1.1, 'stone').box(-h, h, 23.6, 24, 0, 1.4, 'stone');
  const m = Math.round(f.L / 8.8), q = f.L / m; for (let i = 0; i < m; i++) f.win(-h + (i + 0.5) * q, 0.9, 3.6, 6.4, '3x3 dark round surround', 0.1);
};
const portal = (f) => { const h = f.L / 2; f.box(-h, h, 0, 25.6, 0, 0.5, 'stone').box(-h - 0.2, h + 0.2, 25.6, 26.4, 0, 0.9, 'stone'); f.win(0, 0.6, 4.6, 9, '3x4 dark round surround', 0.56, 'stone'); f.patch(-h + 1.4, h - 1.4, 14.4, 21.4, 'dark', 0.56); f.columns([-2.4, 0, 2.4], 14.4, 21.4, 0.5, 0.8, 'stone'); };
const tower = (c = 0, w = 17) => (f) => {
  const a = Math.max(-f.L / 2, c - w / 2), b = Math.min(f.L / 2, c + w / 2), T = f.eave(a + 0.5, b - 0.5); if (T < 20) return;
  f.box(a, b, 12.9, 13.6, 0, 0.35, 'stone').box(a, b, T - 1.5, T - 0.9, 0, 0.4, 'stone').box(a - 0.1, b + 0.1, T - 0.3, T + 0.2, 0, 0.5, 'stone');
  f.box(c - 5.1, c + 5.1, 13.6, T - 1.5, 0, 0.3, 'stone'); for (const u of [-3.1, 0, 3.1]) f.win(c + u, 14.2, 1.9, T - 16.4, '2x5 dark bare', 0.34, 'stone');
  for (const u of [-6.9, 6.9]) f.win(c + u, T - 3.8, 1.3, 1.3, '1x1 dark round surround', 0.1);
};
const pressRow = (f, y0, y1) => { const h = f.L / 2, n = Math.max(1, Math.round((y1 - y0) / 4.6)), F = (y1 - y0) / n; f.box(-h, h, y0, y1, -0.6, 0, 'greyl'); for (let i = 0; i < n; i++) glaze(f, -h + 0.5, h - 0.5, y0 + i * F + 1.2, y0 + (i + 1) * F - 0.5, Math.round(f.L / 2.4), '1x2 grey blue bare', 'greyl', 0.06); };
// ---------- The inside of the stadium ----------
// Measured in the 2019 lidar scan, where single rows can be told apart: rows 26 inches (0.66 m) deep, their heights, the stair openings every 14 m, and the
// lower bowl as one sweep of parallel rows round the south end. Paint on the turf: field centre and turn from the scan, letters and boxes from the 2023 and 2025
// aerial photos. Colours, walls and rails: open photos of 2014 and 2021 and press photos of 2026. All of it is drawn in the stadium's own directions: u across the field (east), v along it (south).
// The real field lies 5.3 m below the street. The model's ground is flat, so the lower rows are pressed together to 72 % of their height; above that nothing is squeezed.
for (const [k, c] of Object.entries({ turf2: 0x528548, paint: 0xe9e9e4, navyp: 0x1d2b4d, bench: 0xc3c8ca, tread: 0x969c9f, underb: 0x646a6e, tanb: 0xc6bda6, tantread: 0x9a927f, step: 0xa9aeb0, seatback: 0xd0582e, screen: 0x14181f, void: 0x24262a, optic: 0xd7e021, poleb: 0x202326, raw: 0xb3aea2 })) LOOK[k] = { mat: ['void', 'screen'].includes(k) ? MAT.stucco : MAT.flat, color: new THREE.Color(c) };
LOOK.turf = { mat: MAT.flat, color: LOOK.turf.color }; LOOK.illini = { mat: MAT.flat, color: LOOK.illini.color }; // flat: snow lies on them in winter

const CX = -745.47, CZ = 895.2, COS = Math.cos(0.01434), SIN = Math.sin(0.01434), toUV = (x, z) => [(x - CX) * COS - (z - CZ) * SIN, (x - CX) * SIN + (z - CZ) * COS], fromUV = ([u, v]) => [CX + u * COS + v * SIN, CZ - u * SIN + v * COS];
const toModel = (h) => (h < 8.6 ? 0.72 * h : h < 17.4 ? 6.19 + 0.944 * (h - 8.6) : h - 2.9); // height above the real field -> height in the model
const LOW = [0.53, 0.7, 0.88, 1.05, 1.22, 1.41, 1.6, 1.79, 2, 2.21, 2.42, 2.63, 2.85, 3.07, 3.29, 3.49, 3.71, 3.95, 4.16, 4.39, 4.62, 4.86, 5.08, 5.32, 5.56, 5.79, 6.03, 6.26, 6.51, 6.72, 6.95, 7.18, 7.43, 7.68, 7.93, 8.19, 8.45, 8.7, 8.96, 9.23, 9.48]; // bench tops
const AISLES = Array.from({ length: 9 }, (_, i) => -48.47 + 13.97 * i).slice(0, 8), BEND = [63.4, 70.7, 78.1, 86.2, 98.8, 112.1, 125.4]; // along the straight stands, and on round the bend
// The bowl's rows are parallel curves: straight, a tight corner, a wide arc. p runs along them from the north end (in m on the straight), a = metres back from the first row.
const RC = 4.24, RB = 88.41, UC = 34.49, VC = 62.83, VB = -13.95, TURN = 24.19, PC = VC + (90 - TURN) * 0.35, PM = PC + TURN * 1.9, rad = Math.PI / 180;
const bowl = (s) => (a, p) => { if (p <= VC) return [s * (38.73 + a), p]; const big = p > PC, t = (big ? TURN - (p - PC) / 1.9 : 90 - (p - VC) / 0.35) * rad, r = a + (big ? RB : RC); return [s * ((big ? 0 : UC) + r * Math.sin(t)), (big ? VB : VC) + r * Math.cos(t)]; };
const pWall = (a) => PC + (TURN - Math.asin(35 / (RB + a)) / rad) * 1.9; // where a row meets the wall at the foot of the bend, 35 m from the middle
const perMetre = (a, p) => (p <= VC ? 1 : p > PC ? 1.9 / rad / (RB + a) : 0.35 / rad / (RC + a));
const PRESS = [[-69.3, -61], [-72.8, -19.5], [-72.8, 20.5], [-69.3, 60.5]]; // front of the press box, which the scan shows bending away from the field in the middle
const pressAt = (p) => { let i = 0; while (i < 2 && p > PRESS[i + 1][1]) i++; const [a, b] = [PRESS[i], PRESS[i + 1]]; return -(a[0] + ((b[0] - a[0]) * (p - a[1])) / (b[1] - a[1])); };

/** Collects flat pieces per paint. Points are [u, height, v]; n says roughly which way a piece faces. */
const sheets = (k) => {
  const S = {}, o = {
    quad(look, A, B, C, D, n) {
      const x = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], y = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], d = (x[1] * y[2] - x[2] * y[1]) * n[0] + (x[2] * y[0] - x[0] * y[2]) * n[1] + (x[0] * y[1] - x[1] * y[0]) * n[2];
      const P = (S[look] ??= []); for (const [u, h, v] of d < 0 ? [A, C, B, A, D, C] : [A, B, C, A, C, D]) P.push(CX + u * COS + v * SIN, h, CZ - u * SIN + v * COS); return o;
    },
    /** Quads between two lines of points. */
    strip(look, a, b, n) { for (let i = 0; i + 1 < a.length; i++) o.quad(look, a[i], a[i + 1], b[i + 1], b[i], n); return o; },
    flat(look, u0, u1, v0, v1, y) { return o.quad(look, [u0, y, v0], [u1, y, v0], [u1, y, v1], [u0, y, v1], [0, 1, 0]); },
    block(look, u0, u1, y0, y1, v0, v1, top = look) { for (const [u, s] of [[u0, -1], [u1, 1]]) o.quad(look, [u, y0, v0], [u, y0, v1], [u, y1, v1], [u, y1, v0], [s, 0, 0]); for (const [v, s] of [[v0, -1], [v1, 1]]) o.quad(look, [u0, y0, v], [u1, y0, v], [u1, y1, v], [u0, y1, v], [0, 0, s]); o.flat(top, u0, u1, v0, v1, y1); if (y0 > 1) o.quad(look, [u0, y0, v0], [u1, y0, v0], [u1, y0, v1], [u0, y0, v1], [0, -1, 0]); return o; },
    /** A wall along points [u, v, foot, top], t thick, with a coping. */
    wall(look, pts, t, cap = 'smooth') {
      const N = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [((b[1] - a[1]) / l) * t / 2, (-(b[0] - a[0]) / l) * t / 2]; });
      const L = (s, h) => pts.map((p, i) => [p[0] + s * N[i][0], p[h], p[1] + s * N[i][1]]), n = [N[0][0], 0, N[0][1]];
      return o.strip(look, L(1, 2), L(1, 3), n).strip(look, L(-1, 2), L(-1, 3), n.map((q) => -q)).strip(cap, L(1, 3), L(-1, 3), [0, 1, 0]);
    },
    done() { for (const [look, P] of Object.entries(S)) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); k.add(g, look); } },
  };
  return o;
};

// Block letters and figures as bars in a box one high: width, then [left, bottom, right, top] or four corners of a slanted bar.
const TYPE = {
  I: [0.28, [0, 0, 0.28, 1]], L: [0.62, [0, 0, 0.27, 1], [0.2, 0, 0.62, 0.22]], N: [0.8, [0, 0, 0.25, 1], [0.55, 0, 0.8, 1], [0.1, 1, 0.3, 1, 0.7, 0, 0.5, 0]], O: [0.76, [0, 0.1, 0.26, 0.9], [0.5, 0.1, 0.76, 0.9], [0.09, 0, 0.67, 0.21], [0.09, 0.79, 0.67, 1]],
  S: [0.72, [0, 0, 0.72, 0.2], [0.46, 0.15, 0.72, 0.5], [0, 0.4, 0.72, 0.6], [0, 0.5, 0.26, 0.85], [0, 0.8, 0.72, 1]], F: [0.62, [0, 0, 0.27, 1], [0.2, 0.79, 0.62, 1], [0.2, 0.42, 0.56, 0.62]], A: [0.78, [0, 0, 0.25, 0.9], [0.53, 0, 0.78, 0.9], [0.1, 0.79, 0.68, 1], [0.2, 0.3, 0.6, 0.5]],
  M: [0.98, [0, 0, 0.25, 1], [0.73, 0, 0.98, 1], [0.05, 1, 0.3, 1, 0.58, 0.3, 0.4, 0.3], [0.68, 1, 0.93, 1, 0.58, 0.3, 0.4, 0.3]], Y: [0.78, [0.26, 0, 0.52, 0.5], [0, 1, 0.27, 1, 0.52, 0.42, 0.26, 0.42], [0.51, 1, 0.78, 1, 0.52, 0.42, 0.26, 0.42]], T: [0.66, [0.2, 0, 0.46, 1], [0, 0.79, 0.66, 1]],
  B: [0.74, [0, 0, 0.27, 1], [0.48, 0.08, 0.74, 0.46], [0.48, 0.54, 0.7, 0.92], [0.1, 0, 0.66, 0.2], [0.1, 0.4, 0.66, 0.6], [0.1, 0.8, 0.64, 1]], G: [0.76, [0, 0.1, 0.26, 0.9], [0.09, 0, 0.67, 0.21], [0.09, 0.79, 0.72, 1], [0.5, 0.1, 0.76, 0.5], [0.4, 0.34, 0.76, 0.5]], Z: [0.7, [0, 0, 0.7, 0.2], [0, 0.8, 0.7, 1], [0, 0.2, 0.3, 0.2, 0.7, 0.8, 0.4, 0.8]],
  U: [0.76, [0, 0.1, 0.26, 1], [0.5, 0.1, 0.76, 1], [0.09, 0, 0.67, 0.21]], P: [0.72, [0, 0, 0.26, 1], [0.1, 0.79, 0.64, 1], [0.1, 0.38, 0.64, 0.58], [0.46, 0.46, 0.72, 0.92]], K: [0.78, [0, 0, 0.26, 1], [0.22, 0.45, 0.5, 0.6, 0.78, 1, 0.5, 1], [0.22, 0.55, 0.5, 0.4, 0.78, 0, 0.5, 0]], E: [0.64, [0, 0, 0.27, 1], [0.2, 0, 0.64, 0.21], [0.2, 0.4, 0.58, 0.6], [0.2, 0.79, 0.64, 1]], D: [0.76, [0, 0, 0.26, 1], [0.1, 0, 0.67, 0.21], [0.1, 0.79, 0.67, 1], [0.5, 0.1, 0.76, 0.9]], R: [0.76, [0, 0, 0.26, 1], [0.1, 0.79, 0.67, 1], [0.1, 0.38, 0.66, 0.58], [0.5, 0.46, 0.76, 0.92], [0.36, 0.42, 0.6, 0.42, 0.78, 0, 0.52, 0]],
  1: [0.62, [0.2, 0, 0.44, 1], [0.02, 0, 0.62, 0.15], [0.04, 0.72, 0.3, 0.87]], 2: [0.67, [0, 0, 0.67, 0.18], [0, 0.1, 0.22, 0.5], [0, 0.41, 0.67, 0.59], [0.45, 0.5, 0.67, 0.92], [0, 0.82, 0.67, 1]], 3: [0.67, [0, 0, 0.67, 0.18], [0.45, 0.08, 0.67, 0.92], [0.14, 0.41, 0.6, 0.59], [0, 0.82, 0.67, 1]], 4: [0.67, [0.42, 0, 0.65, 1], [0, 0.3, 0.67, 0.47], [0, 0.4, 0.2, 1]], 5: [0.67, [0, 0, 0.67, 0.18], [0.45, 0.08, 0.67, 0.5], [0, 0.41, 0.67, 0.59], [0, 0.5, 0.22, 0.92], [0, 0.82, 0.67, 1]], 0: [0.67, [0, 0.08, 0.22, 0.92], [0.45, 0.08, 0.67, 0.92], [0.08, 0, 0.59, 0.18], [0.08, 0.82, 0.59, 1]],
};
/** Writes in block letters h high, centred; map(x, y) puts a spot on the surface, n = where it faces, grow = fatter by so many metres (for an outline underneath). */
const write = (o, text, h, look, map, n, { slant = 0, grow = 0, wide = 1, gap = 0.14 } = {}) => {
  const W = h * wide, size = (c) => (TYPE[c]?.[0] ?? 0.4) * W; let x = -([...text].reduce((s, c) => s + size(c) + gap * W, 0) - gap * W) / 2;
  let i = 0;
  for (const c of text) {
    const ink = typeof look === 'string' ? look : look(i++);
    for (const b of TYPE[c]?.slice(1) ?? []) {
      const q = b.length === 4 ? [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]] : [0, 2, 4, 6].map((i) => [b[i], b[i + 1]]), mx = q.reduce((s, p) => s + p[0], 0) / 4, my = q.reduce((s, p) => s + p[1], 0) / 4;
      o.quad(ink, ...q.map(([a, e]) => { const y = e * h + Math.sign(e - my) * grow; return map(x + a * W + Math.sign(a - mx) * grow + slant * y, y); }), n);
    }
    x += size(c) + gap * W;
  }
};

/** Rows of benches. T: { path(a, p) -> [u, v], n, a(k): how far back row k is, h(k): its bench top, aisles, doors: [p, first a, last a, floor], range(k): stretches [from, to], bends: where the rows turn, paint } */
const rows = (o, T) => {
  const { path, bends = [], aisles = [], doors = [], paint = ['bench', 'tread'] } = T, up = [0, 1, 0], hAt = (a) => { const k = Math.max(0, Math.min(T.n - 1.001, (a - T.a(0)) / (T.a(1) - T.a(0)))), i = Math.floor(k); return T.h(i) + (T.h(i + 1) - T.h(i)) * (k - i); };
  const line = (a, h, ps) => ps.map((p) => { const [u, v] = path(a, p); return [u, toModel(h), v]; }), toField = (a, p) => { const [u, v] = path(a, p), [x, z] = path(a - 1, p); return [x - u, 0, z - v]; };
  const free = (k, from, to) => { // what is left of a stretch of row k between the aisles and stair openings
    const a = T.a(k), cut = [...aisles.filter(([, a0, a1]) => a > a0 && a < a1).map(([p]) => [p, 0.55]), ...doors.filter(([, a0, a1]) => a > a0 && a < a1).map(([p]) => [p, 1.25])].map(([p, w]) => [p - w * perM(a, p), p + w * perM(a, p)]).sort((x, y) => x[0] - y[0]), out = [];
    let at = from; for (const [c, d] of cut) { if (d <= at) continue; if (c >= to) break; if (c - at > 0.3) out.push([at, c]); at = d; } if (to - at > 0.3) out.push([at, to]); return out;
  }, perM = T.perMetre ?? (() => 1), cutUp = ([p0, p1]) => [p0, ...bends.filter((b) => b > p0 + 0.2 && b < p1 - 0.2), p1];
  for (let k = 0; k < T.n; k++) for (const [from, to] of T.range(k)) for (const run of free(k, from, to)) {
    const a = T.a(k), h = T.h(k), d = T.a(1) - T.a(0), ps = cutUp(run); // the plank's top and front edge, the dark below it, the floor in front
    const n = toField(a, (run[0] + run[1]) / 2); o.strip(paint[0], line(a - 0.21, h, ps), line(a + 0.21, h, ps), up).strip(paint[0], line(a - 0.21, h - 0.1, ps), line(a - 0.21, h, ps), n).strip('underb', line(a - 0.1, h - 0.42, ps), line(a - 0.1, h - 0.1, ps), n).strip(paint[1], line(a - d + 0.1, h - 0.42, ps), line(a - 0.1, h - 0.42, ps), up);
  }
  for (const [p, a0, a1] of aisles) for (let k = 0; k < T.n; k++) { // aisle steps
    const a = T.a(k), w = 0.56 * perM(a, p), d = T.a(1) - T.a(0); if (a < a0 || a > a1 || doors.some(([q, b0, b1]) => q === p && a > b0 && a < b1)) continue;
    const ps = [p - w, p + w], h = T.h(k) - 0.42, below = k ? T.h(k - 1) - 0.42 : h - 0.2; o.strip('step', line(a - 0.45, h, ps), line(a - 0.45 + d, h, ps), up).strip(paint[1], line(a - 0.45, below, ps), line(a - 0.45, h, ps), toField(a, p));
  }
  for (const [p, a0, a1, floor] of doors) { // stair openings: floor, dark doorway, low walls that climb with the rows
    const w = 1.05 * perM((a0 + a1) / 2, p), e = 0.16 * perM((a0 + a1) / 2, p), as = [0, 0.33, 0.67, 1].map((t) => a0 + (a1 - a0) * t), n = toField(a1, p), side = path(a0, p + 1).map((q, i) => q - path(a0, p)[i]);
    const ramp = (q, y) => as.map((a) => { const [u, v] = path(a, q); return [u, y ?? toModel(hAt(a)) + 0.6, v]; }); o.strip('void', ramp(p - w, toModel(floor)), ramp(p + w, toModel(floor)), up);
    for (const s of [-1, 1]) { const inn = p + s * w, out = p + s * (w + e), dir = [side[0], 0, side[1]].map((q) => q * s); o.strip('silver', ramp(inn, toModel(floor)), ramp(inn), dir.map((q) => -q)).strip('silver', ramp(out, toModel(floor)), ramp(out), dir).strip('silver', ramp(inn), ramp(out), up); }
    const ps = [p - w - e, p + w + e], top = hAt(a1); o.strip('void', line(a1, floor, ps), line(a1, top, ps), n).strip('silver', line(a1 - 0.02, top - 0.1, ps), line(a1 - 0.02, top + 0.95, ps), n).strip('silver', line(a1, top - 0.4, ps), line(a1, top + 0.95, ps), n.map((q) => -q));
  }
  return { free, line, cutUp, hAt, toField };
};

// Orange seat backs, where the aerial photo of 14 September 2025 shows orange (each mark is 1.2 m of a row; the row can be one off, as the photo looks slightly from the side):
// per row its number, then place and length along the row, all in base 36.
const SEATS = { E: '0a1y2|0b1y3|0c1z1|0e2a1|0f2012a13v1462|0g1q21z2471|0h1b11f21n11z32723s14914g2|0i1b11m21z32723x34c14g2|0j1m21z32723x24034c1|0k1911w1272412|0l191271|0m1p1|0n0v11p1|0o261|0p2212614e3|0q2613j1|0r1u1|0s261|0v1u11z22i13m13t1|0w1z2|0x1c11n11z2|0y1m2|0z1c11n1|101c1|113l1|123k2|133k13m13q1|153f1|163f1', W: '040k10o30s61k1|050k10nb1711y12y1302|060c10g10k10nb1b11y1|070d10oa1b21y1362|080d10k20nb1k21n11y22m12y3|090oa1011i11l11o11y22j1|0a0o21011g11i21o11z22j1|0b0c10w20z21611g31o11v21z22622m13223d1|0c0u40z11611911g21p11z12632x2322|0d0c20v1161182271|0e0c10f20v11821m21z12112b2333|0f0p10v31821m21w11z12b22i13423v24014314514d4|0g0v31011821k12j23414544b14d4|0h0i10k11111911h11j22012542c22j24714g2|0i0p10v11111621g11u11z22722c32i34h1|0j0g20p10v21021531k21o11u12b42i33q1|0k0d50p11021641i11k21o12b52j13p1|0l0e10q11021731c21t12522e12g12j1|0m0e10g10p21021541d11t1201243|0n0f10r20u11541f21o11t1241371|0o0f10k10p61531f11i11s22012g3|0p0k20p20t11121611i11u22012442g33v1483|0q0k10o20s21121611g11u21z22442h22n12y1484|0r0h10k10o30t21031411f21s41z12612d12h12m12y13j13o14a1|0s0e10g10k10o31121531e21j11o11s42522d12h22m13n1|0t0e20k10p11011211531d41u22522c12n1|0u0h41021621d31t32512b32g23113623t1|0v0j11021621e11u11z12b32g33533n13t1|0w1z22522c13523d13o13t13v1451|0x1021721c11e11p11u21z12i22m13523t2441|0y0j21021731c11e21u31y12j13523i23t1441|0z0j30o50w21021521821c11e11j21y12j1352|100p40w2151351411|110c10q30v31c11p12d13513e1432|120o40w21c11p11z1431|133p1|143313p1|153p1', WU: '020k10s32m4|030910j30s31311611c11g21y2|040920c10j31221h1212|050920c10j11211f2|060911e5|070s10v11011d6|080v11011e11k1' };
const seatBacks = (o, R, T, text) => { for (const row of text.split('|')) { const k = parseInt(row.slice(0, 2), 36), a = T.a(k), h = T.h(k); for (let i = 2; i < row.length; i += 3) { const p = -62 + 1.2 * parseInt(row.slice(i, i + 2), 36); for (const [from, to] of T.range(k)) for (const run of R.free(k, Math.max(from, p), Math.min(to, p + 1.2 * parseInt(row[i + 2], 36)))) {
  const ps = R.cutUp(run), n = R.toField(a, run[0]), top = h + 0.4 / (toModel(h + 0.5) - toModel(h)) / 2; o.strip('seatback', R.line(a - 0.23, h + 0.05, ps), R.line(a + 0.17, h + 0.05, ps), [0, 1, 0]).strip('seatback', R.line(a + 0.17, h, ps), R.line(a + 0.22, top, ps), n).strip('seatback', R.line(a + 0.19, h - 0.05, ps), R.line(a + 0.24, top, ps), n.map((q) => -q)); } } } };
const field = (o) => {
  const yd = 0.9144, G = 50 * yd, W = 24.384, y1 = 0.24, y2 = 0.3, y3 = 0.35, up = [0, 1, 0], F = (look, u0, u1, v0, v1, y = y1) => o.flat(look, u0, u1, v0, v1, y);
  // Turf from wall to wall, then every second five yards a touch lighter, as in both aerial photos.
  const side = []; for (const p of [VC, 66, 69, 73, 78, 83, pWall(-1)]) side.push(bowl(1)(-1, p)); for (let u = 35; u > 0; u -= 5) side.push([u, VB + Math.sqrt((RB + 9.6) ** 2 - u * u)]);
  F('turf', -37.73, 37.73, -67.5, VC, 0.18); for (let i = 0; i + 1 < side.length; i++) { const [a, b] = [side[i], side[i + 1]]; o.quad('turf', [a[0], 0.18, a[1]], [-a[0], 0.18, a[1]], [-b[0], 0.18, b[1]], [b[0], 0.18, b[1]], up); }
  const e = side.at(-1); o.quad('turf', [e[0], 0.18, e[1]], [-e[0], 0.18, e[1]], [0, 0.18, VB + RB + 9.6], [0, 0.18, VB + RB + 9.6], up);
  for (let i = 1; i < 20; i += 2) F('turf2', -W, W, -G + i * 5 * yd, -G + (i + 1) * 5 * yd, 0.21);
  for (const s of [-1, 1]) {
    F('illini', -W, W, Math.min(s * G, s * 60 * yd), Math.max(s * G, s * 60 * yd)); F('paint', -W - 1.83, W + 1.83, Math.min(s * 60 * yd, s * (60 * yd + 1.83)), Math.max(s * 60 * yd, s * (60 * yd + 1.83)));
    F('paint', s > 0 ? W : -W - 1.83, s > 0 ? W + 1.83 : -W, -60 * yd, 60 * yd);
    const word = (x, y) => [s * -x, y2, s * (47.7 + y)]; // letters stand with their tops towards the end line
    write(o, 'ILLINOIS', 5.2, 'paint', word, up, { slant: 0.25, grow: 0.28, wide: 1.12, gap: 0.16 }); write(o, 'ILLINOIS', 5.2, 'navyp', (x, y) => { const [u, , v] = word(x, y); return [u, y3, v]; }, up, { slant: 0.25, wide: 1.12, gap: 0.16 });
    // team areas between the 20-yard lines: a white frame and the slanted stripes beside the sideline
    const u = (a, b) => (s > 0 ? [a, b] : [-b, -a]), T = 30 * yd; F('paint', ...u(31.7, 32.9), -T - 1.2, T + 1.2); for (const t of [-1, 1]) F('paint', ...u(26.2, 31.7), Math.min(t * T, t * (T + 1.2)), Math.max(t * T, t * (T + 1.2)));
    F('paint', ...u(28.2, 28.32), -T, T); for (let v = -T + 0.6; v < T - 2; v += 2.34) o.quad('paint', [s * 26.2, y1, v + 1.9], [s * 26.2, y1, v + 2.2], [s * 28.2, y1, v + 0.3], [s * 28.2, y1, v], up);
    for (const t of [-1, 1]) write(o, s === t ? 'ZUPPKE FIELD' : 'GIES MEMORIAL STADIUM', 0.95, (i) => (s !== t && i < 4 ? 'illini' : 'navyp'), (x, y) => [s * 25.3 + t * (y - 0.47), y2, t * (36.5 + x)], up, { wide: 0.78 }); // on the white border, as in 2026
  }
  for (let i = -10; i <= 10; i++) F(Math.abs(i) === 6 ? 'illini' : 'paint', -W, W, i * 5 * yd - 0.08, i * 5 * yd + 0.08, y1 + 0.02); // the 20-yard lines are orange
  for (let i = -49; i < 50; i++) if (i % 5) for (const u of [-W + 0.41, -W + 18.288, W - 18.288, W - 0.41]) F('paint', u - 0.305, u + 0.305, i * yd - 0.06, i * yd + 0.06); // hash marks 60 ft from the sidelines
  for (let i = -4; i <= 4; i++) for (const s of [-1, 1]) { // figures 6 ft high, tops 9 yards from the sideline
    const n = String(50 - Math.abs(i) * 10), on = (x, y) => [s * (W - 8.23 + 1.83 - y), y1, i * 10 * yd - s * x]; for (const [c, x] of [[n[0], -0.86], ['0', 0.86]]) write(o, c, 1.83, 'paint', (a, b) => on(a + x, b), up);
    if (i) { const t = -Math.sign(i) * s; o.quad('paint', on(t * 1.75, 1.6), on(t * 1.75, 1.1), on(t * 2.6, 1.35), on(t * 2.6, 1.35), up); }
  }
  // Midfield: the outline of the state, lying on its side with north to the east, and the block I. Traced from the public 2023 aerial photo.
  const S = [[-735, 890.8], [-735, 899.1], [-737.8, 899.8], [-748.8, 899.8], [-750, 899.2], [-752.5, 898.3], [-753.4, 897.5], [-754.7, 897.3], [-754.3, 896.3], [-755.1, 895.1], [-754.4, 894.4], [-753, 894.3], [-751.9, 893], [-750.8, 891.9], [-748.8, 892.4], [-748.3, 891.3], [-747, 890.5], [-745.8, 889.1], [-744.1, 888.4], [-742.2, 888.8], [-740.9, 890], [-739.3, 889.7], [-738.6, 891.3], [-737.2, 892.4], [-735, 890.8]].map(([x, z]) => toUV(x - 0.47, z - 0.3));
  for (let i = 0; i + 1 < S.length; i++) { const [a, b] = [S[i], S[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (-(b[1] - a[1]) / l) * 0.16, nz = ((b[0] - a[0]) / l) * 0.16; o.quad('paint', [a[0] + nx, y2, a[1] + nz], [b[0] + nx, y2, b[1] + nz], [b[0] - nx, y2, b[1] - nz], [a[0] - nx, y2, a[1] - nz], up); }
  for (const [look, g, y] of [['navyp', 0.22, y2], ['illini', 0, y3]]) for (const [a, b, c, d] of [[-3.3, -0.9, -2.7, 2.7], [2.6, 5, -2.7, 2.7], [-1.2, 3, -1.45, 1.45]]) F(look, a - g, b + g, c - g, d + g, y);
  for (const [u, v] of [[11.4, -22.4], [-11.2, 23.2]]) write(o, 'B1G', 3, 'paint', (x, y) => [u - 1.5 + y, y2, v + x], up, { wide: 1.05 });
  write(o, 'FAMILLY', 4.5, (i) => (i < 3 || i > 5 ? 'navyp' : 'illini'), (x, y) => [-x, y1, 67.6 + y], up, { slant: 0.25, wide: 1.17, gap: 0.14 });
};

const posts = (k) => { // goal posts: 18 ft 6 in apart, bar at 10 ft, 30 ft above it as in the scan; behind them the poles of the ball nets
  const tube = (r, u, y0, y1, v, look, ax) => { const g = new THREE.CylinderGeometry(r, r, y1 - y0, 6); if (ax === 'u') g.rotateZ(Math.PI / 2); if (ax === 'v') g.rotateX(Math.PI / 2); const q = ax ? [u, y0, v] : [u, (y0 + y1) / 2, v]; k.add(g.rotateY(0.01434).translate(CX + q[0] * COS + q[2] * SIN, q[1], CZ - q[0] * SIN + q[2] * COS), look); };
  for (const s of [-1, 1]) { const v = s * 54.7; for (const u of [-2.82, 2.82]) tube(0.07, u, 3.2, 12.4, v, 'optic'); tube(0.09, 0, 3.2, 3.2 + 5.7, v, 'optic', 'u'); tube(0.1, 0, 0.2, 3, v + s * 1.7, 'optic'); tube(0.1, 0, 3.1, 3.1 + 1.8, v + s * 0.85, 'optic', 'v'); tube(0.28, 0, 0.2, 2, v + s * 1.7, 'navyp'); for (const u of [-6, 6]) tube(0.09, u, 0.2, 18.5, s * 60, 'poleb'); }
};

const stands = (o) => {
  const up = [0, 1, 0], V0 = -62.5, lowH = (k) => (k < 41 ? LOW[k] : 9.48 + 0.27 * (k - 40)), a = (k) => 0.6575 * k, bends = [VC, 65.1, 67.4, 69.7, 72, 74.3, 76.6, 78.9, 81.2, 83.5, PC, 92.4, 105.5, 118.8, 128.6];
  for (const s of [1, -1]) {
    const path = bowl(s), far = (k) => { let p = 63; while (Math.abs(path(a(k), p)[0]) > 66.2 && p < 95) p += 0.25; return p; }; // the towers cut the last rows short
    const T = { path, n: 50, a, h: lowH, perMetre, bends, range: (k) => {
      if (k < 15) return [[V0, pWall(a(k))]]; if (k > 21 && k < 25) return [[V0, 77.2]]; if (k < 39) return [[V0, PM]];
      if (k < 41) return s > 0 ? [[V0, PM]] : [[V0, -20.5], [26, PM]]; return s > 0 ? [[V0 + 1, 62], [far(k), PM]] : [[far(k), PM]]; },
    aisles: [...AISLES.map((p) => [p, -1, s > 0 ? 33 : 26.5]), ...BEND.map((p) => [p, p > 80 ? 9.7 : -1, p > 80 ? 33 : p > 66 ? 28 : 26.5])].flatMap(([p, x, y]) => (p > 78 ? [[p, x, 14], [p, 16.3, y]] : [[p, x, y]])), doors: [...AISLES, ...BEND].map((p) => [p, p > 78 ? 16.4 : 15.5, 21.3, 5.2]) };
    const R = rows(o, T); seatBacks(o, R, T, s > 0 ? SEATS.E : SEATS.W);
    // walk round the bend at the level of the stair openings, with its rail, and the rail along the top
    const w = [77.2, 78.9, 81.2, 83.5, PC, 92.4, 98.8, 105.5, 112.1, 118.8, 125.4, PM], L = (q, h, ps = w) => ps.map((p) => { const [u, v] = path(q, p); return [u, h, v]; }), n = R.toField(14, 110); o.strip('step', L(14.1, toModel(5.07)), L(16.3, toModel(5.07)), up).strip('underb', L(14.1, toModel(4.4)), L(14.1, toModel(5.07)), n).strip('underb', L(16.3, toModel(5.07)), L(16.3, toModel(5.4)), n);
    const top = []; for (let p = 88; p < PM - 1; p += 1.9) top.push(p); top.push(PM); const rail = (q, y, ps) => { for (const h of [0.5, 1]) o.strip('panel', L(q, y + h - 0.05, ps), L(q, y + h + 0.05, ps), n).strip('panel', L(q + 0.02, y + h - 0.05, ps), L(q + 0.02, y + h + 0.05, ps), n.map((x) => -x)); };
    rail(14.15, toModel(5.07), w); rail(32.8, toModel(11.9) - 0.1, top); for (const p of top) { const [u, v] = path(32.8, p); o.block('panel', u - 0.05, u + 0.05, toModel(11.9) - 0.3, toModel(11.9) + 0.95, v - 0.05, v + 0.05); }
    // walls round the field: navy boards, as in 2026
    const f = [V0 - 0.5, ...bends.filter((b) => b < pWall(-1)), pWall(-1)]; o.strip('navyp', L(-1, 0, f), L(-1, 0.95, f), [-s, 0, 0]).strip('smooth', L(-1, 0.95, f), L(-0.7, 0.95, f), up).strip('smooth', L(-0.7, 0, f), L(-0.7, 0.95, f), [s, 0, 0]).strip('tread', L(-0.7, 0.1, f), L(-0.2, 0.1, f), up);
    const cut = [-1, 1, 3, 5, 7, 9.4].map((q) => { const [u, v] = path(q, pWall(q)); return [u, v, 0, toModel(R.hAt(Math.max(0, q))) + 0.35]; }); o.wall('navyp', cut, 0.3);
    const arc = []; for (let x = 35; x > 0; x -= 5) arc.push(x); arc.push(0); const A = (y, d = 0) => arc.map((x) => [s * x, y, VB + Math.sqrt((RB + 9.4 - d) ** 2 - x * x)]); o.strip('navyp', A(0), A(toModel(3.7)), [0, 0, -1]).strip('smooth', A(toModel(3.7)), A(toModel(3.7), -0.4), up);
    // outside, under the last rows: concrete piers and a beam round a dark hollow (photos of 2013 and 2026; the pier spacing is a guess)
    const out = [80, 81.2, 82.5, 84, PC, 89, 92.4, 98.8, 105.5, 112.1, 118.8, 125.4, PM].filter((p) => Math.abs(path(32.9, p)[0]) < 67.6), m = n.map((x) => -x); o.strip('void', L(32, 0, out), L(32, toModel(11.4), out), m).strip('raw', L(32.95, toModel(11.9) - 1.1, out), L(32.95, toModel(11.9), out), m).strip('raw', L(32.95, toModel(11.9), out), L(32.5, toModel(11.9), out), up).strip('underb', L(32.95, toModel(11.9) - 1.1, out), L(32, toModel(11.9) - 1.1, out), [0, -1, 0]);
    for (let p = out[0] + 0.6; p < PM; p += 4.8) { const [u, v] = path(32.6, p); o.block('raw', u - 0.4, u + 0.4, 0, toModel(11.9) - 1, v - 0.4, v + 0.4); }
    // end wall beside the north corner
    o.wall('brick', [0, 0.33, 0.67, 1].map((t) => [s * (37.8 + 27.6 * t), V0 - 0.7, 0, toModel(R.hAt(26.7 * t)) + 0.75]), 0.6);
  }
  // the board wall at the south: orange and white lettering beside the dark way out in the middle
  const onArc = (at, y0) => (x, y) => { const u = at - x; return [u, y0 + y, VB + Math.sqrt((RB + 9.3) ** 2 - u * u)]; }, S = [0, 0, -1]; write(o, 'ILLINOIS FOOTBALL', 1.05, 'illini', onArc(13.7, 0.8), S, { slant: 0.15, wide: 0.92 }); write(o, 'GIES MEMORIAL STADIUM', 1.15, (i) => (i < 4 ? 'illini' : 'paint'), onArc(-13.4, 0.8), S, { wide: 0.9 });
  write(o, 'I', 1.3, 'illini', onArc(-33, 0.7), S, { wide: 1.4 });
  for (const c of [27.7, -26.8]) for (const [i, look] of ['illini', 'paint', 'illini'].entries()) o.quad(look, ...[[0, 0.1], [1.2, 0.1], [0.5, 2.5], [-0.7, 2.5]].map(([x, y]) => onArc(c - (i - 1) * 1.25, 0)(x, y)), S);
  o.quad('void', ...[[-4.1, 0], [4.1, 0], [4.1, 2.35], [-4.1, 2.35]].map(([x, y]) => onArc(0.1, 0)(x, y)), S);

  // Upper decks: east to its full height, west up to the press box. Under their front edge the lower stands go on in the shade.
  const Yd = 13.5, eastH = (k) => (k ? 17.91 + 0.4175 * (k - 1) : 17.67), westH = (k) => (k ? 17.87 + 0.42 * (k - 1) : 17.62);
  const E = { path: (q, p) => [66.45 + q, p], n: 40, a: (k) => 0.6595 * k, h: eastH, aisles: AISLES.map((p) => [p, -1, 27]), doors: AISLES.map((p) => [p, 10.4, 13.6, 23.75]), range: () => [[-63, 63]] }; rows(o, E);
  const we = (k) => { const need = 66.3 + 0.673 * k + 0.4, out = []; let from = null; for (let p = -63; p <= 63; p += 0.5) { const ok = pressAt(p) > need; if (ok && from === null) from = p; if (!ok && from !== null) { out.push([from, p]); from = null; } } if (from !== null) out.push([from, 63]); return out; };
  const Wt = { path: (q, p) => [-66.3 - q, p], n: 10, a: (k) => 0.673 * k, h: westH, aisles: AISLES.map((p) => [p, -1, pressAt(p) - 66.8]), range: we, paint: ['tanb', 'tantread'] }, RW = rows(o, Wt); seatBacks(o, RW, Wt, SEATS.WU);
  for (const s of [1, -1]) {
    const u = (q) => s * q, back = s > 0 ? 71.6 : 71, foot = toModel(s > 0 ? 11.9 : 12.2), bay = (q, y0, y1, look, n) => o.quad(look, [u(q), y0, -63.4], [u(q), y1, -63.4], [u(q), y1, 63.4], [u(q), y0, 63.4], [n * s, 0, 0]);
    bay(65.2, Yd, toModel(17.95), 'screen', -1); bay(65.65, toModel(17.2), toModel(17.95), 'smooth', 1); o.flat('smooth', Math.min(u(65.2), u(65.65)), Math.max(u(65.2), u(65.65)), -63.4, 63.4, toModel(17.95)); o.flat(s > 0 ? 'tread' : 'tantread', Math.min(u(65.65), u(66.3)), Math.max(u(65.65), u(66.3)), -63.4, 63.4, toModel(17.22)); // front edge: a ribbon display since 2026
    o.quad('smooth', [u(65.2), Yd, -63.4], [u(back), Yd, -63.4], [u(back), Yd, 63.4], [u(65.2), Yd, 63.4], [0, -1, 0]); bay(back, s > 0 ? foot - 0.6 : 6.5, Yd, 'void', -1);
    for (const p of AISLES) o.block('smooth', Math.min(u(66.3), u(66.8)), Math.max(u(66.3), u(66.8)), s > 0 ? 7 : foot, Yd, p - 0.25, p + 0.25);
  }
  // West: brick wall behind the last row, standing forward in the middle, with the club seats above it
  const by = toModel(12.3); for (const [v0, v1, q] of [[-63, -20.5, 65.5], [-20.5, 26, 63.9], [26, 63.4, 65.5]]) { o.quad('brick', [-q, 6, v0], [-q, 6, v1], [-q, by, v1], [-q, by, v0], [1, 0, 0]).flat('smooth', -q - 0.4, -q, v0, v1, by).flat('void', -71, -q - 0.4, v0, v1, by - 0.4); }
  for (const v of [-20.5, 26]) o.quad('brick', [-63.9, 6, v], [-65.5, 6, v], [-65.5, by, v], [-63.9, by, v], [0, 0, Math.sign(v)]);
  for (let i = 0; i < 5; i++) for (const [q, y] of [[64.8, 0.1], [65.7, 0.4], [66.6, 0.7]]) o.block('navyp', -q - 0.45, -q, by - 0.4, by + y, -19.5 + i * 9.1, -12.2 + i * 9.1); // five blocks of blue seats, counted in the 2021 photo
  // The open gallery between the seats and the white front of the press box
  for (let i = 0; i < 3; i++) { const [A, B] = [PRESS[i], PRESS[i + 1]], g = (q) => toModel(westH(Math.max(0, (-q[0] - 66.8) / 0.673))) - 0.3, P = (q, y, d) => [q[0] + d, y, q[1]], n = [1, 0, 0], m = Math.round((B[1] - A[1]) / 7); o.quad('void', P(A, g(A), 0.08), P(B, g(B), 0.08), P(B, 27, 0.08), P(A, 27, 0.08), n).quad('smooth', P(A, g(A), 0.2), P(B, g(B), 0.2), P(B, g(B) + 1.5, 0.2), P(A, g(A) + 1.5, 0.2), n); for (let j = 0; j <= m; j++) { const t = j / m, q = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]; o.block('smooth', q[0] - 0.3, q[0] + 0.45, g(q), 27, q[1] - 0.35, q[1] + 0.35); } }
  // Side walls and the parapet of the upper decks
  for (const v of [-63.4, 63.6]) { o.wall('brick', [65.2, 72, 79, 86, 93].map((q) => [q, v, Yd, toModel(eastH((q - 66.45) / 0.6595)) + 0.75]), 0.6); o.wall('brick', [65.2, 69].map((q) => [-q, v, Yd, toModel(westH((q - 66.3) / 0.673)) + 0.75]), 0.6); }
  o.block('brick', 92.5, 93.2, 24, toModel(35) - 0.25, -63.4, 63.6).block('smooth', 92.4, 93.3, toModel(35) - 0.25, toModel(35), -63.4, 63.6);
};

const northStand = (o) => { // concrete with benches of its own: 28 rows 0.76 m deep above a walk, a low stand in front, the name of the field on the wall
  const cross = [-30.5, -15.25, 0, 15.25, 30.5], low = [-22.9, -7.6, 7.6, 22.9], paint = ['bench', 'raw'], N = [0, 0, 1], y0 = toModel(5.72), yw = toModel(8.35), wall = (look, u0, u1, a, b, v, n = N) => o.quad(look, [u0, a, v], [u1, a, v], [u1, b, v], [u0, b, v], n);
  rows(o, { path: (q, p) => [p, -76.55 - q], n: 28, a: (k) => 0.757 * k, h: (k) => 8.43 + 0.393 * k, aisles: cross.map((p) => [p, -1, 22]), range: () => [[-37.8, 37.8]], paint });
  rows(o, { path: (q, p) => [p, -68.35 - q], n: 4, a: (k) => 0.99 * k, h: (k) => 3.38 + 0.34 * k, aisles: low.map((p) => [p, -1, 5]), range: () => [[-29.9, 30.4]], paint });
  o.flat('raw', -38, 38, -75.8, -72.1, y0); wall('brick', -30.5, 31, toModel(4.2), y0 + 0.7, -72.1); o.flat('smooth', -30.5, 31, -72.4, -72.1, y0 + 0.7); wall('brick', -38, 38, y0, yw, -75.8); o.flat('smooth', -38, 38, -76.2, -75.8, yw);
  for (const u of [-28, -14, 0, 14, 28]) wall('void', u - 1.6, u + 1.6, y0, y0 + 1.55, -75.75); // ways in, seen in the 2014 photo
  for (const [a, b] of [[-38, -30.5], [31, 38]]) o.block('brick', a, b, 0, y0, -75.8, -71.9, 'raw');
  o.block('brick', -30.5, 31, 0, toModel(3.75), -67.1, -66.6, 'smooth').flat('raw', -30.5, 31, -68, -67.1, toModel(3.05)); for (const u of [-30.5, 31]) o.quad('brick', [u, 0, -66.6], [u, 0, -72.1], [u, y0 + 0.7, -72.1], [u, toModel(3.75), -66.6], [Math.sign(u), 0, 0]);
  wall('smooth', -9.5, 9.5, 0.15, toModel(3.7), -66.5); write(o, 'ZUPPKE FIELD', 1.05, 'raw', (x, y) => [x, 0.95 + y, -66.42], N, { wide: 0.95, gap: 0.3 }); for (const c of [-15.5, 15.5]) { wall('silver', c - 5, c + 5, 0.15, 1.95, -66.52); for (let i = 0; i < 8; i++) wall('void', c - 4.9 + i * 1.235, c - 3.8 + i * 1.235, 0.25, 1.85, -66.46); }
  for (const u of [-38.2, 38.2]) o.wall('raw', [-75.8, -82, -90, -98.6].map((v) => [u, v, 0, toModel(8.43 + 0.519 * (-76.5 - v)) + 0.75]), 0.5, 'raw');
  o.block('raw', -38.4, 38.4, 15, toModel(20.8), -98.9, -98.4).block('screen', -27.4, 27.4, toModel(20.8) + 0.3, toModel(20.8) + 4.1, -98.9, -98.3); for (let u = -24; u <= 24; u += 8) o.block('poleb', u - 0.12, u + 0.12, toModel(20), toModel(20.8) + 0.4, -98.4, -98.2); // the wide display of 2026 (180 by 12.5 ft)
  // roofs beside the stand, and the orange awnings over the two ways out to the field
  o.flat('tread', -62.5, -38.5, -94, -68, 2.62).flat('tread', 38.5, 52.5, -98.4, -68, 2.62); for (const [u0, u1] of [[-62, -36.8], [37.3, 53.5]]) for (let i = 0; i < 8; i++) { const c = (j) => { const t = (Math.PI * j) / 8; return [2.7 + 2 * Math.sin(t), -65.6 - 2 * Math.cos(t)]; }, [ya, va] = c(i), [yb, vb] = c(i + 1); o.quad('illini', [u0, ya, va], [u1, ya, va], [u1, yb, vb], [u0, yb, vb], [0, 1, (va + vb) / 2 + 65.6]); }
};

/** Everything of the scanned roof that the rows replace goes under the ground; the towers, the press box and the roofs beside them stay. */
const underRows = (x, y, z) => {
  const [u, v] = toUV(x, z), q = Math.abs(u), w = Math.abs(v), press = u > -71.2 && u < -65 && w < 62; if ((w > 59 && y > 23.9 && y < 24.5) || (y > 34 && !press)) return y; if (press) return -1; // the towers' roofs lie at 24
  if (v < -63 && q < 40.2) return -1; if (v >= -64.2 && q < 66.2 && y < 14.6) return -1; if (v > 62 && q < 67.6 && y < 13) return -1;
  if (w < 63.9 && y > 7 && ((u > 65 && u < 93.4 && !(u > 92.2 && y < 28)) || (u < -65 && u > -80 && y < 24))) return w > 58 ? 13.6 : -1;
  return y;
};

// ---------- The board at the south end, new in 2026 ----------
// Size from the maker (69 by 250 ft). Height (16 m over the field), bend, truss and the three blue steel frames: worked out from press photos of 2026, with the goal post as the scale.
// How far back it stands is the place of the board before it, whose concrete legs still show in those photos. The picture on it stays dark.
const board = (at, k) => {
  const o = sheets(k), y0 = 13.1, y1 = y0 + 21, F = [[-37.9, 104.2], [-19.5, 110.6], [19.5, 110.6], [37.9, 104.2]], line = (d, y) => F.map(([u, v]) => [u, y, v + d]);
  o.strip('screen', line(0, y0), line(0, y1), [0, 0, -1]).strip('poleb', line(0.9, y0), line(0.9, y1), [0, 0, 1]).strip('poleb', line(0, y1), line(0.9, y1), [0, 1, 0]).strip('poleb', line(0, y0), line(0.9, y0), [0, -1, 0]);
  for (const s of [-1, 1]) o.quad('poleb', [s * 37.9, y0, 104.2], [s * 37.9, y0, 105.1], [s * 37.9, y1, 105.1], [s * 37.9, y1, 104.2], [s, 0, 0]);
  const vAt = (u) => (Math.abs(u) < 19.5 ? 110.6 : 110.6 - ((Math.abs(u) - 19.5) * 6.4) / 18.4);
  for (const u of [-37.4, -33.5, -29, -22.2, -20.6, -17.8, -11.9, -6, 0, 6, 11.9, 17.8, 20.6, 22.2, 29, 33.5, 37.4]) for (const d of [1.2, 4.6]) { const v = vAt(u) + d, low = [22.2, 33.5].includes(Math.abs(u)) ? 0 : y0; o.block('navyp', u - 0.22, u + 0.22, low, y1 - 0.4, v - 0.22, v + 0.22); }
  for (const [a, b] of [[-37.4, -20.6], [-17.8, 17.8], [20.6, 37.4]]) for (let i = 0; i < 6; i++) { const y = y0 + 0.4 + i * 4, P = (u, d, e) => [u, y + e, vAt(u) + d]; for (const d of [1.2, 4.6]) o.quad('navyp', P(a, d + 0.25, 0), P(b, d + 0.25, 0), P(b, d + 0.25, 0.4), P(a, d + 0.25, 0.4), [0, 0, 1]); o.quad('navyp', P(a, 1.2, 0.4), P(b, 1.2, 0.4), P(b, 4.6, 0.4), P(a, 4.6, 0.4), [0, 1, 0]); }
  for (const u of [-14.1, -7.6, 7.6, 14.1]) o.block('raw', u - 0.8, u + 0.8, 0, y0 - 1, 110.8, 114.4); o.block('raw', -14.9, 14.9, y0 - 1.2, y0 - 0.1, 111, 114.2); // the concrete legs of the 2013 board, still in use
  for (const y of [y1 + 0.3, y1 + 2.8]) o.block('navyp', -22.8, 22.8, y, y + 0.25, 111, 111.3); for (let u = -22.8; u < 23; u += 5.7) o.block('navyp', u - 0.12, u + 0.12, y1, y1 + 2.9, 111, 111.3);
  for (const s of [-1, 1]) { const P = (u, y) => [s * u, y, vAt(u) + 5.1]; o.quad('screen', P(21.3, 18), P(37.3, 18), P(37.3, 27), P(21.3, 27), [0, 0, 1]); } // two displays towards the street, 29.5 by 52.5 ft; which part of the back they hang on is a guess
  o.done();
};

const stadium = (at, k) => {
  for (const [x, z, L, y0, y1] of [[-837.3, 860.5, 32, 26, 39.3], [-843.6, 897.5, 26.6, 25.9, 35.2], [-837.2, 896, 18, 35.3, 47.3], [-836.7, 933, 31, 26, 39.3]]) pressRow(at(x, z, 'W', L, y1), y0, y1); // press box over the west stand
  // the suites' white front with its bands of windows: two storeys, and a third in the middle, where the scan is higher
  const [A, B, C, D] = PRESS, on = (v) => [-72.75, v]; for (const [p, q, y1, deep] of [[A, B, 39.5, 10.5], [B, on(-9), 39.5, 0.6], [on(-9), on(10), 44.2, 0.6], [on(10), C, 39.5, 0.6], [C, D, 39.5, 10.5]]) {
    const [xa, za] = fromUV(p), [xb, zb] = fromUV(q), L = Math.hypot(xb - xa, zb - za), f = at((xa + xb) / 2, (za + zb) / 2, [(zb - za) / L, (xa - xb) / L], L, y1); f.box(-L / 2, L / 2, 27, y1, -deep, 0, 'white');
    for (const y of [28.6, 33.6, 38.8]) if (y + 4 < y1) glaze(f, -L / 2 + 0.6, L / 2 - 0.6, y, y + 3.4, Math.round(L / 2.6), '1x2 white blue bare', 'white', 0.06);
  }
  tower()(at(-671.5, 810.6, 'N', 18, 24));
  const o = sheets(k); o.flat('white', -91, -71, -53, -19.3, 39.42).flat('white', -91, -71, 20.6, 53.8, 39.42); field(o); stands(o); northStand(o); o.done(); posts(k);
};

// ---------- Smith Football Center ----------
const smithField = (f) => { // the practice field side: a gallery under the long roof
  const h = f.L / 2, T = 12.4, e = h - 26; f.patch(-h, e, 0, 5.9, 'brick', 0.05).patch(-h, h, 5.9, T, 'greyp', 0.06); glaze(f, -h + 2, e, 6.5, 10, 38, '1x2 grey blue bare', 'greyp', 0.12);
  for (const [a, b] of [[-26, -18], [-6, 0], [8, 15]]) glaze(f, a, b, 0.9, 3.6, 5, '1x2 white blue bare', 'brick', 0.1);
  for (let u = -h + 3; u < e; u += 9.6) f.tube(u, 3.6, 0, T - 0.6, 0.32, 0.32, 'silver', 12); f.box(-h - 1.5, h + 0.5, T - 0.6, T + 0.6, 0, 5.2, 'cream');
  f.box(e, h, 5.4, T, 0, 3.6, 'greyp'); glaze(f, e + 0.8, h - 0.8, 6.3, 11.2, 16, '1x3 grey blue bare', 'greyp', 3.66); glaze(f, e + 0.6, h - 0.6, 0.4, 4.8, 15, '1x2 grey blue bare', 'greyp', 0.12);
};
const SMITH = { wall: 'brick', roof: [2, 2], cornice: [0.6, 0.3, 'greyp'], faces: {
  'E#0': (f) => { // First Street: tall glass lobby under a big flat roof on columns
    const h = f.L / 2, a = h - 23, T = 10.4; f.patch(-h, a, 4.6, 5.8, 'dkgrey', 0.08).box(-h, h, 0, 0.8, 0, 0.12, 'smooth'); f.box(a, h, 0, T, 0, 2.4, 'steel'); glaze(f, a + 0.3, h - 0.3, 0.3, T - 0.3, 15, '1x6 grey blue bare', 'steel', 2.46);
    for (const u of [a + 1, a + 11, h - 1]) f.tube(u, 4.8, 0, T, 0.34, 0.34, 'silver', 12); f.box(-h - 0.5, h + 1.8, T, T + 1.2, -0.5, 6.4, 'greyp');
  },
  'E#1': (f) => { // grey metal box standing out over the brick
    const h = f.L / 2, T = f.eave(); f.patch(-h, h, 0, 4, 'brick', 0.04).box(-h, h, 4, T + 0.2, 0, 1.3, 'greyp').box(-h - 0.3, 1, 4.4, 10.6, 1.3, 2, 'midgrey');
    glaze(f, -4.2, -0.4, 4.8, T - 0.6, 3, '1x6 grey blue bare', 'greyp', 2.06); glaze(f, -h + 1, h - 0.6, T - 2.6, T - 0.4, 16, '1x1 grey blue bare', 'greyp', 1.36); f.win(-h + 2.6, 5.4, 0.7, 4, '1x3 grey', 2.06, 'midgrey');
  },
  'S#0': smithField,
} };

// ---------- Ubben Basketball Complex: brick wings either side of a glass lobby ----------
const wing = (from, to) => (f) => { const h = f.L / 2, n = Math.floor((to - from) / 6.4); for (let i = 0; i < n; i++) { const u = from + ((to - from) * (i + 0.5)) / n; f.win(u, 0.7, 4.3, 2.3, '3x2 white blue bare', 0.08).box(u - 2.4, u + 2.4, 3, 3.7, 0, 0.14, 'smooth'); } f.box(-h, h, 0, 0.5, 0, 0.12, 'smooth'); };
const ubben = (at, k) => {
  box(k, -390.6, -320.6, 4.6, 8.7, 1296, 1333, 'brick'); box(k, -390.9, -320.3, 8.7, 8.95, 1295.7, 1333.3, 'panel'); // the courts behind, height from the scan
  box(k, -366, -350.4, 0, 8.1, 1335, 1350.2, 'panel'); const f = at(-358.2, 1350.2, 'S', 15.6, 8.1); glaze(f, -7.6, 7.6, 0.4, 7.9, 10, '1x4 white blue bare', 'panel', 0.06);
  for (const [x, d] of [[-366, 'W'], [-350.4, 'E']]) glaze(at(x, 1346.5, d, 7.4, 8.1), -3.4, 3.4, 5.2, 7.9, 5, '1x2 white blue bare', 'panel', 0.06);
  f.win(-0.2, 0.1, 3, 4.1, '2x2 white door bare', 0.16, 'panel').box(-2.1, 1.7, 4.2, 4.5, 0, 1.6, 'panel'); box(k, -371.5, -345, 8.1, 8.75, 1333.5, 1354.8, 'silverp');
};

// ---------- Round barns: white shingled drums under domed shingle roofs ----------
const barn = (x, z, r, eave, roof, cupola) => ({ wall: 'wood', roof: [0, 0], height: eave, lift: () => eave, faces: { 'N S E W NE NW SE SW': (f) => { if (f.L < 1.6) return; f.patch(-f.L / 2, f.L / 2, 0, eave, 'batten', 0.02); f.win(0, 1.5, 0.95, 1.2, '2x2 white', 0.06, 'batten'); f.win(0, eave - 1.7, 0.75, 0.75, '2x2 white', 0.06, 'batten'); } },
  extra: (at, k) => {
    lathe(k, x, z, [[r * 0.9, eave - 0.1], [r + 0.75, eave - 0.25], [r + 0.75, eave - 0.05], ...roof.map(([a, y]) => [r * a, y])], 'darkroof', 40);
    if (!cupola) return;
    const y = roof.at(-1)[1] - 0.4, f = at(x, z - r, 'N', 7, eave); lathe(k, x, z, [[2.1, y], [2.1, y + 1.9]], 'batten', 16); lathe(k, x, z, [[2.6, y + 1.8], [2.6, y + 2], [0.01, y + 2.9]], 'darkroof', 16);
    f.box(-2, 2, 0, 4.6, -0.6, 0.25, 'batten').box(-0.04, 0.04, 0.2, 4.5, 0.25, 0.3, 'dark').box(-2.7, 2.7, 4.7, 4.95, -0.4, 1.3, 'darkroof'); // the big door on the lawn side
  } });

// ---------- Champaign Public Library ----------
const strips = (f, a, b, y0, y1, n, wide) => { const p = (b - a) / n; for (let i = 0; i < n; i++) glaze(f, a + (i + 0.5) * p - wide / 2, a + (i + 0.5) * p + wide / 2, y0, y1, 1, '1x3 white blue bare', 'russet', 0.1); };

// ---------- Research Park ----------
const hotelSide = (f) => { // four floors of brick, a cream top floor under a flat grey eave
  const h = f.L / 2, F = 3.5; f.patch(-h, h, 14, 17.5, 'cream', 0.05).box(-h, h, 13.9, 14.2, 0, 0.3, 'smooth').box(-h, h, 3.5, 3.8, 0, 0.12, 'smooth');
  for (let k = 1; k < 5; k++) f.row(k * F + 0.85, 1.9, 1.7, 3.8, '2x1 white sill', { from: -h + 0.8, to: h - 0.8, d: k === 4 ? 0.2 : 0.09, look: k === 4 ? 'cream' : undefined }); f.row(0.9, 2, 1.9, 7.6, '2x2 white sill', { from: -h + 0.8, to: h - 0.8 });
};
const ribbons = (f) => { const h = f.L / 2, n = Math.round(f.L / 1.5); for (const y of [1.3, 5.4]) glaze(f, -h + 0.8, h - 0.8, y, y + 1.9, n, '1x2 white blue bare', 'precast', 0.07); f.box(-h, h, 4.2, 4.4, 0, 0.1, 'smooth'); };
const stripes = (f, T) => { const h = f.L / 2; f.patch(-h, h, 0, Math.min(T, f.eave()), 'orangeb', 0.04); for (let y = 1.2; y < Math.min(T, f.eave()) - 0.3; y += 1.45) f.box(-h, h, y, y + 0.28, 0, 0.08, 'smooth'); };

// ---------- Downtown and Green Street ----------
const bank = (f) => { // Huntington Tower: pale piers, a dark glass bay in the middle of every side
  const h = f.L / 2, T = f.eave(), F = (T - 6) / 11, w = h - 1.5; f.patch(-h, h, 0, T, 'smooth', 0.05).box(-h, -w, 5, T, 0, 0.35, 'smooth').box(w, h, 5, T, 0, 0.35, 'smooth').box(-h - 0.1, h + 0.1, T - 0.7, T + 0.1, 0, 0.5, 'smooth');
  for (let k = 0; k < 11; k++) { glaze(f, -w, w, 5.4 + k * F, 5.4 + (k + 1) * F - 0.35, 3, '1x2 dark bare', 'greyp', 0.1); f.box(-w / 3 + 0.1, w / 3 - 0.1, 5.4 + (k + 1) * F - 1, 5.4 + (k + 1) * F, 0, 0.2, 'smooth'); }
};
const mast = (at, k) => { // lattice mast; its height is read off the photo against the tower's width
  const X = -1562.4, Z = -546, Y = 42, H = 17, leg = (y) => 2 - (0.9 * (y - Y)) / H, bar = (a, b, t) => { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p), g = new THREE.BoxGeometry(t, d.length(), t); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); const c = p.add(q).multiplyScalar(0.5); k.add(g.translate(c.x, c.y, c.z), 'rustp'); };
  const P = (i, y) => [X + leg(y) * (i % 3 ? 1 : -1), y, Z + leg(y) * (i > 1 ? 1 : -1)];
  for (let i = 0; i < 4; i++) { bar(P(i, Y - 1), P(i, Y + H), 0.18); for (let n = 0; n < 6; n++) { const y = Y + (n * H) / 6, z = Y + ((n + 1) * H) / 6, j = (i + 1) % 4; bar(P(i, y), P(j, z), 0.09); bar(P(j, y), P(i, z), 0.09); bar(P(i, z), P(j, z), 0.1); } }
};
const flats = (skin, bands) => (f) => { // Pacifica: two floors of dark brick, four floors of coloured panels
  const h = f.L / 2, T = f.eave(), F = T / 6, n = Math.max(1, Math.round(f.L / 5.4)), p = f.L / n; f.box(-h, h, 0, 2 * F, 0, 0.3, 'umber').box(-h, h, 2 * F, T, 0, 0.3, skin).box(-h, h, 2 * F - 0.15, 2 * F + 0.1, 0, 0.42, 'smooth').box(-h, h, T - 0.3, T + 0.05, 0, 0.45, 'greyl');
  for (let i = 0; i < n; i++) { const u = -h + (i + 0.5) * p; if (n > 2 && i % 3 === 1) f.box(u - p / 2, u + p / 2, 2 * F + 0.1, T - 0.3, 0, 0.6, bands); const d = n > 2 && i % 3 === 1 ? 0.66 : 0.36, L = n > 2 && i % 3 === 1 ? bands : skin; for (let k = 2; k < 6; k++) f.win(u, k * F + 0.8, Math.min(2.2, p - 0.8), 1.9, '2x2 white blue bare', d, L); f.win(u, F + 0.8, Math.min(2.2, p - 0.8), 1.7, '2x2 white blue bare', 0.36, 'umber'); f.win(u, 0.3, Math.min(3.6, p - 0.8), 2.7, '3x2 white blue bare', 0.36, 'umber'); }
};

export const VENUES = {
  'Huntington Tower': { wall: 'concrete', faces: { 'N S E W NE NW SE SW': bank }, extra: mast },
  'The Inman': { wall: 'buff', roof: [2, 2], cornice: [0.8, 0.45, 'buff'], faces: {
    'N#0': (f) => { // University Avenue
      const h = f.L / 2, F = 3.5; f.box(-h, h, 3.9, 4.2, 0, 0.2, 'smooth').box(-h, h, 17.4, 17.8, 0, 0.35, 'buff').box(-h, h, 14.3, 14.5, 0, 0.15, 'buff'); for (let k = 0; k < 5; k++) f.groups([-10.2, -6.2, -2.1, 2.1, 6.2, 10.2], 2, 4.9 + k * F, 1.8, 1.2, 1.5, '1x2 white blue sill', {});
      for (const c of f.spread(8.2)) f.win(c, 0.4, 5, 2.5, '4x1 red bare', 0.08).box(c - 2.8, c + 2.8, 2.7, 3.5, 0, 1, 'maroon'); f.win(0, 0.1, 1.8, 2.5, '2x1 dark door', 0.12);
    },
    'E#0': (f) => { for (let k = 0; k < 6; k++) f.row(1.4 + k * 3.5, 1.8, 1.2, 3.2, '1x2 white blue sill', { from: -f.L / 2 + 1, to: f.L / 2 - 1 }); f.box(-f.L / 2, f.L / 2, 17.4, 17.8, 0, 0.35, 'buff'); },
  } },
  'Pacifica on Green': { wall: 'greypanel', roof: [2, 2], faces: { 'S#0': flats('greyl', 'steelb'), 'E#1 E#0': flats('steelb', 'slateb'), 'E#5 S#5 S#6 SE': flats('navy', 'navy'), 'E#2 E#6 S#3': (f) => { const h = f.L / 2, T = f.eave(); f.box(-h, h, 0, T / 3, 0, 0.3, 'umber').box(-h, h, T / 3, T, 0, 0.3, 'steelb'); } } },
  'Bielfeldt Athletic Administration Building': { wall: 'brick', roof: [1, 1], base: [0.9, 'smooth'], faces: {
    'W#0': (f) => { // Fourth Street: tall blue-glass windows between brick piers under the vaulted roof
      const h = f.L / 2, T = f.eave(-h + 1, h - 1); f.box(-h, h, 7.6, T, 0, 0.3, 'smooth'); const at = f.spread(5.6); for (const [i, u] of at.entries()) { f.win(u, 4.6, 3.6, 2.9, '3x2 white blue bare', 0.08); f.win(u, 1.2, i % 2 ? 2 : 3.4, 1.7, '3x1 white blue sill', 0.08); }
    },
    'W#1': (f) => { for (const u of f.spread(4.6)) { f.win(u, 4.6, 3.2, 2.9, '3x2 white blue bare', 0.08); f.win(u, 1.2, 2.4, 1.7, '3x1 white blue sill', 0.08); } f.box(-f.L / 2, f.L / 2, 7.6, 8.6, 0, 0.45, 'smooth'); },
    'W#3': (f) => { f.patch(-f.L / 2, f.L / 2, 0, f.eave(), 'smooth', 0.05); f.win(0, 0.2, 3.9, 8.8, '3x5 white blue round', 0.1, 'smooth'); },
  } },
  'Demirjian Indoor Golf Facility': { wall: 'whitepanel', roof: [0, 0], faces: {
    'N#0': (f) => { const h = f.L / 2; f.patch(-h, h, 0, 1, 'brick', 0.08).box(-h, h, 0.95, 1.15, 0, 0.12, 'white'); f.win(0, 8.4, 1.7, 1.7, '1x1 white blue round surround', 0.08); f.win(-h + 1.6, 4, 2, 0.8, '2x1 white blue bare', 0.08); },
  } },
  'State Farm Center': { wall: 'concrete', roof: [2, 2], lift: (x, y) => (x < -806 ? y : Math.min(y, 2)), extra: arena },
  '@-843,951': { wall: 'brick', roof: [1, 2], faces: {
    'W#0 E#0': colonnade, 'W#4 W#5 E#4 E#5': portal, 'W#1 W#2 E#1 E#2': tower(), 'N#2': tower(6.2), 'S#1': tower(-5), 'S#2': tower(-2), 'S SE SW S<4 SE<4 SW<4': (f) => { if (f.eave() < 12) f.open(); }, // the round end stands open underneath, drawn with the rows
  }, trimRoof: underRows, extra: stadium },
  '@-724,1006': { height: 0.05, lift: () => 0.05, faces: { 'N S E W': (f) => f.open() }, extra: board },
  'Henry Dale & Betty Smith Football Center': SMITH,
  'Ubben Basketball Complex': { wall: 'brick', roof: [2, 2], cornice: [0.5, 0.15, 'smooth'], faces: { 'S#0': wing(-12, 20), 'S#1': wing(-15.6, 7.4) }, extra: ubben },

  '@259,1516': barn(260.2, 1506, 10.1, 6, [[0.93, 7.6], [0.8, 9.2], [0.62, 10.6], [0.5, 11.2], [0.26, 12.3], [0, 12.5]]),
  '@315,1497': barn(315.5, 1486.5, 10.2, 6.6, [[0.93, 8.4], [0.8, 10.2], [0.62, 11.9], [0.5, 12.6], [0.26, 13.9], [0, 14.3]]),
  '@196,1498': barn(200.2, 1489, 12.3, 7, [[0.96, 8.9], [0.86, 11.3], [0.7, 13.4], [0.48, 15], [0.18, 16.3]], true),

  'Champaign Public Library': { wall: 'russet', roof: [2, 2], faces: {
    'S#1': (f) => { const h = f.L / 2; f.box(-h + 4, h - 3, 3.6, 10.4, 0, 1.6, 'greyl'); glaze(f, -h + 4.2, h - 3.2, 3.9, 10.1, 11, '1x4 white blue bare', 'greyl', 1.66); glaze(f, h - 2.4, h - 0.6, 0.3, f.eave() - 0.4, 1, '1x7 white blue bare', 'russet', 0.1); f.win(0, 0.2, 2.4, 2.8, '2x2 white blue bare', 0.08); },
    'S#0': (f) => { const h = f.L / 2; strips(f, -h + 1, h - 1, 9.2, 13, 7, 1.3); f.box(-h + 3, h - 1, 3.6, 8.4, 0, 1.8, 'greyl'); glaze(f, -h + 3.2, h - 1.2, 3.8, 8.2, 17, '1x3 white blue bare', 'greyl', 1.86); glaze(f, -h + 4, h - 1, 0.2, 3.3, 14, '1x2 white blue bare', 'russet', 0.08); },
    'S#4': (f) => { const h = f.L / 2; strips(f, -h, h, 9.2, 13, 2, 2.2); f.box(-h, h, 0, 8, 0, 0.5, 'greyl'); glaze(f, -h + 0.2, h - 0.2, 0.2, 7.8, 8, '1x4 white blue bare', 'greyl', 0.56); },
    'E#0': (f) => { const h = f.L / 2; strips(f, -h + 0.5, h - 1, 7.8, 13, 7, 1.7); },
    'S#3 S#2 E#4': (f) => { f.patch(-f.L / 2, f.L / 2, 0, f.eave(), 'smooth', 0.05); }, 'E#1 E#2': (f) => { const h = f.L / 2; f.patch(-h, h, 0, f.eave(), 'smooth', 0.05); glaze(f, -h + 0.5, h - 0.5, 0.4, f.eave() - 0.7, 8, '1x3 white blue bare', 'smooth', 0.1); },
  } },
  '@-1200,-927': { height: 0.05, wall: 'concrete', faces: { 'N S E W NE NW SE SW': (f) => f.open() } }, // the entrance canopy, drawn with the terminal
  'Illinois Terminal': { wall: 'brick', roof: [2, 2], cornice: [0.7, 0.6, 'white'], faces: {
    'W#0': (f) => { // the clock window over the entrance, two pairs of tall arches either side
      const h = f.L / 2; f.patch(-h, h, 0, 4.7, 'smooth', 0.06).box(-h, h, 4.7, 5.1, 0, 0.2, 'smooth').box(-h, h, 12.9, 13.6, 0, 0.35, 'white').patch(-h, h, 13.6, f.eave() - 0.5, 'white', 0.05);
      glaze(f, -h + 0.6, h - 0.6, 14, 16, 30, '1x1 white blue bare', 'white', 0.09); for (let u = -h; u <= h; u += h / 5) f.box(Math.max(-h, u - 0.35), Math.min(h, u + 0.35), 13.6, 16.4, 0, 0.5, 'white');
      for (const s of [-1, 1]) for (const u of [10.2, 14, 19, 22.8]) { f.win(s * u, 5.9, 2.9, 6, '3x4 white blue round surround', 0.08); f.win(s * u, 1.1, 2.9, 2.6, '3x2 white blue bare', 0.1, 'smooth'); }
      f.box(-4.4, 4.4, 0, 12.9, 0, 0.8, 'smooth'); f.win(0, 5.4, 5, 7, '5x5 white blue round', 0.86, 'smooth'); f.box(-7, 7, 3.8, 4.7, 0, 5.4, 'white'); for (const u of [-6.2, -2.4, 2.4, 6.2]) f.tube(u, 4.6, 0, 3.8, 0.35, 0.35, 'white', 12);
      for (const u of [-2.4, 0, 2.4]) f.win(u, 0.1, 2, 3, '2x2 dark door bare', 0.86, 'smooth');
    },
    'S#0': (f) => { const h = f.L / 2; f.patch(-h, h, 0, 4.7, 'smooth', 0.06).box(-h, h, 12.9, 13.6, 0, 0.35, 'white').patch(-h, h, 13.6, f.eave() - 0.4, 'white', 0.05); glaze(f, -h + 0.6, h - 0.6, 14, 15.4, 8, '1x1 white blue bare', 'white', 0.09); for (const u of [-3.9, 0, 3.9]) f.win(u, 5.9, 2.9, 6, '3x4 white blue round surround', 0.08); f.row(1.1, 2.6, 2.6, 3.4, '3x2 white blue bare', { d: 0.1, look: 'smooth' }); },
  } },

  'NCSA Petascale Computing Facility': { wall: 'brick', roof: [2, 2], cornice: [0.6, 0.35, 'panel'], faces: {
    'E#0': (f) => { // glass corner, then bays with glass over louvres and crossed braces
      const h = f.L / 2, g = -h + 19, n = 8, T = 13.3; f.patch(-h, g, 0, T, 'panel', 0.04); glaze(f, -h + 0.2, g, 0.3, T - 0.1, 14, '1x5 white blue bare', 'panel', 0.1);
      const end = h - 6, p = (end - g) / n;
      for (let i = 0; i < n; i++) { const a = g + i * p, b = a + p; if (f.eave(a + 0.2, b - 0.2) < 12) continue; f.patch(a, b, 0.4, 7.4, 'greyl', 0.05); for (let y = 0.9; y < 7.2; y += 0.55) f.box(a + 0.4, b - 0.2, y, y + 0.12, 0, 0.13, 'greyp'); glaze(f, a + 0.4, b - 0.2, 7.6, T - 0.2, 7, '1x2 white blue bare', 'panel', 0.08); f.box(a - 0.3, a + 0.3, 0, T, 0, 0.5, 'silver');
        f.slab([[a + 0.4, 0.5], [a + 0.65, 0.5], [b - 0.3, T - 0.3], [b - 0.55, T - 0.3]], 0.25, 0.35, 'silver').slab([[b - 0.55, 0.5], [b - 0.3, 0.5], [a + 0.65, T - 0.3], [a + 0.4, T - 0.3]], 0.25, 0.35, 'silver'); }
    },
    'S#0': (f) => { const h = f.L / 2, T = 13.3, a = h - 17; f.patch(a, h, 0, T, 'panel', 0.04); glaze(f, a + 0.2, h - 0.2, 0.3, T - 0.1, 13, '1x5 white blue bare', 'panel', 0.1); f.box(a - 5, a + 5, 0, 4.6, 0, 4.5, 'whitep').box(a - 5.4, a + 5.4, 4.4, 5.6, 0, 5, 'whitep'); f.win(a - 1, 0.1, 2.6, 3.4, '2x2 grey door bare', 4.56, 'whitep'); },
  } },
  'iHotel & Conference Center': { wall: 'brick', roof: [1, 1], extra: (at, k) => { // the hotel wing: outline from the aerial photo, height from the scan
    box(k, -893.4, -872.4, 0, 17.4, 1484.2, 1562.4, 'brick'); box(k, -893.5, -872.3, 14, 17.4, 1484.1, 1562.5, 'cream'); box(k, -894.6, -871.2, 17.4, 17.8, 1483, 1563.6, 'greyp');
    hotelSide(at(-893.4, 1523.3, 'W', 78.2, 17.4)); hotelSide(at(-872.4, 1523.3, 'E', 78.2, 17.4));
  } },
  'EnterpriseWorks': { wall: 'precast', roof: [0, 7], faces: {
    'E#0': (f) => { // striped brick gable with two round windows
      stripes(f, 9); const h = f.L / 2; f.box(-1.9, 1.9, 0, 15.2, 0, 0.7, 'orangeb').box(-2.3, 2.3, 6.2, 9.4, 0, 1.1, 'orangeb'); glaze(f, -2, 2, 7.9, 8.9, 4, '1x1 white blue bare', 'orangeb', 1.16);
      for (const s of [-1, 1]) f.win(s * 3.5, 10.4, 1.7, 1.7, '1x1 white round surround', 0.1, 'orangeb'); f.slab([[-h, 9], [h, 9], [2.6, 15.9], [-2.6, 15.9]], 0, 0.08, 'orangeb');
    },
    'S#2': (f) => { stripes(f, 9.4); const h = f.L / 2; f.row(5.2, 2, 2, 4.4, '2x2 white sill', { from: -h + 0.6, to: h - 1, d: 0.1, look: 'orangeb' }); f.box(-h, h - 6, 3.6, 3.9, 0, 3, 'white'); for (let u = -h + 0.6; u < h - 6; u += 3.4) f.tube(u, 2.7, 0, 3.6, 0.12, 0.12, 'white', 8); },
    'S#0 S#3 S#4': ribbons,
  } },
  'Atkins Building': { wall: 'brick', roof: [0, 7], base: [1, 'smooth'], faces: {
    'W#0': (f) => { const h = f.L / 2; glaze(f, -h + 1, h - 1, 5.2, 6.9, 34, '1x1 white blue bare', undefined, 0.08); f.row(1.3, 2, 1.8, 4.6, '2x1 dark bare', { from: -h + 1, to: h - 1 }); f.box(-15.4, -13, 0, 13, 0, 1.2, 'brick'); },
    'E#0': (f) => { const h = f.L / 2; glaze(f, -h + 1, h - 1, 5.2, 7.2, 26, '1x1 white blue bare', undefined, 0.08); f.row(1.3, 2, 1.8, 4.6, '2x1 dark bare', { from: -h + 1, to: h - 6 }); f.win(h - 3, 0.1, 2.2, 2.6, '2x1 white door', 0.1); },
    'E#3': (f) => { const h = f.L / 2; glaze(f, -h + 0.8, h - 0.6, 5.2, 7.2, 7, '1x1 white blue bare', undefined, 0.08); f.row(1.3, 2, 1.7, 3.4, '1x1 dark bare', { n: 3 }); },
    'E#1': (f) => { f.row(4.9, 2.2, 1.9, 3.1, '1x1 white blue', { n: 4 }); f.row(1.3, 2, 1.9, 3.1, '1x1 dark bare', { n: 4 }); },
  } },
};
