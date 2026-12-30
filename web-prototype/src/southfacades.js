// Fronts south and west of the old model's edge: the ARC, FAR, PAR and the newer Ikenberry halls. Same format and rules as
// facades.js: photos were only looked at (listed in data/facade_photos.json), sizes come from the scan and the map, and sides
// nobody photographed keep the building's material without windows. "@x,z" names a building that has no name on the map by
// the first corner of its outline.

import * as THREE from 'three';
import { glaze } from './morefacades.js';
import { whiteHall, HALL } from './foundfacades.js';

const block = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z); // y = bottom
/** A round-arched shell (barrel vault) of radius r standing on height y, from d0 to d1 in front of the wall. */
const vault = (f, u, y, r, t, d0, d1, look, n = 20) => {
  const P = []; for (let i = 0; i <= n; i++) P.push([u + r * Math.cos((Math.PI * i) / n), y + r * Math.sin((Math.PI * i) / n)]);
  for (let i = n; i >= 0; i--) P.push([u + (r - t) * Math.cos((Math.PI * i) / n), y + (r - t) * Math.sin((Math.PI * i) / n)]);
  return f.slab(P, d0, d1, look);
};
const halfDisc = (u, y, r, n = 16) => Array.from({ length: n + 1 }, (_, i) => [u + r * Math.cos((Math.PI * i) / n), y + r * Math.sin((Math.PI * i) / n)]);

