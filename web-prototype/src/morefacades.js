// More real fronts: the engineering campus, Davenport Hall, the Krannert Center, residence halls and churches. Same format and
// same rules as facades.js. Drawn by eye from the University Library's virtual campus tour, Wikimedia Commons and the owners'
// own pages (each building's source is in data/facade_photos.json); the photos were only looked at, not copied.
// Which photo shows which side was worked out from the measured heights. Sides nobody photographed stay plain.

import * as THREE from 'three';

const span = (n, p) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * p);
const tube = (r0, r1, h, n = 12) => new THREE.CylinderGeometry(r1, r0, h, n);
/** A stretch of curtain wall: n equal glass bays from u0 to u1. A pane is at most 12.7 m tall, so tall walls take several. */
export function glaze(f, u0, u1, y0, y1, n, words = '1x4 dark blue bare', look = 'iron', d = 0.12) {
  const p = (u1 - u0) / n, k = Math.ceil((y1 - y0) / 12.4), h = (y1 - y0) / k;
  for (let i = 0; i < k; i++) f.row(y0 + i * h, h - 0.12, p - 0.16, p, words, { n, from: u0, to: u1, d, look });
  return f;
}
/**
 * Siebel's glass walls: whole sheets of sea-green glass, not single windows. Thin light bars run level right across them, thinner dark
 * ones upright, with a heavier band at every floor. rows: heights of the panes in one storey; pale: rows of whitish glass, by index.
 */
function seaWall(f, u0, u1, y0, y1, { storey = 4.5, rows = [0.85, 1.65, 0.6, 0.75, 0.65], p = 1.65, d = 0.04, pale = [4], band = 'mullion', red = [], mint = 0 } = {}) {
  const n = Math.max(1, Math.round((u1 - u0) / p)), w = (u1 - u0) / n;
  for (let base = y0, s = 0; base < y1 - 0.3; base += storey, s++) {
    if (s) f.box(u0, u1, base - 0.11, base + 0.13, d, d + 0.2, band);
    if (mint) f.patch(u0, u1, base, Math.min(y1, base + mint), 'spandrel', d);
    for (let k = 0, y = base + mint; k < rows.length && y < y1 - 0.12; y += rows[k++]) {
      const top = Math.min(y1, k === rows.length - 1 ? base + storey : y + rows[k]);
      for (let i = 0; i < n; i++) f.patch(u0 + i * w, u0 + (i + 1) * w, y, top, pale.includes(k) && (i * 7 + s * 3) % 5 ? 'seaglass3' : (i * 5 + k * 3 + s) % 4 ? 'seaglass' : 'seaglass2', d);
      if (k || mint) f.box(u0, u1, y - 0.045, y + 0.045, d, d + 0.13, 'mullion');
    }
  }
  for (const u of red) f.patch(u - 0.22, u + 0.22, y0, y1, 'redcol', d + 0.01); // the red steel columns that show through
  for (let i = 0; i <= n; i++) { const u = Math.min(u1 - 0.03, Math.max(u0 + 0.03, u0 + i * w)); f.box(u - 0.03, u + 0.03, y0, y1, d, d + 0.07, 'glazbar'); }
  return f;
}
/** A solid standing on a ground plan: points [x, z], from y0 up to y1. */
const prism = (points, y0, y1) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0, 0);

// ---------- Siebel's courtyard side ----------
// Measured (lidar, 2019): the patio 3.3 m below the lawn, the terrace at 5.4 m with a 1.05 m parapet, the open stair between them along the
// lawn, the three glass boxes (18.95 m) and their angle, the roof terrace (14.9 m). From photos supplied by the project's owner: how the glass is divided.
const SIEBEL_FOOT = -4.4, SIEBEL_DECK = 5.4, SIEBEL_BOX = 18.95;
const siebelBoxes = [[219.0, -730.0], [234.5, -736.4], [235.4, -734.0], [242.1, -736.9], [243.3, -733.6], [249.8, -736.3]]; // front line of the three boxes, west to east
function siebelTerrace(at, k) {
  const F = SIEBEL_FOOT, T = SIEBEL_DECK, floor = [[216.0, -736.3], [239.5, -749.9], [244, -741.1], [249.6, -741.2], [249.6, -746], [252.95, -746], [252.95, -730], [219, -729.5], [217.9, -729.2], [217.0, -734.5]];
  k.add(prism(floor, F, T), 'brick'); k.add(prism(floor, T, T + 0.06), 'smooth');
  const line = (a, b, make) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L; make(at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, [dz, -dx], L, 20), L / 2); }; // outside is to the left of a -> b
  for (const [a, b] of [[[217.9, -729.2], [217.0, -734.5]], [[217.0, -734.5], [216.0, -736.3]], [[216.0, -736.3], [239.5, -749.9]], [[239.5, -749.9], [244, -741.1]], [[244, -741.1], [249.6, -741.2]]]) line(a, b, (f, h) => f.box(-h, h, T, T + 0.85, -0.5, 0, 'brick').box(-h - 0.1, h + 0.1, T + 0.85, T + 1.05, -0.62, 0.12, 'stone'));
  // The stair from the patio up along the lawn, behind a low brick wall that climbs with it.
  line([214.9, -739.9], [238.2, -752.6], (f, h) => {
    const n = 46, a = -h + 0.6, b = h - 0.4, y0 = -3.3, rise = (T - y0) / n, run = (b - a) / n, stone = [];
    for (let i = 0; i < n; i++) f.box(a + i * run, b, i ? y0 + i * rise - 0.02 : F, y0 + (i + 1) * rise, -4.3, -0.5, 'smooth');
    f.slab([[-h, F], [h, F], [h, T + 1.0], [b, T + 1.0], [a, y0 + 1.0], [-h, y0 + 1.0]], -0.55, -0.15, 'brick'); f.slab([[-h - 0.1, y0 + 1.0], [a, y0 + 1.0], [b, T + 1.0], [h + 0.05, T + 1.0], [h + 0.05, T + 1.18], [b, T + 1.18], [a, y0 + 1.18], [-h - 0.1, y0 + 1.18]], -0.65, -0.05, 'stone');
  });
  k.add(prism([[238.2, -752.6], [244, -741.1], [243, -741], [237.2, -751.6]], F, T), 'brick'); // the east end, over the way in from Goodwin Avenue
  line([239.0, -751.4], [243.8, -741.8], (f, h) => { for (let i = 0; i <= 9; i++) { const u = -h + (2 * h * i) / 9; f.box(u - 0.09, u + 0.09, 8.5, 8.72, -5.8, 0.2, 'silver'); } for (const d of [-0.4, -5.2]) { f.box(-h, h, 8.3, 8.5, d - 0.1, d + 0.1, 'silver'); for (const u of [-h + 0.4, 0, h - 0.4]) f.box(u - 0.09, u + 0.09, T, 8.3, d - 0.09, d + 0.09, 'silver'); } }); // trellis

  // The three boxes.
  const back = [[250.0, -723.4], [219.5, -723.2]]; k.add(prism([...siebelBoxes, ...back], T, SIEBEL_BOX), 'metal');
  for (let i = 0; i < siebelBoxes.length - 1; i++) line(siebelBoxes[i], siebelBoxes[i + 1], (f, h) => {
    seaWall(f, -h + 0.12, h - 0.12, T + 0.1, SIEBEL_BOX - 0.15, { p: i % 2 ? 1.2 : 1.6, red: i % 2 ? [] : [-h + 2.6, h - 1.2] });
    f.box(-h, h, SIEBEL_BOX - 0.15, SIEBEL_BOX + 0.25, -0.35, 0.22, 'greyl'); if (!(i % 2)) for (const s of [-1, 1]) f.box(s * h - 0.16, s * h + 0.16, T, SIEBEL_BOX + 0.55, -0.3, 0.5, 'greyl'); // the fins at the corners
  });
  line([219.5, -723.2], siebelBoxes[0], (f, h) => { seaWall(f, -h, h, T + 0.1, SIEBEL_BOX - 0.15, { p: 1.6 }); f.box(-h, h, SIEBEL_BOX - 0.15, SIEBEL_BOX + 0.25, -0.35, 0.22, 'greyl'); });
  k.add(prism([[217.9, -728.4], [217.7, -730.2], [219.4, -731.0], [219.6, -728.4]], T, 14.9), 'greyl'); // the broad pier where the boxes meet the long glass wall
}
/** The long glass wall over the patio: open below, with round columns and glass set back; a band of mint glass; two storeys of glass above. */
function siebelLong(f) {
  const h = f.L / 2, F = SIEBEL_FOOT; f.open();
  seaWall(f, -h, h, -3.3, 4.0, { storey: 9, rows: [2.6, 1.4, 1.7, 2.2], p: 2.0, d: -1.3, pale: [], red: [-h + 5, h - 4] }); f.box(-h, h, F, -3.28, -1.6, -1.0, 'concrete').win(-2, -3.25, 3.2, 2.5, '4x1 grey door bare', -1.15, 'glazbar');
  f.box(-h, h, 3.95, 4.15, -1.4, 0.1, 'greyl').box(-h, h, 4.15, 5.3, -1.4, 0, 'spandrel').box(-h, h, 5.3, 5.55, -0.4, 0.4, 'greyl'); for (let u = -h + 1.65; u < h - 0.5; u += 1.65) f.box(u - 0.03, u + 0.03, 4.15, 5.3, 0, 0.05, 'mullion');
  for (const u of [-6.6, -1.1, 4.4]) f.tube(u, -0.35, F, 4, 0.34, 0.34, 'greyl'); for (const s of [-1, 1]) f.box(s * (h - 0.2) - 0.2, s * (h - 0.2) + 0.2, F, 4, -1.4, 0, 'greyl');
  seaWall(f, -h, h, 5.55, 14.7, { storey: 4.6, red: [-h + 2.4, -h + 8, h - 3.2] }); f.box(-h, h, 14.7, 14.95, -0.6, 0.25, 'greyl');
  for (const s of [-1, 1]) f.box(s * h - 0.15, s * h + 0.15, 5.5, 15.1, -0.3, 0.35, 'greyl');
}
/** The crossed darker bricks (diaper work) of the Mechanical Engineering Lab's stair block. */
function lattice(f, u0, u1, y0, y1, p = 1.7, look = 'brownb') {
  const w = 0.13, H = y1 - y0;
  for (const s of [1, -1]) for (let c = u0 - H; c < u1 + H; c += p) { // each bar runs at 45 degrees; cut it to the field
    const a = Math.max(u0, s > 0 ? c : c - H), b = Math.min(u1, s > 0 ? c + H : c); if (b - a < 0.3) continue;
    const y = (u) => (s > 0 ? y0 + (u - c) : y0 + (c - u)); f.slab([[a, y(a) - w], [b, y(b) - w], [b, y(b) + w], [a, y(a) + w]], 0, 0.05, look);
  }
  return f;
}
/**
 * Siebel Center's copper drum: a shallow curved shell (15 m radius, measured in the scan) that rises from the roof terrace and is
 * cut straight on both sides. Standing-seam copper, weathered green with mauve-brown streaks from the rim, and six slot windows.
 */
