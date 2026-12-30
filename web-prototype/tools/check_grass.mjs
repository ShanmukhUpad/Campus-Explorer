// Checks src/grass.js without a browser: node tools/check_grass.mjs
// Around a few hundred places no blade stands on a path, street, building, water or the terrace, nor on bare paving in the
// aerial photo; again after moving a building and a street, and after taking both back. The test does its own geometry.
import * as esbuild from 'esbuild';
import { rmSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const entry = `export * as THREE from 'three'; export { createGrass, TONE } from './src/grass.js'; export { buildGround, buildBuildings } from './src/campus.js'; export { readRoofs } from './src/roofs.js'; export { addNew } from './src/newbuildings.js';
  export { buildTrees } from './src/trees.js'; export { buildTerrace } from './src/terrace.js'; export { buildPorch, underPorch } from './src/porch.js'; export { buildCourtyard } from './src/courtyard.js'; export { readCreek } from './src/creek.js'; export { COURT } from './src/foundfacades.js'; export { PLOTS } from './src/morrow.js'; export { default as SIGNS } from './data/signs.json';
  export { createBuildingLayer } from './src/plan/buildings.js'; export { network, shapes, coverOf } from './src/plan/streetgeo.js'; export { nearestOn, insideFootprint, inside, bounds } from './src/plan/geom.js';
  export { default as data } from './data/campus.json'; export { default as roofs } from './data/roofs.bin.gz'; export { default as treeData } from './data/trees_lidar.bin.gz'; export { default as groundData } from './data/ground.bin.gz'; export { default as creekData } from './data/creek.bin.gz'; export { default as hollows } from './data/hollows.bin.gz'; export { default as streetData } from './data/streets.json';`;
await esbuild.build({ stdin: { contents: entry, resolveDir: '.' }, bundle: true, format: 'esm', outfile: '.check_grass.mjs', loader: { '.gz': 'binary', '.woff2': 'binary' }, logLevel: 'error' });
const m = await import(pathToFileURL('.check_grass.mjs')); rmSync('.check_grass.mjs');
// trees.js paints its leaves on a canvas, which node doesn't have: one that takes every call and draws nothing.
globalThis.document ??= { createElement: () => { const c = { getContext: () => new Proxy({}, { get: (o, k) => o[k] ?? (k === 'getImageData' || k === 'createImageData' ? (...a) => ({ data: new Uint8ClampedArray(a.at(-2) * a.at(-1) * 4) }) : k === 'canvas' ? c : () => ({ addColorStop() {} })) }) }; return c; } };
const { THREE, data, streetData } = m; let bad = 0, n = 0; const ok = (t, what) => { n++; if (!t && bad++ < 25) console.log('!', what); };
let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// The painted lawn and the blades must take their tone from the same noise.
const plain = (s) => s.replace(/\s+/g, ' ').trim(); ok(plain(readFileSync('src/campus.js', 'utf8')).includes(plain(m.TONE)), 'LAWN in src/campus.js changed: copy its first lines to TONE in src/grass.js');

// The same campus the app builds, without drawing it.
const creek = m.readCreek(m.creekData, m.hollows), ground = { ...m.buildGround(data, m.groundData, creek, m.underPorch, new Set(streetData.drop)), terrace: m.buildTerrace(), porch: m.buildPorch(), courtyard: m.buildCourtyard(creek.dip) };
const buildings = m.buildBuildings(data, m.addNew(data, m.readRoofs(m.roofs, data.buildings))), trees = m.buildTrees(m.treeData, creek.dip), layer = m.createBuildingLayer({ group: buildings, data, trees });
let plan; const net = () => m.network(streetData, plan), streets = { network: net, shape: () => m.shapes(net()), today: m.network(streetData) };
const camera = new THREE.PerspectiveCamera(40, 0.74, 0.25, 20000), world = { camera, renderer: { getDrawingBufferSize: (v) => v.set(698, 940) }, scene: new THREE.Scene(), data, box: data.box, buildings, trees, ground, layer, streets, groundAt: creek.dip, green: ground.base.userData.green, wake() {} };
let t0 = performance.now(); const grass = m.createGrass(world), born = performance.now() - t0;

const [X0, Z0, X1, Z1] = data.box, drop = new Set(streetData.drop), roads = data.roads.filter((r, i) => !drop.has(i));
// Everything paved, exactly as it is drawn: the triangles of the walks, drives, their edges and the rails, by squares of 8 m.
const paved = new Map(), square = (x, z) => Math.floor(x / 8) * 4096 + Math.floor(z / 8);
for (const k of ['paths', 'roads', 'kerbs', 'rail', 'bridges']) {
  const g = ground[k]?.geometry, p = g?.attributes.position; if (!p) continue; const at = (i) => (g.index ? g.index.getX(i) : i);
  for (let i = 0; i < (g.index?.count ?? p.count); i += 3) {
    const t = [0, 1, 2].flatMap((c) => [p.getX(at(i + c)), p.getZ(at(i + c))]), b = m.bounds(t); if (Math.abs((t[2] - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (t[3] - t[1])) < 1e-6) continue;
    for (let a = Math.floor(b.x0 / 8); a <= b.x1 / 8; a++) for (let c = Math.floor(b.z0 / 8); c <= b.z1 / 8; c++) { const q = a * 4096 + c; if (!paved.has(q)) paved.set(q, []); paved.get(q).push(t); }
  }
}
const near = (b, x, z, r) => x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r;
function lawnAt(x, z) { // 0..1 in the photo map, or a mapped lawn
  const g = world.green, a = (x - g.x0) / g.cell - 0.5, b = (z - g.z0) / g.cell - 0.5, p = Math.floor(a), q = Math.floor(b), u = a - p, v = b - q, at = (i, j) => g.data[j * g.nx + i] / 255;
  return (at(p, q) * (1 - u) + at(p + 1, q) * u) * (1 - v) + (at(p, q + 1) * (1 - u) + at(p + 1, q + 1) * u) * v;
}
/** All blades within 1.5 m of (x, z), each tested against everything around. Returns how many there are. */
function look(x, z, when) {
  const blades = grass.bladesNear(x, z, 1.5), R = 3, houses = [...layer.all()].filter((b) => near(m.bounds(b.rings[0]), x, z, R)), sh = streets.shape();
  const covers = [...[...sh.streets.values()].map(m.coverOf), ...[...sh.nodes.values()].map((q) => q.kerb)].filter((r) => near(m.bounds(r), x, z, R)), waters = data.water.filter((w) => near(m.bounds(w[0]), x, z, R)), lawns = data.grass.filter((g) => near(m.bounds(g[0]), x, z, R));
  for (let i = 0; i < blades.length; i += 2) {
    const [bx, bz] = [blades[i], blades[i + 1]], at = `${when}: a blade at ${bx.toFixed(2)}, ${bz.toFixed(2)}`;
    ok(!paved.get(square(bx, bz))?.some((t) => m.inside(t, bx, bz)), `${at} stands on a path or road`); ok(!m.PLOTS.some(([a, b, c, d]) => bx > a && bx < c && bz > b && bz < d), `${at} stands in the corn`);
    ok(!covers.some((r) => m.inside(r, bx, bz)), `${at} stands on a street`); ok(!houses.some((b) => m.insideFootprint(b.rings, bx, bz)), `${at} stands in a building`);
    ok(!waters.some((w) => m.insideFootprint(w, bx, bz)), `${at} stands in water`); ok(!(bx > -784 && bx < -711 && bz > 829 && bz < 972), `${at} stands on the stadium turf`);
    ok(!m.SIGNS.signs.some((s) => { const a = (s.turn * Math.PI) / 180, dx = bx - s.x, dz = bz - s.z; return Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) < 1.25 && Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) < 0.24; }), `${at} stands under a building sign`);
    const [cx0, cx1, cz0, cz1] = m.COURT.box; ok(!(bx > cx0 && bx < cx1 && bz > cz0 && bz < cz1), `${at} stands over the sunken court`); ok(Math.hypot(bx - 1.55, bz - 122.19) > 10.9 || bz > 123, `${at} stands on the terrace`); ok(!m.underPorch(bx, bz), `${at} stands on the porch`);
    const valley = creek.blocks.has(`${Math.floor(bx / 12)},${Math.floor(bz / 12)}`); if (!valley) ok(lawnAt(bx, bz) > 0.42 || lawns.some((g) => m.insideFootprint(g, bx, bz)), `${at} stands on bare paving`);
    else { const a = Math.floor(bx / creek.cell), b = Math.floor(bz / creek.cell), w = creek.at('water', a, b, 32767); ok(w === 32767 || creek.dip(bx, bz) > w / 100 - 0.05, `${at} stands in the creek`); }
  }
  return blades.length / 2;
}
const spots = []; // half of them beside a path or road, where mistakes show, the rest anywhere
while (spots.length < 160) spots.push([X0 + rnd() * (X1 - X0), Z0 + rnd() * (Z1 - Z0)]);
while (spots.length < 320) { const r = roads[Math.floor(rnd() * roads.length)], k = Math.floor(rnd() * (r.p.length / 2 - 1)) * 2, t = rnd(), x = r.p[k] + (r.p[k + 2] - r.p[k]) * t, z = r.p[k + 1] + (r.p[k + 3] - r.p[k + 1]) * t; spots.push([x + rnd() * 4 - 2, z + rnd() * 4 - 2]); }
for (const k of creek.blocks.values()) if (rnd() < 0.08) spots.push([(k.i + rnd()) * 12, (k.j + rnd()) * 12]);
for (const p of [[-6, 118], [8, 113], [18, -413], [-745, 900], [-712, 960], [0, 297], [200, -731], [90, 280], [112, 330]]) spots.push(p);
for (const s of m.SIGNS.signs) if (rnd() < 0.35) spots.push([s.x, s.z]);
let green = 0, blades = 0; for (const [x, z] of spots) { const c = look(x, z, 'today'); blades += c; green += c > 0; }
console.log(`${spots.length} places, grass at ${green}, ${blades.toLocaleString()} blades looked at`); ok(green > spots.length * 0.3, 'hardly any grass anywhere');
ok(look(-20, 0, 'the Quad') + look(20, 40, 'the Quad') > 5000, 'the Main Quad has no lawn');