// ---------- Activities and Recreation Center ----------
const arcFront = (f) => { // Peabody Drive: glass bay under a barrel vault on two concrete columns
  const P = 1.7, S = 10.7, R = 4.5; // terrace, foot of the front vault, its radius
  f.patch(-14.1, 14.1, 0, 2.6, 'smooth', 0.05).box(-14.1, 14.1, 8.7, 9.0, 0, 0.1, 'smooth').box(-14.1, 14.1, 10.2, 10.5, 0, 0.1, 'smooth');
  f.box(-8.6, 8.6, 4.5, 12.25, 0, 0.12, 'white').patch(-8.6, 8.6, P, 4.5, 'iron', 0.08); // white frame, recessed doors
  glaze(f, -8.2, 8.2, 5.9, 10.3, 9, '2x4 white blue bare', 'white', 0.16); glaze(f, -4.4, 4.4, 10.5, 12.2, 5, '2x1 white blue bare', 'white', 0.18);
  for (const u of [-1.7, 1.7]) f.win(u, P, 2.6, 2.5, '2x1 white door bare', 0.14, 'iron');
  f.slab(halfDisc(0, S, R - 0.25), -0.3, 0.1, 'glass'); // glass in the arch
  for (const a of [0.2, 0.35, 0.5, 0.65, 0.8]) { const c = Math.cos(Math.PI * a) * (R - 0.3), s = Math.sin(Math.PI * a) * (R - 0.3); f.box(c - 0.05, c + 0.05, S, S + s, 0.1, 0.2, 'white'); }
  for (const y of [1.5, 3]) { const w = Math.sqrt((R - 0.3) ** 2 - y * y); f.box(-w, w, S + y - 0.05, S + y + 0.05, 0.1, 0.2, 'white'); }
  vault(f, 0, S, R, 0.22, -4.2, 7.2, 'silver'); for (const d of [-0.1, 2.4, 4.7, 7.0]) vault(f, 0, S, R + 0.12, 0.45, d, d + 0.28, 'white');
  for (const s of [-1, 1]) {
    f.box(s * R - 0.2, s * R + 0.2, S - 0.35, S + 0.05, 0, 7.3, 'white').tube(s * 4.1, 5.6, P + 1.1, 9.3, 0.62, 0.58, 'concrete', 18).box(s * 4.1 - 1.1, s * 4.1 + 1.1, 0, P + 1.1, 4.5, 6.7, 'smooth'); // columns
    f.tube(s * 4.1, 5.6, 9.3, S - 0.3, 0.13, 0.13, 'white', 8).box(s * 4.1 - 0.08, s * 4.1 + 0.08, 9.5, 9.68, 0, 7.2, 'white');
    for (const d of [2.2, 4.4, 6.8]) f.box(s * 4.1 - 0.07, s * 4.1 + 0.07, 9.6, S - 0.2, d, d + 0.14, 'white');
    const a = s > 0 ? 6.2 : -13.8, b = a + 7.6, e = s > 0 ? b - 0.4 : a + 0.4; // flat canopies left and right
    f.box(a, b, 7.5, 8.2, 0, 4.6, 'white'); for (const d of [0.9, 4.2]) f.box(e - 0.12, e + 0.12, 3.6, 7.5, d - 0.12, d + 0.12, 'white').box(e - 0.5, e + 0.5, 0, 3.6, d - 0.45, d + 0.45, 'brick').box(e - 0.6, e + 0.6, 3.4, 3.7, d - 0.55, d + 0.55, 'smooth');
  }
  f.box(-8.6, 8.6, 0, P, 0, 4.4, 'concrete').steps(-3, 3, P, 4.4, 10, 'concrete'); // terrace and stairs with stone cheeks and rails
  for (const s of [-1, 1]) { f.box(s * 3.4 - 0.4, s * 3.4 + 0.4, 0, 1.2, 4.4, 8.4, 'smooth'); }
  for (const u of [-2.6, 0, 2.6]) for (let i = 0; i < 4; i++) f.box(u - 0.04, u + 0.04, 0.5 + P * (1 - i / 3) * 0.9, 1.35 + P * (1 - i / 3) * 0.9, 4.5 + i * 1.15, 4.58 + i * 1.15, 'white');
};
/** The covered walk along Peabody Drive: white roofs on brick piers, a small pavilion at each end. The vault itself belongs to the building. */
const arcWalk = (at, k) => {
  const roof = (x0, x1, z0, z1, y, t = 0.4) => k.add(block(x1 - x0, t, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2), 'white');
  const pier = (x, z, y) => { k.add(block(0.8, 1.9, 0.8, x, 0, z), 'brick'); k.add(block(1, 0.25, 1, x, 1.9, z), 'smooth'); k.add(block(0.2, y - 2.15, 0.2, x, 2.15, z), 'white'); };
  for (const [a, b] of [[-806.5, -766], [-736.5, -690.5]]) { roof(a, b, 673.6, 678.4, 3.6); const n = Math.round((b - a) / 6); for (let i = 0; i <= n; i++) for (const z of [674.4, 677.7]) pier(a + 0.8 + ((b - a - 1.6) * i) / n, z, 3.6); }
  for (const x of [-812, -684.8]) { roof(x - 5, x + 5, 671.2, 680, 4.7, 0.5); for (const p of [-3.9, 3.9]) for (const z of [672.4, 678.8]) pier(x + p, z, 4.7); }
};

