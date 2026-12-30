// The shapes of streets and intersections, worked out from centre lines and widths. Own code, following the method the
// A/B Street project documents: widen every line, trim the streets back where neighbours run into each other, and let
// what is left between the cut ends be the intersection, with rounded corners. No three.js, so tools/check_streets.mjs
// can test it without a browser. Points lie on the ground: x = east, z = south, in meters.

import { RAD, nearestOn, lineLength, inside } from './geom.js';

export const LANES = { l: 'Car lane', t: 'Turning lane', u: 'Bus lane', b: 'Bike lane', p: 'Parking', m: 'Median', h: 'Unmarked edge', s: 'Sidewalk', g: 'Planting strip' };
export const USUAL = { l: 3.2, t: 3.2, u: 3.4, b: 1.8, p: 2.2, m: 2, h: 1, s: 2, g: 1.5 }; // width a new strip starts with (m)
export const KERB = 0.55;
export const RADIUS = 6; // corner radius where nobody measured one: the median of the 55 measured junctions
const NEW = [['s', 2], ['l', 3.05, -1], ['l', 3.05, 1], ['s', 2]]; // a new street: two 10 ft lanes and two sidewalks

/** From kerb to kerb: without sidewalks and planting outside the outermost driving, bike or parking strip. */
export const isWalk = (s) => s[0] === 's' || s[0] === 'g';
export function kerbSpan(x) {
  let i = 0, j = x.length; while (i < j && isWalk(x[i])) i++; while (j > i && isWalk(x[j - 1])) j--;
  const sum = (a) => a.reduce((t, s) => t + s[1], 0), left = sum(x.slice(0, i)), right = sum(x.slice(j));
  return { w: sum(x.slice(i, j)), left, right, all: sum(x), i, j };
}

/** Today's network plus the plan's changes: { nodes: Map, streets: Map }. */
export function network(data, plan = { n: {}, s: {} }) {
  const nodes = new Map(), streets = new Map();
  for (const n of data.nodes) { const r = plan.n[n.id]; nodes.set(n.id, r ? { ...n, x: r.px ?? n.x, z: r.pz ?? n.z, r: r.c ?? n.r, c: r.ctl === 'none' ? '' : r.ctl ?? n.c, zebra: r.zebra, was: n, changed: true } : n); }
  for (const [id, r] of Object.entries(plan.n)) if (id[0] === '+' && r.px !== undefined) nodes.set(id, { id, x: r.px, z: r.pz, r: r.c, c: r.ctl === 'none' ? '' : r.ctl ?? '', zebra: r.zebra, changed: true, fresh: true });
  const base = new Map(data.streets.map((s) => [s.id, s]));
  const add = (id, from, r) => {
    const s = { ...(from ?? { n: '', k: 'residential', ws: 'plan', xs: 'plan', x: NEW }), id };
    if (r) { s.a = r.from ?? s.a; s.b = r.to ?? s.b; if (r.name !== undefined) s.n = r.name; if (r.x) { s.x = r.x; s.redrawn = true; } s.changed = true; s.fresh = !data.streets.includes(from) || id[0] === '+'; }
    const a = nodes.get(s.a), b = nodes.get(s.b);
    if (!a || !b || s.a === s.b) return;
    const line = r?.line ?? (id[0] === '+' ? null : s.p), still = !r?.mid && !a.changed && !b.changed;
    if (line && still && !r?.line) s.p = line; else s.p = warp(line ?? [a.x, a.z, b.x, b.z], a, b, r?.mid);
    if (r?.line) { s.zm = undefined; if (from && s.a !== from.a) s.za = s.sa = undefined; if (from && s.b !== from.b) s.zb = s.sb = undefined; } // one half of a street that was cut in two
    s.moved = !still; s.w = kerbSpan(s.x).w; s.len = lineLength(s.p); streets.set(id, s);
  };
  for (const s of data.streets) { const r = plan.s[s.id]; if (!r?.gone) add(s.id, s, r); }
  for (const [id, r] of Object.entries(plan.s)) if (id[0] === '+' && !r.gone) add(id, base.get(r.copy) ?? null, r);
  return { nodes, streets };
}

