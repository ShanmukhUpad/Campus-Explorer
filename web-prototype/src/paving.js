// Paved walks, drives and kerbs as long strips with proper corners. The map gives each walk as many short pieces that only
// share their end points; drawn one by one they leave a notch at every bend. So pieces are first joined into long lines,
// and every bend becomes one mitred corner. No three.js here, so tools/check_paving.mjs can test it without a browser.
//
// Each strip knows where its slabs are: `slab` = [to the left edge, to the right edge, position counted in slabs, slab length],
// `ends` = [from the corner joint behind, to the corner joint ahead, and the numbers of those two joints (-9: no joint there, -2: the
// strip's open end)]. See SLABS in campus.js.

const SHARP = (100 * Math.PI) / 180; // a bend sharper than this is two lines that overlap, not one corner
const SLAB = 1.5; // slab length (m): a usual spacing for walks this wide, not measured
const dist = (ax, az, bx, bz) => Math.hypot(bx - ax, bz - az);
/** How far the direction turns at a point, in radians: positive to the right (clockwise on the map). */
const turn = (ax, az, bx, bz, cx, cz) => { const ux = bx - ax, uz = bz - az, vx = cx - bx, vz = cz - bz; return Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz); };

/** Pieces of many lines, looked up by place. */
export function lineGrid(lines, cell = 12) {
  const map = new Map(), key = (i, j) => i * 65536 + j;
  lines.forEach((l, id) => {
    for (let i = 0; i + 3 < l.p.length; i += 2) {
      const [ax, az, bx, bz] = [l.p[i], l.p[i + 1], l.p[i + 2], l.p[i + 3]], r = l.w / 2 + 1, s = { id, i, ax, az, bx, bz, w: l.w };
      for (let a = Math.floor((Math.min(ax, bx) - r) / cell); a <= Math.floor((Math.max(ax, bx) + r) / cell); a++) for (let b = Math.floor((Math.min(az, bz) - r) / cell); b <= Math.floor((Math.max(az, bz) + r) / cell); b++) { const k = key(a, b); if (!map.has(k)) map.set(k, []); map.get(k).push(s); }
    }
  });
  const none = [];
  return { at: (x, z) => map.get(key(Math.floor(x / cell), Math.floor(z / cell))) ?? none, cells: map };
}
/** Nearest point of the lines around a place: { d, id, t, x, z }. */
function nearest(grid, x, z, but) {
  let best = null;
  for (const s of grid.at(x, z)) {
    if (s.id === but) continue; const ux = s.bx - s.ax, uz = s.bz - s.az, l = ux * ux + uz * uz || 1, t = Math.max(0, Math.min(1, ((x - s.ax) * ux + (z - s.az) * uz) / l)), X = s.ax + ux * t, Z = s.az + uz * t, d = dist(x, z, X, Z);
    if (!best || d < best.d) best = { d, id: s.id, s, x: X, z: Z };
  }
  return best;
}

/**
 * Joins map lines ({ p, w }) into long ones: [{ p, w, loop, level, ends: [free, free] }]. `drives`: roads that walks lie on top of; a walk
 * that ends in the middle of one is cut back to its edge. `level` says which line lies on top where two cross: a line that
 * ends on another lies below it, so the joints of just one of them show.
 */
