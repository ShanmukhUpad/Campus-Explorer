// Fronts of the fraternity and sorority houses, small campus buildings, apartments and shops that stood plain until photos
// of them turned up. Most house photos are the university's own (Fraternity & Sorority Affairs). Same format and rules as
// facades.js: the photos were only looked at, sizes come from the scan and the map, and sides nobody photographed stay
// plain. Each building's source is in data/facade_photos.json.

import * as THREE from 'three';
import { glaze } from './morefacades.js';

const block = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z); // y = bottom
const drum = (r0, r1, h, x, y, z, n = 20) => new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, z); // r0 = radius at the foot
const span = (n, p, c = 0) => Array.from({ length: n }, (_, i) => c + (i - (n - 1) / 2) * p);
/** The same row of windows on several floors. */
const rows = (f, ys, h, w, p, words, o) => { for (const y of ys) f.row(y, h, w, p, words, o); return f; };
/** One window at each of the given spots. */
const wins = (f, us, y, w, h, words, d, look) => { for (const u of us) f.win(u, y, w, h, words, d, look); return f; };
/** Pointed wall in front of a roof end: brick or plaster with a thin edge. */
const peak = (f, u0, u1, y, h, look, edge = 'smooth', d = 0.3) => f.slab([[u0, y], [u1, y], [(u0 + u1) / 2, y + h]], -0.4, d, look).slab([[u0 - 0.25, y - 0.1], [u0 + 0.35, y - 0.1], [(u0 + u1) / 2, y + h - 0.35], [u1 - 0.35, y - 0.1], [u1 + 0.25, y - 0.1], [(u0 + u1) / 2, y + h + 0.35]], -0.4, d + 0.2, edge);

/** Boards or plaster on the whole wall from y up to the real roof edge. */
const skin = (f, y, look, d = 0.1, from = -f.L / 2, to = f.L / 2) => {
  for (const [u0, u1, y0, y1] of f.segs) { const a = Math.max(from, u0 - f.L / 2), b = Math.min(to, u1 - f.L / 2), t = (u) => y0 + ((y1 - y0) * (u + f.L / 2 - u0)) / (u1 - u0); if (b - a > 0.15 && Math.max(t(a), t(b)) > y + 0.2) f.slab([[a, y], [b, y], [b, Math.max(y, t(b))], [a, Math.max(y, t(a))]], 0, d, look); }
  return f;
};

