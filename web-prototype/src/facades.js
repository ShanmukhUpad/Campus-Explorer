// What is on the walls of real campus buildings, read off photographs (sources: data/facade_photos.json).
//
// Each entry dresses the building's measured walls; heights and widths come from the lidar scan and the map, the photo
// says what goes where. Sides no photo shows are left plain on purpose: please don't fill them with guesses.
//
// name: {
//   wall:     wall material seen in the photo (keys of WALL_PAINT in campus.js)
//   base:     [height, look]           stone foot all round      belts: [[y, height, look]]   stone bands all round
//   cornice:  [height, how far out, look] along every roof edge   chimneys: look (positions come from data/chimneys.json)
//   faces:    { which walls: (f) => ... }   'E' faces east, 'E>30' and longer than 30 m, 'E<9' shorter, 'E#0' the longest
//             facing east; several with spaces between. The first key that fits a wall is used.
//   extra:    (at, kit) => ...   parts away from the outer wall; at(x, z, direction, width, top) gives a face to draw on
//   roof:     [flat, sloped] roof paint seen in the photo, where the aerial picture misleads (numbers of ROOF_PAINT)
//   height:   wall height, for the buildings the scan could not measure as a whole
//   eave:     height of the roof edge, where the scan shows one that is the same all round (edge points within 3.5 m of it are set to it)
//   lift:     (x, y, z) => new roof height (chimney tops too), where the scan counted from other ground than the front stands on, or the baked roof is off
//   same:     a side no photo shows that is drawn like the one opposite (said on the info card)
// }
// On a face: u runs left to right as you look at it (0 = middle), y is up, d is how far it sticks out. See facadekit.js.

import * as THREE from 'three';
import { TOWERS } from './towers.js';
import { MORE } from './morefacades.js';
import { SOUTH } from './southfacades.js';
import { VENUES } from './venues.js';
import { FOUND } from './foundfacades.js';
import { HOUSES } from './housefacades.js';

const span = (n, p) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * p); // n positions, p apart, centred
const each = (...rows) => (f) => { for (const r of rows) f.row(...r); };            // just rows of windows

/** The front of a building: found by the first corner of its outline ("@x,z", for buildings without a name of their own), else by its name. */
export const frontKey = (b) => { const at = `@${Math.round(b.r[0][0])},${Math.round(b.r[0][1])}`; return FACADES[at] ? at : b.n; };

