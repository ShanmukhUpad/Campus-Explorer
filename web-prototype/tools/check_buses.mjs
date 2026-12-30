// Checks the bus routes (data/buses.json) without a browser: node tools/check_buses.mjs
// Every line lies on the table and on a street or road, colours are valid, what a street's card lists is what is drawn on it,
// joints meet the lines they join, and moving, cutting or removing a street through the plan changes the drawing.
import { readFileSync } from 'node:fs';
import { network, shapes } from '../src/plan/streetgeo.js';
import { nearestOn, inside } from '../src/plan/geom.js';
import { createModel } from '../src/plan/model.js';
import { layBuses, linesOn, ROW } from '../src/plan/busgeo.js';
const read = (f) => JSON.parse(readFileSync(`data/${f}.json`, 'utf8')), data = read('buses'), net0 = read('streets'), campus = read('campus'), box = campus.box;
let bad = 0, n = 0; const ok = (t, what) => { n++; if (!t && bad++ < 25) console.log('!', what); };
let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), today = network(net0), was = shapes(today), T0 = performance.now(), D = layBuses(data, today, was, today, was, {}), ms = performance.now() - T0;
const lay = (model) => { const net = network(net0, model.state); return { net, ...layBuses(data, today, was, net, shapes(net), model.state.s) }; };
const at = (p, k, w = 0) => [p[k] + p[k + 2] * w, p[k + 1] + p[k + 3] * w];

