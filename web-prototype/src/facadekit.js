// Dresses a building's measured walls with what a photo shows: rows of windows, doors, columns, cornices, gables, dormers.
// The walls and roofs stay as the lidar scan measured them; facades.js says what goes on them.
//
// Windows are not modelled one by one. A row of windows is a single flat strip just in front of the wall, and the shader
// (facade.js) draws the frames, bars and glass on it. That costs two triangles per row, stays sharp up close and fades to
// an even tone far away instead of flickering. Things that stick out (columns, doors, steps, roofs) are real shapes.

import * as THREE from 'three';
import { MAT } from './facade.js';

// ---- Window styles ----
// Written as words, e.g. '2x3 white round key'. Packed into one number for the shader.
const FRAME = { white: 0, stone: 1, dark: 2, green: 3, wood: 4, buff: 5, grey: 6, red: 7 };
const TOP = { flat: 0, round: 1, seg: 2, point: 3 };
const TRIM = { bare: 0, sill: 1, lintel: 2, surround: 3, key: 4, shutters: 5, brick: 6, panel: 7 };
const GLASS = { clear: 0, blue: 1, door: 2, stained: 3 };
/** A window style in words -> its code for the shader. First word: panes across x panes up. */
export function style(words) {
  let lx = 1, ly = 2, top = 0, frame = 0, trim = 1, glass = 0;
  for (const w of words.split(' ')) {
    const m = w.match(/^(\d)x(\d)$/);
    if (m) { lx = +m[1]; ly = +m[2]; } else if (w in FRAME) frame = FRAME[w]; else if (w in TOP) top = TOP[w];
    else if (w in TRIM) trim = TRIM[w]; else if (w in GLASS) glass = GLASS[w]; else throw new Error(`unknown window word: ${w}`);
  }
  return lx + 8 * ly + 64 * top + 256 * frame + 2048 * trim + 16384 * glass;
}

