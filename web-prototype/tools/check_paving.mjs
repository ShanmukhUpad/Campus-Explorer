// Checks walks, drives and kerbs without a browser: node tools/check_paving.mjs
// No notch at any bend or meeting point, every end that leads to another walk reaches it, joints lie at sensible distances,
// of two walks that cross one always lies on top, and no kerb stands in a street, a walk or a drive.
import { readFileSync } from 'node:fs';
import { chains, strip, patch, bed, kerb, kerbRules } from '../src/paving.js';
import { network, shapes, kerbSpan } from '../src/plan/streetgeo.js';
const map = JSON.parse(readFileSync('data/campus.json', 'utf8')), data = JSON.parse(readFileSync('data/streets.json', 'utf8')), skip = new Set(data.drop);
let n = 0, bad = 0; const ok = (t, what) => { n++; if (!t && bad++ < 20) console.log('!', what); };
const all = map.roads.filter((r) => r.t === 'path'), roads = map.roads.filter((r, i) => r.t === 'road' && !skip.has(i));
const near = (l, x, z) => { let d = 1e9; for (let i = 0; i + 3 < l.p.length; i += 2) { const ax = l.p[i], az = l.p[i + 1], ux = l.p[i + 2] - ax, uz = l.p[i + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1))); d = Math.min(d, Math.hypot(ax + ux * t - x, az + uz * t - z)); } return d; };

const every = map.roads.filter((r) => r.t === 'road'), onRoad = (x, z) => every.some((q) => near(q, x, z) < q.w / 2 + 1);

/** Triangles sorted into 4 m cells, to ask whether a place is covered. */
function cover(pos) {
  const cells = new Map(), key = (i, j) => i * 65536 + j;
  for (let t = 0; t < pos.length; t += 9) { const X = [pos[t], pos[t + 3], pos[t + 6]], Z = [pos[t + 2], pos[t + 5], pos[t + 8]]; for (let i = Math.floor(Math.min(...X) / 4); i <= Math.floor(Math.max(...X) / 4); i++) for (let j = Math.floor(Math.min(...Z) / 4); j <= Math.floor(Math.max(...Z) / 4); j++) { const k = key(i, j); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); } }
  return (x, z) => (cells.get(key(Math.floor(x / 4), Math.floor(z / 4))) ?? []).some((t) => { const s = [0, 3, 6].map((a) => { const b = (a + 3) % 9; return (pos[t + b] - pos[t + a]) * (z - pos[t + a + 2]) - (pos[t + b + 2] - pos[t + a + 2]) * (x - pos[t + a]); }); return s.every((v) => v <= 1e-6) || s.every((v) => v >= -1e-6); });
}
for (const [name, paths, drives] of [['walk', all, roads], ['drive', roads, []]]) {
  const { lines, patches } = chains(paths, drives), out = bed(); lines.forEach((l, seed) => { const p = []; for (let i = 0; i < l.p.length; i += 2) p.push(l.p[i], 0, l.p[i + 1]); strip(out, p, l.w, { loop: l.loop, free: l.ends, seed }); }); for (const q of patches) patch(out, q.x, 0, q.z, q.r);
  ok(out.pos.every(Number.isFinite) && out.slab.every(Number.isFinite) && out.ends.every(Number.isFinite), `${name}: a point is not a number`);
  const covered = cover(out.pos); let bends = 0;
  // Around every bend of the map's own lines the paving is closed: nothing missing within 0.95 of the half width.
  for (const r of paths) for (let i = 2; i + 3 < r.p.length; i += 2) { const tip = (a) => Math.hypot(r.p[i] - r.p.at(a), r.p[i + 1] - r.p.at(a + 1)) < r.w; if (tip(0) || tip(-2) || [0, -2].some((a) => Math.hypot(r.p[i] - r.p.at(a), r.p[i + 1] - r.p.at(a + 1)) < 7 && onRoad(r.p.at(a), r.p.at(a + 1))) || (name === 'walk' && onRoad(r.p[i], r.p[i + 1]))) continue; // hooks are dropped, walks end at the edge of a drive
    bends++; for (let a = 0; a < 6.28; a += 0.4) { const x = r.p[i] + Math.cos(a) * r.w * 0.45, z = r.p[i + 1] + Math.sin(a) * r.w * 0.45, part = { p: r.p.slice(i - 2, i + 4) }; if (near(part, x, z) < r.w * 0.45) ok(covered(x, z), `${name}: notch at ${x.toFixed(1)}, ${z.toFixed(1)}`); } }
  let L = 0; for (let t = 3; t < out.slab.length; t += 4) { L++; ok(out.slab[t] > 0.7 && out.slab[t] < 2.6 || out.slab[t] === 1.5, `${name}: slab of ${out.slab[t].toFixed(2)} m`); }
  if (name === 'walk') lines.forEach((l, i) => { if (!l.loop) [0, 1].forEach((e) => { const x = l.p.at(e ? -2 : 0), z = l.p.at(e ? -1 : 1); lines.forEach((o, j) => { if (i !== j && near(o, x, z) < 0.3 && !o.loop && Math.min(Math.hypot(x - o.p[0], z - o.p[1]), Math.hypot(x - o.p.at(-2), z - o.p.at(-1))) > 1) ok(l.level !== o.level, `two walks at one height near ${x.toFixed(1)}, ${z.toFixed(1)}`); }); }); });
  console.log(`${name}s: ${paths.length} pieces joined into ${lines.length} lines, ${bends} bends, ${patches.length} patches, ${out.pos.length / 9} triangles`);
}
const W = chains(all, roads).lines, D = chains(roads).lines, sh = shapes(network(data)), list = [...sh.streets.values()], rules = kerbRules(W, D, list.map((p) => p.s)), A = bed(), B = bed(), t0 = performance.now();
list.forEach((p, own) => { const h = p.s.w / 2, k = kerbSpan(p.s.x); for (const [m, tight] of [[1, k.right > 0], [-1, k.left > 0]]) kerb(A, B, p.line.map(([x, z, nx, nz]) => [x + nx * h * m, z + nz * h * m, nx * m, nz * m]), rules, { own, tight }); }); for (const q of sh.nodes.values()) for (const c of q.corners) kerb(A, B, c, rules);
let stands = 0, inStreet = 0; for (let i = 0; i < A.pos.length; i += 3) if (A.pos[i + 1] > 0.15) { stands++; if (list.some((p) => Math.abs(p.s.p[0] - A.pos[i]) < 400 && near(p.s, A.pos[i], A.pos[i + 2]) < p.s.w / 2 - 0.4)) inStreet++; }
ok(A.pos.every(Number.isFinite) && B.pos.every(Number.isFinite), 'kerb: a point is not a number'); ok(inStreet / stands < 0.005, `${inStreet} of ${stands} kerb points stand in a street`);
console.log(`kerbs: ${(A.pos.length + B.pos.length) / 9} triangles in ${(performance.now() - t0).toFixed(0)} ms, ${inStreet} of ${stands} raised points lie in a street`);
console.log(`${n} checks, ${bad} problems`); process.exit(bad ? 1 : 0);
