// Checks the building signs (data/signs.json) and the Morrow Plots without a browser: node tools/check_signs.mjs
// Every sign's text is on the University's own building list, every sign belongs to a building in the model, and none
// stands inside a building, against its steps, on a road, on a path, in a tree trunk or in the creek.
//
// node tools/check_signs.mjs --fronts <file>   writes what tools/bake_signs.py needs to know about the model's own fronts:
// the doors drawn from photos, and what sticks out of the walls low down (steps, porches, terraces).
import * as esbuild from 'esbuild';
import { writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const entry = `export { FACADES, frontKey } from './src/facades.js'; export { LANDMARKS } from './src/landmarks.js'; export { dress } from './src/facadekit.js'; export { MAT } from './src/facade.js';
  export { readRoofs, buildingGeometry } from './src/roofs.js'; export { addNew } from './src/newbuildings.js'; export { readCreek } from './src/creek.js'; export { buildTerrace } from './src/terrace.js'; export { buildPorch } from './src/porch.js'; export { buildCourtyard } from './src/courtyard.js';
  export { default as data } from './data/campus.json'; export { default as roofs } from './data/roofs.bin.gz'; export { default as chimneys } from './data/chimneys.json'; export { default as creek } from './data/creek.bin.gz'; export { default as hollows } from './data/hollows.bin.gz';
  export { default as trees } from './data/trees_lidar.bin.gz'; export { default as streets } from './data/streets.json'; export { unpack } from './src/roofs.js'; export { PLOTS, HEDGES, SIGNS } from './src/morrow.js'; export { lines } from './src/signs.js'; export { network, shapes, streetRing, kerbSpan, KERB } from './src/plan/streetgeo.js';`;
await esbuild.build({ stdin: { contents: entry, resolveDir: '.' }, bundle: true, format: 'esm', outfile: '.check_signs.mjs', loader: { '.gz': 'binary', '.woff2': 'binary' }, logLevel: 'error' });
const m = await import(pathToFileURL('.check_signs.mjs')); rmSync('.check_signs.mjs');
const { data } = m, roofs = m.addNew(data, m.readRoofs(m.roofs, data.buildings)), creek = m.readCreek(m.creek, m.hollows);
const inside = (r, x, z) => { let odd = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) odd = !odd; return odd; };
const toEdge = (r, x, z, closed = true) => { // distance to a ring or line
  let best = Infinity;
  for (let i = 0; i < r.length - (closed ? 0 : 2); i += 2) { const j = (i + 2) % r.length, ux = r[j] - r[i], uz = r[j + 1] - r[i + 1], t = Math.max(0, Math.min(1, ((x - r[i]) * ux + (z - r[i + 1]) * uz) / (ux * ux + uz * uz || 1))); best = Math.min(best, Math.hypot(r[i] + ux * t - x, r[i + 1] + uz * t - z)); }
  return best;
};

/** A building's own low parts: triangles that reach below 2.2 m, as flat [x, z] triples, and the doors drawn from photos. */
function front(b, i) {
  const made = m.LANDMARKS[b.n]?.(), low = [], doors = [], spec = m.FACADES[m.frontKey(b)];
  const collect = (p) => { for (let k = 0; k < p.length; k += 9) if (Math.min(p[k + 1], p[k + 4], p[k + 7]) < 2.2) { const t = [p[k], p[k + 2], p[k + 3], p[k + 5], p[k + 6], p[k + 8]]; if ([0, 2, 4].some((q) => !inside(b.r[0], t[q], t[q + 1]) && toEdge(b.r[0], t[q], t[q + 1]) > 0.5)) low.push(t.map((v) => +v.toFixed(2))); } };
  if (made) collect(made.geometry.attributes.position.array);
  else if (spec) {
    const d = m.dress(spec, m.buildingGeometry(b.r, roofs[i], spec.height ?? b.h), 7, m.chimneys[b.n]); collect(d.pos);
    for (let k = 0; k < d.top.length; k += 6) { // six corners per strip of windows; see facadekit.js for what `pane` holds
      const [u, v, size, code] = d.pane.slice(k * 4, k * 4 + 4); if (!size || Math.floor(code / 16384) !== 2) continue;
      const sill = d.pos[k * 3 + 1] - v, pitch = Math.floor(size / 65536) / 20, n = Math.round((d.pane[(k + 1) * 4] - u)), A = [d.pos[k * 3], d.pos[k * 3 + 2]], B = [d.pos[k * 3 + 3], d.pos[k * 3 + 5]];
      if (sill < 2.6) for (let q = 0; q < Math.max(1, n); q++) { const t = (q + 0.5) / Math.max(1, n); doors.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, d.nrm[k * 3], d.nrm[k * 3 + 2], (size % 256) / 20, sill].map((v) => +v.toFixed(2))); }
    }
  }
  return { low, doors };
}
/** Everything a street covers: kerb to kerb, its sidewalks and planting strips, and the junctions, as rings. */
const sh = m.shapes(m.network(m.streets)), streets = [...[...sh.streets.values()].map((p) => { const k = m.kerbSpan(p.s.x); return m.streetRing(p, k.w / 2 + Math.max(k.left, k.right) + m.KERB); }), ...[...sh.nodes.values()].map((j) => j.kerb)];
if (process.argv[2] === '--fronts') {
  const parts = []; // free-standing stonework on the ground
  for (const g of [m.buildTerrace(), m.buildPorch(), m.buildCourtyard(creek.dip)]) g.traverse((o) => { if (!o.isMesh || !o.geometry.attributes.position || o.isInstancedMesh) return; const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = q.attributes.position.array; for (let k = 0; k < p.length; k += 9) parts.push([p[k], p[k + 2], p[k + 3], p[k + 5], p[k + 6], p[k + 8]].map((v) => +v.toFixed(2))); });
  const deep = [...creek.blocks.values()].filter((k) => k.dip.some((d) => d < -15)).map((k) => [k.i, k.j]), size = creek.cell * creek.block;
  writeFileSync(process.argv[3], JSON.stringify({ fronts: data.buildings.map(front), parts, streets: streets.map((r) => r.map((v) => +v.toFixed(2))), valley: deep.flatMap(([i, j]) => { const out = []; for (let a = 0; a < creek.block; a += 2) for (let b = 0; b < creek.block; b += 2) if (creek.dip((i * creek.block + a) * creek.cell, (j * creek.block + b) * creek.cell) < -0.12) out.push([(i * creek.block + a) * creek.cell, (j * creek.block + b) * creek.cell]); return out; }), step: creek.cell * 2, size }));
  console.log('fronts written'); process.exit();
}

