// Blades of grass around the viewer, close up only: within 40 m of a camera that is low, nothing at all from table distance.
//
// Three parts:
//   the field   a map around the viewer, four points per meter, of how far inside the lawn each point lies (negative on paths,
//               streets, buildings, water, bare paving), how high the ground is, and where trees stand. It is worked out from
//               the same data the ground is drawn from, in 8 m blocks as you walk, and again after every change of the plan.
//   the turf    a dark green sheet at the foot of the blades. Without it the gaps between blades would be holes down to the
//               painted lawn, which the soft shadows (look.js) turn into black specks. It also hides the costlier lawn below.
//   the blades  one square meter of blades, drawn again and again. Each blade has its fixed place on campus, so nothing swims
//               when you walk. The graphics card looks its place up in the field, and leaves it out, or lets it grow.
// With distance blades get fewer, wider and shorter until only the painted lawn is left. They take their tone from the same
// noise as that lawn (LAWN in campus.js; tools/check_grass.mjs compares the two), so no edge shows where they end.
// Estimates: height (about 8 cm), density and the longer tufts along edges and trunks are typical for mown lawn, not measured.

import * as THREE from 'three';
import { COURT } from './foundfacades.js';
import { laidOut } from './campus.js';
import { readCreek } from './creek.js';
import { PLOTS, HEDGES } from './morrow.js';
import { coverOf, along } from './plan/streetgeo.js';
import { nearestOn } from './plan/geom.js';
import creekData from '../data/creek.bin.gz';
import hollowData from '../data/hollows.bin.gz';
import streetData from '../data/streets.json';
import SIGNS from '../data/signs.json';

const CELL = 0.25, N = 32, SIDE = N * CELL, ACROSS = 12, WIDE = N * ACROSS; // field: cell (m), cells per block, block (m), blocks across, cells across
const REACH = 40, SEE = 25; // blades end this far from the camera (m); a camera higher than SEE gets none
const EDGE = 0.015, RAGGED = 0.06; // blades start 2 to 8 cm from the edge of a path; its own edge is frayed inward (campus.js)
const LIFT = 0.075; // walks lie 6 to 9 cm above the bare ground: near blades stand on turf about level with them
const EACH = 1350, NEAR = 5, FALL = 1.7; // blades per square meter up close; from NEAR meters on they thin out with this power of the distance
const CUTS = [1, 0.52, 0.18, 0.055]; // share of the blades in each of the four sets
const FROM = CUTS.map((c) => NEAR / c ** (1 / FALL)); // ... and the distance from which that share is enough
const LEAVES = 26, LEAF_REACH = 24; // fallen leaves per square meter under a crown (autumn)

// Seasons: spring, summer, autumn, winter. In winter only a few dry tips look out of the snow.
const LOOK = [
  { many: 1, tall: 0.088, dry: 0.02 }, { many: 1, tall: 0.082, dry: 0.05 }, { many: 0.95, tall: 0.078, dry: 0.16 }, { many: 0.03, tall: 0.045, dry: 1 },
];
const DRY = [0xb5ad72, 0xb3a566, 0xb9a263, 0x9c927a];