export const FACADES = {
  ...SOUTH, ...VENUES, // everything past the old model's edge
  ...TOWERS, // Campustown's apartment blocks
  ...FOUND, // buildings that were plain until photos turned up: SDRP, ECEB, Nugent, NCSA, IGB and more
  ...HOUSES, // fraternities and sororities, small campus buildings, more apartments and shops
  ...MORE, // engineering campus, Davenport, Krannert Center, residence halls, churches
  // ---------- Main Quad ----------
  // Roof: warm grey, sampled from the user's photo of the Green Street front. (Photos of the 2024-2026 roof works show redder tile, 0x985241; the user wants the grey.)
  // `eave`: the scan has the roof edge at 14.15 m all round. The south block stands on a terrace 0.83 m above the ground the scan counted from (`lift`).
  'Illini Union': { wall: 'brick', roof: [0, 8], eave: 14.15, lift: (x, y, z) => (z < -206 || y < 10 ? y : y - 0.83), cornice: [0.9, 0.5, 'white'], belts: (f) => (f.z0 < -206 ? [[5.65, 0.36]] : [[4.82, 0.36]]), chimneys: 'brick', faces: {
    'N#5': (f) => { // the portico: pairs of columns carrying a balcony
      f.open().box(-7.7, 7.7, 0, 0.15, -5.4, 0.3, 'smooth').columns([-7.35, -6.4, -2.78, -1.82, 1.82, 2.78, 6.4, 7.35], 0.15, 5.1, 0.33, -0.4);
      f.box(-7.8, 7.8, 5.1, 6.05, -5.2, 0.05, 'white').box(-8.1, 8.1, 5.95, 6.2, -5.2, 0.35, 'white').rail(-7.6, 7.6, 6.2, -0.15, 'white', 1.05);
    },
    'E<6 W<6': (f) => { if (f.eave() < 6.6 && f.z0 < -262) f.open(); },
    'S#0': (f) => { // facing the Quad, measured in a photo from the Quad: windows in groups of 3, 6 and 3; below, arched doors at the sides and three wide bays
      const at = [-21.2, -17.6, -14.05, -8.97, -5.38, -1.8, 1.8, 5.38, 8.97, 14.05, 17.6, 21.2];
      for (const u of at) {
        f.win(u, 5.7, 1.2, 2.55, '4x6 white surround').box(u - 0.13, u + 0.13, 8.5, 8.9, 0, 0.05, 'smooth').win(u, 10.05, 1.2, 1.65, '4x4 white surround').box(u - 0.13, u + 0.13, 11.95, 12.6, 0, 0.05, 'smooth');
        if (Math.abs(u) > 12) f.win(u, 0.1, 1.66, 3.42, '4x5 white round surround').box(u - 0.14, u + 0.14, 3.78, 4.4, 0, 0.06, 'smooth');
      }
      for (const u of [-7.2, 0, 7.2]) { // each bay: white posts and beam round three glazed parts, 4, 7 and 4 panes wide
        f.box(u - 3.1, u + 3.1, 0, 4.0, 0, 0.12, 'white').box(u - 3.2, u + 3.2, 3.86, 4.02, 0, 0.24, 'white');
        for (const [a, b, c, w, words] of [[-3.1, -1.3, -2.1, 1.15, '4x6 white bare'], [-1.3, 1.3, 0, 2.16, '7x6 white bare'], [1.3, 3.1, 2.1, 1.15, '4x6 white bare']]) f.strip(u + a, u + b, u + c, b - a, 0.45, w, 3.05, words, 0.14, 2, 'white');
      }
      f.rail(-10.5, 10.5, 5.25, 0.7).box(-10.6, 10.6, 4.95, 5.25, 0, 0.85, 'white'); // the balcony and its brackets
      for (const u of [-10, -8.05, -6.4, -4.44, -2.8, -0.83, 0.83, 2.8, 4.44, 6.4, 8.05, 10]) f.box(u - 0.14, u + 0.14, 4.7, 4.95, 0, 0.6, 'white');
      f.dormers(at, 0.45, 1.1, 1.7, '4x5 white round', { roof: 'uniontile', pediment: 'white', back: 0.3 });
    },
    'S>15': (f) => { f.row(1.3, 2.7, 1.25, 3.5, '3x5 white key', { n: 5 }).row(6.1, 2.4, 1.25, 3.5, '3x4 white key', { n: 5 }).row(10.3, 1.8, 1.25, 3.5, '3x4 white key', { n: 3 }).win(-7, 10.4, 1.3, 1.3, '3x3 white round surround').win(7, 10.4, 1.3, 1.3, '3x3 white round surround').dormers(span(3, 4.2), 0.7, 1.1, 1.5, '3x4 white round', { roof: 'uniontile' }); },
    'N>15': (f) => { // facing Green Street, measured in a photo from across the street
      const x = f.x0 + (f.rx * f.L) / 2, key = (u, y0, y1) => f.box(u - 0.13, u + 0.13, y0, y1, 0, 0.05, 'smooth'), roof = (at) => f.dormers(at, 0.45, 0.95, 1.8, '4x5 white round', { roof: 'uniontile', pediment: 'white', back: 0.3 });
      const three = (u) => { f.win(u, 1.8, 1.2, 2.9, '4x7 white surround').win(u, 6.65, 1.2, 2.6, '4x6 white surround').win(u, 11.08, 1.2, 1.65, '4x4 white surround'); key(u, 4.93, 5.65); key(u, 12.95, 13.3); };
      if (f.z0 > -206) { f.row(1.3, 2.7, 1.25, 3.5, '3x5 white key').row(6.1, 2.4, 1.25, 3.5, '3x4 white key').row(10.3, 1.8, 1.25, 3.5, '3x4 white key').dormers(span(4, 4), 0.8, 1.1, 1.5, '3x4 white round', { roof: 'uniontile' }); return; } // the south block's back: no photo of it, sizes as on the other sides
      if (x > 25) { // east pavilion: three tall arched windows over white panels
        f.box(-f.L / 2, f.L / 2, 0, 0.5, 0, 0.08, 'stone');
        for (const u of [-4.76, 0, 4.76]) { f.win(u, 1.45, 1.2, 2.95, '4x7 white surround').win(u, 7.05, 1.9, 4.42, '5x7 white round surround').box(u - 1.12, u + 1.12, 6.01, 6.86, 0, 0.06, 'white'); key(u, 4.62, 5.65); }
        roof([-3.65, 0, 3.65]);
      } else if (x < -30) { // west pavilion: round windows at the ends of the top row
        f.box(-f.L / 2, f.L / 2, 0, 0.5, 0, 0.08, 'stone');
        for (const u of [-5.6, -1.87, 1.87, 5.6]) {
          if (Math.abs(u) < 2) { three(u); continue; }
          f.win(u, 1.8, 1.2, 2.9, '4x7 white surround').win(u, 6.65, 1.2, 2.6, '4x6 white surround').win(u, 11.23, 1.2, 1.2, '4x4 white round surround'); key(u, 4.93, 5.65); key(u, 12.66, 12.9); key(u, 10.76, 11.0);
          for (const s of [-0.95, 0.95]) f.box(u + s - 0.12, u + s + 0.12, 11.7, 11.96, 0, 0.05, 'smooth');
        }
        roof([-3.5, 0, 3.5]);
      } else { const at = [10.3, 14.5, 18.7, 22.85].map((d) => (x > 0 ? -1 : 1) * (d - Math.abs(x + 2.1))); at.forEach(three); roof(at); } // the two long walls beside the portico
    },
    'E>7': (f) => { if (f.L > 8 || f.z0 > -262) return; f.win(0, 1.8, 1.2, 2.9, '4x7 white surround').win(0, 6.65, 1.2, 2.6, '4x6 white surround').win(0, 11.08, 1.2, 1.65, '4x4 white surround'); }, // the west pavilion's narrow side, seen at a slant in the same photo
  }, extra: (at, k) => {
    const c = at(-2, -266.9, 'N', 14.8, 14.2);
    c.fill(0, 14.2, 0.1).belt(13.4, 0.8, 0.5, 'white'); for (const u of [-4.6, 0, 4.6]) c.win(u, 0.15, 2.1, 4.0, '4x4 white round surround door', 0.15).win(u, 6.85, 1.2, 2.5, '4x6 white surround', 0.15).win(u, 11.08, 1.2, 1.65, '4x4 white surround', 0.15).box(u - 0.75, u + 0.75, 10, 10.55, 0.1, 0.15, 'smooth').box(u - 0.13, u + 0.13, 12.95, 13.3, 0.1, 0.15, 'smooth');
    c.gable(-7.75, 7.75, 14.2, 3.95, -2, 0.12, 'white').put(ring(1.15, 0.1).translate(0, 15.7, 0.16), 'smooth').put(disc(0.5).translate(0, 15.7, 0.14), 'glass').put(ring(0.52, 0.07).translate(0, 15.7, 0.16), 'smooth').put(ring(0.24, 0.025).translate(0, 15.7, 0.16), 'white').box(-0.5, 0.5, 15.68, 15.72, 0.13, 0.17, 'white').box(-0.02, 0.02, 15.2, 16.2, 0.13, 0.17, 'white');
    // Two clock cupolas, at the spots and heights the scan shows: over the south block (closed) and the north block (open).
    for (const [x, z, y, open] of [[-0.4, -186.2, 23.2, false], [-1.6, -254.4, 21, true]]) {
      const q = (w, y0, y1, look) => k.add(box(w, y1 - y0, w).translate(x, y + (y0 + y1) / 2, z), look), t = (r0, r1, y0, y1, look) => k.add(tube(r0, r1, y1 - y0, 8).translate(x, y + (y0 + y1) / 2, z), look);
      q(3.75, 0, 3.6, 'white'); q(4.25, 3.6, 4.1, 'white'); if (open) { t(1.72, 1.72, 7.05, 8.2, 'white'); t(0.5, 0.22, 5.7, 6.5, 'iron'); t(0.05, 0.05, 6.5, 7.1, 'iron'); } else t(1.52, 1.48, 4.1, 8.2, 'white'); // the north one is open and has a bell
      t(2.05, 2.15, 8.2, 8.55, 'white');
      [[0, 2.2], [0.4, 1.87], [0.9, 1.5], [1.45, 1.3], [2, 1.03], [2.35, 0.6], [2.5, 0.2]].forEach(([h, r], i, p) => { if (i) t(p[i - 1][1], r, 8.55 + p[i - 1][0], 8.55 + h, 'uniontile'); }); // bell-shaped roof; its top is where the scan has it, too
      k.add(new THREE.SphereGeometry(0.3, 10, 8).translate(x, y + 11.3, z), 'copper'); t(0.06, 0.03, 11.5, 14.9, 'iron');
      if (open) for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * 2 * Math.PI; k.add(tube(0.3, 0.3, 3, 8).translate(x + 1.5 * Math.sin(a), y + 5.6, z + 1.5 * Math.cos(a)), 'white'); }
      for (const [d, a, b] of [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['W', -1, 0]]) { at(x + a * 1.8, z + b * 1.8, d, 3.6, y + 4).put(disc(0.72).translate(0, y + (open ? 2.88 : 2.1), 0.1), 'clock'); if (!open) at(x + a * 1.4, z + b * 1.4, d, 2, y + 9).win(0, y + 4.4, 0.95, 3.1, '2x4 white round', 0.06, 'white'); }
    }
  } },

  'Altgeld Hall': { wall: 'sandstone', cornice: [0.4, 0.35, 'sandstone'], faces: {
    'N#0': (f) => { // bell tower on the left, gabled entrance block on the right
      belfry(f, -7.0); f.win(-7, 7.6, 1.5, 2.6, '1x2 dark round brick');
      f.groups([0.6, 4.2, 7.8], 2, 7.9, 2.6, 0.95, 1.15, '1x2 dark round brick').belt(7.0, 0.35, 0.15, 'sandstone', -2.6, 10.4);
      f.gable(-2.6, 10.4, 17.4, 4.6, -1, 0.15, 'sandstone', null).box(-2.8, 10.6, 13.2, 13.5, 0, 0.2, 'sandstone').row(14, 2.2, 0.7, 1.15, '1x1 dark round', { n: 4, from: 1.9, to: 6.5 });
      f.arcade(1.3, 7.1, 0, 6.4, [[4.2, 3.4, 5.2]], 0, 0.6, 'sandstone').win(4.2, 0.4, 3.4, 4.8, '4x4 wood round door').win(-0.9, 2.2, 1, 2, '1x2 dark').win(9, 2.2, 1, 2, '1x2 dark');
      f.tube(10.6, 0.2, 0, 15, 1.9, 1.9, 'sandstone', 18).tube(10.6, 0.2, 15, 18.6, 2.25, 0.05, 'slate', 18);
    },
    'E#2': (f) => belfry(f, 0),
    'E#1 E#0': (f) => f.row(1.0, 1.5, 1.25, 2.9, '1x2 white').row(4.4, 3.2, 1.25, 2.9, '1x2 white round surround').row(9.3, 2.6, 1.25, 2.9, '1x2 white lintel').belt(8.6, 0.3, 0.12, 'sandstone'),
    'W#0': (f) => f.row(1.4, 2.4, 0.9, 3.4, '1x2 white').row(4.4, 2.5, 0.9, 3.4, '1x2 white').row(7.4, 2.6, 0.9, 3.4, '1x2 white round').belt(3.9, 0.25, 0.12, 'sandstone'),
    'W#2': (f) => { f.groups([-3.6, 0, 3.6], 1, 3.6, 4.0, 1.9, 2.4, '2x3 white round brick').groups([-3.6, 0, 3.6], 2, 8.8, 2.5, 1.0, 1.1, '1x2 white').belt(8.0, 0.35, 0.15, 'sandstone'); },
  }, extra: (at, k) => {
    k.add(tube(2.7, 2.7, 17.6, 8).translate(-109, 8.8, -197.6), 'sandstone'); k.add(tube(3.1, 3.1, 0.4, 8).translate(-109, 13.6, -197.6), 'sandstone'); k.add(tube(3.0, 0.05, 4.4, 8).translate(-109, 19.8, -197.6), 'tile'); // stair turret
    for (const [x, z] of [[-86.7, -239.1], [-93.4, -239.1], [-86.7, -232.9], [-93.4, -232.9]]) { k.add(tube(0.75, 0.75, 13, 12).translate(x, 26, z), 'sandstone'); k.add(tube(0.95, 0.04, 2.8, 12).translate(x, 33.9, z), 'smooth'); }
  } },

  'Lincoln Hall': { wall: 'brick', base: [1.1], faces: {
    'E': (f) => {
      const at = span(11, 6.1); f.groups(at, 3, 1.5, 2.3, 1.1, 1.35, '1x2 white', { skip: [] }).belt(4.7, 0.5, 0.35, 'smooth').belt(5.2, 0.2, 0.5, 'smooth');
      for (const u of at) { f.box(u - 2.15, u + 2.15, 5.9, 14.2, 0, 0.16, 'smooth'); f.box(u - 1.95, u + 1.95, 9.15, 10.55, 0.16, 0.26, 'stone'); }
      f.groups(at, 3, 6.3, 2.75, 1.1, 1.25, '1x2 dark', { d: 0.2, look: 'smooth' }).groups(at, 3, 10.75, 2.95, 1.1, 1.25, '1x2 dark', { d: 0.2, look: 'smooth' }); copperEaves(f);
      f.door(0, 0.5, 2.2, 3.6, '2x4 wood door', { side: 0.8, over: 0.5 });
    },
    'S': (f) => {
      f.row(1.9, 1.7, 1.1, 4.4, '1x2 dark lintel').belt(4.7, 0.5, 0.2, 'smooth').row(6.1, 2.4, 1.2, 4.4, '1x2 dark key').row(10.8, 2.5, 1.2, 4.4, '1x2 dark key'); copperEaves(f);
      f.arcade(-4.6, 4.6, 0, 4.9, [[0, 4.2, 4.1]], 3.4, 4.1, 'brick').box(-4.6, -4, 0, 4.9, 0, 3.6, 'brick').box(4, 4.6, 0, 4.9, 0, 3.6, 'brick').box(-4.9, 4.9, 4.9, 5.5, 0, 4.4, 'smooth').win(0, 0.1, 2.2, 3, '2x4 dark door', 0.12);
    },
    'N': copperEaves, 'W': copperEaves,
  } },

  'English Building': { wall: 'brick', cornice: [0.7, 0.5, 'white'], chimneys: 'brick', faces: {
    'E#0': (f) => { // colonnade between the two pedimented pavilions
      f.box(-14.3, 6.2, 0, 0.9, 0, 2.4, 'smooth').columns(span(8, 2.75).map((u) => u - 4), 0.9, 8.9, 0.45, 1.7).box(-14.3, 6.2, 8.9, 10.6, 0, 2.3, 'white').box(-14.6, 6.4, 10.6, 11.0, 0, 2.7, 'white');
      f.row(1.6, 2.6, 1.3, 2.75, '2x3 white round', { n: 7, from: -13.6, to: 5.6 }).row(5.6, 2.5, 1.3, 2.75, '2x4 white', { n: 7, from: -13.6, to: 5.6 }).dormers([-11.5, -7.5, -3.5, 0.5, 4.5], 1.0, 1.1, 1.5, '2x3 white round', { back: 0.6 });
      pavilion(f, 10.3, 7.6);
    },
    'E#1': (f) => pavilion(f, 6.6, 7.4), // the pavilion nearest the Quad path
    'E#2': (f) => f.row(1.6, 2.4, 1.3, 3.2, '2x4 white lintel').row(5.8, 2.4, 1.3, 3.2, '2x4 white lintel').row(9.8, 1.9, 1.3, 3.2, '2x4 white lintel'),
  } },

  'Henry Administration Building': { wall: 'brick', cornice: [0.7, 0.6, 'smooth'], faces: {
    'E#0': (f) => {
      f.box(-22.3, 22.3, 0, 5.0, 0, 0.2, 'stone').belt(5.0, 0.45, 0.4, 'smooth').row(1.7, 2.3, 1.5, 3.5, '1x2 dark', { n: 13, skip: [5, 6, 7], d: 0.25, look: 'stone' });
      f.row(6.3, 2.4, 1.5, 3.5, '1x2 white lintel', { n: 13 }).row(10.6, 2.3, 1.5, 3.5, '1x2 white lintel', { n: 13 });
      for (const u of [-3.1, 0, 3.1]) f.win(u, 0.9, 1.9, 3.4, '2x4 red door', 0.28, 'stone'); for (const u of [-4.7, -1.55, 1.55, 4.7]) f.box(u - 0.4, u + 0.4, 0.9, 4.9, 0.2, 0.55, 'smooth');
      f.box(-5.5, 5.5, 0, 0.9, 0.2, 1.8, 'smooth').steps(-5.5, 5.5, 0.9, 1.8);
      for (const u of [-6.6, 6.6]) f.tube(u, 3, 0, 4.3, 0.55, 0.4, 'copper', 4).tube(u, 3, 4.3, 4.6, 0.7, 0.7, 'copper', 4).ball(u - 0.45, 4.9, 3, 0.25, 'lamp').ball(u + 0.45, 4.9, 3, 0.25, 'lamp');
    },
  } },

  'Noyes Laboratory': { wall: 'brick', cornice: [0.7, 0.55, 'copper'], base: [1.3], faces: {
    'E#0': (f) => { // William Albert Noyes entrance
      f.box(-10.4, 10.4, 0, 6.3, 0, 0.18, 'stone').arcade(-4.2, 4.2, 0, 7.4, [[0, 5.6, 5.4]], 0.1, 1.3, 'stone').box(-4, 4, 7.4, 9.2, 0.1, 1.2, 'smooth').box(-4.3, 4.3, 9.2, 9.5, 0.1, 1.4, 'smooth');
      f.win(0, 1.4, 5.6, 4.0, '5x3 wood round door', 0.28, 'stone').box(-2.8, 2.8, 0, 1.4, 0.15, 1.0, 'smooth').steps(-2.8, 2.8, 1.4, 1.0).tube(-4.2, 1.1, 6, 10, 0.5, 0.5, 'smooth').tube(4.2, 1.1, 6, 10, 0.5, 0.5, 'smooth');
      f.groups([-7.2, 7.2], 3, 2.9, 2.9, 1.05, 1.5, '1x2 dark round surround', { d: 0.24, look: 'stone' });
      f.groups([-7, 0, 7], 3, 9.6, 2.7, 1.35, 1.75, '1x2 white round brick').groups([-7, 0, 7], 3, 14.0, 2.5, 1.35, 1.75, '1x2 white round brick').belt(9.0, 0.3, 0.12, 'smooth', -10.4, -4.4).belt(9.0, 0.3, 0.12, 'smooth', 4.4, 10.4).belt(13.4, 0.25, 0.12);
    },
    'W#0': (f) => f.row(2.0, 2.4, 1.3, 2.4, '1x2 white lintel').groups([-7, 0, 7], 3, 6.3, 2.7, 1.35, 1.75, '1x2 white round brick').groups([-7, 0, 7], 3, 10.6, 2.5, 1.35, 1.75, '1x2 white round brick'),
    'E>7': (f) => f.row(2.4, 2.3, 1.3, 2.3, '1x2 white lintel').row(7.2, 2.7, 1.3, 2.3, '1x2 white round brick').row(11.8, 2.5, 1.3, 2.3, '1x2 white round brick').belt(6.6, 0.25, 0.1),
  } },

  'Natural History Building': { wall: 'brick', base: [2.0], belts: [[2.0, 0.9]], cornice: [0.6, 0.6, 'dark'], chimneys: 'brick', faces: {
    'E': (f) => {
      f.row(0.5, 0.9, 1.1, 3.3, '1x1 dark', { d: 0.17, look: 'stone' }).row(3.8, 2.9, 1.25, 3.3, '2x2 green lintel', { skip: [12] }).row(8.6, 2.9, 1.25, 3.3, '2x2 green seg lintel');
      f.arcade(-3.4, 3.4, 0, 7.9, [[0, 3.6, 6.8]], 0, 0.45, 'smooth').win(0, 1.8, 3.4, 5.0, '4x4 green round door', 0.14, 'smooth').box(-1.8, 1.8, 0, 1.8, 0, 1.3, 'smooth').steps(-1.8, 1.8, 1.8, 1.3);
      f.row(12.4, 0.9, 1.0, 1.5, '1x1 dark surround', { n: 5, from: -3.6, to: 3.6 }); for (const [u, w] of [[0, 8.4], [-36, 9.6], [36, 9.6]]) steepGable(f, u, w);
      f.dormers([-22, -14, 14, 22], 1.4, 2.6, 1.5, '3x2 white', { roof: 'slate', shape: 'flat', back: 1.4 });
    },
    'N': (f) => { f.row(0.5, 0.9, 1.1, 3.0, '1x1 dark', { d: 0.17, look: 'stone' }).row(3.8, 2.9, 1.25, 3.0, '2x2 green lintel').row(8.6, 2.9, 1.25, 3.0, '2x2 green seg lintel'); if (f.L < 9) steepGable(f, 0, f.L - 0.6); },
  } },

  // ---------- South Quad and the Library ----------
  'Main Library': { wall: 'brick', roof: [6, 6], base: [0.9], cornice: [0.8, 0.6, 'smooth'], chimneys: 'brick', faces: {
    'E>50': (f) => {
      f.row(1.9, 2.7, 1.9, 6.9, '5x5 white surround', { n: 13, skip: [5, 6, 7] }).belt(6.3, 0.4, 0.12).row(8.0, 5.4, 2.7, 6.9, '4x6 white round surround', { n: 13 }).dormers(span(13, 6.9), 1.1, 1.7, 1.9, '4x4 white', { roof: 'greenslate', shape: 'curve', back: 0.7 });
      for (const u of [-6.9, 0, 6.9]) { f.arcade(u - 2.3, u + 2.3, 0.9, 7.6, [[u, 2.7, 5.4]], 0, 0.5, 'smooth').box(u - 1.8, u + 1.8, 7.0, 7.8, 0.4, 0.75, 'smooth').win(u, 0.9, 2.6, 4.45, '4x5 dark round door', 0.12, 'dark'); }
      f.box(-10.5, 10.5, 0, 0.9, 0, 2.6, 'smooth').steps(-10.5, 10.5, 0.9, 2.6); for (const u of [-9.9, -3.45, 3.45, 9.9]) f.box(u - 0.18, u + 0.18, 3.6, 4.5, 0.3, 0.65, 'iron').ball(u, 4.05, 0.7, 0.2, 'lamp');
      for (const u of [-3.45, 3.45]) f.box(u - 0.7, u + 0.7, 9.6, 11.6, 0, 0.18, 'smooth');
    },
    'N#4 S#4': (f) => libraryCentre(f),
    'N>14 S>14': (f) => f.row(1.9, 2.6, 1.5, 3.6, '4x4 white key').row(7.0, 3.0, 1.5, 3.6, '4x5 white seg brick').row(12.0, 2.2, 1.5, 3.6, '4x4 white key').belt(6.3, 0.35, 0.12).belt(11.4, 0.25, 0.1).dormers(f.L > 20 ? span(Math.floor(f.L / 7), 6.6) : [0], 1.0, 1.7, 1.8, '4x4 white', { roof: 'greenslate', shape: 'curve', back: 1.4 }),
  } },

  'David Kinley Hall': kinley('E', 'N'),
  'Mumford Hall': kinley('W'),

  'Gregory Hall': { wall: 'brick', base: [1.2, 'brick'], cornice: [0.8, 0.6, 'smooth'], chimneys: 'brick', faces: {
    'E#0': (f) => {
      f.row(2.6, 2.6, 1.5, 3.9, '4x4 white key', { n: 11, skip: [5] }).belt(6.6, 0.35, 0.12).row(8.0, 2.9, 1.5, 3.9, '4x5 white seg brick', { n: 11 }).belt(12.4, 0.3, 0.1).row(12.9, 2.2, 1.5, 3.9, '4x4 white key', { n: 11 }).quoins('brick');
      f.door(0, 1.4, 2.2, 4.0, '4x4 green round door', { side: 1.0, over: 1.0, d: 0.45, hood: true }).box(-1.4, 1.4, 6.9, 11.8, 0, 0.18, 'smooth').win(0, 7.8, 1.6, 3.0, '4x5 white', 0.22, 'smooth').win(0, 17.2, 1.2, 1.2, '2x2 white round surround', 0.1);
    },
  } },

  'Smith Memorial Hall': { wall: 'brick', base: [1.5], cornice: [0.5, 0.6, 'smooth'], faces: {
    'E#0': (f) => { // recital hall front: four columns between brick piers
      f.box(-9.45, 9.45, 11.4, 13.3, 0, 0.9, 'stone').box(-9.7, 9.7, 13.3, 13.7, 0, 1.3, 'smooth').box(-9.45, 9.45, 13.7, 16.2, 0, 0.7, 'stone').gable(-9.6, 9.6, 16.5, 2.4, -1, 0.75, 'stone', 'smooth').put(ring(0.7, 0.12).translate(0, 17.3, 0.85), 'smooth');
      for (const s of [-1, 1]) f.box(Math.min(s * 6.7, s * 9.45), Math.max(s * 6.7, s * 9.45), 1.5, 11.4, 0, 0.75, 'brick').put(ring(0.5, 0.1).translate(s * 7.7, 15, 0.75), 'smooth');
      f.box(-9.5, 9.5, 0, 1.5, 0, 1.5, 'smooth').columns([-5.9, -1.97, 1.97, 5.9], 1.5, 11.4, 0.52, 0.7, 'smooth').steps(-6.6, 6.6, 1.5, 1.5);
      for (const u of [-3.93, 0, 3.93]) f.win(u, 1.5, 1.8, 3.4, '2x4 dark door surround', 0.06).win(u, 7.0, 2.4, 3.2, '4x4 dark sill', 0.06);
    },
    'E<11': (f) => f.box(-f.L / 2, f.L / 2, 11.4, 13.0, 0, 0.12, 'stone').box(-2.2, 2.2, 8.6, 11.0, 0, 0.14, 'stone').belt(7.6, 0.25, 0.08),
    'N>30 S>30': (f) => {
      f.groups([-19, -14, -9, 9, 14, 19], 1, 2.2, 3.2, 2.4, 3, '2x3 white sill').groups([-19, -14, -9, 9, 14, 19], 1, 7.6, 3.2, 2.4, 3, '2x3 white sill').box(-6, 6, 11.4, 13.1, 0, 1.0, 'stone').box(-6.4, 6.4, 13.1, 13.7, 0, 1.4, 'smooth').box(-4.4, 4.4, 13.7, 14.6, 0, 0.8, 'stone');
      for (const s of [-1, 1]) f.box(Math.min(s * 3.6, s * 5.9), Math.max(s * 3.6, s * 5.9), 1.2, 11.4, 0, 0.9, 'brick');
      f.box(-6, 6, 0, 1.2, 0, 1.4, 'smooth').columns([-2.8, 2.8], 1.2, 11.4, 0.55, 0.65, 'smooth').box(-2.1, 2.1, 1.2, 11.2, 0, 0.1, 'bronze').win(0, 6.0, 3.2, 3.6, '6x5 dark bare', 0.14, 'bronze').win(0, 10.0, 3.2, 1.0, '6x2 dark bare', 0.14, 'bronze').win(0, 1.2, 1.7, 2.9, '2x4 dark door', 0.14, 'bronze').steps(-3.4, 3.4, 1.2, 1.4);
      f.lamp(-6.4, 3).lamp(6.4, 3);
    },
  } },

  // ---------- Armory, Kenney, Engineering ----------
  'Armory': { wall: 'brick', base: [1.0, 'brick'], cornice: [0.9, 0.45, 'smooth'], faces: {
    'W E': (f) => { if (f.L > 50) { f.row(1.6, 3.9, 2.3, 4.3, '4x5 white round key', { n: 19, skip: [9] }).door(0, 0.1, 3.2, 2.8, '4x3 dark door', { side: 0.2, over: 0.2, look: 'brick' }).win(0, 3.6, 2.6, 1.9, '6x2 dark round brick'); } },
    'N#0': (f) => f.row(1.6, 3.7, 2.2, 5.2, '4x5 white round key', { n: 20 }),
    'S#0': (f) => { f.arcade(-9.5, 9.5, 0, 7.4, [[-5.6, 3.4, 5.4], [0, 3.4, 5.4], [5.6, 3.4, 5.4]], 0, 0.8, 'smooth').box(-9.8, 9.8, 7.4, 8.1, 0, 1.2, 'smooth').box(-9.5, 9.5, 8.1, 10.4, 0, 0.5, 'brick'); for (const u of [-5.6, 0, 5.6]) f.win(u, 0.1, 3.4, 5.3, '4x5 dark round door', 0.1, 'dark'); },
    'N>17': (f) => { const s = f.x0 < -400 ? 1 : -1; f.win(s * 5, 1.6, 2.2, 3.9, '4x5 white round key'); f.arcade(-s * 1.5 - 2.4, -s * 1.5 + 2.4, 0, 6.4, [[-s * 1.5, 2.8, 5.0]], 0, 0.35, 'smooth').win(-s * 1.5, 0.1, 2.8, 4.9, '2x4 dark round door', 0.1, 'dark'); },
  }, extra: (at) => { // the great arched ends of the drill hall
    const P = [11.5, 12.1, 14.9, 17.7, 19.7, 21.3, 22.7, 24, 25.1, 25.9, 26.5, 27.2, 27.8, 28.4, 29, 29.7];
    for (const [x, d] of [[-469.75, 'W'], [-338.9, 'E']]) {
      const f = at(x + (d === 'W' ? -0.9 : 0.9), 292, d, 74, 30);
      f.slab([[36, 7.4], ...P.map((y, i) => [36 - i * 2.4, y + 0.1]), ...[...P].reverse().map((y, i) => [-i * 2.4, y + 0.1]), [-36, 7.4]], -0.3, 0, 'cream');
      f.slab(arc(27, 7.6, 17.4, 0.0), 0, 0.12, 'cream').slab(arcBand(27, 28.6, 7.6, 17.4, 19), 0, 0.5, 'cream');
      for (let i = -5; i <= 5; i++) { const u = i * 4.6, top = 7.6 + 17.4 * Math.sqrt(1 - ((Math.abs(u) + 1.7) / 27) ** 2); if (top - 9 > 2) f.win(u, Math.max(9, top - 12.4), 3.3, Math.min(12.4, top - 9.4), '4x7 white bare', 0.16, 'cream'); }
    }
  } },

  'Kenney Gymnasium': { wall: 'buff', base: [1.7, 'red'], cornice: [0.7, 0.5, 'buff'], chimneys: 'brick', faces: {
    'S#0 N#2': (f) => {
      f.groups(span(3, 4.4), 3, 7.0, 2.3, 1.1, 1.25, '1x2 buff').groups(span(3, 4.4), 3, 10.2, 2.3, 1.1, 1.25, '1x2 buff').gable(-f.L / 2, f.L / 2, 13.8, 3.8, -1, 0.2, 'buff', 'buff').belt(6.0, 0.4, 0.15, 'buff');
      if (f.nz > 0) f.arcade(-2.8, 2.8, 0, 6.0, [[0, 3.6, 4.7]], 0, 0.4, 'buff').win(0, 0.6, 3.5, 4.1, '4x4 wood round door', 0.12).box(-1.8, 1.8, 0, 0.6, 0, 1.2, 'smooth').steps(-1.8, 1.8, 0.6, 1.2).groups([-5.3, 5.3], 2, 2.4, 2.1, 1.0, 1.3, '1x2 buff round brick');
      else f.groups(span(3, 4.4), 3, 2.1, 1.7, 1.1, 1.25, '1x2 buff');
    },
    'S N>16 N#1 E#0 W#0': (f) => f.groups(f.spread(Math.max(1, Math.round(f.L / 4.8))), 1, 5.6, 4.6, 2.9, 3.6, '3x3 buff round brick').groups(f.spread(Math.max(1, Math.round(f.L / 4.8))), 3, 2.2, 1.7, 0.95, 1.1, '1x2 buff'),
  } },

  'Kenney Gymnasium Annex': { wall: 'brick', base: [1.4, 'stone'], cornice: [0.5, 0.5, 'smooth'], faces: {
    'S#2': (f) => f.arcade(-3.7, 3.7, 0, 9.4, [[0, 5.0, 6.8]], 0, 0.6, 'stone').win(0, 0.1, 4.9, 6.6, '5x6 white round door', 0.15, 'stone').gable(-3.9, 3.9, 9.4, 2.6, -1, 0.5, 'brick', 'smooth'),
    'S>10': (f) => f.groups(f.spread(Math.round(f.L / 4.6)), 1, 1.6, 4.0, 2.9, 3.8, '4x4 dark round brick'),
  } },

  'Engineering Hall': { wall: 'orange', cornice: [0.8, 0.8, 'dark'], chimneys: 'orange', faces: {
    'N#0': (f) => {
      f.box(-11.85, 11.85, 0, 4.6, 0, 0.2, 'stone').belt(4.6, 0.4, 0.4, 'smooth').groups([-9, -5.4, 5.4, 9], 1, 1.4, 2, 1.4, 2, '1x2 white', { d: 0.25, look: 'stone' }).door(0, 0.6, 2.4, 3.2, '2x4 wood door', { side: 0.9, d: 0.5, hood: true });
      f.row(5.8, 2.6, 1.7, 4.3, '1x2 white lintel', { n: 5 }).row(9.7, 3.5, 1.8, 4.3, '1x2 blue white round brick', { n: 5 }).belt(14.2, 0.3, 0.2, 'orange').row(14.9, 1.3, 1.2, 4.3, '1x1 white surround', { n: 5 });
    },
    'W#1 E#1': (f) => f.box(-f.L / 2, f.L / 2, 0, 4.6, 0, 0.15, 'stone').row(5.8, 2.6, 1.6, 4.3, '1x2 white lintel', { n: 4 }).row(9.7, 3.5, 1.7, 4.3, '1x2 blue white round brick', { n: 4 }).row(14.9, 1.3, 1.2, 4.3, '1x1 white surround', { n: 4 }),
    'N': (f) => { if (f.L > 15) f.row(1.6, 2.3, 1.5, 3.6, '1x2 white lintel').row(5.8, 2.6, 1.5, 3.6, '1x2 white lintel').row(10, 3.2, 1.6, 3.6, '1x2 blue white round brick').dormers([0], 1.2, 1.6, 1.2, '2x1 white', { look: 'orange' }); },
  } },
  'Harker Hall': { wall: 'brick', base: [3.0], cornice: [0.9, 0.8, 'cream'], faces: {
    'S#0': (f) => {
      f.groups([-2.9, 2.9], 1, 0.9, 1.7, 1.0, 1.4, '1x2 white', { d: 0.17, look: 'stone' }).win(-2.9, 5.0, 0.7, 3.4, '1x2 white').win(2.9, 5.0, 0.7, 3.4, '1x2 white').groups([0], 2, 10.4, 3.2, 1.25, 2.6, '1x2 white round surround');
      f.arcade(-1.6, 1.6, 4.0, 8.2, [[0, 1.8, 7.4, true]], 0, 0.5, 'smooth').box(-1.9, 1.9, 8.2, 8.6, 0, 1.0, 'cream').win(0, 4.0, 1.7, 3.3, '2x4 wood door', 0.12);
      f.box(-1.7, 1.7, 0, 4.0, 0, 1.2, 'stone').steps(-1.5, 1.5, 4.0, 1.2, 20).dormers([0], 1.1, 1.3, 1.9, '1x2 white round', { look: 'cream', back: 0.6 });
      for (const u of [-1.75, 1.75]) f.slab([[u - 0.18, 0], [u + 0.18, 0], [u + 0.18, 4.4], [u - 0.18, 4.4]], 0.4, 1.4, 'smooth');
    },
    'S': (f) => f.groups([0], 2, 0.8, 1.9, 1.1, 1.7, '1x2 white round', { d: 0.17, look: 'stone' }).groups([0], 2, 4.9, 3.0, 1.2, 1.8, '1x2 white round surround').groups([0], 2, 10.0, 3.0, 1.2, 1.8, '1x2 white round surround').dormers([0], 1.1, 1.3, 1.7, '1x2 white round', { look: 'cream', back: 0.6 }),
  } },

  'Everitt Laboratory': { wall: 'brick', cornice: [0.4, 0.2, 'smooth'], faces: {
    'N': (f) => f.row(1.4, 2.0, 1.7, 3.1, '2x3 white').row(5.0, 2.0, 1.7, 3.1, '2x3 white').row(8.5, 2.0, 1.7, 3.1, '2x3 white').row(12.0, 2.0, 1.7, 3.1, '2x3 white'),
  } },

  'Grainger Engineering Library': { wall: 'brick', roof: [7, 7], belts: [[4.6, 0.35]], cornice: [0.9, 0.5, 'white'], chimneys: 'brick', faces: {
    'S#0 S#1': (f) => {
      for (const u of [-8, 0, 8]) f.box(u - 2.3, u + 2.3, 0, 3.4, 0, 0.12, 'brick').win(u, 0.1, 3.9, 3.0, '4x2 dark seg brick', 0.16);
      f.groups([-9, 9], 1, 6.2, 1.5, 1.3, 2, '1x1 green sill').groups([0], 3, 6.2, 1.5, 1.5, 1.9, '1x1 green sill').groups([0], 2, 9.0, 3.2, 2.3, 2.7, '3x4 white surround').dormers([0], 1.2, 4.2, 2.1, '6x3 white round', { look: 'smooth', roof: 'metal', shape: 'curve', back: 1.2 });
    },
    'S#4': (f) => { f.groups([0], 2, 6.4, 6.0, 2.3, 2.8, '4x7 green sill').box(-4.6, 4.6, 0, 0.4, 0, 3.2, 'smooth').columns([-4, -1.4, 1.4, 4], 0.4, 4.4, 0.32, 2.7, 'white').box(-4.6, 4.6, 4.4, 5.3, 0, 3.3, 'white').win(0, 0.4, 4.4, 3.4, '4x3 dark door'); },
    'S>9': (f) => f.groups([f.L * 0.2], 2, 6.4, 6.0, 2.3, 2.8, '4x7 green sill').win(-f.L * 0.32, 7.2, 1.2, 1.6, '1x1 green sill').groups([f.L * 0.2], 2, 1.6, 1.6, 2.3, 2.8, '3x1 green sill'),
  } },

  'Yeh Student Center': { wall: 'brick', faces: {
    'SE E': (f) => f.box(-f.L / 2, f.L / 2, 0, 0.6, 0, 0.2, 'smooth').row(0.7, 3.9, 2.1, 2.14, '2x3 grey bare blue').row(5.0, 3.9, 2.1, 2.14, '2x3 grey bare blue').row(9.3, 3.9, 2.1, 2.14, '2x3 grey bare blue').belt(4.65, 0.3, 0.2, 'silver').belt(8.95, 0.3, 0.2, 'silver'),
  } },

  'Coordinated Science Laboratory': { wall: 'brick', belts: [[4.7, 0.25], [9.1, 0.25], [13.5, 0.25]], cornice: [0.5, 0.3, 'smooth'], chimneys: 'brick', faces: {
    'W': (f) => {
      const o = { n: 20, skip: [9, 10] }; for (const y of [1.6, 6.0, 10.4, 14.8]) f.row(y, 2.0, 1.7, 3.6, '2x2 dark sill', o);
      f.box(-6, 6, 0, 20.5, 0, 0.5, 'brick').gable(-6, 6, 20.5, 4.6, -4, 0.5, 'brick', 'smooth').bow(-2.7, 2.7, 4.2, 18.2, 1.8, 'glass', 3).bow(-2.8, 2.8, 3.2, 4.2, 1.9, 'smooth', 3).win(0, 0.1, 4.4, 3.0, '4x2 dark door', 0.56);
      for (let y = 5.4; y < 18; y += 1.6) f.bow(-2.72, 2.72, y, y + 0.08, 1.84, 'dark', 3); for (const u of [-4.4, 4.4]) f.win(u, 6, 0.9, 11.5, '1x7 dark bare blue', 0.56);
    },
  } },

  // ---------- Science and offices ----------
  'Roger Adams Laboratory': { wall: 'buff', cornice: [0.4, 0.35, 'smooth'], faces: {
    'W#2': (f) => {
      f.row(0.5, 1.3, 1.1, 3.3, '1x1 white', { n: 5, skip: [2] }).row(3.0, 3.0, 1.4, 3.3, '3x5 white surround', { n: 5, skip: [2] }).row(7.4, 2.6, 1.4, 3.3, '1x2 white surround', { n: 5, skip: [2] }).row(12.0, 2.4, 1.4, 3.3, '1x2 white key', { n: 5 }).row(16.6, 1.8, 2.2, 3.3, '3x2 white', { n: 5 });
      f.box(-1.8, 1.8, 0, 11.2, 0, 0.35, 'smooth').win(0, 1.6, 1.7, 2.7, '2x3 white door', 0.4, 'smooth').win(0, 4.7, 2.2, 5.9, '3x7 white bare', 0.4, 'smooth').box(-1.7, 1.7, 0, 1.6, 0, 1.3, 'smooth').steps(-1.7, 1.7, 1.6, 1.3);
    },
    'W#1': (f) => f.row(0.5, 2.0, 1.5, 3.1, '1x2 white').row(3.8, 2.8, 1.4, 3.1, '1x2 white').row(7.6, 2.6, 1.4, 3.1, '1x2 white').row(12.0, 2.4, 1.4, 3.1, '1x2 white').row(16.6, 1.8, 2.2, 3.1, '3x2 white'),
  } },

  'Chemistry Annex': { wall: 'brick', belts: [[10.3, 0.55]], cornice: [0.5, 0.25, 'smooth'], faces: {
    'N': (f) => {
      const o = { n: 16, skip: [7, 8] }; f.box(-31.2, 31.2, 0, 3.1, 0, 0.15, 'smooth').row(0.7, 1.3, 1.6, 3.9, '2x1 dark', { ...o, d: 0.2, look: 'smooth' }).row(3.5, 2.9, 1.7, 3.9, '3x4 white', o).row(7.4, 2.5, 1.7, 3.9, '2x4 white panel', o).row(11.2, 1.7, 1.4, 3.9, '2x3 white', o);
      f.box(-3.6, 3.6, 0, 5.9, 0, 0.6, 'smooth').win(0, 0.1, 4.2, 3.6, '3x4 wood door', 0.66, 'smooth').groups([0], 3, 6.0, 4.2, 1.0, 1.6, '1x4 dark bare').groups([-1.7, 1.7], 1, 11.2, 1.7, 1.0, 2, '1x1 dark');
    },
  } },

  'Swanlund Administration Building': { wall: 'orange', faces: {
    'N': (f) => {
      const o = 0.06; for (const y of [2.2, 6.6, 10.9, 15.2]) f.win(10.6, y, 2.9, 1.7, '3x1 dark bare', o);
      f.win(6.6, 5, 0.9, 12.6, '1x7 dark bare').win(-6.6, 1, 0.9, 12.6, '1x7 dark bare').win(-0.4, 6.4, 5.6, 3.6, '5x2 dark bare').win(-0.4, 12.2, 5.6, 1.2, '5x1 dark bare').win(-0.4, 16.0, 5.6, 1.2, '5x1 dark bare').win(-0.4, 0.2, 6.0, 4.2, '4x2 dark bare'); for (const y of [2.2, 6.6, 10.9, 15.2]) f.win(-10.9, y, 1.4, 1.2, '1x1 dark bare');
    },
    'E': (f) => { for (const y of [2.4, 6.8, 11.1, 15.4]) f.win(1, y, 10.5, 1.7, '7x1 dark bare').win(-10, y, 2.2, 1.7, '2x1 dark bare'); },
  } },

  'Turner Student Services Building': { wall: 'brick', cornice: [0.35, 0.15, 'concrete'], faces: {
    'S': (f) => {
      const bays = span(5, 8.6); for (const y of [5.3, 9.3, 13.3]) f.groups(bays, 6, y, 2.2, 1.36, 1.38, '1x1 white bare blue'); f.groups(bays.filter((u) => u), 6, 1.5, 2.2, 1.36, 1.38, '1x1 white bare blue');
      for (let i = 0; i < 6; i++) f.box(-21.5 + i * 8.6 - 0.25, -21.5 + i * 8.6 + 0.25, 0, f.eave() - 0.3, 0, 0.3, 'concrete');
      f.win(0, 0.9, 6.6, 2.6, '6x1 dark door').box(-4.2, 4.2, 3.6, 4.2, 0, 1.6, 'bronze').box(-3.8, 3.8, 0, 0.9, 0, 1.8, 'concrete').steps(-1.7, 1.7, 0.9, 1.8).rail(-3.8, -1.8, 0.9, 1.7).rail(1.8, 3.8, 0.9, 1.7);
    },
  } },

  'Psychology Building': { wall: 'concrete', faces: {
    'N#0 W#0': (f) => {
      const n = f.L > 30 ? 10 : 7, p = f.L > 30 ? 3.3 : 3.1; for (let k = 0; k < 8; k++) f.row(5.4 + k * 3.65, 2.0, 2.0, p, '1x1 dark sill', { n });
      f.row(0.3, 3.6, 2.4, p, '1x1 dark bare', { n }); for (let k = 0; k <= 8; k++) f.belt(4.7 + k * 3.65 - 0.25, 0.22, 0.14, 'concrete');
    },
  } },

  'Burrill Hall': { wall: 'brick', belts: [[4.2, 0.3], [3.7, 0.5, 'dark']], cornice: [0.3, 0.15, 'smooth'], faces: {
    'W#0': (f) => { for (const y of [5.4, 8.9, 12.4, 15.9]) f.row(y, 1.7, 1.9, 3.5, '2x2 white', { from: 2.2 }); },
  } },

  'Bevier Hall': { wall: 'brick', cornice: [0.35, 0.25, 'smooth'], faces: {
    'E#0': (f) => {
      f.box(-46, 46, 0, 3.5, 0, 0.15, 'smooth').row(1.5, 1.3, 5.4, 7.0, '5x1 white bare', { n: 13, skip: [6, 7], d: 0.2, look: 'smooth' }); const o = { n: 26, skip: [14, 15] };
      f.row(4.5, 1.8, 1.6, 3.5, '2x2 white', o).row(7.8, 1.8, 1.6, 3.5, '2x2 white', { n: 26 }).row(11.0, 1.7, 1.6, 3.5, '2x2 white', { n: 26 }).win(5.2, 4.2, 5.4, 2.7, '7x5 buff bare').box(-1, 14, 3.4, 3.8, 0, 3.2, 'smooth').win(5.2, 0.2, 6, 3, '5x1 dark door', 0.22, 'smooth');
      for (const u of [-0.4, 3, 9, 13.4]) f.box(u - 0.35, u + 0.35, 0, 3.4, 2.3, 3.0, 'smooth');
    },
  } },

  'Turner Hall': { wall: 'brick', faces: {
    'N#1': (f) => { for (let k = 0; k < 4; k++) f.row(5.4 + k * 3.7, 2.2, 1.5, 3.6, '1x2 dark panel', { from: -5 }); },
    'N#0': (f) => f.box(-3.2, 3.2, 0, 4.4, 0, 1.6, 'glass').box(-4, 4, 4.4, 4.75, 0, 2.6, 'silver').win(0, 0.2, 6.2, 4.0, '6x3 white bare', 1.66, 'glass').row(1.3, 1.8, 1.6, 4.6, '1x1 dark', { skip: [3] }),
  } },

  'Temple Hoyne Buell Hall': { wall: 'concrete', faces: {
    'W#0': (f) => {
      f.row(0.3, 3.4, 2.8, 2.84, '2x2 white bare'); for (const y of [4.1, 7.0, 9.9]) f.row(y, 2.6, 2.8, 2.84, '3x2 white bare blue').belt(y - 0.35, 0.3, 0.25, 'white'); f.row(12.7, 1.9, 2.8, 2.84, '1x2 white bare');
      for (const u of f.spread(8)) f.tube(u, 0.7, 0, 3.8, 0.35, 0.35, 'white');
    },
  } },

  'Business Instructional Facility': { wall: 'brick', belts: [[4.6, 0.25], [14.4, 0.3]], faces: {
    'E#0 S#1 S#0': (f) => f.row(1.3, 2.2, 1.9, 4.1, '2x1 white lintel').row(5.8, 3.0, 2.1, 4.1, '2x2 white surround').row(10.4, 2.7, 2.1, 4.1, '2x2 white surround').row(15.3, 1.4, 1.1, 4.1, '1x1 white', { look: 'metal' }),
  } },

  'Education Building': { wall: 'brick', faces: {
    'N': (f) => {
      f.box(-19, 19, 7.0, 9.3, -1, 4.2, 'concrete').box(-17, 17, 9.3, 9.9, -2, 2.8, 'dark').box(-17.5, 17.5, 9.9, 10.2, -2, 3.4, 'tar'); for (const u of span(7, 5.2)) f.box(u - 0.25, u + 0.25, 6.3, 7.0, 0, 4.4, 'concrete');
      f.win(0, 1.5, 9.5, 5.3, '7x3 dark bare').box(-9, 9, 0, 1.5, 0, 3.8, 'concrete').steps(-9, 9, 1.5, 3.8).box(-9.4, -8.8, 0, 7, 0, 0.5, 'concrete').box(8.8, 9.4, 0, 7, 0, 0.5, 'concrete');
    },
  } },

  'Harding Band Building': { wall: 'brick', cornice: [0.45, 0.2, 'smooth'], belts: [[3.0, 0.25]], faces: {
    'E': (f) => f.row(0.9, 1.5, 1.5, 2.6, '2x2 white', { n: 16, from: -21.5, to: 20 }).row(3.4, 2.1, 1.5, 2.6, '2x3 white', { n: 16, from: -21.5, to: 20 }),
    'S#1': (f) => f.win(0, 1.2, 1.7, 4.4, '4x7 white surround').win(3.0, 0.2, 1.2, 2.4, '2x3 white door').win(3.0, 3.0, 1.2, 2.6, '3x5 white bare'),
  } },

  'Levis Faculty Center': { wall: 'brick', faces: {
    'W': (f) => f.win(-10, 4.0, 9, 0.9, '4x1 white bare').win(5.2, 5.0, 8.5, 7.2, '3x2 dark bare'),
    'N': (f) => f.win(9, 4.0, 8, 0.9, '4x1 white bare').win(9, 0.2, 7.5, 2.8, '3x1 dark bare'),
  } },

  'Shelford Vivarium': { wall: 'brick', base: [1.7], cornice: [0.35, 0.7, 'dark'], faces: {
    'S#0': (f) => {
      const o = { n: 7, skip: [3] }; f.row(0.6, 0.9, 2.2, 4.4, '3x1 white', { ...o, d: 0.17, look: 'stone' }).row(2.3, 1.9, 2.4, 4.4, '3x2 white surround', o).row(5.7, 1.9, 2.4, 4.4, '3x2 white surround', { n: 7 });
      f.win(0, 1.5, 1.9, 2.5, '2x3 dark door').win(-1.8, 2.0, 0.7, 1.6, '1x1 white surround').win(1.8, 2.0, 0.7, 1.6, '1x1 white surround').box(-2.8, 2.8, 4.5, 4.75, 0, 1.6, 'dark').box(-2, 2, 0, 1.5, 0, 1.3, 'smooth').steps(-1.6, 1.6, 1.5, 1.3).dormers([-11, 0, 11], 1.0, 2.4, 0.7, '3x1 white', { look: 'dark', shape: 'flat', back: 1.4 });
    },
  } },

  'Natural Resources Building': { wall: 'brick', base: [0.8], belts: [[4.3, 0.25]], cornice: [0.6, 0.5, 'smooth'], chimneys: 'brick', faces: {
    'N#0': (f) => {
      const o = { n: 20 }; f.row(1.2, 2.3, 1.4, 3.9, '3x4 white key', { ...o, skip: [9, 10] }).row(5.4, 2.4, 1.4, 3.9, '3x4 white key', o).row(9.6, 2.0, 1.4, 3.9, '3x4 white key', o).gable(-9, 9, 15.4, 5.8, -4, 0.5, 'brick', 'smooth').win(0, 16.6, 1.5, 1.5, '3x3 white round surround', 0.56, 'brick').win(-4, 16.0, 0.8, 0.8, '2x2 white round surround', 0.56, 'brick').win(4, 16.0, 0.8, 0.8, '2x2 white round surround', 0.56, 'brick');
      f.box(-9, 9, 0, 15.2, 0, 0.35, 'brick').door(0, 0.5, 2.2, 3.4, '4x4 white door', { side: 0.9, over: 0.8, d: 0.7, hood: true }).win(0, 0.5, 2.2, 3.4, '4x4 white door', 0.42, 'brick'); const q = { n: 4, from: -8.6, to: 8.6, d: 0.4 }; f.row(1.2, 2.3, 1.4, 4.2, '3x4 white key', { ...q, skip: [1, 2] }).row(5.4, 2.4, 1.4, 4.2, '3x4 white key', q).row(9.6, 2.0, 1.4, 4.2, '3x4 white key', q);
      f.dormers([-32, -25, -18, 18, 25, 32], 1.0, 1.4, 1.5, '3x3 white', { roof: 'greenslate' });
    },
    'N>13': (f) => f.row(1.2, 2.3, 1.4, 3.6, '3x4 white key').row(5.4, 2.4, 1.4, 3.6, '3x4 white key').row(9.6, 2.0, 1.4, 3.6, '3x4 white key').dormers([0], 1.0, 1.4, 1.5, '3x3 white', { roof: 'greenslate' }),
  } },

  'Edward R. Madigan Laboratory': { wall: 'brick', belts: [[4.4, 0.25], [8.6, 0.25]], cornice: [0.6, 0.4, 'smooth'], faces: {
    'N#0': (f) => {
      f.gable(-f.L / 2, f.L / 2, 13.8, 6.2, -2, 0.2, 'brick', 'smooth').win(0, 15.1, 2.4, 2.4, '4x4 white round surround', 0.3).row(9.4, 3.2, 2.6, 4.2, '3x3 white', { n: 5 }).row(0.4, 3.8, 2.6, 4.2, '3x4 white', { n: 5 }).row(4.7, 3.4, 2.6, 4.2, '3x3 white', { n: 5 });
      f.bow(-10.6, 10.6, 6.6, 8.6, 5.2, 'brick').bow(-10.8, 10.8, 8.6, 8.95, 5.4, 'smooth').bow(-10.8, 10.8, 0, 0.4, 5.4, 'smooth'); // the curved porch
      const R = (10.6 ** 2 + 5.2 ** 2) / 10.4; for (const u of [-9.8, -6.2, -2.4, 2.4, 6.2, 9.8]) { const d = Math.sqrt(R * R - u * u) - R + 5.2; f.box(u - 0.6, u + 0.6, 0.4, 6.6, Math.max(0.1, d - 1.25), d - 0.1, 'brick').box(u - 0.75, u + 0.75, 8.95, 9.8, Math.max(0.1, d - 0.7), d + 0.05, 'smooth'); }
    },
    'N>5': (f) => f.row(1.2, 2.5, 1.7, 3.3, '3x3 white').row(5.3, 2.5, 1.7, 3.3, '2x3 white').row(9.5, 1.8, 1.7, 3.3, '2x2 white'),
  } },

  'Huff Hall': { wall: 'brick', base: [1.0], roof: [6, 6], cornice: [0.7, 0.55, 'smooth'], chimneys: 'brick', faces: {
    'W#0': (f) => {
      f.groups([-24, -18.4, -12.8, 12.8, 18.4, 24], 1, 1.9, 1.9, 1.7, 2, '4x3 white').groups([-24, -18.4, -12.8, 12.8, 18.4, 24], 1, 5.0, 3.0, 2.3, 3, '5x5 white round surround').dormers(span(8, 6.6), 1.0, 1.7, 1.7, '4x4 white', { roof: 'greenslate', shape: 'curve' });
      f.groups([-7.2, 7.2], 1, 5.2, 1.7, 1.7, 3, '4x4 white round surround').arcade(-3, 3, 0, 7.4, [[0, 2.8, 5.0]], 0, 0.6, 'smooth').win(0, 0.8, 2.8, 4.2, '4x4 dark round door', 0.14, 'dark').box(-1.4, 1.4, 7.4, 9.6, 0, 0.4, 'smooth').box(-3, 3, 0, 0.8, 0, 1.6, 'smooth').steps(-3, 3, 0.8, 1.6).groups([-5, 5], 1, 0.8, 2.6, 1.3, 2, '2x3 dark door');
    },
    'W>15': (f) => f.row(1.7, 1.9, 1.7, 4.2, '3x3 white', { n: 4 }).row(5.2, 2.4, 1.7, 4.2, '3x4 white', { n: 4 }).gable(-f.L / 2, f.L / 2, 13.0, 6.4, -3, 0.15, 'brick', 'smooth').win(0, 13.4, 4.4, 2.2, '6x3 white round surround', 0.22).quoins(),
  } },

  'Louise Freer Hall': { wall: 'brick', roof: [6, 6], base: [0.9], belts: [[4.9, 0.3]], cornice: [0.7, 0.55, 'smooth'], chimneys: 'brick', faces: {
    'W#0': (f) => {
      f.row(1.5, 2.2, 1.6, 5.6, '4x4 white surround', { n: 11, skip: [5] }).row(6.4, 5.2, 2.4, 5.6, '4x6 white round surround', { n: 11 }).dormers(span(11, 5.6), 1.0, 1.6, 1.8, '4x4 white', { roof: 'greenslate', shape: 'curve' });
      f.door(0, 0.4, 2.2, 3.6, '4x4 white door', { side: 1.1, over: 1.0, d: 0.6, hood: true }); for (const u of [-2.8, 2.8]) f.box(u - 0.4, u + 0.4, 8, 9, 0, 0.12, 'smooth');
    },
  } },

  // ---------- Residence halls ----------
  'Barton Hall': { wall: 'brick', belts: [[7.2, 0.2]], cornice: [0.6, 0.45, 'white'], faces: {
    'N': (f) => { f.row(0.4, 0.9, 1.1, 3.0, '2x2 white', { n: 16, skip: [4, 11] }).row(1.9, 1.7, 1.25, 3.0, '2x4 white key', { n: 16, skip: [4, 11] }).row(4.8, 1.7, 1.25, 3.0, '2x4 white key', { n: 16, skip: [4, 11] }).row(7.6, 1.5, 1.25, 3.0, '2x4 white key', { n: 16 }).dormers(span(7, 6), 0.9, 1.1, 1.4, '2x3 white'); dormDoor(f, -10.5); dormDoor(f, 10.5); },
    'W': (f) => f.row(0.4, 0.9, 1.1, 3.8, '2x2 white').row(1.9, 1.7, 1.25, 3.8, '2x4 white key').row(4.8, 1.7, 1.25, 3.8, '2x4 white key').row(7.6, 1.5, 1.25, 3.8, '2x4 white key').dormers([0], 0.9, 1.1, 1.4, '2x3 white'),
  } },
  'Lundgren Hall': { wall: 'brick', belts: [[8.0, 0.2]], cornice: [0.6, 0.45, 'white'], faces: {
    'S': (f) => { f.row(0.5, 0.9, 1.1, 3.0, '2x1 white', { n: 16, skip: [4, 11] }).row(2.1, 1.8, 1.3, 3.0, '2x4 white key', { n: 16, skip: [4, 11] }).row(5.2, 1.8, 1.3, 3.0, '2x4 white key', { n: 16, skip: [4, 11] }).row(8.6, 1.7, 1.3, 3.0, '2x4 white key', { n: 16 }).dormers(span(7, 6), 0.9, 1.1, 1.4, '2x3 white'); dormDoor(f, -10.5); dormDoor(f, 10.5); },
    'E': (f) => f.row(0.5, 0.9, 1.1, 3.6, '2x1 white').row(2.1, 1.8, 1.3, 3.6, '2x4 white key').row(5.2, 1.8, 1.3, 3.6, '2x4 white key').row(8.6, 1.7, 1.3, 3.6, '2x4 white key'),
  } },
  'Clark Hall': { wall: 'brick', belts: [[4.9, 0.3], [9.2, 0.2]], cornice: [0.6, 0.45, 'white'], chimneys: 'brick', faces: {
    'E#2': (f) => {
      f.row(1.5, 2.6, 1.6, 4.3, '3x4 white key', { n: 3, skip: [1] }).row(5.7, 2.2, 1.5, 4.3, '3x4 white key', { n: 3 }).row(9.8, 1.8, 1.4, 4.3, '3x4 white key', { n: 3 }).gable(-6.65, 6.65, 13.2, 3.6, -3, 0.35, 'brick', 'white').win(0, 13.9, 1.1, 1.1, '3x3 white round surround', 0.42);
      f.box(-2, 2, 0, 0.8, 0, 1.6, 'smooth').steps(-2, 2, 0.8, 1.6).columns([-1.6, 1.6], 0.8, 4.6, 0.2, 1.2).box(-2, 2, 4.6, 5.5, 0, 1.5, 'white').win(0, 0.8, 1.5, 3.2, '2x4 white door').box(-1.2, 1.2, 8.1, 8.6, 0, 0.35, 'white');
    },
    'E': (f) => f.row(1.5, 2.6, 1.6, 3.6, '3x4 white key').row(5.7, 2.2, 1.5, 3.6, '3x4 white key').row(9.8, 1.6, 1.4, 3.6, '3x4 white key').dormers(span(4, 4.4), 0.9, 1.2, 1.5, '2x3 white', { shape: 'curve', roof: 'metal' }),
  } },
  'Busey Hall': { wall: 'brick', base: [1.0], belts: [[8.1, 0.45]], cornice: [0.7, 0.6, 'white'], chimneys: 'brick', faces: {
    'N': (f) => { // colonnade in front of the middle
      f.row(1.5, 2.9, 2.0, 4.0, '3x4 white round brick', { n: 7, from: -12, to: 16 }).row(5.6, 1.7, 1.8, 4.0, '2x3 white', { n: 7, from: -12, to: 16 }).row(8.8, 1.5, 1.8, 4.0, '2x3 white', { n: 7, from: -12, to: 16 });
      f.box(-14.4, 18.4, 0, 1.0, 0, 2.6, 'smooth').columns(span(8, 4.3).map((u) => u + 2), 1.0, 10.6, 0.46, 2.0).box(-14.2, 18.2, 10.6, 12.1, 0, 2.6, 'white').box(-14.6, 18.6, 12.1, 12.5, 0, 3.0, 'white').rail(-10, 14, 1.0, 1.4).dormers(span(5, 5).map((u) => u + 2), 1.0, 1.2, 1.5, '2x3 white');
      f.row(2, 1.7, 1.7, 4.2, '2x3 white', { n: 2, from: -25.5, to: -15.5 }).row(5.4, 1.7, 1.7, 4.2, '2x3 white', { n: 2, from: -25.5, to: -15.5 }).row(8.8, 1.4, 1.7, 4.2, '2x3 white', { n: 2, from: -25.5, to: -15.5 }).win(22, 2, 1.7, 1.7, '2x3 white').win(22, 5.4, 1.7, 1.7, '2x3 white').win(22, 8.8, 1.7, 1.4, '2x3 white');
    },
    'W>11 E>11': (f) => f.row(2, 1.7, 1.7, 4.0, '2x3 white').row(5.4, 1.7, 1.7, 4.0, '2x3 white').row(8.8, 1.4, 1.7, 4.0, '2x3 white').quoins(),
  } },
  'Evans Hall': { wall: 'brick', roof: [7, 7], belts: [[4.4, 0.25]], cornice: [0.6, 0.45, 'white'], chimneys: 'brick', faces: {
    'N#0': (f) => { f.row(1.5, 2.0, 1.2, 3.2, '2x4 white shutters', { n: 7, skip: [3] }).row(5.1, 1.7, 1.3, 3.2, '2x4 white', { n: 7 }).row(8.2, 1.3, 1.3, 3.2, '2x3 white', { n: 7 }).dormers(span(7, 3.2), 0.9, 1.1, 1.4, '2x3 white round', { shape: 'curve' }).door(0, 0.7, 1.6, 2.7, '2x4 white door', { side: 0.7, over: 0.6, d: 0.5, hood: 'gable' }).box(-1.2, 1.2, 4.9, 7.2, 0, 0.12, 'smooth').win(0, 5.1, 1.3, 1.7, '2x4 white', 0.17, 'smooth'); },
    'N': (f) => f.row(1.5, 2.0, 1.2, 4.4, '2x4 white', { n: 2 }).row(5.1, 1.7, 1.3, 4.4, '2x4 white', { n: 2 }).row(8.2, 1.3, 1.3, 4.4, '2x3 white', { n: 2 }),
  } },
  'Daniels Hall': { wall: 'brick', cornice: [0.3, 0.2, 'white'], faces: {
    'S#1': (f) => { for (let k = 0; k < 7; k++) f.row(0.9 + k * 2.95, 1.6, 2.3, 3.55, '2x2 white panel', { n: 13 }); },
    'W#0': (f) => { f.row(5.6, 1.6, 1.8, 3.6, '2x2 white').row(8.6, 1.4, 1.8, 3.6, '2x2 white').box(4, 13, 3.6, 4.1, 0, 4, 'white').win(8.5, 0.2, 5, 3, '4x2 dark door'); for (const u of [4.5, 12.5]) f.box(u - 0.35, u + 0.35, 0, 3.6, 3.1, 3.8, 'brick'); },
  } },
  'Taft Hall': dorm({ E: [12, 3.8] }), 'Van Doren Hall': dorm({ 'N#0': [6, 3.9], 'N#1': [3, 3.6], 'N#3': [2, 3.9] }),
  'Noble Hall': dorm({ 'W#0': [6, 4.4], 'W>8': [2, 4.0], N: [2, 4.4] }, '3x2 white'), 'Flagg Hall': { ...dorm({ 'S#0 S#1': [6, 3.9] }, '2x2 white', (f) => f.box(-5.2, 5.2, 0, 4.0, 0, 0.5, 'dark').win(0, 0.3, 9, 3.2, '6x2 dark bare', 0.56, 'dark').box(-5.6, 5.6, 4.0, 4.5, 0, 1.8, 'bronze'), 'S#2'), extra: (at) => { const f = at(-575, 517.3, 'S', 10.6, 16); f.fill(4.3, 16); for (const y of [5.7, 8.25, 10.8, 13.35]) f.row(y, 1.35, 1.9, 3.3, '2x2 white sill', { n: 3 }); } },
  'Carr Hall': { wall: 'brick', cornice: [0.35, 0.3, 'white'], faces: {
    'N': (f) => { for (let k = 0; k < 4; k++) f.row(1.6 + k * 2.75, 1.7, 1.5, 3.0, '1x1 grey panel', { n: 17 }); for (let i = 0; i <= 17; i++) f.box((i - 8.5) * 3 - 0.12, (i - 8.5) * 3 + 0.12, 0.6, 12.4, 0, 0.45, 'white'); },
    'E': (f) => { f.box(-5.2, 5.2, 0.4, 12.2, 0, 0.08, 'panelgreen'); for (let k = 0; k < 4; k++) f.row(1.2 + k * 2.85, 1.9, 1.35, 1.7, '1x1 dark bare', { n: 6, from: -5.1, to: 5.1, d: 0.12, look: 'panelgreen' }); for (const u of [-5.2, -1.73, 1.73, 5.2]) f.box(u - 0.09, u + 0.09, 0.4, 12.2, 0, 0.3, 'white'); },
  } },
  'Sherman Hall': { wall: 'brick', faces: {
    'S#1': (f) => f.box(-12.6, 12.6, 4.2, 5.4, -1, 2.2, 'concrete').row(0.4, 3.6, 3.6, 4.0, '3x1 dark bare'),
    'S#2 S#3': (f) => { for (let k = 0; k < 10; k++) f.row(6.4 + k * 2.92, 1.6, 2.6, 4.1, '4x1 white', { n: 3 }); for (const u of span(4, 4.1)) f.box(u - 0.18, u + 0.18, 0, f.eave() - 0.2, 0, 0.3, 'concrete'); },
  } },
  'Skyline Tower': { wall: 'concrete', faces: {
    'N E': (f) => { const n = Math.round(f.L / 2.9), p = f.L / n; f.box(-f.L / 2, f.L / 2, 0, 5, 0, 0.1, 'white').row(0.3, 3.4, p - 0.3, p, '2x2 dark bare', { n, d: 0.15 }); for (let k = 0; k < 13; k++) f.row(5.4 + k * 3.55, 2.9, p - 0.45, p, '2x2 dark bare blue', { n }); },
  } },

  // ---------- Schools, churches, houses ----------
  'University Laboratory High School': { wall: 'limestone', belts: [[4.7, 0.25], [9.1, 0.25]], cornice: [0.45, 0.3, 'smooth'], faces: {
    'W#0': (f) => {
      const at = [-13, -8.4, 8.4, 13]; f.groups(at, 3, 1.3, 2.4, 1.05, 1.2, '1x2 white').groups(at, 3, 5.4, 2.6, 1.05, 1.2, '1x2 white round').groups(at, 3, 9.8, 2.6, 1.05, 1.2, '1x2 white round');
      f.box(-4, 4, 0, 17.4, 0, 0.6, 'stone').gable(-4, 4, 17.4, 2.8, -3, 0.6, 'stone', 'smooth').bow(-2.6, 2.6, 5.6, 14.2, 1.6, 'stone', 3).win(0, 6.4, 2.3, 2.3, '2x2 white', 2.25, 'stone').win(0, 10.8, 2.3, 2.6, '2x2 white', 2.25, 'stone');
      f.arcade(-3.4, 3.4, 0, 5.2, [[0, 2.2, 4.2]], 0.5, 1.6, 'smooth').win(0, 0.1, 2.1, 4.0, '2x4 dark round door', 0.68, 'dark').columns([-2.8, -1.8, 1.8, 2.8], 1.1, 4.5, 0.2, 1.9, 'smooth').box(-3.5, 3.5, 4.5, 5.6, 0.5, 2.3, 'smooth').box(-3.3, -1.4, 0, 1.1, 0.5, 2.3, 'smooth').box(1.4, 3.3, 0, 1.1, 0.5, 2.3, 'smooth').rail(-1.4, 1.4, 5.6, 2.1, 'smooth', 0.8);
    },
    'W': (f) => { if (f.L > 4.5) f.groups([0], 3, 1.3, 2.4, 1.05, 1.2, '1x2 white').groups([0], 3, 5.4, 2.6, 1.05, 1.2, '1x2 white round').groups([0], 3, 9.8, 2.6, 1.05, 1.2, '1x2 white round'); },
    'S#0 S#1': (f) => f.groups([0], 3, 1.3, 2.4, 1.05, 1.2, '1x2 white').groups([0], 3, 5.4, 2.6, 1.05, 1.2, '1x2 white round').groups([0], 3, 9.8, 2.6, 1.05, 1.2, '1x2 white round'),
  }, extra: (at, k) => { k.add(box(2.4, 1.6, 2.4).translate(166, 21.6, -634), 'slate'); k.add(tube(1.0, 0.9, 2.4, 8).translate(166, 23.6, -634), 'copper'); k.add(tube(1.1, 0.03, 4.2, 8).translate(166, 26.9, -634), 'copper'); } },

  "St. John's Chapel": { wall: 'brick', base: [1.0], cornice: [0.7, 0.6, 'smooth'], faces: {
    'S#0': (f) => {
      const e = 11.0; f.box(-5.3, 5.3, e, e + 1.3, 0, 0.9, 'smooth').gable(-5.6, 5.6, e + 1.5, 4.0, -3, 0.5, 'brick', 'smooth').win(0, 13.4, 1.3, 1.3, '2x2 white round surround', 0.6); for (const u of [-4.7, -1.6, 1.6, 4.7]) f.box(u - 0.45, u + 0.45, 1.2, e, 0, 0.55, 'smooth');
      f.row(8.0, 2.0, 1.2, 3.15, '2x3 dark lintel', { n: 3 }); for (const u of [-3.15, 0, 3.15]) f.arcade(u - 1.1, u + 1.1, 1.2, 5.6, [[u, 1.5, 4.9]], 0, 0.25, 'smooth').win(u, 1.2, 1.5, 3.7, '2x4 dark round door', 0.1, 'dark');
      f.box(-5, 5, 0, 1.2, 0, 1.8, 'smooth').steps(-5, 5, 1.2, 1.8);
    },
    'S': (f) => f.win(0, 8, 1.2, 1.9, '2x3 dark lintel').quoins(),
    'W#0': (f) => { f.row(3.6, 5.0, 1.7, 4.8, '3x6 white round surround', { n: 6 }).row(1.2, 0.9, 1.5, 4.8, '2x1 white', { n: 6 }).quoins(); },
  }, extra: (at, k) => { const [x, z] = [-241.3, 181.7]; k.add(box(4.2, 4, 4.2).translate(x, 16.6, z), 'slate'); k.add(box(4.8, 0.4, 4.8).translate(x, 18.8, z), 'copper'); k.add(tube(1.5, 1.4, 4, 8).translate(x, 21, z), 'copper'); k.add(tube(1.8, 1.8, 0.4, 8).translate(x, 23.1, z), 'copper'); k.add(tube(1.5, 0.05, 3, 8).translate(x, 24.8, z), 'slate'); } },

  "St. John's Rectory": { wall: 'limestone', cornice: [0.35, 0.12, 'smooth'], faces: {
    'E': (f) => f.row(0.4, 0.8, 0.9, 5, '1x1 dark', { n: 4 }).row(1.9, 1.7, 1.0, 4.0, '2x4 dark surround', { n: 5, skip: [4] }).row(4.9, 1.9, 1.0, 2.6, '2x4 dark surround', { n: 8 }).door(8.2, 0.6, 1.2, 2.6, '2x3 wood point door', { side: 0.4, over: 0.4 }),
    'S#0': (f) => f.box(-3.2, 2.4, 0, 5.2, 0, 0.6, 'stone').win(-0.4, 1.9, 4.4, 2.3, '6x3 dark surround', 0.66, 'stone').row(6.0, 1.8, 1.3, 1.6, '2x4 dark surround', { n: 3, from: -2.8, to: 2 }).win(5.4, 5.6, 1.1, 2.1, '2x4 dark surround').win(-6, 5.6, 1.1, 2.1, '2x4 dark surround').win(-6, 1.6, 1.5, 2.2, '2x3 dark round surround'),
  } },

  'University YMCA': { wall: 'brick', cornice: [0.4, 0.4, 'smooth'], belts: [[3.7, 0.25]], chimneys: 'brick', faces: {
    'E': (f) => {
      f.box(-4.2, 4.2, 0, 9.4, 0, 0.6, 'brick').gable(-4.2, 4.2, 9.4, 4.6, -4, 0.6, 'brick', 'smooth').groups([0], 2, 5.2, 2.0, 0.95, 1.05, '2x4 white surround', { d: 0.66 }).door(0, 0.4, 1.7, 2.9, '2x4 wood round door', { side: 0.8, over: 0.8, d: 0.85 });
      f.groups([-14.5, -10, -6.4, 6.4, 10, 14.5], 2, 1.2, 2.0, 1.2, 1.3, '2x4 white surround').groups([-14.5, -11.5, -8.5, -6, 6, 8.5], 1, 5.4, 1.9, 1.3, 2, '2x4 white surround').groups([12.8], 4, 5.0, 2.3, 1.0, 1.05, '2x4 white surround').dormers([-13, -7.5, 9.5], 0.9, 3.4, 1.2, '4x2 white', { shape: 'flat' });
    },
    'N': (f) => f.groups(span(6, 4.8), 2, 1.2, 2.0, 1.1, 1.25, '2x4 white surround').groups(span(6, 4.8), 2, 5.2, 1.9, 1.1, 1.25, '2x4 white surround'),
  } },

  'The Chapel of Saint John the Divine': { wall: 'limestone', faces: {
    'E#0': (f) => f.arcade(-2.2, 2.2, 0, 4.6, [[0, 1.9, 3.7]], 0, 0.5, 'stone').win(0, 0.4, 1.8, 3.2, '2x4 wood point door', 0.1, 'dark').gable(-2.35, 2.35, 4.6, 1.8, -1.5, 0.5, 'stone', 'smooth'),
  }, extra: (at) => { const f = at(-161.0, 196.5, 'E', 9.6, 15); f.fill(0, 14.6, 0.05).win(0, 6.2, 3.9, 7.0, '5x6 stone point surround stained', 0.12); for (const u of [-4.3, 4.3]) f.box(u - 0.6, u + 0.6, 0, 16.6, 0, 0.8, 'stone').box(u - 0.45, u + 0.45, 16.6, 18.2, 0.1, 0.7, 'smooth'); } },

  'Community United Church of Christ': { wall: 'buff', faces: {
    'W#0': (f) => f.row(1.8, 1.8, 1.7, 3.4, '2x2 dark surround', { from: -11, to: 4 }),
  } },

  'Central Illinois Mosque and Islamic Center': { wall: 'stucco', faces: {
    'W': (f) => {
      f.groups([-15.5, -9.5, -4], 2, 3.6, 2.0, 0.85, 1.05, '1x2 white round').groups([-15.5, -9.5], 1, 0.7, 1.7, 2.0, 2, '3x3 red'); f.groups(span(6, 2.9).map((u) => u + 12.2), 2, 1.3, 1.6, 0.6, 0.75, '1x2 white round brick');
      f.arcade(-1.5, 4.0, 0, 5.2, [[1.25, 2.4, 3.9]], 0, 1.8, 'cream').put(arch(1.25, 2.7, 1.2, 1.55, 1.85), 'maroon').win(1.25, 0.1, 1.6, 2.4, '2x3 red door');
    },
  } },

  'Channing-Murray Foundation': { wall: 'limestone', faces: {
    'N': (f) => { // tower with the door on the left, big gable on the right
      f.box(-9.2, -4.2, 0, 7.6, 0, 0.35, 'stone').win(-8.2, 5.4, 0.9, 1.6, '2x3 white', 0.4).box(-7.9, -5.1, 0, 1.0, 0.3, 1.6, 'stone').steps(-7.9, -5.1, 1.0, 1.6).win(-6.5, 1.0, 1.9, 2.4, '4x2 wood door', 0.41, 'stone').gable(-8.3, -4.7, 3.8, 1.8, 0, 1.9, 'cream', 'maroon');
      f.slab([[-3.2, 4.6], [9.2, 4.6], [3, 9.8]], -0.6, 0.15, 'cream').slab([[-3.8, 4.3], [-3.0, 4.3], [3, 9.4], [9, 4.3], [9.8, 4.3], [3, 10.2]], -1, 0.6, 'maroon').box(-3, 9, 4.3, 4.6, 0, 0.3, 'maroon').box(-1.4, 7.4, 5.5, 5.75, 0, 0.3, 'maroon').win(3, 6.1, 0.9, 1.4, '2x2 red', 0.2, 'cream').row(1.9, 2.1, 1.1, 1.35, '2x3 red bare', { n: 3, from: 0.9, to: 5.1 });
    },
  } },

  'Alpha Delta Phi': { wall: 'brick', roof: [7, 7], chimneys: 'brick', faces: {
    'S#0': (f) => { f.row(1.2, 2.4, 1.9, 3.8, '3x4 white surround', { n: 5 }).row(5.0, 1.9, 1.4, 3.8, '2x4 white surround', { n: 5 }).dormers(span(4, 3.8), -1.1, 1.3, 1.6, '2x4 white', { look: 'brick', back: 0.05 }); },
    'W#2 W#1': (f) => { const h = f.L / 2; f.gable(-h, h, 8.4, 5.2, -3, 0.15, 'brick', 'smooth').quoins().bow(-1.7, 1.7, 4.0, 7.3, 1.1, 'smooth', 3).win(0, 4.7, 1.6, 2.0, '2x4 white', 1.16, 'smooth').win(-3.1, 4.9, 1.1, 1.8, '2x4 white surround').win(3.1, 4.9, 1.1, 1.8, '2x4 white surround').groups([0], 3, 8.8, 1.6, 1.0, 1.9, '2x4 white surround', { from: 0, d: 0.22 }).win(0, 0.8, 1.3, 2.4, '2x3 wood round door surround'); },
  } },
  'Alpha Omicron Pi': { wall: 'brick', roof: [7, 7], faces: {
    'W#1': (f) => { f.timber(-4, 4, 3.8, 10.2, 7).win(0, 1.0, 5.4, 2.3, '7x3 white surround').bow(-3.1, 3.1, 3.3, 3.9, 0.9, 'copper', 3).win(0, 4.7, 1.8, 1.5, '2x2 dark bare', 0.15, 'cream').win(0, 7.9, 3.2, 1.5, '4x2 dark bare', 0.15, 'cream'); },
    'W#0': (f) => f.row(4.6, 1.6, 2.2, 3.8, '3x2 white', { n: 4 }).arcade(-6, 3, 0, 3.6, [[-4.4, 2.4, 2.9], [-1.5, 2.4, 2.9], [1.4, 2.4, 2.9]], 0, 1.6, 'brick').win(-1.5, 0.1, 2, 2.4, '3x3 dark door'),
  } },
  'Alpha Phi': { wall: 'brick', cornice: [0.55, 0.45, 'white'], faces: {
    'S#0': (f) => f.row(1.2, 1.9, 1.15, 2.8, '2x4 white shutters', { n: 6, skip: [2] }).row(4.9, 1.6, 1.1, 2.8, '2x4 white shutters', { n: 6 }).door(-1.4, 0.5, 1.4, 3.0, '2x4 white round door', { side: 0.4, over: 0.4, look: 'white' }).dormers(span(3, 4.6), 0.7, 1.0, 1.1, '2x3 white', { roof: 'shingle' }),
  } },
  'Alpha Rho Chi': { wall: 'buff', roof: [4, 4], faces: {
    'S#0': (f) => { f.arcade(-3.4, -1.8, 0.6, 3, [[-2.6, 1, 2.6]], 0, 0.06, 'orange').box(-0.9, 0.9, 0, 8.5, 0, 0.9, 'buff').tube(0, 0.3, 8.5, 14.6, 0.75, 0.6, 'buff', 8); },
    'E#0 E#1': (f) => f.row(1.1, 1.9, 1.0, 2.6, '2x4 dark shutters').row(4.0, 1.4, 1.1, 2.6, '3x3 dark'),
  } },
  'Chi Omega': { wall: 'limestone', cornice: [0.5, 0.3, 'white'], chimneys: 'stone', faces: {
    'E': (f) => { // two-storey porch with six columns
      f.row(1.1, 2.0, 1.1, 3.6, '2x4 white shutters', { n: 5, skip: [2] }).row(4.7, 1.9, 1.1, 3.6, '2x4 white shutters', { n: 5 }).door(0, 0.6, 1.5, 2.5, '2x4 red door', { side: 0.6, over: 0.6, look: 'white' }).rail(-1.6, 1.6, 4.2, 0.6);
      f.box(-10.2, 10.2, 0, 0.6, 0, 3.4, 'smooth').columns(span(6, 3.9), 0.6, 7.2, 0.24, 3.0).box(-10.3, 10.3, 7.2, 8.0, -0.2, 3.5, 'white').box(-10.6, 10.6, 8.0, 8.25, -0.2, 3.9, 'white').dormers(span(5, 3.7), 0.8, 1.3, 1.1, '3x2 white', { back: 0.4 });
    },
  } },
  'Delta Upsilon': { wall: 'brick', faces: {
    'S#0': (f) => {
      f.gable(-3.4, 1.9, 7.4, 4.6, -3, 0.35, 'brick', 'timber').win(-0.8, 7.2, 1.3, 2.0, '2x4 white round surround', 0.42).win(-0.9, 4.4, 1.2, 1.7, '2x4 white surround').win(-4.2, 1.2, 1.1, 1.8, '2x4 white surround').win(-0.9, 1.2, 1.0, 1.7, '2x4 white surround');
      f.gable(0.1, 4.9, 3.4, 4.0, 0, 1.6, 'brick', 'timber').win(2.5, 4.2, 0.8, 1.5, '1x2 dark surround', 1.66).door(2.5, 0.2, 1.4, 2.5, '2x3 wood round door', { side: 0.5, over: 0.4, d: 1.75, steps: false }).win(2.5, 0.2, 1.4, 2.4, '2x3 wood round door', 1.66);
    },
    'S#1': (f) => f.timber(-2.9, 2.9, 3.4, 9.6, 5, 'white').win(0, 4.4, 1.3, 1.6, '2x4 dark bare', 0.15, 'white').win(0, 7.2, 1.3, 1.6, '2x4 dark bare', 0.15, 'white'),
  } },
  'Gamma Phi Beta': { wall: 'brick', cornice: [0.5, 0.4, 'white'], chimneys: 'brick', faces: {
    'S': (f) => {
      f.row(1.0, 2.0, 1.2, 3.1, '2x4 white key', { n: 9, skip: [0, 1, 4, 7, 8] }).row(4.4, 1.6, 1.0, 3.1, '2x4 white shutters', { n: 9, skip: [4] }).row(7.2, 1.4, 1.0, 3.1, '2x4 white shutters', { n: 9 }).win(0, 4.3, 1.5, 2.1, '3x4 white round surround').door(0, 0.4, 1.5, 2.6, '2x4 white door', { side: 0.7, over: 0.7, look: 'white', d: 0.6, hood: true });
      for (const s of [-1, 1]) f.box(s * 11.6 - 3.4, s * 11.6 + 3.4, 0, 3.7, 0, 2.6, 'white').box(s * 11.6 - 3.6, s * 11.6 + 3.6, 3.7, 4.0, 0, 2.9, 'white').groups([s * 11.6], 3, 0.8, 2.3, 1.6, 2.1, '4x4 white bare', { d: 2.66, look: 'white' });
    },
  } },
  'The Georgian': { wall: 'brick', belts: [[3.2, 0.2], [6.9, 0.2], [10.2, 0.25]], cornice: [0.35, 0.3, 'smooth'], faces: {
    'E': (f) => { for (const y of [0.9, 4.2, 7.6]) f.groups([-4.4, 4.4], 1, y, 1.8, 2.9, 3, '6x4 dark sill').groups([-1.9, 1.9], 1, y + 0.2, 1.4, 0.9, 2, '1x2 white surround'); f.box(-1.1, 1.1, 0, 10.6, 0, 0.18, 'smooth').win(0, 4.6, 1.6, 2.2, '4x4 dark bare', 0.24, 'smooth').win(0, 7.8, 1.6, 2.0, '4x4 dark bare', 0.24, 'smooth').win(0, 0.3, 1.5, 2.6, '2x3 dark door', 0.24, 'smooth').rail(-1.3, 1.3, 3.5, 0.7, 'iron', 0.8).box(-1.4, 1.4, 3.2, 3.5, 0, 0.8, 'smooth'); },
    'N': (f) => { for (const y of [0.9, 4.2, 7.6]) f.row(y, 1.6, 1.2, 3.1, '1x2 white', { n: 11 }); },
  } },
  'Irwin Academic Center': { wall: 'brick', faces: {
    'S#1': (f) => { f.timber(-3.5, 3.5, 3.4, 8.6, 6, 'cream').slab([[-3.9, 8.6], [3.9, 8.6], [0, 13.4]], -2, 0.15, 'cream').slab([[-4.6, 8.1], [-3.9, 8.1], [0, 12.9], [3.9, 8.1], [4.6, 8.1], [0, 13.9]], -2.4, 0.7, 'timber').win(0, 4.2, 4.0, 1.8, '6x4 white bare', 0.15, 'cream').win(0, 8.0, 2.0, 1.7, '3x4 white bare', 0.22, 'cream'); },
    'S#0': (f) => f.timber(-6.8, 6.8, 3.7, 9.8, 12, 'cream').arcade(-6.8, 6.8, 0, 3.7, span(5, 2.5).map((u) => [u, 1.8, 3.1]), 0.1, 0.6, 'buff').row(0.1, 2.9, 1.8, 2.5, '2x2 dark round bare', { n: 5, d: 0.08, look: 'dark' }).row(4.5, 1.4, 1.7, 2.7, '3x3 white bare', { n: 5, d: 0.16, look: 'cream' }).row(7.5, 1.4, 1.7, 2.7, '3x3 white bare', { n: 5, d: 0.16, look: 'cream' }),
  } },
  'Kappa Delta Ro Fraternity': { wall: 'limestone', faces: {
    'W': (f) => { f.row(0.9, 2.0, 1.3, 3.9, '2x4 dark seg shutters', { n: 6, skip: [1] }).row(4.4, 1.5, 1.3, 3.9, '2x4 dark shutters', { n: 6 }).box(-8.0, -4.0, 0, 8.4, 0, 0.7, 'yellow').door(-6, 0.3, 1.2, 2.5, '2x4 wood round door', { side: 0.4, over: 0.5, d: 0.95, steps: false }).win(-6, 0.3, 1.2, 2.5, '2x4 wood round door', 0.76, 'yellow').win(-6, 4.4, 1.2, 1.6, '2x4 dark shutters', 0.76, 'yellow').win(-6, 7.0, 0.8, 0.8, '1x1 dark round surround', 0.76, 'yellow').slab([[-8.3, 8.4], [-3.7, 8.4], [-6, 13.2]], -2.6, 0.9, 'shingle'); },
  } },
  'Kappa Sigma': { wall: 'brick', cornice: [0.3, 0.9, 'smooth'], chimneys: 'brick', faces: {
    'S': (f) => f.row(1.2, 1.7, 1.0, 2.8, '2x2 white', { n: 7, skip: [4] }).row(4.4, 1.7, 1.0, 2.8, '2x2 white', { n: 7 }).row(7.2, 1.5, 1.0, 2.8, '2x2 white', { n: 7 }).door(2.8, 0.3, 1.2, 2.3, '2x3 wood door', { side: 0.3, over: 0.3 }).belt(0.0, 0.9, 0.12, 'smooth'),
    'W#1': (f) => f.box(-6, 6, 0, 4.4, 0, 0.15, 'brick').row(0.8, 2.9, 1.7, 3.0, '1x1 dark round brick', { n: 4, d: 0.2 }).row(5.0, 1.6, 1.0, 3.6, '2x2 white', { n: 3 }).row(7.6, 1.5, 1.0, 3.6, '2x2 white', { n: 3 }),
  } },
  'Kappa Kappa Gamma Sorority House': { wall: 'limestone', roof: [4, 4], cornice: [0.3, 0.3, 'copper'], chimneys: 'stone', faces: {
    'W#0': (f) => {
      f.groups([-8.4, -1.9, 1.4, 5.0], 1, 4.9, 1.5, 2.0, 3, '4x3 white surround').win(-5, 3.6, 1.1, 2.4, '2x5 dark round surround').win(-8.4, 1.3, 1.9, 1.2, '4x3 white surround').win(3.6, 1.0, 2.6, 2.0, '5x5 white surround').bow(6.6, 11.6, 0, 7.6, 1.0, 'stone', 3).win(9.1, 1.0, 2.6, 2.1, '5x5 white surround', 1.06, 'stone').win(9.1, 4.9, 2.6, 1.7, '5x3 white surround', 1.06, 'stone');
      f.arcade(-3.6, -0.2, 0, 4.4, [[-1.9, 1.7, 3.2]], 0, 0.45, 'smooth').win(-1.9, 0.1, 1.7, 3.0, '2x3 dark point door', 0.1, 'dark').dormers([-8.6, -5.6, -2.0, 1.4, 4.4, 7.6], 0.8, 1.5, 1.3, '3x3 white', { look: 'stone', shape: 'flat' });
    },
  } },
  'Phi Delta Theta': { wall: 'limestone', faces: {
    'S#0': (f) => { f.box(-7, 7, 0, 4.4, 0, 0.1, 'stone').win(0, 0.3, 2.0, 2.4, '3x2 dark door', 0.15, 'dark').win(-4, 0.3, 2.6, 2.4, '2x2 dark bare', 0.15, 'dark').win(4, 0.3, 2.6, 2.4, '2x2 dark bare', 0.15, 'dark'); },
    'S#1 S#2': (f) => f.groups([0], 2, 1.4, 1.7, 1.2, 1.5, '2x3 dark surround').win(0, 5.0, 1.9, 1.5, '3x3 dark surround').win(0, 8.0, 1.9, 1.4, '3x3 dark surround'),
  } },
  'Pi Beta Phi': { wall: 'brick', faces: {
    'E': (f) => { f.gable(1.6, 8.6, 8.0, 5.8, -3, 0.35, 'brick', 'timber').win(5.1, 7.8, 3.0, 1.6, '3x3 white', 0.42).win(5.1, 4.6, 3.4, 1.8, '4x4 white').win(5.1, 1.3, 1.9, 2.0, '2x4 white').groups([-6.6, -2.8], 1, 1.3, 2.0, 2.4, 3, '3x4 white').groups([-6.6, -2.8], 1, 4.7, 1.7, 1.5, 3, '2x4 white').timber(-9, 1.4, 7.4, 9.7, 9, 'cream').groups([-6.6, -2.8], 1, 7.7, 1.5, 1.8, 3, '3x3 white bare', { d: 0.16, look: 'cream' }); f.gable(-1.0, 4.0, 3.4, 3.8, 0, 2.0, 'cream', 'timber').box(-0.8, -0.4, 0, 3.4, 1.4, 1.8, 'timber').box(3.4, 3.8, 0, 3.4, 1.4, 1.8, 'timber').win(1.5, 0.3, 1.8, 2.6, '2x3 dark door').box(-1, 4, 0, 0.3, 0, 2.2, 'smooth'); },
  } },
  'Sigma Alpha Epsilon': { wall: 'brick', cornice: [0.3, 0.15, 'smooth'], faces: {
    'N#0': (f) => { f.open().box(-4.6, 4.6, 0, 1.6, -5, 0, 'brick').box(-4.7, 4.7, 4.5, 5.3, -5, 0.1, 'cream').rail(-1, 1, 1.4, -0.1, 'smooth', 0.1); for (const u of [-4.2, -1.5, 1.5, 4.2]) f.box(u - 0.35, u + 0.35, 1.6, 4.5, -0.8, -0.1, 'brick'); f.steps(-1.2, 1.2, 1.6, 0, 9); },
    'N': (f) => f.win(0, 0.4, 1.3, 0.8, '1x1 white').win(0, 2.0, 2.6, 1.7, '3x2 white surround').win(0, 5.6, 1.8, 1.6, '2x2 white surround'),
  }, extra: (at) => { const f = at(-722, -36.6, 'N', 9.3, 12.6); f.fill(0, 12.4).win(-2.9, 2, 2, 1.7, '2x2 white').win(2.9, 2, 2, 1.7, '2x2 white').win(0, 1.6, 1.3, 2.5, '2x3 dark door').groups([0], 3, 6.0, 1.7, 1.7, 2.1, '1x2 white surround').groups([0], 3, 9.3, 1.6, 1.7, 2.1, '1x2 white surround').box(-4.75, 4.75, 12.3, 12.6, 0, 0.15, 'smooth'); } },
  'Mumford House': { wall: 'wood', faces: {
    'W': (f) => { f.gable(-1.9, 4.0, 6.5, 2.7, -4, 0.3, 'white', 'white').groups([1.05], 2, 4.2, 1.9, 0.6, 0.75, '1x2 white round').bow(-0.6, 2.7, 0.5, 3.3, 1.0, 'white', 3).win(1.05, 1.0, 1.5, 1.9, '1x2 white surround', 1.06, 'white').box(-4.6, -2.3, 3.0, 3.3, 0, 1.2, 'white').win(-3.4, 0.5, 1.0, 2.2, '1x2 white door').win(-3.4, 4.2, 0.9, 1.6, '2x2 white').box(-4.4, -4.2, 0, 3, 1, 1.2, 'white').box(-2.6, -2.4, 0, 3, 1, 1.2, 'white').steps(-4.2, -2.6, 0.5, 0.2); },
  } },
  'La Casa Cultural Latina': { wall: 'stucco', faces: {
    'N': (f) => { f.gable(3.2, 7.2, 6.4, 2.4, -3, 0.35, 'cream', 'white').gable(-7.2, -3.4, 6.4, 2.4, -3, 0.35, 'cream', 'white').groups([5.2, -5.2], 1, 6.8, 1.2, 1.4, 2, '2x3 white', { d: 0.42, look: 'cream' }).groups([-5.2, 5.2], 2, 1.0, 1.7, 1.2, 1.35, '2x3 white').groups([-5.2, 5.2], 2, 4.2, 1.6, 1.1, 1.3, '2x3 white').groups([-1.2, 1.4], 1, 4.4, 1.2, 0.9, 2, '2x3 white').win(-1.4, 1.1, 2.4, 1.5, '4x3 white').win(1.2, 0.4, 1.1, 2.3, '1x3 dark door').slab([[-3, 3.1], [3, 3.1], [2.8, 3.5], [-2.8, 3.5]], 0, 1.4, 'shingle').box(-3, -2.8, 0, 3.1, 1.2, 1.4, 'white').box(2.8, 3, 0, 3.1, 1.2, 1.4, 'white').steps(0.4, 2, 0.4, 0.3); },
  } },

  // ---------- Not measured whole by the scan: built from the outline and photos ----------
  'University of Illinois Observatory': { wall: 'buff', height: 5.2, base: [1.2, 'buff'], belts: [[1.2, 0.2]], cornice: [0.35, 0.35, 'white'], faces: {
    'N#0 N#1 S#1 S#0 E#0': (f) => f.row(1.8, 2.3, 1.1, 3.6, '1x2 white surround'),
    'N#3': (f) => f.win(0, 1.4, 1.2, 3.0, '1x2 white door surround').box(-1.5, 1.5, 0, 1.4, 0, 1.2, 'smooth').steps(-1.5, 1.5, 1.4, 1.2),
  }, extra: (at, k) => {
    const [x, z] = [91.7, 237.4], put = (g, look) => k.add(g.translate(x, 0, z), look);
    put(tube(5.6, 5.6, 0.35, 8).rotateY(Math.PI / 8).translate(0, 5.35, 0), 'white'); put(tube(4.3, 4.3, 2.6, 32).translate(0, 6.8, 0), 'buff'); put(tube(4.9, 4.9, 0.4, 32).translate(0, 8.2, 0), 'white');
    put(new THREE.SphereGeometry(4.5, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 8.4, 0), 'silver'); put(box(1.1, 0.3, 9.2).translate(0, 8.4, 0), 'silver');
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, f = at(x + 5.0 * Math.sin(a), z + 5.0 * Math.cos(a), [Math.sin(a), Math.cos(a)], 4.2, 9); f.rail(-2.05, 2.05, 5.5, 0, 'white', 0.9); if (i % 2 === 0) at(x + 4.3 * Math.sin(a), z + 4.3 * Math.cos(a), [Math.sin(a), Math.cos(a)], 2, 9).win(0, 5.7, 0.9, 1.9, '1x2 white', 0.08, 'buff'); }
  } },
  'McFarland Memorial Bell Tower': { wall: 'brick', height: 0.3, extra: (at, k) => {
    const c = [0.75, 505.1], q = (g, look) => k.add(g.rotateY(Math.PI / 4).translate(c[0], 0, c[1]), look), b = (w, h, d, x, y, z, look) => q(box(w, h, d).translate(x, y + h / 2, z), look);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { b(2.5, 39, 0.7, sx * 2.3, 0, sz * 3.2, 'brick'); b(0.7, 39, 2.5, sx * 3.2, 0, sz * 2.3, 'brick'); b(2.55, 0.35, 0.8, sx * 2.3, 39, sz * 3.2, 'white'); b(0.8, 0.35, 2.55, sx * 3.2, 39, sz * 2.3, 'white'); b(0.35, 14, 0.35, sx * 2.6, 36, sz * 2.6, 'iron'); }
    for (const y of [6, 12, 18, 24, 29, 34, 39.5, 43, 46.5, 49.7]) { b(5.4, 0.3, 0.3, 0, y, 2.6, 'iron'); b(5.4, 0.3, 0.3, 0, y, -2.6, 'iron'); b(0.3, 0.3, 5.4, 2.6, y, 0, 'iron'); b(0.3, 0.3, 5.4, -2.6, y, 0, 'iron'); }
    for (const y of [40.2, 43.7, 47.2]) for (const x of [-1.5, 0, 1.5]) for (const z of [-2.2, 2.2]) q(tube(0.62, 0.3, 1.1, 10).translate(x, y + 1.6, z), 'bronze');
    q(tube(4.6, 2.6, 4.6, 4).rotateY(Math.PI / 4).translate(0, 52.3, 0), 'dark'); b(3.8, 0.4, 3.8, 0, 54.6, 0, 'dark');
  } },
};