/** A line whose ends were moved to a and b and whose middle is pushed by `mid`. In between it gives way smoothly. */
export function warp(line, a, b, mid) {
  let p = line;
  if (mid) { p = [line[0], line[1]]; for (let i = 0; i + 3 < line.length; i += 2) { const l = Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]), n = Math.max(1, Math.ceil(l / 6)); for (let k = 1; k <= n; k++) p.push(line[i] + ((line[i + 2] - line[i]) * k) / n, line[i + 1] + ((line[i + 3] - line[i + 1]) * k) / n); } }
  const L = lineLength(p) || 1, ax = a.x - p[0], az = a.z - p[1], bx = b.x - p.at(-2), bz = b.z - p.at(-1), out = []; let s = 0;
  for (let i = 0; i < p.length; i += 2) {
    if (i) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    const t = s / L, m = 4 * t * (1 - t); out.push(p[i] + ax * (1 - t) + bx * t + (mid ? mid[0] * m : 0), p[i + 1] + az * (1 - t) + bz * t + (mid ? mid[1] * m : 0));
  }
  return out;
}

/** The point at distance d along a line, with its direction: [x, z, dx, dz]. */
export function along(line, d) {
  let s = 0;
  for (let i = 0; i + 3 < line.length; i += 2) {
    const ux = line[i + 2] - line[i], uz = line[i + 3] - line[i + 1], l = Math.hypot(ux, uz);
    if (l > 1e-6 && (s + l >= d || i + 5 > line.length)) { const k = Math.max(0, Math.min(1, (d - s) / l)); return [line[i] + ux * k, line[i + 1] + uz * k, ux / l, uz / l]; }
    s += l;
  }
  return [line[0], line[1], 1, 0];
}
/** Part of a line, as points with their (mitred) sideways direction: [[x, z, nx, nz, distance], ...]. n points right of the way a to b. */
export function slice(line, d0, d1) {
  const out = [], put = (d) => { const q = along(line, d); out.push([q[0], q[1], -q[3], q[2], d]); };
  put(d0); let s = 0;
  for (let i = 2; i + 3 < line.length; i += 2) {
    const ux = line[i] - line[i - 2], uz = line[i + 1] - line[i - 1], l = Math.hypot(ux, uz), vx = line[i + 2] - line[i], vz = line[i + 3] - line[i + 1], m = Math.hypot(vx, vz); s += l;
    if (s <= d0 + 0.05 || s >= d1 - 0.05 || l < 1e-6 || m < 1e-6) continue;
    let nx = -uz / l - vz / m, nz = ux / l + vx / m; const k = 2 / Math.max(1.2, nx * nx + nz * nz); out.push([line[i], line[i + 1], nx * k, nz * k, s]);
  }
  put(d1); return out;
}

/** Which streets reach which junction. */
export function arms(net) {
  const at = new Map();
  for (const s of net.streets.values()) for (const [end, id] of [['a', s.a], ['b', s.b]]) { if (!at.has(id)) at.set(id, []); at.get(id).push({ s, end }); }
  return at;
}

/** One junction's streets sorted by direction, each with how far it is cut back. */
export function cuts(node, list) {
  const A = list.map(({ s, end }) => {
    const q = along(s.p, end === 'a' ? Math.min(12, s.len) : Math.max(0, s.len - 12)), dx = q[0] - node.x, dz = q[1] - node.z, l = Math.hypot(dx, dz) || 1;
    return { s, end, dx: dx / l, dz: dz / l, a: Math.atan2(dz, dx), h: s.w / 2, cut: 0 };
  }).sort((p, q) => p.a - q.a);
  if (A.length < 2) return A;
  const R = node.r ?? RADIUS;
  A.forEach((p, i) => {
    const q = A[(i + 1) % A.length]; let g = q.a - p.a; if (g <= 0) g += 2 * Math.PI; if (A.length === 2 && i === 1 && g > Math.PI) return;
    if (g > Math.PI * 0.97) { p.cut = Math.max(p.cut, 0.5); q.cut = Math.max(q.cut, 0.5); return; }
    // The right side of p meets the left side of q: how far along each is that corner?
    const s = Math.sin(g), c = Math.cos(g), round = Math.min(R, 40) / Math.tan(g / 2);
    p.cut = Math.max(p.cut, (q.h + p.h * c) / s + round); q.cut = Math.max(q.cut, (p.h + q.h * c) / s + round);
  });
  for (const p of A) p.cut = Math.min(Math.max(p.cut, 0.3), 45);
  return A;
}

