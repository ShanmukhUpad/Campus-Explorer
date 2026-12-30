// Fronts of buildings that stood plain until photos of them turned up on the university's, the architects' and the builders'
// own pages. Same format and same rules as facades.js: the photos were only looked at, sizes come from the scan and the map,
// and sides nobody photographed stay plain. Each building's source is in data/facade_photos.json.

import * as THREE from 'three';
import { glaze, curtain } from './morefacades.js';

const span = (n, p) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * p);
const block = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z); // y = bottom
/** Where a spot on the map lies along a wall. */
const along = (f, x, z) => (x - f.x0 - (f.rx * f.L) / 2) * f.rx + (z - f.z0 - (f.rz * f.L) / 2) * f.rz;
/** Horizontal sunshade bars in front of a wall. */
const louvre = (f, u0, u1, y0, y1, look = 'clay', p = 0.5, d = 0.55) => { for (let y = y0; y < y1; y += p) f.box(u0, u1, y, y + 0.17, d, d + 0.16, look); return f; };
/** Ribbon windows: a long strip of glass cut into panes about p wide. */
const ribbon = (f, u0, u1, y, h, p = 1.6, words = '1x1 dark blue bare', look = 'iron', d = 0.07) => glaze(f, u0, u1, y, y + h, Math.max(1, Math.round((u1 - u0) / p)), words, look, d);

// ---------- Ikenberry Commons ----------
const sdrp = (f, from, to, floors = [1.0, 6.9]) => { for (const y of floors) f.row(y, 2.3, 1.5, 3.15, '2x2 white surround', { from, to, d: 0.06 }); };
const sweep = (f) => { // the dining room's curved glass wall stands back under the edge of a white roof on round columns
  const h = f.L / 2, t = f.eave(), glass = f.L > 3;
  f.open().box(-h - 0.1, h + 0.1, t - 0.75, t + 0.05, -3.2, 0.25, 'white');
  f.box(-h + 0.3, h - 0.3, 0, t - 0.7, -2.7, -2.4, 'brick');
  if (glass) { glaze(f, -h + 0.45, h - 0.45, 0.5, t - 0.75, Math.max(2, Math.round(f.L / 1.5)), '1x4 dark blue bare', 'iron', -2.33); f.tube(-h + 0.5, -0.55, 0, t - 0.7, 0.27, 0.27, 'white'); }
};
const nugent = (f) => { // brick with stone lintels, a pale top floor with wide windows
  const h = f.L / 2, t = Math.min(f.eave(), 16.4), n = Math.round(t / 3.27) - 1, top = n * 3.27 + 0.05; if (n < 2) return;
  f.belt(3.35, 0.25); for (let k = 0; k < n; k++) f.row(0.75 + k * 3.27, 1.85, 1.7, 4.3, '2x2 white lintel');
  f.box(-h, h, top, t - 0.05, 0, 0.1, 'panel').row(top + 0.5, 2.0, 2.9, 4.3, '3x2 white blue bare', { d: 0.16, look: 'panel' });
};
export const whiteHall = (f, end) => { // white bands of windows between brick ends, open ground floor on columns
  const h = f.L / 2, t = f.eave(), a = -h + end, b = h - end;
  f.patch(a, b, 2.9, t, 'white', 0.08).patch(a, b, 0, 2.9, 'dark', 0.05).box(a, b, 2.75, 3.0, 0, 0.35, 'white').box(a, b, t - 0.25, t + 0.1, 0, 0.3, 'white');
  for (const y of [4.0, 6.85, 9.7]) f.row(y, 1.45, 2.05, 2.35, '3x2 dark bare', { from: a, to: b, d: 0.12, look: 'white' });
  for (let u = a + 1.2; u < b; u += 4.7) f.tube(u, 0.2, 0, 2.8, 0.2, 0.2, 'smooth');
};
export const HALL = { wall: 'brick', roof: [2, 2], cornice: [0.3, 0.15, 'white'] };

// ---------- ECEB: dark red terracotta with sunshades ----------
const shaded = (f, u0, u1, top) => { // three floors of glass behind bars
  f.patch(u0, u1, 0, top, 'iron', 0.04); ribbon(f, u0, u1, 0.3, 3.9, 2, '1x2 grey blue bare');
  for (const y of [5.9, 11.0]) { ribbon(f, u0, u1, y, 3.7, 2, '1x2 grey blue bare'); louvre(f, u0, u1, y - 1.5, y - 0.1); louvre(f, u0, u1, y + 2.6, y + 3.6); }
  louvre(f, u0, u1, 14.8, top); for (let u = u0; u <= u1 + 0.01; u += (u1 - u0) / Math.round((u1 - u0) / 6)) f.box(u - 0.1, u + 0.1, 0, top, 0.4, 0.8, 'steel');
};

// ---------- Townsend Hall: blue-green panels between white fins ----------
const isr = (f) => {
  const h = f.L / 2, a = -h + (f.L > 45 ? 5.5 : 2), b = -a, n = Math.round((b - a) / 1.75), p = (b - a) / n;
  f.patch(a, b, 0.5, 13.7, 'bluep', 0.05).belt(0, 0.5, 0.15, 'concrete', a, b);
  for (let k = 0; k < 5; k++) f.row(0.95 + k * 2.6, 1.55, p - 0.35, p, '1x2 white blue bare', { n, from: a, to: b, d: 0.1, look: 'bluep' });
  for (let i = 0; i <= n; i++) { const u = a + i * p; if (i % 2) f.box(u - 0.28, u + 0.28, 0.5, 13.7, 0, 0.18, 'white'); else f.box(u - 0.09, u + 0.09, 0.5, 13.7, 0, 0.5, 'white'); }
};

// ---------- Illinois Street Residence Halls: dining and student center (rebuilt 2018-2020 by Booth Hansen) ----------
/** A wall of tall narrow panes between light metal bars, the cross bars at changing heights, a dark band at the upper floor. */
const isrGlass = (f, u0, u1, y0, y1, floor, d) => {
  const n = Math.max(1, Math.round((u1 - u0) / 1.05)), p = (u1 - u0) / n, lower = floor - y0 > 1;
  f.patch(u0, u1, y0, y1, 'iron', d - 0.02);
  for (let i = 0; i < n; i++) {
    const a = u0 + i * p; f.strip(a, a + p, a + p / 2, p, floor + 0.35, p - 0.12, y1 - floor - 0.45, ['1x3 grey bare', '1x2 grey bare', '1x4 grey bare', '1x2 grey blue bare', '1x3 grey blue bare'][(i * 3 + (i >> 2)) % 5], d, i, 'iron');
    if (lower) f.strip(a, a + p, a + p / 2, p, y0 + 0.1, p - 0.12, floor - y0 - 0.3, i % 3 ? '1x1 grey bare' : '1x2 grey bare', d, i, 'iron');
  }
  for (let i = 0; i <= n; i++) { const u = u0 + i * p; f.box(u - 0.05, u + 0.05, y0, y1, d, d + 0.16, 'silver'); }
  if (lower) f.box(u0, u1, floor - 0.2, floor + 0.3, d, d + 0.1, 'steel');
};
/** Precast wall panels: tall slabs with staggered joints. */
const slabs = (f, u0, u1, y0, y1, d = 0) => {
  f.box(u0, u1, y0, y1, d - 0.3, d + 0.03, 'precast'); const n = Math.max(1, Math.round((u1 - u0) / 1.3)), p = (u1 - u0) / n;
  for (let i = 0; i < n; i++) { const a = u0 + i * p, y = y0 + (y1 - y0) * [0.62, 0.34, 0.78, 0.5][i % 4]; if (i % 3 === 1) f.patch(a, a + p, y0, y, 'precast2', d + 0.04); f.patch(a, a + p, y - 0.03, y + 0.03, 'joint', d + 0.05); if (i) f.patch(a - 0.03, a + 0.03, y0, y1, 'joint', d + 0.05); }
};
const ISR_TOP = 8.9, ISR_SOFFIT = 8.2, ISR_FLOOR = 2.5, ISR_GREEN = [ // planted roof beds, off the 2023 aerial photo: [west, east, north, south]
  [451.2, 455.4, -322.8, -313.4], [458.8, 476.4, -323, -315], [489.8, 498.2, -324, -301.4], [451.2, 455.4, -307.6, -298.6], [458.8, 477, -310, -293.4], [466.2, 477, -289.4, -280],
  [451.6, 457.2, -282.8, -278.2], [461.6, 477, -279, -273], [455.2, 477, -273, -269.4], [472, 477, -269.4, -264], [451.8, 471.6, -265.8, -258.8]];
const isrDining = (at, k) => {
  const f = at(474.65, -330.5, 'N', 60.3, ISR_TOP), h = 30.15, T = ISR_TOP, S = ISR_SOFFIT, back = -4.2, side = 28.1, floor = ISR_FLOOR; // u: -30 east end, +30 west end
  f.box(-h, h, S, T + 0.12, -11.6, 0.05, 'silver'); // the roof reaches over the sidewalk
  k.add(block(2.2, T + 0.12 - S, 15.2, 445.55, S, -322.8), 'silver'); k.add(block(2.6, T + 0.12 - S, 35, 503.75, S, -313.4), 'silver');
  for (const u of [-27.2, -16, -3.9, 6.3, 16.4, 26.9]) { f.box(u - 0.55, u + 0.55, 0, S, -2.5, -0.9, 'precast'); for (const y of [2.4, 5.2]) f.box(u - 0.56, u + 0.56, y, y + 0.05, -2.51, -0.89, 'joint'); }
  // East block: glass above a stone wall. Then the entrance, set back 7 m. Then two floors of glass.
  slabs(f, -side, -13.9, 0, floor + 0.1, back); isrGlass(f, -side + 0.5, -13.9, floor, S, floor, back); f.box(-side, -side + 0.6, 0, S, back - 0.3, back + 0.12, 'precast');
  isrGlass(f, -13.9, -5.6, 0.1, S, floor + 0.3, back - 7); f.win(-9.7, 0.1, 3.4, 2.3, '4x1 grey door bare', back - 6.8, 'iron');
  const left = at(488.55, -322.8, 'W', 7, S), right = at(480.25, -322.8, 'E', 7, S); // the two sides of the entrance
  slabs(left, -3.5, 3.5, 0, floor + 0.1); slabs(left, -3.5, 0.2, floor, S); isrGlass(left, 0.2, 3.5, floor, S, floor, 0.02);
  slabs(right, -3.5, 3.5, 0, S); right.win(-0.8, 3.3, 0.6, 2.6, '1x1 grey bare', 0.09, 'precast').win(1.2, 3.3, 0.6, 2.6, '1x1 grey bare', 0.09, 'precast');
  f.box(-5.6, -4.8, 0, S, back - 0.4, back + 0.12, 'precast'); isrGlass(f, -4.8, side - 1.3, 0.1, S, floor, back); f.box(side - 1.3, side, 0, S, back - 0.4, back + 0.12, 'precast');
  // West side: stone with three slit windows and a door.
  const w = at(446.55, -320.75, 'W', 11.5, S); slabs(w, -5.75, 5.75, 0, S); for (const u of [-3.4, -0.6, 2.4]) w.win(u, 4.0, 0.75, 2.9, '1x1 grey bare', 0.09, 'precast'); w.win(-0.9, 0.1, 2.2, 2.9, '3x2 grey door bare', 0.1, 'precast');
  slabs(at(445.6, -315.05, 'N', 2.2, S), -1.1, 1.1, 0, S); // closes the corner to the link
  const e = at(502.75, -311.2, 'E', 30.4, S); slabs(e, -15.2, 9.8, 0, S); slabs(e, 9.8, 15.2, 0, floor + 0.1); isrGlass(e, 9.8, 14.7, floor, S, floor, 0.02);
  f.box(-6.2, 1.6, 0.42, 0.62, 1.0, 1.7, 'concrete'); for (const u of [-5.9, -3.4, -1.1, 1.3]) f.box(u - 0.25, u + 0.25, 0, 0.42, 1.05, 1.65, 'concrete'); // the long bench
  for (const [a, b, c, d] of ISR_GREEN) { k.add(block(b - a + 0.5, 0.14, d - c + 0.5, (a + b) / 2, T, (c + d) / 2), 'silver'); k.add(block(b - a, 0.26, d - c, (a + b) / 2, T, (c + d) / 2), 'sedum'); }
  for (const [x, z] of [[483.8, -302], [487.2, -309.8], [486.2, -288.8], [485.6, -280.6], [484.2, -270], [487.2, -256.8], [463.2, -267.2]]) { k.add(block(2.1, 0.4, 2.1, x, T, z), 'silver'); k.add(block(1.7, 0.45, 1.7, x, T, z), 'bluep'); }
};