function copperDrum(k) {
  const X = 216, Z = -707.7, R = 15.35, EAST = 0.352, WEST = -0.8, N = 36, FOOT = 14.9, TOP = 25.6, BACK = -712.6;
  const rnd = (i) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
  const SLOTS = [[3, 20.8, 22.5], [6, 20.4, 22.1], [9, 16.5, 18.2], [9, 19.1, 20.8], [14, 15.6, 18.0], [18, 14.9, 15.9]]; // panel, from, to
  const GREEN = ['patina', 'patina2', 'patina3', 'patina', 'patina4', 'patina2'];
  /** One panel: strips from the foot to the rim, stained from the top down. x, z: middle of the panel; turn: which way it faces. */
  const panel = (i, x, z, turn, w) => {
    const put = (y0, y1, look, d = 0, wide = w) => { if (y1 - y0 > 0.02) k.add(new THREE.PlaneGeometry(wide, y1 - y0).rotateY(turn).translate(x + Math.sin(turn) * d, (y0 + y1) / 2, z + Math.cos(turn) * d), look); };
    const a = rnd(i), joint = FOOT + 2.5 + rnd(i + 50) * 5, stain = a > 0.8 ? 2 + rnd(i + 90) * 3.2 : a > 0.45 ? 0.8 + rnd(i + 90) * 2 : 0, cut = TOP - stain;
    put(FOOT, joint, GREEN[Math.floor(rnd(i + 20) * 6)]); put(joint, cut, GREEN[Math.floor(rnd(i + 30) * 6)]); put(cut, TOP, a > 0.8 ? 'oldcopper' : 'mauve');
    for (const [s, y0, y1] of SLOTS) if (s === i) { put(y0, y1, 'glass', 0.03, w * 0.8); put(y1, y1 + 0.1, 'iron', 0.04, w * 0.95); }
    k.add(new THREE.BoxGeometry(0.05, TOP - FOOT, 0.12).rotateY(turn).translate(x + (Math.cos(turn) * w) / 2, (TOP + FOOT) / 2, z - (Math.sin(turn) * w) / 2), 'seam'); // the raised seam on one edge
    k.add(new THREE.BoxGeometry(w + 0.06, 0.16, 0.3).rotateY(turn).translate(x, TOP, z), 'seam'); // the rim
  };
  const step = (EAST - WEST) / N, w = 2 * R * Math.sin(step / 2), rim = [];
  for (let i = 0; i < N; i++) { const t = EAST - (i + 0.5) * step, r = R * Math.cos(step / 2); panel(i, X + r * Math.sin(t), Z - r * Math.cos(t), Math.PI - t, w); }
  for (let i = 0; i <= N; i++) { const t = EAST - i * step; rim.push([X + R * Math.sin(t), Z - R * Math.cos(t)]); }
  for (const [[x, z], turn, id] of [[rim[0], Math.PI / 2, 100], [rim[N], -Math.PI / 2, 200]]) { const n = Math.round((BACK - z) / w), p = (BACK - z) / n; for (let i = 0; i < n; i++) panel(id + i, x, z + (i + 0.5) * p, turn, p); }
  const roof = new THREE.Shape([...rim, [rim[N][0], BACK], [rim[0][0], BACK]].map(([x, z]) => new THREE.Vector2(x, -z)));
  k.add(new THREE.ShapeGeometry(roof).rotateX(-Math.PI / 2).translate(0, TOP - 0.2, 0), 'smooth'); // pale membrane, from the aerial photo
}
/** Brick gable with a stone coping, up to the ridge the scan shows (peak at u, heights left, middle, right). */
function peak(f, u, l, m, r, look = 'brick') { const h = f.L / 2; return f.slab([[-h, 6], [h, 6], [h, r], [u, m], [-h, l]], 0, 0.2, look).slab([[-h - 0.15, l - 0.1], [u, m - 0.1], [h + 0.15, r - 0.1], [h + 0.15, r + 0.3], [u, m + 0.35], [-h - 0.15, l + 0.3]], -0.3, 0.32, 'smooth'); }
/** Square roof windows. back: how far behind the wall, tan: roof slope. */
function skylights(f, us, y, back, tan, w = 1.7, l = 1.9) {
  const a = Math.atan(tan);
  for (const u of us) {
    f.put(new THREE.BoxGeometry(w + 0.25, 0.16, l + 0.25).rotateX(a).translate(u, y + 0.1, -back), 'iron');
    for (const s of [-1, 1]) for (const t of [-1, 1]) f.put(new THREE.BoxGeometry(w / 2 - 0.08, 0.06, l / 2 - 0.08).translate((s * w) / 4, 0.12, (t * l) / 4).rotateX(a).translate(u, y + 0.1, -back), 'pane');
  }
  return f;
}

// ---------- Beckman Institute ----------
const beckmanWall = (f, u0, u1, floors) => { // brick with thin pale stripes, small paired windows
  const top = f.eave(u0 + 0.5, u1 - 0.5);
  for (let y = 1.2; y < top - 1; y += 2.15) f.box(u0, u1, y, y + 0.28, 0, 0.06, 'smooth');
  for (let k = 0; k < floors; k++) f.row(1.9 + k * 4.3, 1.4, 1.5, 4.3, '2x1 green blue bare', { from: u0, to: u1, d: 0.1 });
};
const beckmanBay = (f, u, w, y0, y1, d = 1.3) => { f.bow(u - w / 2, u + w / 2, y0, y1, d, 'teal', 3); return glaze(f, u - w / 2 + d * 0.8, u + w / 2 - d * 0.8, y0, y1, 3, '2x6 green blue bare', 'tealf', d + 0.04); };
const beckmanPavilion = (f, u, w, top, bay) => {
  f.box(u - w / 2, u + w / 2, 0, top, 0, 0.7, 'orangeb'); for (let y = 1.2; y < top - 0.5; y += 2.15) f.box(u - w / 2 - 0.04, u + w / 2 + 0.04, y, y + 0.28, 0, 0.76, 'smooth');
  f.gable(u - w / 2, u + w / 2, top, 2.6, -4, 0.75, 'orangeb', 'smooth').win(u, top + 0.2, 2.6, 1.5, '3x1 green blue round bare', 1.32, 'orangeb');
  if (bay) beckmanBay(f, u, w * 0.62, 3.2, top - 1.6, 1.7); else for (let k = 0; k < 4; k++) f.win(u, 1.9 + k * 4.3, w * 0.55, 1.4, '6x1 green blue bare', 0.8, 'orangeb');
};
const beckmanTower = (f) => { // glass bay over a striped stone gateway
  const h = f.L / 2; for (let y = 8.4; y < 34; y += 1.7) f.box(-h - 0.05, h + 0.05, y, y + 0.32, 0, 0.12, 'smooth');
  beckmanBay(f, 0, f.L * 0.66, 7.8, 30.4, 1.2); f.arcade(-h - 0.5, h + 0.5, 0, 7.6, [[0, f.L * 0.56, 5.6]], 0, 1.5, 'smooth').patch(-f.L * 0.28, f.L * 0.28, 0, 5.4, 'dark', 0.08);
  for (const y of [1.2, 2.5, 3.8, 5.1]) for (const s of [-1, 1]) f.box(s < 0 ? -h - 0.54 : f.L * 0.3, s < 0 ? -f.L * 0.3 : h + 0.54, y, y + 0.16, 0, 1.54, 'greyp');
};

