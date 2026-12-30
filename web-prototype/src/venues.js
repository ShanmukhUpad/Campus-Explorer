// Sports venues, round barns, Research Park and the two city buildings at the old model's edge. Same format and rules as
// facades.js: photos were only looked at (data/facade_photos.json), sizes come from the scan, the map and the 2025 aerial
// photo; sides nobody photographed keep the building's material without windows.

import * as THREE from 'three';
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
const stadium = (at, k) => {
  for (const [x, z, L, y0, y1] of [[-837.3, 860.5, 32, 26, 39.3], [-843.6, 897.5, 26.6, 25.9, 35.2], [-837.2, 896, 18, 35.3, 47.3], [-836.7, 933, 31, 26, 39.3]]) pressRow(at(x, z, 'W', L, y1), y0, y1); // press box over the west stand
  for (const [xa, za, xb, zb] of [[-825.3, 836, -818.2, 877], [-818.2, 877, -818, 917], [-818, 917, -822.2, 958]]) { const L = Math.hypot(xb - xa, zb - za), y1 = 44, f = at((xa + xb) / 2, (za + zb) / 2, [(zb - za) / L, (xa - xb) / L], L, y1); f.box(-L / 2, L / 2, 27, y1, -0.6, 0, 'white'); for (const y of [28.6, 33.6, 38.8]) glaze(f, -L / 2 + 0.6, L / 2 - 0.6, y, y + 3.4, 16, '1x2 white blue bare', 'white', 0.06); }
  tower()(at(-671.5, 810.6, 'N', 18, 24));
  // the field as the aerial photo shows it: 120 yards by 53 1/3, a line every five yards, orange ends
  const x0 = -770.2, x1 = -721.4, z0 = 840.2, z1 = 949.9, yd = 0.9144; box(k, -777, -716, 0.05, 0.24, 960, 972, 'turf'); box(k, -783.5, -711.5, 0.05, 0.24, 829.5, 960, 'turf'); box(k, x0, x1, 0.2, 0.28, z0, z0 + 10 * yd, 'illini'); box(k, x0, x1, 0.2, 0.28, z1 - 10 * yd, z1, 'illini');
  for (let i = 0; i <= 20; i++) { const z = z0 + (10 + i * 5) * yd; box(k, x0, x1, 0.2, 0.31, z - 0.1, z + 0.1, 'white'); }
  for (const x of [x0, x1]) box(k, x - 0.9, x + 0.9, 0.2, 0.31, z0 - 1, z1 + 1, 'white'); for (const z of [z0, z1]) box(k, x0, x1, 0.2, 0.31, z - 0.9, z + 0.9, 'white');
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
    'W#0 E#0': colonnade, 'W#4 W#5 E#4 E#5': portal, 'W#1 W#2 E#1 E#2': tower(), 'N#2': tower(6.2), 'S#1': tower(-5), 'S#2': tower(-2),
  }, extra: stadium },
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