// ---------- FAR: two 12-floor towers in green panels, with brick corners ----------
const farGrid = (f, n) => {
  const h = f.L / 2, T = f.eave(), p = f.L / n, F = 2.6; f.patch(-h, h, 0, T, 'fargreen', 0.05);
  for (let k = 0; k < 12; k++) f.row(0.55 + k * F + 0.95, 1.25, p - 0.75, p, '3x1 white bare', { n, d: 0.1, look: 'fargreen' });
  for (let i = 0; i <= n; i++) { const u = Math.max(-h + 0.15, Math.min(h - 0.15, -h + i * p)); f.box(u - 0.13, u + 0.13, 0, T, 0, 0.32, 'panel'); if (i < n) f.patch(u + p / 2 - 0.12, u + p / 2 + 0.12, T - 1.5, T - 0.35, 'panel', 0.09); }
  f.box(-h, h, T - 0.2, T + 0.1, 0, 0.35, 'panel');
};
const FAR = { wall: 'brick', faces: { 'N#0 S#0': (f) => farGrid(f, 11), 'E#0 W#0': (f) => farGrid(f, 4) } };
/** A low brick pavilion under a wide flat eave with a ribbed metal lantern on top. */
const lantern = (at, k, x, z, w, d, y, h) => {
  const f = at(x, z, 'N', w, y), hw = w / 2; f.slab([[-hw, y], [hw, y], [hw - 0.9, y + h], [-hw + 0.9, y + h]], -d / 2, d / 2, 'copper');
  for (let u = -hw + 1; u < hw - 0.8; u += 0.8) f.box(u - 0.04, u + 0.04, y, y + h + 0.03, -d / 2 - 0.05, d / 2 + 0.05, 'silver');
};
const farPorch = (f, from, to) => { // brick piers carry the roof; between them you walk or drive through
  const h = f.L / 2; f.open(); f.box(-h, h, 3.05, f.eave() - 0.3, -0.5, -0.1, 'cream').box(-h - 2.2, h + 2.2, f.eave() - 0.32, f.eave() + 0.06, -0.3, 2.2, 'greyp');
  for (const [a, b] of [[-h, from], [to, h]]) if (b - a > 0.2) f.box(a, b, 0.25, 3.05, -0.5, -0.05, 'brick').box(a - 0.05, b + 0.05, 0, 0.3, -0.55, 0.02, 'smooth');
};

// ---------- PAR: long four-storey blocks, dark green bands between white posts on a brick base ----------
const parGrid = (f) => {
  const h = f.L / 2, T = f.eave(), n = 14, p = f.L / n, F = (T - 1.35) / 4;
  f.patch(-h, h, 1.1, T, 'pargreen', 0.05); for (let k = 0; k < 4; k++) f.row(1.1 + k * F + 0.95, F - 1.05, p - 0.45, p, '3x2 white bare', { n, d: 0.1, look: 'pargreen' });
  for (let i = 0; i <= n; i++) { const u = Math.max(-h + 0.12, Math.min(h - 0.12, -h + i * p)); f.box(u - 0.09, u + 0.09, 1.1, T, 0, 0.3, 'panel'); }
  f.box(-h, h, T - 0.3, T + 0.08, 0, 0.35, 'panel');
};
const PAR = { wall: 'brick', faces: { 'N#0 S#0': parGrid, 'E#0 W#0': (f) => f.box(-f.L / 2, f.L / 2, f.eave() - 0.3, f.eave() + 0.08, 0, 0.3, 'panel') } };
const lobby = (f) => { const h = f.L / 2, T = f.eave(); f.patch(-h, h, 0, T, 'white', 0.05); glaze(f, -h + 0.15, h - 0.15, 0.3, T - 0.8, Math.max(1, Math.round(f.L / 1.6)), '1x3 white blue bare', 'white', 0.1); f.box(-h - 0.2, h + 0.2, T - 0.6, T + 0.1, 0, 0.45, 'white'); };