// ---------- Campus Instructional Facility ----------
const cifFins = (f, u0, u1, y0, y1, p = 2.55) => { // tall brick fins with narrow dark slots between them
  const n = Math.round((u1 - u0) / p), q = (u1 - u0) / n;
  for (let i = 0; i <= n; i++) f.box(u0 + i * q - 0.72, u0 + i * q + 0.72, y0, y1, 0, 0.45, 'terra');
  return glaze(f, u0, u1, y0, y1, n, '1x5 dark blue bare', 'dark', 0.08);
};
const cifStair = (f, slot) => { // brick stair tower: one glass slit from door to roof, and stitched joints down the brick
  f.belt(0, 0.6, 0.1, 'iron').box(slot - 1.0, slot + 1.0, 0, f.eave() - 0.2, 0, 0.05, 'iron');
  for (const [y, h] of [[0.4, 2.7], [3.6, 7.6], [11.6, 7.6], [19.6, 7.6]]) f.win(slot, y, 1.6, h, h < 3 ? '2x1 dark door bare' : '2x4 dark blue bare', 0.1, 'iron');
  for (const u of [-0.55, -0.32, -0.09]) f.box(-Math.sign(slot) * -u * f.L - 0.05, -Math.sign(slot) * -u * f.L + 0.05, 0.6, f.eave() - 0.3, 0, 0.03, 'brownb');
};
/** A wall of glass: dark posts standing out, a bold band at every floor. */
export const curtain = (f, u0, u1, floors, n, d, words = '1x3 grey blue bare') => {
  for (let k = 0; k + 1 < floors.length; k++) { glaze(f, u0, u1, floors[k] + 0.35, floors[k + 1] - 0.35, n, words, 'iron', d); f.box(u0, u1, floors[k] - 0.35, floors[k] + 0.35, d - 0.1, d + 0.12, 'steel'); }
  for (let i = 0; i <= n; i++) { const u = u0 + (i * (u1 - u0)) / n; f.box(u - 0.07, u + 0.07, floors[0], floors.at(-1), d, d + 0.28, 'iron'); }
};

const cifNorth = (f) => { // Springfield Avenue
  const h = f.L / 2; f.patch(-h, h, 0, 8, 'dkgrey', 0.05); glaze(f, -h + 0.6, h - 0.6, 0.4, 3.9, 24, '1x1 dark blue bare', 'dkgrey', 0.1); glaze(f, -h + 0.6, h - 0.6, 4.4, 7.7, 24, '1x1 dark blue bare', 'dkgrey', 0.1);
  f.box(-h - 0.4, h + 0.4, 7.9, 9.1, 0, 0.9, 'steel'); const n = 8, p = f.L / n;
  for (let i = 0; i < n; i++) cifFins(f, -h + i * p + 1.05, -h + (i + 1) * p - 1.05, 9.1, 23.2);
  for (let i = 0; i <= n; i++) f.box(-h + i * p - 0.25, -h + i * p + 0.25, 0, 24.4, 0.75, 1.25, 'steel');
  f.box(-h, h, 23.2, 24.4, 0, 0.5, 'steel');
};
const cifWest = (f) => { // Wright Street: a glass-fronted box hangs over the concrete wall with the university's name; entrance to its right
  const h = f.L / 2, b = h - 7.4, D = 2.0;
  f.box(-h, b, 0, 5.1, 0, 0.12, 'concrete'); glaze(f, -h + 0.8, b, 5.2, 8.8, 11, '1x1 grey blue bare', 'iron', 0.1); // wall and the band of glass on it
  f.box(b - 11.6, b - 1.2, 2.9, 4.0, 0.1, 0.17, 'iron'); // the sign: letters as small blocks
  let u = b - 11.2; for (const word of [10, 2, 8]) { for (let i = 0; i < word; i++, u += 0.44) f.box(u, u + 0.3, 3.15, 3.75, 0.15, 0.24, 'silver'); u += 0.45; }
  f.box(-h, b, 9.0, 10.2, 0, D + 0.12, 'steel').box(-h + 0.1, b - 0.1, 8.9, 9.0, 0, D, 'smooth').box(-h, b, 23.2, 24.4, 0, D, 'iron');
  f.box(-h, -h + 0.9, 10.2, 23.2, 0, D, 'terra').box(b - 0.9, b, 10.2, 23.2, 0, D, 'terra').box(-h + 0.9, b - 0.9, 10.2, 23.2, 0, D - 0.9, 'iron');
  glaze(f, -h + 0.9, b - 0.9, 10.3, 23.1, 11, '1x5 dark blue bare', 'iron', D - 0.8); for (let i = 1; i < 11; i++) { const m = -h + 0.9 + (i * (b + h - 1.8)) / 11; f.box(m - 0.05, m + 0.05, 10.3, 23.1, D - 0.85, D - 0.6, 'dkgrey'); }
  f.box(-h + 0.3, -h + 0.7, 0, 9, D - 0.5, D - 0.1, 'iron');
  f.patch(b, h, 0, 24.3, 'iron', 0.04); curtain(f, b + 0.2, h - 0.1, [5.2, 9.8, 14.4, 19.0, 23.9], 4, 0.12, '1x2 grey blue bare');
  f.row(1.0, 3.5, 1.65, 1.8, '1x2 dark door bare', { n: 4, from: b + 0.1, to: h, d: 0.1, look: 'iron' }).box(b - 0.3, h + 0.2, 4.7, 5.1, 0, 2.8, 'iron').box(b - 1, h, 0, 0.9, 0, 2.6, 'concrete').steps(b - 1, h, 0.9, 2.6, 6, 'concrete');
  f.box(-h, b - 1.6, 0, 0.95, 3.6, 3.95, 'concrete').box(-h, b - 1.6, 0, 0.6, 0.15, 3.6, 'green');
};
const cifEast = (f) => { // glass end towards the quad: three tall floors, one bay standing forward beside the stair tower
  const h = f.L / 2, F = [5.3, 11.5, 17.7, 23.9]; f.patch(-h, h, 0, 24.3, 'iron', 0.04); glaze(f, -h + 0.3, h - 0.5, 0.3, 4.8, 13, '1x2 grey blue bare', 'iron', 0.08);
  f.box(-h, h, 4.9, 5.5, 0, 2.2, 'steel').box(-h + 1.2, -h + 8.6, 5.5, 24.2, 0, 1.9, 'glass'); curtain(f, -h + 1.2, -h + 8.6, F, 5, 1.95); for (const u of [-h + 1.2, -h + 8.6]) for (const y of F) f.box(u - 0.1, u + 0.1, y - 0.35, y + 0.35, 0, 2.05, 'steel');
  f.box(-h + 8.8, -h + 9.8, 5.5, 23.9, 0, 0.5, 'terra'); curtain(f, -h + 9.9, h - 2.2, F, 10, 0.15); f.box(h - 2.1, h, 5.5, 23.9, 0, 0.5, 'terra').box(h - 0.2, h + 0.3, 0, 24.4, 0.8, 1.3, 'steel');
};

// ---------- Foreign Languages (Literatures, Cultures & Linguistics) ----------
const flbFace = (bays) => (f) => { // brick piers carry a top floor that sticks out all round
  const h = f.L / 2, p = (f.L - 4) / bays;
  f.box(-h - 1.2, h + 1.2, 11.5, f.eave() + 0.15, 0, 1.2, 'brick').box(-h - 1.1, h + 1.1, 11.2, 11.5, 0, 1.1, 'smooth').patch(-h + 1, h - 1, 0, 4.0, 'dark', 0.05).row(0.4, 2.8, 2.3, 2.6, '1x1 dark bare', { from: -h + 1, to: h - 1, d: 0.08, look: 'dark' });
  f.row(12.6, 1.7, 1.75, 4.4, '1x1 dark sill', { d: 1.25, look: 'brick' });
  for (const y of [4.0, 7.7]) f.box(-h + 0.5, h - 0.5, y, y + 1.3, 0, 0.55, 'brick');
  for (let i = 0; i <= bays; i++) { const u = -h + 2 + i * p; f.box(u - 1.35, u + 1.35, 0, 11.3, 0, 1.1, 'brick'); if (i < bays) for (const y of [5.6, 9.3]) f.groups([u + p / 2], 2, y, 1.6, 1.8, 3.1, '1x1 dark bare', { d: 0.1 }); }
};

// ---------- Residence halls ----------
/** Brick halls of the 1930s to 50s: small white sash windows in even rows. */
const sashRows = (floors, y0, fh, p) => (f) => { for (let k = 0; k < floors; k++) f.row(y0 + k * fh, 1.5, 1.05, p, k ? '2x2 white sill' : '2x3 white lintel'); };
const allenEnd = (f) => { // gabled end with one very tall arched window over a balcony
  const s = (f.eave() - 1.2) / 5; f.belt(0, 2.6, 0.1, 'concrete').belt(5.4, 0.25);
  for (let k = 1; k < 5; k++) for (const u of [-4.1, 4.1]) f.win(u, 0.7 + k * s, 1.1, 1.55, '2x2 white key');
  f.win(0, 5.5, 1.9, 7.6, '3x7 white round key', 0.08).box(-1.9, 1.9, 4.4, 4.7, 0, 0.9, 'white').rail(-1.8, 1.8, 4.7, 0.8).gable(-3, 3, f.eave() - 0.3, 1.8, -2, 0.25, 'brick');
};
/** One side of Wardall Hall's precast frame: window, green panel and a deep fin in every bay of every floor. */
const wardall = (f, u0, u1, n) => {
  const p = (u1 - u0) / n; f.box(u0, u1, 3.9, 33.7, 0, 0.12, 'cream').patch(u0, u1, 0, 3.7, 'dark', 0.06).row(0.4, 2.7, p - 0.9, p, '2x1 grey bare', { n, from: u0, to: u1, d: 0.1, look: 'dark' });
  for (let k = 0; k < 12; k++) { const y = 4.3 + k * 2.46; f.row(y + 0.85, 1.35, 1.75, p, '2x1 white bare', { n, from: u0, to: u1, d: 0.2, look: 'cream' }); for (let i = 0; i < n; i++) { const u = u0 + (i + 0.5) * p; f.patch(u - 0.88, u + 0.88, y, y + 0.72, 'panelgreen', 0.24); } }
  for (let i = 0; i <= n; i++) { const u = u0 + i * p; f.box(u - 0.2, u + 0.2, 0, 33.8, 0.1, 0.6, 'cream'); }
};
const larHall = { wall: 'brick', roof: [7, 7], base: [0.7, 'concrete'], cornice: [0.45, 0.45, 'white'], faces: { 'N>9 S>9 E>9 W>9': sashRows(4, 1.1, 3.25, 3.1) } };