// Buildings round the Main Quad whose windows really sit back in the wall (carve() in facadekit.js; Foellinger: landmarks.js). This list is
// the only switch. The depth is a typical one, not measured, and the info card says so. All other fronts keep flat windows.
export const DEEP = ['Illini Union', 'Altgeld Hall', 'Henry Administration Building', 'English Building', 'Lincoln Hall', 'Foellinger Auditorium', 'Smith Memorial Hall',
  'Davenport Hall', 'Noyes Laboratory', 'Harker Hall', 'Natural History Building', 'Literatures, Cultures & Linguistics Building', 'Gregory Hall'];
for (const name of DEEP) if (FACADES[name]) FACADES[name].deep = true;

// ---------- Shared shapes ----------
function box(w, h, d) { return new THREE.BoxGeometry(w, h, d); }
function tube(r0, r1, h, n = 14) { return new THREE.CylinderGeometry(r1, r0, h, n); }
function disc(r) { return new THREE.CircleGeometry(r, 20); }
function ring(r, t) { return new THREE.TorusGeometry(r, t, 6, 24); }
/** Outline of a flat-bottomed arch: half width a, foot y0, rise h. */
function arc(a, y0, h) { return Array.from({ length: 33 }, (_, i) => [a * Math.cos((i / 32) * Math.PI), y0 + h * Math.sin((i / 32) * Math.PI)]); }
function arcBand(a, b, y0, h, k) { return [...arc(b, y0, k), ...arc(a, y0, h).reverse()]; }