export function chains(paths, drives = []) {
  // 1. Tidy up: no doubled points, no hairpins inside a line.
  let lines = [];
  for (const { p, w } of paths) {
    let q = [p[0], p[1]];
    for (let i = 2; i < p.length; i += 2) if (dist(q.at(-2), q.at(-1), p[i], p[i + 1]) > 0.05) q.push(p[i], p[i + 1]);
    for (let i = 2; i + 3 < q.length; i += 2) if (Math.abs(turn(q[i - 2], q[i - 1], q[i], q[i + 1], q[i + 2], q[i + 3])) > SHARP) { lines.push({ p: q.slice(0, i + 2), w }); q = q.slice(i); i = 0; }
    if (q.length > 3) lines.push({ p: q, w }); // (always a copy: the ends move below)
  }
  // 2. Ends that miss the line they lead to by a little are moved onto it.
  const share = new Map(), spot = (x, z) => `${Math.round(x * 5)},${Math.round(z * 5)}`;
  for (const l of lines) for (const k of [spot(l.p[0], l.p[1]), spot(l.p.at(-2), l.p.at(-1))]) share.set(k, (share.get(k) ?? 0) + 1);
  for (const l of lines) for (const end of [0, 1]) { // a last piece shorter than the walk is wide, around a corner, is no walk: the line ends at the corner
    const p = l.p, n = p.length, [a, b, c] = end ? [n - 2, n - 4, n - 6] : [0, 2, 4]; if (n < 6 || share.get(spot(p[a], p[a + 1])) > 1) continue;
    if (dist(p[a], p[a + 1], p[b], p[b + 1]) < l.w / 2 && Math.abs(turn(p[a], p[a + 1], p[b], p[b + 1], p[c], p[c + 1])) > 0.6) { p.splice(end ? n - 2 : 0, 2); const k = spot(p[end ? n - 4 : 0], p[end ? n - 3 : 1]); share.set(k, (share.get(k) ?? 0) + 1); }
  }
  const grid = lineGrid(lines), moves = [];
  lines.forEach((l, id) => {
    for (const end of [0, 1]) {
      const n = l.p.length, i = end ? n - 2 : 0, j = end ? n - 4 : 2, x = l.p[i], z = l.p[i + 1]; if (share.get(spot(x, z)) > 1) continue;
      const q = nearest(grid, x, z, id); if (!q || q.d < 0.02 || q.d > q.s.w / 2 + 0.6) continue;
      const bend = Math.abs(turn(l.p[j], l.p[j + 1], x, z, x + q.x - l.p[j], z + q.z - l.p[j + 1])); // how much its last piece would swing
      if (bend < 0.6 && dist(l.p[j], l.p[j + 1], q.x, q.z) > 0.5) moves.push([l, i, q.x, q.z]);
    }
  });
  for (const [l, i, x, z] of moves) { l.p[i] = x; l.p[i + 1] = z; }

  // 3. Join lines that share an end, the straightest pair first.
  const nodes = new Map();
  lines.forEach((l, id) => { for (const end of [0, 1]) { const n = l.p.length, i = end ? n - 2 : 0, j = end ? n - 4 : 2, k = spot(l.p[i], l.p[i + 1]); if (!nodes.has(k)) nodes.set(k, []); nodes.get(k).push({ id, end, a: Math.atan2(l.p[j + 1] - l.p[i + 1], l.p[j] - l.p[i]) }); } });
  const mate = new Map(), name = (e) => e.id * 2 + e.end;
  for (const list of nodes.values()) {
    const pairs = [];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (lines[list[i].id].w === lines[list[j].id].w) { const bend = Math.abs(Math.PI - Math.abs(((list[i].a - list[j].a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI)); if (bend < SHARP) pairs.push([bend, list[i], list[j]]); }
    for (const [, a, b] of pairs.sort((p, q) => p[0] - q[0])) if (!mate.has(name(a)) && !mate.has(name(b))) { mate.set(name(a), name(b)); mate.set(name(b), name(a)); }
  }
  const done = new Set(), out = [];
  const follow = (start) => { // start: the end where the walk along the line begins
    const p = []; let e = start, loop = false;
    for (;;) {
      const l = lines[e >> 1], n = l.p.length; done.add(e >> 1);
      for (let i = 0; i < n; i += 2) { const k = e & 1 ? n - 2 - i : i; if (i || !p.length) p.push(l.p[k], l.p[k + 1]); }
      const next = mate.get(e ^ 1); if (next === undefined) break; if (done.has(next >> 1)) { loop = next === start; break; } e = next;
    }
    out.push({ p, w: lines[start >> 1].w, loop, level: 0, ends: [!loop, !loop] });
  };
  lines.forEach((l, id) => { if (!done.has(id)) for (const end of [0, 1]) if (!done.has(id) && !mate.has(id * 2 + end)) follow(id * 2 + end); });
  lines.forEach((l, id) => { if (!done.has(id)) follow(id * 2); });

  // 4. A walk that ends in the middle of a drive stops at the drive's edge.
  const road = lineGrid(drives);
  for (const l of out) for (const end of [0, 1]) {
    if (l.loop) continue; const n = l.p.length, i = end ? n - 2 : 0, j = end ? n - 4 : 2, x = l.p[i], z = l.p[i + 1], q = nearest(road, x, z); if (!q || q.d > 0.35) continue;
    if (share.get(spot(x, z)) > 1) continue; // other walks go on from here
    const ux = l.p[j] - x, uz = l.p[j + 1] - z, L = Math.hypot(ux, uz), vx = q.s.bx - q.s.ax, vz = q.s.bz - q.s.az, sin = Math.abs(ux * vz - uz * vx) / (L * Math.hypot(vx, vz) || 1), back = (q.s.w / 2 + 0.5) / Math.max(sin, 0.5);
    if (sin > 0.4 && L > back + 0.5) { l.p[i] += (ux / L) * back; l.p[i + 1] += (uz / L) * back; }
  }

  // 5. Who lies on top of whom.
  const g = lineGrid(out), over = out.map(() => new Set()), meets = out.map(() => new Set());
  for (const list of g.cells.values()) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (list[i].id !== list[j].id && !meets[list[i].id].has(list[j].id) && close(list[i], list[j])) { meets[list[i].id].add(list[j].id); meets[list[j].id].add(list[i].id); }
  const crowd = new Map(); // free ends per spot, to find the places that need a round patch underneath
  out.forEach((l, id) => {
    if (l.loop) return;
    for (const end of [0, 1]) {
      const i = end ? l.p.length - 2 : 0, x = l.p[i], z = l.p[i + 1]; let hidden = false;
      for (const s of g.at(x, z)) if (s.id !== id && nearest({ at: () => [s] }, x, z).d < s.w / 2 - 0.1) { const m = out[s.id], tip = !m.loop && Math.min(dist(x, z, m.p[0], m.p[1]), dist(x, z, m.p.at(-2), m.p.at(-1))) < 0.4; hidden = true; if (!tip) over[id].add(s.id); }
      l.ends[end] = !hidden; if (hidden) { const k = spot(x, z); crowd.set(k, [...(crowd.get(k) ?? []), [id, x, z]]); }
    }
  });
  const rank = new Int32Array(out.length); // a line lies above every line that ends on it
  for (let k = 0; k < 8; k++) over.forEach((set, id) => { for (const o of set) if (!over[o].has(id) && rank[o] <= rank[id]) rank[o] = rank[id] + 1; });
  const length = out.map((l) => { let s = 0; for (let i = 0; i + 3 < l.p.length; i += 2) s += dist(l.p[i], l.p[i + 1], l.p[i + 2], l.p[i + 3]); return s; });
  const laid = new Uint8Array(out.length);
  for (const id of out.map((_, i) => i).sort((a, b) => rank[a] - rank[b] || length[a] - length[b])) {
    let least = 0; const taken = new Set(); for (const o of meets[id]) if (laid[o]) { taken.add(out[o].level); if (over[o].has(id)) least = Math.max(least, out[o].level + 1); }
    while (taken.has(least)) least++; out[id].level = least; laid[id] = 1;
  }
  const patches = []; for (const list of crowd.values()) if (list.length > 1) patches.push({ x: list[0][1], z: list[0][2], r: out[list[0][0]].w / 2 });
  return { lines: out, patches, moved: moves.length };
}
/** Do two pieces of path touch? */
function close(a, b) {
  const r = (a.w + b.w) / 2, end = (s, x, z) => { const ux = s.bx - s.ax, uz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * ux + (z - s.az) * uz) / (ux * ux + uz * uz || 1))); return dist(x, z, s.ax + ux * t, s.az + uz * t) < r; };
  const side = (s, x, z) => (s.bx - s.ax) * (z - s.az) - (s.bz - s.az) * (x - s.ax);
  return end(a, b.ax, b.az) || end(a, b.bx, b.bz) || end(b, a.ax, a.az) || end(b, a.bx, a.bz) || (side(a, b.ax, b.az) * side(a, b.bx, b.bz) < 0 && side(b, a.ax, a.az) * side(b, a.bx, a.bz) < 0);
}