/** Everything needed to draw: cut lines for each street, an outline for each junction. Only what is in `only` is worked out, if given. */
export function shapes(net, only = null) {
  const at = arms(net), cut = new Map(), streets = new Map(), nodes = new Map();
  const cutAt = (id) => { if (!cut.has(id)) cut.set(id, cuts(net.nodes.get(id), at.get(id) ?? [])); return cut.get(id); };
  const range = (s) => {
    let a = cutAt(s.a).find((q) => q.s === s && q.end === 'a').cut, b = cutAt(s.b).find((q) => q.s === s && q.end === 'b').cut; const most = s.len * 0.92;
    if (a + b > most) { const k = most / (a + b); a *= k; b *= k; } return [a, s.len - b];
  };
  for (const s of net.streets.values()) if (!only || only.streets.has(s.id)) { const [d0, d1] = range(s); streets.set(s.id, { s, d0, d1, line: slice(s.p, d0, d1) }); }
  for (const [id, list] of at) if (list.length > 1 && (!only || only.nodes.has(id))) {
    const node = net.nodes.get(id), ends = cutAt(id).map((q) => {
      const [d0, d1] = range(q.s), c = along(q.s.p, q.end === 'a' ? d0 : d1), k = q.end === 'a' ? 1 : -1; // direction away from the junction
      return { ...q, x: c[0], z: c[1], ux: c[2] * k, uz: c[3] * k };
    });
    const corners = []; nodes.set(id, { node, ends, ring: outline(node, ends, 0, corners), kerb: outline(node, ends, KERB), corners });
  }
  return { streets, nodes };
}