const speech = (f) => { // two brick bands on piers, windows standing back between them
  const h = f.L / 2; f.patch(-h + 0.8, h - 0.8, 0, 2.7, 'dark', 0.05); ribbon(f, -h + 1, h - 1, 0.4, 2.2, 2, '1x1 dark bare', 'dark');
  f.box(-h - 0.9, h + 0.9, 2.7, 4.3, 0, 0.9, 'brick').box(-h - 0.9, h + 0.9, 5.9, 8.25, 0, 0.9, 'brick'); ribbon(f, -h + 0.4, h - 0.4, 4.35, 1.5, 1.7);
  for (const u of f.spread(Math.round(f.L / 5.7) + 1, -h - 2.4, h + 2.4)) f.box(u - 0.35, u + 0.35, 0, 5.9, 0, 0.75, 'brick');
};
const slots = (f, us, y0, y1) => { for (const u of us) { f.patch(u - 0.95, u + 0.95, y0, y1, 'iron', 0.05); for (let y = y0 + 0.3; y + 2.5 < y1; y += 4.4) f.win(u, y, 1.55, 2.6, '1x1 dark blue bare', 0.09, 'iron'); } return f; };
const pairs = (f, ys, h, w, p, words, o = {}) => { for (const y of ys) f.groups(f.spread(Math.max(1, Math.round((f.L - 1) / p))), 2, y, h, w, w + 0.45, words, o); return f; };

// ---------- The old Undergraduate Library: a plaza over two floors below ground, round a sunken court ----------
/** The sunken court: [west, east, north, south], floor. The ground is left out here (campus.js). */
export const COURT = { box: [-9.3, 13.0, 286.5, 308.8], floor: -9.1 };
const library = (at, k) => {
  const [x0, x1, z0, z1] = COURT.box, y0 = COURT.floor, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
  k.add(block(W, 0.3, D, cx, y0 - 0.3, cz), 'smooth'); k.add(new THREE.CylinderGeometry(5, 5, 0.25, 32).translate(cx + 1, y0 + 0.1, cz), 'green');
  for (const [x, z, dir, L] of [[cx, z1, 'N', W], [cx, z0, 'S', W], [x0, cz, 'E', D], [x1, cz, 'W', D]]) { // the walls look inwards: glass between pale concrete bands
    const w = at(x, z, dir, L, 1.4), h = L / 2; w.box(-h, h, y0, 1.1, -0.4, 0, 'concrete').box(-h, h, -1.6, 1.1, 0, 1.1, 'concrete').box(-h, h, -5.4, -4.4, 0, 0.7, 'concrete');
    glaze(w, -h + 0.4, h - 0.4, y0 + 0.2, -5.5, 8, '1x1 dark blue bare', 'concrete', 0.08); glaze(w, -h + 0.4, h - 0.4, -4.3, -1.7, 8, '1x1 dark blue bare', 'concrete', 0.08);
  }
  for (const [x, s] of [[-28.4, 1], [29.5, -1]]) { // the two entrance pavilions
    k.add(block(11, 3.6, 25.6, x, 0.2, 298.3), 'brick'); k.add(block(12, 1.25, 26.6, x, 3.8, 298.3), 'concrete'); k.add(block(11.4, 0.08, 26, x, 5.05, 298.3), 'tar');
    const w = at(x + s * 5.5, 298.3, s > 0 ? 'E' : 'W', 25.6, 5); w.patch(-5, 5, 0.25, 3.7, 'iron', 0.05); w.row(0.3, 3.3, 1.8, 2, '1x2 dark blue bare', { n: 5, d: 0.1, look: 'iron' });
  }
};
/** An open roof on posts (mapped as "roof"): petrol stations, shelters, the corner of the Ikenberry dining hall. */
export function canopy(b) {
  const r = b.r[0], P = []; for (let i = 0; i < r.length; i += 2) P.push([r[i], r[i + 1]]);
  const cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[1], 0) / P.length, corner = Math.abs(r[0] + 638.4) < 0.1, t = corner ? 1.0 : 0.45;
  return { roof: b.rc, faces: { 'N S E W NE NW SE SW': (f) => f.open(), 'N<9 S<9 E<9 W<9': (f) => f.open() }, extra: (at, k) => {
    const s = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x, -z))); k.add(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, b.h - t - 0.02, 0), 'white');
    const posts = corner ? [[-625.5, 370.4], [-636.7, 370.4], [-625.5, 381.5], [-636.7, 377.5]] : P.length < 9 ? P.map(([x, z]) => { const l = Math.hypot(x - cx, z - cz) || 1; return [x - ((x - cx) / l) * 0.9, z - ((z - cz) / l) * 0.9]; }) : [];
    const R = corner ? 0.38 : 0.13; for (const [x, z] of posts) k.add(new THREE.CylinderGeometry(R, R, b.h - t, 14).translate(x, (b.h - t) / 2, z), 'white');
  } };
}