// ---------- Wassaja and Bousfield: brick over a stone ground floor, windows framed in stone, tall glass bays ----------
const W = '2x2 white blue surround';
const glassBay = (f, a, b, y0, y1, d = 0.9) => { f.box(a, b, y0, y1, -0.3, d, 'panel'); glaze(f, a + 0.15, b - 0.15, y0 + 0.25, y1 - 0.4, Math.max(2, Math.round((b - a) / 1.4)), '1x4 white blue bare', 'panel', d + 0.04); };
/** floors rows F apart; cols: middles of the windows; bays: glass bays [from, to]. */
const hall = (f, F, floors, cols, { bays = [], stoneTop = false, d = 0.05 } = {}) => {
  const h = f.L / 2, T = f.eave(); f.patch(-h, h, 0, F, 'smooth', d); if (stoneTop) f.patch(-h, h, F * (floors - 1), T, 'smooth', d); f.box(-h, h, F - 0.12, F + 0.12, 0, 0.14, 'smooth');
  const free = cols.filter((u) => !bays.some(([a, b]) => u > a - 1 && u < b + 1));
  for (let k = 0; k < floors; k++) for (const u of free) f.win(u, 0.95 + k * F, 1.55, 1.9, W, d + 0.03, k === 0 || (stoneTop && k === floors - 1) ? 'smooth' : undefined);
  for (const [a, b, y = 0] of bays) glassBay(f, a, b, y, T - 0.5);
};
const even = (f, p = 3.9) => f.spread(Math.max(1, Math.round((f.L - 0.8) / p)));
const wass = (f, o) => hall(f, 3.45, 4, even(f), o);
const bous = (f, o) => hall(f, 3.42, 6, even(f), { stoneTop: true, ...o });
const allGlass = (f) => { const h = f.L / 2; f.patch(-h, h, 0, f.eave(), 'panel', 0.04); glaze(f, -h + 0.1, h - 0.1, 0.3, f.eave() - 0.5, Math.max(1, Math.round(f.L / 1.4)), '1x4 white blue bare', 'panel', 0.08); };
const STONE = [0.6, 0.3, 'smooth'];