// The data itself
for (const l of data.lines) { ok(/^#[0-9a-f]{6}$/.test(l.colour), `line ${l.ref}: colour ${l.colour}`); ok(l.name && l.runs.length && /^20\d\d-\d\d-\d\d$/.test(l.edited), `line ${l.ref} is incomplete`); ok(!/danville/i.test(l.name + JSON.stringify(l.runs)), 'a Danville bus'); }
for (const [id, list] of Object.entries(data.streets)) { ok(today.streets.has(id), `street ${id} does not exist`); ok(new Set(list.map((e) => e[0])).size === list.length && list.every((e) => data.lines[e[0]] && e[1] > 0), `street ${id}: lines`); }

// The drawing of today
const lines = [...today.streets.values()].map((s) => s.p).concat(campus.roads.filter((r) => r.t === 'road').map((r) => r.p)); let far = 0;
for (const r of D.ribbons) {
  ok(r.pts.every(Number.isFinite) && r.pts.length >= 2 * ROW, `line ${data.lines[r.line].ref} on ${r.base ?? r.road}: broken`); ok(!r.gone, 'something is missing today');
  for (let k = 0; k < r.pts.length; k += ROW) { const [x, z] = at(r.pts, k), d = Math.min(...lines.map((l) => nearestOn(l, x, z).d)); far = Math.max(far, d); ok(x >= box[0] && x <= box[2] && z >= box[1] && z <= box[3], `outside the table at ${x.toFixed(0)}, ${z.toFixed(0)}`); ok(d < 12, `${d.toFixed(0)} m from any street at ${x.toFixed(0)}, ${z.toFixed(0)} (line ${data.lines[r.line].ref})`); }
}
for (const w of [0.3, 4.4]) for (const j of D.ribbons.filter((r) => r.joint)) for (const k of [0, j.pts.length - ROW]) { // both ends of a joint lie on that line
  const wj = Math.min(w, j.pts[k + 6]), [x, z] = at(j.pts, k, wj); let d = 99;
  for (const r of D.ribbons) if (!r.joint && r.line === j.line) { const p = []; for (let q = 0; q < r.pts.length; q += ROW) p.push(...at(r.pts, q, Math.min(w, r.pts[q + 6]))); d = Math.min(d, nearestOn(p, x, z).d); }
  ok(d < 1, `a joint of line ${data.lines[j.line].ref} hangs ${d.toFixed(1)} m beside it at ${x.toFixed(0)}, ${z.toFixed(0)} (width ${w})`);
}
const ids = [...today.streets.keys()], some = (list) => list[Math.floor(rnd() * list.length)], drawnOn = (L, id) => [...new Set(L.ribbons.filter((r) => !r.joint && r.street === id).map((r) => r.line))].sort((a, b) => a - b).join();
for (let i = 0; i < 50; i++) { const id = some(i % 2 ? ids : Object.keys(data.streets)); ok(drawnOn(D, id) === linesOn(data, today.streets, {}, id).map((e) => e[0]).sort((a, b) => a - b).join(), `${id}: the card and the drawing differ`); }
let indoors = 0; for (const s of D.stops) { ok(s.x > box[0] && s.x < box[2] && s.z > box[1] && s.z < box[3], `stop ${data.stops[s.i][0]} is off the table`); if (campus.buildings.some((b) => inside(b.r[0], s.x, s.z))) { indoors++; console.log(`  stop inside an outline: ${data.stops[s.i][0]} (${s.x.toFixed(0)}, ${s.z.toFixed(0)})`); } const e = s.base && today.streets.get(s.base); if (e) ok(nearestOn(e.p, s.x, s.z).d > e.w / 2, `stop ${data.stops[s.i][0]} stands on the road`); }

// The plan
const used = Object.keys(data.streets).filter((id) => today.streets.get(id).len > 60 && data.streets[id].every((e) => e.length === 2));
for (let i = 0; i < 12; i++) {
  const id = some(used), s = today.streets.get(id), m = createModel(), want = data.streets[id].map((e) => e[0]).sort((a, b) => a - b).join();
  m.set([['s', id, { mid: [18, 14] }]]); let L = lay(m); const p = L.net.streets.get(id).p, mine = L.ribbons.filter((r) => r.street === id && !r.joint);
  ok(drawnOn(L, id) === want, `bent ${id}: lines lost`); ok(mine.every((r) => { for (let k = 0; k < r.pts.length; k += ROW) if (nearestOn(p, r.pts[k], r.pts[k + 1]).d > 0.1) return false; return true; }) && mine.some((r) => { for (let k = 0; k < r.pts.length; k += ROW) if (nearestOn(s.p, r.pts[k], r.pts[k + 1]).d > 10) return true; return false; }), `bent ${id}: lines do not follow`);
  m.undo(); m.set([['s', id, { gone: 1 }]]); L = lay(m); const lost = L.ribbons.filter((r) => r.gone && r.base === id && !r.joint); ok([...new Set(lost.map((r) => r.line))].sort((a, b) => a - b).join() === want && !drawnOn(L, id), `removed ${id}: not shown as missing`); ok(L.ribbons.filter((r) => r.gone).every((r) => !r.street || r.joint), `removed ${id}: too much is missing`);
  m.undo(); ok(lay(m).ribbons.every((r) => !r.gone), 'undo leaves something missing');
  const cut = s.p.slice(), mid = [(s.p[0] + s.p.at(-2)) / 2, (s.p[1] + s.p.at(-1)) / 2]; if (cut.length !== 4) continue; // a street cut in two at a new intersection, and then one half removed
  const halves = [['n', '+1', { px: mid[0], pz: mid[1] }], ['s', id, { gone: 1 }], ['s', '+1', { from: s.a, to: '+1', copy: id, line: [cut[0], cut[1], ...mid] }], ['s', '+2', { from: '+1', to: s.b, copy: id, line: [...mid, cut[2], cut[3]] }]];
  m.set(halves); L = lay(m); ok(drawnOn(L, '+1') === want && drawnOn(L, '+2') === want && L.ribbons.every((r) => !r.gone), `cut ${id}: a half has no lines`); ok(linesOn(data, today.streets, m.state.s, '+2').length === data.streets[id].length, `cut ${id}: the card of a half`);
  m.set([['s', '+2', null]]); L = lay(m); ok(drawnOn(L, '+1') === want && L.ribbons.some((r) => r.gone && !r.joint), `cut ${id}: the missing half is not shown`);
}
const points = D.ribbons.reduce((a, r) => a + r.pts.length / ROW, 0);
console.log(`${data.lines.length} lines on ${Object.keys(data.streets).length} streets and ${data.roads.length} other stretches: ${D.ribbons.length} ribbons, ${((points - D.ribbons.length) * 2).toLocaleString()} triangles, laid in ${ms.toFixed(0)} ms, never more than ${far.toFixed(1)} m from a mapped road; ${D.stops.length} stops, ${indoors} inside a building outline`);
console.log(`${n} checks, ${bad} problems`); process.exit(bad ? 1 : 0);
