// Checks the plan model and its geometry without a browser: node tools/check_plan.mjs
// Undo returns exactly to the start, footprints survive moving there and back, and bad input from links is dropped.
import { readFileSync } from 'node:fs';
import { createModel, tidy, sanitize, isEmpty } from '../src/plan/model.js';
import { frameOf, place, placeRing, footprintArea, ringsOverlap, signedArea } from '../src/plan/geom.js';
const data = JSON.parse(readFileSync('data/campus.json', 'utf8')).buildings;
let bad = 0, n = 0; const ok = (t, what) => { n++; if (!t) { bad++; console.log('!', what); } };
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x));
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// 600 random edits, then undo all, redo all.
const store = new Map(), storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
const m = createModel({ storage }), first = JSON.stringify(m.state), trail = [first];
for (let i = 0; i < 150; i++) {
  const id = `b${Math.floor(rnd() * 12)}`, r = tidy({ x: rnd() * 100 - 50, z: rnd() * 9, r: rnd() * 720 - 360, f: 1 + Math.floor(rnd() * 9), gone: rnd() < 0.1 });
  m.set([['b', id, rnd() < 0.2 ? null : r]]); if (JSON.stringify(m.state) !== trail.at(-1)) trail.push(JSON.stringify(m.state));
}
const last = JSON.stringify(m.state), back = [last]; while (m.undo()) back.push(JSON.stringify(m.state));
ok(back.at(-1) === first, 'undo does not return to the start'); ok(back.reverse().join() === trail.join(), 'undo takes other steps than the edits');
while (m.redo()); ok(JSON.stringify(m.state) === last, 'redo does not return to the end');
const m2 = createModel({ storage }); ok(m2.restore() && canon(m2.state) === canon(m.state), 'autosave does not give the same plan');
m.clear(); ok(isEmpty(m.state) && !store.size, 'clearing leaves something behind'); ok(tidy({ x: 0, z: 0.001, r: 360, w: 1 }) === null, 'a change of nothing is kept');

// Every real footprint: its frame holds it, and moving there and back returns the same corners.
for (const [i, b] of data.entries()) {
  const f = frameOf(b.r[0]), rec = { x: 31.5, z: -12.25, r: 47, w: 1.3, d: 0.8 };
  const same = placeRing(f, {}, b.r[0]); ok(same.every((v, k) => Math.abs(v - b.r[0][k]) < 1e-6), `building ${i} moves when nothing changed`);
  const area = footprintArea(b.r), a2 = footprintArea(b.r.map((r) => placeRing(f, rec, r))); ok(Math.abs(a2 / area - 1.04) < 1e-6, `building ${i}: stretched area is off`);
  ok(f.w >= f.d && f.w * f.d > Math.abs(signedArea(b.r[0])) * 0.999, `building ${i}: frame is smaller than the building`);
  const [x, z] = place(f, { r: 90 }, f.x + 10, f.z); ok(Math.abs(x - f.x) < 1e-6 && Math.abs(z - f.z - 10) < 1e-6, `building ${i}: a quarter turn goes the wrong way`);
}
const sq = [0, 0, 10, 0, 10, 10, 0, 10]; ok(ringsOverlap(sq, sq.map((v, i) => (i % 2 ? v : v + 9))), 'overlap missed'); ok(!ringsOverlap(sq, sq.map((v, i) => (i % 2 ? v : v + 10))), 'touching counts as overlap');
ok(ringsOverlap([4, 4, 6, 4, 6, 6, 4, 6], sq) && ringsOverlap(sq, [4, 4, 6, 4, 6, 6, 4, 6]), 'one inside the other is missed');

// Links can hold anything.
ok(sanitize(null) === null && sanitize({ v: 2 }) === null && sanitize('x') === null, 'nonsense is accepted');
const s = sanitize({ v: 1, name: '<img onerror=x>', b: { a: { x: 1e9, z: 2, f: 3.4, evil: 1 }, '__proto__': { x: 1 }, '+1': { x: 1 }, '+2': { ring: [0, 0, 9, 0, 9, 9], use: 'castle' }, '<b>': { x: 1 } }, s: { '+1': { from: 'a' }, q: { x: [['l', 3.2, 1], ['<', 1]] } } });
ok(JSON.stringify(s) === '{"v":1,"name":"img onerror=x","b":{"a":{"z":2,"f":3},"+2":{"ring":[0,0,9,0,9,9]}},"n":{},"s":{}}', `sanitize lets through ${JSON.stringify(s)}`);
// A plan survives the trip through a link, and a broken link is refused.
const { encode, decode } = await import('../src/plan/share.js'), big = { v: 1, name: 'Caf\u00e9 & \u201cGreen\u201d', b: {}, n: { np4bor6: { px: 1.25, pz: -3, c: 4, ctl: 'signal', zebra: 1 } }, s: { eg2yjpq: { mid: [3, -1], x: [['l', 3.05, -1], ['b', 1.8, 1]] }, '+1': { from: 'np4bor6', to: '+1', copy: 'eg2yjpq', line: [0, 0, 5, 5] } } };
for (const [i, b] of data.slice(0, 60).entries()) big.b[`${b.r[0][0]},${b.r[0][1]},${i}`] = { x: i + 1, z: 1.5, r: 45, f: 9 };
const url = encode(big); ok(canon(decode(url)) === canon(big), 'a link gives another plan back'); ok(/^[\w-]+$/.test(url) && url.length < 3000, `a link of 60 changes is ${url.length} characters`);
ok(decode('garbage') === null && decode(url.slice(0, 50)) === null && decode('') === null, 'a broken link is accepted');
console.log(`${n} checks, ${bad} problems`); process.exit(bad ? 1 : 0);
