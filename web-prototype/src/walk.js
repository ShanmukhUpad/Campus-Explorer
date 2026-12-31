// Walk mode: stand on campus at eye height, walk along the buildings of the plan, and go back to the table.
//
//   createFooting   where a walker can be: walls, railings, ponds, and how high the ground is. No page in it, so tools/check_walk.mjs tests it
//   createWalk      the button, the way down and back, and what keys, mouse, touch, hands and the remote do meanwhile
//
// Walls are the footprints of whatever stands now (moved, stretched and new buildings too), plus what is drawn outside of them at waist
// height: columns, bays, stair walls. A building with nothing drawn along its outline at that height (a canopy on posts, a bridge between two
// buildings) is open: only its posts are in the way.

import * as THREE from 'three';
import { pressed } from './keys.js';
import { COURT } from './foundfacades.js';
import { HEDGES } from './morrow.js';
import { insideFootprint, bounds, placeRing, nearestOn, RAD } from './plan/geom.js';

export const EYE = 1.7, BODY = 0.4; // meters: height of the eyes, and how close to a wall they come
const WAIST = 0.9, STEP = 0.6, HEAD = 1.9; // height at which walls are looked for; the highest step up or down; the headroom needed under a bridge
const STRIDE = 0.15, CELL = 8, PATCH = 2; // longest piece of a move that is checked at once; sizes of the two search grids