// ---- Paints for the solid parts: [material, colour] ----
export const LOOK = Object.fromEntries(Object.entries({
  turf: [MAT.stucco, 0x4d7f48], illini: [MAT.stucco, 0xd8642c], fargreen: [MAT.stucco, 0x74917f], pargreen: [MAT.stucco, 0x4d6a5a], olive: [MAT.wood, 0x667d47], umber: [MAT.brick, 0x5c4238], batten: [MAT.stucco, 0xe4e3dc], darkroof: [MAT.sloped, 0x3f3e40],
  brick: [MAT.brick, 0x8d5143], terra: [MAT.brick, 0xa3664c], russet: [MAT.brick, 0x8c4432], clay: [MAT.stucco, 0x7e3b2b], emerald: [MAT.stucco, 0x3f9a68], mint: [MAT.stucco, 0x9fd0b0], tan: [MAT.stucco, 0xb59a78], bluep: [MAT.stucco, 0x7ba0a8], stone: [MAT.limestone, 0xc9c1ad], smooth: [MAT.stucco, 0xcfc8b6], white: [MAT.stucco, 0xe4e1d8], sandstone: [MAT.sandstone, 0x9c8a74],
  orange: [MAT.orange, 0xb87552], copper: [MAT.flat, 0x74a08d], slate: [MAT.sloped, 0x5d6b70], tile: [MAT.sloped, 0xa85a3c], shingle: [MAT.sloped, 0x67503f], greenslate: [MAT.sloped, 0x6f8f7e], tar: [MAT.flat, 0x5a5b5e], metal: [MAT.flat, 0x9aa1a5],
  silver: [MAT.flat, 0xc9cdd0], timber: [MAT.stucco, 0x4a3a30], maroon: [MAT.stucco, 0x6b2a30], yellow: [MAT.limestone, 0xcdb98a], wood: [MAT.stucco, 0x8a5a38], dark: [MAT.stucco, 0x3a3532], iron: [MAT.stucco, 0x33383b], concrete: [MAT.concrete, 0xb0aca3],
  // apartment towers: metal and cement panels, siding, balcony glass
  whitep: [MAT.concrete, 0xdde0e0], silverp: [MAT.concrete, 0xc3c8cb], greyl: [MAT.stucco, 0xb9bec1], greyp: [MAT.concrete, 0x8d9295], midgrey: [MAT.stucco, 0x6d7275], dkgrey: [MAT.stucco, 0x504f50], navy: [MAT.concrete, 0x3a4155], sky: [MAT.stucco, 0x6ea9c6], rustp: [MAT.concrete, 0xbd6343],
  redp: [MAT.brick, 0xa4553f], redb: [MAT.brick, 0x9c5744], brownb: [MAT.brick, 0x77594a], orangeb: [MAT.brick, 0xb0714f], palep: [MAT.limestone, 0xcfc7b6], taupe: [MAT.stucco, 0xa89e8f], ribbed: [MAT.stucco, 0x7a7064], slateb: [MAT.stucco, 0x707c88], steelb: [MAT.stucco, 0x59636d], railglass: [MAT.stucco, 0xa9bdc6], plum: [MAT.stucco, 0x6f3c3c],
  steel: [MAT.stucco, 0x4b5257], patina: [MAT.stucco, 0xa3cdc8], patina2: [MAT.stucco, 0x97c2be], patina3: [MAT.stucco, 0xb0d5d0], patina4: [MAT.stucco, 0x8fb5b3], mauve: [MAT.stucco, 0x9aa6a8], oldcopper: [MAT.stucco, 0x8a7a7b], seam: [MAT.stucco, 0x739e9a], teal: [MAT.glass, 0x2c6a6c], tealf: [MAT.stucco, 0x4f8d8b], aqua: [MAT.stucco, 0xa9cdc3], pane: [MAT.glass, 0x7d93a3], // steelwork, Beckman's green glass, roof windows
  seaglass: [MAT.glass, 0x33504c], seaglass2: [MAT.glass, 0x46645f], seaglass3: [MAT.glass, 0x6d8f88], spandrel: [MAT.stucco, 0x8fb3a8], mullion: [MAT.stucco, 0x9da19d], glazbar: [MAT.stucco, 0x59605e], redcol: [MAT.stucco, 0x571f16], // Siebel's sea-green curtain wall
  precast: [MAT.stucco, 0xcbbfae], precast2: [MAT.stucco, 0xc0b3a2], joint: [MAT.stucco, 0x8f8578], sedum: [MAT.flat, 0x7f8a4e],
  buff: [MAT.buff, 0xc4a27a], cream: [MAT.stucco, 0xe3d7b8], panelgreen: [MAT.stucco, 0x8f9f8c], red: [MAT.stucco, 0x7c2c28], green: [MAT.stucco, 0x47584d], panel: [MAT.stucco, 0xd9dbd8], glass: [MAT.glass, 0x1c2630], lamp: [MAT.lamp, 0xf2efe6], clock: [MAT.flat, 0x7fa9c9], bronze: [MAT.stucco, 0x4a3b2c],
}).map(([k, [m, c]]) => [k, { mat: m, color: new THREE.Color(c) }]));

const COMPASS = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0], NE: [0.707, -0.707], SE: [0.707, 0.707], SW: [-0.707, 0.707], NW: [-0.707, -0.707] };

/** Collects triangles in the same layout buildingGeometry uses, plus material, own colour and window data per corner. */
function collector() {
  const out = { pos: [], nrm: [], wall: [], top: [], mats: [], colors: [], pane: [] };
  const vertex = (p, n, u, len, y, mat, c, pane) => {
    out.pos.push(p[0], p[1], p[2]); out.nrm.push(n[0], n[1], n[2]); out.wall.push(u, len); out.top.push(y);
    out.mats.push(mat); out.colors.push(c ? c.r : -1, c ? c.g : -1, c ? c.b : -1); out.pane.push(...pane);
  };
  const NONE = [0, 0, 0, 0];
  return { out, vertex,
    add(geometry, look) {
      const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position, n = g.attributes.normal, { mat, color } = LOOK[look];
      for (let i = 0; i < p.count; i++) {
        const P = [p.getX(i), p.getY(i), p.getZ(i)], N = [n.getX(i), n.getY(i), n.getZ(i)];
        vertex(P, N, Math.abs(N[0]) > 0.7 ? P[2] : P[0], 0, P[1], mat, color, NONE);
      }
    } };
}