export const FOUND = {
  'Archives and Special Collections Facility': { wall: 'concrete', height: 0.25, roof: [2, 2], faces: {}, extra: library },

  'Student Dining and Residential Programs': { wall: 'brick', roof: [2, 2], belts: [[5.35, 0.35]], cornice: [0.45, 0.8, 'white'], corniceFrom: 5, faces: {
    'N#0': (f) => { // Gregory Drive: a long even row upstairs, the loading dock below
      const h = f.L / 2, dock = along(f, -670, 379); sdrp(f, -h + 0.5, h - 0.5, [6.9]); sdrp(f, -h + 0.5, dock - 9, [1.0]);
      f.patch(dock - 7, dock + 7, 0, 4.3, 'dark', 0.05); for (const u of [-4.5, 0, 4.5]) f.box(dock + u - 1.7, dock + u + 1.7, 0, 3.7, 0, 0.1, 'steel');
    },
    'N#1': (f) => { const h = f.L / 2; f.patch(-h, h, 0, 11.4, 'panel', 0.05); glaze(f, -h + 0.1, h - 0.1, 2.7, 11.0, 9, '1x4 white blue bare', 'panel', 0.1); f.row(0.1, 2.4, 1.35, 1.6, '1x2 white blue door', { d: 0.1, look: 'panel' }); }, // glass lobby under the corner roof
    'E#0': (f) => { const h = f.L / 2; f.patch(h - 9.5, h, 0, 11.2, 'panel', 0.05); glaze(f, h - 9.4, h, 0.2, 11.0, 6, '1x5 white blue bare', 'panel', 0.1); sdrp(f, -h + 0.5, h - 10); },
    'E#1': (f) => sdrp(f, -f.L / 2, f.L / 2),
    'S W E SW SE': (f) => { if (f.z0 > 427 && f.x0 < -664 && f.eave() < 9.5) sweep(f); },
    'S<3 W<3 E<3': (f) => { if (f.z0 > 427 && f.x0 < -664 && f.eave() < 9.5) sweep(f); },
  }, extra: (at, k) => { // the machine yard on the roof, behind white screens
    for (const [w, d, x, z] of [[78.5, 0.4, -683.2, 391.2], [78.5, 0.4, -683.2, 408.8], [0.4, 17.6, -722.4, 400], [0.4, 17.6, -644, 400]]) k.add(block(w, 3.8, d, x, 11.5, z), 'whitep');
    for (const [x, z, w, d] of [[-715, 401, 5, 6], [-702.5, 401.5, 5, 11], [-694, 401.5, 4, 7], [-688, 399.5, 4, 9], [-682, 403, 3.4, 6], [-676.5, 400.5, 5, 9], [-667, 399, 5, 12], [-660, 401, 4, 8], [-652, 398.5, 5, 11]]) k.add(block(w, 3.3, d, x, 11.5, z), 'greyl');
  } },
  'Nugent Hall': { wall: 'brick', roof: [2, 2], cornice: [0.3, 0.12, 'panel'], faces: {
    'N#1': (f) => { nugent(f); const h = f.L / 2; f.box(h - 8, h + 0.35, 0, 3.6, 0, 0.35, 'smooth').win(h - 4, 0.6, 6.4, 2.5, '5x1 dark blue bare', 0.4, 'smooth'); },
    'W#1': (f) => { nugent(f); const h = f.L / 2; f.box(-h - 0.35, -h + 8, 0, 3.6, 0, 0.35, 'smooth').win(-h + 4, 0.6, 6.4, 2.5, '5x1 dark blue bare', 0.4, 'smooth'); },
    'N>8 S>8 E>8 W>8': nugent,
  }, extra: (at) => {
    for (const g of [at(-860.2, 380.6, 'N', 8, 17), at(-864.5, 384.4, 'W', 8, 17)]) { // the glass corner
      g.box(-4, 4, 3.6, 16.7, -0.5, 0, 'pane'); for (const y of [3.7, 6.95, 10.2, 13.45]) g.row(y + 0.5, 2.6, 1.45, 1.6, '1x2 white blue bare', { n: 5, d: 0.06, look: 'panel' }).box(-4.05, 4.05, y - 0.1, y + 0.4, 0, 0.12, 'panel'); g.box(-4.1, 4.1, 16.4, 16.8, 0, 0.15, 'panel');
    }
  } },
  'Weston Hall': { ...HALL, faces: { 'N#0 S#0': (f) => whiteHall(f, 1.6), 'E#0 W#0': (f) => f.belt(0, 0.3) } },
  'Scott Hall': { ...HALL, faces: { 'N#0 S#0': (f) => whiteHall(f, 1.6), 'E#0 W#0': (f) => f.belt(0, 0.3) } },
  'Snyder Hall': { ...HALL, faces: { 'N#0 S#0': (f) => whiteHall(f, 3), 'E#0 W#0': (f) => whiteHall(f, 10) } },

  // ---------- Engineering campus ----------
  'Electrical and Computer Engineering Building': { wall: 'russet', roof: [7, 2], faces: {
    'N#0': (f) => pairs(f, [1.2, 5.9, 10.6, 15.3, 20], 1.7, 1.25, 5.6, '1x1 dark blue bare'),
    'E#2': (f) => { // the tall end: dark red frame round a glass wall, bars over the top floors
      const h = f.L / 2, g = -h + 1.3, e = h - 1.8; f.box(-h, h, 24.2, 30.1, -0.4, 0.5, 'russet').box(-h, g, 0, 24.3, 0, 0.5, 'russet').box(e, h, 0, 24.3, 0, 0.5, 'russet').patch(g, e, 0, 24, 'iron', 0.05).patch(g, e, 24, 29.2, 'iron', 0.52);
      curtain(f, g, e, [0.3, 5.0, 9.7, 14.4, 19.1], 6, 0.12, '1x2 grey blue bare'); louvre(f, g, e, 19.5, 29.2, 'clay', 0.45, 0.6); louvre(f, g, e, 3.6, 5.4, 'clay', 0.45, 0.6);
    },
    'E#3': (f) => { // orange brick with one window standing out
      const h = f.L / 2; f.box(-h, h, 0, 26.3, 0, 0.12, 'orange').patch(h - 1.7, h - 0.5, 1, 25.4, 'iron', 0.15);
      f.box(-h + 1.2, -h + 8.2, 18.4, 23.4, 0, 1.7, 'orange').win(-h + 4.7, 19.4, 5.9, 3.0, '3x1 dark blue bare', 1.75, 'iron'); for (const y of [15.4, 11.4, 6.6]) f.win(-h + 2.6, y, 3.4, 1.4, '2x1 dark blue bare', 0.16, 'orange');
    },
    'E#1': (f) => { // the white portal
      f.patch(-f.L / 2, f.L / 2, 0, 10.3, 'iron', 0.04); f.arcade(-6.4, 4, 0, 11.6, [[-1.2, 8.8, 10.8, 'flat']], 0, 2.6, 'white'); glaze(f, -5.6, 3.2, 0.2, 9.9, 6, '1x4 grey blue bare', 'iron', 0.9); louvre(f, -7.4, 7.4, 11.8, 16.2, 'clay', 0.5, 0.3); f.box(4.4, 7.4, 0, 10.3, 0, 0.1, 'orange');
    },
    'E#0': (f) => shaded(f, -f.L / 2, f.L / 2, 17.2),
    'S#0': (f) => { // a great slatted sunshade on thin columns runs along the whole south side
      const h = f.L / 2; shaded(f, -h, h, 17.0);
      for (let d = 1.1; d < 9.2; d += 0.85) f.box(-h, h + 0.5, 16.85, 17.02, d, d + 0.28, 'clay'); f.box(-h, h + 0.5, 16.6, 17.1, 9.2, 9.45, 'steel');
      for (const u of f.spread(13)) f.tube(u, 9.2, 0, 16.7, 0.15, 0.15, 'steel', 8).box(u - 0.08, u + 0.08, 16.5, 16.85, 0, 9.3, 'steel');
    },
    'W#2': (f) => { f.box(-f.L / 2, f.L / 2, 0, 25.6, 0, 0.12, 'orange'); for (const y of [2.2, 7.2, 12.2, 17.2, 22]) f.row(y, 1.5, 3.4, 4.1, '2x1 dark blue bare', { d: 0.16, look: 'orange' }); },
    'W#3': (f) => f.patch(f.L / 2 - 2, f.L / 2 - 0.5, 1, 16.6, 'glass', 0.08),
  } },
  'Sidney Lu Mechanical Engineering Building': { wall: 'brick', roof: [1, 2], base: [1.3, 'smooth'], faces: {
    'S#0': (f) => { const h = f.L / 2; for (const y of [1.9, 6.4, 10.9]) f.row(y, 2.5, 3.5, 5.25, '4x2 grey blue lintel', { from: -h + 0.5, to: h - 0.5 }); },
    'S#1 E#1': (f) => f.open(), // built after the scan: drawn below at its real place
    'N#1': (f) => f.open(),
  }, extra: (at, k) => { // the 2021 wing: stone frame round a glass wall, brick end
    const X = 249, Z = -380.2, W = 26.8, D = 20.6, H = 18.6; k.add(block(W, H, D, X, 0, Z), 'stone'); k.add(block(W - 0.8, 0.1, D - 0.8, X, H, Z), 'panel'); k.add(block(11, 3.2, 8, 253, H, -380), 'greyl');
    const s = at(X, Z + D / 2, 'S', W, H), a = -W / 2 + 2.6, b = W / 2 - 4.6; s.patch(-W / 2, a, 1, 17.4, 'dkgrey', 0.05); louvre(s, -W / 2 + 0.2, a, 5, 17, 'iron', 0.6, 0.1); s.patch(a, b, 0.8, 16.9, 'iron', 0.05); curtain(s, a, b, [1.0, 4.9, 8.9, 12.9, 16.8], 12, 0.12, '1x2 dark blue bare');
    s.box(-3.5, 0.5, 0.9, 3.8, 0, 1.4, 'iron').win(-1.5, 1, 3.4, 2.5, '3x1 dark door', 1.45, 'iron').box(-W / 2, 3, 0, 0.9, 0, 3.4, 'concrete').steps(-6, 2, 0.9, 3.4);
    const e = at(X + W / 2, Z, 'E', D, H); e.box(-D / 2 + 3.4, D / 2, 2.2, 18.7, 0, 0.12, 'brick'); for (const y of [3.4, 7.4, 11.4, 15.2]) ribbon(e, -D / 2 + 5, D / 2 - 1.6, y, 2.1, 2.3, '1x1 grey blue bare', 'brick', 0.17);
  } },
  'Holonyak Micro and Nanotechnology Laboratory': { wall: 'brick', roof: [2, 0], faces: {
    'E#0': (f) => { // vertical window strips, grey metal round the upper ones, an open white frame along the top
      const h = f.L / 2, a = -h + 1, b = h - 5, n = 11, p = (b - a) / n; f.patch(a, b, 8.4, 13.9, 'greyp', 0.06);
      for (let i = 0; i < n; i++) { const u = a + (i + 0.5) * p; f.win(u, 8.9, 2.3, 4.9, '2x5 dark blue bare', 0.1, 'greyp').win(u, 4.3, 2.3, 3.7, '2x4 dark blue bare').win(u, 0.3, 2.1, 2.7, '2x1 dark bare'); f.box(u + p / 2 - 0.12, u + p / 2 + 0.12, 13.9, 15.1, 0, 0.3, 'white'); }
      f.box(a, b, 14.75, 15.2, 0, 0.45, 'white');
    },
    'E#2': (f) => { const h = f.L / 2; f.patch(-h, h, 0, 15.1, 'glass', 0.04); curtain(f, -h, h, [0.3, 4.9, 9.9, 14.9], 6, 0.1, '1x3 white blue bare'); },
    'N#3 N#4': (f) => { const h = f.L / 2; f.patch(-h, h, 0, 15.1, 'glass', 0.04); curtain(f, -h, h, [0.3, 4.9, 9.9, 14.9], 2, 0.1, '1x3 white blue bare'); },
    'E#3': (f) => f.box(-f.L / 2, f.L / 2, 4.2, 9.9, 0, 0.1, 'silverp'), 'N#1': (f) => f.box(-f.L / 2, f.L / 2, 4.2, 9.9, 0, 0.1, 'silverp'),
    'E#4': (f) => { const h = f.L / 2; f.patch(-h, h, 0, 15.1, 'glass', 0.04); curtain(f, -h, h, [0.3, 4.9, 9.9, 14.9], 4, 0.1, '1x3 white blue bare'); }, // the glass corner by the south door
    'S#0': (f) => { const h = f.L / 2, a = h - 7.5; f.patch(a, h, 0, 15.1, 'glass', 0.04); curtain(f, a, h, [0.3, 4.9, 9.9, 14.9], 5, 0.1, '1x3 white blue bare'); f.patch(-h + 1, a - 3.5, 8.4, 13.9, 'greyp', 0.06); for (const u of f.spread(5, -h + 1, a - 3.5)) f.win(u, 8.9, 2.3, 4.9, '2x5 dark blue bare', 0.1, 'greyp').win(u, 4.3, 2.3, 3.7, '2x4 dark blue bare').win(u, 0.3, 2.1, 2.7, '2x1 dark bare'); },
  } },
  'National Center for Supercomputing Applications': { wall: 'brick', roof: [0, 0], base: [0.9, 'smooth'], cornice: [0.3, 0.9, 'iron'], corniceFrom: 15, faces: {
    'S#0': (f) => { // glass stair in the middle, a ribbon of glass under the roof
      const h = f.L / 2, a = -7.6, b = 0.6, t = f.eave(); f.belt(0, 4.4, 0.12, 'smooth');
      for (const [from, to] of [[-h + 0.4, a - 0.5], [b + 0.5, h - 0.4]]) { f.row(1.1, 2.7, 3.5, 5, '4x2 dark blue bare', { from, to, d: 0.16, look: 'smooth' }); for (const y of [5.9, 10.2]) f.row(y, 2.0, 1.35, 3.6, '2x2 dark blue sill', { from, to }); ribbon(f, from + 0.3, to - 0.3, 14.4, 2.6, 1.9, '1x2 grey blue bare', 'steel'); }
      f.box(a, b, 0, t, 0, 0.5, 'glass'); curtain(f, a, b, [0.4, 4.6, 8.9, 13.2, t - 0.2], 6, 0.55, '1x3 white blue bare'); f.box(a - 1, b + 1, 3.4, 3.7, 0, 2.2, 'steel');
    },
    'S#1 E#1 W#0 N#0 E#0': (f) => { f.belt(0, 4.4, 0.12, 'smooth'); if (f.L > 24 || f.nz < -0.5) return; f.row(1.1, 2.7, 3.5, 5, '4x2 dark blue bare', { d: 0.16, look: 'smooth' }); for (const y of [5.9, 10.2, 14.5]) f.row(y, 2.0, 1.35, 2.9, '2x2 dark blue sill'); },
  } },
  // The scan counts from the ground at the back, 1.2 m above the Green Street sidewalk; `lift` gives the front its real height.
  // The east wall towards the lawn and the brick parts (service wing, Illinois Street side) are plain: no photo shows more.
  'Illinois Street Residence Halls (ISR)': { wall: 'brick', roof: [2, 2], lift: (x, y, z) => (x < 438.7 ? y + 0.7 : y > 6.5 || x < 445 ? y + 1.2 : y), faces: {
    'N#0 W#2': (f) => f.open(), 'E#0': (f) => { f.open(); const c = f.z0 + (f.rz * f.L) / 2; f.fill(0, 5.95, 0, -f.L / 2, -(-296 - c)); }, // the old wing along the lawn
    'S#0': (f) => { const h = f.L / 2; f.open().box(-h, h, ISR_SOFFIT, ISR_TOP + 0.05, -1, 0.7, 'silver'); isrGlass(f, -h, h, 0.2, ISR_SOFFIT, 3.1, 0); }, // courtyard side, facing Wardall Hall
    'W#1': (f) => slabs(f, -f.L / 2, f.L / 2, 0, f.eave() - 0.1, 0.05),
    'N#2': (f) => { const h = f.L / 2; slabs(f, -h, h, 0, f.eave() - 0.05, 0.05); for (const u of [-1.9, 0, 1.6]) f.win(u, 3.1, 1.0, 1.5, '1x1 grey bare', 0.12, 'precast'); },
    'S#2': (f) => { ribbon(f, -5, 5, 0.3, 3.1, 1.7, '1x2 white blue bare', 'iron', 0.1); f.win(0, 0.1, 3.4, 2.5, '4x1 white door', 0.16, 'iron'); }, // Illinois Street entrance, under the white canopy
  }, extra: isrDining },
  'Townsend Hall': { wall: 'brick', roof: [2, 2], faces: { 'N>30 S>30 E>30 W>30': isr } },
  'Chemical & Life Sciences Building A': { wall: 'brick', roof: [0, 0], faces: {
    'E#0': (f) => { // Goodwin Avenue: slit windows, a ribbon of glass, a white top edge; glass lobby beside the passage
      const h = f.L / 2, b = h - 11.5; f.belt(4.4, 0.4, 0.2, 'white').box(-h, h, 19.6, 21.2, 0, 0.45, 'white'); ribbon(f, -h + 0.2, h, 16.9, 2.5, 1.8, '1x2 grey blue bare');
      f.row(13.7, 1.6, 0.95, 2.9, '1x1 dark blue bare', { from: -h + 0.4, to: h }).row(5.6, 7.1, 0.95, 2.9, '1x5 dark blue bare', { from: -h + 0.4, to: b }).row(1.2, 2.5, 2.4, 2.9, '2x1 dark blue bare', { from: -h + 0.4, to: b });
      f.box(b, h - 0.2, 0, 12.3, 0, 0.8, 'glass').box(b - 0.2, h, 12.1, 12.6, 0, 1.1, 'white').box(b - 0.2, h, 4.2, 4.6, 0, 1.0, 'white'); glaze(f, b, h - 0.2, 4.7, 12.1, 7, '1x5 white blue bare', 'steel', 0.86); glaze(f, b, h - 0.2, 0.2, 4.2, 7, '1x2 white blue bare', 'steel', 0.86);
    },
    'E#1': (f) => { // the taller south end, with its glass stair
      const h = f.L / 2; f.box(-h, h, 26, 26.8, 0, 0.3, 'white').belt(4.4, 0.4, 0.2, 'white', -h + 6, h); f.box(-h - 0.2, -h + 5.6, 0, 26.4, 0, 0.35, 'glass'); glaze(f, -h - 0.2, -h + 5.6, 0.2, 26, 4, '1x6 white blue bare', 'steel', 0.42);
      for (const u of f.spread(4, -h + 7, h - 0.5)) { f.win(u, 5.6, 0.95, 8.6, '1x6 dark blue bare').win(u, 14.6, 0.95, 8.6, '1x6 dark blue bare').win(u, 1.2, 2.4, 2.5, '2x1 dark blue bare'); }
    },
    'S#3': (f) => { const h = f.L / 2; f.patch(-h, h, 0, 26.4, 'glass', 0.05); glaze(f, -h, h, 0.2, 26, 3, '1x6 white blue bare', 'steel', 0.1); },
  } },
  'Chemical & Life Sciences Building B & C': { wall: 'brick', roof: [0, 0], faces: {
    'E#0': (f) => { // the bridge over the passage, then the tall end with its glass strips
      const h = f.L / 2, p0 = -h + 0.3, p1 = p0 + 13.5, g = p1 + 5; f.patch(p0, p1, 0, 11.9, 'dark', 0.06).box(-h, g, 19.6, 21.2, 0, 0.45, 'white'); ribbon(f, -h, g, 16.9, 2.5, 1.8, '1x2 grey blue bare'); f.row(13.7, 1.6, 0.95, 2.9, '1x1 dark blue bare', { from: -h, to: g });
      f.tube(p0 + 0.8, 0.6, 0, 12.2, 0.4, 0.4, 'white').tube(p1 - 0.8, 0.6, 0, 12.2, 0.4, 0.4, 'white').box(p0, g, 11.9, 12.4, 0, 1.0, 'white');
      f.box(p1, g, 0, 11.9, 0, 0.6, 'glass'); glaze(f, p1, g, 0.2, 11.8, 3, '1x6 white blue bare', 'steel', 0.66);
      f.box(g + 0.3, g + 4.2, 0, 26.5, 0, 0.5, 'steel'); glaze(f, g + 0.4, g + 4.1, 0.3, 26.2, 3, '1x7 grey blue bare', 'steel', 0.56); if (h - 3 > g + 5) glaze(f, h - 3, h - 0.3, 1, 26, 2, '1x7 white blue bare', 'steel', 0.1);
    },
  } },
  'Medical Sciences Building': { wall: 'brick', roof: [2, 1], faces: {
    'W#0': (f) => { const h = f.L / 2; f.patch(-h, h, 0, 3.0, 'dark', 0.06).box(-h, h, 3.0, 4.6, 0, 0.35, 'concrete'); ribbon(f, -h + 0.5, h - 0.5, 0.4, 2.4, 2.4, '1x1 dark bare', 'dark'); f.row(12.6, 6.6, 1.0, 3.0, '1x5 white blue bare', { d: 0.12 }).row(6.6, 1.7, 0.6, 6.0, '1x1 dark bare'); for (const u of f.spread(14)) f.box(u - 0.75, u - 0.6, 12.4, 19.5, 0, 0.55, 'smooth'); },
  } },
  'Materials Research Laboratory': { wall: 'brick', roof: [0, 0], faces: {} },

  // ---------- South campus ----------
  'Institute for Genomic Biology (IGB)': { wall: 'brick', roof: [0, 0], cornice: [0.6, 0.35, 'white'], corniceFrom: 8, chimneys: 'brick', faces: {
    'W#0': (f) => { // the glass middle behind the terrace
      const h = f.L / 2; f.box(-h, h, 12.6, 15.2, 0, 0.35, 'white').patch(-h, h, 0, 12.6, 'iron', 0.05); glaze(f, -h, h, 8.6, 12.5, 24, '1x2 dark blue bare', 'iron', 0.1); glaze(f, -h, h, 4.9, 8.3, 24, '1x2 dark blue bare', 'iron', 0.1); glaze(f, -h, h, 0.2, 4.2, 24, '1x2 dark blue bare', 'iron', 0.1);
      f.box(-h, h, 4.2, 4.8, 0, 1.6, 'white'); for (const u of f.spread(9)) f.box(u - 0.55, u + 0.55, 0, 4.9, 0, 1.4, 'brick').box(u - 0.65, u + 0.65, 4.8, 5.1, 0, 1.6, 'smooth');
    },
    'W#1 N#1 S#0 W#2': (f) => { // hipped wings: brick corners, a tall bay of glass between white bands
      const h = f.L / 2, t = Math.min(14.2, f.eave()); f.belt(0, 3.0, 0.12, 'white'); if (f.nz > 0.5) return;
      const c = h * 0.45; for (const y of [3.6, 7.4, 11.0]) { ribbon(f, -c, c, y, 2.7, 1.5, '1x2 dark blue bare', 'iron', 0.1); f.box(-c - 0.2, c + 0.2, y + 2.75, y + 3.35, 0, 0.3, 'white'); for (const s of [-1, 1]) f.row(y + 0.2, 2.1, 1.3, 2.6, '2x2 white lintel', { from: s < 0 ? -h + 0.6 : c + 0.4, to: s < 0 ? -c - 0.4 : h - 0.6 }); }
      f.belt(t - 0.3, 0.3, 0.25, 'white');
    },
  } },
  'Art and Design Building': { wall: 'brick', same: 'north', roof: [2, 2], cornice: [0.35, 0.3, 'white'], faces: {
    'N#0 S#0': (f) => { // three floors of glass and grey panels between white posts, brick at both ends
      const h = f.L / 2, a = -h + 6, b = h - 6, n = 13, p = (b - a) / n; f.patch(a, b, 0, 12.9, 'greyl', 0.06);
      for (const y of [1.0, 5.4, 9.9]) for (let i = 0; i < n; i++) f.win(a + (i + 0.5) * p, y, p - 0.5, 2.5, '4x2 white blue bare', 0.1, 'greyl');
      for (let i = 0; i <= n; i++) f.box(a + i * p - 0.14, a + i * p + 0.14, 0, 13, 0, 0.35, 'white');
    },
  } },
  'Agricultural Engineering Sciences': { wall: 'brick', roof: [0, 0], cornice: [0.45, 0.2, 'smooth'], corniceFrom: 8, faces: {
    'W#0 W#1 W#2': (f) => { const h = f.L / 2; f.belt(4.0, 0.35).row(8.3, 1.9, 1.35, 2.9, '2x2 white lintel').row(4.9, 1.9, 1.35, 5.8, '2x2 white lintel').row(1.3, 1.8, 1.35, 5.8, '2x2 white lintel', { from: -h + 3, to: h }); },
  }, extra: (at, k) => { // the two glass entrance towers between the wings
    for (const [z, d] of [[579, 7.6], [660.5, 11]]) {
      k.add(block(7.5, 12.6, d, 63.6, 0, z), 'glass'); k.add(block(7.8, 0.25, d + 0.3, 63.6, 12.6, z), 'white'); const w = at(59.8, z, 'W', d, 12.9), n = Math.round(d / 1.5); w.box(-d / 2 - 0.1, d / 2 + 0.1, 0, 0.3, 0, 0.2, 'concrete'); glaze(w, -d / 2, d / 2, 0.3, 12.5, n, '1x7 white blue bare', 'panel', 0.06); w.win(0, 0.1, 3, 2.4, '3x1 white door', 0.12, 'panel');
    }
  } },
  'Animal Sciences Laboratory': { wall: 'brick', roof: [2, 6], base: [1.6, 'smooth'], chimneys: 'brick', cornice: [0.4, 0.3, 'smooth'], corniceFrom: 14, faces: {
    'N#0': (f) => { // Gregory Drive: four rows of white windows and a stone doorway
      const h = f.L / 2, n = 21, p = (f.L - 1) / n; f.row(2.6, 2.1, 1.6, p, '2x2 white sill', { n, skip: [10] }).row(6.5, 2.5, 1.7, p, '2x3 white sill', { n }).row(11.0, 1.8, 1.4, p, '2x2 white sill', { n }).row(0.3, 0.9, 1.4, p, '2x1 white bare', { n, skip: [10] });
      f.box(-2.6, 2.6, 0, 6.2, 0, 0.7, 'smooth').win(0, 1.0, 1.9, 3.9, '3x5 dark door', 0.75, 'smooth').box(-6.5, 6.5, 0, 1.0, 0.6, 3, 'smooth').steps(-3, 3, 1.0, 3).dormers(f.spread(18), 0.5, 1.3, 1.1, '2x2 white', { look: 'copper', roof: 'copper', back: 0.7, deep: 2.2, shape: 'flat' });
    },
    'S#0': (f) => { // the later entrance block: a tall glass panel over a half-round window
      const h = f.L / 2; f.box(-h, h, 0, 6.2, 0, 0.6, 'brick').box(-h, h, 6.0, 6.35, 0, 0.7, 'smooth').box(-6.6, 6.6, 0, 4.5, 0, 0.9, 'smooth'); for (const u of [-4.3, 0, 4.3]) f.win(u, 0.4, 3.4, 3.4, '4x3 dark blue bare', 0.96, 'smooth');
      const b = at0(f); if (b > 15) f.win(0, 11.2, 4.6, 8.0, '4x7 dark blue surround', 0.12).win(0, 7.0, 4.2, 2.1, '5x2 dark round key', 0.12);
    },
    'S#1 S#2': (f) => { for (const [y, h] of [[2.6, 2.1], [6.6, 2.1], [10.6, 2.1], [14.4, 1.8]]) f.row(y, h, 1.7, 4.2, '2x2 white lintel'); },
  }, extra: (at) => { const w = at(176, 409.2, 'S', 11, 20); w.box(-5.5, 5.5, 6, 20.2, -3, 0, 'brick').box(-5.7, 5.7, 19.9, 20.4, -3, 0.2, 'smooth').win(0, 10.6, 4.4, 8.6, '4x7 dark blue bare', 0.08, 'brick').win(0, 7.2, 4.2, 2.1, '5x2 dark round key', 0.08, 'brick'); } },
  'Wohlers Hall': { wall: 'brick', roof: [0, 0], base: [1.6, 'smooth'], belts: [[5.6, 0.25]], chimneys: 'brick', cornice: [0.55, 0.45, 'smooth'], corniceFrom: 11, faces: {
    'W#2': (f) => { // Sixth Street front: stone doorway between curved colonnades, gable with an oval window
      const h = f.L / 2, t = 15.3; for (const u of [-9, -5.8, 5.8, 9]) f.win(u, 2.3, 1.6, 2.7, '4x5 white key').win(u, 6.7, 1.6, 2.9, '4x5 white round key').win(u, 11.2, 1.5, 2.0, '4x4 white key'); for (const u of [-2.9, 2.9]) f.win(u, 6.7, 1.5, 2.9, '4x5 white key').win(u, 11.2, 1.4, 2.0, '4x4 white key');
      f.door(0, 1.4, 1.9, 3.1, '2x4 white door', { side: 0.9, over: 0.9, d: 0.5, hood: 'flat' }).box(-1.6, 1.6, 6.3, 10.2, 0, 0.25, 'smooth').win(0, 6.7, 1.7, 3.0, '4x5 white bare', 0.3, 'smooth').win(0, 11.2, 1.5, 2.0, '4x4 white surround');
      f.gable(-h, h, t, 5.2, -4, 0.3, 'brick', 'smooth').win(0, 16.5, 2.0, 1.4, '3x3 white round surround', 0.36, 'brick');
      for (const s of [-1, 1]) for (const [u, d] of [[4.2, 1.6], [6.6, 3.0], [8.4, 5.0]]) f.tube(s * u, d, 0.2, 4.9, 0.34, 0.3, 'smooth').box(s * u - 1.3, s * u + 1.3, 4.9, 5.6, d - 0.75, d + 0.75, 'smooth');
    },
    'W#0 W#1': (f) => { f.row(2.3, 2.7, 1.6, 3.9, '4x5 white key').row(6.7, 2.7, 1.6, 3.9, '4x5 white key').row(11.2, 1.9, 1.4, 3.9, '4x4 white key').dormers(f.spread(9), 0.7, 1.1, 1.4, '3x4 white'); },
  } },
  'Steven S. Wymer Hall': { wall: 'brick', height: 9.6, roof: [6, 6], faces: {
    'S SE SW E<12 S<6 E<6': (f) => { // the round end: pale stone blocks below, dark glass and pale fins above
      const h = f.L / 2; if (f.x0 < -391) { slots(f, f.spread(Math.max(1, Math.round(f.L / 3.6))), 0.8, 9.0); return; }
      f.box(-h - 0.2, h + 0.2, 0, 9.9, 0, 0.35, 'smooth'); const n = Math.max(1, Math.round(f.L / 3.2)); for (const u of f.spread(n)) { const w = Math.min(1.9, f.L / n - 0.5); f.box(u - w / 2, u + w / 2, 4.6, 9.4, 0.3, 0.42, 'iron').win(u, 5.2, w - 0.6, 3.6, '1x2 dark blue bare', 0.47, 'iron'); }
    },
  }, extra: (at, k) => { // the four-storey part to the north
    k.add(block(16.6, 20.5, 47.4, -381.9, 0, 410.9), 'brick'); k.add(block(25.6, 20.5, 35.4, -402.6, 0, 417.1), 'brick'); k.add(block(20, 2.6, 24, -398, 20.5, 418), 'silver'); k.add(block(15.6, 0.1, 46.6, -381.9, 20.5, 411), 'panel'); k.add(block(25, 0.1, 34.6, -402.4, 20.5, 417.3), 'panel');
    const e = at(-373.55, 411, 'E', 47, 20.6); for (const y of [7.4, 11.8, 16.2]) e.groups(e.spread(9), 2, y, 2.5, 1.35, 2.2, '1x2 dark blue bare'); e.box(-23.5, 23.5, 20.2, 20.7, 0, 0.12, 'iron');
    slots(at(-381.9, 387.15, 'N', 16, 20.6), [-5, 0, 5], 0.8, 19.8); const n = at(-402.4, 399.35, 'N', 25.4, 20.6); slots(n, [2, 6, 10], 0.8, 19.8); n.box(-12.7, -1.5, 0, 9.5, 0, 0.8, 'smooth').patch(-9.6, -1.6, 0.2, 19.6, 'steel', 0.06); glaze(n, -9.6, -1.6, 0.2, 8.6, 6, '1x3 grey blue bare', 'steel', 0.85);
    const w = at(-415.45, 417.3, 'W', 35, 20.6); slots(w, [-14, -10, -6, 6, 10, 14], 0.8, 19.8);
  } },
  'Siebel Center for Design': { wall: 'limestone', height: 4.6, roof: [2, 2], cornice: [0.4, 0.5, 'white'], faces: {
    'S W E': (f) => { const h = f.L / 2; if (f.z0 < 505 && f.nx > 0) { f.box(-h, h, 0, 4.4, 0, 0.1, 'white'); return; } f.patch(-h, h, 0, 4.2, 'panel', 0.05); ribbon(f, -h + 0.1, h - 0.1, 0.3, 3.8, 1.6, '1x2 white blue bare', 'panel', 0.1); },
    'N#1': (f) => { const h = f.L / 2; f.patch(-h, h, 0, 4.2, 'panel', 0.05); ribbon(f, -h + 0.1, h - 0.1, 0.3, 3.8, 1.6, '1x2 white blue bare', 'panel', 0.1); for (const u of f.spread(7)) f.tube(u, 1.4, 0, 4.2, 0.1, 0.1, 'white', 8); },
    'N#0 N#2': (f) => f.belt(4.0, 0.4, 0.12, 'white'),
  }, extra: (at, k) => { // the long folded roof, rising to a glass prow over the terrace steps
    const X0 = -490, X1 = -421.5, y0 = 5.0, y1 = 9.6, len = X1 - X0, a = Math.atan((y1 - y0) / len); const slope = (w, h, d, x, z) => new THREE.BoxGeometry(w, h, d).rotateZ(a).translate(x, y0 + ((x - X0) / len) * (y1 - y0) + 0.2, z);
    k.add(slope(len, 0.4, 24, (X0 + X1) / 2, 512.5), 'panel'); for (const z of [504, 508, 512]) for (const x of [-476, -448]) k.add(slope(25, 0.46, 1.6, x, z), 'steel'); // solar panels
    for (const z of [501.2, 523.8]) for (let x = X0 + 2; x < -429; x += 5) { const t = y0 + ((x + 2.5 - X0) / len) * (y1 - y0) - 0.1; if (t > 4.9) k.add(block(5, t - 4.4, 0.2, x + 2.5, 4.4, z), 'glass'); }
    const p = at(-427.3, 512.5, 'E', 22.6, 9.6); p.box(-11.3, 11.3, 0, 8.9, -0.4, 0, 'glass'); glaze(p, -11.3, 11.3, 0.2, 8.8, 14, '1x4 white blue bare', 'steel', 0.06);
    for (let i = 0; i < 5; i++) k.add(block(17 - i * 1.7, 0.17, 17 - i * 1.7, -411.5 - i * 0.4, i * 0.17, 512.5), 'concrete');
  } },
  'National Soybean Research Center': { wall: 'brick', roof: [0, 0], base: [1.8, 'concrete'], cornice: [0.4, 0.25, 'smooth'], corniceFrom: 9, faces: {
    'N#1': (f) => { const h = f.L / 2; for (const [y, t] of [[2.6, 2.2], [6.6, 2.2], [10.6, 1.9]]) f.row(y, t, 1.5, 3.3, '2x2 white sill', { skip: y < 3 ? [6] : [] }); f.arcade(h - 6.6, h - 2.4, 0, 6.6, [[h - 4.5, 1.9, 5.4, 'flat']], 0, 0.9, 'smooth').win(h - 4.5, 1.4, 1.9, 4, '2x4 dark door', 0.2).box(h - 7, h - 2, 0, 1.4, 0.5, 2.4, 'concrete').steps(h - 6.4, h - 2.6, 1.4, 2.4); },
    'N#0 N#2 W#2': (f) => { for (const [y, t] of [[2.6, 2.2], [6.6, 2.2], [10.6, 1.9]]) f.row(y, t, 1.5, 3.3, '2x2 white sill'); },
  } },

  // ---------- Nevada Street, Campustown and the east side ----------
  'Music Building': { wall: 'brick', roof: [0, 0], same: 'west', faces: {
    'E#0 S#0 W#0': (f) => { // four floors: an open arcade of brick piers, then pairs of deep windows
      const h = f.L / 2, n = Math.round(f.L / 5.6), p = f.L / n; f.patch(-h + 0.4, h - 0.4, 0, 3.7, 'dark', 0.05); f.row(0.3, 3.1, 2.4, 2.8, '2x1 dark bare', { d: 0.09, look: 'dark', from: -h + 1, to: h - 1 });
      for (let i = 0; i <= n; i++) { const u = Math.max(-h + 0.45, Math.min(h - 0.45, -h + i * p)); f.box(u - 0.45, u + 0.45, 0, 3.9, 0, 0.7, 'brick'); } f.box(-h, h, 3.7, 4.4, 0, 0.7, 'brick').box(-h, h, 4.4, 4.5, 0, 0.6, 'smooth');
      for (const y of [5.6, 9.2, 12.8]) f.groups(f.spread(n), 2, y, 1.9, 1.15, 1.85, '1x1 dark lintel');
    },
  } },
  'Admissions and Records Building': { wall: 'brick', roof: [6, 6], cornice: [0.35, 0.9, 'copper'], corniceFrom: 9, same: 'west', faces: {
    'E#0 W#0': (f) => { // twin brick towers either side of a tall window, big glass walls under the roof beyond them
      const s = f.nx > 0 ? -1 : 1, c = s * 5, T = [c - 4.9, c + 4.9]; for (const u of T) f.box(u - 2.7, u + 2.7, 0, 15.8, 0, 0.8, 'brick').box(u - 3.7, u + 3.7, 15.8, 16.2, -2, 1.9, 'copper').win(u + 0.7, 12.2, 1.1, 1.9, '1x2 dark blue lintel', 0.85, 'brick').win(u + 0.7, 8.0, 1.1, 1.8, '1x2 dark blue lintel', 0.85, 'brick').win(u + 0.7, 1.3, 1.1, 1.8, '1x2 dark blue lintel', 0.85, 'brick');
      f.win(c, 5.9, 3.9, 5.6, '4x5 white blue bare', 0.1).box(c - 2.8, c + 2.8, 3.6, 3.95, 0, 2.6, 'smooth').win(c, 0.2, 2.8, 2.8, '3x1 dark door', 0.12).belt(4.3, 0.3, 0.2);
      for (const u of [c - 13.2, c + 13.2]) f.win(u, 5.4, 8.8, 5.0, '7x5 white blue bare', 0.12).row(1.3, 2.0, 1.5, 3.2, '1x2 dark blue lintel', { n: 3, from: u - 4.8, to: u + 4.8 });
    },
  } },
  'McKinley Health Center': { wall: 'brick', roof: [0, 0], base: [0.7, 'smooth'], belts: [], chimneys: 'brick', cornice: [0.45, 0.35, 'smooth'], corniceFrom: 7, faces: {
    'W#0': (f) => { // Lincoln Avenue: a gabled centre with stone corners, urns and a carved wreath
      const h = f.L / 2, c = 0, w = 8.2; f.box(-w, w, 0, 12.2, 0, 0.45, 'brick').gable(-w, w, 12.2, 3.9, -5, 0.45, 'brick', 'smooth'); for (const s of [-1, 1]) for (let y = 0.7, i = 0; y < 11.6; y += 0.55, i++) f.box(s * w - (s > 0 ? (i % 2 ? 0.5 : 0.85) : 0), s * w + (s < 0 ? (i % 2 ? 0.5 : 0.85) : 0), y, y + 0.44, 0, 0.53, 'smooth');
      for (const u of [-5.7, -2.9, 2.9, 5.7]) f.win(u, 1.4, 1.1, 2.1, '3x4 white key', 0.5, 'brick').win(u, 5.2, 1.1, 2.0, '3x4 white key', 0.5, 'brick').win(u, 9.0, 1.1, 1.7, '3x4 white key', 0.5, 'brick');
      f.door(0, 0.7, 1.6, 2.7, '2x4 dark door round', { side: 0.7, over: 0.7, d: 0.95, hood: 'gable' }).win(0, 5.4, 1.2, 2.2, '3x4 white round surround', 0.55, 'smooth').win(0, 9.0, 1.1, 1.7, '3x4 white key', 0.5, 'brick').ball(0, 14.0, 0.5, 0.7, 'smooth').box(-2.4, 2.4, 13.5, 13.75, 0.4, 0.62, 'smooth');
      for (const s of [-1, 1]) { const o = { from: s < 0 ? -h + 0.6 : w + 0.6, to: s < 0 ? -w - 0.6 : h - 0.6 }; f.row(1.4, 2.0, 1.1, 3.1, '3x4 white key', o).row(5.2, 1.9, 1.1, 3.1, '3x4 white key', o).dormers(f.spread(4, o.from, o.to), 0.6, 0.95, 1.2, '3x4 white', { roof: 'slate' }); }
    },
  } },
  'Illini Union Bookstore': { wall: 'brick', roof: [2, 0], cornice: [0.3, 1.0, 'iron'], corniceFrom: 14, faces: {
    'E#0': (f) => { const h = f.L / 2; store(f, -h + 9.5, h - 0.3, 8); tower(f, -h, -h + 8.6); }, 'S#0': (f) => { const h = f.L / 2; store(f, -h + 0.3, h - 9.5, 4); tower(f, h - 8.6, h); },
  } },
  'School of Labor & Employment Relations': { wall: 'brick', roof: [1, 2], faces: {
    'S#0': (f) => { const h = f.L / 2; f.box(-h, h, 8.9, 10.0, 0, 0.35, 'white').belt(3.9, 0.9, 0.1, 'concrete'); ribbon(f, -h + 0.6, h - 0.2, 5.4, 2.6, 1.9, '1x2 white blue bare'); ribbon(f, -h + 0.6, h - 6, 1.1, 2.4, 1.9, '1x2 white blue bare'); },
    'W#1': (f) => f.box(-f.L / 2, f.L / 2, 0, 6.6, 0, 0.1, 'brick'),
    'S#1': (f) => { // glass doorway between brick posts, then the long low glass room
      const h = f.L / 2; f.box(-h, -h + 0.9, 0, 6.6, 0, 1.2, 'brick').box(-h + 5.2, -h + 6.1, 0, 6.6, 0, 1.2, 'brick').box(-h - 0.4, -h + 6.6, 6.2, 8.0, -4, 1.6, 'white').patch(-h + 0.9, -h + 5.2, 0, 6.3, 'panel', 0.06); glaze(f, -h + 0.9, -h + 5.2, 0.2, 6.1, 4, '1x3 white blue bare', 'panel', 0.12);
      f.box(-h + 6.1, h - 1.2, 3.5, 4.5, 0, 0.5, 'white').patch(-h + 6.1, h - 1.2, 0, 3.5, 'panel', 0.05); ribbon(f, -h + 6.2, h - 1.3, 0.3, 3.1, 1.7, '1x2 dark blue bare', 'panel', 0.1);
    },
  } },
  'Hendrick House': { wall: 'orange', roof: [0, 0], faces: {
    'S#0': (f) => { const h = f.L / 2, a = along(f, 624.5, -376); f.row(1.2, 2.0, 2.6, 3.2, '2x1 dark blue bare', { n: 5, from: a, to: h }).box(-h, a - 1, 3.6, 4.6, 0, 1.4, 'dark'); },
    'S#1': (f) => f.patch(-f.L / 2 + 1, -f.L / 2 + 2.6, 5.5, 35, 'iron', 0.06),
    'W#0': (f) => f.patch(-0.4, 0.4, 3, 31, 'iron', 0.06),
  }, extra: (at, k) => {
    const t = at(589, -375.95, 'S', 14.4, 34), w = at(634, -379.8, 'S', 19, 21); t.box(-7.2, 7.2, 2.6, 33.4, -3, 0, 'iron'); for (let i = 0; i < 10; i++) ribbon(t, -7, 7, 3.4 + i * 3.0, 1.9, 1.6, '1x1 dark blue bare', 'iron', 0.06); // the tower's glass end
    k.add(block(19.4, 16.2, 3, 634, 4.6, -381.35), 'orange'); for (let i = 0; i < 5; i++) { const y = 5.6 + i * 3.0; w.row(y, 1.6, 2.6, 3.15, '2x1 dark blue bare', { n: 6, d: 0.1, look: 'orange' }); for (const u of w.spread(6)) w.patch(u - 1.3, u + 1.3, y - 0.8, y, 'tan', 0.12); }
  } },
  'Speech and Hearing Science Building': { wall: 'brick', roof: [0, 0], faces: { 'N>20 E>20 S>20 W>20': speech } },
  'Presby Hall': { wall: 'brick', roof: [0, 0], faces: {
    'W#0': (f) => { // a row of gabled brick bays with arched balconies, pale strips between them
      const h = f.L / 2, n = 5, p = f.L / n, t = 25.6; for (let i = 0; i < n; i++) { const c = -h + (i + 0.5) * p; f.box(c - 3.4, c + 3.4, 0, t, 0, 0.7, 'brick').gable(c - 3.4, c + 3.4, t, 3.4, -3, 0.7, 'brick', null).slab([[c - 3.6, t], [c, t + 3.6], [c + 3.6, t], [c + 3.6, t + 0.35], [c, t + 4], [c - 3.6, t + 0.35]], -3, 0.85, 'smooth');
        f.patch(c - 1.2, c + 1.2, 3, 24.6, 'dark', 0.75).win(c, 23, 2.4, 3.2, '2x3 dark round bare', 0.78, 'brick'); for (let k = 0; k < 8; k++) { f.win(c, 3.2 + k * 2.75, 1.9, 2.1, '2x1 white bare', 0.8, 'dark').rail(c - 1.2, c + 1.2, 3.0 + k * 2.75, 1.3, 'iron', 0.8); for (const s of [-1, 1]) f.win(c + s * 2.3, 3.5 + k * 2.75, 0.9, 1.4, '1x2 white sill', 0.75, 'brick'); }
        if (i < n - 1) { f.patch(c + 3.4, c + p - 3.4, 2.7, t - 1.5, 'white', 0.08); for (let k = 0; k < 8; k++) f.row(3.5 + k * 2.75, 1.4, 1.4, 2.4, '2x2 white bare', { from: c + 3.6, to: c + p - 3.6, d: 0.12, look: 'white' }); } }
      for (const y of [8, 13.5, 19]) f.belt(y, 0.25, 0.75);
    },
    'N#0': (f) => { const h = f.L / 2; f.gable(-3.5, 3.5, 26, 3.6, -3, 0.4, 'brick', null).box(-3.5, 3.5, 0, 26, 0, 0.4, 'brick').patch(-1.2, 1.2, 3, 24.4, 'dark', 0.45); for (let k = 0; k < 8; k++) f.win(0, 3.2 + k * 2.75, 1.9, 2.1, '2x1 white bare', 0.5, 'dark').rail(-1.2, 1.2, 3 + k * 2.75, 1.0, 'iron', 0.8).row(3.5 + k * 2.75, 1.4, 1.1, 3, '1x2 white sill', { from: -h + 0.5, to: -4 }).row(3.5 + k * 2.75, 1.4, 1.1, 3, '1x2 white sill', { from: 4, to: h - 0.5 }); for (const y of [8, 13.5, 19]) f.belt(y, 0.25, 0.45); },
  } },

  // ---------- More of the south and north campus ----------
  'Irwin Indoor Football Facility': { wall: 'brick', roof: [2, 2], cornice: [0.35, 0.8, 'silver'], corniceFrom: 6, faces: {
    'E#0 W#0': (f) => { const h = f.L / 2, t = Math.min(9, f.eave() + 1); f.belt(0, 1.6, 0.1, 'concrete').patch(-h, h, 5.4, t - 0.9, 'greyp', 0.06); louvre(f, -h, h, 5.6, t - 1.2, 'steel', 0.45, 0.02); for (const u of f.spread(17)) f.box(u - 0.45, u + 0.45, 0, t - 1, 0, 1.1, 'concrete'); },
    'N#0 N#1': (f) => { const h = f.L / 2; f.belt(0, 1.6, 0.1, 'concrete').patch(-h, h, 5.4, f.eave() - 0.5, 'greyp', 0.06); louvre(f, -h, h, 6.8, 8.6, 'steel', 0.45, 0.02); },
    'N#2': (f) => { // leaning concrete piers either side of the doors
      f.patch(-4.6, 4.6, 0, 10, 'greyl', 0.08); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) f.box(s * 5 - 1.1, s * 5 + 1.1, i * 1.9, (i + 1) * 1.9, 0, 3.2 - i * 0.42, 'concrete'); f.win(0, 0.1, 6.4, 3.2, '4x2 grey blue door', 0.12, 'greyl').box(-4, 4, 3.5, 3.8, 0, 0.9, 'steel'); for (const y of [5.6, 7.4, 9.2]) f.box(-4, 4, y, y + 0.08, 0, 0.14, 'steel');
    },
  } },
  'Doris Kelley Christopher Hall': { wall: 'orange', roof: [1, 1], base: [0.6, 'smooth'], faces: {
    'S#0': (f) => { // a big gable, a small gable over the door, windows in heavy stone frames
      const h = f.L / 2; f.belt(4.3, 0.3); for (const u of [-6.6, -3.8, 3.8, 6.6]) f.win(u, 1.5, 1.2, 1.8, '2x2 white surround').win(u, 5.4, 1.2, 1.8, '2x2 white surround'); f.win(0, 9.9, 1.0, 1.1, '2x2 white surround');
      f.slab([[-h - 0.3, 8.4], [0, 13.5], [h + 0.3, 8.4], [h + 0.3, 8.9], [0, 14.0], [-h - 0.3, 8.9]], 0, 0.45, 'smooth').belt(8.3, 0.3); f.box(-3.6, 3.6, 0, 3.9, 0, 0.5, 'orange').gable(-3.6, 3.6, 3.9, 1.9, 0, 0.5, 'orange', 'smooth').win(0, 0.3, 1.8, 2.8, '2x3 dark door', 0.56, 'orange').box(-1.5, 1.5, 3.1, 3.5, 0, 0.62, 'smooth');
    },
    'S#2': (f) => { const h = f.L / 2; f.slab([[-h, 3.6], [0, 6.4], [h, 3.6], [h, 4.0], [0, 6.8], [-h, 4.0]], 0, 0.4, 'smooth').win(0, 1.0, 2.0, 2.0, '4x2 white surround'); },
  } },
  'Chez Veterans Center': { wall: 'brick', roof: [7, 7], base: [0.6, 'smooth'], cornice: [0.3, 1.3, 'steel'], corniceFrom: 9, faces: {
    'E#0': (f) => { const h = f.L / 2; chez(f); f.box(-5, 5, 3.4, 3.9, 0, 5, 'smooth').bow(-5, 5, 3.4, 3.9, 6.5, 'smooth'); for (const u of [-4, 4]) for (const d of [2.4, 4.6]) f.tube(u, d, 0, 3.4, 0.24, 0.22, 'smooth'); f.win(0, 0.2, 3.6, 2.7, '4x2 dark door', 0.12); },
    'S#0': (f) => chez(f),
  } },
  'International Studies Building': { wall: 'brick', roof: [1, 7], base: [1.0, 'smooth'], belts: [[4.3, 0.5], [8.4, 0.3]], faces: {
    'W#0': (f) => { // the bowed front on Fifth Street
      const h = f.L / 2; f.belt(4.1, 0.9, 0.35, 'smooth').belt(8.5, 0.35, 0.3).belt(11.7, 0.4, 0.4, 'smooth'); for (const [u, w] of [[-3.7, 2.0], [0, 3.4], [3.7, 2.0]]) f.win(u, 5.3, w, 2.6, w > 3 ? '4x3 dark blue bare' : '2x3 dark blue bare', 0.12).win(u, 9.1, w, 2.2, w > 3 ? '4x2 dark blue bare' : '2x2 dark blue bare', 0.12); f.win(-3.7, 1.2, 2.0, 2.5, '2x2 dark blue bare', 0.12).win(3.7, 1.2, 2.0, 2.5, '2x2 dark blue bare', 0.12).win(0, 0.1, 3.2, 3.4, '4x3 white blue door', 0.14);
    },
    'W#1 W#2': (f) => { for (const u of [-1.4, 1.4]) f.win(u, 1.3, 1.3, 2.2, '2x2 dark blue bare').win(u, 5.2, 1.3, 2.0, '2x2 dark blue bare'); },
  } },
  'Campbell Hall': { wall: 'brick', roof: [0, 7], cornice: [0.35, 0.9, 'steelb'], corniceFrom: 4, belts: [[1.0, 0.3], [2.6, 0.3]], faces: {
    'S#0': (f) => { const h = f.L / 2; f.box(-h + 1, -h + 2.6, 0, 7.8, 0, 0.5, 'smooth').box(h - 6.4, h - 4.8, 0, 7.8, 0, 0.5, 'smooth').patch(-h + 2.6, h - 6.4, 0, 7.4, 'panel', 0.12); glaze(f, -h + 2.7, h - 6.5, 0.1, 7.3, 9, '1x5 white blue bare', 'panel', 0.16); const c = (-h + 2.6 + h - 6.4) / 2; for (const u of [-4.2, 0, 4.2]) for (let i = 0; i < 10; i++) { const a = (Math.PI * (i + 0.5)) / 10; f.put(new THREE.BoxGeometry(0.72, 0.12, 0.12).rotateZ(a + Math.PI / 2).translate(c + u + 2.1 * Math.cos(a), 4.4 + 2.1 * Math.sin(a), 0.26), 'white'); } }, // great window with three arches
    'W#1': (f) => f.row(1.2, 1.4, 1.1, 2.6, '2x2 white sill'),
  } },
  'Architecture Building': { wall: 'brick', roof: [0, 7], base: [1.0, 'smooth'], chimneys: 'brick', cornice: [0.5, 0.4, 'smooth'], corniceFrom: 11, faces: {
    'S#0': (f) => { f.quoins('smooth', 1, 14.4).belt(4.9, 0.3).row(1.5, 2.6, 1.7, 4.1, '4x5 white key').row(5.7, 3.3, 1.7, 4.1, '4x6 white key').row(11.0, 1.9, 1.3, 4.1, '4x4 white sill').dormers(f.spread(14), 0.7, 1.1, 1.3, '3x3 white', { shape: 'curve' }); },
  } },
  'Stock Pavilion': { wall: 'brick', roof: [2, 2], base: [0.6, 'smooth'], cornice: [0.6, 0.35, 'white'], corniceFrom: 5, faces: {
    'N#0': (f) => { // nine arches in white terracotta
      const h = f.L / 2, p = f.L / 9; f.patch(-h, h, 0, 7, 'dark', 0.05).arcade(-h, h, 0, 8.2, span(9, p).map((u) => [u, p - 1.1, 6.3]), 0.1, 0.8, 'white').box(-h - 0.2, h + 0.2, 7.0, 7.3, 0, 1.0, 'white').box(-h - 0.2, h + 0.2, 8.2, 8.9, -0.2, 0.7, 'white');
      for (const u of span(9, p)) f.win(u, 4.3, p - 1.5, 1.9, '4x3 dark blue round', 0.1, 'dark').win(u, 0.7, p - 1.5, 3.2, '3x2 dark blue bare', 0.1, 'dark');
    },
  } },
  'Gregory Place East': { wall: 'brick', roof: [1, 7], faces: { 'W#0 W#1': (f) => gregory(f), 'W#2': (f) => { gregory(f); f.slab([[-4.5, 17.8], [0, 21.4], [4.5, 17.8], [4.5, 18.3], [0, 22.0], [-4.5, 18.3]], 0, 0.4, 'smooth').win(0, 6, 2.6, 9.4, '3x6 dark blue round key', 0.16); } } },
  'Gregory Place West': { wall: 'brick', roof: [1, 7], faces: { 'E#0': (f) => gregory(f) } },

  // ---------- Apartment blocks ----------
  'South 3rd Lofts': { wall: 'terra', roof: [2, 2], same: 'west', faces: {
    'N S E W': (f) => { // blind brick towers with dots of light, balconies between them, everything under one wide roof
      const h = f.L / 2, n = Math.round(f.L / 14), p = f.L / n; f.box(-h - 2.4, h + 2.4, 18.0, 18.5, -3, 2.6, 'greyl').patch(-h, h, 0, 18, 'taupe', 0.05); f.row(15.3, 1.6, 1.3, 2.3, '2x1 white blue bare', { d: 0.1, look: 'taupe' });
      for (let i = 0; i <= n; i++) { const u = -h + i * p, a = Math.max(-h - 0.2, u - 4), b = Math.min(h + 0.2, u + 4); f.box(a, b, 0, 14.6, 0, 1.7, 'orange'); const c = (a + b) / 2; for (let y = 2; y < 13.6; y += 0.95) f.box(c - 0.16, c + 0.16, y, y + 0.32, 0, 1.73, 'white'); }
      for (let i = 0; i < n; i++) { const c = -h + (i + 0.5) * p; for (let k = 0; k < 4; k++) { const y = 0.5 + k * 3.55; f.win(c, y, 3.2, 2.4, '3x1 dark blue bare', 0.1, 'taupe').box(c - p / 2 + 4, c + p / 2 - 4, y - 0.25, y - 0.05, 0, 1.6, 'concrete').rail(c - p / 2 + 4, c + p / 2 - 4, y - 0.05, 1.5, 'iron', 1.0); } }
    },
  } },
  'The Rive Champaign': { wall: 'whitepanel', roof: [2, 2], faces: {
    'S#0 E#0': (f) => { // dark brick shops below, white and green panels above
      const h = f.L / 2, t = 22.6, n = Math.round(f.L / 5.1), p = f.L / n; f.box(-h, h, 0, 5.6, 0, 0.25, 'slateb'); ribbon(f, -h + 1, h - 1, 0.5, 3.4, 2.1, '1x2 dark blue bare', 'slateb', 0.3); f.box(-h, h, 5.5, 5.8, 0, 0.35, 'steel');
      for (let i = 0; i < n; i++) { const c = -h + (i + 0.5) * p, green = i % 4 !== 3; for (let k = 0; k < 5; k++) { const y = 6.2 + k * 3.25; if (green) f.patch(c - p / 2 + 0.15, c + p / 2 - 0.15, y, y + 3.2, (i + k) % 3 ? 'emerald' : 'mint', 0.06); f.win(c + (i % 2 ? 0.5 : -0.5), y + 0.7, 2.0, 1.8, '2x1 dark blue bare', 0.1, green ? ((i + k) % 3 ? 'emerald' : 'mint') : 'whitep'); } }
      f.box(-h, h, t, t + 0.35, 0, 0.25, 'panel');
    },
  } },
  'Legacy202': { wall: 'brick', height: 18.2, roof: [2, 2], cornice: [0.4, 0.3, 'white'], faces: { // height counted from the photo: a tall ground floor and five more
    'S#0': (f) => { const h = f.L / 2, x = h - 10; f.belt(3.9, 0.4).box(-h, x, 0, 3.9, 0, 0.12, 'smooth'); f.box(x, h + 0.2, 3.9, 18.2, 0, 0.5, 'brownb').box(x, h + 0.2, 0, 3.9, 0, 0.5, 'smooth').win(x + 5, 0.4, 7.4, 2.9, '6x2 dark blue bare', 0.56, 'smooth');
      f.row(0.7, 2.5, 2.6, 4.9, '3x2 dark blue bare', { to: x, d: 0.18, look: 'smooth' }); for (let k = 0; k < 5; k++) f.row(4.9 + k * 2.65, 1.7, 1.9, 4.0, '2x2 white blue surround', { to: x }).win(x + 6.6, 4.9 + k * 2.65, 2.0, 1.7, '2x2 white blue bare', 0.56, 'brownb'); },
    'E#0': (f) => { const h = f.L / 2, x = -h + 12; f.box(-h - 0.2, x, 3.9, 18.2, 0, 0.5, 'brownb').box(-h, x, 0, 3.9, 0, 0.5, 'smooth').patch(x, h - 6, 9.0, 17.8, 'white', 0.06).patch(x, h - 6, 0, 3.6, 'dark', 0.06); f.win(-h + 6, 0.4, 7, 2.9, '6x2 dark blue bare', 0.56, 'smooth'); for (let k = 0; k < 5; k++) { for (const u of [-h + 3.4, -h + 8.6]) f.win(u, 4.9 + k * 2.65, 1.9, 1.7, '2x2 white blue bare', 0.56, 'brownb'); f.row(4.9 + k * 2.65, 1.7, 1.7, 3.6, '2x2 white blue bare', { from: x + 0.5, to: h, d: 0.1, look: k > 1 ? 'white' : 'brick' }); } },
  } },
  '901 Western': { wall: 'greypanel', roof: [2, 2], cornice: [0.35, 0.5, 'white'], corniceFrom: 9, faces: {
    'N#0 W>10 S>30': (f) => { // grey siding on a brick foot, stacks of balconies
      const h = f.L / 2, n = Math.max(1, Math.round(f.L / 11)), p = f.L / n; f.box(-h, h, 0, 3.2, 0, 0.12, 'brownb'); for (let i = 0; i < n; i++) { const c = -h + (i + 0.5) * p; f.box(c - p / 2 + 0.4, c - 1.2, 3.2, 17.4, 0, 0.35, i % 2 ? 'greyl' : 'dkgrey');
        for (let k = 0; k < 5; k++) { const y = 0.9 + k * 3.4; f.win(c - p / 4 - 0.4, y, 1.4, 1.7, '2x2 white bare', k ? 0.4 : 0.16, k ? (i % 2 ? 'greyl' : 'dkgrey') : 'brownb').win(c + 2.2, y - 0.5, 2.0, 2.2, '2x1 white bare', 0.16, k ? 'greyp' : 'brownb'); if (k) f.box(c + 0.3, c + 4.3, y - 0.85, y - 0.65, 0, 1.6, 'steel').rail(c + 0.3, c + 4.3, y - 0.65, 1.5, 'iron', 1.0); } }
    },
  } },
  // ---------- Third batch: north campus, churches and houses ----------
  'Ceramics Building': { wall: 'brick', roof: [5, 5], base: [1.6, 'smooth'], cornice: [0.45, 1.0, 'copper'], corniceFrom: 12, belts: [[5.2, 0.95]], faces: {
    'N S E W': (f) => { // threes of tall windows between brick piers, stone bands
      if (f.L < 9) return; const n = Math.round(f.L / 4.9), h = f.L / 2, at = Array.from({ length: n }, (_, i) => -h + ((i + 0.5) * f.L) / n), door = f.nx > 0.8 && f.z0 + (f.rz * f.L) / 2 < -488 ? at[1] : null;
      for (const c of at) { if (c !== door) f.groups([c], 2, 2.1, 2.3, 1.15, 1.3, '1x2 white bare'); f.groups([c], 3, 6.7, 2.4, 1.0, 1.2, '1x2 white blue bare').groups([c], 3, 10.5, 2.4, 1.0, 1.2, '1x2 white blue bare'); }
      if (door !== null) f.box(door - 2.1, door + 2.1, 0, 6.6, 0, 0.5, 'smooth').win(door, 0.6, 1.9, 3.2, '2x3 dark door', 0.56, 'smooth').steps(door - 1.6, door + 1.6, 0.5, 0.5);
    },
  } },
  'Ice Arena': { wall: 'brick', roof: [2, 0], base: [1.0, 'smooth'], cornice: [0.5, 0.35, 'smooth'], corniceFrom: 4, faces: {
    'S#0': (f) => { // the blue arched doors are in the low part, the hall rises behind
      const u = -20; f.arcade(u - 3.4, u + 3.4, 0, 4.7, [[u, 4.4, 4.0, 'flat']], 0, 0.5, 'brick').win(u, 0.5, 4.2, 3.4, '4x2 dark blue seg door', 0.12, 'bluep'); f.steps(u - 2.6, u + 2.6, 0.5, 0.5).box(u - 0.25, u + 0.25, 4.0, 4.6, 0.4, 0.62, 'smooth'); f.row(1.5, 1.8, 0.9, 2.4, '2x3 dark sill', { from: u + 5, to: u + 11 }).row(1.5, 1.8, 0.9, 2.4, '2x3 dark sill', { from: -f.L / 2 + 0.6, to: u - 3.6 });
    },
    'E#0': (f) => { for (const u of f.spread(9)) f.box(u - 0.5, u + 0.5, 0, 13.6, 0, 0.45, 'brick'); },
  } },
  'E15': { wall: 'brick', height: 14.4, roof: [2, 2], cornice: [0.35, 0.3, 'smooth'], corniceFrom: 12, faces: { // height counted from the photos: three screened decks and a parapet
    'N#0 S#0 E#0 W#0': (f) => { // wide brick piers with metal screens between them, open at the foot
      const h = f.L / 2, n = Math.round(f.L / 10.4), p = f.L / n; for (let i = 0; i < n; i++) { const c = -h + (i + 0.5) * p, a = c - p / 2 + 1, b = c + p / 2 - 1; f.patch(a, b, 0.9, 3.0, 'dark', 0.05).patch(a, b, 3.2, 12.6, 'greyl', 0.08); for (let k = 1; k < 7; k++) f.box(a + (k * (b - a)) / 7 - 0.05, a + (k * (b - a)) / 7 + 0.05, 3.2, 12.6, 0, 0.16, 'steel'); }
    },
  }, extra: (at, k) => { // the glass stair tower at the north-east corner
    k.add(block(7.4, 17.4, 7.4, -417.8, 0, 774.4), 'dark'); k.add(block(8, 0.4, 8, -417.8, 17.4, 774.4), 'white');
    for (const [x, z, d] of [[-414.1, 774.4, 'E'], [-417.8, 770.7, 'N'], [-421.5, 774.4, 'W'], [-417.8, 778.1, 'S']]) curtain(at(x, z, d, 7.4, 17.6), -3.6, 3.6, [0.2, 3.6, 7, 10.4, 13.8], 5, 0.1, '1x1 grey blue bare');
  } },
  'McKinley Memorial Presbyterian Church': { wall: 'brick', roof: [0, 0], base: [0.7, 'smooth'], faces: {
    'E#0 W#0': (f) => { const n = 7, p = f.L / n, h = f.L / 2; f.row(2.4, 4.6, 1.7, p, '2x4 stone point surround stained', { n }); for (let i = 0; i <= n; i++) { const u = -h + i * p; f.box(u - 0.4, u + 0.4, 0, 4.2, 0, 1.0, 'brick').box(u - 0.4, u + 0.4, 4.2, 6.8, 0, 0.6, 'brick').box(u - 0.45, u + 0.45, 4.2, 4.4, 0, 1.05, 'smooth').box(u - 0.45, u + 0.45, 6.8, 7.0, 0, 0.65, 'smooth'); } },
    'N#0': (f) => { const h = f.L / 2; f.slab([[-h - 0.1, 8.2], [0, 17.6], [h + 0.1, 8.2], [h + 0.1, 8.8], [0, 18.3], [-h - 0.1, 8.8]], -0.1, 0.35, 'smooth').win(0, 6.0, 3.0, 5.6, '4x5 stone point surround stained').box(-1.9, 1.9, 0, 4.6, 0, 0.5, 'smooth').win(0, 0.4, 1.9, 3.5, '2x3 dark point door', 0.56, 'smooth'); for (const u of [-h + 0.6, h - 0.6]) f.box(u - 0.6, u + 0.6, 0, 8.6, 0, 0.8, 'brick'); },
  } },
  'University Baptist Church': { wall: 'brick', roof: [7, 7], base: [0.8, 'smooth'], faces: {
    'S#0': (f) => { // temple front: six white columns under a pediment (the scan shows the roof running out over the porch)
      const h = f.L / 2, d = 3.6; f.box(-h, h, 0, 0.8, 0, d + 0.5, 'smooth').steps(-h, h, 0.8, d + 0.5).columns([0, 1, 2, 3, 4, 5].map((i) => -h + 1 + (i * (f.L - 2)) / 5), 0.8, 9.0, 0.55, d - 0.3).box(-h - 0.3, h + 0.3, 9.0, 10.2, -0.2, d + 0.2, 'white').gable(-h, h, 10.6, 4.4, -0.2, d + 0.1, 'white', 'white');
      f.row(6.1, 2.0, 1.2, 3.3, '2x3 white lintel', { n: 5 }); for (const u of [-6.6, -3.3, 3.3, 6.6]) f.win(u, 1.5, 1.3, 2.4, '2x3 white round key'); f.win(0, 0.8, 1.7, 3.3, '2x4 white door surround');
    },
    'E#0 W#0': (f) => f.row(1.8, 2.4, 1.3, 4.2, '2x3 white round key').row(6.1, 2.0, 1.2, 4.2, '2x3 white lintel'),
  } },
  'University Lutheran Church': { wall: 'buff', roof: [1, 0], faces: {
    'S#1': (f) => { for (const u of [-4.2, -2.5, -0.85, 0.85, 2.5, 4.2]) f.box(u - 0.22, u + 0.22, 0, 7.0 + (4.8 - Math.abs(u)) * 0.5, 0, 0.9, 'cream'); f.patch(-2.3, -1.05, 0.4, 7.6, 'glass', 0.08).patch(-0.65, 0.65, 0.4, 8.2, 'glass', 0.08).patch(1.05, 2.3, 0.4, 7.6, 'glass', 0.08); },
    'S#0': (f) => { const h = f.L / 2; f.patch(-h + 1, h - 1, 0.4, 6.2, 'dark', 0.05).row(0.6, 5.2, 1.6, 1.9, '1x3 dark blue bare', { from: -h + 1, to: h - 1, d: 0.08, look: 'dark' }); for (const u of f.spread(6)) f.box(u - 0.2, u + 0.2, 0, 6.6, 0, 0.8, 'cream'); f.box(-h, h, 6.5, 6.9, 0, 1.4, 'cream'); },
  }, extra: (at, k) => { // the bell tower, 16 m in the scan
    k.add(block(3.6, 16, 4.4, -232.6, 0, 44.4), 'buff'); const t = at(-232.6, 46.6, 'S', 3.6, 16); for (const y of [10.6, 12.2, 13.8]) t.win(0, y, 1.1, 1.1, '1x1 dark bare', 0.06); t.box(-0.06, 0.06, 16, 19.4, -2.2, -2.08, 'silver').box(-0.7, 0.7, 18.2, 18.35, -2.2, -2.08, 'silver');
  } },
  'Kappa Alpha Theta': { wall: 'brick', base: [0.7, 'smooth'], chimneys: 'brick', cornice: [0.4, 0.4, 'white'], corniceFrom: 9, faces: {
    'N#0 N#2': (f) => { f.quoins('brick', 0.6, 9.6).gable(-f.L / 2, f.L / 2, 10.2, 3.2, -1.5, 0.15, 'brick', 'white').row(1.5, 2.1, 1.3, 3.4, '2x2 white lintel', { n: 2 }).row(5.6, 2.1, 1.3, 3.4, '2x2 white lintel', { n: 2 }); },
    'N#1': (f) => { // tall white columns over a round terrace
      const h = f.L / 2; f.columns([-h + 0.7, -h / 3, h / 3, h - 0.7], 1.6, 7.6, 0.36, 0.7).box(-h, h, 7.6, 8.3, 0, 1.1, 'white').box(-h, h, 0, 1.6, 0, 2.6, 'brick').rail(-h, h, 1.6, 2.5, 'white', 0.9).row(4.6, 1.9, 1.2, 3.6, '2x2 white sill', { n: 3 }).win(0, 1.6, 6.4, 2.3, '4x2 white blue bare');
    },
    'E#0 S#0 W#1': (f) => f.row(1.5, 2.0, 1.2, 3.1, '2x2 white lintel').row(5.6, 1.9, 1.2, 3.1, '2x2 white lintel'),
  } },
  'Kappa Delta Sorority': { wall: 'brick', roof: [1, 1], base: [0.6, 'smooth'], belts: [[4.6, 0.35], [8.2, 0.25]], cornice: [0.4, 0.7, 'white'], corniceFrom: 10, faces: {
    'S#0': (f) => { // the scan shows this side's porch
      const h = f.L / 2, c = 1.5; for (const [u, k] of [[-13, 1], [-9.6, 0], [-5.6, 0], [8.6, 0], [12.4, 1]]) { f.win(u, 1.0, 1.5, 2.8, '2x4 white round key').win(u, 5.4, k ? 1.5 : 1.2, 2.0, '2x3 white sill').win(u, 8.9, k ? 1.5 : 1.2, 1.8, '2x3 white sill'); if (k) for (const y of [5.3, 8.8]) f.box(u - 1.1, u + 1.1, y - 0.1, y, 0, 0.7, 'iron').rail(u - 1.1, u + 1.1, y, 0.65, 'iron', 0.9); }
      f.box(c - 3.4, c + 3.4, 0, 1.0, 0, 3, 'smooth').steps(c - 2.2, c + 2.2, 1.0, 3).columns([c - 3, c - 2.1, c + 2.1, c + 3], 1.0, 8.0, 0.32, 2.4).box(c - 3.6, c + 3.6, 8.0, 9.1, 0, 2.9, 'white').win(c, 1.0, 3.0, 2.9, '4x3 white door').win(c, 4.8, 3.4, 2.6, '4x3 white blue bare').win(c, 9.4, 1.9, 1.6, '3x2 white seg surround').gable(c - 3.2, c + 3.2, 11.6, 2.3, -1.5, 0.3, 'brick', 'white');
    },
  } },
  'Alpha Chi Omega': { wall: 'brick', roof: [1, 1], base: [0.5, 'smooth'], chimneys: 'brick', cornice: [0.35, 0.4, 'white'], corniceFrom: 8.1, faces: {
    'W#0': (f) => { const h = f.L / 2; f.open().columns([0, 1, 2, 3, 4, 5].map((i) => -h + 0.5 + (i * (f.L - 1)) / 5), 0.2, 6.9, 0.3, -0.5).box(-h, h, 6.9, 7.8, -0.9, 0.1, 'white').rail(-h, h, 7.9, -0.2, 'white', 0.8); },
    'N#1 S#1': (f) => f.open().box(-f.L / 2, f.L / 2, 6.9, 7.8, -0.9, 0.1, 'white'),
    'W#1 W#2': (f) => f.win(0, 1.0, 1.1, 1.8, '2x3 white shutters').win(0, 4.7, 1.1, 1.7, '2x3 white shutters'),
  }, extra: (at) => { // the house wall behind the porch
    const f = at(718.2, 246, 'W', 14.6, 7.8); f.fill(0, 7.7, 0).row(1.0, 1.8, 1.1, 3.4, '2x3 white sill', { n: 4 }).row(4.7, 1.6, 1.1, 2.9, '2x3 white shutters', { n: 5 }).box(-1.5, 1.5, 0, 3.4, 0, 0.35, 'white').win(0, 0.2, 1.4, 2.7, '2x4 dark door', 0.4, 'white').box(-4, 4, 3.7, 3.95, 0, 1.6, 'white').rail(-4, 4, 3.95, 1.5, 'white', 0.8);
  } },
  'Theta Xi Fraternity': { wall: 'brick', height: 12.2, roof: [2, 2], base: [0.8, 'smooth'], cornice: [0.35, 1.0, 'white'], faces: {
    'N S E W': (f) => { const h = f.L / 2, n = f.L > 30 ? 9 : 7, p = f.L / n; f.box(-h, h, 9.0, 12.1, 0, 0.12, 'white').belt(8.8, 0.3); f.row(1.4, 2.1, 1.1, p, '2x3 white lintel', { n }).row(5.3, 2.1, 1.1, p, '2x3 white lintel', { n }).row(9.7, 1.6, 1.0, p, '2x2 white blue bare', { n, d: 0.18, look: 'white' }); if (f.L > 30) for (const u of [-p * 1.5, -p / 2, p / 2, p * 1.5]) f.box(u - 0.3, u + 0.3, 0.8, 8.8, 0, 0.25, 'smooth'); },
  } },
  'Gregory Towers': { wall: 'terra', roof: [2, 2], faces: {
    'N#0 S#0': (f) => { f.patch(-1.8, 1.8, 0, f.eave() - 0.1, 'midgrey', 0.06); for (const u of [-5, 5]) f.patch(u - 0.4, u + 0.4, 3, 16, 'greyl', 0.08); },
    'E#0 W#0': (f) => { const h = f.L / 2, n = 9, p = (f.L - 5) / n; f.patch(-h + 2.5, h - 2.5, 0, f.eave() - 0.1, 'midgrey', 0.06); for (let k = 0; k < 6; k++) f.row(1.0 + k * 2.9, 1.5, 1.8, p, '2x1 white blue bare', { n, d: 0.12, look: 'midgrey' }); },
  } },
};
const chez = (f) => { // big shop-like windows below, a dark metal top floor under a wide flat roof
  const h = f.L / 2, t = f.eave(); f.box(-h, h, 8.9, t, 0, 0.1, 'steelb').belt(8.6, 0.3); const p = 4.4; f.row(1.0, 2.7, 2.9, p, '4x3 white blue surround').row(5.4, 2.1, 1.7, p, '2x2 white blue surround').row(9.8, 1.7, 1.6, p, '2x2 white blue bare', { d: 0.16, look: 'steelb' });
};
const gregory = (f) => { // shops behind wide brick arches, white windows, gables along the roof
  const h = f.L / 2, n = Math.round(f.L / 6.2), p = f.L / n; f.patch(-h, h, 0, 4.2, 'dark', 0.05).arcade(-h, h, 0, 4.7, Array.from({ length: n }, (_, i) => [-h + (i + 0.5) * p, p - 1.3, 3.9, 'flat']), 0.1, 0.9, 'brick').box(-h, h, 4.6, 5.0, 0, 1.05, 'smooth'); for (let i = 0; i < n; i++) f.win(-h + (i + 0.5) * p, 0.4, p - 2, 2.9, '3x2 dark blue bare', 0.1, 'dark');
  for (let i = 0; i <= n; i++) f.box(-h + i * p - 0.7, -h + i * p + 0.7, 0, 1.0, 0, 1.0, 'smooth').box(-h + i * p - 0.7, -h + i * p + 0.7, 3.4, 3.8, 0, 1.0, 'smooth');
  for (const y of [5.9, 9.0, 12.1]) f.row(y, 1.7, 1.7, 3.1, '2x2 white lintel');
};
function at0(f) { return f.eave(-2.3, 2.3); }
/** Illini Union Bookstore: shop windows in stone, brick piers with two floors of glass, a strip of windows under the roof. */
function store(f, u0, u1, n) {
  const p = (u1 - u0) / n; f.box(u0, u1, 0, 5.2, 0, 0.3, 'smooth').box(u0, u1, 13.0, 13.8, 0, 0.5, 'smooth').box(u0, u1, 13.8, 15.6, 0, 0.1, 'smooth');
  for (let i = 0; i < n; i++) { const c = u0 + (i + 0.5) * p; f.win(c, 0.5, p - 1.6, 3.7, '3x2 dark blue bare', 0.36, 'smooth').patch(c - p / 2 + 0.8, c + p / 2 - 0.8, 5.2, 13, 'smooth', 0.08).win(c, 5.6, p - 1.9, 3.1, '3x3 white blue bare', 0.14, 'smooth').win(c, 9.6, p - 1.9, 2.9, '3x3 white blue bare', 0.14, 'smooth').win(c, 14.0, p - 1.4, 1.2, '4x1 dark blue bare', 0.16, 'smooth'); }
  for (let i = 0; i <= n; i++) f.box(u0 + i * p - 0.8, u0 + i * p + 0.8, 5.2, 13, 0, 0.4, 'brick');
}
function tower(f, a, b) { // its corner tower
  const c = (a + b) / 2; f.box(a, b, 0, 5.2, 0, 0.8, 'smooth').box(a, b, 5.2, 24.6, 0, 0.6, 'brick').box(a - 0.2, b + 0.2, 13.6, 14.6, 0, 0.85, 'smooth').box(a - 0.2, b + 0.2, 17.4, 18, 0, 0.8, 'smooth').box(a - 0.2, b + 0.2, 24.3, 25, 0, 0.9, 'smooth');
  f.win(c, 0.4, 3.4, 3.4, '3x2 dark blue door', 0.86, 'smooth').box(c - 3, c + 3, 4.1, 4.4, 0, 2.6, 'iron').win(c, 6, 3.4, 3.4, '3x3 white blue bare', 0.66, 'brick').win(c, 9.8, 3.4, 3.2, '3x3 white blue bare', 0.66, 'brick').win(c, 19, 2.8, 4.4, '3x4 white blue surround', 0.66, 'brick');
}