/** Collects strips: positions, which way is up, and what the slab shader needs. */
export function bed() { return { pos: [], up: [], slab: [], ends: [] }; }

/**
 * Lays a strip `w` wide along points [x, y, z, ...]. Joints cross it about every `size` meters, and lie in the mitre at bends.
 * `free`: which ends lie open on the lawn, so their edge gets the same soft border as the sides.
 */
export function strip(out, line, w, { lift = 0, loop = false, free = [false, false], size = SLAB, seed = 0 } = {}) {
  const h = w / 2, n = line.length / 3, m = n - 1, dx = [], dz = [], len = [], bend = new Array(n).fill(0);
  for (let i = 0; i < m; i++) { const x = line[i * 3 + 3] - line[i * 3], z = line[i * 3 + 5] - line[i * 3 + 2], l = Math.hypot(x, z) || 1e-6; dx.push(x / l); dz.push(z / l); len.push(l); }
  const angle = (i, j) => { const a = Math.atan2(dx[i] * dz[j] - dz[i] * dx[j], dx[i] * dx[j] + dz[i] * dz[j]); return Math.max(-SHARP, Math.min(SHARP, a)); };
  for (let i = 1; i < m; i++) bend[i] = angle(i - 1, i); if (loop) bend[0] = bend[m] = angle(m - 1, 0);
  // Joints fall on every clear bend, and evenly in between.
  const knot = new Array(n).fill(-9), phase = new Float64Array(n), step = new Float64Array(m); let from = 0, run = 0, count = (seed * 37) % 500;
  knot[0] = phase[0] = count;
  for (let i = 1; i < n; i++) {
    run += len[i - 1]; if (i < m && (Math.abs(bend[i]) < 0.17 || run < 0.8)) continue;
    const k = Math.max(1, Math.round(run / size)); let s = 0; for (let j = from; j < i; j++) { step[j] = run / k; s += len[j]; phase[j + 1] = count + (s / run) * k; }
    count += k; knot[i] = phase[i] = count; from = i; run = 0;
  }
  for (let i = 0; i < m; i++) {
    const X = line[i * 3], Y = line[i * 3 + 1] + lift, Z = line[i * 3 + 2], Y1 = line[i * 3 + 4] + lift, L = len[i], t0 = Math.tan(bend[i] / 2), t1 = Math.tan(bend[i + 1] / 2), c0 = Math.cos(bend[i] / 2), c1 = Math.cos(bend[i + 1] / 2);
    const most = (j) => Math.min(L, len[j] ?? L) / 2, clip = (v, j) => Math.min(v, most(j)); // the inside of a bend can't take more than half a short piece
    const at = [[clip(-h * t0, i ? i - 1 : m - 1), -h], [clip(h * t0, i ? i - 1 : m - 1), h], [L - clip(h * t1, i + 1 < m ? i + 1 : 0), h], [L - clip(-h * t1, i + 1 < m ? i + 1 : 0), -h]];
    const open0 = !i && free[0], open1 = i === m - 1 && free[1], l2 = Math.hypot(L, Y1 - Y), ny = L / l2, nx = (-(Y1 - Y) / l2) * dx[i], nz = (-(Y1 - Y) / l2) * dz[i];
    for (const c of [0, 1, 2, 0, 2, 3]) {
      const [a, u] = at[c], y = Y + (Y1 - Y) * Math.max(0, Math.min(1, a / L));
      out.pos.push(X + dx[i] * a - dz[i] * u, y, Z + dz[i] * a + dx[i] * u); out.up.push(nx, ny, nz); out.slab.push(h + u, h - u, phase[i] + ((phase[i + 1] - phase[i]) * a) / L, step[i] || size);
      out.ends.push((a - u * t0) * c0, (L - a - u * t1) * c1, open0 ? -2 : knot[i], open1 ? -2 : knot[i + 1]);
    }
  }
}
/** Round patch without joints, for places where only line ends meet. */
export function patch(out, x, y, z, r, K = 12) {
  for (let k = 0; k < K; k++) for (const [a, d] of [[0, 0], [((k + 1) / K) * 2 * Math.PI, r], [(k / K) * 2 * Math.PI, r]]) { out.pos.push(x + Math.cos(a) * d, y, z + Math.sin(a) * d); out.up.push(0, 1, 0); out.slab.push(r - d, r - d, 0.5, SLAB); out.ends.push(9, 9, -9, -9); }
}
/** The points of a line that lies on flat ground, without the ones that change nothing. */
export function thin(line) {
  const out = line.slice(0, 3);
  for (let i = 3; i < line.length; i += 3) {
    const flat = i + 5 < line.length && Math.abs(line[i + 1] - out.at(-2)) < 0.004 && Math.abs(line[i + 4] - line[i + 1]) < 0.004 && Math.abs(turn(out.at(-3), out.at(-1), line[i], line[i + 2], line[i + 3], line[i + 5])) < 0.002;
    if (!flat) out.push(line[i], line[i + 1], line[i + 2]);
  }
  return out;
}