const fr = Math.fround, A = fr(123.34), B = fr(456.21), C = fr(45.32);
/** The noise of crafted() in campus.js, rounded the way the graphics card does, so that both agree on where the lawn ends. */
function gh(x, y) { let a = fr(x * A), b = fr(y * B); a = fr(a - Math.floor(a)); b = fr(b - Math.floor(b)); const d = fr(fr(a * fr(a + C)) + fr(b * fr(b + C))); a = fr(a + d); b = fr(b + d); const c = fr(a * b); return c - Math.floor(c); }
function gn(x, y) { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return (gh(i, j) * (1 - f) + gh(i + 1, j) * f) * (1 - g) + (gh(i, j + 1) * (1 - f) + gh(i + 1, j + 1) * f) * g; }
const hash = (x, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const mod = (a, n) => ((a % n) + n) % n;

// ---------- The field ----------
const BUCKET = 32; // m: things are filed by squares of this size
/** Files things by place: { box, ... } goes into every square it touches. */
class Index {
  squares = new Map();
  put(it, x0, z0, x1, z1) {
    Object.assign(it, { x0, z0, x1, z1 });
    for (let i = Math.floor((x0 - 1) / BUCKET); i <= Math.floor((x1 + 1) / BUCKET); i++) for (let j = Math.floor((z0 - 1) / BUCKET); j <= Math.floor((z1 + 1) / BUCKET); j++) {
      const k = i * 4096 + j, l = this.squares.get(k); if (l) l.push(it); else this.squares.set(k, [it]);
    }
  }
  /** A line `half` meters wide to each side, with round ends. */
  line(p, half) { for (let i = 0; i + 3 < p.length; i += 2) this.put({ seg: [p[i], p[i + 1], p[i + 2], p[i + 3]], half }, Math.min(p[i], p[i + 2]) - half, Math.min(p[i + 1], p[i + 3]) - half, Math.max(p[i], p[i + 2]) + half, Math.max(p[i + 1], p[i + 3]) + half); }
  /** A shape: outer ring and holes, each [x, z, x, z, ...]. `grow` keeps blades that much farther away. */
  shape(rings, lawn = false, grow = 0, verge = false) {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; const r = rings[0];
    for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
    this.put({ rings, lawn, grow, verge }, x0, z0, x1, z1);
  }
  at(bx, bz) { return this.squares.get(Math.floor((bx * SIDE) / BUCKET) * 4096 + Math.floor((bz * SIDE) / BUCKET)) ?? NONE; }
}
const NONE = [];
const box = (x0, x1, z0, z1) => [[x0, z0, x1, z0, x1, z1, x0, z1]];
/** Part of a ring around (x, z), from angle a to b in degrees (0 is north, 90 east). */
const sector = (x, z, r0, r1, a, b) => { const out = [], at = (d, r) => out.push(x + Math.sin((d * Math.PI) / 180) * r, z - Math.cos((d * Math.PI) / 180) * r); for (let k = 0; k <= 24; k++) at(a + ((b - a) * k) / 24, r1); if (r0) for (let k = 24; k >= 0; k--) at(a + ((b - a) * k) / 24, r0); return [out]; };

/** The pointed outside of a line's bends, which its round ends don't cover (strip() in paving.js). */
function corners(index, { p, loop }, h) {
  const n = p.length / 2, at = (i) => [p[i * 2], p[i * 2 + 1]];
  for (let i = loop ? 0 : 1; i < n - 1; i++) {
    const a = at(i ? i - 1 : n - 2), o = at(i), b = at(i + 1), l = Math.hypot(o[0] - a[0], o[1] - a[1]) || 1, m = Math.hypot(b[0] - o[0], b[1] - o[1]) || 1, ux = (o[0] - a[0]) / l, uz = (o[1] - a[1]) / l, vx = (b[0] - o[0]) / m, vz = (b[1] - o[1]) / m;
    const turn = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz), t = Math.min(1.2, Math.tan(Math.abs(turn) / 2)) * h, s = turn > 0 ? h : -h; if (Math.abs(turn) < 0.15) continue;
    index.shape([[o[0], o[1], o[0] + uz * s, o[1] - ux * s, o[0] + uz * s + ux * t, o[1] - ux * s + uz * t, o[0] + vz * s, o[1] - vx * s]], false, 0.05);
  }
}
/** Everything of today's campus that never moves. The streets are not in here. */
function fixedThings(world) {
  const index = new Index(), { data, ground } = world;
  for (const g of data.grass) index.shape(g, true);
  for (const w of data.water) index.shape(w);
  for (const l of laidOut.walks) { index.line(l.p, l.w / 2); corners(index, l, l.w / 2); }
  for (const l of laidOut.drives) { index.line(l.p, l.w / 2 + 0.55); corners(index, l, l.w / 2 + 0.55); } // with their flat kerb
  const deck = ground.bridges?.geometry.attributes.position; // bridges are wider than their walks
  for (let i = 0; i < (deck?.count ?? 0); i += 3) { const t = [0, 1, 2].flatMap((k) => [deck.getX(i + k), deck.getZ(i + k)]); if (Math.abs((t[2] - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (t[3] - t[1])) > 0.01) index.shape([t], false, 0.05); }
  for (const r of data.roads) if (r.t === 'rail') index.line(r.p, r.w / 2);
  for (const [x0, z0, x1, z1] of [...PLOTS, ...HEDGES]) index.shape(box(x0, x1, z0, z1)); // the Morrow Plots
  const [x0, x1, z0, z1] = COURT.box; index.shape(box(x0, x1, z0, z1));
  index.shape(box(-784, -711, 829, 972)); // artificial turf of the stadium
  for (const s of SIGNS.signs) { const a = (s.turn * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a); index.shape([[[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([u, v]) => [s.x + u * 1.27 * c + v * 0.26 * n, s.z - u * 1.27 * n + v * 0.26 * c])], false, 0.03); } // concrete strips under the building signs (signs.js)
  // Foellinger's terrace: paving, hedges and flower beds (terrace.js). Engineering Hall's terrace and stair (porch.js).
  for (const s of [box(-25.7, 34, 122.8, 128.1), box(-9.1, 12.3, 128, 131.3), sector(1.55, 122.19, 0, 11.1, -90, 90), sector(1.55, 122.19, 10.9, 13.75, -43, -4), sector(1.55, 122.19, 10.9, 13.75, 4, 41), box(-25.6, -13.2, 120.4, 122.9), box(17, 28.6, 120.4, 122.9),
    sector(18.1, -420.3, 0, 9.4, -90, 90), box(7.8, 28.4, -420.4, -417), box(15, 21.5, -417.6, -410.8)]) index.shape(s);
  // The patio behind Siebel Center and its walls (courtyard.js).
  const patio = ground.courtyard?.getObjectByName?.('patio')?.geometry.attributes.position;
  if (patio) { const r = []; for (let i = 0; i < patio.count; i++) r.push(patio.getX(i), patio.getZ(i)); index.shape([r]); }
  for (const w of [[198.3, -734.3, 204.4, -739.7], [195.5, -728.7, 202.2, -732.5], [196.8, -726.2, 201.4, -728.4]]) index.line(w, 0.22);
  return index;
}

/** Everything a plan can change: buildings, streets, and the trees that had to go. */
function changingThings(world) {
  const index = new Index(), { layer, streets, data } = world;
  for (const b of layer.all(!layer.planOn)) index.shape(b.rings, false, 0.08); // a sharp corner can hide between the points of the field
  const net = streets.network(), shape = streets.shape();
  for (const p of shape.streets.values()) index.shape([coverOf(p)], false, 0, true);
  for (const n of shape.nodes.values()) index.shape([n.kerb], false, 0, true);
  if ([...net.streets.values()].some((s) => s.moved)) { // driveways are made longer to reach a street that moved away (streets.js, `joins`)
    const gone = new Set(streetData.drop), was = [...streets.today.streets.values()];
    data.roads.forEach((r, i) => {
      if (r.t !== 'road' || gone.has(i)) return;
      for (const [x, z] of [[r.p[0], r.p[1]], [r.p.at(-2), r.p.at(-1)]]) {
        const s = was.find((o) => nearestOn(o.p, x, z).d < 1.5), now = s && net.streets.get(s.id); if (!now?.moved) continue;
        const q = nearestOn(s.p, x, z); let d = Math.hypot(q.x - s.p[q.seg * 2], q.z - s.p[q.seg * 2 + 1]); for (let k = 0; k < q.seg; k++) d += Math.hypot(s.p[k * 2 + 2] - s.p[k * 2], s.p[k * 2 + 3] - s.p[k * 2 + 1]);
        const e = along(now.p, (d / s.len) * now.len); index.line([x, z, e[0], e[1]], r.w / 2 + 0.55);
      }
    });
  }
  for (const s of world.noGrass ?? NONE) index.shape(s); // other modules may add shapes of their own: world.noGrass = [[ring, ...holes], ...]
  for (const t of world.trees?.userData.list ?? NONE) if (!t.hidden) index.put({ tree: t.r, trunk: 0.026 * Math.max(t.h, t.r * 2.2), leafy: !t.evergreen, x: t.x, z: t.z }, t.x - t.r, t.z - t.r, t.x + t.r, t.z + t.r); // trunks and crowns
  return index;
}

export function createField(world) {
  const { green } = world, creek = world.creek ?? readCreek(creekData, hollowData), fixed = fixedThings(world); let changing = null;
  const data = new Uint16Array(WIDE * WIDE * 4), texture = new THREE.DataTexture(data, WIDE, WIDE, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.magFilter = texture.minFilter = THREE.LinearFilter; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; // the map wraps around: walking on only replaces the blocks left behind
  data.fill(THREE.DataUtils.toHalfFloat(-1)); texture.needsUpdate = true;
  const slots = Array.from({ length: ACROSS * ACROSS }, () => ({ bx: 1e9, bz: 1e9, stamp: -1, grassy: new Uint8Array(SIDE * SIDE), any: false }));
  const slotOf = (bx, bz) => slots[mod(bz, ACROSS) * ACROSS + mod(bx, ACROSS)];
  const M = N * N, lawn = new Float32Array(M), bar = new Float32Array(M), low = new Float32Array(M), crown = new Float32Array(M), trunk = new Float32Array(M), dist = new Float32Array(M), odd = new Uint8Array(M);
  let X = 0, Z = 0, stamp = 0, uploads = 0, pending = true;
  const lo = (v, o) => Math.max(0, Math.ceil((v - o) / CELL)), hi = (v, o) => Math.min(N - 1, Math.floor((v - o) / CELL));

  function putLine({ seg: [ax, az, bx, bz], half }) {
    const ux = bx - ax, uz = bz - az, l2 = ux * ux + uz * uz || 1e-9, r = half + 1, i0 = lo(Math.min(ax, bx) - r, X), i1 = hi(Math.max(ax, bx) + r, X), j1 = hi(Math.max(az, bz) + r, Z);
    for (let j = lo(Math.min(az, bz) - r, Z); j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = X + i * CELL - ax, pz = Z + j * CELL - az, t = Math.max(0, Math.min(1, (px * ux + pz * uz) / l2)), dx = px - ux * t, dz = pz - uz * t, k = j * N + i, d = Math.sqrt(dx * dx + dz * dz) - half;
      if (d < bar[k]) bar[k] = d;
    }
  }
  function putShape({ rings, lawn: isLawn, grow, verge }) {
    dist.fill(1); odd.fill(0);
    for (const r of rings) for (let a = 0, n = r.length; a < n; a += 2) {
      const b = (a + 2) % n, ax = r[a], az = r[a + 1], bx = r[b], bz = r[b + 1], z0 = Math.min(az, bz), z1 = Math.max(az, bz);
      if (z1 < Z - 1 || z0 > Z + SIDE + 1) continue;
      if (Math.max(ax, bx) > X) for (let j = lo(z0, Z); j < N && Z + j * CELL < z1; j++) { const m = Math.min(N, Math.ceil((ax + ((bx - ax) * (Z + j * CELL - az)) / (bz - az) - X) / CELL)); for (let i = 0; i < m; i++) odd[j * N + i] ^= 1; } // inside or outside: count the edges to the right of each point
      if (Math.max(ax, bx) < X - 1 || Math.min(ax, bx) > X + SIDE + 1) continue;
      const ux = bx - ax, uz = bz - az, l2 = ux * ux + uz * uz || 1e-9, i0 = lo(Math.min(ax, bx) - 1, X), i1 = hi(Math.max(ax, bx) + 1, X), j1 = hi(z1 + 1, Z);
      for (let j = lo(z0 - 1, Z); j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = X + i * CELL - ax, pz = Z + j * CELL - az, t = Math.max(0, Math.min(1, (px * ux + pz * uz) / l2)), dx = px - ux * t, dz = pz - uz * t, d = dx * dx + dz * dz, k = j * N + i;
        if (d < dist[k]) dist[k] = d;
      }
    }
    for (let k = 0; k < M; k++) { const d = Math.sqrt(dist[k]); if (isLawn) lawn[k] = Math.max(lawn[k], odd[k] ? d : -d); else { bar[k] = Math.min(bar[k], (odd[k] ? -d : d) - grow); if (verge && d < 0.45) low[k] = Math.max(low[k], odd[k] ? 0.18 : 0.18 * (1 - d / 0.45)); } } // the lawn slopes up to a street's kerb (kerb() in paving.js)
  }
  function putTree(t) {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, d = Math.hypot(X + i * CELL - t.x, Z + j * CELL - t.z); if (d > t.tree * 1.3 + 0.8) continue;
      bar[k] = Math.min(bar[k], d - t.trunk); trunk[k] = Math.max(trunk[k], 1 - Math.max(0, d - t.trunk) / 0.5);
      if (t.leafy) crown[k] = Math.max(crown[k], Math.min(1, 1.6 * (1.3 - d / t.tree)));
    }
  }
  /** The painted lawn: the aerial photo, with the same frayed edge as the ground (buildGround in campus.js). About 1.5 m from paved to green. */
  function putPhoto(j, i, k) {
    const { data: g, nx, nz, cell, x0, z0 } = green, x = X + i * CELL, z = Z + j * CELL, a = (x - x0) / cell - 0.5, b = (z - z0) / cell - 0.5, p = Math.floor(a), q = Math.floor(b);
    if (p < 0 || q < 0 || p + 1 >= nx || q + 1 >= nz) return;
    const u = a - p, v = b - q, o = q * nx + p, s = ((g[o] * (1 - u) + g[o + 1] * u) * (1 - v) + (g[o + nx] * (1 - u) + g[o + nx + 1] * u) * v) / 255;
    lawn[k] = Math.max(lawn[k], (s + 0.1 * (gn(x * 0.6, z * 0.6) - 0.5) - 0.5) * 1.5);
  }
  /** The creek's valley and other sunken places have a lawn map of their own, and stone, reeds and water (valleyGeometry in creek.js). */
  function putValley(j, i, k) {
    const { cell, block, blocks } = creek, x = X + i * CELL, z = Z + j * CELL, a = Math.floor(x / cell), b = Math.floor(z / cell), p = Math.floor(a / block), q = Math.floor(b / block), h = blocks.get(`${p},${q}`);
    if (!h) return false;
    const at = (key, i2, j2) => { const c = a - p * block + i2, d = b - q * block + j2; return c < block && d < block ? h[key][d * block + c] : creek.at(key, a + i2, b + j2, h[key][Math.min(d, block - 1) * block + Math.min(c, block - 1)]); };
    const u = x / cell - a, v = z / cell - b, mix = (key) => (at(key, 0, 0) * (1 - u) + at(key, 1, 0) * u) * (1 - v) + (at(key, 0, 1) * (1 - u) + at(key, 1, 1) * u) * v;
    low[k] += world.groundAt(x, z); if (bar[k] < -0.4) return true;
    lawn[k] = Math.min((mix('lawn') / 255 + 0.1 * (gn(x * 0.6, z * 0.6) - 0.5) - 0.5) * 0.8, 0.3 - mix('stone') / 255, 0.3 - mix('reeds') / 255);
    const w = [at('water', 0, 0), at('water', 1, 0), at('water', 0, 1), at('water', 1, 1)].filter((c) => c !== 32767);
    if (w.length) lawn[k] = Math.min(lawn[k], low[k] - Math.max(...w) / 100 - 0.06);
    return true;
  }

  function fill(bx, bz) {
    X = bx * SIDE; Z = bz * SIDE; lawn.fill(-1); bar.fill(1); low.fill(0); crown.fill(0); trunk.fill(0);
    const near = (it) => it.x1 > X - 1 && it.x0 < X + SIDE + 1 && it.z1 > Z - 1 && it.z0 < Z + SIDE + 1;
    for (const index of [fixed, changing]) for (const it of index.at(bx, bz)) if (near(it)) { if (it.seg) putLine(it); else if (it.rings) putShape(it); else putTree(it); }
    const cs = creek.cell * creek.block, valley = [0, SIDE].some((u) => [0, SIDE].some((v) => creek.blocks.has(`${Math.floor((X + u) / cs)},${Math.floor((Z + v) / cs)}`)));
    const s = slotOf(bx, bz), half = THREE.DataUtils.toHalfFloat, ox = mod(bx, ACROSS) * N, oz = mod(bz, ACROSS) * N; s.grassy.fill(0); s.any = false;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, o = ((oz + j) * WIDE + ox + i) * 4; if (!(valley && putValley(j, i, k)) && bar[k] > -0.4 && lawn[k] < 1) putPhoto(j, i, k);
      const f = Math.max(-1, Math.min(1, lawn[k], bar[k])); data[o] = half(f); data[o + 1] = half(low[k]); data[o + 2] = half(crown[k]); data[o + 3] = half(trunk[k]);
      if (f > -0.3) { s.grassy[Math.floor(j * CELL) * SIDE + Math.floor(i * CELL)] = 1; s.any = true; } // a point just outside may still have blades within its cell
    }
    Object.assign(s, { bx, bz, stamp });
    if (uploads++ < 12) for (let j = 0; j < N; j++) texture.addUpdateRange(((oz + j) * WIDE + ox) * 4, N * 4); else texture.clearUpdateRanges();
    texture.needsUpdate = true;
  }

  return {
    texture, slotOf,
    ready: (bx, bz) => { const s = slotOf(bx, bz); return s.bx === bx && s.bz === bz; },
    /** True while blocks around the viewer still have to be worked out. */
    get pending() { return pending; },
    /** Works out missing and outdated blocks around (x, z), nearest first, for about `budget` milliseconds. Returns whether anything changed. */
    follow(x, z, budget) {
      const t0 = performance.now(), cx = Math.round(x / SIDE), cz = Math.round(z / SIDE), h = ACROSS / 2; let done = false; uploads = 0; if (texture.updateRanges.length) uploads = 12;
      if (!changing) { changing = changingThings(world); if (budget > 0 && budget < 1e9) return false; } // the longest single piece of work: it gets a frame of its own
      for (;;) {
        let best = null, least = 1e9, bi = 0, bj = 0;
        for (let j = cz - h; j < cz + h; j++) for (let i = cx - h; i < cx + h; i++) {
          const s = slotOf(i, j), here = s.bx === i && s.bz === j; if (here && s.stamp === stamp) continue;
          const dx = (i + 0.5) * SIDE - x, dz = (j + 0.5) * SIDE - z, d = dx * dx + dz * dz; if (d < least) { least = d; best = s; bi = i; bj = j; }
        }
        pending = !!best; if (!best) break;
        if (done && performance.now() - t0 > budget) break;
        fill(bi, bj); done = true;
      }
      return done;
    },
    outdated() { stamp++; changing = null; pending = true; },
    /** Looks up what stands where ahead of time, so that the first way down does not stutter. */
    prepare() { changing ??= changingThings(world); },
    /** The field at a place, blended like the graphics card does: [how far inside the lawn, ground height, crown, trunk]. */
    at(x, z) {
      const a = x / CELL, b = z / CELL, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, get = (p, q, c) => THREE.DataUtils.fromHalfFloat(data[(mod(q, WIDE) * WIDE + mod(p, WIDE)) * 4 + c]);
      return [0, 1, 2, 3].map((c) => (get(i, j, c) * (1 - u) + get(i + 1, j, c) * u) * (1 - v) + (get(i, j + 1, c) * (1 - u) + get(i + 1, j + 1, c) * u) * v);
    },
  };
}

// ---------- The blades ----------
/** Places in one square meter that are evenly spread however many of them you take from the start (the R2 sequence), a little shaken. */
const spot = (i, n) => [(0.5 + i * 0.7548776662 + (hash(i, 1) - 0.5) / Math.sqrt(n)) % 1, (0.5 + i * 0.5698402910 + (hash(i, 2) - 0.5) / Math.sqrt(n)) % 1].map((v) => mod(v, 1));

/** `n` of EACH blades. position: place in the tile and rank (0 stays longest); normal: side (-1, 1; wider for the simple blades, so that they cover as much), height along the blade (0 to 1), a random number. */
function tileGeometry(n, bent) {
  const pos = [], nor = [], index = [];
  for (let i = 0; i < n; i++) {
    const [u, v] = spot(i, EACH), r = hash(i, 3), o = pos.length / 3;
    for (const [side, t] of bent ? [[-1, 0], [1, 0], [-1, 0.55], [1, 0.55], [0, 1]] : [[-1.7, 0], [1.7, 0], [0, 1]]) { pos.push(u, v, i / EACH); nor.push(side, t, r); }
    index.push(...(bent ? [o, o + 1, o + 2, o + 2, o + 1, o + 3, o + 2, o + 3, o + 4] : [o, o + 1, o + 2]));
  }
  return finish(pos, nor, index);
}
/** A square meter of turf, with a corner at every point of the field. */
function turfGeometry() {
  const pos = [], nor = [], index = [], K = 1 / CELL;
  for (let j = 0; j <= K; j++) for (let i = 0; i <= K; i++) { pos.push(i * CELL, j * CELL, 0); nor.push(0, 0, 0); if (i && j) { const a = pos.length / 3 - 1; index.push(a - K - 2, a - 1, a, a - K - 2, a, a - K - 1); } }
  return finish(pos, nor, index);
}
/** Fallen leaves: a small folded diamond each. */
function leafGeometry() {
  const pos = [], nor = [], index = [];
  for (let i = 0; i < LEAVES; i++) {
    const [u, v] = spot(i + 7, LEAVES), r = hash(i, 9), o = pos.length / 3;
    for (const [side, t] of [[0, 0], [-1, 0.45], [1, 0.45], [0, 1]]) { pos.push(u, v, i / LEAVES); nor.push(side, t, r); }
    index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
  }
  return finish(pos, nor, index);
}
function finish(pos, nor, index) {
  const g = new THREE.InstancedBufferGeometry(), tiles = new THREE.InstancedBufferAttribute(new Float32Array(4 * MOST), 4);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(index);
  tiles.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aTile', tiles); g.instanceCount = 0;
  return g;
}
const MOST = 5200; // tiles in one set: all within reach

// The lawn's own tone, as in campus.js (LAWN): broad patches and a fine flock.
export const TONE = /* glsl */`
  float flock = gn(vG.xz * 3.1) * (1.0 - smoothstep(0.1, 0.35, mpp)) + 0.5 * smoothstep(0.1, 0.35, mpp);
  float patchy = gn(vG.xz * 0.035) * 0.6 + gn(vG.xz * 0.17 + 9.0) * 0.4;
  vec3 lawnTone = vec3(1.0 + 0.34 * (patchy - 0.5) + 0.34 * (flock - 0.5));
  lawnTone.r *= 1.0 + 0.30 * (patchy - 0.5);`;
const f1 = (v) => v.toFixed(4);
const HEAD = /* glsl */`
  attribute vec4 aTile; // corner x, z; which way it is turned (0 to 7); a random number
  uniform sampler2D uField; uniform vec3 uLawn, uDry, uSun; uniform vec4 uGrow; uniform vec3 uView; uniform float uTime;
  varying vec3 vTint;
  float gh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }
  vec4 field(vec2 p);
  vec3 slope(vec2 p) { return normalize(vec3(field(p - vec2(0.2, 0.0)).g - field(p + vec2(0.2, 0.0)).g, 0.4, field(p - vec2(0.0, 0.2)).g - field(p + vec2(0.0, 0.2)).g)); }
  vec4 field(vec2 p) { return texture2D(uField, (p * ${f1(1 / CELL)} + 0.5) / ${f1(WIDE)}); }`;
/** Where this blade stands, and its random numbers r. */
const PLACE = /* glsl */`
  vec2 uv = position.xy - 0.5; float turn = aTile.z; if (turn > 3.5) { uv.x = -uv.x; turn -= 4.0; }
  uv = turn > 2.5 ? vec2(uv.y, -uv.x) : turn > 1.5 ? -uv : turn > 0.5 ? vec2(-uv.y, uv.x) : uv;
  vec2 at = aTile.xy + 0.5 + uv; vec4 f = field(at);
  float side = normal.x, t = normal.y, rank = position.z, seed = fract(normal.z + aTile.w);
  vec4 r = fract(seed * vec4(1.0, 37.3, 113.7, 271.9) + aTile.w * vec4(0.0, 5.1, 3.7, 9.3));
  vec3 eye = cameraPosition - vec3(at.x, f.g + ${f1(LIFT)}, at.y); float d = length(eye);
  vec3 up = abs(f.g) > 0.01 ? slope(at) : vec3(0.0, 1.0, 0.0);`;
const BLADE = /* glsl */`${PLACE}
  float many = min(1.0, pow(${f1(NEAR)} / d, ${f1(FALL)})) * uGrow.x, close = 1.0 - smoothstep(5.0, 24.0, d), mpp = uView.x * d * d / max(0.3, eye.y);
  float grown = clamp((many - rank) / (0.35 * many), 0.0, 1.0) * (uGrow.z > 0.9 ? smoothstep(0.5, 0.8, gn(at * 0.45) * 0.7 + 0.3 * gn(at * 2.1)) : 1.0) * (1.0 - smoothstep(${f1(REACH * 0.55)}, ${f1(REACH)}, d)) * uView.y * step(${f1(EDGE)} + ${f1(RAGGED)} * r.x, f.r);
  float wild = max(f.a, 1.0 - smoothstep(0.14, 0.42, f.r)); // longer where the mower doesn't reach: along edges and around trunks
  float h = uGrow.y * (0.55 + 0.75 * r.y) * (0.78 + 0.44 * gn(at * 0.8 + 3.0)) * (1.0 + step(1.0 - 0.34 * wild, r.z) * (0.45 + 0.6 * r.w)) * sqrt(grown);
  float w = max(0.0095 * (0.7 + 0.6 * r.w), 1.3 * uView.x * d) * smoothstep(0.0, 0.3, grown);
  float a = 6.2832 * fract(r.z * 7.0 + r.x); vec2 lean = vec2(cos(a), sin(a)) * (0.18 + 0.62 * r.x * r.x) + 0.5 * (vec2(gn(at * 0.7), gn(at.yx * 0.7 + 7.0)) - 0.5);
  float rim = 1.0 - smoothstep(0.04, 0.24, f.r); if (rim > 0.0) lean += rim * 1.7 * vec2(field(at - vec2(0.15, 0.0)).r - field(at + vec2(0.15, 0.0)).r, field(at - vec2(0.0, 0.15)).r - field(at + vec2(0.0, 0.15)).r); // the outermost blades hang over the edge
  vec2 wave = uGrow.w * vec2(sin(uTime * 1.9 + at.x * 0.7 + at.y * 0.3 + r.y), cos(uTime * 1.6 + at.y * 0.8 - at.x * 0.2 + r.z)) * 0.16;
  vec2 cam = normalize(vec2(eye.z, -eye.x) + 1e-5), across = vec2(cos(a * 3.0), sin(a * 3.0)); across = normalize(across * (dot(across, cam) < 0.0 ? -1.0 : 1.0) + cam * mix(0.55, 6.0, smoothstep(4.0, 14.0, d))); // never seen edge-on
  float level = f.g + ${f1(LIFT)} * (1.0 - smoothstep(${f1(REACH * 0.45)}, ${f1(REACH)}, d));
  vec3 spot = vec3(at.x, level, at.y); spot.xz += (lean + wave) * h * t * t + across * side * w * (1.0 + 0.4 * rim) * (t > 0.1 ? 0.5 : 0.4);
  spot.y += h * t * (1.0 - 0.3 * t * dot(lean, lean)) - dot(up.xz, spot.xz - at) / max(0.4, up.y);
  vec3 vG = spot; ${TONE}
  // Dark at the foot, light at the tip, as grass shades itself; every blade a little different. All of it fades with distance.
  vec3 own = vec3(0.84 + 0.32 * r.y) * mix(vec3(1.10, 1.0, 0.80), vec3(0.90, 1.0, 1.04), r.w) * mix(mix(0.52, 0.9, rim), 1.24, t);
  float glow = pow(max(0.0, dot(-eye / d, uSun)), 3.0) * t * close; // light through the blades when you look towards the sun
  vec3 colour = mix(uLawn, uDry, step(r.z, uGrow.z) * mix(0.5, 1.0, uGrow.z));
  vTint = colour * lawnTone * mix(vec3(1.0), own, 0.25 + 0.75 * close) * (vec3(1.0) + glow * vec3(0.75, 0.7, 0.2));
  vec3 objectNormal = normalize(up + vec3(lean.x, 0.0, lean.y) * 0.55 * close);
  if (h < 0.004) spot = vec3(at.x, level - 5.0, at.y);`;
const GROUND = /* glsl */`
  vec2 at = aTile.xy + position.xy; vec4 f = field(at); vec3 eye = cameraPosition - vec3(at.x, f.g, at.y); float d = length(eye), close = (1.0 - smoothstep(5.0, 24.0, d)) * uView.y, mpp = 1.0;
  float level = f.g + 0.02 + ${f1(LIFT - 0.02)} * (1.0 - smoothstep(${f1(REACH * 0.45)}, ${f1(REACH)}, d)) * uView.y;
  vec3 spot = vec3(at.x, level, at.y), vG = spot; ${TONE}
  vec3 objectNormal = abs(f.g) > 0.01 ? slope(at) : vec3(0.0, 1.0, 0.0);
  vDark = mix(1.0, uGrow.z, close); vTint = uLawn * lawnTone * vDark; vAt = at;`;
const LEAF = /* glsl */`${PLACE}
  float a = 6.2832 * r.z, size = (0.038 + 0.04 * r.y) * smoothstep(rank * 0.9, rank * 0.9 + 0.12, f.b * (0.55 + 0.45 * gn(at * 0.6))) * (1.0 - smoothstep(${f1(LEAF_REACH * 0.5)}, ${f1(LEAF_REACH)}, d)) * uView.y * step(0.08, f.r) * uGrow.w;
  vec2 along = vec2(cos(a), sin(a)), across = vec2(-along.y, along.x); float tip = (r.x - 0.5) * 0.9;
  float level = f.g + ${f1(LIFT)} + 0.045 + 0.02 * r.w;
  vec3 spot = vec3(at.x, level, at.y); spot.xz += along * (t - 0.5) * size * 1.35 + across * side * size * 0.5; spot.y += (t - 0.5) * size * tip + abs(side) * size * 0.16;
  vTint = mix(mix(vec3(0.33, 0.10, 0.035), vec3(0.52, 0.27, 0.05), r.w), vec3(0.27, 0.13, 0.045), step(0.68, r.y)) * (0.75 + 0.5 * r.x); // russet, gold and brown, like the crowns in trees.js
  vec3 objectNormal = normalize(up + vec3(along.x * tip, 0.0, along.y * tip) * 0.6);
  if (size < 0.01) spot = vec3(at.x, level - 5.0, at.y);`;
// The depth picture gets the level top of the grass instead of single blades (plus a trace of the real depth, so that nearer
// blades still cover farther ones): soft shadows and lens blur are worked out from it, and thin blades would turn into specks.
const DEPTH = /* glsl */`#include <project_vertex>
  { vec3 ray = spot - cameraPosition; float top = dot(vec3(at.x, level + 0.02, at.y) - cameraPosition, up), down = dot(ray, up), slack = up.y > 0.9999 ? 0.5 : 0.4 / d, k = down < -0.02 && top < -0.02 ? clamp(top / down, 1.0 - 0.3 * slack, 1.0 + slack) : 1.0; // on a slope that falls away the level top can lie far off: stay near the blade
    vec4 q = projectionMatrix * (viewMatrix * vec4(cameraPosition + ray * k, 1.0)); gl_Position.z = mix(q.z / q.w, gl_Position.z / gl_Position.w, 0.03) * gl_Position.w; }`;

function bladeMaterial(uniforms, code, sheet = false) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: sheet ? -70 : -90 }); // in front of every flat layer (inFront in campus.js)
  m.customProgramCacheKey = () => code;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <beginnormal_vertex>', code).replace('#include <begin_vertex>', 'vec3 transformed = spot;').replace('#include <project_vertex>', sheet ? '#include <project_vertex>' : DEPTH);
    if (sheet) { // towards its edge it takes the tone of the painted lawn
      s.vertexShader = s.vertexShader.replace('varying vec3 vTint;', 'varying vec3 vTint; varying vec2 vAt; varying float vDark;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uField; varying vec2 vAt; varying float vDark;`).replace('#include <color_fragment>', `float inLawn = texture2D(uField, (vAt * ${f1(1 / CELL)} + 0.5) / ${f1(WIDE)}).r; if (inLawn < 0.012) discard;\n#include <color_fragment>`);
    }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint;').replace('#include <color_fragment>', sheet ? 'diffuseColor.rgb = vTint / mix(vDark, 1.0, smoothstep(0.0, 0.09, inLawn));' : 'diffuseColor.rgb = vTint;')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;'); // both sides are lit like the lawn below
  };
  return m;
}