// ---------- Fraternities and sororities ----------
const GREEK = {
  'Alpha Gamma Delta Fraternity House': { wall: 'concrete', roof: [1, 1], chimneys: 'concrete', faces: { // grey plaster, slate, a round turret in the corner
    'W#0': (f) => rows(f, [1.1, 4.1, 6.8], 1.4, 1.1, 2.7, '2x2 dark bare', { n: 4 }),
    'N#1': (f) => { wins(f, [-3, 1], 1.0, 1.1, 2.0, '2x3 dark round bare'); wins(f, [-3, 1], 4.3, 1.0, 1.4, '2x2 dark bare'); wins(f, [0], 7.6, 1.0, 1.4, '2x2 dark bare'); },
    'N#2': (f) => { rows(f, [1.1, 4.1], 1.4, 1.1, 2.7, '2x2 dark bare', { n: 3 }); f.dormers([-2, 1.6], 0.4, 1.0, 1.0, '2x2 dark bare', { look: 'concrete' }); },
    'W#1': (f) => rows(f, [1.1, 4.1], 1.4, 1.1, 2.9, '2x2 dark bare', { n: 2 }),
  }, extra: (at, k) => {
    k.add(drum(2.3, 2.3, 9.4, 703.6, 0, 466.4), 'concrete'); k.add(drum(2.65, 0.05, 4.2, 703.6, 9.4, 466.4), 'slate');
    for (const a of [-2.3, -1.6, -0.9]) { const n = [Math.sin(a), Math.cos(a) * -1], f = at(703.6 + n[0] * 2.24, 466.4 + n[1] * 2.24, n, 1.4, 9.4); f.win(0, 7.6, 0.8, 1.3, '2x2 dark bare', 0.06, 'concrete'); }
  } },
  'Alpha Epsilon Phi': { wall: 'brick', roof: [7, 1], base: [0.5, 'smooth'], faces: {
    'W#0': (f) => { // half-timbered bay, dormers, one gable whose roof sweeps down over the arched stone door
      f.win(-11.2, 1.0, 3.6, 2.2, '4x3 dark lintel').timber(-13.3, -9.1, 3.8, 9.7, 4).win(-11.2, 4.9, 3.5, 1.5, '4x2 dark bare', 0.15, 'cream').win(-11.2, 7.9, 3.5, 1.5, '4x2 dark bare', 0.15, 'cream');
      f.win(-5, 1.1, 3.0, 1.5, '4x2 dark lintel').win(-1.8, 1.4, 0.8, 1.1, '1x2 dark').win(-5.9, 4.7, 1.0, 1.4, '2x2 dark').win(-4.3, 4.7, 1.0, 1.4, '2x2 dark').win(-1.6, 4.7, 1.7, 1.4, '2x2 dark');
      f.dormers([-6.6, -4.0, -1.4], 0.7, 1.3, 1.2, '2x2 dark bare', { look: 'cream' });
      f.win(6.9, 0.9, 3.9, 2.3, '5x3 dark surround').door(2.1, 0.3, 1.5, 2.7, '2x3 dark round door', { side: 0.6, over: 0.6 });
      for (const u of [5.3, 8.5]) f.win(u, 4.9, 1.4, 1.4, '2x2 dark').box(u - 1, u + 1, 4.5, 4.62, 0, 0.6, 'iron').rail(u - 1, u + 1, 4.6, 0.55, 'iron', 0.7);
      f.slab([[5.6, 9.7], [5.6, 11.8], [8, 9.7]], 0, 0.12, 'brick').slab([[7.6, 9.75], [10.9, 6.9], [14.4, 6.9], [14.4, 9.75]], 0, 0.1, 'slate').slab([[-1.6, 4.6], [0.4, 6.4], [4.3, 11.9], [11, 6.6], [11, 7.1], [4.3, 12.6], [0.1, 6.8], [-1.6, 5.1]], 0, 0.45, 'slate'); // the outline of the gable
      f.win(4.4, 8.4, 1.4, 1.4, '2x2 dark').timber(10.9, 14.1, 3.6, 5.0, 3).win(12.5, 1.0, 2.6, 2.1, '3x3 dark lintel').win(12.5, 5.1, 2.6, 1.3, '3x2 dark', 0.09).box(11.1, 13.9, 7.2, 9.5, 0, 0.5, 'cream').win(12.5, 7.7, 2.3, 1.3, '3x2 dark bare', 0.55, 'cream');
    },
  } },
  'Alpha Delta Pi': { wall: 'orange', roof: [1, 1], base: [0.6, 'smooth'], chimneys: 'orange', faces: {
    'E#0': (f) => { // copper hood over the door, a copper balcony under a plaster gable beside it
      wins(f, [-7.8, -5.2], 1.1, 1.3, 1.9, '2x3 dark lintel'); wins(f, [-7.8, -5.2, -2.2], 4.9, 1.2, 1.5, '2x2 dark lintel'); f.dormers([-6.4, -2.6], 0.5, 1.2, 1.1, '2x2 dark bare', { look: 'orange' });
      f.door(1.2, 0.5, 1.5, 2.6, '2x3 dark round door', { over: 0.5 }).bow(-0.4, 2.8, 3.9, 4.15, 1.6, 'copper').bow(-0.1, 2.5, 4.15, 4.6, 1.2, 'copper').win(1.2, 5.2, 1.0, 1.4, '2x2 dark lintel');
      f.box(3.9, 7.9, 4.3, 4.55, 0, 1.3, 'copper').rail(3.9, 7.9, 4.5, 1.2, 'copper', 0.8).win(5.9, 1.0, 2.2, 2.2, '3x3 dark lintel').win(5.9, 4.7, 2.4, 2.1, '3x3 dark surround').win(5.9, 7.5, 1.8, 1.1, '3x2 dark bare');
      peak(f, 4.4, 7.4, 8.8, 1.9, 'cream', 'timber', 0.15);
    },
    'E#1': (f) => { rows(f, [1.1, 4.9], 1.7, 1.3, 2.9, '2x2 dark lintel', { n: 3 }); f.quoins('smooth').dormers([-2.5, 1.5], 0.3, 1.2, 1.0, '2x2 dark bare', { look: 'orange' }); },
    'S#0': (f) => { // the narrow end: a stone bay window with its own roof
      f.quoins('smooth', 0.9, 7).box(-1.9, 1.9, 0, 0.9, 0, 1.4, 'smooth').box(-1.9, 1.9, 0.9, 3.4, 0, 1.3, 'smooth').win(0, 1.0, 3.3, 2.1, '4x3 dark bare', 1.35, 'smooth').slab([[-2.2, 3.4], [2.2, 3.4], [0, 4.7]], 0, 1.6, 'greenslate'); wins(f, [-1.9, 1.9], 4.7, 1.1, 1.5, '2x2 dark lintel'); f.win(0, 8.3, 1.6, 1.3, '2x2 dark lintel');
    },
  } },
  'Delta Delta Delta': { wall: 'orange', roof: [5, 5], base: [0.5, 'smooth'], chimneys: 'orange', faces: {
    'S#2': (f) => rows(f, [1.2, 4.7], 1.6, 1.6, 2.6, '2x2 dark lintel', { n: 1 }).dormers([0], 0.3, 1.2, 1.1, '2x2 dark bare', { look: 'orange' }),
    'S#1': (f) => { // dark timbers upstairs, a stone bay with its own roof below
      f.timber(-3.6, 4.2, 6.4, 8.8, 9).win(-1.2, 6.9, 1.2, 1.5, '2x2 dark bare', 0.15, 'cream').win(1.6, 6.9, 1.2, 1.5, '2x2 dark bare', 0.15, 'cream'); wins(f, [-1.2, 1.6], 4.2, 1.5, 1.6, '2x2 dark lintel');
      f.box(-2.6, 2.6, 0, 3.0, 0, 1.4, 'smooth').win(0, 0.9, 4.4, 1.8, '5x2 dark bare', 1.45, 'smooth').slab([[-3, 3], [3, 3], [1.5, 3.9], [-1.5, 3.9]], 0, 1.7, 'shingle');
    },
    'S#0': (f) => { // plaster gable over a stone doorway, then the wooden porch
      f.open().fill(0, 8.2, 0, -4.45, -0.1).box(-4.4, -0.2, 0, 8.6, 0, 0.15, 'cream'); peak(f, -4.5, -0.1, 8.6, 2.7, 'cream', 'timber');
      f.box(-3.7, -0.9, 0, 3.8, 0, 0.35, 'smooth').win(-2.3, 0.3, 1.4, 2.5, '1x3 dark round door', 0.4, 'smooth').box(-3.6, -1, 4.2, 4.35, 0, 0.7, 'iron').rail(-3.6, -1, 4.3, 0.65, 'iron', 0.7).win(-2.3, 4.4, 1.9, 1.9, '3x3 dark bare', 0.2, 'cream').win(-2.3, 7.4, 1.2, 1.4, '2x2 dark bare', 0.36, 'cream');
      f.box(-0.1, 4.6, 2.7, 3.0, -0.3, 0.1, 'wood').box(-0.1, 4.6, 0, 0.35, -3.2, 0, 'smooth'); for (const u of [0.3, 2.3, 4.2]) f.box(u - 0.13, u + 0.13, 0.3, 3, -0.3, -0.05, 'wood');
    },
    'E#1': (f) => f.open(),
  }, extra: (at) => { const f = at(-329.3, 34.8, 'S', 9.8, 8.4); f.fill(0, 8.2).win(-1.4, 0.9, 2.2, 1.7, '3x2 dark bare').win(2.6, 0.9, 1.2, 1.7, '2x2 dark bare').win(-0.6, 5.2, 1.4, 1.5, '2x2 dark lintel').win(2.8, 5.2, 1.4, 1.5, '2x2 dark lintel'); } },
  'Delta Gamma': { wall: 'whitepanel', roof: [1, 1], chimneys: 'whitep', cornice: [0.35, 0.3, 'white'], faces: {
    'N#0': (f) => { // all white: six columns two floors high, dark shutters, six dormers
      const W = '2x3 white shutters'; for (const y of [0.8, 4.3]) { wins(f, [-12, -9.4, 8.6, 11.6], y, 1.2, 1.8, W); wins(f, [-5, -2.6, 2.6, 5], y, 1.2, 1.9, '2x3 white bare'); }
      f.door(0, 0.2, 1.4, 2.6, '2x3 dark door', { look: 'white' }).win(0, 4.3, 1.2, 1.9, '2x3 white bare').box(-6.9, 6.9, 0, 0.2, 0, 2.6, 'smooth').columns(span(6, 2.55), 0.2, 6.2, 0.27, 2.0).box(-6.9, 6.9, 6.2, 7.0, 0, 2.5, 'white').dormers(span(6, 4.3), 0.5, 1.1, 1.3, '2x3 white bare');
    },
    'N#1': (f) => { wins(f, [-0.6], 0.9, 1.2, 1.7, '2x3 white shutters'); wins(f, [-0.6], 4.3, 1.2, 1.7, '2x3 white shutters'); f.rail(-3, 3, 7.1, 0, 'white', 0.8); },
    'W#0': (f) => rows(f, [0.9, 4.3], 1.7, 1.2, 3.6, '2x3 white shutters', { n: 2 }).rail(-4, 4, 7.1, 0, 'white', 0.8),
  } },
  'Delta Zeta': { wall: 'concrete', roof: [2, 0], base: [0.5, 'smooth'], cornice: [0.45, 0.7, 'dark'], corniceFrom: 14, faces: {
    'N#0': (f) => { // a white porch of two floors, windows that look like arches on the ground and top floors
      for (const u of [-6.5, -4.2, 4.6, 6.6]) f.win(u, 1.0, 1.4, 1.9, '2x2 dark round bare').win(u, 4.9, 1.5, 1.6, '2x2 dark').win(u, 8.7, 1.5, 1.6, '2x2 dark').win(u, 12.5, 1.5, 1.8, '2x2 dark seg lintel').rail(u - 0.95, u + 0.95, 12.2, 0.35, 'dark', 0.75);
      wins(f, [-2.2, 0, 2.2], 8.8, 1.0, 1.4, '1x2 dark'); wins(f, [-1.4, 1.4], 12.6, 1.5, 1.5, '2x2 dark seg lintel');
      f.box(-3.4, 3.4, 0, 0.5, 0, 2.6, 'smooth').steps(-1.2, 1.2, 0.5, 2.6).columns([-3, -1.05, 1.05, 3], 0.5, 3.6, 0.2, 2.2).box(-3.5, 3.5, 3.6, 4.1, 0, 2.6, 'white').rail(-3.3, 3.3, 4.1, 2.35, 'dark', 0.9).columns([-3, -1.05, 1.05, 3], 4.1, 7.0, 0.2, 2.2).box(-3.5, 3.5, 7.0, 7.9, 0, 2.7, 'white').box(-3.7, 3.7, 7.9, 8.05, 0, 2.9, 'dark');
      wins(f, [-2, 0, 2], 0.5, 1.4, 2.5, '2x3 dark door'); wins(f, [-2, 0, 2], 4.2, 1.4, 2.3, '2x3 dark door');
    },
    'E#0': (f) => { rows(f, [4.9, 8.7], 1.6, 1.7, 3.3, '2x2 dark').row(1.0, 1.9, 1.4, 3.3, '2x2 dark round bare').row(12.5, 1.8, 1.7, 3.3, '2x2 dark seg lintel'); for (const u of [-14.5, 14.5]) f.rail(u - 1.1, u + 1.1, 12.2, 0.35, 'dark', 0.75); },
  } },
  'Sigma Delta Tau': { wall: 'orange', roof: [1, 1], chimneys: 'orange', faces: {
    'S#1': (f) => { // a steep gable with two bowed windows in stone frames
      for (const [y, h] of [[0.6, 2.3], [4.5, 2.4]]) { f.bow(-2.9, 1.7, y - 0.3, y, 0.6, 'smooth').bow(-2.7, 1.5, y, y + h, 0.45, 'glass').bow(-2.9, 1.7, y + h, y + h + 0.35, 0.6, 'smooth'); for (let i = 0; i <= 5; i++) { const u = -2.7 + i * 0.84, d = 0.5 * (1 - ((u + 0.6) / 2.4) ** 2); f.box(u - 0.09, u + 0.09, y, y + h, 0, d + 0.1, 'smooth'); } f.box(-2.6, 1.4, y + h * 0.55, y + h * 0.55 + 0.1, 0.2, 0.42, 'smooth'); }
      f.win(3.8, 4.8, 1.0, 1.6, '1x2 dark lintel').win(-4.3, 4.8, 0.9, 1.6, '1x2 dark lintel').win(-0.6, 8.5, 1.1, 1.4, '1x2 dark lintel').win(-0.6, 11.4, 0.6, 1.1, '1x1 dark round surround');
    },
    'E#0': (f) => { wins(f, [-8.6], 4.7, 1.2, 1.6, '1x2 dark lintel'); rows(f, [1.1, 4.7], 1.6, 1.6, 3.4, '2x2 dark lintel', { from: -4, to: 10 }); },
  } },
  'Phi Sigma Sigma': { wall: 'brick', roof: [1, 1], base: [0.4, 'smooth'], chimneys: 'brick', faces: {
    'W#0': (f) => { // tall white windows, a steep slate top floor with a row of white dormers
      const h = f.L / 2, us = span(9, 3.1, 0.4); f.box(-h + 2.6, h, 6.9, 9.7, 0, 0.12, 'steel').box(-h + 2.6, h, 6.4, 6.9, 0, 0.35, 'white');
      for (const u of us) { const door = u > -4 && u < 3; f.win(u, door ? 0.3 : 0.9, 1.2, door ? 2.6 : 2.1, door ? '1x2 wood door' : '2x4 white sill').win(u, 4.0, 1.2, 1.9, '2x4 white sill').box(u - 0.95, u + 0.95, 7.0, 9.2, 0, 0.5, 'white').win(u, 7.5, 1.1, 1.4, '2x2 white bare', 0.55, 'white'); }
      wins(f, [-h + 1.4], 0.9, 1.1, 2.1, '2x4 white sill'); wins(f, [-h + 1.4], 4.0, 1.1, 1.9, '2x4 white sill');
    },
    'W#1': (f) => rows(f, [0.9, 4.0], 1.9, 1.2, 3.1, '2x4 white sill', { n: 3 }),
    'N#0': (f) => rows(f, [0.9, 4.0], 1.9, 1.2, 5.4, '2x4 white sill', { n: 2 }),
  } },
  'Alpha Epsilon Pi': { wall: 'limestone', roof: [1, 5], faces: {
    'S#0': (f) => { // pale stone below, red boards with olive shutters above; the low middle carries a balustrade
      for (const [a, b, n] of [[-17.6, -2.4, 4], [7.9, 17.6, 3]]) { skin(f, 4.2, 'clay', 0.12, a, b); f.box(a - 0.1, b + 0.1, 4.0, 4.3, 0, 0.25, 'smooth').box(a, a + 0.35, 4.3, 8.8, 0, 0.18, 'buff').box(b - 0.35, b, 4.3, 8.8, 0, 0.18, 'buff'); const us = span(n, 3.3, (a + b) / 2); for (const y of [4.9, 7.2]) wins(f, us, y, 1.1, 1.4, '2x2 white shutters', 0.18, 'clay'); wins(f, a < 0 ? us.slice(0, -1) : us.slice(1), 1.1, 1.2, 1.7, '2x2 white lintel'); f.win(a < 0 ? us.at(-1) : us[0], 0.2, 1.1, 2.3, '1x2 red door'); }
      f.box(-2.4, 7.9, 3.7, 4.1, 0, 0.5, 'smooth').rail(-2.4, 7.9, 4.1, 0.2, 'smooth', 1.0).box(0.9, 4.5, 0, 3.7, 0, 0.45, 'smooth').win(2.7, 0.2, 2.0, 2.6, '2x2 red door', 0.5, 'smooth'); wins(f, [-0.6, 6], 0.9, 1.9, 1.8, '3x2 white lintel');
    },
    'E#0 W#0': (f) => { const h = f.L / 2; skin(f, 4.2, 'clay', 0.12).box(-h, h, 4.0, 4.3, 0, 0.25, 'smooth'); },
  }, extra: (at) => { const f = at(-885.7, 73.3, 'S', 10.4, 9.9); f.fill(3.9, 9.8).box(-5.2, 5.2, 4.1, 9.9, 0, 0.1, 'clay'); for (const [x, d] of [[-890.8, 'E'], [-880.6, 'W']]) at(x, 76, d, 5.8, 9).box(-2.9, 2.9, 4.2, 9, 0, 0.12, 'clay'); f.box(-1.2, 1.2, 4.1, 7.2, 0, 0.35, 'buff').win(0, 4.3, 1.6, 2.2, '2x3 white round door', 0.4, 'buff'); wins(f, [-3.6, 0, 3.6], 7.6, 1.1, 1.4, '2x2 white shutters', 0.16, 'clay'); wins(f, [-3.6, 3.6], 4.9, 1.1, 1.5, '2x2 white shutters', 0.16, 'clay'); } },
  'Beta Sigma Psi Fraternity House': { wall: 'orange', roof: [5, 5], chimneys: 'orange', cornice: [0.3, 0.7, 'wood'], corniceFrom: 6.5, faces: {
    'S#0': (f) => { for (const u of [-3.1, 0, 3.1]) f.win(u, u ? 0.9 : 0.3, 2.2, u ? 2.6 : 3.2, '1x1 dark round bare'); f.box(-5.2, 5.2, 4.2, 4.4, 0, 0.9, 'tile'); wins(f, [-7, 7], 1.1, 1.1, 1.8, '2x3 dark round bare'); f.box(-0.9, 0.9, 0, 0.3, 0, 1.2, 'smooth'); },
    'S#1': (f) => { wins(f, [-1.7], 0.7, 1.6, 2.8, '2x4 dark round bare'); wins(f, [1.4, 2.4], 1.4, 0.7, 1.7, '1x2 dark round bare'); f.win(-1.2, 5.0, 2.6, 1.5, '3x2 dark sill'); },
    'W#0': (f) => { wins(f, [-3.6, 1.6], 0.7, 1.3, 2.7, '2x4 dark round bare'); wins(f, [-3.8, -1, 2.4], 5.0, 1.0, 1.4, '2x2 dark sill'); },
    'W#1': (f) => f.win(0, 0.7, 1.4, 2.8, '2x4 dark round bare'),
  }, extra: (at, k) => {
    const f = at(925.4, 384.3, 'S', 16, 8.4); f.fill(4.4, 8.2); wins(f, [-5.4, -1.8, 1.8, 5.4], 5.6, 1.2, 1.4, '2x2 dark sill');
    k.add(block(3.6, 3.4, 3.6, 913.2, 7.6, 381.2), 'orange'); k.add(drum(3.3, 0.05, 1.3, 0, 0, 0, 4).rotateY(Math.PI / 4).translate(913.2, 11.0, 381.2), 'shingle'); // the little lookout tower
    for (const [d, x, z] of [['S', 913.2, 383], ['W', 911.4, 381.2]]) wins(at(x, z, d, 3.6, 11), [-0.75, 0.75], 9.0, 0.95, 1.4, '1x1 dark round bare', 0.06, 'orange');
  } },
  'Alpha Sigma Phi': { wall: 'brick', roof: [2, 2], base: [0.6, 'smooth'], cornice: [0.6, 0.35, 'smooth'], corniceFrom: 9, faces: {
    'N#0': (f) => { // four flat stone columns under a pediment
      const q = [-11.3, -8.6, -5.8, 5.8, 8.6, 11.3], c = [-2.85, 0, 2.85]; for (const y of [4.3, 7.6]) wins(f, [...q, ...c], y, 1.6, 1.7, '3x3 white blue sill');
      for (const u of [-10, 10]) f.win(u, 0.9, 2.1, 2.5, '3x4 white round surround').win(u + (u < 0 ? 2.6 : -2.6), 0.9, 2.1, 2.5, '3x4 white round surround'); wins(f, [-2.85, 2.85], 1.1, 1.6, 1.9, '3x3 white blue sill');
      f.door(0, 0.4, 1.4, 2.6, '2x3 wood round door', { side: 0.4 }); for (const u of [-4.2, -1.45, 1.45, 4.2]) f.box(u - 0.42, u + 0.42, 0.3, 10.2, 0, 0.3, 'smooth').box(u - 0.55, u + 0.55, 9.8, 10.3, 0, 0.42, 'smooth');
      f.gable(-4.9, 4.9, 11.0, 2.7, -3, 0.3, 'brick', 'white').win(0, 11.5, 0.8, 0.8, '1x1 white round surround', 0.34, 'brick').box(-13.4, 13.4, 0, 0.7, 3.4, 3.9, 'brick').rail(-13.3, -1.4, 0.6, 3.6, 'brick', 0.7).rail(1.4, 13.3, 0.6, 3.6, 'brick', 0.7);
    },
    'W#0 E#0': (f) => rows(f, [1.1, 4.3, 7.6], 1.7, 1.5, 4.2, '3x3 white blue sill', { n: 3 }),
  } },
  'Alpha Tau Omega': { wall: 'brick', roof: [1, 1], base: [0.4, 'smooth'], chimneys: 'brick', faces: {
    'N#0': (f) => { // white portico in the middle, a white rail and dormers along the roof, lower wings
      f.box(-10.4, 10.4, 7.4, 8.1, 0, 0.45, 'white').rail(-10.3, 10.3, 8.1, 0.2, 'white', 0.8); for (const u of [-8.6, -5.4, 5.4, 8.6]) f.win(u, 0.7, 1.7, 2.4, '3x4 white lintel').win(u, 4.6, 1.5, 1.6, '3x3 white sill');
      for (const s of [-1, 1]) f.box(s * 12.8 - 2.3, s * 12.8 + 2.3, 4.4, 6.4, 0, 0.12, 'white').groups([s * 12.8], 2, 4.7, 1.4, 1.2, 1.9, '3x3 white bare', { d: 0.18, look: 'white' }).win(s * 12.8, 0.6, 1.7, 2.6, '3x4 white surround');
      f.box(-2.9, 2.9, 0, 0.4, 0, 2.2, 'smooth').steps(-1.6, 1.6, 0.4, 2.2).columns([-2.4, -1.5, 1.5, 2.4], 0.4, 7.2, 0.3, 1.5).box(-2.9, 2.9, 7.2, 8.1, 0, 2.0, 'white').win(0, 0.4, 1.7, 3.0, '3x4 white seg door surround').win(0, 4.6, 1.5, 1.7, '3x3 white sill').rail(-1.4, 1.4, 4.3, 0.5, 'white', 0.7);
      f.dormers(span(5, 3.9), 1.1, 1.1, 1.2, '2x3 white round', { shape: 'curve' });
    },
    'E#2 W#2': (f) => rows(f, [0.7, 4.6], 1.9, 1.3, 2.7, '3x3 white lintel', { n: 2 }),
    'E#0 W#1': (f) => rows(f, [0.9, 4.6], 1.6, 1.2, 3.2, '2x3 white sill', { n: 3 }),
  } },
  'Phi Gamma Delta': { wall: 'brick', roof: [1, 1], faces: {
    'E#0': (f) => { for (const y of [0.7, 3.4]) f.groups(span(4, 4.4, -1.6), 2, y, 1.6, 1.5, 1.6, '1x2 dark bare'); },
    'N#2': (f) => f.box(-0.05, 0.05, 0.1, 0.2, 0, 0.05, 'dark').win(-4.6, 0.2, 1.1, 2.2, '1x2 dark door'),
    'N#0': (f) => f.row(0.8, 1.3, 1.6, 3.6, '2x1 dark sill', { n: 4 }),
  } },
  'Phi Sigma Kappa Fraternity': { wall: 'terra', roof: [5, 5], base: [0.4, 'smooth'], faces: {
    'W#2': (f) => { // stone-framed windows; the left gable has a stone bay under a green copper roof
      const S = '2x3 dark surround'; f.quoins('smooth').box(-2, 2, 0, 2.9, 0, 1.2, 'smooth').win(0, 0.9, 3.4, 1.7, '4x3 dark bare', 1.25, 'smooth').slab([[-2.3, 2.9], [2.3, 2.9], [0.9, 3.8], [-0.9, 3.8]], 0, 1.5, 'copper').win(0, 4.6, 1.5, 1.5, S).win(0, 8.0, 1.3, 1.4, S);
    },
    'W#1': (f) => { wins(f, [-2.6, 0, 2.6], 0.4, 1.7, 2.5, '3x4 dark surround'); wins(f, [-2.6, 0, 2.6], 4.4, 1.4, 1.5, '2x2 dark surround'); f.box(-4, 4, 6.6, 6.9, 0, 0.5, 'copper').dormers([-2.6, 0, 2.6], 0.6, 1.1, 1.1, '2x2 dark bare', { look: 'steel' }); },
    'W#0': (f) => { f.quoins('smooth').win(2.8, 0.8, 2.6, 2.0, '4x3 dark surround').win(2.8, 4.4, 1.9, 1.5, '3x2 dark surround').win(2.8, 7.9, 1.0, 1.3, '2x2 dark surround'); },
  }, extra: (at, k) => { // the round stair turret with its battlements
    const x = -819.2, z = 143.6, r = 1.9; k.add(drum(r, r, 11.4, x, 0, z), 'terra'); k.add(drum(r + 0.2, r + 0.2, 0.3, x, 10.4, z), 'smooth'); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; k.add(new THREE.BoxGeometry(0.8, 0.7, 0.35).rotateY(-a).translate(x + r * Math.sin(a), 11.7, z - r * Math.cos(a)), 'terra'); }
    const f = at(x - r, z, 'W', 2.4, 11.5); f.win(0, 0.3, 1.2, 2.3, '1x3 wood round door', 0.08, 'smooth').win(0, 5.4, 0.8, 1.4, '2x3 dark surround', 0.08, 'smooth').win(0, 8.4, 0.8, 1.3, '2x3 dark surround', 0.08, 'smooth');
  } },
  'Phi Kappa Psi': { wall: 'brick', roof: [1, 1], base: [0.4, 'smooth'], chimneys: 'brick', faces: {
    'E#0': (f) => { // black timbers on white above red brick
      f.timber(-7.7, 7.7, 4.0, 8.6, 15, 'white', 'dark').belt(3.8, 0.25, 0.3, 'dark'); wins(f, [-3.4, 3], 1.1, 2.8, 2.1, '4x4 white sill'); wins(f, [-6.4, 0, 6.2], 1.5, 1.1, 1.4, '2x2 white sill'); wins(f, [-3.4, 3], 5.0, 2.6, 1.8, '4x3 white bare', 0.16, 'white');
      skin(f, 8.5, 'white', 0.08); peak(f, -7.8, 0.4, 9.8, 3.3, 'white', 'dark', 0.12); for (const u of [-5.2, -3.7, -2.2]) f.box(u - 0.1, u + 0.1, 9.8, 11.2, 0.1, 0.18, 'dark');
    },
    'E#1': (f) => { f.timber(-4.2, -0.6, 4.0, 8.4, 3, 'white', 'dark').win(-2.4, 5.2, 1.9, 1.7, '3x3 white bare', 0.16, 'white').win(-2.4, 1.1, 2.2, 2.0, '3x4 white sill').box(1.0, 4.2, 0, 4.0, 0, 0.6, 'smooth').win(2.6, 0.3, 1.7, 2.8, '2x3 dark round door', 0.66, 'smooth').box(0.9, 4.3, 4.0, 4.7, 0, 0.7, 'smooth').win(2.6, 5.4, 2.2, 1.8, '3x3 white blue surround'); },
    'E#2': (f) => f.win(0, 1.1, 2.4, 2.0, '4x4 white sill').win(0, 5.4, 2.2, 1.8, '3x3 white blue surround'),
    'E#3': (f) => { f.timber(-2.6, 2.6, 4.0, 9.4, 5, 'white', 'dark').win(0, 1.1, 2.6, 2.1, '4x4 white sill').win(0, 5.0, 2.4, 1.8, '4x3 white bare', 0.16, 'white').win(0, 8.0, 1.2, 1.1, '2x2 white bare', 0.16, 'white'); peak(f, -2.8, 2.8, 9.4, 2.6, 'white', 'dark'); },
    'S#0': (f) => { f.timber(-10.2, 10.2, 4.0, 8.4, 20, 'white', 'dark'); wins(f, [-5, 4], 1.0, 1.7, 2.6, '2x4 white round surround'); },
  } },
  'Pi Kappa Alpha': { wall: 'brick', roof: [5, 5], base: [0.5, 'smooth'], faces: {
    'S#0': (f) => pika(f, -5.4),
    'S#1': (f) => pika(f, 2.0),
    'E#0 E#1 W#0 W#1': (f) => { for (const y of [0.9, 4.7, 8.5, 12.2]) wins(f, [-2.6, 2.6], y, 1.3, 1.9, '2x2 white lintel'); if (f.eave() > 12) f.patch(-1, 1, 0.6, Math.min(15, f.eave() - 0.3), 'cream', 0.07); },
    'E#2 W#2': (f) => { const h = f.L / 2, t = f.eave() - 0.2; f.patch(-h, h, 0.5, t, 'cream', 0.06); for (const y of [4.7, 8.5]) f.win(0, y, 1.1, 1.8, '1x2 white bare', 0.1, 'cream'); },
  }, extra: (at, k) => { // the big stone entrance with a diamond on top, standing in front of the gap between the gables
    const f = at(-943.2, 80.2, 'S', 12, 10); k.add(block(11, 0.5, 5, -943.2, 0, 79.6), 'smooth'); k.add(block(11, 0.6, 5, -943.2, 4.3, 78.2), 'smooth'); k.add(block(11, 2.6, 3.2, -943.2, 4.9, 77.4), 'smooth');
    f.columns([-4.6, -3.0, 3.0, 4.6], 0.5, 4.3, 0.5, -0.1, 'smooth').steps(-3.6, 3.6, 0.5, 1.9); const g = at(-943.2, 79.05, 'S', 12, 10); g.row(5.4, 1.5, 1.2, 1.6, '2x2 dark blue bare', { n: 6, d: 0.06, look: 'smooth' }).slab([[-2.3, 7.5], [2.3, 7.5], [2.3, 8.4], [0, 10.6], [-2.3, 8.4]], -0.8, 0.1, 'smooth').slab([[0, 7.3], [1.1, 8.7], [0, 10.1], [-1.1, 8.7]], 0.1, 0.22, 'cream');
    const d = at(-943.2, 76.4, 'S', 6, 5); d.fill(0.4, 4.4).win(0, 0.5, 3.0, 3.2, '4x3 wood seg door', 0.06, 'smooth');
  } },
  'Phi Kappa Tau': { wall: 'sandstone', roof: [1, 1], faces: {
    'S#0 W#0': (f) => { const us = span(4, 3.2); wins(f, us, 0.6, 1.4, 2.5, '3x4 white round bare'); wins(f, us, 4.7, 1.3, 1.6, '3x3 white sill'); f.dormers(span(3, 3.6), 0.5, 1.1, 1.3, '2x3 white bare', { look: 'wood', shape: 'curve' }); },
    'SW': (f) => { // the middle: a curb-roofed gable over the red door
      f.box(-2.9, 2.9, 0, 9.6, 0, 0.5, 'sandstone').slab([[-2.9, 9.4], [2.9, 9.4], [2.2, 11.6], [0, 12.9], [-2.2, 11.6]], -3, 0.5, 'sandstone').slab([[-3.2, 9.3], [-2.8, 9.3], [-2.1, 11.4], [0, 12.6], [2.1, 11.4], [2.8, 9.3], [3.2, 9.3], [2.45, 11.8], [0, 13.2], [-2.45, 11.8]], -3, 0.7, 'wood');
      f.box(-1.8, 1.8, 0, 3.7, 0, 0.8, 'smooth').win(0, 0.4, 1.6, 2.5, '2x3 red door', 0.85, 'smooth').win(0, 4.6, 2.3, 1.7, '4x3 white surround', 0.55, 'sandstone').win(0, 8.3, 2.1, 1.5, '4x3 white sill', 0.55, 'sandstone').box(-2.6, 2.6, 0, 0.4, 0, 2.2, 'smooth').steps(-2, 2, 0.4, 2.2);
    },
  } },
  "Sammy's Fraternity": { wall: 'terra', roof: [5, 5], base: [0.5, 'smooth'], faces: {
    'N#0': (f) => { // half-timbered bay on the left, a white arched doorway
      f.timber(-5.9, -1.5, 4.2, 7.0, 5).win(-3.7, 4.7, 3.2, 1.6, '4x2 dark bare', 0.15, 'cream').win(-3.7, 8.2, 1.3, 1.2, '2x2 dark'); wins(f, [-4.8, -2.6], 1.2, 1.3, 1.9, '1x2 dark sill'); f.win(0, 0.7, 1.5, 1.7, '3x3 dark sill').win(0.4, 4.9, 1.6, 1.8, '3x3 dark sill');
      f.arcade(1.5, 5.0, 0, 4.6, [[3.25, 1.5, 3.1]], 0, 0.4, 'white').win(3.25, 0.4, 1.5, 2.7, '1x3 wood round door', 0.1).win(3.25, 5.4, 1.2, 1.5, '2x3 white surround').steps(2.2, 4.3, 0.4, 0.4);
    },
    'N#1': (f) => f.win(0, 0.9, 2.3, 1.9, '4x3 dark sill').win(0, 4.9, 1.9, 1.7, '3x3 dark sill'),
  } },
  'Sigma Chi': { wall: 'terra', roof: [1, 1], chimneys: 'brick', faces: {
    'E#0': (f) => { // brown brick below, plaster with dark timbers above, a porch in the middle
      const h = f.L / 2; skin(f, 3.3, 'cream').box(-h, h, 3.1, 3.35, 0, 0.25, 'timber'); f.win(-14, 1.0, 3.6, 1.6, '4x1 dark sill').win(-14, 4.1, 2.4, 1.5, '3x2 dark bare', 0.16, 'cream'); wins(f, [-6.6, -3], 4.1, 1.7, 1.8, '2x2 dark bare', 0.16, 'cream');
      f.box(-8.2, -0.4, 2.6, 2.9, 0, 2.8, 'timber').slab([[-8.4, 2.9], [-0.2, 2.9], [-4.3, 4.3]], 0, 2.9, 'slate').win(-4.3, 0.2, 1.6, 2.2, '2x2 dark door'); for (const u of [-7.7, -5.6, -3, -0.9]) f.box(u - 0.3, u + 0.3, 0, 2.6, 2.1, 2.7, 'terra');
      f.timber(5, 18, 3.3, 6.5, 13); wins(f, [8, 13], 4.1, 1.6, 1.6, '2x2 dark bare', 0.16, 'cream'); wins(f, [2.4, 7.4, 12.6], 1.0, 2.4, 1.5, '3x1 dark sill'); f.dormers([-6.6, -2.6, 8], 0.6, 1.2, 1.1, '2x2 dark bare', { look: 'cream' });
    },
    'W#0': (f) => { const h = f.L / 2; skin(f, 3.3, 'cream').box(-h, h, 3.1, 3.35, 0, 0.25, 'timber'); },
    'S#0 W#1 E#1': (f) => f.open(),
    'S#1 S#2': (f) => skin(f, 3.3, 'cream'),
  }, extra: (at, k) => { // the south end: a timbered gable above a deep porch
    const f = at(-447.7, -205.8, 'S', 16.8, 8); f.fill(0, 7.6).box(-8.4, 8.4, 3.3, 7.4, 0, 0.1, 'cream'); f.timber(-4.6, 4.6, 5.9, 7.4, 9); peak(f, -4.8, 4.8, 7.4, 3.8, 'cream', 'timber'); f.win(0, 4.2, 3.6, 1.6, '4x2 dark bare', 0.16, 'cream').win(0, 8.2, 1.9, 1.3, '3x2 dark bare', 0.36, 'cream'); wins(f, [-3, 3], 0.9, 2.4, 1.6, '3x2 dark bare');
    k.add(block(9.4, 0.3, 5.2, -448, 3.4, -203.6), 'timber'); k.add(block(9.4, 0.4, 5.2, -448, 0, -203.6), 'terra'); for (const u of [-4.2, -1.5, 1.5, 4.2]) k.add(block(0.7, 3.1, 0.7, -448 + u, 0.3, -201.5), 'terra');
  } },
  'Sigma Nu Fraternity': { wall: 'brick', roof: [1, 1], base: [0.5, 'smooth'], chimneys: 'brick', cornice: [0.9, 0.35, 'white'], corniceFrom: 7.5, faces: {
    'N#0': (f) => { // seven even bays with a white doorway
      const us = span(7, 3.65); for (const u of us) { if (u) f.win(u, 1.0, 1.3, 1.9, '3x4 white seg key'); f.win(u, 4.6, 1.2, 1.5, '3x4 white key'); } f.belt(3.9, 0.25, 0.08, 'brick').door(0, 0.4, 1.4, 2.7, '2x3 dark door', { look: 'white', hood: 'gable', side: 0.45 }).dormers(span(5, 3.65), 0.5, 1.0, 1.3, '3x3 white round', { shape: 'curve' });
    },
    'W#0 E#0': (f) => rows(f, [1.0, 4.6], 1.6, 1.1, 5.2, '3x4 white key', { n: 2 }).row(8.7, 1.4, 1.0, 4.2, '3x3 white key', { n: 2 }),
  }, extra: (at, k) => { for (const x of [455.1, 480.7]) for (const z of [792.4, 797]) { k.add(block(1.3, 4.6, 2.2, x, 12, z), 'brick'); k.add(block(1.6, 0.3, 2.5, x, 16.3, z), 'smooth'); } } }, // paired chimneys on both end walls; the scan has them on the west end
  'Sigma Phi Delta Fraternity': { wall: 'brick', roof: [1, 1], base: [0.4, 'smooth'], faces: {
    'S#0': (f) => { // two brick gables, timbers and a dormer between them, a yellow door in a stone frame
      f.box(-11, -3.3, 0, 8.7, 0, 0.3, 'brick').box(5.5, 11, 0, 8.7, 0, 0.3, 'brick'); peak(f, -11, -3.3, 8.7, 3.9, 'brick'); peak(f, 5.5, 11, 8.7, 3.4, 'brick');
      f.win(-7.1, 0.5, 3.6, 2.7, '5x4 white surround', 0.36, 'brick').win(-7.1, 4.6, 2.2, 1.5, '3x2 white sill', 0.36, 'brick').win(-7.1, 8.4, 1.4, 1.5, '2x2 white sill', 0.36, 'brick').win(8.3, 1.1, 2.0, 1.4, '3x2 white sill', 0.36, 'brick').win(8.3, 4.6, 1.9, 1.5, '3x2 white sill', 0.36, 'brick').win(8.3, 8.3, 1.2, 1.4, '2x2 white sill', 0.36, 'brick');
      f.win(-0.7, 0.5, 3.4, 2.7, '5x4 white surround').timber(-3.2, 5.4, 4.3, 6.8, 9).win(0.9, 4.8, 3.9, 1.5, '4x2 white bare', 0.15, 'cream').arcade(2.9, 5.4, 0, 4.0, [[4.2, 1.4, 3.0]], 0, 0.5, 'smooth').win(4.2, 0.4, 1.4, 2.6, '1x3 wood round door', 0.1).box(3.3, 5.1, 0, 0.4, 0, 1.4, 'smooth');
      f.dormers([1], 0.8, 2.4, 1.4, '4x2 white bare', { look: 'timber', back: 1.6 });
    },
  } },
  'Triangle Fraternity': { wall: 'orange', roof: [2, 2], cornice: [0.4, 0.4, 'white'], corniceFrom: 9, faces: {
    'S#1': (f) => triangle(f, -3.3, 3.3),
    'S#0': (f) => { triangle(f, -f.L / 2, -1.6); const h = f.L / 2; glaze(f, -1.4, h - 0.2, 0.2, 2.3, 6, '1x2 dark blue bare', 'iron', 0.1); f.box(-1.6, h + 0.3, 2.3, 2.9, 0, 0.8, 'white'); },
    'E#0': (f) => { const h = f.L / 2; glaze(f, -h + 0.2, h - 8, 0.2, 2.3, 10, '1x2 dark blue bare', 'iron', 0.1); f.box(-h - 0.3, h, 2.3, 2.9, 0, 0.8, 'white'); },
  } },
  'Zeta Beta Tau': { wall: 'brick', roof: [1, 1], base: [0.4, 'smooth'], faces: {
    'E#0 E#1': (f) => { zbt(f); wins(f, [-3.8, 3.8], 0.9, 1.3, 2.2, '2x3 white round key'); wins(f, [-3.8, 3.8], 4.2, 1.3, 2.0, '2x3 white round key'); wins(f, [-3.8, 0, 3.8], 7.7, 1.2, 1.5, '2x2 white bare', 0.16, 'white'); },
    'E#2': (f) => { zbt(f); f.box(-3.9, 3.9, 0, 0.4, 0, 2.6, 'smooth').columns([-3.4, -1.3, 1.3, 3.4], 0.4, 3.2, 0.2, 2.2).box(-3.9, 3.9, 3.2, 3.8, 0, 2.6, 'white').win(0, 0.4, 1.5, 2.4, '2x3 red door surround').win(-2.7, 0.9, 1.0, 1.7, '2x3 white sill').win(2.7, 0.9, 1.0, 1.7, '2x3 white sill'); wins(f, [-2.4, 2.4], 4.4, 1.2, 1.7, '2x3 white sill'); wins(f, [-2.4, 2.4], 7.7, 1.2, 1.4, '2x2 white bare', 0.16, 'white'); },
    'S#0': (f) => { zbt(f); const us = span(7, 3.5); wins(f, us, 0.9, 1.2, 1.9, '2x3 white round key'); wins(f, us, 4.2, 1.2, 1.9, '2x3 white round key'); wins(f, us, 7.7, 1.2, 1.5, '2x2 white bare', 0.16, 'white'); f.dormers(span(4, 5.2), 0.4, 1.2, 1.2, '2x2 white bare'); },
    'N S E W': zbt,
  } },
  'Acacia': { wall: 'stucco', roof: [5, 5], faces: {
    'S#0': (f) => { // one big timbered gable almost down to the ground
      const h = f.L / 2, y = (u) => 2.3 + (1 - Math.abs(u) / h) * 7.2; f.box(-h, h, 2.3, 2.6, 0, 0.12, 'dark'); for (const u of span(7, 1.6)) f.box(u - 0.11, u + 0.11, 2.4, y(u), 0, 0.12, 'dark'); f.box(-h * 0.56, h * 0.56, 5.4, 5.6, 0, 0.14, 'dark');
      for (const s of [-1, 1]) f.slab([[s * (h + 0.3), 1.9], [s * (h - 0.35), 1.9], [0, 9.1], [0, 9.9]].sort(() => 0), -0.2, 0.35, 'dark'); wins(f, [-0.8, 0.8], 6.0, 1.1, 1.4, '1x2 dark bare');
    },
  } },
  'Delta Tau Delta': { wall: 'brick', roof: [1, 1], base: [0.4, 'smooth'], chimneys: 'brick', faces: {
    'N#0': (f) => { // the full-height porch: the map's outline is its edge
      const h = f.L / 2; f.open().box(-h, h, 0, 0.4, -3.6, 0.1, 'smooth').steps(-2.6, 2.6, 0.4, 0.1).columns([-9.8, -6, -2.3, 2.3, 6, 9.8], 0.4, 7.3, 0.36, -0.5).box(-h, h, 7.3, 8.2, -3.6, 0.05, 'white').rail(-h + 0.2, h - 0.2, 8.2, -0.2, 'white', 0.95);
    },
    'E#0 W#0': (f) => rows(f, [0.9, 4.6], 1.8, 1.2, 3.4, '3x4 white lintel', { n: 3 }),
  }, extra: (at) => { // the wall behind it, and the gable with the letters above
    const f = at(-508.8, -152.6, 'N', 20.8, 8.2); f.fill(0, 8.1); wins(f, [-7.9, -4.2, 4.2, 7.9], 0.8, 1.4, 2.2, '3x4 white lintel', 0.07); wins(f, [-7.9, -4.2, 0, 4.2, 7.9], 4.9, 1.4, 1.8, '3x4 white lintel', 0.07); f.door(0, 0.4, 1.9, 3.0, '2x4 white round door', { look: 'white', side: 0.5, steps: false }).rail(-1.5, 1.5, 4.5, 0.7, 'white', 0.7).box(-1.5, 1.5, 4.3, 4.5, 0, 0.8, 'white');
    const g = at(-508.8, -152.4, 'N', 7, 13); g.box(-3, 3, 8.2, 10.4, -4, 0, 'brick').gable(-3.3, 3.3, 10.4, 1.9, -4, 0.05, 'brick', 'white').box(-1.3, 1.3, 9.0, 10.3, 0, 0.12, 'white');
  } },
  'Evans Scholars House': { wall: 'terra', roof: [1, 1], base: [4.0, 'smooth'], cornice: [0.6, 0.8, 'white'], corniceFrom: 10.5, faces: {
    'S#1 S#2': (f) => { f.win(0, 1.1, 2.6, 2.0, '4x3 dark bare', 0.18, 'smooth'); wins(f, [0], 5.4, 1.7, 1.8, '3x2 dark lintel'); wins(f, [0], 9.0, 1.7, 1.8, '3x2 dark lintel'); f.dormers([0], 0.4, 1.2, 1.2, '2x2 dark bare'); },
    'S#0 E#2 W#1': (f) => f.open(),
  }, extra: (at) => { // stone porch with a wide pediment
    const f = at(-720.4, 162.3, 'S', 7, 13.4); f.fill(0, 13.2).box(-3.5, 3.5, 0, 4, 0, 0.12, 'smooth').win(0, 0.3, 2.2, 2.8, '3x3 dark door', 0.18, 'smooth'); wins(f, [-1.8, 1.8], 5.4, 1.5, 1.8, '3x2 dark lintel'); wins(f, [-1.8, 1.8], 9.0, 1.5, 1.8, '3x2 dark lintel'); f.box(-3.5, 3.5, 5, 13.2, -4, -0.05, 'terra').gable(-3.5, 3.5, 13.2, 2.4, -4, 0.2, 'white', 'white');
    const g = at(-720.4, 165.2, 'S', 9, 5); g.box(-4.4, 4.4, 0, 0.3, -3.2, 0, 'smooth').columns([-3.9, -2.4, 2.4, 3.9], 0.3, 3.9, 0.3, -0.5, 'smooth').box(-4.4, 4.4, 3.9, 4.6, -3.2, 0, 'smooth').gable(-4.4, 4.4, 4.9, 1.8, -3.2, 0, 'white', 'white');
  } },
  'Psi Upsilon Fraternity': { wall: 'brick', roof: [1, 1], base: [0.4, 'smooth'], chimneys: 'brick', faces: {
    'N#2': (f) => f.door(0, 0.4, 1.3, 2.5, '2x3 white door', { look: 'white', hood: 'gable', side: 0.4 }).win(0, 5.1, 1.1, 1.4, '2x3 white shutters'),
    'N NE E': (f) => { const n = Math.max(1, Math.round(f.L / 2.9)); rows(f, [1.1, 5.1], 1.5, 1.1, f.L / n, '2x3 white shutters', { n }); }, // the curved front: short straight pieces on the map
  } },
  'Sigma Phi Epsilon Fraternity': { wall: 'brick', roof: [2, 1], base: [1.0, 'smooth'], belts: [[4.0, 0.25]], faces: {
    'E#0': (f) => { // stone doorway with a pediment and a red door
      const W = '2x2 white lintel'; for (const y of [1.3, 4.9, 7.6]) { for (const c of [-7.9, 7.9]) f.groups([c], 2, y, 1.7, 1.2, 1.5, W); if (y > 2) wins(f, [-3.6, 0, 3.6], y, 1.6, 1.6, W); else wins(f, [-3.9, 3.9], y, 1.5, 1.7, W); }
      for (const s of [-1, 1]) f.box(s * 7.9 - 3.1, s * 7.9 - 2.5, 0.8, 9.2, 0, 0.12, 'smooth').box(s * 7.9 + 2.5, s * 7.9 + 3.1, 0.8, 9.2, 0, 0.12, 'smooth');
      f.box(-2.3, 2.3, 0, 4.0, 0, 0.5, 'smooth').win(0, 1.0, 1.3, 2.4, '1x3 red door', 0.56, 'smooth').gable(-2.2, 2.2, 4.2, 1.1, 0, 0.6, 'smooth', 'smooth').box(-1.8, 1.8, 0, 1.0, 0.5, 1.6, 'smooth').steps(-1.8, 1.8, 1.0, 1.6);
    },
  } },
  'Phi Kappa Sigma': { wall: 'brick', roof: [1, 1], base: [0.4, 'smooth'], chimneys: 'brick', faces: {
    'N#0': (f) => { // white frieze and dormers over seven bays with white shutters
      f.box(-8.6, 8.6, 7.1, 7.9, 0, 0.35, 'white'); const us = span(7, 2.4); for (const u of us) { if (u) f.win(u, 0.9, 1.1, 2.1, '3x4 white lintel').box(u - 0.95, u - 0.6, 0.9, 3.0, 0, 0.09, 'white').box(u + 0.6, u + 0.95, 0.9, 3.0, 0, 0.09, 'white'); f.win(u, 4.7, 1.0, 1.6, '3x4 white lintel').box(u - 0.9, u - 0.55, 4.7, 6.3, 0, 0.09, 'white').box(u + 0.55, u + 0.9, 4.7, 6.3, 0, 0.09, 'white'); }
      f.door(0, 0.3, 1.2, 2.6, '2x3 white door', { look: 'white', hood: 'gable', side: 0.4 }).dormers(span(6, 2.7), 0.4, 0.9, 1.2, '2x3 white bare');
    },
  } },
  'Pi Kappa Phi': { wall: 'brick', roof: [5, 5], base: [0.5, 'smooth'], chimneys: 'brick', faces: {
    'S#0': (f) => { // black timbers on white in two tall bays and across the middle
      for (const [a, b, y] of [[-11.4, -7, 3.6], [4.6, 10.6, 3.0]]) { f.box(a, b, 0, y, 0, 0.5, 'brick').timber(a, b, y, 11.6, 5, 'white', 'dark', 0.6); peak(f, a, b, 11.6, 2.7, 'white', 'dark', 0.6); for (const v of [4.4, 7.0, 9.6]) f.win((a + b) / 2, v, 2.2, 1.6, '3x2 white bare', 0.67, 'white'); f.win((a + b) / 2, 0.9, 2.6, 1.6, '3x2 white sill', 0.56, 'brick'); }
      f.timber(-7, 4.6, 6.0, 8.7, 11, 'white', 'dark'); wins(f, [-5, -1.2, 2.6], 6.6, 1.7, 1.5, '2x2 white bare', 0.16, 'white'); wins(f, [-5.4, -1.2, 2.6], 3.8, 1.3, 1.5, '2x2 white sill'); wins(f, [0, 3], 0.9, 2.2, 1.7, '3x2 white sill'); f.door(-3.6, 0.6, 1.3, 2.3, '1x3 red round door', { side: 0.45 });
    },
  } },
};
function pika(f, c) { // cream bay of wide windows in each brick gable
  f.box(c - 2, c + 2, 0.4, 14.6, 0, 0.35, 'smooth').patch(c - 1.6, c + 1.6, 3.4, 14, 'cream', 0.4); for (const y of [0.9, 4.7, 8.5, 12.2]) f.win(c, y, 2.9, 1.9, '4x3 white bare', 0.44, 'cream');
  f.slab([[c - 2, 14.6], [c + 2, 14.6], [c, 16.6]], 0, 0.35, 'smooth').slab([[c - 1.3, 14.9], [c + 1.3, 14.9], [c, 16.1]], 0.35, 0.42, 'glass');
}
function triangle(f, a, b) { // three rows of white windows over a glass ground floor under a white edge
  const n = Math.max(1, Math.round((b - a) / 3)); for (const y of [3.6, 6.1, 8.5]) f.row(y, 1.6, 1.2, (b - a) / n, '1x2 white blue bare', { n, from: a, to: b });
  glaze(f, a + 0.3, b - 0.2, 0.2, 2.3, Math.round((b - a) / 1.4), '1x2 dark blue bare', 'iron', 0.1); f.box(a - 0.2, b, 2.3, 3.0, 0, 0.8, 'white');
}
function zbt(f) { const h = f.L / 2; if (f.eave() > 7.6) skin(f, 7.2, 'white', 0.12).box(-h, h, 7.0, 7.25, 0, 0.22, 'white'); } // white boards round the top floor