export const SOUTH = {
  'Activities and Recreation Center': { wall: 'brick', roof: [1, 1], cornice: [0.55, 0.22, 'white'], base: [1.7, 'smooth'], belts: [[6.6, 0.4]],
    lift: (x, y, z) => (x > -767 && x < -737 && z > 674 && z < 721 ? Math.min(y, 12.2) : y), faces: {
      'N#4': arcFront,
      'N#1 N#2': (f) => { const h = f.L / 2; f.row(5.2, 0.9, 2.2, 5.5, '2x1 white blue bare', { from: -h + 1, to: h - 1 }); }, // small windows under the stone band
    }, extra: (at) => { // the higher vault that carries on over the roof
      const f = at(-751, 677.3, 'N', 12, 12.2); vault(f, 0, 12.2, 5.9, 0.25, -41, -4, 'silver'); vault(f, 0, 12.2, 6.05, 0.5, -4.2, -3.8, 'white'); vault(f, 0, 12.2, 6.05, 0.5, -41.2, -40.8, 'white');
      for (const d of [-40.9, -4.2]) f.slab(halfDisc(0, 12.2, 5.7), d, d + 0.1, 'panel'); for (let d = -38; d < -5; d += 3) vault(f, 0, 12.2, 5.98, 0.1, d, d + 0.12, 'white', 14);
    } },
  '@-765,677': { height: 0.05, lift: () => 0.05, wall: 'concrete', faces: { 'N S E W NE NW SE SW': (f) => f.open(), 'N<9 S<9 E<9 W<9': (f) => f.open() }, extra: arcWalk },

  'Oglesby Hall': FAR, 'Trelease Hall': FAR,
  '@556,937': { wall: 'brick', cornice: [0.35, 1.5, 'greyp'], corniceFrom: 3.4, faces: {
    'N#4': (f) => farPorch(f, -4.6, 4.6), 'E#3 W#4': (f) => farPorch(f, -2.4, 2.4),
  }, extra: (at, k) => { lantern(at, k, 533.7, 907.8, 9.5, 4.6, 4.05, 1.5); k.add(block(16.4, 0.12, 10.2, 533.7, 0, 907.9), 'concrete'); lantern(at, k, 499, 968.3, 5, 5, 5.2, 1.3); lantern(at, k, 568.3, 967, 5, 5, 5.2, 1.3); } },

  'Carr Hall': PAR, 'Saunders Hall': PAR, 'Babcock Hall': PAR, 'Blaisdell Hall': PAR,
  '@554,799': { wall: 'brick', cornice: [0.5, 0.35, 'white'], faces: { 'S#0': lobby, 'S#3': (f) => { lobby(f); for (const u of [-1.6, 1.6]) f.win(u, 0.1, 2.4, 2.5, '2x1 white door bare', 0.14, 'white'); }, 'E#1 W#1 W#2': lobby } },

  'Wassaja Hall': { wall: 'brick', roof: [2, 2], cornice: STONE, same: 'north', faces: {
    'S#0': (f) => { // the courtyard: a glass stair tower, the entrance under a canopy on round columns
      const h = f.L / 2; hall(f, 3.45, 4, even(f), { bays: [[h - 5, h - 0.4, 3.6]] }); f.patch(-h + 0.4, h - 0.4, 0, 3.2, 'iron', 0.1); glaze(f, -h + 0.6, h - 0.6, 0.2, 3.0, 11, '1x2 white blue bare', 'iron', 0.14);
      f.box(-h, h + 5, 3.3, 3.95, 0, 4.2, 'smooth'); for (const u of f.spread(5)) f.tube(u, 3.5, 0, 3.3, 0.35, 0.35, 'smooth');
    },
    'E#0': (f) => { hall(f, 3.45, 4, even(f), { bays: [] }); f.box(-2.2, 2.2, 3.4, 13.6, 0, 0.4, 'smooth'); glaze(f, -1.3, 1.3, 4.2, 12.9, 2, '1x5 white blue bare', 'smooth', 0.44); },
    'S#1 E#1 E#2 E#6': (f) => wass(f), 'E#4': (f) => { const h = f.L / 2; wass(f, { bays: [[-h + 1, h - 5]] }); },
    'S#2 N#2': (f) => { const h = f.L / 2, u = f.nz > 0 ? -h + 2.6 : h - 2.6; f.patch(-h, h, 0, 3.45, 'smooth', 0.05); for (let k = 0; k < 4; k++) f.win(u, 0.95 + k * 3.45, 1.55, 1.9, W, 0.08, k ? undefined : 'smooth'); },
    'SE SW NE NW': allGlass, 'S<4 N<4': (f) => { if (Math.abs(f.x0 + 946) < 9) allGlass(f); },
  } },
  'Bousfield Hall': { wall: 'brick', roof: [2, 2], cornice: STONE, faces: {
    'N#0': (f) => { const h = f.L / 2; bous(f, { bays: [[-19, -14], [10, 15], [h - 5.5, h - 0.3]] }); f.box(18, h, 3.3, 3.7, 0, 3, 'white'); for (let u = 19; u < h; u += 4) f.tube(u, 2.7, 0, 3.3, 0.14, 0.14, 'white', 8); },
    'E#0': (f) => { const h = f.L / 2; bous(f, { bays: [[-h + 0.3, -h + 5], [7, 12]] }); f.patch(-h + 5, h - 1, 0.2, 3.2, 'iron', 0.07); glaze(f, -h + 5.2, h - 1.2, 0.3, 3.0, 22, '1x2 white blue bare', 'iron', 0.1); f.box(-h, h, 3.3, 3.7, 0, 3, 'white'); for (const u of f.spread(10)) f.tube(u, 2.7, 0, 3.3, 0.14, 0.14, 'white', 8); },
    'S#0': (f) => { const h = f.L / 2; bous(f, { bays: [[-25, -20], [1, 6], [27, 32]] }); f.box(-h - 1, -h + 14, 3.2, 3.6, 0, 3, 'white'); for (const u of [-h + 1, -h + 5, -h + 9, -h + 13]) f.tube(u, 2.7, 0, 3.2, 0.14, 0.14, 'white', 8); }, // Kirby Avenue
    'W#0': (f) => { const h = f.L / 2; bous(f); f.box(h - 14, h + 1, 3.2, 3.6, 0, 3, 'white'); for (const u of [h - 1, h - 5, h - 9, h - 13]) f.tube(u, 2.7, 0, 3.2, 0.14, 0.14, 'white', 8); },
    'S<5 W<5': allGlass,
  } },
  'Hopkins Hall': { ...HALL, faces: { 'N#0 S#0': (f) => whiteHall(f, 1.6), 'E#0 W#0': (f) => whiteHall(f, 0.3) } },
};