export function createGrass(world) {
  const root = new THREE.Group(), field = createField(world); root.name = 'grass-blades';
  const grow = new THREE.Vector4(1, 0.08, 0.05, 0), view = new THREE.Vector3(0.001, 1, 0), sunDir = new THREE.Vector3(0, 1, 0); // grow: share of blades, height, share of dry ones, sway. view: meters per pixel at 1 m, fades with the camera's height
  const uniforms = { uField: { value: field.texture }, uLawn: { value: world.ground.base.userData.lawn }, uDry: { value: new THREE.Color(DRY[1]) }, uSun: { value: sunDir }, uGrow: { value: grow }, uView: { value: view }, uTime: { value: 0 } };
  const leafGrow = new THREE.Vector4(0, 0, 0, 1), turfGrow = new THREE.Vector4(0, 0, 0.6, 0); // turfGrow.z: how dark it is between the blades
  const make = (geometry, material, name) => { const m = new THREE.Mesh(geometry, material); m.name = name; m.frustumCulled = false; m.receiveShadow = true; m.visible = false; m.matrixAutoUpdate = false; root.add(m); return m; };
  const blades = bladeMaterial(uniforms, BLADE), sets = CUTS.map((c, i) => make(tileGeometry(Math.round(EACH * c), i === 0), blades, `blades-${i}`));
  const litter = make(leafGeometry(), bladeMaterial({ ...uniforms, uGrow: { value: leafGrow } }, LEAF), 'fallen-leaves'), turf = make(turfGeometry(), bladeMaterial({ ...uniforms, uGrow: { value: turfGrow } }, GROUND, true), 'turf'), all = [...sets, litter, turf];
  all.forEach((m, i) => { m.renderOrder = i - 9; }); // first of all: what lies below them then needs no work
  const sun = world.scene?.children.find((o) => o.isDirectionalLight), calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const frustum = new THREE.Frustum(), M = new THREE.Matrix4(), seen = new THREE.Matrix4(), size = new THREE.Vector2(), ball = new THREE.Sphere();
  let season = 1, shown = false, stale = true, last = 0, breeze = 0;
  (globalThis.requestIdleCallback ?? setTimeout)(() => field.prepare());

  function hide() { shown = false; for (const m of all) m.visible = false; }
  const n = new Int32Array(6), lists = all.map((m) => m.geometry.attributes.aTile);
  function put(k, i, j) { if (n[k] >= MOST) return; const a = lists[k].array, o = n[k]++ * 4; a[o] = i; a[o + 1] = j; a[o + 2] = Math.floor(hash(i, j) * 8); a[o + 3] = hash(j, i + 77); }
  /** Which square meters to draw, and with how many blades each. */
  function lay(camera) {
    const { x, y, z } = camera.position, r = Math.sqrt(Math.max(0, REACH * REACH - y * y)), b0 = Math.floor((x - r) / SIDE), b1 = Math.floor((x + r) / SIDE), c1 = Math.floor((z + r) / SIDE); n.fill(0);
    for (let bz = Math.floor((z - r) / SIDE); bz <= c1; bz++) for (let bx = b0; bx <= b1; bx++) {
      const s = field.slotOf(bx, bz); if (s.bx !== bx || s.bz !== bz || !s.any) continue;
      const low = world.groundAt((bx + 0.5) * SIDE, (bz + 0.5) * SIDE);
      ball.center.set((bx + 0.5) * SIDE, low, (bz + 0.5) * SIDE); ball.radius = SIDE * 0.75 + 1; if (!frustum.intersectsSphere(ball)) continue;
      ball.radius = low < -0.02 ? 2.2 : 0.95;
      for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
        if (!s.grassy[j * SIDE + i]) continue;
        const tx = bx * SIDE + i, tz = bz * SIDE + j, dx = Math.max(0, Math.abs(x - tx - 0.5) - 0.5), dz = Math.max(0, Math.abs(z - tz - 0.5) - 0.5), h = Math.max(0, y - low - 0.3), d = Math.sqrt(dx * dx + dz * dz + h * h);
        if (d > REACH) continue;
        ball.center.set(tx + 0.5, low, tz + 0.5); if (!frustum.intersectsSphere(ball)) continue;
        put(d < FROM[1] ? 0 : d < FROM[2] ? 1 : d < FROM[3] ? 2 : 3, tx, tz); put(5, tx, tz); if (season === 2 && d < LEAF_REACH) put(4, tx, tz);
      }
    }
    for (let k = 0; k < 6; k++) { all[k].geometry.instanceCount = n[k]; all[k].visible = n[k] > 0; if (n[k]) { lists[k].clearUpdateRanges(); lists[k].addUpdateRange(0, n[k] * 4); lists[k].needsUpdate = true; } }
  }

  return {
    root, field, sets,
    /** Only on drawn frames. From table height this is one comparison. */
    update(camera) {
      const y = camera.position.y;
      if (!root.visible || y > SEE * 1.6) { if (shown) hide(); return; } // the field already grows while you come down
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (field.follow(camera.position.x, camera.position.z, 1.4)) stale = true;
      if (field.pending) world.wake(0.3);
      if (y > SEE) { if (shown) hide(); return; }
      M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); const moved = !M.equals(seen);
      if (moved || stale || !shown) { seen.copy(M); frustum.setFromProjectionMatrix(M); lay(camera); stale = false; shown = true; }
      view.x = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / Math.max(1, world.renderer.getDrawingBufferSize(size).y); view.y = 1 - THREE.MathUtils.smoothstep(y, SEE * 0.65, SEE);
      if (sun) sunDir.copy(sun.position).sub(sun.target.position).normalize().multiplyScalar(Math.min(1, sun.intensity / 4));
      // The breeze only blows while you move and dies down within two seconds, because a still picture is not drawn again.
      if (calm) return;
      breeze += ((moved ? 1 : 0) - breeze) * Math.min(1, dt * (moved ? 3 : 2)); if (!moved && breeze < 0.03) breeze = 0;
      uniforms.uTime.value += dt * breeze; grow.w = 1; if (breeze > 0) world.wake(0.2);
    },
    setSeason(s) { season = s; const l = LOOK[s]; grow.set(l.many, l.tall, l.dry, grow.w); uniforms.uDry.value.setHex(DRY[s]); turfGrow.z = s === 3 ? 0.97 : 0.6; stale = true; },
    /** The plan changed, or Today/Plan was switched: what stands where has to be looked at again. */
    sync() { field.outdated(); stale = true; },
    /** Every blade that can grow within r meters of a place, as [x, z, ...]: for tools/check_grass.mjs. Same rule as the shader. */
    bladesNear(x, z, r) {
      while (field.follow(x, z, 1e9) || field.pending);
      const out = [], p = sets[0].geometry.attributes.position.array, q = sets[0].geometry.attributes.normal.array;
      for (let tz = Math.floor(z - r); tz <= z + r; tz++) for (let tx = Math.floor(x - r); tx <= x + r; tx++) {
        const turn = Math.floor(hash(tx, tz) * 8), own = hash(tz, tx + 77);
        for (let i = 0; i < p.length; i += 15) {
          let u = p[i] - 0.5, v = p[i + 1] - 0.5; if (turn > 3) u = -u; const k = turn % 4; [u, v] = k === 3 ? [v, -u] : k === 2 ? [-u, -v] : k === 1 ? [-v, u] : [u, v];
          const bx = tx + 0.5 + u, bz = tz + 0.5 + v; if (Math.hypot(bx - x, bz - z) > r) continue;
          if (field.at(bx, bz)[0] >= EDGE + RAGGED * ((q[i + 2] + own) % 1)) out.push(bx, bz);
        }
      }
      return out;
    },
  };
}