const LIST = JSON.parse(readFileSync('data/uiuc_floors.json', 'utf8')), { signs } = JSON.parse(readFileSync('data/signs.json', 'utf8')), problems = [], bad = (s, what) => problems.push(`${s.n ?? s}: ${what}`);
const byCorner = new Map(data.buildings.map((b, i) => [`${b.r[0][0]},${b.r[0][1]}`, i])), byId = new Map(LIST.map((q) => [q.id, q])), W = 2.5, D = 0.48; // the concrete strip

// ---- Texts ----
const plain = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), number = (t) => t.match(/^\d+/)?.[0], bare = (t) => plain(t).replace(/\b(n|s|e|w)\b/g, '').replace(/\b(avenue)\b/g, 'ave').replace(/\bstreet\b/g, 'st').replace(/\bdrive\b/g, 'dr').replace(/^\d+/, '').replace(/ +/g, ' ').trim();
let other = [];
for (const s of signs) {
  const q = byId.get(s.id); if (!q) { bad(s, `no building ${s.id} in the list`); continue; }
  if (!byCorner.has(`${s.at[0]},${s.at[1]}`)) bad(s, 'its building is not in the model');
  if (!/, (Urbana|Champaign)$/.test(s.a) || !number(s.a)) bad(s, `address without number or city: ${s.a}`);
  if (s.by === 'photo' ? s.id !== '0563' : s.src !== 'map' && !plain(q.name).startsWith(plain(s.n))) bad(s, `the list says "${q.name}"`);
  if (number(s.a) !== number(q.addr ?? '') || !bare(q.addr ?? '').startsWith(bare(s.a.split(',')[0]))) other.push(`${s.n}: "${s.a}" / list "${q.addr}"`);
}
if (new Set(signs.map((s) => s.at.join())).size !== signs.length) bad('signs', 'a building has two');
// Lines: nothing lost, nothing added, never more than four, and a letter stays at least 5.5 cm high.
const wide = (t) => t.length * 0.53; let most = 0;
for (const s of signs) { const l = m.lines(s.n, (1.58 * 0.86) / 0.124, wide); most = Math.max(most, l.length); if (l.join(' ') !== s.n || l.length > 4) bad(s, `broken into ${JSON.stringify(l)}`); if ((0.124 * Math.min(1, (1.58 * 0.88) / 0.124 / Math.max(...l.map(wide)))) < 0.055) bad(s, 'letters too small'); }