/**
 * One straight wall seen from outside. u runs left to right (0 = middle), y up, d outwards from the wall.
 * w: { x, z: left end; rx, rz: direction to the right; nx, nz: outward; L; segs: [[u0, u1, roof edge y0, y1, distance off the straight line o0, o1]], u from the left end }
 */
class Face {
  constructor(w, k, spec, wallMat) {
    Object.assign(this, w); this.k = k; this.spec = spec; this.wallMat = wallMat;
    this.bent = w.segs.some((s) => Math.abs(s[4]) > 0.04 || Math.abs(s[5]) > 0.04); this.x0 = w.x; this.z0 = w.z;
    this.m = new THREE.Matrix4().makeBasis(new THREE.Vector3(w.rx, 0, w.rz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(w.nx, 0, w.nz))
      .setPosition(w.x + (w.rx * w.L) / 2, 0, w.z + (w.rz * w.L) / 2);
  }
  /** Lowest roof edge above the stretch [a, b]. */
  eave(a = -this.L / 2, b = this.L / 2) {
    let t = Infinity; const A = a + this.L / 2, B = b + this.L / 2;
    for (const [u0, u1, y0, y1] of this.segs) {
      if (u1 <= A + 0.01 || u0 >= B - 0.01) continue;
      const at = (u) => y0 + ((y1 - y0) * (Math.min(u1, Math.max(u0, u)) - u0)) / (u1 - u0);
      t = Math.min(t, at(A), at(B));
    }
    return t === Infinity ? 0 : t;
  }
  /** How far the real wall bulges out of the straight line between its ends, at most, over [a, b]. */
  off(a, b) {
    let t = -Infinity; const A = a + this.L / 2, B = b + this.L / 2;
    for (const [u0, u1, , , o0, o1] of this.segs) if (u1 > A + 0.01 && u0 < B - 0.01) for (const u of [A, B]) t = Math.max(t, o0 + ((o1 - o0) * (Math.min(u1, Math.max(u0, u)) - u0)) / (u1 - u0));
    return t === -Infinity ? 0 : t;
  }
  put(geometry, look) {
    if (this.bent) { geometry.computeBoundingBox(); const b = geometry.boundingBox; geometry.translate(0, 0, this.off(b.min.x, b.max.x)); }
    return this.raw(geometry, look);
  }
  raw(geometry, look) { this.k.add(geometry.applyMatrix4(this.m), look); return this; }
  box(u0, u1, y0, y1, d0, d1, look) { return this.put(new THREE.BoxGeometry(u1 - u0, y1 - y0, d1 - d0).translate((u0 + u1) / 2, (y0 + y1) / 2, (d0 + d1) / 2), look); }
  tube(u, d, y0, y1, r0, r1, look, sides = 14) { return this.put(new THREE.CylinderGeometry(r1, r0, y1 - y0, sides).translate(u, (y0 + y1) / 2, d), look); }
  ball(u, y, d, r, look) { return this.put(new THREE.SphereGeometry(r, 12, 8).translate(u, y, d), look); }
  /** A flat outline (points [u, y]) pushed out from d0 to d1. */
  slab(points, d0, d1, look) {
    const s = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)));
    return this.put(new THREE.ExtrudeGeometry(s, { depth: d1 - d0, bevelEnabled: false, curveSegments: 16 }).translate(0, 0, d0), look);
  }
  /** One window or door drawn by the shader. */
  win(u, y, w, h, words, d = 0.05, look) { this.strip(u - w / 2 - 0.45, u + w / 2 + 0.45, u, w + 0.9, y, w, h, words, d, Math.abs(Math.round(u)), look); return this; }
  strip(a, b, first, pitch, y, w, h, words, d, seed, look) {
    const code = style(words), size = Math.round(w * 20) + 256 * Math.round(h * 20) + 65536 * Math.round(pitch * 20);
    const lo = y - 0.45, hi = y + h + 0.5, N = [this.nx, 0, this.nz];
    const { mat, color } = look ? LOOK[look] : { mat: this.wallMat, color: null }; // what the wall around the window is made of
    const da = this.bent ? this.off(a, a + 0.3) : 0, db = this.bent ? this.off(b - 0.3, b) : 0;
    const P = (u, v) => new THREE.Vector3(u, v, d + (u === a ? da : db)).applyMatrix4(this.m).toArray();
    for (const [u, v] of [[a, lo], [b, lo], [b, hi], [a, lo], [b, hi], [a, hi]]) {
      const along = this.flip ? this.L / 2 - u : u + this.L / 2; // the wall's own running metres, so its bricks line up
      this.k.vertex(P(u, v), N, along, this.L, this.eave(), mat, color, [(u - first) / pitch + 0.5 + seed, v - y, size, code]);
    }
  }
  /** A row of equal windows: y = sill, h, w = size, pitch = spacing. Windows that would stick out above the roof edge are left out. */
  row(y, h, w, pitch, words, { n, from = -this.L / 2, to = this.L / 2, skip = [], d = 0.05, look } = {}) {
    const len = to - from; n ??= Math.max(0, Math.round((len - (pitch - w) * 0.6) / pitch)); if (!n || w > len) return this;
    const p = Math.min(pitch, len / n), start = (from + to) / 2 - ((n - 1) * p) / 2;
    const ok = (i) => i >= 0 && i < n && !skip.includes(i) && this.eave(start + i * p - w / 2, start + i * p + w / 2) > y + h + 0.15;
    for (let i = 0; i < n; i++) {
      if (!ok(i)) continue;
      let j = i; while (!this.bent && ok(j + 1)) j++;
      this.strip(start + (i - 0.5) * p, start + (j + 0.5) * p, start + i * p, p, y, w, h, words, d, i, look);
      i = j;
    }
    return this;
  }
  /** Groups of n windows set close together (spacing p), one group at each of `at`. */
  groups(at, n, y, h, w, p, words, o = {}) { for (const c of at) this.row(y, h, w, p, words, { ...o, n, from: c - (n * p) / 2, to: c + (n * p) / 2 }); return this; }
  belt(y, h, out = 0.1, look = 'smooth', from = -this.L / 2, to = this.L / 2) { if (this.eave(from, to) > y) this.box(from - out, to + out, y, y + h, 0, out, look); return this; }
  columns(at, y0, y1, r, d, look = 'white') {
    for (const u of at) {
      this.box(u - r * 1.35, u + r * 1.35, y0, y0 + r * 0.5, d - r * 1.35, d + r * 1.35, look);
      this.tube(u, d, y0 + r * 0.5, y1 - r * 0.9, r, r * 0.84, look);
      this.box(u - r * 1.4, u + r * 1.4, y1 - r * 0.9, y1, d - r * 1.3, d + r * 1.3, look);
    }
    return this;
  }
  /** A bow or bay: a block with a curved front (or a three-sided one with sides = 3), sticking out by depth. */
  bow(u0, u1, y0, y1, depth, look, sides = 14) {
    const c = (u0 + u1) / 2, h = (u1 - u0) / 2, R = (h * h + depth * depth) / (2 * depth), a = Math.asin(Math.min(1, h / R)), s = new THREE.Shape();
    if (sides === 3) { s.moveTo(u0, 0); s.lineTo(u0 + depth * 0.8, -depth); s.lineTo(u1 - depth * 0.8, -depth); s.lineTo(u1, 0); }
    else for (let i = 0; i <= sides; i++) { const t = -a + (2 * a * i) / sides, q = [c + R * Math.sin(t), -(R * Math.cos(t) - R + depth)]; if (i) s.lineTo(...q); else s.moveTo(...q); }
    return this.put(new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0, 0), look);
  }
  /** Half-timbered wall: pale plaster with dark posts and rails. */
  timber(u0, u1, y0, y1, n = Math.round((u1 - u0) / 1.1), look = 'cream', post = 'timber', d = 0.08) {
    this.box(u0, u1, y0, y1, 0, d, look);
    for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n; this.box(u - 0.1, u + 0.1, y0, y1, d, d + 0.05, post); }
    return this.box(u0, u1, y0, y0 + 0.2, d, d + 0.07, post).box(u0, u1, y1 - 0.2, y1, d, d + 0.07, post);
  }
  /** Triangular gable with a projecting raking cornice. */
  gable(u0, u1, y, h, d0, d1, look, trim = 'white') {
    const c = (u0 + u1) / 2, t = 0.45, e = 0.5;
    this.slab([[u0, y], [u1, y], [c, y + h]], d0, d1, look);
    if (trim) { this.box(u0 - e, u1 + e, y - t, y, d0, d1 + e, trim); this.slab([[u0 - e, y], [u0 + 0.6, y], [c, y + h - t * 0.7], [u1 - 0.6, y], [u1 + e, y], [c, y + h + t]], d0, d1 + e, trim); }
    return this;
  }
  steps(u0, u1, h, d, n = Math.max(2, Math.round(h / 0.17)), look = 'smooth') { for (let i = 0; i < n; i++) this.box(u0, u1, 0, h * (1 - i / n), d + 0.36 * i, d + 0.36 * (i + 1), look); return this; }
  /** Dormer windows on the roof. at: positions, rise: sill above the roof edge there, back: how far behind the wall. */
  dormers(at, rise, w, h, words, { look = 'white', roof = 'slate', back = 0.9, deep = 3, shape = 'gable' } = {}) {
    for (const u of at) {
      const y = this.eave(u - w / 2, u + w / 2) + rise; if (y - rise < 3) continue;
      const a = u - w / 2 - 0.28, b = u + w / 2 + 0.28, top = y + h + 0.2;
      this.box(a, b, y - 0.7, top, -back - deep, -back, look);
      if (shape === 'gable') this.slab([[a - 0.2, top], [b + 0.2, top], [u, top + (b - a) * 0.42]], -back - deep, -back + 0.15, roof);
      else if (shape === 'curve') { const p = []; for (let i = 0; i <= 8; i++) p.push([b + 0.15 - ((b - a + 0.3) * i) / 8, top + 0.45 * Math.sin((Math.PI * i) / 8)]); this.slab(p, -back - deep, -back + 0.15, roof); }
      else this.box(a - 0.15, b + 0.15, top, top + 0.18, -back - deep, -back + 0.2, roof);
      this.strip(a + 0.02, b - 0.02, u, w + 0.56, y, w, h, words, -back + 0.03, 3, look);
    }
    return this;
  }
  /** Alternating long and short corner stones up both ends of the wall. */
  quoins(look = 'smooth', y0 = 0.9, y1 = this.eave() - 0.6, ends = [-1, 1]) {
    for (const s of ends) for (let y = y0, i = 0; y + 0.42 < y1; y += 0.5, i++) { const l = i % 2 ? 0.45 : 0.8, e = (s * this.L) / 2; this.box(Math.min(e, e - s * l) - (s < 0 ? 0.06 : 0), Math.max(e, e - s * l) + (s > 0 ? 0.06 : 0), y, y + 0.42, 0, 0.07, look); }
    return this;
  }
  /** A plain piece of wall, for walls that stand behind the mapped outline (porches). */
  fill(y0, y1, d = 0, u0 = -this.L / 2, u1 = this.L / 2) {
    const P = (u, v) => new THREE.Vector3(u, v, d).applyMatrix4(this.m).toArray(), N = [this.nx, 0, this.nz];
    for (const [u, v] of [[u0, y0], [u1, y0], [u1, y1], [u0, y0], [u1, y1], [u0, y1]]) this.k.vertex(P(u, v), N, u + this.L / 2, this.L, y1, this.wallMat, null, [0, 0, 0, 0]);
    return this;
  }
  /** A flat field of another colour or material on the wall. Two triangles, so cheap enough to use by the hundred. */
  patch(u0, u1, y0, y1, look, d = 0.06) {
    const P = (u, v) => new THREE.Vector3(u, v, d).applyMatrix4(this.m).toArray(), N = [this.nx, 0, this.nz], { mat, color } = LOOK[look];
    for (const [u, v] of [[u0, y0], [u1, y0], [u1, y1], [u0, y0], [u1, y1], [u0, y1]]) this.k.vertex(P(u, v), N, u + this.L / 2, this.L, y1, mat, color, [0, 0, 0, 0]);
    return this;
  }
  /** Leave the wall itself out: the outline there is a porch roof standing on columns. */
  open() { this.hidden = true; return this; }
  /** A slab from d0 to d1 with openings cut through it: arches = [[centre, width, height of the top, 'flat' or round]]. */
  arcade(u0, u1, y0, y1, arches, d0, d1, look) {
    const s = new THREE.Shape(); s.moveTo(u0, y0);
    for (const [c, w, top, flat] of arches) {
      s.lineTo(c - w / 2, y0);
      if (flat) { s.lineTo(c - w / 2, top); s.lineTo(c + w / 2, top); } else { s.lineTo(c - w / 2, top - w / 2); s.absarc(c, top - w / 2, w / 2, Math.PI, 0, true); }
      s.lineTo(c + w / 2, y0);
    }
    s.lineTo(u1, y0); s.lineTo(u1, y1); s.lineTo(u0, y1);
    return this.put(new THREE.ExtrudeGeometry(s, { depth: d1 - d0, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, d0), look);
  }
  /** A door with a case around it, a small roof over it when `hood` is given, and steps up to y. */
  door(u, y, w, h, words, { look = 'smooth', side = 0.5, over = 0.7, d = 0.25, hood, steps = y > 0.25 } = {}) {
    const round = words.includes('round');
    this.arcade(u - w / 2 - side, u + w / 2 + side, y, y + h + over, [[u, w, y + h, !round]], 0, d, look);
    if (hood === 'gable') this.slab([[u - w / 2 - side - 0.25, y + h + over], [u + w / 2 + side + 0.25, y + h + over], [u, y + h + over + (w + 2 * side) * 0.3]], 0, d + 0.3, look);
    else if (hood) this.box(u - w / 2 - side - 0.2, u + w / 2 + side + 0.2, y + h + over, y + h + over + 0.3, 0, d + 0.35, look);
    this.win(u, y, w, h, words, 0.06);
    if (steps) { this.box(u - w / 2 - side, u + w / 2 + side, 0, y, 0, 1.1, look); this.steps(u - w / 2 - side, u + w / 2 + side, y, 1.1); }
    return this;
  }
  /** Open railing: rails, posts and thin bars. */
  rail(u0, u1, y, d, look = 'white', h = 0.95) {
    this.box(u0, u1, y + h - 0.12, y + h, d - 0.08, d + 0.08, look).box(u0, u1, y + 0.08, y + 0.18, d - 0.05, d + 0.05, look);
    const n = Math.max(1, Math.round((u1 - u0) / 2.4)); for (let i = 0; i <= n; i++) { const u = u0 + ((u1 - u0) * i) / n; this.box(u - 0.12, u + 0.12, y, y + h + 0.08, d - 0.12, d + 0.12, look); }
    for (let u = u0 + 0.3; u < u1; u += 0.34) this.box(u - 0.035, u + 0.035, y + 0.15, y + h - 0.1, d - 0.035, d + 0.035, look);
    return this;
  }
  lamp(u, d, h = 3.2) { return this.tube(u, d, 0, h, 0.09, 0.06, 'iron', 8).ball(u, h + 0.22, d, 0.26, 'lamp'); }
  /** Evenly spread positions, for columns and dormers. */
  spread(n, from = -this.L / 2, to = this.L / 2) { return Array.from({ length: n }, (_, i) => from + ((i + 0.5) * (to - from)) / n); }
}