/** Altgeld's bell stage: three tall louvred arches and a row of small ones above. */
function belfry(f, u) {
  f.groups([u], 3, 16.5, 9.6, 1.15, 1.6, '1x7 dark round brick').groups([u], 5, 28.2, 2.2, 0.65, 1.0, '1x1 dark round');
  f.box(u - 3.4, u + 3.4, 14.9, 15.3, 0, 0.2, 'sandstone').box(u - 3.4, u + 3.4, 27.3, 27.7, 0, 0.2, 'sandstone');
}
function copperEaves(f) { f.box(-f.L / 2 - 1.2, f.L / 2 + 1.2, f.eave() - 0.35, f.eave() + 0.05, 0, 1.4, 'copper'); f.box(-f.L / 2, f.L / 2, f.eave() - 1.1, f.eave() - 0.35, 0, 0.5, 'dark'); }
/** English Building pavilion: arched door, balcony, tall window, small arched window with its own balcony, pediment. */
function pavilion(f, u, w) {
  const e = 15.6; f.box(u - w / 2, u + w / 2, 0, e, 0, 0.35, 'brick').gable(u - w / 2, u + w / 2, e, 2.2, -1, 0.4, 'white', 'white');
  f.win(u, 0.8, 2.4, 3.6, '2x4 white round surround door', 0.4, 'brick').box(u - 2.2, u + 2.2, 4.9, 5.2, 0.3, 1.3, 'smooth').rail(u - 2.1, u + 2.1, 5.2, 1.2, 'smooth').win(u, 5.4, 2.0, 4.4, '3x6 white lintel', 0.4, 'brick');
  f.win(u, 11.6, 1.2, 2.2, '2x4 white round surround', 0.4, 'brick').box(u - 1.4, u + 1.4, 11.0, 11.2, 0.3, 1.0, 'white').rail(u - 1.3, u + 1.3, 11.2, 0.9, 'white', 0.8).box(u - 1.4, u + 1.4, 0, 0.8, 0.3, 1.5, 'smooth').steps(u - 1.4, u + 1.4, 0.8, 1.5);
}
/** Natural History's steep shingled gables with a pointed window. */
function steepGable(f, u, w) {
  const e = 13.8; f.slab([[u - w / 2, e], [u + w / 2, e], [u, e + w * 0.85]], -4, 0.25, 'brick').box(u - w / 2 - 0.4, u + w / 2 + 0.4, e - 0.4, e, 0, 0.7, 'dark');
  f.slab([[u - w / 2 - 0.5, e], [u - w / 2, e], [u, e + w * 0.82], [u + w / 2, e], [u + w / 2 + 0.5, e], [u, e + w * 0.92]], -4.4, 0.6, 'slate').win(u, e + 0.6, 2.6, 3.2, '3x4 white point', 0.3, 'brick');
}
function libraryCentre(f) {
  const h = f.L / 2, e = 17.2; f.box(-h, h, 0, e, 0, 0.3, 'brick').gable(-h - 0.4, h + 0.4, e + 0.2, 5.0, -2, 0.35, 'brick', 'smooth').belt(6.3, 0.35, 0.45).belt(11.4, 0.25, 0.42);
  const o = { d: 0.35, look: 'brick' };
  f.row(1.9, 2.6, 1.5, 3.7, '4x4 white key', { ...o, n: 3, skip: [1] }).row(7.0, 3.0, 1.5, 3.7, '4x5 white seg brick', { ...o, n: 3 }).row(12.0, 2.2, 1.5, 3.7, '4x4 white key', { ...o, n: 3 }).win(0, 17.9, 1.4, 2.5, '3x4 white round surround', 0.42, 'brick');
  for (const u of [-2.7, 2.7]) f.win(u, 18.2, 0.95, 0.95, '2x2 white round surround', 0.42, 'brick'); f.door(0, 0.6, 1.9, 3.8, '4x5 white door', { side: 0.9, over: 1.2, d: 0.7, hood: true });
}
/** David Kinley Hall and Mumford Hall are a matching pair: three rows, stone corners, pediment, tall chimneys. */
function kinley(front, end) {
  const rows = (f, p) => f.row(1.6, 2.7, 1.5, p, '4x4 white key').row(6.2, 3.0, 1.5, p, '4x5 white seg brick').row(11.0, 2.3, 1.5, p, '4x4 white key');
  const faces = {
    [`${front}#2`]: (f) => { rows(f, 3.9); f.quoins().gable(-f.L / 2, f.L / 2, 15.2, 5.6, -2, 0.2, 'brick', 'smooth').win(0, 16.4, 2.2, 1.6, '4x3 white round surround', 0.3).door(0, 0.5, 2.2, 3.9, '4x4 white round door', { side: 1, over: 1, d: 0.5, hood: true }); },
    [`${front}>30`]: (f) => { rows(f, 3.9); f.quoins().dormers(span(4, 7.6), 1.0, 1.7, 1.8, '4x4 white', { roof: 'greenslate', shape: 'curve', back: 1.2 }); },
  };
  if (end) faces[`${end}>14`] = (f) => { rows(f, 4.6); f.quoins().dormers([0], 1.0, 1.7, 1.8, '4x4 white', { roof: 'greenslate', shape: 'curve', back: 1.2 }); };
  return { wall: 'brick', roof: [6, 6], base: [0.9], belts: [[5.4, 0.35], [10.4, 0.25]], cornice: [0.7, 0.55, 'smooth'], chimneys: 'brick', faces };
}