export function createFooting({ layer, ground, groundAt, data, box: [X0, Z0, X1, Z1] }) {
  const nx = Math.ceil((X1 - X0) / CELL), nz = Math.ceil((Z1 - Z0) / CELL), cuts = new WeakMap();
  let S = new Float32Array(0), from = new Int32Array(nx * nz + 1), list = new Int32Array(0); // walls as x, z, x, z, and which of them reach into each cell
  let F = new Float32Array(0), floors = new Map(); // things to stand on, as triangles
  let solids = [], stands = [];

  // ---- What never changes: railings, ponds, hedges, the library's sunken court, terraces and bridges ----
  const rails = [], floors0 = [], pits = [[[COURT.box[0], COURT.box[2], COURT.box[1], COURT.box[2], COURT.box[1], COURT.box[3], COURT.box[0], COURT.box[3]]]];
  for (const [x0, z0, x1, z1] of HEDGES) pits.push([[x0, z0, x1, z0, x1, z1, x0, z1]]); // around the Morrow Plots: solid, like a pond
  for (const w of data.water ?? []) { // the creek is waded through; ponds and pools, which lie level with the lawn, are walked around
    const b = bounds(w[0]); let creek = false;
    for (let x = b.x0; x <= b.x1 && !creek; x += 3) for (let z = b.z0; z <= b.z1; z += 3) if (groundAt(x, z) < -0.2 && insideFootprint(w, x, z)) { creek = true; break; }
    if (!creek) pits.push(w);
  }
  const part = (group, name) => group?.children?.find((m) => m.name === name);
  for (const m of [ground.bridges, part(ground.porch, 'porch-floor'), part(ground.porch, 'porch-stone'), part(ground.terrace, 'terrace-paving'), part(ground.courtyard, 'patio'), part(ground.courtyard, 'patio-walls')]) {
    if (!m) continue;
    const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count, t = [];
    for (let i = 0; i < n; i += 3) { t.length = 0; for (let k = 0; k < 3; k++) { const v = ix ? ix.getX(i + k) : i + k; t.push(p.getX(v), p.getY(v), p.getZ(v)); } if (Math.abs(upward(t, 0)) > 0.5) floors0.push(...t); }
  }
  for (const [group, name, gates] of [[ground.terrace, 'terrace-balusters', 3.6], [ground.porch, 'porch-balusters', 0]]) { // a railing runs from baluster to baluster
    const m = part(group, name), M = new THREE.Matrix4(), ends = []; let last = null;
    for (let i = 0; i < (m?.count ?? 0); i++) {
      m.getMatrixAt(i, M); const q = [M.elements[12], M.elements[14]];
      if (last && Math.hypot(q[0] - last[0], q[1] - last[1]) < 1.6) rails.push(...last, ...q); else { if (last) ends.push(last); ends.push(q); }
      last = q;
    }
    if (last) ends.push(last);
    ends.forEach((a, i) => { for (const b of ends.slice(i + 1)) if (Math.hypot(a[0] - b[0], a[1] - b[1]) < gates) rails.push(...a, ...b); }); // the iron gates between two railings
  }

  /** How much a triangle faces up (1) or down (-1). */
  function upward(p, q) {
    const ax = p[q + 3] - p[q], ay = p[q + 4] - p[q + 1], az = p[q + 5] - p[q + 2], bx = p[q + 6] - p[q], by = p[q + 7] - p[q + 1], bz = p[q + 8] - p[q + 2];
    const X = ay * bz - az * by, Y = az * bx - ax * bz, Z = ax * by - ay * bx; return Y / (Math.hypot(X, Y, Z) || 1);
  }
  const offWall = (rings, x, z) => { let d = Infinity; for (const r of rings) d = Math.min(d, nearestOn(r, x, z).d, nearestOn([r[r.length - 2], r[r.length - 1], r[0], r[1]], x, z).d); return d; };
  /** What a building's drawn shape means to a walker. Worked out once per shape, where it stands today. */
  function cut(g, rings) {
    if (cuts.has(g)) return cuts.get(g);
    const p = g.attributes.position.array, all = [], out = [], low = [], lowOut = [], outer = [rings[0]]; let along = 0, round = 0;
    for (let i = 0, r = rings[0], j = r.length - 2; i < r.length; j = i, i += 2) round += Math.hypot(r[i] - r[j], r[i + 1] - r[j + 1]);
    const away = (x, z) => !insideFootprint(rings, x, z) && offWall(rings, x, z) > 0.15;
    for (let q = 0; q < p.length; q += 9) {
      const a = p[q + 1] > WAIST, b = p[q + 4] > WAIST, c = p[q + 7] > WAIST;
      if (a === b && b === c) {
        if (a || Math.max(p[q + 1], p[q + 4], p[q + 7]) < 0.04 || upward(p, q) < 0.7) continue;
        const t = p.slice(q, q + 9); low.push(...t); if (away(t[0], t[2]) || away(t[3], t[5]) || away(t[6], t[8])) lowOut.push(...t);
        continue;
      }
      const s = []; for (const [u, v] of [[0, 3], [3, 6], [6, 0]]) { const y0 = p[q + u + 1], y1 = p[q + v + 1]; if (y0 > WAIST !== y1 > WAIST) { const k = (WAIST - y0) / (y1 - y0); s.push(p[q + u] + (p[q + v] - p[q + u]) * k, p[q + u + 2] + (p[q + v + 2] - p[q + u + 2]) * k); } }
      const l = Math.hypot(s[2] - s[0], s[3] - s[1]); if (l < 0.02) continue;
      all.push(...s); if (offWall(outer, (s[0] + s[2]) / 2, (s[1] + s[3]) / 2) < 0.1) along += l;
      if (away(s[0], s[1]) || away(s[2], s[3])) out.push(...s);
    }
    const open = along < round * 0.33, c = { open, walls: open ? all : out, floors: open ? low : lowOut };
    cuts.set(g, c); return c;
  }

  /** Reads everything that stands now. Call it when the plan changed. */
  function build() {
    const segs = rails.slice(), tris = floors0.slice(); solids = pits.map((rings) => ({ rings, box: bounds(rings[0]) })); stands = [];
    const ring = (r) => { for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) segs.push(r[j], r[j + 1], r[i], r[i + 1]); };
    for (const { rings } of solids) rings.forEach(ring);
    for (const st of layer.all(!layer.planOn)) {
      const b = st.base, own = !st.block && b.geometry, c = own ? cut(b.geometry, b.rings) : { open: false, walls: [], floors: [] }, box = bounds(st.rings[0]);
      if (!c.open) { solids.push({ rings: st.rings, box }); st.rings.forEach(ring); }
      if (!own) continue;
      const rec = layer.planOn ? layer.record(st.id) : {}, moved = rec.x || rec.z || rec.r; stands.push({ id: st.id, box });
      for (const v of moved ? placeRing(b.frame, rec, c.walls) : c.walls) segs.push(v);
      if (!moved) for (const v of c.floors) tris.push(v);
      else for (let i = 0; i < c.floors.length; i += 3) { const [x, z] = placeRing(b.frame, rec, [c.floors[i], c.floors[i + 2]]); tris.push(x, c.floors[i + 1], z); }
    }
    // Which walls reach into each cell, a body's width included, so that one look into one cell is enough.
    S = Float32Array.from(segs); from = new Int32Array(nx * nz + 1);
    const n = S.length / 4, cells = (i, f) => {
      const o = i * 4, e = BODY + 0.05, a = Math.max(0, Math.floor((Math.min(S[o], S[o + 2]) - e - X0) / CELL)), b = Math.min(nx - 1, Math.floor((Math.max(S[o], S[o + 2]) + e - X0) / CELL)), c = Math.max(0, Math.floor((Math.min(S[o + 1], S[o + 3]) - e - Z0) / CELL)), d = Math.min(nz - 1, Math.floor((Math.max(S[o + 1], S[o + 3]) + e - Z0) / CELL));
      for (let z = c; z <= d; z++) for (let x = a; x <= b; x++) f(z * nx + x);
    };
    for (let i = 0; i < n; i++) cells(i, (k) => { from[k + 1]++; });
    for (let k = 0; k < nx * nz; k++) from[k + 1] += from[k];
    const at = from.slice(); list = new Int32Array(from[nx * nz]);
    for (let i = 0; i < n; i++) cells(i, (k) => { list[at[k]++] = i; });
    F = Float32Array.from(tris); floors = new Map();
    for (let q = 0; q < F.length; q += 9) for (let i = Math.floor(Math.min(F[q], F[q + 3], F[q + 6]) / PATCH); i <= Math.floor(Math.max(F[q], F[q + 3], F[q + 6]) / PATCH); i++) for (let j = Math.floor(Math.min(F[q + 2], F[q + 5], F[q + 8]) / PATCH); j <= Math.floor(Math.max(F[q + 2], F[q + 5], F[q + 8]) / PATCH); j++) { const k = i * 4096 + j, l = floors.get(k); if (l) l.push(q); else floors.set(k, [q]); }
  }

  // ---- Walls ----
  const Q = { x: 0, z: 0 }; // where the last question ended up
  /** The nearest wall closer than a body's width: its distance, and in Q the direction away from it. */
  function touch(x, z) {
    const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL); let best = BODY;
    if (i < 0 || j < 0 || i >= nx || j >= nz) return best;
    for (let c = from[j * nx + i], end = from[j * nx + i + 1]; c < end; c++) {
      const o = list[c] * 4, ax = S[o], az = S[o + 1], ux = S[o + 2] - ax, uz = S[o + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1e-9)));
      const dx = x - ax - ux * t, dz = z - az - uz * t, d = Math.hypot(dx, dz); if (d < best) { best = d; Q.x = d ? dx / d : 0; Q.z = d ? dz / d : 0; }
    }
    return best;
  }
  const clear = (x, z) => touch(x, z) >= BODY - 1e-3;
  /** Pushes a point out of the walls it touches, nearest first, and leaves it in Q. False when it doesn't fit anywhere near. */
  function settle(x, z) {
    for (let i = 0; i < 8; i++) {
      x = Math.max(X0 + 1, Math.min(X1 - 1, x)); z = Math.max(Z0 + 1, Math.min(Z1 - 1, z));
      const d = touch(x, z); if (d >= BODY - 1e-3) { Q.x = x; Q.z = z; return true; }
      if (d < 1e-6) return false;
      const k = BODY - d + 2e-4; x += Q.x * k; z += Q.z * k;
    }
    return false;
  }

  // ---- Ground ----
  /** Height of the triangle at q above a place, or null beside it. */
  function heightIn(q, x, z) {
    const ax = F[q], az = F[q + 2], bx = F[q + 3] - ax, bz = F[q + 5] - az, cx = F[q + 6] - ax, cz = F[q + 8] - az, k = bx * cz - bz * cx; if (Math.abs(k) < 1e-9) return null;
    const u = ((x - ax) * cz - (z - az) * cx) / k, v = ((z - az) * bx - (x - ax) * bz) / k;
    return u < -1e-3 || v < -1e-3 || u + v > 1.001 ? null : F[q + 1] + (F[q + 4] - F[q + 1]) * u + (F[q + 7] - F[q + 1]) * v;
  }
  let land = true; // was the last answer bare ground, not a bridge or a terrace?
  /** Height underfoot for feet that come from height `foot`. NaN when something low is in the way: a railing, a wall, too little headroom. */
  function height(x, z, foot = Infinity) {
    const g = groundAt(x, z); let top = g, over = Infinity; land = true;
    const l = floors.get(Math.floor(x / PATCH) * 4096 + Math.floor(z / PATCH));
    if (l) for (let i = 0; i < l.length; i++) { const y = heightIn(l[i], x, z); if (y === null) continue; if (y <= foot + STEP) { if (y > top) { top = y; land = false; } } else if (y < over) over = y; }
    return over - top < HEAD ? NaN : top;
  }
  /** The same, but steps higher than a stair are refused both ways, so wherever you got to you can get back from. Slopes of the bare ground are fine. */
  function tread(p, x, z) { const h = height(x, z, p.foot); return Math.abs(h - p.foot) > STEP && !(p.land && land) ? NaN : h; }

  function stride(p, dx, dz) {
    const l = Math.hypot(dx, dz) || 1;
    if (!settle(p.x + dx, p.z + dz) || Math.hypot(Q.x - p.x, Q.z - p.z) > BODY * 0.95) return false; // less than a body's width at a time: no wall can be jumped over
    const x = Q.x, z = Q.z; if (Number.isNaN(tread(p, x + (dx / l) * 0.3, z + (dz / l) * 0.3))) return false;
    const h = tread(p, x, z); if (Number.isNaN(h)) return false;
    p.x = x; p.z = z; p.foot = h; p.land = land; return true;
  }
  /** Walks from p by (dx, dz) as far as walls and ledges allow, sliding along them. p = { x, z, foot, land }. */
  function move(p, dx, dz) {
    const n = Math.ceil(Math.hypot(dx, dz) / STRIDE - 1e-6); if (n < 1) return p; dx /= n; dz /= n;
    for (let i = 0; i < n; i++) {
      if (stride(p, dx, dz)) continue;
      let ox = 0, oz = 0; for (let a = 0; a < 16; a++) { const c = Math.cos(a * 0.3927), s = Math.sin(a * 0.3927); if (Number.isNaN(tread(p, p.x + c * 0.45, p.z + s * 0.45))) { ox += c; oz += s; } } // where the ledge is
      const l = Math.hypot(ox, oz), k = l ? (dx * ox + dz * oz) / (l * l) : 0; if (k > 0) stride(p, dx - ox * k, dz - oz * k);
    }
    return p;
  }

  // ---- Free spots ----
  const within = (b, x, z, e = 0) => x > b.x0 - e && x < b.x1 + e && z > b.z0 - e && z < b.z1 + e;
  const inside = (x, z) => solids.some((s) => within(s.box, x, z) && insideFootprint(s.rings, x, z));
  /** Inside a drawn block that stands outside the footprints, like a stair wall? Looking up, its top would be seen from below. */
  function buried(x, z) {
    for (const s of stands) {
      if (!within(s.box, x, z, 15)) continue;
      const m = layer.standIn(s.id); if (!m) continue;
      const v = new THREE.Vector3(x, 0, z).applyMatrix4(m.matrixWorld.clone().invert()), p = m.geometry.attributes.position.array; let low = Infinity, up = false;
      for (let q = 0; q < p.length; q += 9) {
        const ax = p[q] - v.x, az = p[q + 2] - v.z, bx = p[q + 3] - v.x, bz = p[q + 5] - v.z, cx = p[q + 6] - v.x, cz = p[q + 8] - v.z, A = bx * cz - bz * cx, B = cx * az - cz * ax, C = ax * bz - az * bx, k = A + B + C;
        if (Math.abs(k) < 1e-9 || !((A >= 0 && B >= 0 && C >= 0) || (A <= 0 && B <= 0 && C <= 0))) continue;
        const y = (p[q + 1] * A + p[q + 4] * B + p[q + 7] * C) / k; if (y < WAIST || y > low + 0.01) continue;
        up = k < 0 || (up && y > low - 0.01); low = Math.min(low, y);
      }
      if (up) return true;
    }
    return false;
  }
  function free(x, z) {
    if (!(x > X0 + 0.9 && x < X1 - 0.9 && z > Z0 + 0.9 && z < Z1 - 0.9) || !clear(x, z) || inside(x, z)) return false;
    const foot = height(x, z), p = { foot, land }; for (let a = 0; a < 4; a++) if (Number.isNaN(tread(p, x + Math.cos(a * 1.5708) * 0.5, z + Math.sin(a * 1.5708) * 0.5))) return false; // not on top of a railing or on the edge of a bridge
    return !buried(x, z);
  }
  /** The free spot nearest to a place, as { x, z, foot, land }. */
  function nearest(x, z) {
    x = Math.max(X0 + 1, Math.min(X1 - 1, x)); z = Math.max(Z0 + 1, Math.min(Z1 - 1, z)); let got = free(x, z) ? [x, z] : null;
    for (let r = 0.4; r < 300 && !got; r += Math.max(0.4, r * 0.05)) for (let k = 0, n = Math.ceil((6.2832 * r) / Math.max(0.4, r * 0.08)); k < n; k++) { const X = x + Math.cos((k / n) * 6.2832) * r, Z = z + Math.sin((k / n) * 6.2832) * r; if (!free(X, Z)) continue; got = [X, Z]; break; }
    if (!got) return null;
    let a = 0, b = 1; if (got[0] !== x || got[1] !== z) for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (free(x + (got[0] - x) * m, z + (got[1] - z) * m)) b = m; else a = m; } // a little closer still
    const X = x + (got[0] - x) * b, Z = z + (got[1] - z) * b, foot = height(X, Z); return { x: X, z: Z, foot, land };
  }
  return { build, move, free, nearest, inside, clear, height, touch, get size() { return { walls: S.length / 4, floors: F.length / 9, solids: solids.length }; } };
}