// ---- Places ----
const corners = (s) => { const a = (s.turn * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a), out = []; for (let u = -1; u <= 1; u += 0.25) for (const v of [-1, 0, 1]) out.push([s.x + ((u * W) / 2) * c + ((v * D) / 2) * n, s.z - ((u * W) / 2) * n + ((v * D) / 2) * c]); return out; };
const onTri = (t, x, z) => { const e = (i, j) => (t[j] - t[i]) * (z - t[i + 1]) - (t[j + 1] - t[i + 1]) * (x - t[i]); const [a, b, c] = [e(0, 2), e(2, 4), e(4, 0)]; return (a > 0 && b > 0 && c > 0) || (a < 0 && b < 0 && c < 0); };
const box = (r) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); c = Math.max(c, r[i]); b = Math.min(b, r[i + 1]); d = Math.max(d, r[i + 1]); } return [a, b, c, d]; }, near = (q, s, r) => s.x > q[0] - r && s.x < q[2] + r && s.z > q[1] - r && s.z < q[3] + r;
const boxes = data.buildings.map((b) => box(b.r[0])), roadBoxes = data.roads.map((r) => box(r.p)), streetBoxes = streets.map(box);
const wood = m.unpack(m.trees, 'TREE'), at = wood.take(Int16Array, wood.header.n * 2), trunks = Array.from({ length: wood.header.n }, (_, i) => [at[i * 2] / 10, at[i * 2 + 1] / 10]);
for (const s of signs) {
  const pts = corners(s);
  data.buildings.forEach((b, i) => {
    if (!near(boxes[i], s, 12)) return;
    if (pts.some(([x, z]) => inside(b.r[0], x, z) && !b.r.slice(1).some((h) => inside(h, x, z)))) bad(s, `stands in ${b.n || 'a building'}`);
    else if (s.id && toEdge(b.r[0], s.x, s.z) < 1) bad(s, `touches ${b.n || 'a building'}`);
    if (front(b, i).low.some((t) => pts.some(([x, z]) => onTri(t, x, z)))) bad(s, `stands in the steps or porch of ${b.n}`);
  });
  data.roads.forEach((r, i) => { if (!r.tunnel && near(roadBoxes[i], s, r.w) && Math.min(...pts.map(([x, z]) => toEdge(r.p, x, z, false))) < r.w / 2) bad(s, `on a ${r.t === 'path' ? 'path' : 'road'}`); });
  streets.forEach((r, i) => { if (near(streetBoxes[i], s, 3) && pts.some(([x, z]) => inside(r, x, z))) bad(s, 'on a street or its sidewalk'); });
  if (trunks.some(([x, z]) => Math.abs(x - s.x) < 3 && Math.abs(z - s.z) < 3 && pts.some(([a, b]) => Math.hypot(a - x, b - z) < 0.45))) bad(s, 'in a tree trunk');
  if (pts.some(([x, z]) => creek.dip(x, z) < -0.12)) bad(s, 'in the creek valley');
  for (const [x0, z0, x1, z1] of [...m.HEDGES, ...m.PLOTS]) if (pts.some(([x, z]) => x > x0 && x < x1 && z > z0 && z < z1)) bad(s, 'in the Morrow Plots');
}
for (let i = 0; i < signs.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(signs[i].x - signs[j].x, signs[i].z - signs[j].z) < 3) bad(signs[i], `too close to the sign of ${signs[j].n}`);

// ---- Morrow Plots: crop and hedges do not touch, and nothing is built or grows in the crop ----
const cross = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
for (const p of m.PLOTS) { for (const h of m.HEDGES) if (cross(p, h)) bad('Morrow Plots', 'crop in the hedge'); for (const [x, z] of trunks) if (x > p[0] && x < p[2] && z > p[1] && z < p[3]) bad('Morrow Plots', `a tree in the crop at ${x}, ${z}`); data.buildings.forEach((b, i) => { if (cross(p, boxes[i])) bad('Morrow Plots', `${b.n} stands in the crop`); }); }

for (const [x, z] of m.SIGNS) { const clear = Math.min(...data.roads.map((r) => toEdge(r.p, x, z, false) - r.w / 2)); if (clear < 0.3) bad('Morrow Plots', `sign on a path (${clear.toFixed(2)} m)`); if (m.HEDGES.some(([a, b, c, d]) => x > a - 0.15 && x < c + 0.15 && z > b && z < d)) bad('Morrow Plots', 'sign in the hedge'); }

console.log(`${trunks.length} trees, ${data.buildings.length} buildings, ${data.roads.length} roads and paths, ${streets.length} street outlines looked at.\n${signs.length} building signs, names on up to ${most} lines. Places: ${Object.entries(signs.reduce((o, s) => ({ ...o, [s.by]: (o[s.by] ?? 0) + 1 }), {})).map(([k, v]) => `${v} ${k}`).join(', ')}.`);
console.log(`${other.length} addresses differ from the list (number or street from the map):${other.map((o) => `\n  ${o}`).join('')}`);
console.log(problems.length ? `${problems.length} PROBLEMS\n  ${problems.join('\n  ')}` : 'No sign in a building, its steps, a road, a path, a street, a tree trunk or the creek.'); process.exit(problems.length ? 1 : 0);