// Moving a building onto the Quad and away again; the place it leaves is grass only where the data says so.
const big = [...layer.all()].filter((b) => b.area > 500 && b.area < 3000 && Math.hypot(b.base.frame.x, b.base.frame.z) < 500).slice(0, 12), nothing = { b: {}, n: {}, s: {} };
for (const b of big) {
  const f = b.base.frame, rec = { x: -f.x, z: 10 - f.z, r: rnd() * 90 }; const before = grass.bladesNear(f.x, f.z, 1.5).length, quad = grass.bladesNear(0, 10, 1.5).length;
  layer.sync({ ...nothing, b: { [b.id]: rec } }); grass.sync(); const inside = m.insideFootprint(layer.now(b.id).rings, 0, 10);
  for (let k = 0; k < 6; k++) { const r = layer.now(b.id).rings[0], j = Math.floor(rnd() * (r.length / 2)) * 2; look(r[j] + rnd() - 0.5, r[j + 1] + rnd() - 0.5, `${b.name || 'a building'} moved`); look(b.rings[0][j], b.rings[0][j + 1], `left by ${b.name || 'a building'}`); }
  layer.sync(nothing); grass.sync(); ok(grass.bladesNear(f.x, f.z, 1.5).length === before && grass.bladesNear(0, 10, 1.5).length === quad, `${b.name}: taking the move back does not bring the same grass back`);
  void inside;
}
// Moving intersections, with the streets that meet there.
for (let i = 0; i < 6; i++) {
  const q = streetData.nodes.filter((p) => !p.rim)[Math.floor(rnd() * 250)]; plan = { n: { [q.id]: { px: q.x + 25, pz: q.z - 18 } }, s: {} }; grass.sync();
  for (let k = 0; k < 6; k++) look(q.x + 25 * rnd() + rnd() * 12 - 6, q.z - 18 * rnd() + rnd() * 12 - 6, 'intersection moved'); plan = undefined; grass.sync();
}
// Cost of walking: 12 m/s along the Quad, one update per frame.
for (let i = 0; i < 300 && (grass.field.follow(0, -100, 1), grass.field.pending); i++); const cost = []; let most = 0;
for (let i = 0; i < 900; i++) {
  camera.position.set(Math.sin(i / 90) * 30, 1.7, -100 + i * 0.2); camera.lookAt(Math.sin(i / 60) * 90, 1, 200); camera.updateMatrixWorld(); const t = performance.now(); grass.update(camera); cost.push(performance.now() - t);
  most = Math.max(most, grass.sets.reduce((s, g) => s + g.geometry.instanceCount * (g.geometry.index.count / 3), 0));
}
const narrow = most; camera.aspect = 1.8; camera.updateProjectionMatrix(); camera.position.set(-20, 1.7, 0); let wide = 0; for (let i = 0; i < 24; i++) { camera.lookAt(-20 + Math.sin(i / 3.8) * 90, -12, Math.cos(i / 3.8) * 90); camera.updateMatrixWorld(); for (let k = 0; k < 200 && (grass.update(camera), grass.field.pending); k++); wide = Math.max(wide, grass.sets.reduce((s, g) => s + g.geometry.instanceCount * (g.geometry.index.count / 3), 0)); } most = wide;
cost.sort((a, b) => a - b); console.log(`made in ${born.toFixed(0)} ms; walking at 12 m/s: ${cost[450].toFixed(2)} ms per frame, worst ${cost.at(-1).toFixed(2)} (99%: ${cost[890].toFixed(2)}), at most ${Math.round(narrow / 1000)}k triangles in an upright window, ${Math.round(wide / 1000)}k in a wide one`); ok(most < 400000, 'too many triangles');
camera.position.y = 300; camera.updateMatrixWorld(); t0 = performance.now(); for (let i = 0; i < 1000; i++) grass.update(camera); console.log(`from table height ${(performance.now() - t0).toFixed(3)} microseconds per frame`); ok(grass.sets.every((g) => !g.visible), 'blades are drawn from table height');
console.log(`${n.toLocaleString()} checks, ${bad} problems`); process.exit(bad ? 1 : 0);