// ---------- Small campus buildings ----------
const CAMPUS = {
  'Bruce D. Nesbitt African American Cultural Center': { wall: 'concrete', roof: [2, 2], cornice: [0.3, 0.15, 'iron'], corniceFrom: 6, faces: {
    'S#0': (f) => { tiles(f, -f.L / 2, f.L / 2, 3.6, 7.8); glaze(f, -f.L / 2 + 0.2, f.L / 2 - 0.2, 0.2, 3.4, 11, '1x2 dark blue bare', 'iron', 0.1); for (const u of [-5.6, -4.6, -3.4, 1.6]) f.win(u, 4.6, 0.5, 2.0, '1x1 dark bare', 0.16, 'dkgrey'); f.win(6, 4.6, 0.8, 2.2, '1x1 dark bare', 0.16, 'dkgrey'); },
    'E#0': (f) => { tiles(f, -f.L / 2, f.L / 2, 3.6, 7.8); glaze(f, -f.L / 2 + 0.2, f.L / 2 - 0.2, 0.2, 3.4, 6, '1x2 dark blue bare', 'iron', 0.1); f.win(-1.6, 4.6, 0.8, 2.2, '1x1 dark bare', 0.16, 'dkgrey'); },
    'S#1': (f) => { const h = f.L / 2; f.box(-h, 2.2, 0, 8, 0, 0.12, 'dkgrey').win(-0.4, 4.9, 1.5, 1.6, '1x1 dark blue bare', 0.18, 'dkgrey'); glaze(f, 2.4, h - 0.1, 0.2, 7.6, 2, '1x4 dark blue bare', 'iron', 0.1); f.box(-0.4, h + 2.6, 3.3, 3.55, 0.1, 3.2, 'iron').box(-0.3, h + 2.5, 3.22, 3.3, 0.1, 3.1, 'orange'); for (const u of [0, 2.4]) f.tube(u, 2.9, 0, 3.3, 0.08, 0.08, 'iron', 8); },
    'W#0': (f) => { const h = f.L / 2; f.patch(-h, h, 0, 8, 'iron', 0.04); glaze(f, -h + 0.2, h - 0.2, 0.3, 7.7, 7, '1x5 dark blue bare', 'iron', 0.1); },
    'E#1': (f) => f.box(-f.L / 2, f.L / 2, 0, 8, 0, 0.12, 'dkgrey'),
  } },
  'Asian American Cultural Center': { wall: 'whitepanel', roof: [1, 1], cornice: [0.25, 0.3, 'white'], corniceFrom: 2.6, faces: {
    'S#1': (f) => { skin(f, 3.0, 'taupe', 0.14).win(-2.9, 0.1, 1.6, 2.3, '4x4 white door').win(1.2, 0.8, 2.7, 1.6, '3x1 white bare').win(2.4, 4.2, 1.3, 1.3, '2x1 white bare', 0.2, 'taupe'); },
    'E#0': (f) => { skin(f, 3.0, 'taupe', 0.14).win(1.5, 0.8, 2.4, 1.6, '3x1 white bare').win(0, 4.6, 0.9, 1.5, '1x1 white bare', 0.2, 'taupe'); },
    'E#1': (f) => f.win(0, 0.8, 1.2, 1.6, '2x1 white bare').win(-2.6, 0.8, 1.6, 1.6, '2x1 white bare'),
    'N#0 W#0': (f) => skin(f, 3.0, 'taupe', 0.14),
  } },
  'Native American Studies': { wall: 'terra', roof: [1, 1], cornice: [0.25, 0.35, 'white'], corniceFrom: 5, faces: { // the Native American House
    'S#0': (f) => { f.box(-0.4, 0.4, 0, 9.6, 0, 0.3, 'terra').win(2.6, 1.0, 1.9, 1.6, '3x2 white sill').win(1.3, 4.2, 1.6, 1.4, '2x2 white sill').win(-1.5, 4.6, 0.8, 1.0, '1x1 white sill'); wins(f, [-1.7, 1.4], 2.2, 0.8, 0.9, '1x1 white sill'); },
    'N#0': (f) => f.win(1, 4.3, 0.8, 1.3, '1x2 white sill').win(-0.8, 6.2, 0.6, 0.8, '1x1 white sill').win(2.6, 0.2, 0.9, 2.0, '1x1 white door').win(-1.6, 1.8, 0.8, 1.3, '1x2 white sill'),
  } },
  'Public Safety Building': { wall: 'brick', roof: [1, 1], base: [0.6, 'smooth'], belts: [[2.9, 0.2], [4.3, 0.2]], cornice: [0.35, 0.6, 'white'], corniceFrom: 6.5, faces: {
    'S#0': (f) => { // brick gable with a tall arch of glass over the doors
      for (const y of [1.1, 4.5]) f.groups([-16.6, -11.8, -7, 7, 11.8, 16.6], 2, y, 1.7, 1.2, 1.7, '1x2 dark bare');
      f.box(-3.8, 3.8, 0, 8.2, 0, 0.6, 'brick'); peak(f, -3.9, 3.9, 8.2, 3.2, 'brick', 'smooth', 0.6); f.win(0, 0.2, 3.6, 8.0, '4x5 dark round surround', 0.66, 'brick');
    },
    'W#0': (f) => { for (const y of [1.1, 4.5]) wins(f, [-7, -2.4, 2.4, 7], y, 1.2, 1.7, '1x2 dark bare'); },
  } },
  'Early Child Development Laboratory': { wall: 'brick', roof: [1, 1], cornice: [0.3, 0.7, 'white'], corniceFrom: 7, faces: {
    'N#0': (f) => { // plaster upstairs, brick below, a white porch towards the left
      skin(f, 4.0, 'cream', 0.1); f.belt(3.85, 0.25, 0.14); f.row(5.0, 1.4, 1.3, 2.6, '2x2 white bare', { from: -10, to: 3, d: 0.16, look: 'cream' }).win(7.4, 4.9, 3.0, 1.7, '3x2 white bare', 0.16, 'cream').win(7.2, 1.0, 3.2, 2.0, '3x2 white lintel').win(1.6, 1.4, 1.2, 1.5, '2x2 white lintel');
      f.box(-8, 0, 0, 0.4, 0, 3, 'smooth').columns([-7.6, -6.8, -1.2, -0.4], 0.4, 3.1, 0.17, 2.6).box(-8.2, 0.2, 3.1, 3.6, 0, 3.1, 'white').slab([[-8.4, 3.6], [0.4, 3.6], [-4, 5.0]], 0, 3.2, 'slate').win(-4, 0.4, 1.8, 2.3, '2x2 white door'); wins(f, [-6.6, -1.6], 1.1, 1.2, 1.6, '2x2 white bare');
    },
    'W#0': (f) => { skin(f, 4.0, 'cream', 0.1, -f.L / 2, -f.L / 2 + 34); const a = -f.L / 2; wins(f, [a + 4, a + 9.5], 4.9, 1.3, 1.5, '2x2 white bare', 0.16, 'cream'); f.win(a + 2.8, 0.2, 1.3, 2.5, '1x2 white door').win(a + 7.4, 1.2, 1.4, 1.6, '2x2 white lintel').win(a + 11, 1.2, 1.4, 1.6, '2x2 white lintel'); },
  } },
  'Child Development Building': { wall: 'brick', roof: [2, 2], cornice: [0.35, 0.7, 'smooth'], corniceFrom: 5, faces: {
    'N#1': (f) => { for (const u of [-3.6, -1.2]) f.win(u, 0.9, 1.2, 3.8, '3x5 green blue bare'); glaze(f, 1.6, 6.1, 0.6, 3.4, 8, '1x5 white blue bare', 'smooth', 0.12); f.box(1.2, 6.2, 3.5, 3.8, 0, 1.2, 'smooth'); }, // tall green windows, then a wall of small panes
    'N#0': (f) => { // a pierced brick screen beside the door, plaster above
      const h = f.L / 2; skin(f, 3.5, 'cream', 0.08, -h + 1, h); f.patch(-h + 0.4, -h + 2.8, 0.2, 3.1, 'dark', 0.06); for (let u = -h + 0.5; u < -h + 2.8; u += 0.45) f.box(u - 0.05, u + 0.05, 0.2, 3.1, 0.06, 0.16, 'terra'); for (let y = 0.4; y < 3; y += 0.45) f.box(-h + 0.4, -h + 2.8, y - 0.05, y + 0.05, 0.06, 0.16, 'terra'); f.box(-h, -h + 5, 3.15, 3.4, 0, 1.2, 'smooth');
      f.row(1.0, 1.6, 1.3, 3.2, '2x3 white sill', { from: -h + 5, to: h }).row(4.1, 1.6, 1.3, 3.2, '2x3 white bare', { from: -h + 1.8, to: h, d: 0.14, look: 'cream' });
    },
  } },
  'First Mennonite Church': { wall: 'brick', roof: [1, 1], base: [0.7, 'smooth'], faces: {
    'S#1': (f) => { const h = f.L / 2; f.open().box(-h, h, 0, 0.8, -1.7, 0.1, 'smooth').steps(-2.4, 2.4, 0.8, 0.1).columns(span(6, 1.65), 0.8, 4.4, 0.2, -0.25).box(-h, h, 4.4, 4.9, -1.8, 0.05, 'white').gable(-h, h, 4.9, 3.9, -1.8, 0, 'white', 'white').win(0, 5.9, 0.9, 0.9, '2x2 dark round bare', 0.05, 'white'); },
    'S#0': (f) => wins(f, [-0.5, 2.6], 1.3, 1.2, 1.9, '3x4 white sill'),
    'S#2': (f) => f.win(0, 1.3, 1.1, 1.9, '3x4 white sill'),
    'E#1 W#1': (f) => f.open(),
  }, extra: (at, k) => { // the wall behind the columns, and the green steeple
    const f = at(637.9, -610.9, 'S', 9.1, 4.8); f.fill(0, 4.7).win(0, 0.8, 1.7, 2.8, '4x4 white door surround'); wins(f, [-3, 3], 1.3, 1.2, 2.0, '3x4 white sill');
    k.add(block(2.2, 2.6, 2.2, 637.9, 7.6, -613.6), 'white'); k.add(block(1.5, 1.8, 1.5, 637.9, 10.2, -613.6), 'white'); k.add(drum(1.0, 0.03, 4.8, 637.9, 12, -613.6, 8), 'copper');
  } },
};
function tiles(f, u0, u1, y0, y1) { // dark brick with rust and pale tiles scattered through it
  f.box(u0, u1, y0, y1, 0, 0.1, 'dkgrey'); let i = 0;
  for (let y = y0 + 0.1; y < y1 - 0.2; y += 0.3) for (let u = u0 + ((i * 37) % 11) * 0.11; u < u1 - 1.3; u += 1.5 + ((++i * 29) % 17) * 0.11) f.patch(u, u + 0.7 + ((i * 13) % 5) * 0.12, y, y + 0.22, i % 3 ? 'rustp' : 'tan', 0.12);
}

