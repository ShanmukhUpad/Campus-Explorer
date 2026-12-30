// Where bus lines run: data/buses.json (tools/bake_buses.py) laid onto the streets as they are drawn now, so a line follows a
// street that was moved or bent, and shows as missing where a street was removed. No three.js, so tools/check_buses.mjs
// can test it without a browser. Points lie on the ground: x = east, z = south, in meters.
//
// Lines run side by side, and how wide they are depends on how far away you look from (buses.js). So a point of a line is
// kept as a place on the street plus how many line widths beside it the line runs: x + width * ox, z + width * oz.

import { along, slice, KERB } from './streetgeo.js';
import { nearestOn, lineLength } from './geom.js';

export const ROW = 8; // numbers per point: x, z, ox, oz, nx, nz (sideways, one line wide), widest a line may get here (m), distance so far (m)
const BUNDLE = 22; // all lines of a street together never get wider than this (m), or they would run into the houses

/** How far along a line the nearest place to a point is, from 0 to 1. */
function shareOf(line, x, z) { const q = nearestOn(line, x, z); let d = Math.hypot(q.x - line[q.seg * 2], q.z - line[q.seg * 2 + 1]); for (let i = 0; i < q.seg; i++) d += Math.hypot(line[i * 2 + 2] - line[i * 2], line[i * 2 + 3] - line[i * 2 + 1]); return d / (lineLength(line) || 1); }

/** Today's streets as they stand in the plan: street id -> [{ id, a, b }], the pieces that are left of it and which share of it each one is. */
export function carriers(base, net, copies) {
  const out = net.streets.has(base.id) ? [{ id: base.id, a: 0, b: 1 }] : [];
  for (const [id, line] of copies.get(base.id) ?? []) if (net.streets.has(id)) { const a = shareOf(base.p, line[0], line[1]), b = shareOf(base.p, line.at(-2), line.at(-1)); if (b - a > 0.01) out.push({ id, a: a < 0.01 ? 0 : a, b: b > 0.99 ? 1 : b }); }
  return out.sort((p, q) => p.a - q.a);
}
/** The plan's streets that are parts of a real one that was cut in two: real street id -> [[new id, the line it was cut from], ...]. */
export function copiesIn(records = {}) { const out = new Map(); for (const [id, r] of Object.entries(records)) if (r.copy && r.line && !r.gone) { if (!out.has(r.copy)) out.set(r.copy, []); out.get(r.copy).push([id, r.line]); } return out; }

/** Which lines use a street of the plan (or of today): [[line, runs], ...] from left to right. */
export function linesOn(data, base, records, id) {
  const r = records?.[id], k = data.streets[id] ? id : r?.copy, list = data.streets[k]; if (!list) return [];
  if (k === id || !r.line || !base.get(k)) return list; const a = shareOf(base.get(k).p, r.line[0], r.line[1]), b = shareOf(base.get(k).p, r.line.at(-2), r.line.at(-1));
  return list.filter(([, , t0 = 0, t1 = 1]) => Math.min(t1, b) - Math.max(t0, a) > 0.03);
}

const beside = new WeakMap(); // worked out once: today's streets and the mapped stops never change
/** The street each stop stands beside today, and where on it. */
function besideOf(data, today) {
  if (!beside.has(today)) beside.set(today, data.stops.map(([, x, z]) => { let best = null; for (const s of today.streets.values()) { const q = nearestOn(s.p, x, z); if (q.d < 22 && (!best || q.d < best.q.d)) best = { s, q }; } return best && { ...best, t: shareOf(best.s.p, x, z) }; }));
  return beside.get(today);
}

/**
 * Everything to draw: { ribbons: [{ line, runs, street (id now), base (id today), road (index), gone, joint, pts }], stops: [{ i, x, z, dx, dz, gone, base }] }.
 * `today` and `was` are today's network and its shapes, `net` and `now` the ones on screen, records the plan's street records.
 */
