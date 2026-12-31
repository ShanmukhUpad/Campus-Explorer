// Checks walk mode without a browser: node tools/check_walk.mjs
// Thousands of random steps around real buildings, also moved, turned, stretched, copied and new ones: never inside one, no wall jumped over even
// at a run with a slow computer, sliding along walls works, terraces and bridges carry you, and Esc gives back exactly the view you left.
import * as esbuild from 'esbuild';
import { rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const entry = `export { createFooting, createWalk, EYE } from './src/walk.js'; export { pressed } from './src/keys.js'; export { createModel } from './src/plan/model.js'; export { createBuildingLayer } from './src/plan/buildings.js';
  export { insideFootprint, bounds, crossing, frameOf } from './src/plan/geom.js'; export { buildBuildings, buildGround } from './src/campus.js'; export { readRoofs } from './src/roofs.js'; export { addNew } from './src/newbuildings.js'; export { readCreek } from './src/creek.js';
  export { buildTerrace } from './src/terrace.js'; export { buildPorch, underPorch } from './src/porch.js'; export { buildCourtyard } from './src/courtyard.js'; export { COURT } from './src/foundfacades.js'; export * as THREE from 'three';
  export { default as data } from './data/campus.json'; export { default as streets } from './data/streets.json'; export { HEDGES } from './src/morrow.js'; export { default as roofs } from './data/roofs.bin.gz'; export { default as creek } from './data/creek.bin.gz'; export { default as hollows } from './data/hollows.bin.gz'; export { default as green } from './data/ground.bin.gz';`;
await esbuild.build({ stdin: { contents: entry, resolveDir: '.' }, bundle: true, format: 'esm', outfile: '.check_walk.mjs', loader: { '.gz': 'binary', '.woff2': 'binary' }, logLevel: 'error' });
const m = await import(pathToFileURL('.check_walk.mjs')).finally(() => rmSync('.check_walk.mjs'));
const { THREE, insideFootprint, bounds, crossing } = m, data = m.data;
let bad = 0, n = 0; const ok = (t, what) => { n++; if (!t && bad++ < 25) console.log('!', what); };
let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---- The campus as the app builds it ----
const creek = m.readCreek(m.creek, m.hollows), group = m.buildBuildings(data, m.addNew(data, m.readRoofs(m.roofs, data.buildings)));
const ground = { ...m.buildGround(data, m.green, creek, m.underPorch, new Set(m.streets.drop)), terrace: m.buildTerrace(), porch: m.buildPorch(), courtyard: m.buildCourtyard(creek.dip) };
const model = m.createModel(), layer = m.createBuildingLayer({ group, data, trees: { userData: { setHidden: () => 0 } } }); model.on((s) => layer.sync(s));
const base = { layer, ground, groundAt: creek.dip, data, box: data.box }, foot = m.createFooting(base);
let t = performance.now(); foot.build(); const first = performance.now() - t; t = performance.now(); foot.build();
console.log(`${foot.size.solids.toLocaleString()} solid outlines, ${foot.size.walls.toLocaleString()} walls, ${foot.size.floors.toLocaleString()} triangles to stand on. Read in ${first.toFixed(0)} ms, again after a change in ${(performance.now() - t).toFixed(0)} ms`);

const idOf = (name) => layer.ids[data.buildings.findIndex((b) => b.n === name)];
/** Everything that stands now, except what is open underneath (canopies, the library's plaza). */
const outlines = () => [...layer.all(!layer.planOn)].map((s) => ({ s, box: bounds(s.rings[0]) }));
const OPEN = new Set(['Kavita and Lalit Bahl Smart Bridge', 'McFarland Memorial Bell Tower', 'Archives and Special Collections Facility']), openKind = (s) => { const b = data.buildings[s.base.i >= 0 ? s.base.i : s.base.from]; return !s.block && !!b && (['roof', 'shelter'].includes(b.k) || OPEN.has(b.n) || (b.r[0][0] === -1199.6 && b.r[0][1] === -927.3)); };

// ---- Random walks ----
let steps = 0, moved = 0, spent = 0;
/** Walks at `speed` with frames of `dt` seconds and compares every frame with the outlines themselves, not with the search grid. */
function wander(start, frames, speed, dt, what) {
  const near = outlines().filter((o) => !openKind(o.s) && o.box.x0 - 400 < start.x && o.box.x1 + 400 > start.x && o.box.z0 - 400 < start.z && o.box.z1 + 400 > start.z);
  const p = { ...start }; let a = rnd() * 6.283;
  for (let i = 0; i < frames; i++) {
    if (rnd() < 0.06) a = rnd() * 6.283; else a += (rnd() - 0.5) * 0.2;
    const { x, z } = p, q = { ...p }, dx = Math.cos(a) * speed * dt, dz = Math.sin(a) * speed * dt, t0 = performance.now(); foot.move(p, dx, dz); spent += performance.now() - t0; steps++;
    const d = Math.hypot(p.x - x, p.z - z); moved += d; ok(d <= speed * dt * 1.35 + 0.01, `${what}: jumped ${d.toFixed(2)} m`); ok(Number.isFinite(p.foot), `${what}: no ground`);
    const k = Math.ceil((speed * dt) / 0.15 - 1e-9), way = [[x, z]]; for (let c = 0; c < k; c++) { foot.move(q, dx / k, dz / k); way.push([q.x, q.z]); } // the same frame in the short pieces it is made of
    ok(Math.hypot(q.x - p.x, q.z - p.z) < 1e-6, `${what}: pieces and whole frame differ`);
    for (const { s, box } of near) {
      if (Math.max(x, p.x) < box.x0 - 2 || Math.min(x, p.x) > box.x1 + 2 || Math.max(z, p.z) < box.z0 - 2 || Math.min(z, p.z) > box.z1 + 2) continue;
      ok(!insideFootprint(s.rings, p.x, p.z), `${what}: inside ${s.name ?? s.id} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
      for (const r of s.rings) for (let k = 0, j = r.length - 2; k < r.length; j = k, k += 2) {
        if (Math.min(r[j], r[k]) > Math.max(x, p.x) + 1.5 || Math.max(r[j], r[k]) < Math.min(x, p.x) - 1.5 || Math.min(r[j + 1], r[k + 1]) > Math.max(z, p.z) + 1.5 || Math.max(r[j + 1], r[k + 1]) < Math.min(z, p.z) - 1.5) continue;
        for (let c = 1; c < way.length; c++) ok(!crossing(...way[c - 1], ...way[c], r[j], r[j + 1], r[k], r[k + 1]), `${what}: went through a wall of ${s.name ?? s.id}`);
      }
    }
    ok(p.x > data.box[0] && p.x < data.box[2] && p.z > data.box[1] && p.z < data.box[3], `${what}: left the model`);
  }
  return p;
}
const near = (id, r = 0) => { const s = layer.now(id, layer.planOn ? undefined : null), b = bounds(s.rings[0]); return foot.nearest(b.x0 - r + rnd() * (b.x1 - b.x0 + 2 * r), b.z0 - r + rnd() * (b.z1 - b.z0 + 2 * r)); };
function around(ids, what, frames = 160) { for (const id of ids) for (const [speed, dt] of [[8, 1 / 60], [16, 0.1]]) { const p = near(id, 3); ok(p && !foot.inside(p.x, p.z), `${what}: no free spot beside ${id}`); if (p) wander(p, frames, speed, dt, what); } }
const some = Array.from({ length: 60 }, () => layer.ids[Math.floor(rnd() * layer.ids.length)]), names = ['Lincoln Hall', 'Foellinger Auditorium', 'Illini Union', 'Altgeld Hall', 'Engineering Hall', 'Main Library', 'State Farm Center'].map(idOf).filter(Boolean);
around([...names, ...some], 'today');

// Moved, turned, stretched, taller, copied, new, and removed buildings.
const LINCOLN = idOf('Lincoln Hall'), there = near(LINCOLN);
model.set([...some.slice(0, 25).map((id) => ['b', id, { x: rnd() * 80 - 40, z: rnd() * 80 - 40, r: rnd() * 180 }]), ...some.slice(25, 40).map((id) => ['b', id, { w: 0.6 + rnd(), d: 0.6 + rnd(), f: 1 + Math.floor(rnd() * 9), x: rnd() * 20 }]),
  ['b', '+1', { ring: [-20, -20, 20, -20, 20, 10, -20, 10], f: 4, use: 'academic' }], ['b', '+2', { copy: LINCOLN, x: 60, z: 5, r: 31 }], ['b', LINCOLN, { gone: 1 }]]);
foot.build(); ok(foot.inside(0, -5), 'the new building is not solid');
const was = data.buildings.find((b) => b.n === 'Lincoln Hall'), mid = m.frameOf(was.r[0]); let through = { ...foot.nearest(mid.x, mid.z) }; ok(insideFootprint(was.r, through.x, through.z) || Math.hypot(through.x - mid.x, through.z - mid.z) < 45, 'cannot stand where a removed building was');
around([...some.slice(0, 40), '+1', '+2'], 'plan');
const off = foot.nearest(0, -5); ok(off && !foot.inside(off.x, off.z) && Math.hypot(off.x, off.z + 5) < 25, 'no way out of a building dropped on you');
layer.setPlanOn(false); foot.build(); ok(!foot.inside(0, -5) && foot.free(0, -5), 'Today still has the new building'); around([LINCOLN, some[0]], 'Today while planning');
layer.setPlanOn(true); while (model.undo()); foot.build(); ok(there && foot.clear(there.x, there.z), 'undo leaves other walls');

// ---- Sliding ----
let slid = 0, tried = 0, least = 1;
for (const id of [...names, ...some]) {
  const r = layer.now(id).rings[0]; for (let k = 0, j = r.length - 2; k < r.length; j = k, k += 2) {
    const l = Math.hypot(r[k] - r[j], r[k + 1] - r[j + 1]); if (l < 14) continue;
    const ux = (r[k] - r[j]) / l, uz = (r[k + 1] - r[j + 1]) / l; let nx = -uz, nz = ux; if (insideFootprint([r], r[j] + ux * 5 + nx * 0.2, r[j + 1] + uz * 5 + nz * 0.2)) { nx = -nx; nz = -nz; }
    const p = { x: r[j] + ux * 3 + nx * 0.6, z: r[j + 1] + uz * 3 + nz * 0.6 }; let clear = true; for (let a = 3; a < 11; a += 0.4) clear &&= foot.free(r[j] + ux * a + nx * 0.6, r[j + 1] + uz * a + nz * 0.6); if (!clear) continue; // something else stands there
    p.foot = foot.height(p.x, p.z); p.land = true; const x0 = p.x, z0 = p.z; for (let i = 0; i < 60; i++) foot.move(p, (ux - nx) * 0.7071 * 4 / 60, (uz - nz) * 0.7071 * 4 / 60); // one second, at 45 degrees into the wall
    const along = (p.x - x0) * ux + (p.z - z0) * uz; tried++; least = Math.min(least, along / 2.83); if (along > 2.4) slid++; else if (slid < tried - 5) ok(false, `slides only ${along.toFixed(2)} m along ${layer.now(id).name ?? id}`);
  }
}
ok(tried > 50 && slid === tried, `slides along ${slid} of ${tried} walls`);

// ---- Heights and ways ----
/** Walks through a list of places and says how close to the last one it came, and the lowest and highest ground on the way. */
function route(pts, speed = 8) {
  const [x, z] = pts[0], p = { x, z, foot: foot.height(x, z), land: true }; p.land = p.foot === creek.dip(x, z); let lo = p.foot, hi = p.foot, stepUp = 0;
  for (const [X, Z] of pts.slice(1)) for (let i = 0; i < 900; i++) { const dx = X - p.x, dz = Z - p.z, d = Math.hypot(dx, dz); if (d < 0.3) break; const k = Math.min(1, (speed / 60) / d), y = p.foot; foot.move(p, dx * k, dz * k); stepUp = Math.max(stepUp, Math.abs(p.foot - y)); lo = Math.min(lo, p.foot); hi = Math.max(hi, p.foot); }
  return { gap: Math.hypot(pts.at(-1)[0] - p.x, pts.at(-1)[1] - p.z), lo, hi, stepUp, p };
}
let w = route([[18.2, -412], [18.2, -416], [18.2, -422]]); ok(w.gap < 0.4 && Math.abs(w.p.foot + 0.83) < 0.05, `Engineering Hall: stair and porch, ended ${w.gap.toFixed(1)} m away at height ${w.p.foot.toFixed(2)}`);
w = route([[18.2, -422], [18.2, -436]]); ok(w.p.z > -429.6, `Engineering Hall: walked through the railing to ${w.p.z.toFixed(1)}`);
w = route([[1.5, 118], [1.5, 100]]); ok(w.p.z > 111.6 && w.p.foot > 0.1, `Foellinger terrace: walked through the railing to ${w.p.z.toFixed(1)}`);
w = route([[31, 118], [31, 125.6], [20, 125.6], [1.5, 120]]); ok(w.gap < 0.5, `Foellinger terrace: cannot be reached, stops ${w.gap.toFixed(1)} m short`);
let crossed = 0, spans = 0; // every footbridge: from the middle of the deck along the mapped paths to level ground on both sides, then walked from end to end
const net = new Map(), key = (x, z) => `${x.toFixed(1)},${z.toFixed(1)}`, link = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) { const k = key(...p); if (!net.has(k)) net.set(k, []); net.get(k).push(q); } };
const cut = (r) => { const pts = []; for (let i = 0; i + 3 < r.length; i += 2) { const k = Math.max(1, Math.round(Math.hypot(r[i + 2] - r[i], r[i + 3] - r[i + 1]))); for (let q = 0; q < k; q++) pts.push([r[i] + ((r[i + 2] - r[i]) * q) / k, r[i + 1] + ((r[i + 3] - r[i + 1]) * q) / k]); } pts.push([r.at(-2), r.at(-1)]); return pts; };
const decks = []; for (const r of data.roads) if (r.t === 'path') { const pts = cut(r.p); pts.forEach((p, i) => { if (i) link(pts[i - 1], p); }); let run = []; for (const p of [...pts, null]) if (p && creek.dip(...p) < -1.6) run.push(p); else { if (run.length > 3) decks.push(run[run.length >> 1]); run = []; } }
/** The shortest way along the paths from a to level ground, not starting towards `not`. */
function bank(a, not) { const back = new Map([[key(...a), null]]), todo = [a]; for (const p of todo) { if (creek.dip(...p) > -0.15 && p !== a) { const way = []; for (let q = p; q; q = back.get(key(...q))) way.push(q); return way.reverse(); } for (const q of net.get(key(...p)) ?? []) if (!back.has(key(...q)) && !(not && p === a && key(...q) === key(...not))) { back.set(key(...q), p); todo.push(q); } if (todo.length > 900) break; } return null; }
const done = []; for (const d of decks) {
  if (done.some((q) => Math.hypot(q[0] - d[0], q[1] - d[1]) < 9)) continue; const one = bank(d), two = one && bank(d, one[1]); if (!two || m.underPorch(...one.at(-1)) || m.underPorch(...two.at(-1))) continue;
  const line = [...one.slice(1).reverse(), ...two]; if (!line.every(([x, z]) => foot.clear(x, z))) continue; done.push(d); spans++; w = route(line);
  if (w.gap < 0.8 && w.stepUp < 0.61) crossed++; else console.log(`  bridge at ${d.map((v) => v.toFixed(0))}: ${w.gap.toFixed(1)} m short, lowest ${w.lo.toFixed(1)}`);
}
ok(spans > 2 && crossed === spans, `${crossed} of ${spans} bridges can be crossed`);
let deep = null; for (const k of creek.blocks.values()) if (!deep && k.i * 12 > 60 && k.i * 12 < 200 && Math.min(...k.dip) < -350) deep = [k.i * 12 + 6, k.j * 12 + 6]; // down in the creek: there must be a way out
const out = deep && foot.nearest(...deep); let up = -99; if (out) for (let a = 0; a < 16; a++) { const p = { ...out }; for (let i = 0; i < 700; i++) foot.move(p, Math.cos(a * 0.393) * 4 / 60, Math.sin(a * 0.393) * 4 / 60); up = Math.max(up, p.foot); } ok(!out || up > -0.6, `stuck in the creek at ${up.toFixed(1)} m`);
let gates = 0; m.HEDGES.forEach((a, i) => { // the hedge round the Morrow Plots: nobody in it or through it, but its openings let you through both ways
  const cx = (a[0] + a[2]) / 2, cz = (a[1] + a[3]) / 2, alongX = a[2] - a[0] > a[3] - a[1], ux = alongX ? 0 : 1, uz = alongX ? 1 : 0, half = (alongX ? a[3] - a[1] : a[2] - a[0]) / 2; ok(!foot.free(cx, cz), `hedge ${i} can be stood in`);
  const p = { ...foot.nearest(cx - ux * (half + 2), cz - uz * (half + 2)) }; for (let k = 0; k < 150; k++) foot.move(p, ux * 0.2, uz * 0.2); ok((p.x - cx) * ux + (p.z - cz) * uz < -half - 0.3, `walked through hedge ${i}`);
  for (const b of m.HEDGES) for (const s of [0, 1]) { // the next piece in the same line, with room for a person in between
    const gap = b[s] - a[s + 2]; if (gap < 1 || gap > 8 || Math.abs(a[1 - s] - b[1 - s]) > 0.5 || Math.abs(a[3 - s] - b[3 - s]) > 0.5) continue; gates++; const mid = a[s + 2] + gap / 2, across = (a[1 - s] + a[3 - s]) / 2, at = (d) => (s ? [across + d, mid] : [mid, across + d]);
    for (const d of [-1, 1]) { const q = { ...foot.nearest(...at(-4 * d)) }, [tx, tz] = at(4 * d); for (let k = 0; k < 200; k++) foot.move(q, Math.sign(Math.round(tx - q.x)) * 0.07, Math.sign(Math.round(tz - q.z)) * 0.07); ok(Math.hypot(q.x - tx, q.z - tz) < 0.8, `opening at ${at(0).map((v) => v.toFixed(0))} is shut: stops ${Math.hypot(q.x - tx, q.z - tz).toFixed(1)} m short`); } }
});
ok(gates > 1, `${gates} openings in the hedge`);
let kerbs = 0; for (const q of m.streets.streets) { // straight over 200 streets, kerbs and all: level, and at full speed
  if (kerbs >= 200) break; const i = (q.p.length >> 2) * 2 - 2; if (i < 0) continue; const l = Math.hypot(q.p[i + 2] - q.p[i], q.p[i + 3] - q.p[i + 1]) || 1, x = (q.p[i] + q.p[i + 2]) / 2, z = (q.p[i + 1] + q.p[i + 3]) / 2, ux = -(q.p[i + 3] - q.p[i + 1]) / l, uz = (q.p[i + 2] - q.p[i]) / l;
  let clear = true; for (let d = -12; d <= 12; d += 0.4) clear &&= foot.free(x + ux * d, z + uz * d); if (!clear || Math.abs(x) > 1500 || creek.dip(x, z) < 0) continue; kerbs++; const p = { ...foot.nearest(x - ux * 11, z - uz * 11) }, x0 = p.x, z0 = p.z; let bump = 0;
  for (let k = 0; k < 150; k++) { const y = p.foot; foot.move(p, (ux * 8) / 60, (uz * 8) / 60); bump = Math.max(bump, Math.abs(p.foot - y)); } ok(bump < 0.02 && Math.abs(Math.hypot(p.x - x0, p.z - z0) - 20) < 0.05, `crossing ${q.n || q.id}: bump of ${bump.toFixed(2)} m, went ${Math.hypot(p.x - x0, p.z - z0).toFixed(1)} of 20 m`); }
ok(kerbs > 100, `only ${kerbs} streets crossed`);
const [cx0, cx1, cz0, cz1] = m.COURT.box, pit = foot.nearest((cx0 + cx1) / 2, (cz0 + cz1) / 2); ok(pit && foot.height(pit.x, pit.z) > -0.1 && !(pit.x > cx0 && pit.x < cx1 && pit.z > cz0 && pit.z < cz1), 'a click into the library\u2019s sunken court does not end beside it');
for (let i = 0; i < 12; i++) { const a = i * 0.5236, p = wander({ ...foot.nearest((cx0 + cx1) / 2 + Math.cos(a) * 18, (cz0 + cz1) / 2 + Math.sin(a) * 18) }, 300, 12, 0.1, 'library plaza'); ok(p.foot > -5 && !(p.x > cx0 && p.x < cx1 && p.z > cz0 && p.z < cz1), 'fell into the library\u2019s court'); }
const roofs = data.buildings.filter((b) => ['roof', 'shelter'].includes(b.k) && b.r[0].length < 14).map((b) => m.frameOf(b.r[0])); ok(roofs.filter((f) => { const p = foot.nearest(f.x, f.z); return p && Math.hypot(p.x - f.x, p.z - f.z) < 2; }).length > roofs.length * 0.7, 'open canopies block');

// ---- The mode itself, on a made-up page ----
const el = () => ({ dataset: { label: 'Walk' }, textContent: 'Table help', hidden: true, style: {}, classList: { set: new Set(), toggle(c, on) { on ? this.set.add(c) : this.set.delete(c); } }, attr: {}, setAttribute(k, v) { this.attr[k] = v; }, addEventListener() {}, firstElementChild: { style: {} } });
const page = {}, keys = []; globalThis.document = { getElementById: (id) => (page[id] ??= el()), querySelector: () => null, body: el() };
globalThis.window = { matchMedia: () => ({ matches: false }), addEventListener(e, f) { if (e === 'keydown') keys.push(f); }, innerWidth: 1600, innerHeight: 900 };
const camera = new THREE.PerspectiveCamera(40, 16 / 9, 5, 20000), controls = { target: new THREE.Vector3(-8, 0, -28), enabled: true, enableDamping: true, update() { camera.lookAt(this.target); } }; camera.position.set(-265, 300, 470); controls.update(); camera.updateMatrixWorld();
const ray = new THREE.Raycaster(), level = (x, y, h = 0) => { camera.updateMatrixWorld(); ray.setFromCamera(new THREE.Vector2((x / 1600) * 2 - 1, 1 - (y / 900) * 2), camera); const v = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), new THREE.Vector3()); return v && v.distanceTo(camera.position) < 8000 ? v : null; };
let over = false, hit = null, said = ''; const pointer = { busy: false, dragging: false, look: null, cancel() {} }, view = {};
const walk = m.createWalk({ ...base, camera, controls, view, pointer, dom: el(), level, editor: { model, armed: null, arm() {} }, streets: { network: () => ({ streets: new Map() }) }, notice: (s) => { said = s; }, wake() {}, overlayOn: () => over, stopFlight() {}, pickAt: () => hit });
const from = () => [...camera.position.toArray(), ...controls.target.toArray(), ...camera.quaternion.toArray(), camera.fov], start = from(), run = (s, dt = 1 / 60) => { for (let k = 0; k < s / dt; k++) walk.tick(dt); }, esc = () => keys.forEach((f) => f({ key: 'Escape' }));
const same = () => { const e = from(); return e.length === start.length && e.every((v, i) => v === start[i]); }, dist = () => camera.position.distanceTo(controls.target);
ok(!walk.click(800, 450, 'mouse'), 'a click is used without the button'); walk.arm(true); ok(walk.armed && page.walk.attr['aria-pressed'] === 'true', 'the button does not arm'); esc(); ok(!walk.armed && same(), 'Esc while choosing');
walk.arm(true); ok(walk.click(800, 450, 'mouse') && walk.on && !controls.enabled && pointer.look, 'the click does not start walking'); run(1.3);
ok(Math.abs(camera.position.y - m.EYE) < 0.35 && Math.abs(dist() - 30) < 1e-6 && camera.position.distanceTo(new THREE.Vector3(-8, 1.7, -28)) < 4, `lands at ${camera.position.toArray().map((v) => v.toFixed(1))}`);
const lookDir = () => camera.getWorldDirection(new THREE.Vector3()), d0 = lookDir(); ok(Math.abs(Math.atan2(d0.x, d0.z) - Math.atan2(257, -498)) < 0.02, 'looks another way than before'); const p0 = camera.position.clone(); m.pressed.held.add('fwd'); run(2); m.pressed.held.clear(); const gone = camera.position.clone().sub(p0); ok(Math.abs(gone.length() - 16) < 1.6 && gone.normalize().dot(d0) > 0.99, 'walks another way than it looks');
run(1); const still = from(); run(0.5); ok(from().every((v, i) => v === still[i]), 'never comes to rest'); // or the picture would be drawn for ever
pointer.look(300, 0); run(1); const d1 = lookDir(); ok(d1.x * d0.z - d1.z * d0.x < -0.1, 'dragging right does not turn right'); pointer.look(0, -5000); run(1); ok(lookDir().y < 0.97 && lookDir().y > 0.9, 'looks too far up');
model.set([['b', '+9', { ring: [me().x - 12, me().z - 9, me().x + 12, me().z - 9, me().x + 12, me().z + 9, me().x - 12, me().z + 9], f: 3 }]]); walk.sync(); ok(!foot.inside(me().x, me().z) && !walk.footing.inside(me().x, me().z) && walk.on && said.includes('stepped aside'), 'left inside a building put on top of you');
model.undo(); walk.sync(); esc(); ok(walk.on, 'no way back shown'); run(1.3); ok(!walk.on && same() && controls.enabled && !pointer.look, 'Esc does not return to the same view');
hit = { object: { userData: { id: LINCOLN }, matrixWorld: new THREE.Matrix4() }, face: { normal: { y: 1 } }, point: new THREE.Vector3() }; walk.arm(true); walk.click(1, 1, 'mouse'); run(1.3); { const s = layer.now(LINCOLN), v = lookDir(); let faces = 0; for (let k = 1; k < 60; k++) if (insideFootprint(s.rings, camera.position.x + v.x * k, camera.position.z + v.z * k)) faces = faces || k; ok(faces > 4 && faces < 45 && !insideFootprint(s.rings, camera.position.x, camera.position.z), `in front of Lincoln Hall: wall ${faces} m ahead`); }
over = true; walk.tick(1 / 60); ok(!walk.on && same(), 'the photo view does not end walking'); walk.arm(true); ok(!walk.armed, 'walking starts in the photo view');
function me() { return walk.me; }

console.log(`${steps.toLocaleString()} frames, ${(moved / 1000).toFixed(1)} km walked, ${((spent / steps) * 1000).toFixed(1)} µs each. ${slid} of ${tried} walls slid along (least ${(least * 100).toFixed(0)}% of full speed), ${crossed} of ${spans} bridges and ${kerbs} streets crossed, ${gates} hedge openings, out of the creek from ${out?.foot.toFixed(1)} m`);
console.log(`${n.toLocaleString()} checks, ${bad} problems`); process.exit(bad ? 1 : 0);