// ---------- The mode itself ----------
const SPEED = 8, RUN = 2, AHEAD = 30, GLIDE = 1.2; // m/s: far quicker than a real walk, because campus is 3 km long; how far ahead the point that focus, haze and shadows go by lies; seconds
const clamp = THREE.MathUtils.clamp, ease = (k) => k * k * k * (k * (k * 6 - 15) + 10);

export function createWalk(world) {
  const { camera, controls, layer, view, pointer, box } = world, $ = (id) => document.getElementById(id);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = window.matchMedia('(pointer: coarse)');
  const footing = createFooting(world), me = { x: 0, z: 0, foot: 0, land: true };
  let on = false, armed = false, seen = null, glide = null, table = null; // table: the view to go back to
  let y = 0, yaw = 0, pitch = 0, yawTo = 0, pitchTo = 0, vx = 0, vz = 0, touched = coarse.matches;
  const ask = { turn: 0, fwd: 0, to: null }, stick = { x: 0, y: 0 }; // what a hand or the remote asked for since the last frame; the stick on touch screens
  const dir = new THREE.Vector3(), q0 = new THREE.Quaternion(), turned = new THREE.Euler(0, 0, 0, 'YXZ');

  // ---- What the page says ----
  const TABLE = $('help').textContent, LABEL = $('walk').dataset.label; let told = '';
  function show() {
    const b = $('walk'), walking = on && !glide?.back; b.classList.toggle('on', armed || walking); b.setAttribute('aria-pressed', String(armed || walking));
    b.dataset.label = walking ? 'Back to the table (Esc)' : armed ? 'Click where you want to stand (Esc cancels)' : LABEL;
    document.body.classList.toggle('choosing', armed); document.body.classList.toggle('walking', walking); $('walk-stick').hidden = !(walking && touched);
    const text = walking ? (touched ? 'Drag to look around · push the stick to walk, further to go faster · hold a building to move it · walk button: back to the table' : 'WASD or arrows walk · Shift faster · drag to look around · Q/E turn · click a building, hold it to move it · Esc back to the table')
      : armed ? 'Click a spot on the ground to stand there, or a building to stand in front of it · Esc cancels' : TABLE;
    $('help').textContent = text;
    if (!armed && !walking) { if (told && $('notice').textContent === told) world.notice(''); told = ''; } else if ($('help').hidden) world.notice(told = text); // the plan bar takes the place of the help line
  }

  // ---- Where to stand ----
  /** Reads the buildings again if they changed. */
  function refresh() { const s = [world.editor.model.state, layer.planOn]; if (seen && seen[0] === s[0] && seen[1] === s[1]) return false; seen = s; footing.build(); return true; }
  /** The ground under a spot on screen, on top of bridges and terraces. */
  function groundUnder(sx, sy, h = 0) { let p = null; for (let i = 0; i < 4; i++) { p = world.level(sx, sy, h); if (!p) return null; const g = footing.height(p.x, p.z); if (Math.abs(g - h) < 0.02) break; h = g; } return p; }
  const onStreet = (x, z) => { for (const s of world.streets.network().streets.values()) if (nearestOn(s.p, x, z).d < s.w / 2 + 0.5) return true; return false; };
  /** A spot in front of a building, and which way to look from there. hit: where it was clicked, or null for the side that faces the camera. */
  function before(mesh, hit) {
    const id = mesh.userData.id, st = layer.now(id, layer.planOn ? undefined : null); if (!st) return null;
    const far = clamp(st.h * 1.1 + 4, 10, 38), sides = [];
    if (hit?.face && Math.abs(hit.face.normal.y) < 0.4) { // a wall: straight out from where it was clicked
      const n = dir.copy(hit.face.normal).transformDirection(mesh.matrixWorld), { x, z } = hit.point; let best = 4;
      for (const r of st.rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const e = nearestOn([r[j], r[j + 1], r[i], r[i + 1]], x, z); if (e.d >= best) continue;
        let nx = -Math.sin(e.a * RAD), nz = Math.cos(e.a * RAD); if (nx * n.x + nz * n.z < 0) { nx = -nx; nz = -nz; }
        if (nx * n.x + nz * n.z > 0.7 && !insideFootprint(st.rings, e.x + nx * 0.3, e.z + nz * 0.3)) { best = e.d; sides[0] = [e.x, e.z, nx, nz]; }
      }
    }
    // The roof, or a wall with no room before it: the four sides, the one that faces the camera first.
    const b = st.base, r = (layer.planOn && layer.record(id)) || {}, f = b.frame, cx = f.x + (r.x ?? 0), cz = f.z + (r.z ?? 0), a = (f.a + (r.r ?? 0)) * RAD, four = [];
    for (let k = 0; k < 4; k++) { const ux = Math.cos(a + k * Math.PI / 2), uz = Math.sin(a + k * Math.PI / 2), half = (k % 2 ? f.d * (r.d ?? 1) : f.w * (r.w ?? 1)) / 2; four.push([cx + ux * half, cz + uz * half, ux, uz, ux * (camera.position.x - cx) + uz * (camera.position.z - cz) - half]); }
    sides.push(...four.sort((p, q) => q[4] - p[4]));
    // Far enough away to see the roof line, on the near side of anything else, and off the street if there is a choice.
    let got = null;
    for (const [wx, wz, nx, nz] of sides) {
      const spots = []; for (let d = 1; d <= far; d += 0.5) { const x = wx + nx * d, z = wz + nz * d; if (footing.free(x, z)) spots.push([x, z, d]); else if (footing.inside(x, z) && (spots.length || d > 4)) break; }
      const s = spots.findLast((q) => q[2] > far * 0.45 && !onStreet(q[0], q[1])) ?? spots.at(-1); if (s && (!got || s[2] > got.d)) got = { x: s[0], z: s[1], d: s[2], wx, wz }; if (got?.d > 7) break;
    }
    got ??= { x: cx, z: cz, d: 9, wx: cx, wz: cz }; const p = footing.nearest(got.x, got.z);
    return p && { ...p, yaw: Math.atan2(p.x - got.wx, p.z - got.wz), pitch: clamp(Math.atan2(st.h * 0.42 - EYE, got.d), -0.05, 0.45) };
  }

  // ---- Going there and back ----
  const heading = () => { camera.getWorldDirection(dir); return Math.atan2(-dir.x, -dir.z); };
  const walkFov = () => { const wide = 2 * Math.atan(Math.tan(0.42) / camera.aspect) / RAD; return clamp(wide, 55, 78); }; // eyes see more than a camera over a table does; upright phones need more height for the same width
  function go(p) {
    if (!on) { // standstill first: what is left of a turn of the table would come back later
      const d = controls.enableDamping; controls.enableDamping = false; controls.update(); controls.enableDamping = d;
      table = { pos: camera.position.clone(), target: controls.target.clone(), fov: camera.fov };
    }
    world.stopFlight(); on = true; armed = false; Object.assign(me, { x: p.x, z: p.z, foot: p.foot, land: p.land }); y = p.foot; vx = vz = 0; yaw = yawTo = p.yaw; pitch = pitchTo = p.pitch;
    controls.enabled = false; pointer.look = look; view.walk = remote; start(false); show();
  }
  function start(back) {
    const to = back ? table.pos : dir.set(me.x, y + EYE, me.z), far = camera.position.distanceTo(to);
    glide = { back, t: 0, pos: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov, reach: camera.position.distanceTo(controls.target), lift: !back && camera.position.y < 8 ? Math.min(140, far * 0.35) : 0 }; // from one spot on the ground to another: over the roofs
    if (calm) tick(9); world.wake();
  }
  function stop() {
    if (!on) { if (armed) arm(false); return; }
    if (glide?.back) { leave(); return; } // pressed again on the way: be there at once
    if (pointer.busy) pointer.cancel();
    start(true); if (on) show();
  }
  /** The table view exactly as it was left. */
  function leave() {
    on = false; glide = null; camera.position.copy(table.pos); controls.target.copy(table.target); camera.fov = table.fov; camera.updateProjectionMatrix(); camera.lookAt(table.target);
    pointer.look = null; view.walk = null; controls.enabled = true; pressed.held.clear(); stick.x = stick.y = 0; ask.to = null; ask.turn = ask.fwd = 0; controls.update(); show(); world.wake();
  }
  /** Has the shaders made for everything that is only drawn from close by. Made on the way down instead, each one stops the picture for up to a second. */
  let warm = !world.renderer;
  function warmUp() {
    if (warm) return; warm = true;
    const r = world.renderer, was = r.getRenderTarget(), t = new THREE.WebGLRenderTarget(1, 1); // the look draws into a target, and shaders for the screen itself differ
    r.setRenderTarget(t); r.compile(world.scene, camera); r.setRenderTarget(was); t.dispose();
  }
  function arm(yes = true) {
    if (yes && world.overlayOn()) { world.notice('Walking works in the model. Switch off the photo or scan view first.'); return; }
    armed = yes && !on; if (armed) { world.editor.arm(null); setTimeout(() => { refresh(); warmUp(); }); } show(); // both take a moment: do it before the click
  }
  /** Uses the click when a spot is being chosen. */
  function click(sx, sy) {
    if (!armed || world.editor.armed) return false;
    if (world.overlayOn()) { arm(false); return false; }
    refresh(); const hit = world.pickAt(sx, sy); let p = hit && before(hit.object, hit);
    if (!p && !hit) { const g = groundUnder(sx, sy); p = g && g.x > box[0] && g.x < box[2] && g.z > box[1] && g.z < box[3] ? footing.nearest(g.x, g.z) : null; if (p) { p.yaw = heading(); p.pitch = 0; } }
    if (p) go(p); else world.notice('That spot is off the map. Click somewhere on campus.');
    return true;
  }
  /** Goes and stands in front of a building, from wherever you are now (search uses this while walking). */
  function visit(mesh) { refresh(); const p = before(mesh, null); if (p) go(p); return !!p; }

  /** Stands on the nearest free spot to a point on the map, looking the way the camera looks. */
  function visitAt(x, z) { refresh(); const p = footing.nearest(x, z); if (p) go({ ...p, yaw: heading(), pitch: 0 }); return !!p; }

  // ---- Looking and walking ----
  const nod = (v) => clamp(v, -1.2, 1.3);
  function look(dx, dy) { const k = (camera.fov * RAD) / window.innerHeight; yawTo -= dx * k; pitchTo = nod(pitchTo - dy * k); } // mouse and touch: you turn the way you drag
  /** What hands and the remote do while walking; the same names as `view` in main.js, so remotes.js only has to pick one. */
  const remote = {
    pan(dx, dy) { look(-dx * window.innerWidth, -dy * window.innerHeight); }, // a hand takes hold of the view: it goes along with the hand
    push(px, py, dt) { yawTo -= px * 1.3 * dt; pitchTo = nod(pitchTo - py * 0.7 * dt); },
    orbit(across, down) { yawTo += across * 0.6; pitchTo = nod(pitchTo + down * 0.6); },
    zoom() {}, home: stop,
    /** Towards the ground under the pointer, for as long as it is held there. */
    toward(sx, sy) { ask.to = [sx, sy]; },
    pad(across, ahead) { ask.turn = across; ask.fwd = ahead; },
  };
  function place(fov) {
    camera.position.set(me.x, y + EYE, me.z); camera.quaternion.setFromEuler(turned.set(pitch, yaw, 0)); if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
    controls.target.copy(camera.position).addScaledVector(dir.set(0, 0, -1).applyQuaternion(camera.quaternion), AHEAD);
  }
  function stepGlide(dt) {
    glide.t = Math.min(1, glide.t + dt / GLIDE); const g = glide, k = ease(g.t), fov = g.back ? table.fov : walkFov(); yaw = yawTo; pitch = pitchTo; y = me.foot;
    if (g.t >= 1) { if (g.back) { leave(); return; } glide = null; place(fov); return; }
    if (g.back) { dir.copy(camera.position); camera.position.copy(table.pos); camera.lookAt(table.target); q0.copy(camera.quaternion); dir.copy(table.pos); } else { q0.setFromEuler(turned.set(pitch, yaw, 0)); dir.set(me.x, y + EYE, me.z); }
    const up = g.back ? ease(Math.min(1, g.t * 1.35)) : k; // on the way back height comes first, so that it doesn't lead through the houses
    camera.position.set(g.pos.x + (dir.x - g.pos.x) * k, g.pos.y + (dir.y - g.pos.y) * up + g.lift * Math.sin(Math.PI * k), g.pos.z + (dir.z - g.pos.z) * k);
    const reach = g.reach + ((g.back ? table.pos.distanceTo(table.target) : AHEAD) - g.reach) * k;
    camera.quaternion.copy(g.q).slerp(q0, k); camera.fov = g.fov + (fov - g.fov) * k; camera.updateProjectionMatrix();
    controls.target.copy(camera.position).addScaledVector(dir.set(0, 0, -1).applyQuaternion(camera.quaternion), reach);
  }
  function tick(dt) {
    if (!on) return;
    world.stopFlight();
    if (world.overlayOn()) { leave(); return; } // the photo and scan views have their own ground
    if (glide) { stepGlide(dt); return; }
    const h = pressed.held, has = (k) => (h.has(k) ? 1 : 0), s = Math.sin(yaw), c = Math.cos(yaw), push = Math.hypot(stick.x, stick.y);
    let f = has('fwd') - has('back') + ask.fwd, r = has('right') - has('left'); const l = Math.max(1, Math.hypot(f, r)), pace = (SPEED * (pressed.shift ? RUN : 1)) / l; f *= pace; r *= pace;
    if (push > 0.1) { f -= stick.y * push * SPEED * 2; r += stick.x * push * SPEED * 2; } // half way out is a stroll, all the way a run
    let wx = -s * f + c * r, wz = -c * f - s * r; // m/s asked for: ahead is (-sin yaw, -cos yaw)
    if (ask.to) {
      const p = world.level(...ask.to, me.foot), dx = p ? p.x - me.x : -s, dz = p ? p.z - me.z : -c, d = Math.hypot(dx, dz); // the sky: straight ahead
      if (d > 0.9 || !p) { const v = p ? Math.min(SPEED * 1.5, (d - 0.6) * 1.5) : SPEED; wx += (dx / d) * v; wz += (dz / d) * v; }
    }
    yawTo += (has('turnL') - has('turnR') - ask.turn) * 1.5 * dt; ask.to = null; ask.turn = ask.fwd = 0;
    const soft = 1 - Math.exp(-dt * 11), eye = 1 - Math.exp(-dt * 22); vx += (wx - vx) * soft; vz += (wz - vz) * soft; if (!wx && !wz && Math.hypot(vx, vz) < 0.03) vx = vz = 0;
    if (vx || vz) { const x = me.x, z = me.z; footing.move(me, vx * dt, vz * dt); if (dt > 0) { const k = Math.min(1, dt * 12); vx += ((me.x - x) / dt - vx) * k; vz += ((me.z - z) / dt - vz) * k; } } // a wall takes the speed away too
    yaw = Math.abs(yawTo - yaw) < 1e-5 ? yawTo : yaw + (yawTo - yaw) * eye; pitch = Math.abs(pitchTo - pitch) < 1e-5 ? pitchTo : pitch + (pitchTo - pitch) * eye;
    y = Math.abs(me.foot - y) < 1e-3 ? me.foot : y + (me.foot - y) * (1 - Math.exp(-dt * 8)); // stairs feel like a ramp
    place(walkFov());
  }
  /** The plan changed, or Today/Plan was switched: a building may now stand where you are. */
  function sync() {
    if (!on) return;
    if (!refresh()) return;
    if (footing.clear(me.x, me.z) && !footing.inside(me.x, me.z)) { me.foot = footing.height(me.x, me.z, me.foot); me.land = me.foot === world.groundAt(me.x, me.z); if (Number.isNaN(me.foot)) me.foot = footing.height(me.x, me.z); return; }
    const p = footing.nearest(me.x, me.z); if (!p) { stop(); return; }
    Object.assign(me, p); y = p.foot; vx = vz = 0; if (!glide) { place(walkFov()); world.notice('A building now stands where you were, so you stepped aside.'); } world.wake();
  }

  // ---- Keys and the stick ----
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !(on || armed)) return;
    if (pointer.dragging || world.editor.armed || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? '') || document.querySelector('[data-pop].open, #practice-box')) return; // Esc closes those first
    stop();
  }, true);
  world.dom.addEventListener('contextmenu', (e) => { if (on) e.preventDefault(); });
  window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !touched) { touched = true; show(); } }, true); // laptops with a touch screen
  const pad = $('walk-stick'), knob = pad.firstElementChild; let held = null;
  const lean = (e) => { const r = pad.getBoundingClientRect(), R = r.width / 2, x = (e.clientX - r.left - R) / (R * 0.8), z = (e.clientY - r.top - R) / (R * 0.8), l = Math.max(1, Math.hypot(x, z)); stick.x = x / l; stick.y = z / l; knob.style.transform = `translate(${stick.x * R * 0.6}px, ${stick.y * R * 0.6}px)`; };
  const letGo = (e) => { if (e.pointerId !== held) return; held = null; stick.x = stick.y = 0; knob.style.transform = ''; };
  pad.addEventListener('pointerdown', (e) => { if (held !== null) return; held = e.pointerId; pad.setPointerCapture(held); lean(e); e.preventDefault(); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === held) lean(e); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, letGo);

  return {
    get on() { return on; }, get armed() { return armed; }, arm, click, stop, tick, sync, visit, visitAt, footing, me,
    /** The near plane that suits the height above ground: close things matter down here, crisp depth on the way. */
    get near() { return glide ? clamp((camera.position.y - EYE) * 0.05, 0.25, 5) : 0.25; },
    get pose() { return { x: me.x, z: me.z, foot: me.foot, yaw: yawTo, pitch: pitchTo, gliding: !!glide }; },
  };
}