/** The junction's edge, clockwise on the map: across every cut end, and around every corner. `corners` gets the corners alone, as points with the direction away from the street. */
function outline(node, ends, grow, corners) {
  const out = [], from = [], n = ends.length, side = (e, k) => [e.x - e.uz * (e.h + grow) * k, e.z + e.ux * (e.h + grow) * k];
  ends.forEach((p, i) => {
    const q = ends[(i + 1) % n], A = side(p, 1), B = side(q, -1); out.push(...side(p, -1), ...A); from.push(out.length - 2);
    // Lines from both corners toward the junction: where they meet is the sharp corner that gets rounded.
    const k = p.ux * q.uz - p.uz * q.ux; if (Math.abs(k) < 0.05) return;
    const s = ((B[0] - A[0]) * q.uz - (B[1] - A[1]) * q.ux) / -k, t = ((B[0] - A[0]) * p.uz - (B[1] - A[1]) * p.ux) / -k;
    if (s < 0.05 || t < 0.05 || s > 90 || t > 90 || k < 0) return;
    const X = A[0] - p.ux * s, Z = A[1] - p.uz * s, g = Math.atan2(k, p.ux * q.ux + p.uz * q.uz), want = Math.max(0.2, (node.r ?? RADIUS) - grow), d = Math.min(s, t, want / Math.tan(g / 2)), r = d * Math.tan(g / 2);
    const x0 = X + p.ux * d, z0 = Z + p.uz * d, cx = x0 - p.uz * r, cz = z0 + p.ux * r, x1 = X + q.ux * d, z1 = Z + q.uz * d, a0 = Math.atan2(z0 - cz, x0 - cx); let turn = Math.atan2(z1 - cz, x1 - cx) - a0;
    if (turn > Math.PI) turn -= 2 * Math.PI; if (turn < -Math.PI) turn += 2 * Math.PI;
    const steps = Math.max(2, Math.ceil(Math.abs(turn) / 0.26)); for (let j = 0; j <= steps; j++) out.push(cx + Math.cos(a0 + (turn * j) / steps) * r, cz + Math.sin(a0 + (turn * j) / steps) * r);
  });
  const ring = clean(out); if (!simple(ring)) return hull(out);
  if (corners) ends.forEach((p, i) => {
    const q = ends[(i + 1) % n], r = clean([...out.slice(from[i], i + 1 < n ? from[i + 1] - 2 : out.length), ...side(q, -1)]), m = r.length / 2; if (m < 2) return;
    const dir = (j) => { const x = r[j * 2 + 2] - r[j * 2], z = r[j * 2 + 3] - r[j * 2 + 1], l = Math.hypot(x, z) || 1; return [z / l, -x / l]; };
    corners.push(Array.from({ length: m }, (_, j) => { // away from the street; at the ends square to the street it joins
      if (!j || j === m - 1) return [r[j * 2], r[j * 2 + 1], ...(j ? [q.uz, -q.ux] : [-p.uz, p.ux])];
      const a = dir(j - 1), b = dir(j), k = 2 / Math.max(1.2, (a[0] + b[0]) ** 2 + (a[1] + b[1]) ** 2); return [r[j * 2], r[j * 2 + 1], (a[0] + b[0]) * k, (a[1] + b[1]) * k];
    }));
  });
  return ring;
}
function clean(r) { const out = []; for (let i = 0; i < r.length; i += 2) if (!out.length || Math.hypot(r[i] - out.at(-2), r[i + 1] - out.at(-1)) > 0.02) out.push(r[i], r[i + 1]); while (out.length > 6 && Math.hypot(out[0] - out.at(-2), out[1] - out.at(-1)) < 0.02) out.length -= 2; return out; }
/** True when the edge never crosses itself. */
export function simple(r) {
  const n = r.length / 2, P = (i) => [r[(i % n) * 2], r[(i % n) * 2 + 1]], side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue; const a = P(i), b = P(i + 1), c = P(j), d = P(j + 1);
    if (side(a, b, c) * side(a, b, d) < -1e-9 && side(c, d, a) * side(c, d, b) < -1e-9) return false;
  }
  return n > 2;
}
function hull(r) {
  const P = []; for (let i = 0; i < r.length; i += 2) P.push([r[i], r[i + 1]]); P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (pts) => { const h = []; for (const p of pts) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(P), ...half(P.reverse())].flat();
}

/** The street's own edge as a ring, `wide` meters to each side of the middle (or everything it covers). */
export function streetRing(piece, left, right = left) {
  const l = [], r = []; for (const [x, z, nx, nz] of piece.line) { r.push([x + nx * right, z + nz * right]); l.push([x - nx * left, z - nz * left]); }
  return [...l, ...r.reverse()].flat();
}
export const coverOf = (piece) => { const k = kerbSpan(piece.s.x); return streetRing(piece, k.w / 2 + k.left + KERB, k.w / 2 + k.right + KERB); };

/** What lies under a point: { node } or { street }, junctions first. `slack` widens everything a little, for hands. */
export function under(net, shape, x, z, slack = 0) {
  for (const [id, n] of shape.nodes) if (Math.abs(n.node.x - x) < 70 && Math.abs(n.node.z - z) < 70 && inside(n.ring, x, z)) return { node: id };
  let best = null;
  for (const [id, p] of shape.streets) { const k = kerbSpan(p.s.x), n = nearestOn(p.s.p, x, z), d = n.d - Math.max(k.w / 2 + Math.max(k.left, k.right), 3); if (d < slack && (!best || d < best.d)) best = { street: id, d }; }
  return best && { street: best.street };
}

/** The widest gap between a junction's streets: where a new one has the most room, as a direction in radians. */
export function gapAt(net, id) {
  const n = net.nodes.get(id), A = cuts(n, arms(net).get(id) ?? []).map((q) => q.a); if (!A.length) return 0;
  let best = 0, a = 0; A.forEach((p, i) => { let g = A[(i + 1) % A.length] - p; if (g <= 0) g += 2 * Math.PI; if (g > best + 0.01) { best = g; a = p + g / 2; } }); return a;
}
export const compassOf = (dx, dz) => ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'][(Math.round(Math.atan2(dz, dx) / (45 * RAD)) + 8) % 8];