export function layBuses(data, today, was, net, now, records) {
  const copies = copiesIn(records), ribbons = [], stands = new Map(), used = new Set(); // which ends have a joint: they are drawn right up to the junction's edge
  for (const [a, i, b, j] of data.links) { used.add(`${a} ${i}`); used.add(`${b} ${j}`); }
  const capOf = (k) => Math.min(data.room?.[k] ?? 99, BUNDLE / (data.streets[k] ?? data.roads[k].l).length), midway = (n, slot) => slot - (n - 1) / 2;
  const add = (o, line, off, cap) => {
    if (line.length < 2) return; const pts = []; let d = 0;
    line.forEach(([x, z, nx, nz], i) => { if (i) d += Math.hypot(x - line[i - 1][0], z - line[i - 1][1]); pts.push(x, z, nx * off, nz * off, nx, nz, cap, d); }); ribbons.push({ ...o, pts });
  };

  // ---- Along streets ----
  for (const [k, list] of Object.entries(data.streets)) {
    const base = today.streets.get(k); if (!base) continue; const parts = carriers(base, net, copies); let from = 0; const holes = [];
    for (const p of [...parts, { a: 1, b: 1 }]) { if (p.a - from > 0.02) holes.push({ a: from, b: p.a, gone: true }); from = Math.max(from, p.b); }
    const all = [...parts, ...holes].sort((p, q) => p.a - q.a); stands.set(k, all); const cap = capOf(k);
    for (const c of all) {
      c.piece = (c.gone ? was : now).streets.get(c.gone ? k : c.id); const { s, d0, d1 } = c.piece;
      const inC = (t) => (c.gone ? t : (t - c.a) / (c.b - c.a)); // share of today's street -> share of this part of it
      c.at = (t) => (c.gone ? Math.min(d1, Math.max(d0, t * s.len)) : inC(t) <= 0.001 ? d0 : inC(t) >= 0.999 ? d1 : Math.min(d1, Math.max(d0, inC(t) * s.len)));
      list.forEach(([l, runs, t0 = 0, t1 = 1], slot) => { const a = c.at(Math.max(t0, c.a)), b = c.at(Math.min(t1, c.b)); if (Math.min(t1, c.b) - Math.max(t0, c.a) > 0.01 && b - a > 0.02) add({ line: l, runs, street: c.gone ? null : c.id, base: k, gone: !!c.gone }, slice(s.p, a, b), midway(list.length, slot), cap); });
    }
    // Where a street was cut in two, its lines go on across the new intersection.
    for (let i = 0; i + 1 < all.length; i++) list.forEach(([l, runs, t0 = 0, t1 = 1], slot) => {
      const p = all[i], q = all[i + 1]; if (t0 > p.b - 0.02 || t1 < q.a + 0.02) return; const off = midway(list.length, slot);
      joint({ line: l, runs, street: p.gone ? null : p.id, base: k, gone: !!(p.gone || q.gone) }, endOf(p.piece.s.p, p.at(p.b), 1, off, cap), endOf(q.piece.s.p, q.at(q.a), -1, off, cap));
    });
  }
  // ---- Along other roads: always as mapped ----
  const roads = data.roads.map((r, i) => { const len = lineLength(r.p), cut = Math.min(6, len * 0.3); return { p: r.p, l: r.l, len, d0: used.has(`${i} 0`) ? cut : 0, d1: len - (used.has(`${i} 1`) ? cut : 0) }; });
  roads.forEach((r, i) => r.l.forEach(([l, runs], slot) => add({ line: l, runs, road: i, gone: false }, slice(r.p, r.d0, r.d1), midway(r.l.length, slot), capOf(i))));

  // ---- Around corners ----
  /** An end to go on from: place, direction out of the piece (dir 1: toward the line's end), and the line's offset there. */
  function endOf(line, d, dir, off, cap) { const [x, z, ux, uz] = along(line, d); return { x, z, ux: ux * dir, uz: uz * dir, ox: -uz * off, oz: ux * off, cap }; }
  function endFor(k, t, l) {
    if (typeof k === 'number') { const r = roads[k], slot = r.l.findIndex((q) => q[0] === l); return slot < 0 ? null : endOf(r.p, t < 0.5 ? r.d0 : r.d1, t < 0.5 ? -1 : 1, midway(r.l.length, slot), capOf(k)); }
    const list = data.streets[k], slot = list?.findIndex((q) => q[0] === l) ?? -1, all = stands.get(k); if (slot < 0 || !all) return null;
    const c = all.find((q) => t >= q.a - 1e-6 && t <= q.b + 1e-6) ?? all[0], [, , t0 = 0] = list[slot];
    return { ...endOf(c.piece.s.p, c.at(t), t === 0 || (t < 1 && Math.abs(t - t0) < 0.01) ? -1 : 1, midway(list.length, slot), capOf(k)), gone: !!c.gone, id: c.gone ? null : c.id, base: k };
  }
  function joint(o, p, q) {
    const dx = q.x - p.x, dz = q.z - p.z, far = Math.hypot(dx, dz), k = p.ux * q.uz - p.uz * q.ux; let a = far * 0.4, b = a;
    if (far < 0.05 && Math.hypot(p.ox - q.ox, p.oz - q.oz) < 0.05) return;
    if (Math.abs(k) > 0.25) { const s = (dx * q.uz - dz * q.ux) / k, t = (dx * p.uz - dz * p.ux) / k; if (s > 0 && t > 0 && s < 60 && t < 60) { a = s * 0.56; b = t * 0.56; } } // around a corner: close to a quarter circle
    const X = [p.x, p.x + p.ux * a, q.x + q.ux * b, q.x], Z = [p.z, p.z + p.uz * a, q.z + q.uz * b, q.z], n = Math.abs(k) > 0.25 ? 8 : 5, pts = []; let d = 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n, m = 1 - t, w = [m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t], e = w[0] + w[1], x = X[0] * w[0] + X[1] * w[1] + X[2] * w[2] + X[3] * w[3], z = Z[0] * w[0] + Z[1] * w[1] + Z[2] * w[2] + Z[3] * w[3];
      let ux = m * m * (X[1] - X[0]) + 2 * m * t * (X[2] - X[1]) + t * t * (X[3] - X[2]), uz = m * m * (Z[1] - Z[0]) + 2 * m * t * (Z[2] - Z[1]) + t * t * (Z[3] - Z[2]); let l = Math.hypot(ux, uz); if (l < 1e-6) { ux = p.ux; uz = p.uz; l = 1; }
      if (i) d += Math.hypot(x - pts.at(-ROW), z - pts.at(-ROW + 1));
      pts.push(x, z, p.ox * e + q.ox * (1 - e), p.oz * e + q.oz * (1 - e), -uz / l, ux / l, p.cap * m + q.cap * t, d);
    }
    ribbons.push({ ...o, joint: true, pts });
  }
  for (const [a, i, b, j, ls] of data.links) for (const l of ls) {
    const p = endFor(a, i, l), q = endFor(b, j, l); if (!p || !q || Math.hypot(p.x - q.x, p.z - q.z) > 120) continue; const at = p.base ? p : q;
    joint({ line: l, runs: (data.streets[a] ?? data.roads[a].l).find((e) => e[0] === l)[1], street: p.id ?? q.id ?? null, base: at.base, road: at.base ? undefined : a, gone: !!(p.gone || q.gone) }, p, q);
  }

  // ---- Stops: they move with the street they stand on, and always stand beside the pavement ----
  const stops = data.stops.map(([, x, z], i) => {
    const at = besideOf(data, today)[i]; if (!at) return { i, x, z, dx: 1, dz: 0, gone: false };
    const { s, q, t } = at, all = stands.get(s.id) ?? carriers(s, net, copies).map((c) => ({ ...c, piece: now.streets.get(c.id) })), c = all.find((e) => !e.gone && t >= e.a && t <= e.b), S = c ? c.piece.s : s;
    const d = c ? ((t - c.a) / (c.b - c.a)) * S.len : t * s.len, u0 = Math.cos((q.a * Math.PI) / 180), v0 = Math.sin((q.a * Math.PI) / 180), side = (x - q.x) * -v0 + (z - q.z) * u0;
    const [X, Z, ux, uz] = along(S.p, d), room = S.w / 2 + KERB + 0.35, u = Math.abs(side) < room ? Math.sign(side || 1) * room : side;
    // Untouched streets keep the mapped place, only pushed off the pavement where the map has it on the road.
    return c && !S.moved && !S.redrawn && u === side ? { i, x, z, dx: ux, dz: uz, gone: false, base: s.id } : { i, x: X - uz * u, z: Z + ux * u, dx: ux, dz: uz, gone: !c, base: s.id };
  });
  return { ribbons, stops };
}