/** Striped arch over the mosque door. */
function arch(u, y, r0, r1, d) { const s = new THREE.Shape(); s.absarc(u, y, r1, 0, Math.PI, false); s.absarc(u, y, r0, Math.PI, 0, true); return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, d); }
/** Entrance of the older halls: pedimented white door with a tall arched stair window over it. */
function dormDoor(f, u) { f.door(u, 0.6, 1.3, 2.4, '2x4 white door', { side: 0.4, over: 0.4, look: 'white', d: 0.45, hood: 'gable' }).win(u, 4.6, 1.2, 2.6, '2x6 white round surround'); }
/** The plain brick halls of the 1950s: five even rows of wide windows. sides: { wall key: [windows, spacing] } */
function dorm(sides, words = '3x2 grey', entry, at) {
  const faces = at ? { [at]: entry } : {};
  for (const [key, [n, p]] of Object.entries(sides)) faces[key] = (f) => { for (let k = 0; k < 5; k++) f.row(0.6 + k * 2.55, 1.35, 1.9, p, `${words} sill`, { n }); };
  return { wall: 'brick', cornice: [0.3, 0.2, 'smooth'], faces };
}
/** Snyder, Scott and Weston: brick ends, a pale panelled front with three bands of windows, open ground floor on posts. */
function ribbons(key) {
  return { wall: 'brick', cornice: [0.4, 0.35, 'white'], faces: { [key]: (f) => {
    const h = f.L * 0.3; f.box(-h, h, 2.9, 11.7, 0, 0.15, 'panel').box(-h, h, 0.05, 2.9, 0, 0.05, 'dark').row(0.3, 2.3, 2.4, 2.9, '2x1 dark bare', { from: -h, to: h, d: 0.08, look: 'dark' });
    for (const y of [4.0, 6.8, 9.6]) f.row(y, 1.5, 2.2, 2.28, '3x2 white bare', { from: -h, to: h, d: 0.2, look: 'panel' }); for (const u of f.spread(Math.round(h / 2.6), -h, h)) f.box(u - 0.15, u + 0.15, 0, 2.9, 0.15, 0.45, 'white');
  } } };
}