// ---------- More campus buildings ----------
/** North Campus garage: brick bays with paired openings in stone frames, crossed dark bricks between them, a metal screen on top. */
const deckWall = (f, n) => {
  const h = f.L / 2, p = f.L / n; f.patch(-h, h, 0.4, 3.0, 'glass', 0.05).row(0.5, 2.4, 1.8, 2.1, '1x1 grey blue bare', { d: 0.2, look: 'greyl' }).belt(3.1, 0.45, 0.14, 'concrete').patch(-h, h, 13.7, 17.2, 'tan', 0.14);
  for (let y = 14.1; y < 17; y += 0.55) f.box(-h, h, y, y + 0.08, 0.1, 0.2, 'taupe');
  for (let i = 0; i < n; i++) {
    const c = -h + (i + 0.5) * p; f.box(c - 2.5, c + 2.5, 3.9, 13.1, 0, 0.1, 'smooth');
    for (const u of [c - 1.22, c + 1.22]) for (const y of [4.4, 7.4, 10.4]) f.box(u - 0.95, u + 0.95, y, y + 2.1, 0, 0.13, 'iron');
    const e = c + p / 2; if (i < n - 1) for (const y of [5.3, 8.3, 11.3]) f.slab([[e - 1.2, y], [e, y - 1.5], [e + 1.2, y], [e, y + 1.5]], 0, 0.05, 'brownb').slab([[e - 0.9, y], [e, y - 1.1], [e + 0.9, y], [e, y + 1.1]], 0, 0.07, 'redb');
  }
};
/** One of the garage's glass stair towers, 26.9 m tall in the scan. */
const stairTower = (at, k, x, z, w, d) => {
  k.add(block(w, 26.6, d, x, 0, z), 'pane'); k.add(block(w + 0.6, 0.35, d + 0.6, x, 26.6, z), 'silver');
  for (const [dx, dz, dir, l] of [[0, -d / 2 - 0.05, 'N', w], [0, d / 2 + 0.05, 'S', w], [w / 2 + 0.05, 0, 'E', d], [-w / 2 - 0.05, 0, 'W', d]]) glaze(at(x + dx, z + dz, dir, l, 27), -l / 2, l / 2, 0.2, 26.5, 4, '1x6 grey blue bare', 'greyl', 0.05);
};
const glasshouse = (f) => { const h = f.L / 2, t = f.eave(); f.patch(-h, h, 0, 0.6, 'concrete', 0.05); skin(f, 0.6, 'pane', 0.04); f.row(0.7, t - 1.25, 1.3, 1.4, '2x2 white blue bare', { d: 0.12, look: 'white' }); };
const CAMPUS2 = {
  'Student Services Arcade Building': { wall: 'brick', roof: [1, 5], faces: {
    'E#0': (f) => { // Wright Street: two shop windows under navy awnings, an arcade of seven round arches above
      for (const s of [-1, 1]) { f.box(s * 5.4 - 3.0, s * 5.4 + 3.0, 0.5, 3.2, 0, 0.08, 'smooth').win(s * 5.4, 0.8, 5.6, 2.2, '4x1 white bare', 0.1, 'smooth').put(new THREE.BoxGeometry(6.4, 0.08, 1.9).rotateX(0.75).translate(s * 5.4, 3.35, 0.72), 'navy').box(s * 5.4 - 3.2, s * 5.4 + 3.2, 2.45, 2.75, 1.36, 1.42, 'navy'); }
      f.door(0, 0.15, 1.5, 2.9, '2x2 dark door', { side: 0.45, over: 0.5 }).box(-1.5, 1.5, 4.1, 4.75, 0, 0.12, 'stone').belt(4.95, 0.18, 0.1, 'smooth');
      wins(f, [-7.5, -5.4, -3.3, 0, 3.3, 5.4, 7.5], 5.2, 1.35, 2.6, '1x3 dark round key'); for (const s of [-1, 1]) f.tube(s * 0.95, 0.14, 5.2, 7.1, 0.13, 0.11, 'smooth').tube(s * 1.75, 0.14, 5.2, 7.1, 0.13, 0.11, 'smooth').box(s * 1.65 - 0.3, s * 1.65 + 0.3, 7.4, 8.1, 0, 0.22, 'smooth');
      f.box(-8.9, 8.9, 8.45, 8.75, 0, 0.5, 'iron');
    },
  } },
  'Irwin Doctoral Study Hall': { wall: 'brick', roof: [0, 7], base: [1.2, 'smooth'], faces: {
    'E#0': (f) => { // the shaped gable in the middle, slate coming down low on both sides with a dormer in each
      const h = f.L / 2; for (const [a, b] of [[-h, -3.3], [3.3, h]]) f.patch(a, b, 5.2, f.eave() + 0.05, 'slate', 0.1).box(a - 0.1, b + 0.1, 5.0, 5.25, 0, 0.55, 'smooth');
      for (const u of [-7.6, 7.6]) { f.win(u, 1.7, 3.0, 2.2, '4x3 white seg surround').box(u - 1.5, u + 1.5, 4.7, 7.4, 0, 0.45, 'brick').win(u, 5.2, 1.8, 1.8, '3x3 white seg surround', 0.5, 'brick'); peak(f, u - 1.5, u + 1.5, 7.4, 1.0, 'brick', 'smooth', 0.45); }
      const half = [[3.3, 0], [3.3, 7.7], [2.6, 7.9], [2.0, 8.6], [1.9, 9.4], [1.5, 10.2], [0.8, 10.7], [0, 10.9]], out = (d) => { const r = half.map(([u, y]) => [u + (u ? d : 0), y + (y ? d : 0)]); return [...r, ...r.slice(0, -1).reverse().map(([u, y]) => [-u, y])]; };
      f.slab(out(0.18), -0.3, 0.5, 'smooth').slab(out(0), -0.2, 0.6, 'brick'); for (const s of [-1, 1]) for (let y = 1.4; y < 7.4; y += 0.9) f.box(s * 3.0 - 0.33, s * 3.0 + 0.33, y, y + 0.42, 0.5, 0.66, 'smooth');
      f.win(0, 5.2, 1.9, 2.1, '3x3 white seg surround', 0.65, 'brick').win(0, 1.0, 3.2, 2.9, '4x3 white seg door', 0.65, 'smooth').box(-2.1, 2.1, 0, 0.95, 0, 1.8, 'smooth').steps(-2.1, 2.1, 0.9, 1.8);
    },
  } },
  'Theta Chi': { wall: 'brick', roof: [1, 1], chimneys: 'brick', faces: {
    'W#0': (f) => { skin(f, 0.3, 'white', 0.08); rows(f, [1.2, 4.3], 1.4, 1.0, 3.4, '2x2 dark bare', { n: 3, d: 0.1, look: 'white' }); }, // plastered end
    'S#0': (f) => { // half-timbered gable bay, plain brick beside it, timbered top floor
      f.timber(-3.0, 10.2, 6.9, 9.7, 11); for (const u of [-1.4, 2.6, 5.4, 8.2]) f.win(u, 7.5, u < 0 ? 1.0 : 1.7, 1.3, u < 0 ? '2x2 dark bare' : '3x2 dark bare', 0.13, 'cream');
      wins(f, [-1.4], 1.4, 1.0, 1.7, '2x3 white'); wins(f, [-1.4], 4.4, 1.0, 1.4, '2x2 white'); f.win(4.6, 4.3, 3.4, 1.5, '4x2 white').win(4.6, 1.2, 3.2, 1.9, '4x3 white');
      f.box(-9.6, -3.2, 0, 6.4, 0, 0.8, 'brick').win(-6.4, 1.2, 3.8, 2.0, '4x3 white', 0.85, 'brick').win(-6.4, 4.3, 3.6, 1.5, '4x2 white', 0.85, 'brick'); peak(f, -9.6, -3.2, 6.4, 4.4, 'cream', 'timber', 0.8);
      f.win(-6.4, 7.3, 2.0, 1.4, '3x2 dark bare', 0.86, 'cream').slab([[-8.6, 6.5], [-8.35, 6.5], [-7.0, 9.0], [-7.2, 9.1]], 0.8, 0.88, 'timber').slab([[-4.2, 6.5], [-4.45, 6.5], [-5.8, 9.0], [-5.6, 9.1]], 0.8, 0.88, 'timber').box(-9.6, -3.2, 6.35, 6.6, 0, 1.0, 'timber');
    },
    'S#1': (f) => { // the brick cross gable
      const h = f.L / 2; f.patch(-h, h, 7.3, f.eave() + 0.05, 'slate', 0.08); peak(f, -h + 0.2, h - 0.2, 7.3, 4.0, 'brick', 'smooth', 0.2); f.win(0, 1.0, 3.6, 2.2, '4x3 white surround').win(0, 4.3, 3.2, 1.5, '4x2 white').win(0, 7.6, 2.0, 1.4, '3x2 white', 0.25, 'brick');
    },
  } },
  'North Campus Parking Garage': { wall: 'brick', roof: [2, 2], faces: { 'S#0': (f) => deckWall(f, 11) }, extra: (at, k) => { deckWall(at(141.95, -937.6, 'W', 73.4, 17.4), 9); /* the mapped west wall is slightly kinked */ stairTower(at, k, 141.75, -897.1, 7.0, 7.7); stairTower(at, k, 250.9, -898.2, 6.8, 8.8); } },
  'Civil and Environmental Engineering Building': { wall: 'brick', height: 15.6, roof: [2, 2], faces: {
    'S#0': (f) => { // corner block, stair and stone pylon, then a long brick front over a glass ground floor
      const t = 15.6; f.box(-27.3, -16.4, 4.4, 4.9, 0, 0.25, 'stone').row(0.5, 3.6, 2.4, 2.7, '2x2 dark blue bare', { n: 4, from: -27.3, to: -16.4, look: 'iron' }).groups([-22], 3, 6.1, 2.2, 1.3, 2.4, '1x2 dark bare');
      f.box(-27.8, -17, 9.9, 14.6, 0, 1.2, 'silverp').box(-27.6, -17.1, 11.0, 13.4, 1.1, 1.3, 'glass'); glaze(f, -27.6, -17.1, 11, 13.4, 7, '1x1 dark blue bare', 'iron', 1.33); // the bay with its metal bands
      f.patch(-16.4, -12.2, 0.4, t - 0.4, 'glass', 0.06); glaze(f, -16.4, -12.2, 0.4, t - 0.4, 2, '1x5 grey blue bare', 'greyl', 0.1);
      glaze(f, -7.4, 27, 0.4, 4.2, 15, '1x3 grey blue bare', 'greyl', 0.1); f.box(-7.4, 27, 4.2, 4.4, 0, 1.6, 'silver').box(-7.4, 27, 4.4, 4.9, 0, 0.15, 'stone');
      for (const y of [6.0, 10.2]) f.row(y, 2.1, 1.1, 2.7, '1x2 dark bare', { n: 9, from: -5, to: 19.3 }); f.box(19.6, 27.3, 4.9, t, 0, 0.2, 'tealf'); for (const y of [5.6, 9.2, 12.6]) glaze(f, 19.8, 27.1, y, y + 2.3, 4, '1x1 grey blue bare', 'greyl', 0.25); f.box(-12, 27.4, t - 1.4, t + 0.1, 0, 0.25, 'silverp');
    },
    'W#0': (f) => { const h = f.L / 2; f.box(h - 7, h + 0.4, 9.9, 14.6, 0, 1.2, 'silverp'); glaze(f, h - 6.8, h, 11, 13.4, 4, '1x1 dark blue bare', 'iron', 1.25); f.groups([h - 3.6], 2, 6.1, 2.2, 1.3, 2.4, '1x2 dark bare').groups([h - 3.6], 2, 0.6, 3.4, 2.4, 2.8, '2x2 dark blue bare').box(h - 7.4, h, 4.4, 4.9, 0, 0.25, 'stone'); },
  }, extra: (at, k) => { k.add(block(14, 5.0, 20, 71.4, 15.4, -806.5), 'brick'); k.add(block(6, 3.4, 5, 82, 15.4, -801), 'silverp'); } }, // the taller brick part and the roof plant
  'Kavita and Lalit Bahl Smart Bridge': { wall: 'stucco', faces: { 'N S E W': (f) => f.open() }, extra: (at, k) => { // a glazed bridge hung from stone pylons
    const Z = -776.3; k.add(block(5.6, 4.4, 33.6, 76.6, 9.05, Z), 'glass');
    for (const [dir, x, s] of [['W', 73.8, -1], ['E', 79.4, 1]]) {
      const f = at(x, Z, dir, 33.6, 14); f.box(-16.8, 16.8, 9.0, 10.4, 0, 0.15, 'silverp').box(-16.8, 16.8, 12.6, 13.5, 0, 0.15, 'silverp'); glaze(f, -16.8, 16.8, 10.4, 12.6, 20, '1x1 dark blue bare', 'iron', 0.08);
      for (const z of [-791.6, -761.2]) k.add(block(1.5, 17.2, 2.6, x + s * 0.9, 0, z), 'stone');
      let last; for (let i = 0; i <= 12; i++) { const u = i / 6 - 1, q = new THREE.Vector3(x + s * 0.5, 10.6 + 6 * u * u, Z + u * 14); if (last) { const d = q.clone().sub(last), g = new THREE.CylinderGeometry(0.09, 0.09, d.length(), 5); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(...last.clone().add(q).multiplyScalar(0.5).toArray()); k.add(g, 'iron'); } last = q; }
    }
  } },
  'Plant Sciences Laboratory and Greenhouse': { wall: 'greypanel', roof: [1, 7], faces: { 'N#1 N#2 N#3 N#4 N#5 N#6 S#0 S#1 S#2 S#3 S#4 S#5 S#6': glasshouse, 'E#2 E#3 E#4 E#5 E#6 W#2 W#3 W#4 W#5 W#6': glasshouse } },
};