/** Does this wall match 'E', 'E>30' (longer than 30 m), 'E<30', 'E#0' (longest one facing east), several joined by ' '? */
function matches(key, w, ranks) {
  return key.split(' ').some((q) => {
    const m = q.match(/^([NSEW]+)(?:([<>#])([\d.]+))?$/); if (!m) throw new Error(`bad wall key ${q}`);
    const [cx, cz] = COMPASS[m[1]]; if (w.nx * cx + w.nz * cz < 0.8) return false;
    return !m[2] ? w.L > 3 : m[2] === '>' ? w.L > +m[3] : m[2] === '<' ? w.L > 1.5 && w.L < +m[3] : ranks(m[1])[+m[3]] === w;
  });
}

/** Adds a spec's details to a building. Returns the finished part and which wall corners the spec covers. */
export function dress(spec, base, wallMat, chimneys = [], unused = () => {}) {
  const k = collector(), outer = base.walls.filter((w) => w.ring === 0), seen = new Set();
  const cache = {};
  const ranks = (dir) => (cache[dir] ??= outer.filter((w) => w.nx * COMPASS[dir][0] + w.nz * COMPASS[dir][1] > 0.8).sort((a, b) => b.L - a.L));
  const faces = new Map(outer.map((w) => [w, new Face(w, k, spec, wallMat)]));
  for (const [key, draw] of Object.entries(spec.faces ?? {})) {
    let hit = false;
    for (const w of outer) if (!seen.has(w) && matches(key, w, ranks)) { seen.add(w); draw(faces.get(w)); hit = true; } // the first key that fits wins
    if (!hit) unused(key);
  }
  // Details that run round the building: stone base, belts, cornice.
  for (const w of outer) {
    const f = faces.get(w);
    if (w.L < 1.2 || f.hidden) continue;
    if (spec.base) f.belt(0, spec.base[0], 0.12, spec.base[1] ?? 'stone');
    for (const [y, h, look] of spec.belts ?? []) if (f.eave() > y + h + 0.5) f.belt(y, h, 0.09, look ?? 'smooth');
    if (spec.cornice) for (const [u0, u1, y0, y1] of w.segs) {
      const [h, out, look] = spec.cornice, a = u0 - w.L / 2, b = u1 - w.L / 2;
      if (u1 - u0 < 0.6 || Math.abs(y1 - y0) > 0.35 * (u1 - u0) || Math.min(y0, y1) < (spec.corniceFrom ?? 4)) continue;
      const y = Math.min(y0, y1); f.box(a - out * 0.5, b + out * 0.5, y - h, y + 0.06, -0.1, out, look);
    }
  }
  // Chimneys found in the lidar scan (tools/bake_chimneys.py): stack, cap.
  for (const [x, z, a, b, y0, y1] of spec.chimneys ? chimneys : []) {
    k.add(new THREE.BoxGeometry(a, y1 - y0, b).translate(x, (y0 + y1) / 2, z), spec.chimneys);
    k.add(new THREE.BoxGeometry(a + 0.25, 0.3, b + 0.25).translate(x, y1 - 0.25, z), 'stone');
  }
  spec.extra?.((x, z, dir, L, top) => { // a free-standing wall plane, e.g. a tower rising out of a lower roof
    const [nx, nz] = typeof dir === 'string' ? COMPASS[dir] : dir, rx = nz, rz = -nx;
    return new Face({ x: x - (rx * L) / 2, z: z - (rz * L) / 2, rx, rz, nx, nz, L, flip: false, segs: [[0, L, top, top, 0, 0]] }, k, spec, wallMat);
  }, k, (w, h, d) => new THREE.BoxGeometry(w, h, d));
  return { ...k.out, seen, hidden: outer.filter((w) => faces.get(w).hidden) };
}