// ---- Kerbs of the streets ----
const FOOT = 0.045, RISE = 0.165, RAMP = 0.6; // top at 0.21 m, 11 cm above the asphalt: a usual height, not measured. It goes down over 0.6 m beside a crossing.
/** Knows where kerbs are lowered or left out: `walks` and `drives` cross them, `streets` lie over them. Each { p, w }. */
export function kerbRules(walks, drives, streets) {
  const W = lineGrid(walks), D = lineGrid(drives), S = lineGrid(streets.map(({ p, w }) => ({ p, w })));
  const on = (grid, x, z, more, but) => { for (const s of grid.at(x, z)) { if (s.id === but) continue; const ux = s.bx - s.ax, uz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * ux + (z - s.az) * uz) / (ux * ux + uz * uz || 1))); if (dist(x, z, s.ax + ux * t, s.az + uz * t) < s.w / 2 + more) return true; } return false; };
  /** Stretches of a -> b (distances along it) that something crosses. */
  const gates = (ax, az, bx, bz, L, out, d0) => {
    const ux = (bx - ax) / L, uz = (bz - az) / L, seen = new Set();
    for (let k = 0, n = Math.ceil(L / 6); k <= n; k++) for (const [grid, wide, lines] of [[W, 0.1, walks], [D, 0.8, drives]]) for (const s of grid.at(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n)) {
      if (seen.has(s)) continue; seen.add(s); const l = dist(s.ax, s.az, s.bx, s.bz) || 1, vx = (s.bx - s.ax) / l, vz = (s.bz - s.az) / l, sin = ux * vz - uz * vx; if (Math.abs(sin) < 0.35) continue;
      const wx = s.ax - ax, wz = s.az - az, t = (wx * vz - wz * vx) / sin, q = (wx * uz - wz * ux) / sin, tipA = s.i === 0 ? 1.5 : 0.05, tipB = s.i + 5 > lines[s.id].p.length ? 1.5 : 0.05; // a walk that ends just before the kerb leads across too
      const half = (s.w / 2 + wide) / Math.abs(sin); if (q > -tipA && q < l + tipB && t > -half && t < L + half) out.push([d0 + t - half, d0 + t + half]);
    }
  };
  return { gates, street: (x, z, but) => on(S, x, z, 0.1, but), walk: (x, z) => on(W, x, z, 0, -1) };
}
/**
 * One kerb along points [x, z, nx, nz] on the edge of the asphalt (n points away from the street). `stone` gets the kerb, `verge` the bit of
 * lawn that slopes up to it. `own`: number of the street it belongs to. `tight`: a sidewalk follows directly.
 */