// ---------- Apartments ----------
const FLATS = {
  'Bankier Apartments': { wall: 'terra', roof: [2, 2], faces: {
    'S#0': (f) => { // 410 E Green: a brick arch over the entrance, an arched window at the very top
      if (f.L < 30) return; const h = f.L / 2; f.arcade(-3.6, 3.6, 0.0, 5.2, [[0, 6, 4.2]], 0, 0.3, 'terra').win(0, 0.1, 5.8, 4.0, '6x3 dark round bare', 0.1, 'dark').box(-3.8, 3.8, 17.4, 19.4, -0.4, 0.25, 'terra').belt(4.9, 0.25, 0.12, 'terra');
      for (const u of [-13.4, -9.8, -6.2, 6.6, 10.4, 14.2]) f.win(u, 0.7, 2.6, 2.6, '3x2 dark bare').box(u - 1.5, u + 1.5, 3.2, 3.6, 0, 0.9, 'dark');
      for (const y of [6.0, 9.0, 12.0, 15.0]) { f.win(-13.2, y, 2.2, 1.4, '3x1 white sill'); f.groups([-5.8], 4, y, 1.5, 0.9, 1.5, '1x2 white sill'); f.win(0.3, y, 2.0, y > 14 ? 1.9 : 1.4, y > 14 ? '2x2 white round brick' : '3x1 white sill'); f.groups([6.6], 4, y, 1.5, 0.9, 1.5, '1x2 white sill'); f.win(h - 3, y, 2.2, 1.4, '3x1 white sill'); }
    },
    'E#0': (f) => { if (f.L < 30) return; const h = f.L / 2; for (const u of [-h + 4, -h + 8.4]) f.win(u, 0.5, 2.2, 2.8, '3x3 dark round bare'); for (const y of [6.0, 9.0, 12.0, 15.0]) { wins(f, [-h + 5, -h + 11, -h + 17, h - 5], y, 2.0, 1.4, '3x1 white sill'); f.patch(h - 13, h - 9.4, y - 0.5, y + 1.9, 'dark', 0.06).rail(h - 13, h - 9.4, y - 0.4, 0.3, 'iron', 0.9); } },
  } },
  'Illini Manor': { wall: 'buff', roof: [2, 2], faces: {
    'N#0': (f) => { const h = f.L / 2, n = 13, p = f.L / n; for (let k = 0; k < 6; k++) f.row(0.7 + k * 2.85, 1.4, 1.7, p, '2x2 white sill', { n, skip: k < 1 ? [6] : [] }); f.box(-1.6, 1.6, 2.8, 3.3, 0, 3.4, 'dark').win(0, 0.1, 2.2, 2.5, '3x2 dark door').box(-1.5, -1.4, 0, 2.8, 3.2, 3.3, 'iron').box(1.4, 1.5, 0, 2.8, 3.2, 3.3, 'iron'); f.rail(-h + 0.4, h - 0.4, Math.min(f.eave(), 15) + 0.05, -0.6, 'iron', 1.0); },
  } },
  'Lancaster Apartments': { wall: 'terra', roof: [2, 2], faces: {
    'S#0': (f) => { f.patch(-f.L / 2 + 1, f.L / 2 - 1, 0, 2.9, 'dark', 0.05); for (const y of [4.0, 7.1, 10.2, 13.3, 16.4]) wins(f, [-3.6, -0.6], y, 1.3, 1.7, '2x2 white sill'); },
    'E#0': (f) => { // four stacks of dark balconies over an open ground floor
      const h = f.L / 2; f.patch(-h + 1, h - 1, 0, 2.9, 'dark', 0.05); for (const u of f.spread(6)) f.box(u - 0.4, u + 0.4, 0, 3, 0, 0.12, 'terra');
      for (const y of [3.4, 6.5, 9.6, 12.7, 15.8]) { for (const c of span(4, 8.4)) { f.patch(c - 1.7, c + 1.7, y, y + 2.6, 'dark', 0.05).win(c, y + 0.1, 2.5, 2.2, '2x1 dark blue bare', 0.09, 'iron').box(c - 1.8, c + 1.8, y - 0.15, y + 0.03, 0, 1.3, 'iron').rail(c - 1.75, c + 1.75, y, 1.25, 'iron', 1.0); } wins(f, [-8.4, 0, 8.4], y + 0.6, 1.3, 1.6, '2x2 white sill'); }
    },
  } },
  '102 E. Gregory': { wall: 'brick', roof: [2, 2], faces: {
    'S#0': (f) => { // open walkways with blue rails in front of cream walls
      const h = f.L / 2, n = Math.round(f.L / 3.6); f.patch(-h, h, 0.2, 12.9, 'tan', 0.05);
      for (let k = 0; k < 4; k++) { const y = 0.2 + k * 3.15; for (let i = 0; i < n; i++) { const u = -h + ((i + 0.5) * f.L) / n; if (i % 2) f.win(u, y + 0.1, 1.1, 2.2, '1x1 dark door', 0.09, 'tan'); else f.win(u, y + 0.8, 2.0, 1.4, '2x1 white bare', 0.09, 'tan'); } if (k) f.box(-h, h, y - 0.22, y, 0, 1.5, 'greyl').rail(-h, h, y, 1.45, 'navy', 1.0); }
      f.box(-h, h, 12.6, 12.95, 0, 1.7, 'navy'); for (const u of f.spread(Math.round(f.L / 7.2))) f.box(u - 0.1, u + 0.1, 0, 12.7, 1.4, 1.6, 'navy');
    },
    'S#1': (f) => { const h = f.L / 2; f.box(-h, h, 0, 13.6, 0, 0.5, 'brownb'); },
    'E#0': (f) => { const h = f.L / 2; f.box(-h, h, 0, Math.min(13.6, f.eave()), 0, 0.15, 'brownb'); },
  } },
  '307 E. Armory Apartments': { wall: 'buff', roof: [2, 2], base: [0.3, 'smooth'], faces: {
    'E#0': (f) => { // tan brick, dark strips joining the windows, a red awning over the door
      const us = [-12, -8.6, -5.2, 5.2, 8.6, 12]; for (const u of [-10.3, 8.6]) f.patch(u - 0.9, u + 0.9, 0.4, 9.8, 'brownb', 0.03); for (const y of [0.9, 4.2, 7.4]) wins(f, us, y, 1.3, 1.6, '2x2 white sill'); f.patch(-1.5, 1.5, 3.1, 9.6, 'panel', 0.06).win(0, 3.9, 1.4, 5.0, '1x4 white blue bare', 0.09, 'panel').win(0, 0.1, 1.9, 2.4, '2x2 dark door').slab([[-1.6, 2.6], [1.6, 2.6], [1.3, 3.3], [-1.3, 3.3]], 0, 1.3, 'red');
    },
    'N#0': (f) => { for (const u of [-3, 3]) { f.patch(u - 0.8, u + 0.8, 0.4, 9.8, 'brownb', 0.04); for (const y of [0.9, 4.2, 7.4]) f.win(u, y, 1.3, 1.6, '2x2 white sill'); } },
  } },
  '1103 Euclid Apartments': { wall: 'brick', roof: [2, 2], faces: {
    'E#0': (f) => { // two windowless brick blocks with a pale strip of windows between them
      const h = f.L / 2; f.box(-h, h, 0, 2.2, 0, 0.1, 'smooth').box(-h, -2.6, 0.9, 14, 0, 0.6, 'brick').box(2.6, h - 2, 0.9, 14, 0, 0.6, 'brick').box(-h, h, 0, 1.6, 0, 0.7, 'smooth').patch(-2.6, 2.6, 1.6, 14, 'greyl', 0.08).patch(h - 2, h, 1.6, 14, 'greyl', 0.08); for (const y of [2.2, 5.0, 7.8, 10.6]) wins(f, [-1.2, 1.2], y, 1.2, 1.5, '1x2 white bare', 0.12, 'greyl');
    },
  } },
  'The Nevadan': { wall: 'buff', roof: [2, 2], base: [3.0, 'smooth'], cornice: [0.3, 0.25, 'smooth'], corniceFrom: 10, faces: {
    'E#0': (f) => { // pale stone foot, tan brick, a dark brick bay at the corner of the crossing
      const h = f.L / 2, d = [h - 6.6, h]; f.box(d[0], d[1], 3, Math.min(f.eave(d[0], d[1]), 11), 0, 0.5, 'brownb').box(-h + 4, -h + 9.4, 3, 10.8, 0, 0.4, 'brownb'); for (const y of [0.9, 4.2, 7.4]) { wins(f, [h - 5, h - 1.8], y, 1.3, 1.8, '1x2 white lintel', 0.56, y < 3 ? 'smooth' : 'brownb'); wins(f, [-h + 1.8, -h + 11.6, -h + 14.6], y, 1.3, 1.8, '1x2 white lintel', 0.18, y < 3 ? 'smooth' : undefined); wins(f, [-h + 5.6, -h + 8], y, 1.3, 1.8, '1x2 white lintel', 0.46, y < 3 ? 'smooth' : 'brownb'); }
      f.box(3, 6.4, 2.7, 3.0, 0, 1.6, 'iron').win(4.6, 0.1, 1.7, 2.4, '2x2 dark door', 0.18, 'smooth');
    },
  } },
  'VUE': { wall: 'greypanel', roof: [2, 2], faces: {
    'N S E W': (f) => { // charcoal foot, white and charcoal bays, orange lines, a set-back look at the top
      const h = f.L / 2; if (f.L < 3) return; const pale = f.L > 11; f.box(-h, h, 0, 6.6, 0, 0.06, 'dkgrey').box(-h, h, 6.6, 21.2, 0, pale ? 0.3 : 0.08, pale ? 'whitep' : 'midgrey').box(-h, h, 21.2, 24.6, 0, 0.05, 'steel').box(-h, h, 24.3, 24.9, 0, 0.7, 'rustp'); if (!pale) for (const y of [10.1, 17.2]) f.box(-h, h, y, y + 0.25, 0, 0.3, 'rustp');
      const n = Math.max(1, Math.round(f.L / 2.9)); for (let k = 0; k < 7; k++) f.row(0.8 + k * 3.53, 1.9, 1.6, f.L / n, '2x2 dark blue bare', { n, d: k > 1 && k < 6 ? (pale ? 0.36 : 0.12) : 0.1, look: k < 2 ? 'dkgrey' : k > 5 ? 'steel' : pale ? 'whitep' : 'midgrey' });
    },
  } },
  'Gillespie Apts': { wall: 'terra', roof: [2, 2], faces: {
    'N#0 E#0': (f) => { // pale boards between brick bays, balconies cut in beside the corner
      const h = f.L / 2, s = f.nx > 0.5 ? 1 : -1, w = (a, b) => (s > 0 ? [a, b] : [-b, -a]), [a, b] = w(-h + 5, h - 6); f.box(a, b, 3.0, 17.2, 0, 0.1, 'panel'); for (const u of [a, b]) f.box(u - 0.12, u + 0.12, 3, 17.3, 0, 0.18, 'plum');
      f.patch(a + 0.5, b - 0.5, 0.2, 2.8, 'dark', 0.05); for (const u of span(4, (b - a) / 4, (a + b) / 2)) f.box(u - 0.4, u + 0.4, 0, 3, 0, 0.1, 'terra'); f.box(-h, h, 17.0, 17.4, 0, 0.25, 'plum');
      for (let k = 0; k < 5; k++) { const y = 3.8 + k * 2.75; f.row(y, 1.2, 1.7, (b - a) / 5, '2x1 white bare', { n: 5, from: a, to: b, d: 0.16, look: 'panel' }).win(s * (h - 2), y, 1.4, 1.2, '2x1 white sill'); const [p, q] = w(h - 5.8, h - 3.4); f.patch(p, q, y - 0.7, y + 1.5, 'dark', 0.06).rail(p, q, y - 0.65, 0.2, 'iron', 0.9); }
    },
  } },
  'Round Balconies': { wall: 'greypanel', roof: [2, 2], faces: {
    'N<8 S<8 E<8 W<8 NE<8 SE<8 NW<8 SW<8': (f) => { // the round ends: white parapets, floor above floor, with dark balconies behind
      const h = f.L / 2, x = f.x0 + (f.rx * f.L) / 2, t = f.eave(); if (x < -900.5 && x > -925.6) return; f.patch(-h, h, 0.2, t - 0.4, 'dkgrey', 0.03); for (let y = 2.6; y + 1.2 < t; y += 2.95) f.box(-h - 0.12, h + 0.12, y, y + 1.15, 0, 0.35, 'whitep'); f.box(-h - 0.12, h + 0.12, t - 0.5, t + 0.05, 0, 0.4, 'whitep');
    },
  } },
  'Stratford House': { wall: 'brick', roof: [1, 1], faces: {
    'S#2 S#3 E#1 W#1 SE SW SE<3 SW<4': (f) => f.open(),
    'S#0': (f) => { for (const y of [1.0, 4.6, 7.9]) f.win(1.6, y, 1.7, 1.7, y < 2 ? '3x3 white seg lintel' : '2x2 white lintel'); f.dormers([0.4], 0.5, 1.2, 1.4, '2x3 white round bare'); skin(f, 3.6, 'tan', 0.1, -f.L / 2, 0.2); f.win(-1.8, 4.6, 1.8, 1.6, '3x2 white bare', 0.16, 'tan').win(-1.8, 7.9, 1.8, 1.6, '3x2 white bare', 0.16, 'tan'); },
    'S#1': (f) => { for (const y of [1.0, 4.6, 7.9]) f.win(-0.6, y, 1.6, 1.7, y < 2 ? '3x3 white seg lintel' : '2x2 white lintel'); f.dormers([0], 0.5, 1.2, 1.4, '2x3 white round bare'); },
  }, extra: (at, k) => { // boards and white posts in the middle over a curved porch
    const f = at(-600.5, -84.7, 'S', 8.4, 11.2); f.fill(0, 11).box(-4.2, 4.2, 3.6, 11.1, 0, 0.12, 'tan'); for (const u of [-3.2, 0, 3.2]) f.win(u, 7.9, u ? 1.5 : 2.8, 1.5, u ? '2x2 white bare' : '4x2 white bare', 0.18, 'tan').win(u, 4.6, u ? 1.5 : 2.8, 1.6, u ? '2x2 white bare' : '4x2 white bare', 0.18, 'tan'); for (const u of [-2.2, 2.2]) f.box(u - 0.3, u + 0.3, 3.6, 11.1, 0, 0.25, 'white'); f.box(-4.3, 4.3, 7.1, 7.35, 0, 0.22, 'white').win(0, 0.3, 2.2, 2.5, '3x3 dark door').dormers([0], 0.6, 1.4, 1.5, '3x3 white round bare');
    k.add(drum(4.0, 4.0, 0.3, -600.5, 0, -84.4, 28), 'smooth'); k.add(drum(4.1, 4.1, 0.55, -600.5, 3.2, -84.4, 28), 'white'); for (const a of [-1.15, -0.4, 0.4, 1.15]) k.add(drum(0.2, 0.17, 2.9, -600.5 + 3.7 * Math.sin(a), 0.3, -84.4 + 3.7 * Math.cos(a), 12), 'white'); for (let i = 0; i <= 28; i++) { const a = -1.5 + (i * 3) / 28; k.add(block(0.07, 0.9, 0.07, -600.5 + 3.9 * Math.sin(a), 3.75, -84.4 + 3.9 * Math.cos(a)), 'white'); }
    k.add(new THREE.TorusGeometry(3.9, 0.07, 5, 32, Math.PI).rotateX(Math.PI / 2).translate(-600.5, 4.65, -84.4), 'white');
  } },
  'Johnstowne': { wall: 'brick', roof: [1, 1], faces: {
    'S#0': (f) => { // white balconies one above the other, behind a concrete terrace with planters
      const h = f.L / 2; for (const u of [-13.4, -4.6, 4.2, 13]) { for (const y of [0.9, 3.6]) if (f.eave(u - 1, u + 1) > y + 2.2) f.patch(u - 1.3, u + 1.3, y - 0.2, y + 2, 'dark', 0.05).win(u, y - 0.1, 1.7, 2.0, '2x1 dark blue bare', 0.08, 'dark').box(u - 1.5, u + 1.5, y - 0.45, y + 0.6, 0.1, 1.3, 'white'); wins(f, [u - 2.8, u + 2.8], 1.2, 1.1, 1.3, '1x2 white sill'); wins(f, [u - 2.8, u + 2.8], 3.9, 1.1, 1.3, '1x2 white sill'); }
      f.box(-h, -2, 0, 1.1, 5.4, 5.8, 'concrete').box(2, h, 0, 1.1, 5.4, 5.8, 'concrete'); for (const u of [-3.4, 3.4]) f.box(u - 1.2, u + 1.2, 0, 1.3, 4.2, 6.2, 'concrete').box(u - 1, u + 1, 1.2, 1.6, 4.4, 6, 'green');
    },
  } },
  'TownePlace Suites': { wall: 'brick', roof: [2, 2], cornice: [0.7, 0.6, 'cream'], corniceFrom: 22, faces: {
    'S#0': (f) => { // Green Street: a tall strip of glass, shops with awnings at the foot
      const h = f.L / 2; f.box(-h, h, 4.6, 5.3, 0, 0.35, 'smooth').patch(-h + 3, -h + 5.4, 6, 23, 'glass', 0.07); for (let y = 6; y < 23; y += 2.4) f.box(-h + 3, -h + 5.4, y, y + 0.2, 0, 0.14, 'cream'); f.box(-h + 2.8, -h + 3, 5.3, 23.2, 0, 0.2, 'cream').box(-h + 5.4, -h + 5.6, 5.3, 23.2, 0, 0.2, 'cream');
      for (const y of [6.4, 9.6, 12.8, 16, 19.2]) f.groups([-2.6, 3.4, 9.6], 2, y, 1.8, 1.4, 1.6, '1x2 white lintel'); for (const u of f.spread(5)) f.win(u, 0.4, 3.6, 3.2, '3x2 dark blue bare').slab([[u - 2, 3.3], [u + 2, 3.3], [u + 2, 4.1], [u - 2, 4.1]], 0, 1.1, 'dark');
    },
    'W#0': (f) => { const h = f.L / 2; for (const y of [3.2, 6.4, 9.6, 12.8, 16, 19.2]) f.groups(span(5, 5.6, -h + 15), 2, y, 1.8, 1.4, 1.6, '1x2 white lintel'); f.box(h - 13, h, 0, 24.6, 0, 0.35, 'brick').box(h - 13.2, h + 0.3, 24.2, 24.9, 0, 0.8, 'cream').patch(h - 9.6, h - 3.4, 20.2, 22, 'dark', 0.4); },
  } },
  'Smile Student Living': { wall: 'greypanel', roof: [2, 2], faces: {
    'E#0': (f) => { // Wright Street: glass with tall red strips
      const h = f.L / 2, t = f.eave(); f.patch(-h, h, 0, t, 'iron', 0.04); glaze(f, -h + 0.4, h - 0.4, 0.3, 5.6, 12, '1x3 grey blue bare', 'iron', 0.1); for (let y = 6.4; y + 2.6 < t; y += 2.8) f.row(y, 2.3, 1.7, f.L / 12, '1x2 grey blue bare', { n: 12, d: 0.1, look: 'greyl' }); f.box(-h, h, 5.8, 6.3, 0, 0.4, 'dkgrey').box(-h, h, t - 0.5, t + 0.1, 0, 0.5, 'dkgrey').box(-h, -h + 0.5, 0, t, 0, 0.5, 'dkgrey').box(h - 0.5, h, 0, t, 0, 0.5, 'dkgrey');
      for (const u of [-8.4, -4.2, 2.1, 6.3]) f.box(u - 0.6, u + 0.6, 6.3, t - 0.5, 0, 0.35, 'red');
    },
    'N#0 N#1': (f) => { // bands of pale and dark panels
      const h = f.L / 2, t = f.eave(), n = Math.round(f.L / 3.4); for (let y = 3.6, k = 0; y + 2.6 < t; y += 2.8, k++) { f.box(-h, h, y + 1.9, y + 2.7, 0, 0.12, k % 2 ? 'greyl' : 'whitep').row(y + 0.1, 1.7, 2.0, f.L / n, '2x1 grey blue bare', { n, d: 0.1, look: 'midgrey' }); for (let i = k % 3; i < n; i += 3) f.box(-h + ((i + 0.5) * f.L) / n - 1.3, -h + ((i + 0.5) * f.L) / n + 1.3, y - 0.2, y + 0.75, 0.2, 0.9, 'greyl'); }
      f.box(-h, h, 0, 3.4, 0, 0.1, 'dkgrey');
    },
  } },
};