export const MORE = {
  // ---------- Bardeen Quad ----------
  // Built after the 2019 scan: sizes from the map, details from the university's renderings and photos of both ends.
  'Campus Instructional Facility': { wall: 'terra', height: 24.4, roof: [0, 0], faces: {
    'N#0 W#0 E#0': (f) => f.open(), // the mapped outline is the edge of the roof (checked on the 2023 aerial photo); the walls stand 2.6 m further in
    'S#0': (f) => { f.belt(0, 0.6, 0.1, 'iron'); const h = f.L / 2; glaze(f, h - 27.2, h - 6.4, 0.9, 19, 4, '1x6 dark blue bare', 'dark', 0.06); for (let i = 0; i <= 4; i++) f.box(Math.max(h - 28, h - 27.2 + i * 5.2 - 2.0), Math.min(h - 5.5, h - 27.2 + i * 5.2 + 2.0), 0, 19.2, 0, 0.3, 'terra'); f.box(h - 28, h - 5.5, 19.2, 19.9, 0, 0.35, 'greyp'); },
    'E#1': (f) => cifStair(f, -2.9), 'W#1': (f) => cifStair(f, 2.9),
  }, extra: (at, k, box) => {
    k.add(box(70.8, 24.4, 23.2).translate(-91.7, 12.2, -563), 'terra'); cifNorth(at(-91.7, -574.6, 'N', 70.8, 24.4)); cifWest(at(-127.1, -563, 'W', 23.2, 24.4)); cifEast(at(-56.3, -563, 'E', 23.2, 24.4));
    k.add(box(77, 0.7, 26.8).translate(-91.7, 24.75, -564.4), 'steel'); k.add(box(76.2, 0.12, 26).translate(-91.7, 25.15, -564.4), 'panel'); // thin roof over it all
    k.add(box(68.3, 3.4, 9.6).translate(-91.7, 26.1, -546.6), 'terra'); k.add(box(68.8, 0.25, 10).translate(-91.7, 27.9, -546.6), 'iron'); k.add(box(67.6, 0.1, 9).translate(-91.7, 28.03, -546.6), 'panel');
    for (const [x, d, s] of [[-126, 'W', 1], [-57.75, 'E', -1]]) { const w = at(x, -546.8, d, 9.5, 28); w.box(s * 2.9 - 1, s * 2.9 + 1, 24.2, 27.6, 0, 0.06, 'iron').win(s * 2.9, 24.4, 1.6, 3.0, '2x2 dark blue bare', 0.12, 'iron'); }
  } },

  'Mechanical Engineering Lab': { wall: 'brick', roof: [0, 0], base: [0.9, 'smooth'], faces: {
    'W#2': (f) => { // the stair block with crossed brickwork, facing the sculpture
      const t = f.eave(), h = f.L / 2; lattice(f, -1.7, h - 0.2, 5.4, t - 0.9); lattice(f, -h + 0.2, -1.7, 7.4, 12.4);
      f.belt(4.7, 0.3).box(-h - 0.2, h + 0.3, t - 0.55, t + 0.15, -0.3, 0.35, 'smooth').gable(-h, -1.7, t, 1.5, -4, 0.3, 'brick', 'smooth');
      f.win(-4, 1.9, 1.7, 4.6, '4x7 white round surround', 0.08).win(-4, 13.4, 1.8, 1.6, '4x3 white surround', 0.08).box(-5.4, -2.6, 13.0, 13.3, 0, 0.2, 'smooth');
    },
    'W#0': (f) => { f.row(1.3, 2.5, 1.9, 4.2, '4x4 white surround', { n: 6 }).row(5.2, 1.9, 1.9, 4.2, '4x3 white surround', { n: 6 }); for (const u of span(6, 4.2)) for (let i = 0; i < 4; i++) f.box(u - 0.9 + i * 0.5, u - 0.65 + i * 0.5, 4.5, 4.75, 0, 0.05, 'smooth'); f.box(-f.L / 2, f.L / 2, 8.1, 8.4, 0, 0.6, 'white'); skylights(f, span(6, 4.2), 11.55, 4.2, 0.67); },
    'W#1': (f) => { // the gable
      f.box(-5.9, 5.9, 0, 9.4, 0, 0.35, 'brick').gable(-5.9, 5.9, 9.4, 4.0, -3, 0.35, 'brick', 'smooth').box(-6, 6, 0.85, 1.1, 0, 0.45, 'smooth');
      f.box(-2.7, 2.7, 0.2, 5.2, 0, 0.55, 'smooth').win(0, 0.35, 3.8, 2.9, '6x3 white door', 0.6, 'smooth').win(0, 5.3, 4.5, 2.9, '6x4 white seg surround', 0.42, 'brick');
      f.win(0, 10.2, 1.1, 1.1, '2x2 white round surround', 0.42, 'brick'); for (const u of [-4.4, 4.4]) f.win(u, 1.3, 1.1, 2.5, '3x4 white surround', 0.42, 'brick').win(u, 5.2, 1.1, 2.4, '3x4 white surround', 0.42, 'brick');
    },
    'W#3': (f) => { f.row(1.3, 2.5, 1.9, 4.0, '4x4 white surround', { n: 3 }).row(5.2, 1.9, 1.9, 4.0, '4x3 white surround', { n: 3 }); skylights(f, [-2, 2], 11.62, 4.2, 0.66); },
    'W#4': (f) => { f.win(-4, 1.2, 1.2, 3.2, '3x5 white surround').win(-4, 5.6, 1.2, 3.4, '3x5 white surround').row(1.3, 2.3, 1.5, 3.2, '3x4 white surround', { n: 2, from: -1.5, to: 5 }); },
    'N#0': (f) => { for (const [y, h] of [[1.2, 2.3], [5.1, 2.2], [9, 2.2], [12.9, 1.9]]) f.row(y, h, 2.2, 4.0, '4x4 white sill'); f.belt(4.6, 0.25); },
    'S#0': (f) => f.row(1.2, 2.3, 1.6, 3.4, '3x3 white sill').row(4.8, 1.8, 1.6, 3.4, '3x3 white sill'),
    'S#1': (f) => f.win(-2.6, 1.6, 1.6, 3.4, '3x4 white round brick'),
  } },

  'Talbot Laboratory': { wall: 'brick', roof: [0, 2], base: [0.6], same: 'south', cornice: [0.7, 0.35, 'smooth'], corniceFrom: 14, faces: {
    'E#0': (f) => { // Bardeen Quad: arched top windows, stone centre
      const side = [-1, 1].flatMap((s) => Array.from({ length: 5 }, (_, i) => s * (8 + i * 4.3)));
      f.belt(7.1, 0.45, 0.15).quoins('smooth', 0.7, 15);
      for (const u of side) f.win(u, 0.8, 1.7, 1.8, '3x3 white sill').win(u, 3.8, 1.7, 2.3, '4x4 white sill').win(u, 7.8, 1.7, 2.2, '4x4 white bare').box(u - 0.95, u + 0.95, 10.05, 11.2, 0, 0.1, 'smooth').win(u, 11.3, 1.7, 2.9, '4x5 white round key');
      f.box(-5.4, 5.4, 15.2, 17.4, -0.6, 0.55, 'smooth').box(-5.6, 5.6, 17.2, 17.6, -0.7, 0.75, 'smooth');
      for (const u of [-5, -2, 2, 5]) f.box(u - 0.45, u + 0.45, 7.5, 15.3, 0, 0.4, 'smooth');
      f.win(0, 10.4, 1.9, 4.2, '4x6 white round surround', 0.08); for (const u of [-3.5, 3.5]) f.win(u, 8, 0.9, 1.9, '2x3 white surround').win(u, 11.8, 0.9, 1.9, '2x3 white surround').win(u, 3.8, 1.2, 2.2, '3x4 white surround');
      f.door(0, 0.7, 2.1, 3.3, '2x4 dark door', { side: 0.9, over: 1.1, d: 0.5, hood: 'gable' }).columns([-1.55, 1.55], 0.7, 4.2, 0.24, 0.95, 'smooth').box(-2.1, 2.1, 4.2, 5.1, 0, 1.25, 'smooth');
    },
    'N#1 S#1 N#2 S#0': (f) => { f.belt(7.1, 0.45, 0.15).quoins('smooth', 0.7, 14); for (const [y, h] of [[0.8, 1.8], [3.8, 2.3], [7.8, 2.2]]) f.row(y, h, 1.6, 3.9, '4x4 white sill', { n: 3 }); f.row(11.3, 2.7, 1.6, 3.9, '4x5 white round key', { n: 3 }); },
  } },

  // ---------- North of Springfield Avenue ----------
  'Beckman Institute': { wall: 'orange', roof: [7, 7], faces: {
    'S#0': (f) => { beckmanWall(f, -f.L / 2, 12, 5); beckmanWall(f, 22, f.L / 2, 6); beckmanPavilion(f, -36, 9, 21.6, false); beckmanPavilion(f, -8, 9, 21.6, false); beckmanPavilion(f, 17, 10, 25.8, true); },
    'S#1': (f) => { beckmanWall(f, -f.L / 2, 4, 6); beckmanPavilion(f, 9, 9.4, 25.8, true); },
    'S#3': beckmanTower, 'E#2': beckmanTower, 'W#1': beckmanTower,
  }, extra: (at, k, box) => { // stepped crown and small glass pyramid; the scan puts the tip at 38.3 m
    k.add(box(6.6, 1.1, 7.6).translate(-12, 36.0, -886), 'orangeb'); k.add(box(6.8, 0.25, 7.8).translate(-12, 36.6, -886), 'smooth'); k.add(tube(3.5, 0.05, 1.7, 4).rotateY(Math.PI / 4).translate(-11.8, 37.5, -885.5), 'teal');
  } },

  'Siebel Center for Computer Science': { wall: 'brick', roof: [1, 1],
    trimRoof: (x, y, z) => (x > 217 && z < -727 && y > 18 && y < 19.2 || x > 213 && z < -733 && y < 9 ? SIEBEL_FOOT - 1 : x > 203.5 && x < 224 && z > -729 && z < -712 ? Math.min(y, 20.2 + (z + 722) * 0.5) : y), // terrace, glass boxes and the scan's bump for the copper drum are modelled below
    faces: {
    'W#0': (f) => { // stone foot, three rows of single windows, a strip of glass under the roof
      const h = f.L / 2; f.patch(-h, h, 0, 4.4, 'stone', 0.06); for (const y of [5.6, 9.6, 13.6]) f.row(y, 1.9, 1.25, 3.7, '2x2 grey bare'); f.patch(-h, h, 16.8, 20.4, 'metal', 0.06).row(17.2, 2.6, 1.7, 1.9, '1x2 grey blue bare', { d: 0.1, look: 'greyl' }).box(-h - 0.5, h + 0.5, 20.4, 20.9, -1, 1.5, 'steel');
    },
    'N#1': (f) => { // the glazed end block: metal panels, then the stone stair tower with its slit of light
      const h = f.L / 2, t = f.eave(); f.patch(-h, h - 6.4, 5, t, 'silverp', 0.06).patch(-h, h - 6.4, 0, 5, 'stone', 0.06).box(h - 6.2, h + 0.2, 0, t + 1.5, -1, 0.7, 'stone').box(h - 5, h + 0.1, t + 1.5, t + 3.2, -4, 0.5, 'glass');
      for (const y of [1, 11]) f.win(h - 3, y, 0.8, 9.6, '1x3 dark blue bare', 0.76, 'stone'); f.put(new THREE.BoxGeometry(9.5, 0.35, 9).rotateX(-0.12).translate(h - 3, t + 3.7, -2.4), 'bronze');
    },
    'E#2': (f) => { // Goodwin Avenue: stone wall, clerestory, tilted dark roof
      const h = f.L / 2, t = f.eave(); f.patch(-h, h, 0, t, 'stone', 0.06); f.box(-h, h, t - 1.6, t + 0.5, -0.4, 0.12, 'glass').row(t - 1.5, 1.2, 1.7, 1.9, '1x1 dark blue bare', { d: 0.16, look: 'iron' }).put(new THREE.BoxGeometry(f.L + 4, 0.35, 8).rotateX(-0.1).translate(-1, t + 1.0, -1.2), 'bronze');
    },
    'N#5 N#6': (f) => f.patch(-f.L / 2, f.L / 2, 5, f.eave() - 0.3, 'silverp', 0.06).patch(-f.L / 2, f.L / 2, 0, 5, 'stone', 0.06),
    'E#1': (f) => { for (let u = 2.2; u < f.L / 2 - 0.6; u += 1.9) { const t = Math.min(19, f.eave(u - 0.9, u + 0.9)) - 0.6; for (let y = 4.6; y + 3.2 < t; y += 3.7) f.win(u, y, 1.75, 3.5, '1x5 grey blue bare', 0.1, 'greyl'); } },
    'N#0 E#4 W#2 W#5 W#6 S#5': (f) => f.open(), // the terrace, see siebelTerrace
    'N#2': siebelLong,
    'N#3 E#8': (f) => { // the low glass room beside the patio, half in the lawn; above its roof the main wall carries on
      const h = f.L / 2, a = f.nz < -0.5 ? 0.4 : h; f.open(); seaWall(f, -h, a, SIEBEL_FOOT + 1.1, 5.2, { storey: 12, rows: [0.9, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8, 0.8], p: 1.35, pale: [] }); f.box(-h, h, SIEBEL_FOOT, SIEBEL_FOOT + 1.1, -0.4, 0.02, 'concrete');
      f.box(-h, a, 5.2, 5.5, -0.5, 0.15, 'greyl').box(-h, a, 5.5, 6.35, -0.1, -0.05, 'railglass').box(-h, a, 6.35, 6.43, -0.12, -0.02, 'silver'); for (const u of [-h, a]) f.box(u - 0.12, u + 0.12, SIEBEL_FOOT, 5.5, -0.2, 0.2, 'greyl');
      if (a < h) { seaWall(f, a, h, 0, 18.9, { storey: 4.6, mint: 0.9, p: 1.3 }); f.slab([[a, 18.8], [h, 18.8], [h, 19.9], [a, 19.05]], -0.4, 0.12, 'greyl'); } else f.win(0, SIEBEL_FOOT + 1.15, 1.7, 2.4, '2x1 grey door bare', 0.12, 'glazbar');
    },
    'N#4': (f) => { const h = f.L / 2; f.patch(-h, h, 0, 4.4, 'iron', 0.05); f.win(0, 0.1, 6.5, 3.2, '4x1 grey door bare', 0.1, 'iron'); seaWall(f, -h, h, 4.5, 18.9, { storey: 4.7, mint: 1.0, rows: [1.1, 0.8, 1.0, 0.8], p: 1.4 }); for (const y of [4.5, 9.2, 13.9]) f.box(-h, h, y - 0.12, y + 0.1, 0, 1.0, 'greyl'); }, // strips of glass under light sunshades
  }, extra: (at, k) => {
    siebelTerrace(at, k);
    const c = at(175, -738, 'E', 34, 21); c.fill(4, 19.5); c.patch(-17, 17, 0, 4.6, 'stone', 0.06); for (const y of [6, 10.2]) c.row(y, 1.9, 1.25, 3.7, '2x2 grey bare', { d: 0.1 }); seaWall(c, -17, 17, 14.2, 18.6, { storey: 6, rows: [0.8, 1.5, 0.7, 1.4], p: 1.6, d: 0.1, pale: [0] }); c.box(-17.5, 17.5, 18.9, 19.5, -1, 1.6, 'steel');
    const v = at(197.8, -724.0, [-0.05, -0.999], 7.6, 21), w = at(206.8, -722.75, 'N', 8.4, 21); seaWall(v, -3.8, 3.8, 5.5, 19.8, { storey: 4.7, mint: 0.9, p: 1.25 }); seaWall(w, -4.2, 4.2, 14.95, 19.8, { mint: 0.9, p: 1.25 }); // the storeys beside the drum, under a deep brown eave
    const x = at(202.75, -723.6, 'E', 1.8, 21); x.patch(-0.9, 0.9, 14.9, 19.8, 'greyl', 0.02);
    k.add(new THREE.BoxGeometry(24, 0.4, 4).translate(197.6, 20.05, -723.6), 'bronze');
    const r = at(210.25, -726.05, [-0.283, -0.959], 18, 16.2); r.box(-9, 9, 14.9, 16.05, -0.1, -0.04, 'railglass').box(-9, 9, 16.05, 16.13, -0.12, -0.02, 'silver'); // glass rail of the roof terrace
    for (let u = -9; u <= 9; u += 1.8) r.box(u - 0.03, u + 0.03, 14.9, 16.1, -0.13, -0.02, 'silver');
    copperDrum(k);
  } },

  'Digital Computer Laboratory': { wall: 'orange', roof: [2, 1], faces: {
    'W#0': (f) => { // north block, grey metal and an arched glass entrance, south block
      const row = (a, b, n) => { for (const c of span(n, 9.6)) f.groups([(a + b) / 2 + c], 3, 5.0, 1.75, 1.7, 2.35, '1x1 dark lintel').groups([(a + b) / 2 + c], 3, 8.9, 1.75, 1.7, 2.35, '1x1 dark lintel').groups([(a + b) / 2 + c], 3, 1.3, 1.0, 0.9, 2.35, '1x1 dark bare'); };
      row(-f.L / 2, 6.8, 3); row(17.2, f.L / 2, 1); f.box(7, 11.8, 0, 13, 0, 0.15, 'greyp'); for (let y = 1.6; y < 12.5; y += 1.35) f.box(7, 11.8, y, y + 0.07, 0.1, 0.2, 'midgrey');
      f.slab([[11.8, 0], [17, 0], [17, 13], [16.5, 14.4], [15.6, 15.3], [14.4, 15.6], [13.2, 15.3], [12.3, 14.4], [11.8, 13]], -1, 0.4, 'iron'); glaze(f, 12.0, 16.8, 3.2, 12.9, 4, '1x5 dark blue bare', 'iron', 0.45); f.win(14.4, 13.1, 4.2, 2.1, '4x1 dark blue round bare', 0.45, 'iron').win(14.4, 0.2, 3.6, 2.6, '3x1 dark door', 0.45, 'iron');
    },
    'S#0': (f) => { for (const u of span(3, 8.2)) f.groups([u], 2, 5.0, 1.9, 2.0, 4.0, '1x1 dark lintel').groups([u], 2, 8.8, 1.9, 2.0, 4.0, '1x1 dark lintel').groups([u], 2, 1.4, 0.95, 0.95, 4.0, '1x1 dark bare'); },
    'S>9': (f) => f.groups([0], 2, 5.0, 1.9, 2.0, 4.6, '1x1 dark lintel').groups([0], 2, 8.8, 1.9, 2.0, 4.6, '1x1 dark lintel').groups([0], 2, 1.4, 0.95, 0.95, 4.6, '1x1 dark bare'),
    'S<7': (f) => { const t = Math.min(12.4, f.eave()), h = f.L / 2; f.patch(-h, h, 0, t, 'iron', 0.05); glaze(f, -h, h, 2.4, t - 0.2, 3, '1x6 dark blue bare', 'iron', 0.1); },
  } },

  'Newmark Civil Engineering Laboratory': { wall: 'brick', roof: [2, 2], faces: {
    'S#0': (f) => { // low lab wing: brick panels in a concrete frame, slots of dark glass beside the posts
      for (const [a, b, t] of [[-f.L / 2, 18, 6.6], [18, f.L / 2, 9.4]]) { const n = Math.round((b - a) / 7.6), p = (b - a) / n; f.box(a, b, t - 0.9, t + 0.1, 0, 0.3, 'concrete').box(a, b, t * 0.52, t * 0.52 + 0.5, 0, 0.25, 'concrete'); for (let i = 0; i <= n; i++) { const u = a + i * p; f.box(u - 0.3, u + 0.3, 0, t, 0, 0.35, 'concrete'); if (i && i < n) f.win(u - 0.75, 0.6, 0.6, t * 0.45, '1x1 dark bare', 0.1, 'concrete').win(u + 0.75, 0.6, 0.6, t * 0.45, '1x1 dark bare', 0.1, 'concrete'); } }
    },
    'N#1 E#0': (f) => { const t = Math.min(f.eave() + 0.1, 18.5); if (t > 12) f.box(-f.L / 2, f.L / 2, t - 1.0, t, 0, 0.3, 'concrete'); },
  }, extra: (at) => {
    for (const [x, z, d, L] of [[33, -708.6, 'S', 22], [55.6, -709.6, 'S', 23], [89, -710.6, 'S', 29.5], [48, -748.2, 'N', 54]]) { // the office floors above it
      const f = at(x, z, d, L, 18.5), n = Math.round(L / 7.4), p = L / n; f.fill(6, 18.5); f.box(-L / 2, L / 2, 17.4, 18.6, 0, 0.35, 'concrete').box(-L / 2, L / 2, 12.9, 13.4, 0, 0.25, 'concrete').box(-L / 2, L / 2, 8.4, 8.9, 0, 0.25, 'concrete');
      for (let i = 0; i <= n; i++) { const u = Math.max(-L / 2 + 1.2, Math.min(L / 2 - 1.2, -L / 2 + i * p)); f.box(u - 0.25, u + 0.25, 8.4, 17.6, 0, 0.35, 'concrete').box(u - 1.25, u - 1.1, 8.4, 17.6, 0, 0.3, 'concrete').box(u + 1.1, u + 1.25, 8.4, 17.6, 0, 0.3, 'concrete'); for (const s of [-0.68, 0.68]) for (const y of [9.6, 14.1]) f.win(u + s, y, 0.65, 2.6, '1x1 dark bare', 0.1, 'concrete'); }
    }
  } },

  // ---------- Green Street ----------
  'Materials Science & Engineering Building': { wall: 'brick', roof: [0, 0], base: [1.4], belts: [[4.8, 0.4]], cornice: [0.45, 1.0, 'bronze'], same: 'east', faces: {
    'S#0': (f) => { // Green Street front between the two corner pavilions
      const at = span(9, 3.0); for (const u of at) { if (Math.abs(u) > 4) f.win(u, 1.9, 1.5, 2.2, '1x2 white sill'); f.win(u, 6.0, 1.5, 2.5, '1x2 white sill').win(u, 10.6, 1.5, 2.5, '1x2 white sill'); }
      for (const u of span(10, 3.0)) f.box(u - 0.35, u + 0.35, 5.3, 14.2, 0, 0.2, 'brick').box(u - 0.45, u + 0.45, 13.5, 14.3, 0, 0.3, 'smooth'); f.box(-f.L / 2, f.L / 2, 14.3, 15.0, 0, 0.3, 'smooth').dormers([-8, 0, 8], 0.9, 3.2, 0.8, '4x1 white', { look: 'green', roof: 'copper', shape: 'flat', back: 1.4 });
      f.box(-4.7, 4.7, 0, 5.0, 0, 0.7, 'smooth').box(-5, 5, 4.6, 5.1, 0, 0.95, 'smooth'); for (const u of [-2.9, 0, 2.9]) f.win(u, 0.4, 1.9, 3.5, '2x3 wood door', 0.76, 'smooth');
    },
    'S': (f) => { f.row(1.9, 2.2, 1.6, 3.4, '1x2 white sill', { n: 4 }).row(6.0, 2.5, 1.6, 3.4, '1x2 white sill', { n: 4 }).row(10.6, 2.5, 1.6, 3.4, '1x2 white sill', { n: 4 }); f.box(-f.L / 2, f.L / 2, 13.9, 16.2, 0, 0.18, 'smooth').row(14.5, 1.1, 0.8, 1.15, '1x1 white bare', { n: 7, d: 0.24, look: 'smooth' }); },
    'W E#0': (f) => { for (const [y, h] of [[1.9, 2.2], [6, 2.5], [10.6, 2.5]]) f.row(y, h, 1.5, 3.3, '1x2 white sill'); },
    'N': (f) => { for (const [y, h] of [[1.9, 2.0], [6, 2.4], [10.2, 2.4]]) f.row(y, h, 1.5, 3.1, '1x2 white sill'); },
  } },

  'Transportation Building': { wall: 'brick', roof: [0, 0], base: [1.1], belts: [[4.9, 0.45]], cornice: [0.4, 1.1, 'green'], faces: {
    'W#0': (f) => { // Mathews Avenue
      const at = span(5, 5.4); f.groups(at, 3, 5.7, 2.9, 1.15, 1.32, '1x2 stone surround').groups(at, 3, 9.9, 2.5, 1.15, 1.32, '1x2 stone surround'); for (const u of at) if (u) f.groups([u], 2, 1.4, 2.7, 1.4, 2.1, '1x2 dark sill');
      f.door(0, 0.2, 2.4, 3.1, '3x3 dark door', { side: 0.7, over: 0.5, d: 0.3 }).box(-3, 3, 4.2, 4.65, 0, 2.6, 'iron'); for (const u of [-2.6, 2.6]) f.ball(u, 3.95, 2.2, 0.2, 'lamp');
    },
    'W': (f) => { f.groups([-3.4, 3.4], 3, 5.7, 2.9, 1.15, 1.32, '1x2 stone surround').groups([-3.4, 3.4], 3, 9.9, 2.4, 1.15, 1.32, '1x2 stone surround').groups([-3.4, 3.4], 2, 1.4, 2.7, 1.4, 2.1, '1x2 dark sill'); },
  } },

  'Wesley United Methodist Church': { wall: 'limestone', roof: [0, 0], faces: {
    'N#2': (f) => { f.arcade(-3.2, 3.2, 0, 7.2, [[0, 3.4, 5.4]], 0, 1.6, 'stone').win(0, 0.4, 3.2, 4.8, '4x4 wood round door', 0.1).box(-3.4, 3.4, 7.2, 7.6, -0.4, 1.8, 'smooth'); },
    'W#0 W#1 W#2 W#3 W#5 E#1 E#5 E#4': (f) => { if (f.eave() < 8) return; const n = Math.max(1, Math.round(f.L / 3.8)); f.row(2.2, Math.min(8, f.eave() - 4), 0.85, f.L / n, '2x6 dark stained bare', { n }); for (let i = 0; i <= n; i++) { const u = -f.L / 2 + (i * f.L) / n; f.box(u - 0.5, u + 0.5, 0, f.eave() + 0.6, 0, 0.8, 'stone').box(u - 0.32, u + 0.32, f.eave() + 0.6, f.eave() + 1.1, 0, 0.55, 'stone'); } },
  }, extra: (at, k, box) => { // stepped tower and spire; the scan has the tip at 59.2 m
    const X = 174.3, Z = -291.1, q = (w, y0, y1) => k.add(box(w, y1 - y0, w).translate(X, (y0 + y1) / 2, Z), 'stone');
    q(6.6, 0, 24.2); q(5.4, 24.2, 27.6); q(4.4, 27.6, 30.6); q(3.4, 30.6, 33.4); k.add(tube(1.25, 1.1, 2.6, 8).translate(X, 34.7, Z), 'stone'); k.add(tube(0.95, 0.04, 23.2, 8).translate(X, 47.6, Z), 'smooth');
    for (const s of [-1.9, 0, 1.9]) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) k.add(box(dx ? 0.35 : 0.75, 25.6 - Math.abs(s), dz ? 0.35 : 0.75).translate(X + dx * 3.35 + (dz ? s : 0), (25.6 - Math.abs(s)) / 2, Z + dz * 3.35 + (dx ? s : 0)), 'stone');
  } },

  // ---------- Main Quad ----------
  'Davenport Hall': { wall: 'brick', roof: [1, 1], base: [1.5, 'yellow'], belts: [[8.55, 0.4, 'yellow']], cornice: [0.6, 0.7, 'yellow'], corniceFrom: 11.5, same: 'north', faces: {
    'W#3': (f) => { // the portico with two columns between brick piers
      const h = f.L / 2; f.patch(-3.9, 3.9, 1.3, 8.6, 'dark', 0.05).win(0, 1.4, 2.0, 3.6, '2x4 white door', 0.1).win(0, 5.6, 2.2, 2.2, '3x3 white bare', 0.1); for (const s of [-2.7, 2.7]) f.win(s, 2.6, 1.0, 4.4, '1x4 white bare', 0.1);
      for (const [a, b] of [[-h - 0.1, -3.9], [3.9, h + 0.1]]) { f.box(a, b, 0, 14.2, 0, 1.5, 'brick'); const u = (a + b) / 2; f.win(u, 2.6, 0.8, 1.7, '1x2 white surround', 1.55, 'brick').win(u, 6, 0.8, 1.7, '1x2 white surround', 1.55, 'brick').win(u, 10.2, 1.1, 1.2, '1x1 white surround', 1.55, 'brick'); for (const v of [a + 0.4, b - 0.4]) f.box(v - 0.38, v + 0.38, 1.4, 8.5, 1.5, 1.68, 'yellow'); }
      f.box(-3.9, 3.9, 8.6, 14.2, 0, 1.45, 'brick').box(-h - 0.4, h + 0.4, 8.45, 9.2, 0, 1.85, 'yellow').box(-3.3, 3.3, 9.9, 11.8, 1.4, 1.62, 'yellow').box(-3.0, 3.0, 10.15, 11.55, 1.6, 1.68, 'sandstone').box(-h - 0.4, h + 0.4, 12.4, 12.8, 0, 1.95, 'yellow').box(-h - 0.3, h + 0.3, 14.0, 14.4, -0.5, 1.75, 'yellow');
      f.columns([-1.55, 1.55], 1.4, 8.45, 0.48, 1.0, 'yellow').box(-3.9, 3.9, 0, 1.4, 0, 1.7, 'yellow').steps(-3.6, 3.6, 1.4, 1.7, 8, 'yellow');
    },
    'W#2 W#4 W#5 W#6 S#0 N#0': (f) => { const n = f.L > 18 ? 4 : 3, at = span(n, f.L / (n + 0.25)); f.groups(at, 3, 2.1, 2.1, 1.05, 1.25, '1x2 white sill').groups(at, 3, 5.4, 2.5, 1.05, 1.25, '1x2 white bare').groups(at, 3, 9.4, 2.2, 1.05, 1.25, '1x2 white bare').belt(5.0, 0.2, 0.08, 'yellow').belt(9.1, 0.2, 0.08, 'yellow'); },
  } },

  'Literatures, Cultures & Linguistics Building': { wall: 'brick', faces: { 'N#0 S#0': flbFace(7), 'E#0 W#0': flbFace(3) } },

  // ---------- Goodwin Avenue ----------
  'Krannert Center for the Performing Arts': { wall: 'brick', roof: [3, 0], faces: {
    'W#0 W#2 W#3 N#1 S#3': (f) => { const t = Math.min(7.2, f.eave()); f.box(-f.L / 2, f.L / 2, t - 1.2, t + 0.1, 0, 0.35, 'concrete'); f.box(-f.L / 2, f.L / 2, t + 0.1, t + 0.16, 0.1, 0.2, 'iron').box(-f.L / 2, f.L / 2, t + 0.95, t + 1.03, 0.1, 0.18, 'iron'); for (let u = -f.L / 2 + 0.5; u < f.L / 2; u += 2.2) f.box(u - 0.04, u + 0.04, t, t + 1, 0.1, 0.18, 'iron'); },
  }, extra: (at) => { // the great hall's window onto the terrace
    const g = at(374.4, -68, 'W', 28, 19.8); g.fill(6, 19.8); g.box(-12.4, 12.4, 6.4, 18.4, 0, 0.3, 'iron'); glaze(g, -12, 12, 6.8, 17.8, 12, '1x3 dark blue bare', 'iron', 0.36); g.box(-13, 13, 18.2, 19.8, 0, 0.9, 'bronze'); for (const u of [-13.3, 13.3]) g.box(u - 0.7, u + 0.7, 6, 19.9, 0, 1.4, 'brick');
  } },

  'Loomis Laboratory of Physics': { wall: 'orange', roof: [1, 1], faces: {
    'S#0': (f) => { const h = f.L / 2; for (const y of [2.0, 5.9, 9.8, 13.6]) f.row(y, 1.6, 2.7, 4.7, '2x1 white sill', { from: -18.5, to: h }); f.box(-18.5, h, 15.7, 16.3, 0, 0.25, 'concrete').box(-h - 0.6, -18.5, 4.5, 5.5, 0, 1.2, 'concrete'); glaze(f, -h, -18.6, 0.5, 4.3, 12, '1x2 dark blue bare', 'iron', 0.1); },
    'W#0': (f) => { const h = f.L / 2; f.box(-h, h + 0.6, 4.5, 5.5, 0, 1.2, 'concrete'); glaze(f, -h, h, 0.5, 4.3, 24, '1x2 dark blue bare', 'iron', 0.1); },
  } },

  'Morrill Hall': { wall: 'brick', roof: [1, 1], same: 'south', faces: { 'N#0 S#0': (f) => { // white mullions from bottom to top, glass and blue-grey panels between
    const h = f.L / 2, t = f.eave() - 0.4, n = Math.round(f.L / 1.55), p = f.L / n; f.patch(-h, h, 3, t, 'slateb', 0.06); for (let y = 3.9; y + 2 < t; y += 4.05) f.row(y + 0.5, 2.0, p - 0.25, p, '1x1 white blue bare', { n, d: 0.12, look: 'slateb' });
    for (let i = 0; i <= n; i++) f.box(-h + i * p - 0.07, -h + i * p + 0.07, 3, t, 0, 0.4, 'white'); f.box(-h, h, t, t + 0.5, 0, 0.45, 'white').box(-h, h, 2.6, 3, 0, 0.45, 'concrete');
  } } },

  'Wardall Hall': { wall: 'brick', roof: [2, 2], cornice: [0.3, 0.2, 'smooth'], faces: { 'N S': (f) => wardall(f, -f.L / 2 + 0.3, f.L / 2 - 0.3, 14), 'E W': (f) => wardall(f, -3.6, 3.6, 3) } },

  'Spurlock Museum': { wall: 'brick', roof: [2, 0], base: [0.5], faces: {
    'W#2': (f) => peak(f, -1.2, 11, 15.3, 10.2), 'S#1': (f) => peak(f, -1, 10.8, 15.5, 9.8),
    'W#1': (f) => { const h = f.L / 2; peak(f, -2, 10.2, 15.4, 10); f.belt(1.2, 0.18, 0.05, 'dark').belt(3.4, 0.18, 0.05, 'dark'); for (let u = -h + 1; u < h - 3.4; u += 1.5) f.box(u, u + 1.1, 1.7, 1.86, 0, 0.05, 'dark').box(u, u + 0.16, 1.7, 3.1, 0, 0.05, 'dark').box(u, u + 1.1, 2.94, 3.1, 0, 0.05, 'dark').box(u + 0.5, u + 0.75, 2.3, 2.55, 0, 0.06, 'smooth'); f.box(h - 2.6, h, 1.2, 3.5, 0, 0.08, 'stone'); },
    'W#3': (f) => { const h = f.L / 2, t = f.eave(); f.box(-h, h, t - 1.3, t + 0.2, 0, 0.6, 'bronze'); glaze(f, -h, h, 0.4, t - 1.4, 6, '1x3 dark blue bare', 'iron', 0.12); },
    'W#0': (f) => { const h = f.L / 2; f.box(-h, -h + 2.2, 0.5, 2.9, 0, 0.08, 'stone'); for (const y of [1.0, 1.7, 2.4]) for (let u = -h + 3; u < h - 1; u += 0.95) f.box(u, u + 0.3, y, y + 0.28, 0, 0.06, 'smooth'); f.belt(0.7, 0.12, 0.05, 'dark').belt(3.0, 0.12, 0.05, 'dark'); f.box(-h, h, 4.9, 5.2, 0, 0.15, 'smooth'); },
    'S#0': (f) => { const h = f.L / 2; f.row(3.1, 1.0, 0.85, 1.15, '1x1 dark bare', { n: 5, from: -h + 0.8, to: -h + 6.6 }).box(-h + 0.7, -h + 6.8, 2.8, 3.0, 0, 0.12, 'smooth').box(-h, h, 4.9, 5.2, 0, 0.15, 'smooth'); },
  } },

  'Alice Campbell Alumni Center': { wall: 'brick', roof: [0, 0], belts: [[4.6, 0.3]], cornice: [0.5, 0.4, 'smooth'], faces: {
    'S#1 S#2 S#3 S#4': (f) => { // the curved stone arcade
      const t = f.eave(), h = f.L / 2, n = Math.max(1, Math.round(f.L / 4)), p = f.L / n; f.patch(-h, h, 0, t, 'smooth', 0.06); f.row(0.4, 2.7, p - 1.3, p, '4x2 dark blue bare', { n, d: 0.1, look: 'smooth' }).row(3.8, Math.max(0.8, t - 4.8), p - 1.3, p, '1x1 dark bare', { n, d: 0.1, look: 'smooth' }).box(-h, h, 3.3, 3.6, 0, 0.3, 'smooth').box(-h, h, t - 0.5, t + 0.1, -0.2, 0.6, 'smooth');
      for (let i = 0; i <= n; i++) f.box(-h + i * p - 0.45, -h + i * p + 0.45, 0, t, 0, 0.25, 'smooth');
    },
    'S#0 S#5 W#1 W#2 SW#2': (f) => { for (const y of [1.2, 5.3, 9.6]) f.row(y, 2.2, 1.7, 2.6, '2x3 dark surround'); },
  } },

  // ---------- Wright Street and Campustown ----------
  'Coble Hall': { wall: 'brick', roof: [1, 0], base: [1.5], cornice: [0.6, 0.5, 'smooth'], faces: {
    'E#0': (f) => { const at = [-16.6, -12.8, -8, -4.4, 4.4, 8, 12.8, 16.6]; for (const u of at) f.win(u, 2.3, 1.7, 2.0, '4x4 white surround').win(u, 5.8, 1.5, 1.7, '3x4 white sill').win(u, 8.8, 1.5, 1.5, '3x3 white sill'); f.win(0, 5.8, 1.5, 1.7, '3x4 white surround').win(0, 8.8, 1.5, 1.5, '3x3 white sill').door(0, 1.5, 1.9, 2.6, '2x4 wood door', { side: 0.6, over: 0.6, d: 0.35, hood: true }); },
  } },

  "St John's Catholic Newman Center": { wall: 'brick', roof: [1, 0], faces: {
    'S#1': (f) => { // the chapel front on Armory: arched doors between stone pilasters, pediment and cross
      const h = f.L / 2, t = 13.2; f.belt(0, 1.2, 0.2, 'smooth').quoins('smooth', 1.3, 11.6).box(-h - 0.2, h + 0.2, 11.7, 13.0, 0, 0.6, 'smooth'); for (const u of [-5.4, -1.85, 1.85, 5.4]) f.box(u - 0.45, u + 0.45, 1.2, 11.7, 0, 0.4, 'smooth');
      for (const u of [-3.6, 0, 3.6]) f.win(u, 1.2, 1.8, 3.8, '2x4 white round surround door', 0.1).win(u, 7.8, 1.4, 2.0, '2x3 dark surround'); f.gable(-h, h, t, 3.6, -2, 0.4, 'brick', 'smooth').win(0, 14.1, 1.3, 1.3, '2x2 white round surround', 0.98, 'brick').steps(-5.4, 5.4, 1.2, 0.3); f.box(-0.12, 0.12, 17.2, 19.0, 0.1, 0.34, 'smooth').box(-0.5, 0.5, 18.2, 18.42, 0.1, 0.34, 'smooth');
    },
    'W#0': (f) => { f.belt(0, 1.2, 0.2, 'smooth').belt(11.6, 0.5, 0.25).row(3.2, 5.4, 1.8, 3.8, '4x7 white round surround', { from: -9.5, to: f.L / 2 - 1, n: 6 }); },
  } },

  'Cohen Center for Jewish Life': { wall: 'brick', roof: [2, 2], faces: {
    'N#0': (f) => { f.patch(-f.L / 2, f.L / 2 - 1.2, 0, Math.min(8.2, f.eave()), 'buff', 0.06).box(0.8, 3.4, 1.0, 2.9, 0, 0.12, 'redp'); },
    'N#1': (f) => { const h = f.L / 2, t = f.eave(); f.patch(-h, h, 0, t, 'whitep', 0.06); glaze(f, -h + 0.3, h - 0.3, 0.5, 2.9, 6, '1x3 dark blue bare', 'whitep', 0.1); },
  } },

  // ---------- Pennsylvania Avenue, Gregory Drive, the south campus ----------
  'University of Illinois College of Law': { wall: 'brick', roof: [1, 1], cornice: [0.6, 0.6, 'metal'], faces: {
    'N#0 N#2 N#4': (f) => { const h = f.L / 2, n = Math.max(2, Math.round(f.L / 4.2)), p = f.L / n; f.patch(-h, h, 0, 3.4, 'dark', 0.05).patch(-h, h, 3.4, 10.6, 'concrete', 0.05).row(4.0, 2.6, 2.1, p, '2x3 grey bare', { n, d: 0.1, look: 'concrete' }).row(7.4, 2.6, 2.1, p, '2x3 grey bare', { n, d: 0.1, look: 'concrete' }); for (let i = 0; i <= n; i++) f.box(-h + i * p - 0.55, -h + i * p + 0.55, 0, 10.7, 0, 0.9, 'brick'); },
    'N#3': (f) => { const h = f.L / 2, t = Math.max(5, f.eave()); glaze(f, -h, h, 0.3, t - 0.3, 6, '3x5 white blue bare', 'greyl', 0.1); for (const u of [-3.4, 3.4]) f.box(u - 0.5, u + 0.5, 0, t + 0.4, 0, 0.7, 'brick'); },
  } },

  'Campus Recreation Center East': { wall: 'brick', roof: [2, 7], base: [0.8], faces: {
    'S#0': (f) => { const h = f.L / 2, at = [0, 1, 2, 3, 4, 5].map((i) => -h + 5.6 + i * 5.2); for (const u of at) if (u < h - 1) f.win(u, 4.7, 2.4, 2.3, '3x3 white surround').win(u, 0.8, 1.9, 2.2, '4x4 white surround').box(u - 3.1, u - 2.1, 0, 7.4, 0, 0.6, 'brick').box(u - 3.2, u - 2.0, 7.0, 7.4, 0, 0.7, 'smooth'); f.box(-h + 3, h, 7.9, 8.4, 0, 1.7, 'white').box(-h + 3, h, 8.5, 8.9, -0.5, 1.2, 'white'); },
    'S#2 SE#0 SW#0 W#3': (f) => { const t = f.eave(); f.belt(3.2, 0.5, 0.2).belt(10.0, 0.4, 0.2).win(0, 3.9, f.L * 0.66, 5.9, '4x6 white bare', 0.1).win(0, 0.4, f.L * 0.6, 2.6, '4x2 dark door', 0.1).box(-f.L / 2 - 0.2, f.L / 2 + 0.2, t - 1.0, t + 0.1, -0.3, 0.4, 'white'); },
  } },

  'Funk Library': { wall: 'brick', roof: [3, 0], base: [0.5], faces: { 'N S E W NE SE SW NW': (f) => { // eight equal sides, three tall windows each
    const h = f.L / 2, at = span(3, 5.0); f.belt(4.6, 0.45, 0.1).box(-h - 0.05, h + 0.05, f.eave() - 1.5, f.eave() + 0.1, -0.2, 0.3, 'smooth');
    for (const u of at) f.win(u, 0.6, 3.6, 3.5, '4x5 white blue bare', 0.1).win(u, 5.8, 3.6, 3.5, '1x6 white blue bare', 0.1).win(u, 9.9, 3.6, 3.5, '1x6 white blue bare', 0.1).win(u, 14.0, 3.6, 3.6, '1x6 white blue bare', 0.1); for (const y of [9.35, 13.45]) { f.box(-h - 0.05, h + 0.05, y, y + 0.5, 0, 0.18, 'smooth'); for (const u of at) f.box(u - 1.8, u + 1.8, y, y + 0.5, 0.15, 0.2, 'aqua'); }
  } } },

  'Allen Hall': { wall: 'brick', roof: [7, 7], base: [0.5, 'concrete'], cornice: [0.45, 0.6, 'white'], corniceFrom: 11, faces: {
    'E#3 E#4': allenEnd,
    'W#0': (f) => { sashRows(5, 0.8, 2.6, 2.7)(f); f.box(-10, 10, 3.0, 3.6, 0, 7, 'white'); for (const u of span(6, 3.7)) f.box(u - 0.4, u + 0.4, 0, 3.0, 5.4, 6.4, 'orangeb'); f.gable(-4, 4, f.eave(), 1.9, -3, 0.2, 'brick').win(0, f.eave() + 0.25, 0.9, 0.9, '1x1 white round surround', 0.78, 'brick'); },
    'N>9 S>9 E>9 W>9': (f) => { if (f.eave() > 11) sashRows(5, 0.8, 2.6, 2.6)(f); },
  } },
  'Shelden Hall': larHall, 'Leonard Hall': larHall,
  'Lincoln Avenue Residence Halls': { ...larHall, corniceFrom: 12, faces: { // the two halls, and the porch between them
    'E#0': (f) => { const h = f.L / 2 - 1; f.put(new THREE.BoxGeometry(2 * h, 0.14, 4).rotateX(0.2).translate(0, 3.55, 1.8), 'metal').box(-h, h, 2.9, 3.15, 3.3, 3.55, 'white').box(-h, h, 0, 0.25, 0, 3.7, 'smooth'); for (const u of span(9, (2 * h - 0.4) / 8)) f.box(u - 0.14, u + 0.14, 0, 3.1, 3.2, 3.48, 'white'); f.rail(-h, -1.6, 0.05, 3.3, 'white', 0.9).rail(1.6, h, 0.05, 3.3, 'white', 0.9); },
    'N>9 S>9 E>9 W>9': (f) => { if (f.eave() > 12) sashRows(4, 1.1, 3.25, 3.1)(f); },
  } },

  // ---------- Only what the photos show clearly ----------
  'Graduate School of Library and Information Science': { wall: 'brick', roof: [4, 5], faces: {
    'N#1': (f) => { f.slab([[-2.6, 0], [2.6, 0], [2.6, 4.2], [0, 7.2], [-2.6, 4.2]], 0, 0.9, 'brick').win(0, 0.2, 1.7, 2.7, '2x3 wood round door', 0.95, 'brick').box(-0.5, 0.5, 3.8, 4.4, 0.9, 0.97, 'smooth').win(4.2, 1.2, 0.8, 1.9, '1x2 dark bare').groups([-5.6], 3, 1.0, 2.4, 0.7, 1.1, '1x2 dark bare').groups([-5.6], 3, 4.8, 2.2, 0.7, 1.1, '1x2 dark bare'); },
    'N#2': (f) => { for (const y of [1.6, 4.8, 7.9]) f.win(0, y, y > 7 ? 1.4 : 2.2, 1.6, '2x1 dark sill'); },
  } },
  // Stone gables; which photo faces which street is not certain, so the windows are left out.
  'Wesley Campus Ministries': { wall: 'limestone', roof: [6, 6], base: [0.5], faces: {} },
};