export function kerb(stone, verge, pts, rules, { own = -1, tight = false } = {}) {
  const d = [0], zones = [], n = pts.length, turns = []; for (let i = 1; i < n; i++) { const L = dist(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]); if (L > 1e-3) rules.gates(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], L, zones, d[i - 1]); d.push(d[i - 1] + L); }
  const total = d[n - 1]; if (total < 0.3) return; let k = 0;
  const at = (s) => { while (k && d[k] > s) k--; while (k < n - 2 && d[k + 1] < s) k++; const t = Math.max(0, Math.min(1, (s - d[k]) / (d[k + 1] - d[k] || 1))), a = pts[k], b = pts[k + 1]; return [0, 1, 2, 3].map((j) => a[j] + (b[j] - a[j]) * t); };
  let was = null; const narrow = []; // where a walk runs right behind the kerb there is no verge
  for (let s = 0, m = Math.max(1, Math.ceil(total / 2)); s <= m; s++) {
    const q = (total * s) / m, [x, z, nx, nz] = at(q); if (rules.street(x + nx * 0.4, z + nz * 0.4, own)) zones.push([q - 1, q + 1]);
    const walk = tight || rules.walk(x + nx * 0.85, z + nz * 0.85); if (walk !== was) { if (was !== null) turns.push(q - total / m, q); was = walk; } narrow.push([q, walk]);
  }
  const high = (s) => { let v = 1; for (const [a, b] of zones) v = Math.min(v, Math.max(0, a - s, s - b) / RAMP); return v; };
  const marks = [...d, ...turns, ...zones.flatMap(([a, b]) => [a - RAMP, a, b, b + RAMP])].filter((s) => s >= 0 && s <= total).sort((a, b) => a - b).filter((s, i, all) => !i || s - all[i - 1] > 0.03);
  const v = tight ? [0.02, 0.05, 0.19] : [0.35, 0.38, 0.53]; let last = null;
  for (const s of marks) {
    const [x, z, nx, nz] = at(s), f = high(s), walk = narrow[Math.round((s / total) * (narrow.length - 1))][1], P = (o, y) => [x + nx * o, y, z + nz * o], now = { s, f, x: nx, z: nz, foot: P(v[0], FOOT), edge: P(v[1], FOOT + RISE * f), back: P(v[2], FOOT + RISE * f), low: P(v[2] + (walk ? 0.02 : 0.45), walk ? 0.05 : 0) };
    if (last && (last.f > 0 || f > 0)) {
      face(stone, last.foot, last.edge, now.foot, now.edge, [-nx, 0.1, -nz], last.s, s); face(stone, last.edge, last.back, now.edge, now.back, [0, 1, 0], last.s, s); face(verge, last.back, last.low, now.back, now.low, walk ? [nx, 0.1, nz] : [nx * 0.42, 0.9, nz * 0.42], last.s, s);
    }
    last = now;
  }
}
/** Four points as two triangles that face the way n points. */
function face(out, a, b, c, d, n, s0, s1) {
  const l = Math.hypot(...n), k = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), m = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), o = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (const [p, s] of k * n[0] + m * n[1] + o * n[2] > 0 ? [[a, s0], [b, s0], [c, s1], [c, s1], [b, s0], [d, s1]] : [[a, s0], [c, s1], [b, s0], [b, s0], [c, s1], [d, s1]]) { out.pos.push(p[0], p[1], p[2]); out.up.push(n[0] / l, n[1] / l, n[2] / l); out.slab.push(9, 9, s / 3, 3); out.ends.push(9, 9, -9, -9); }
}