// ---------- Shops and restaurants ----------
const SHOPS = {
  'Legends': { wall: 'stucco', roof: [2, 2], faces: {
    'S#0': (f) => { // navy and orange trim, striped awnings, a taller corner with the entrance
      const h = f.L / 2; f.box(-h, 4.6, 4.2, 4.7, 0, 0.35, 'navy').box(-h, 4.6, 3.9, 4.15, 0, 0.25, 'orange'); for (const u of [-7.8, -3, 1.8]) { f.win(u, 0.7, 3.8, 1.7, '3x1 dark blue bare'); f.slab([[u - 2.1, 2.4], [u + 2.1, 2.4], [u + 2.1, 3.4], [u - 2.1, 3.4]], 0, 1.1, 'navy'); for (let i = 0; i < 4; i++) f.box(u - 1.8 + i * 1.1, u - 1.35 + i * 1.1, 2.38, 3.42, 0.2, 1.14, 'orange'); }
      f.box(4.6, h + 0.2, 0, 6.6, -5, 0.5, 'cream').box(4.4, h + 0.4, 6.4, 6.9, -5.2, 0.8, 'navy').box(4.5, h + 0.3, 6.1, 6.35, -5.1, 0.6, 'orange').win(7.6, 0.2, 2.6, 2.5, '2x2 buff door', 0.56, 'cream').box(6, 9.2, 3.0, 4.2, 0.5, 0.65, 'white'); for (const u of [5.2, h - 0.6]) f.box(u - 0.35, u + 0.35, 0, 4.4, 0.4, 0.85, 'navy').box(u - 0.15, u + 0.15, 0.5, 3.9, 0.8, 0.95, 'orange');
    },
  } },
  'The Red Lion': { wall: 'stucco', roof: [5, 5], faces: {
    'N#0': (f) => { // plaster and dark timbers, a small gable over the way in
      const h = f.L / 2; f.box(-h, h, 4.0, 4.8, 0, 0.6, 'shingle').timber(-3, 3, 0, 3.6, 6, 'white', 'dark', 0.5).win(0, 0.1, 1.7, 2.4, '2x2 dark door', 0.58, 'white'); peak(f, -3.4, 3.4, 3.6, 2.6, 'white', 'dark', 0.6); wins(f, [-7, 7], 1.2, 2.4, 1.3, '3x2 dark bare');
    },
  } },
  'Timpones': { wall: 'buff', roof: [2, 5], faces: {
    'W#0': (f) => { // tan brick under a deep shingled hood with one big triangular window
      const h = f.L / 2; f.slab([[-h, 3.1], [h, 3.1], [h, 7.0], [-h, 7.0]], 0, 0.6, 'shingle').box(-h, h, 2.95, 3.15, 0, 0.9, 'dark').win(3, 0.7, 5.6, 2.2, '5x3 dark blue bare').slab([[0, 3.9], [6, 3.9], [3, 6.8]], 0.5, 0.95, 'dark').slab([[0.8, 4.15], [5.2, 4.15], [3, 6.3]], 0.9, 1.0, 'glass').box(-4.4, -0.6, 2.0, 2.5, 0, 0.12, 'dark').win(-8, 0.1, 1.2, 2.4, '1x2 dark door');
    },
  } },
  'The Bread Company': { wall: 'stucco', roof: [2, 2], faces: {
    'W#0': (f) => { // cream wall, black awnings, red woodwork
      const hood = (a, b) => f.slab([[a, 2.6], [b, 2.6], [b - 0.2, 3.9], [a + 0.2, 3.9]], 0, 1.2, 'dark'); f.patch(-5.2, 5.2, 0.1, 2.7, 'red', 0.05); f.win(-3.7, 0.8, 2.2, 1.7, '2x1 dark blue bare', 0.09, 'red').win(0, 0.1, 3.2, 2.5, '4x2 dark blue door', 0.09, 'red').win(3.8, 0.7, 1.9, 1.8, '2x2 dark blue bare', 0.09, 'red'); hood(-5.4, 5.4); for (const u of [-7.6, 7.6]) { f.win(u, 0.1, 1.3, 2.5, '1x1 red door'); hood(u - 1.1, u + 1.1); } f.win(0, 4.6, 1.2, 0.6, '4x1 dark bare');
    },
  } },
  'Walgreens': { wall: 'buff', roof: [2, 2], faces: {
    'N#0': (f) => { const h = f.L / 2; f.box(-h, h, 3.7, 6.3, 0, 0.45, 'cream').box(-3.6, 3.6, 4.4, 5.5, 0.45, 0.55, 'red').win(0, 0.1, 3.2, 2.7, '4x2 dark blue door'); wins(f, [-6.4, 6.4], 1.2, 5.4, 1.4, '5x1 dark blue bare'); wins(f, [10.8], 1.2, 2.6, 1.4, '2x1 dark blue bare'); },
  } },
  "Raising Cane's": { wall: 'brick', roof: [2, 2], faces: {
    'N#0': (f) => { // a covered porch with a deck on top, a plaster tower with the sign, brick beside it
      const h = f.L / 2; f.patch(-h + 0.3, 2.4, 0.2, 4.0, 'dark', 0.05); f.row(0.3, 3.4, 2.2, 2.6, '2x3 dark blue bare', { from: -h + 0.4, to: 2.4, d: 0.1, look: 'brick' }).box(-h - 0.1, 2.5, 4.2, 5.2, 0, 2.2, 'iron').rail(-h, 2.4, 5.3, 2.0, 'iron', 1.0); for (const u of [-h + 0.4, -4.4, 0]) f.box(u - 0.18, u + 0.18, 0, 4.2, 1.7, 2.1, 'iron');
      f.box(-h, 2.4, 5.6, 8.4, 0, 0.1, 'cream').box(2.5, 6.2, 0, 10.6, -3.6, 0.5, 'cream').box(2.3, 6.4, 10.4, 10.8, -3.8, 0.7, 'iron').box(3.0, 5.7, 7.6, 9.2, 0.5, 0.7, 'red').box(3.2, 5.5, 0, 6.8, 0.5, 0.6, 'dkgrey').win(4.35, 0.2, 1.7, 2.8, '2x2 dark blue door', 0.66, 'dkgrey').win(7.9, 0.6, 1.9, 3.4, '2x4 dark blue bare');
    },
  } },
};

export const HOUSES = { ...GREEK, ...CAMPUS, ...CAMPUS2, ...FLATS, ...SHOPS };
