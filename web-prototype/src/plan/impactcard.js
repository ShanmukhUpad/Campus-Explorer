// The "Today and plan" part of the Plan box: numbers side by side, checks, and the sun map on the ground.

import * as THREE from 'three';
import { sunPosition } from '../sun.js';
import { buildingTotals, streetTotals, crossings, seconds, checks, sunHours } from './impact.js';
import { bounds } from './geom.js';

const $ = (id) => document.getElementById(id), FT = 3.28084, RAD = Math.PI / 180;
const USE = { academic: 'Academic', residential: 'Residential', commercial: 'Commercial', civic: 'Civic', parking: 'Parking', other: 'Other' };
const whole = (v) => Math.round(v).toLocaleString('en-US'), signed = (v, f) => (Math.abs(v) < 0.5 && f === whole ? '0' : `${v > 0 ? '+' : '−'}${f(Math.abs(v))}`);

export function createImpact({ scene, model, layer, streets, zoning, dip, place, date, flyToId, notice }) {
  let before = null, rows = [], list = [], worker = null, wait = 0, job = 0, sunText = '';
  const map = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -16, polygonOffsetUnits: -16, toneMapped: false }));
  map.visible = false; map.renderOrder = 6; const root = new THREE.Group(); root.name = 'sun-map'; root.add(map); scene.add(root);

  function work() {
    before ??= { b: buildingTotals(layer.all(true)), s: streetTotals(streets.todayShape) };
    const b = buildingTotals(layer.all()), s = streetTotals(streets.shape()), B = before.b, S = before.s; rows = [];
    const add = (name, a, c, f, unit, always) => { if (always || Math.abs(c - a) > 1e-6 * Math.max(1, Math.abs(a)) + (f === whole ? 0.5 : 0.005)) rows.push({ name, unit, a: f(a), b: f(c), d: signed(c - a, f), today: a, plan: c }); };
    add('Buildings', B.count, b.count, whole, ''); add('Floor area', B.floor, b.floor, whole, 'm²', true); for (const u of Object.keys(USE)) add(`  ${USE[u]}`, B.use[u] ?? 0, b.use[u] ?? 0, whole, 'm²');
    add('Building footprint', B.footprint, b.footprint, whole, 'm²', true); add('Tallest building', B.tallest, b.tallest, (v) => v.toFixed(1), 'm');
    add('Street surface', S.asphalt, s.asphalt, whole, 'm²', true); add('Bike lanes', S.bike / 1000, s.bike / 1000, (v) => v.toFixed(2), 'km'); add('Car and bus lanes', S.lanes / 1000, s.lanes / 1000, (v) => v.toFixed(2), 'km');
    if (layer.treesLost()) rows.push({ name: 'Trees in the way', unit: '', a: '', b: whole(layer.treesLost()), d: '', today: 0, plan: layer.treesLost() });
    // Every way across a street that got longer or shorter.
    const net = streets.network(), seen = new Set();
    for (const id of streets.shape().nodes.keys()) if (streets.today.nodes.has(id)) {
      const was = new Map(crossings(streets.today, id).map((c) => [c.key, c]));
      for (const c of crossings(net, id)) { const o = was.get(c.key); if (!o || Math.abs(o.w - c.w) < 0.05 || seen.has(c.key)) continue; seen.add(c.key); rows.push({ name: `Crossing ${c.name}`, unit: 'ft', a: (o.w * FT).toFixed(0), b: (c.w * FT).toFixed(0), d: `${signed(seconds(c.w) - seconds(o.w), (v) => v.toFixed(1))} s`, today: o.w * FT, plan: c.w * FT }); }
    }
    const same = new Map(); for (const c of checks({ state: model.state, layer, streets, zoning, dip })) { const q = same.get(c.text); if (q) q.n++; else same.set(c.text, { ...c, n: 1 }); }
    list = [...same.values()].map((c) => (c.n > 1 ? { ...c, text: `${c.text} (${c.n})` } : c));
  }
  function refresh() {
    const any = !model.empty; $('impact').hidden = !any; $('pb-impact').hidden = !any;
    if (!any) { list = []; rows = []; sun(false); return; }
    work();
    const bad = list.filter((c) => c.bad).length; $('pb-impact').textContent = bad ? `Impact · ${bad} to check` : 'Impact'; $('pb-impact').classList.toggle('warn', bad > 0);
    $('impact-rows').replaceChildren(...rows.slice(0, 14).map((r) => { const tr = document.createElement('tr'); for (const [i, t] of [r.unit ? `${r.name}, ${r.unit}` : r.name, r.a, r.b, r.d].entries()) { const c = document.createElement(i ? 'td' : 'th'); c.textContent = t; if (!i && r.name.startsWith('  ')) c.className = 'sub'; tr.append(c); } return tr; }));
    $('impact-checks').replaceChildren(...list.map((c) => { const li = document.createElement('li'); li.className = c.bad ? 'warn' : ''; if (c.id) { const b = document.createElement('button'); b.textContent = c.text; b.title = 'Show it'; b.addEventListener('click', () => flyToId(c.id)); li.append(b); } else li.textContent = c.text; return li; }));
    if ($('sun-map').checked) { clearTimeout(wait); wait = setTimeout(() => sun(true), 500); }
  }

  // ---- Sun map ----
  function sun(on) {
    job++; clearTimeout(wait); map.visible = false; $('sun-out').textContent = ''; $('sun-key').hidden = true; sunText = '';
    if (!on) { $('sun-map').checked = false; return; }
    const day = date(), suns = [], every = 0.25, near = [];
    for (let h = 4; h < 22; h += every) { const p = sunPosition(day, h, place.lat, place.lon); if (p.altitude > 3) suns.push([Math.sin(p.azimuth * RAD), -Math.cos(p.azimuth * RAD), Math.tan(p.altitude * RAD)]); }
    for (const id of Object.keys(model.state.b)) for (const b of [layer.has(id) ? layer.baseOf(id) : null, layer.now(id)]) if (b) { const q = bounds(b.rings[0]); near.push({ x: (q.x0 + q.x1) / 2, z: (q.z0 + q.z1) / 2, r: Math.hypot(q.x1 - q.x0, q.z1 - q.z0) / 2 + Math.min(220, 12 + b.h * 4) }); }
    if (!near.length) { $('sun-out').textContent = 'No building changed, so the sun on the ground stays the same.'; return; }
    const rings = (all) => [...all].flatMap((b) => [[b.rings[0], b.h]]), mine = job, name = day.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
    $('sun-out').textContent = 'Working out the sun…';
    worker ??= new Worker(URL.createObjectURL(new Blob([`const f=${sunHours.toString()};onmessage=(e)=>postMessage({job:e.data.job,out:f(e.data)})`], { type: 'text/javascript' })));
    worker.onmessage = ({ data }) => { if (data.job === job && mine === job) show(data.out, name); };
    worker.onerror = () => { $('sun-out').textContent = 'The sun map could not be worked out.'; };
    worker.postMessage({ job, box: place.box.map((v, i) => v + (i < 2 ? -50 : 50)), cell: 2, today: rings(layer.all(true)), plan: rings(layer.all()), near, suns, every });
  }
  function show(o, name) {
    const px = new Uint8Array(o.w * o.h * 4); // blue: less sun, orange: more
    o.change.forEach((c, i) => { const k = Math.min(1, Math.abs(c) / 4), a = Math.abs(c) < 0.26 ? 0 : 0.25 + 0.6 * k; px.set(c < 0 ? [38, 84, 166] : [245, 150, 30], i * 4); px[i * 4 + 3] = a * 255; });
    const t = new THREE.DataTexture(px, o.w, o.h, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    map.material.map?.dispose(); map.material.map = t; map.material.needsUpdate = true; map.geometry.dispose();
    const W = o.w * o.cell, H = o.h * o.cell; map.geometry = new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2).translate(o.x + W / 2, 0.45, o.z + H / 2); const uv = map.geometry.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, 1 - uv.getY(i));
    map.visible = layer.planOn; $('sun-key').hidden = false;
    sunText = `On ${name}, ${whole(o.less)} m² of ground lose an hour of sun or more${o.less ? ` (up to ${(-o.most).toFixed(1)} h)` : ''} and ${whole(o.more)} m² gain one.`; $('sun-out').textContent = `${sunText} Buildings as plain blocks; trees left out.`;
  }
  $('sun-map').addEventListener('change', (e) => sun(e.target.checked));
  return {
    refresh, root, resun() { if ($('sun-map').checked) sun(true); }, setPlanOn(on) { map.visible = on && $('sun-map').checked && !$('sun-key').hidden; },
    get rows() { return rows; }, get checks() { return list; }, get sunText() { return sunText; }, sunNow: () => sun(true),
  };
}
