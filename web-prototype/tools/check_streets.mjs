// Checks street and intersection shapes without a browser: node tools/check_streets.mjs
// Every outline is a proper ring, streets meet their intersections without gaps, widths match the city's measured
// pavement, and pushing intersections and streets around breaks none of it.
import { readFileSync, existsSync } from 'node:fs';
import { network, shapes, simple, kerbSpan, streetRing } from '../src/plan/streetgeo.js';
import { signedArea, inside, bounds } from '../src/plan/geom.js';
const data = JSON.parse(readFileSync('data/streets.json', 'utf8')); let bad = 0, n = 0; const ok = (t, what) => { n++; if (!t) { if (bad++ < 25) console.log('!', what); } };
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function check(plan, name) {
  const net = network(data, plan), sh = shapes(net);
  for (const [id, j] of sh.nodes) {
    ok(j.ring.every(Number.isFinite) && simple(j.ring), `${name}: junction ${id} crosses itself`); ok(simple(j.kerb), `${name}: kerb of ${id} crosses itself`);
    const a = Math.abs(signedArea(j.ring)), b = Math.abs(signedArea(j.kerb)); ok(a > 4 && b >= a * 0.9, `${name}: junction ${id} is ${a.toFixed(1)} m2, kerb ${b.toFixed(1)}`);
    for (const e of j.ends) { // the cut end of the street is exactly an edge of the junction
      const p = sh.streets.get(e.s.id), q = e.end === 'a' ? p.line[0] : p.line.at(-1), h = e.s.w / 2; const d = Math.hypot(q[0] - e.x, q[1] - e.z); ok(d < 0.01, `${name}: gap of ${d.toFixed(2)} m between ${e.s.id} and ${id}`);
      const near = (x, z) => { let m = 9; for (let i = 0; i < j.ring.length; i += 2) m = Math.min(m, Math.hypot(j.ring[i] - x, j.ring[i + 1] - z)); return m; };
      const met = (x, z) => near(x, z) < 0.05 || inside(j.ring, x, z); // inside: two one-way halves leave side by side
      if (e.s.len > 25) ok(met(q[0] + q[2] * h, q[1] + q[3] * h) && met(q[0] - q[2] * h, q[1] - q[3] * h), `${name}: edge of ${e.s.id} does not meet ${id}`);
    }
  }
  for (const [id, p] of sh.streets) { ok(p.d1 > p.d0 && p.line.every((q) => q.every(Number.isFinite)), `${name}: street ${id} has no length`); ok(Math.abs(kerbSpan(p.s.x).w - p.s.w) < 1e-9, `${name}: ${id} width`); }
  return { net, sh };
}
const { net, sh } = check(undefined, 'today');
const real = data.nodes.filter((q) => !q.rim && sh.nodes.has(q.id));
for (let i = 0; i < 50; i++) { const q = real[Math.floor(rnd() * real.length)]; check({ n: { [q.id]: { px: q.x + rnd() * 50 - 25, pz: q.z + rnd() * 50 - 25, c: rnd() * 20 } }, s: {} }, `moved ${q.id}`); }
for (let i = 0; i < 50; i++) { const s = data.streets[Math.floor(rnd() * data.streets.length)]; check({ n: {}, s: { [s.id]: { mid: [rnd() * 40 - 20, rnd() * 40 - 20], x: [['l', 3, -1], ['m', rnd() * 5 + 0.5], ['l', 3, 1], ['b', 2, 1]] } } }, `bent ${s.id}`); }
for (let i = 0; i < 30; i++) { const q = real[Math.floor(rnd() * real.length)], a = rnd() * 6.283; check({ n: { '+1': { px: q.x + Math.cos(a) * 60, pz: q.z + Math.sin(a) * 60 } }, s: { '+1': { from: q.id, to: '+1' } } }, `new street at ${q.id}`); }
const gone = check({ n: {}, s: { [data.streets[40].id]: { gone: 1 } } }, 'removed'); ok(!gone.net.streets.has(data.streets[40].id), 'a removed street is still there');

// Against the city's outlines: share of our surface that is really paved, and the other way around, on a 1 m grid.
const f = 'tools/.cache/streets/pavement.json';
if (existsSync(f)) {
  const to = ([lon, lat]) => [(lon + 88.2272) * Math.cos((40.1074 * Math.PI) / 180) * 111320, -(lat - 40.1074) * 110540], city = JSON.parse(readFileSync(f, 'utf8')).map((q) => q.geometry.rings.map((r) => r.flatMap(to)));
  const near = [...sh.nodes.values()].filter((j) => j.ends.every((e) => e.s.ws === 'measured')); let both = 0, ours = 0, theirs = 0;
  const boxes = city.map((q) => bounds(q[0])), paved = (x, z) => city.some((q, i) => x > boxes[i].x0 && x < boxes[i].x1 && z > boxes[i].z0 && z < boxes[i].z1 && inside(q[0], x, z) && !q.slice(1).some((h) => inside(h, x, z)));
  for (const j of near) for (let x = j.node.x - 11; x < j.node.x + 12; x += 1) for (let z = j.node.z - 11; z < j.node.z + 12; z += 1) {
    const o = inside(j.ring, x, z) || j.ends.some((e) => inside(streetRing(sh.streets.get(e.s.id), e.s.w / 2), x, z)), c = paved(x, z); both += o && c; ours += o; theirs += c;
  }
  console.log(`${near.length} measured intersections: ${((both / ours) * 100).toFixed(1)}% of ours is paved in the city's outlines, which we cover to ${((both / theirs) * 100).toFixed(1)}%`); ok(both / ours > 0.9 && both / theirs > 0.9, 'shapes differ too much from the city outlines');
}
const t0 = performance.now(); for (let i = 0; i < 20; i++) shapes(network(data)); console.log(`${sh.nodes.size} intersections, ${sh.streets.size} streets, ${((performance.now() - t0) / 20).toFixed(1)} ms to shape all`);
console.log(`${n} checks, ${bad} problems`); process.exit(bad ? 1 : 0);
