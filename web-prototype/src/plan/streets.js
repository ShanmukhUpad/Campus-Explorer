// Draws the streets and lets them be changed: take hold of an intersection and its streets follow, push a street's
// middle to bend it, pull a new street out of an intersection, change its strips on the card (streetcard.js).
// The shapes come from streetgeo.js. Today's network is drawn the same way as the plan's, from data/streets.json.
//
// Lane paint is only drawn where the map says what lanes there are, or where the plan changed them.

import * as THREE from 'three';
import { crafted, inFront, bedGeometry, laidOut, ASPHALT, SLABS } from '../campus.js';
import { bed, kerb, kerbRules } from '../paving.js';
import { network, shapes, kerbSpan, streetRing, coverOf, under, gapAt, along, arms, isWalk, KERB } from './streetgeo.js';
import { nearestOn, bounds, boxesMeet, ringsOverlap, inside, RAD } from './geom.js';
import { dashed } from './buildings.js';
import { knob } from './handles.js';

const TINT = { b: 0x4d8a5f, u: 0x9a4a3c, p: 0x6b7078, m: 0xb5ad9e, t: 0x5d6270, h: 0x62656c, s: 0xd0cbc0, g: 0x8c9a62 };
const WHITE = 0xe9e6dc, YELLOW = 0xd9a93a, REACH = { mouse: 13, touch: 26, hand: 34, wii: 24 };
const PLACE = new THREE.Color();

export function createStreets({ data, drives, model, layer, camera, dom, level, say, trees, unselectBuilding, canEdit, notice, changed }) {
  const root = new THREE.Group(); root.name = 'streets';
  const sheet = (name, m, order = 0) => { const mesh = new THREE.Mesh(new THREE.BufferGeometry(), m); mesh.name = name; mesh.receiveShadow = true; mesh.renderOrder = order; mesh.frustumCulled = false; root.add(mesh); return mesh; };
  const flat = (k) => ({ roughness: 1, side: THREE.DoubleSide, ...inFront(k) });
  const kerbs = sheet('street-kerbs', crafted({ color: 0xb5ad9e, ...flat(4) }, 'diffuseColor.rgb *= 1.0 + 0.1 * (gn(vG.xz * 0.9) - 0.5);'));
  const roads = sheet('street-asphalt', crafted({ color: 0x54575e, ...flat(7) }, ASPHALT));
  // The kerb stones stand up from the flat kerb; the verge is the bit of lawn (or paving) that slopes up to them, in the ground's own material.
  const stones = sheet('street-kerbstones', crafted({ color: 0xb5ad9e, roughness: 1, side: THREE.DoubleSide }, SLABS)), verge = sheet('street-verge', laidOut.soil); let kerbsFor = null;
  const strips = sheet('street-strips', crafted({ color: 0xffffff, vertexColors: true, ...flat(8) }, 'diffuseColor.rgb *= 1.0 + 0.14 * (gn(vG.xz * 1.3) - 0.5);'));
  // Thin paint would flicker from far away, so it fades out before it gets thinner than a pixel.
  const paint = sheet('street-paint', crafted({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, ...flat(10) }, 'diffuseColor.a *= (0.82 + 0.3 * gn(vG.xz * 2.7)) * (1.0 - smoothstep(0.16, 0.55, mpp));'), 1);
  const over = (hex, opacity, k) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -k });
  const glow = sheet('street-selected', over(0xff5f05, 0.95, 13), 4), tint = sheet('street-selected-fill', over(0xff5f05, 0.16, 11), 3), dash = sheet('street-today-outline', over(0xff5f05, 0.85, 12), 4), hit = sheet('street-overlap', over(0xe0202c, 0.75, 14), 5);
  const grip = knob(); grip.visible = false; root.add(grip);

  let planOn = true, held = null, selected = null, net, shape, dirty = false, hot = false;
  const today = network(data), todayShape = shapes(today);
  const plan = () => { if (!planOn) return undefined; const s = { n: { ...model.state.n }, s: { ...model.state.s } }; for (const [p, id, r] of held?.changes ?? []) if (r) s[p][id] = r; else delete s[p][id]; return s; };

  // Driveways and alleys that end on a street: when the street moves away they are made longer to reach it.
  const joins = drives.flatMap(({ p, w }) => [[p[0], p[1]], [p.at(-2), p.at(-1)]].flatMap(([x, z]) => {
    for (const s of today.streets.values()) { const q = nearestOn(s.p, x, z); if (q.d < 1.5) { let d = q.t * Math.hypot(s.p[q.seg * 2 + 2] - s.p[q.seg * 2], s.p[q.seg * 2 + 3] - s.p[q.seg * 2 + 1]); for (let i = 0; i < q.seg; i++) d += Math.hypot(s.p[i * 2 + 2] - s.p[i * 2], s.p[i * 2 + 3] - s.p[i * 2 + 1]); return [{ id: s.id, t: d / s.len, x, z, w }]; } }
    return [];
  }));

  // ---- Drawing ----
  /** Collects flat triangles, always facing up. */
  function heap(y) {
    const pos = [], col = [];
    const tri = (a, b, c, color) => {
      const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0; for (const p of up ? [a, b, c] : [a, c, b]) pos.push(p[0], y, p[1]);
      if (color !== undefined) { PLACE.setHex(color); for (let i = 0; i < 3; i++) col.push(PLACE.r, PLACE.g, PLACE.b); }
    };
    return {
      tri, quad(a, b, c, d, color) { tri(a, b, c, color); tri(a, c, d, color); },
      /** Between two sideways distances along a piece of street. */
      band(line, u, v, color) { for (let i = 0; i + 1 < line.length; i++) { const [x, z, nx, nz] = line[i], [X, Z, NX, NZ] = line[i + 1]; this.quad([x + nx * u, z + nz * u], [X + NX * u, Z + NZ * u], [X + NX * v, Z + NZ * v], [x + nx * v, z + nz * v], color); } },
      ring(r, color) { const p = []; for (let i = 0; i < r.length; i += 2) p.push(new THREE.Vector2(r[i], r[i + 1])); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(p, [])) tri([p[a].x, p[a].y], [p[b].x, p[b].y], [p[c].x, p[c].y], color); },
      into(mesh) {
        mesh.geometry.dispose(); const g = mesh.geometry = new THREE.BufferGeometry(), up = new Float32Array(pos.length); for (let i = 1; i < up.length; i += 3) up[i] = 1;
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(up, 3)); if (col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); mesh.visible = pos.length > 0;
      },
    };
  }
  const cutLine = (s, d0, d1) => { const out = []; for (let k = 0, n = Math.max(1, Math.ceil((d1 - d0) / 3)); k <= n; k++) { const q = along(s.p, d0 + ((d1 - d0) * k) / n); out.push([q[0], q[1], -q[3], q[2]]); } return out; };
  const zebraAt = (s, end) => net.nodes.get(end === 'a' ? s.a : s.b).zebra ?? (end === 'a' ? s.za : s.zb) ?? 0;

  function paintStreet({ s, d0, d1, line }, P, S) {
    const span = kerbSpan(s.x), zebra = (at) => { const w = span.w - 0.5; for (let u = -w / 2 + 0.25; u + 0.4 < w / 2; u += 1.05) P.band(cutLine(s, at, at + 2.6), u, u + 0.5, WHITE); };
    const za = zebraAt(s, 'a') && d1 - d0 > 9, zb = zebraAt(s, 'b') && d1 - d0 > 9; if (za) zebra(d0 + 0.8); if (zb) zebra(d1 - 3.4);
    for (const t of s.zm ?? []) if (t * s.len > d0 + 5 && t * s.len < d1 - 5) zebra(t * s.len - 1.3);
    let u = -span.w / 2 - span.left; const known = s.redrawn || s.ws === 'plan' || (s.xs === 'osm' && s.lm !== 0), from = d0 + (za ? 4.4 : 0.6), to = d1 - (zb ? 4.4 : 0.6);
    const inner = to - from > 2 ? cutOf(line, s, from, to) : null;
    s.x.forEach((p, i) => {
      const v = u + p[1], next = s.x[i + 1];
      // Strips the plan changed are shown in colour, so a proposal reads at a glance. Medians and walks always are.
      if ('msg'.includes(p[0]) || (s.redrawn && TINT[p[0]])) S.band(line, u, v, TINT[p[0]]);
      if (next && known && inner && !isWalk(p) && !isWalk(next)) {
        const pair = p[0] + next[0], both = 'ltu'.includes(p[0]) && 'ltu'.includes(next[0]), facing = both && (p[2] ?? 0) !== (next[2] ?? 0);
        if (pair.includes('m') || pair === 'lh' || pair === 'hl') { /* the kerb or the bare edge says it */ }
        else if (facing) { P.band(inner, v - 0.17, v - 0.06, YELLOW); if (!pair.includes('t')) P.band(inner, v + 0.06, v + 0.17, YELLOW); }
        else if (both) for (let d = from; d + 3 < to; d += 9) P.band(cutLine(s, d, d + 3), v - 0.06, v + 0.06, WHITE);
        else P.band(inner, v - 0.06, v + 0.06, WHITE);
      }
      u = v;
    });
  }
  const cutOf = (line, s, a, b) => [cutLine(s, a, a + 0.01)[0], ...line.filter((q) => q[4] > a && q[4] < b), cutLine(s, b - 0.01, b).at(-1)];

  function draw() {
    dirty = false; net = network(data, plan()); shape = shapes(net);
    const K = heap(0.045), R = heap(0.1), S = heap(0.106), P = heap(0.112), D = []; // see the heights in campus.js
    for (const n of shape.nodes.values()) { K.ring(n.kerb); R.ring(n.ring); }
    for (const p of shape.streets.values()) { const h = p.s.w / 2, k = kerbSpan(p.s.x); K.band(p.line, -h - k.left - KERB, h + k.right + KERB); R.band(p.line, -h, h); paintStreet(p, P, S); }
    for (const j of joins) {
      const s = net.streets.get(j.id); if (!s?.moved) continue; const q = along(s.p, j.t * s.len), dx = q[0] - j.x, dz = q[1] - j.z, l = Math.hypot(dx, dz); if (l < 0.3) continue;
      const line = [[j.x, j.z, -dz / l, dx / l], [q[0], q[1], -dz / l, dx / l]]; R.band(line, -j.w / 2, j.w / 2); K.band(line, -j.w / 2 - KERB, j.w / 2 + KERB);
    }
    K.into(kerbs); R.into(roads); S.into(strips); P.into(paint); raiseKerbs();
    // Where things are today, under everything that moved or went.
    if (planOn) {
      for (const [id, p] of todayShape.streets) { const s = net.streets.get(id); if (!s || s.moved || s.redrawn) dashed(streetRing(p, p.s.w / 2), D, 0.5, 2.2, 1.6); }
      for (const [id, n] of todayShape.nodes) if (net.nodes.get(id).x !== n.node.x || net.nodes.get(id).z !== n.node.z) dashed(n.ring, D, 0.5, 2.2, 1.6);
    }
    dash.geometry.dispose(); dash.geometry = new THREE.BufferGeometry(); dash.geometry.setAttribute('position', new THREE.Float32BufferAttribute(D, 3)); dash.visible = D.length > 0;
    mark();
  }
  /** Kerb stones along every street and around every corner. They take a moment to work out, so they stay away while something is being moved. */
  function raiseKerbs() {
    const show = !held; stones.visible = verge.visible = show; const key = JSON.stringify(plan() ?? 0); if (!show || key === kerbsFor) return; kerbsFor = key;
    const list = [...shape.streets.values()], own = new Map(list.map((p, i) => [p, i])), rules = kerbRules(laidOut.walks, laidOut.drives, list.map((p) => p.s)), A = bed(), B = bed();
    for (const p of list) { const h = p.s.w / 2, k = kerbSpan(p.s.x); for (const [m, tight] of [[1, k.right > 0], [-1, k.left > 0]]) kerb(A, B, p.line.map(([x, z, nx, nz]) => [x + nx * h * m, z + nz * h * m, nx * m, nz * m]), rules, { own: own.get(p), tight }); }
    for (const n of shape.nodes.values()) for (const c of n.corners) kerb(A, B, c, rules);
    for (const [m, q] of [[stones, A], [verge, { pos: B.pos, up: B.up }]]) { m.geometry.dispose(); m.geometry = bedGeometry(q); }
  }
  function mark() {
    const G = heap(0.2);
    if (selected && !ringsOf(selected).length) selected = null;
    const edge = []; if (selected) for (const r of ringsOf(selected)) { G.ring(r); dashed(r, edge, 0.9, 1e9, 0, 0.21); }
    G.into(tint); glow.geometry.dispose(); glow.geometry = new THREE.BufferGeometry(); glow.geometry.setAttribute('position', new THREE.Float32BufferAttribute(edge, 3)); glow.visible = edge.length > 0;
    const red = []; if (planOn) for (const r of clashing().rings) dashed(r, red, 1.8, 1e9, 0, 0.4); // around every building a changed street runs into
    hit.geometry.dispose(); hit.geometry = new THREE.BufferGeometry(); hit.geometry.setAttribute('position', new THREE.Float32BufferAttribute(red, 3)); hit.visible = red.length > 0;
  }
  const ringsOf = (sel) => { const p = sel.kind === 'n' ? shape.nodes.get(sel.id)?.ring : shape.streets.get(sel.id) && streetRing(shape.streets.get(sel.id), shape.streets.get(sel.id).s.w / 2); return p ? [p] : []; };

  // ---- Buildings in the way ----
  /** Buildings that changed streets run into, leaving out those that touch the street in today's map already. */
  function clashing() {
    const out = { ids: new Set(), rings: [] }, look = [];
    for (const [id, p] of shape.streets) if (p.s.moved || p.s.redrawn || p.s.fresh) { const was = todayShape.streets.get(id) ?? todayShape.streets.get(model.state.s[id]?.copy); look.push([coverOf(p), was && coverOf(was)]); }
    for (const [id, n] of shape.nodes) if (n.node.changed || n.ends.some((e) => e.s.moved || e.s.redrawn || e.s.fresh)) look.push([n.kerb, todayShape.nodes.get(id)?.kerb]);
    if (!look.length) return out;
    const all = [...layer.all()].map((b) => [b, bounds(b.rings[0])]);
    for (const [ring, was] of look) { const box = bounds(ring); for (const [b, bb] of all) if (boxesMeet(box, bb) && ringsOverlap(b.rings[0], ring, 0.4) && !(was && ringsOverlap(layer.baseOf(b.id, model.state.b[b.id]).rings[0], was, 0.4))) { if (!out.ids.has(b.id)) out.rings.push(b.rings[0]); out.ids.add(b.id); } }
    return out;
  }
  layer.alsoClear(() => {
    const out = [];
    for (const p of shape.streets.values()) if (p.s.moved || p.s.redrawn || p.s.fresh) { const r = coverOf(p); out.push({ box: bounds(r), hit: (x, z) => inside(r, x, z) }); }
    for (const n of shape.nodes.values()) if (n.node.changed) out.push({ box: bounds(n.kerb), hit: (x, z) => inside(n.kerb, x, z) });
    return out;
  });

  // ---- Records ----
  const r2 = (v) => Number(v.toFixed(2)), baseNode = (id) => data.nodes.find((n) => n.id === id);
  function nodeRec(id, patch) {
    const b = baseNode(id), r = { ...(model.state.n[id] ?? {}), ...patch }; for (const k of Object.keys(r)) if (r[k] === undefined) delete r[k]; if ('px' in r) { r.px = r2(r.px); r.pz = r2(r.pz); if (b && Math.hypot(r.px - b.x, r.pz - b.z) < 0.02) { delete r.px; delete r.pz; } }
    if (b && r.c === b.r) delete r.c; if (b && r.ctl === (b.c || 'none')) delete r.ctl;
    return Object.keys(r).length ? r : null;
  }
  function streetRec(id, patch) {
    const b = data.streets.find((s) => s.id === id), r = { ...(model.state.s[id] ?? {}), ...patch };
    if (r.mid) { r.mid = r.mid.map(r2); if (Math.hypot(...r.mid) < 0.05) delete r.mid; }
    if (r.x) { r.x = r.x.map((s) => (s[2] ? [s[0], r2(s[1]), s[2]] : [s[0], r2(s[1])])); if (b && JSON.stringify(r.x) === JSON.stringify(b.x.map((s) => (s[2] ? s : [s[0], s[1]])))) delete r.x; }
    for (const k of Object.keys(r)) if (r[k] === undefined) delete r[k];
    return Object.keys(r).length ? r : null;
  }
  const freeIds = (part, n) => { const out = []; for (let i = 1; out.length < n; i++) if (!model.state[part][`+${i}`]) out.push(`+${i}`); return out; };
  /** Cuts a street in two at a new intersection: the changes to make, and the new intersection's id. */
  function split(id, x, z, node, ids) {
    const s = net.streets.get(id), q = nearestOn(s.p, x, z), i = (q.seg + 1) * 2, r = model.state.s[id] ?? {}, keep = {};
    if (data.streets.some((b) => b.id === id)) keep.copy = id; else if (r.copy) keep.copy = r.copy; if (r.x) keep.x = r.x; if (r.name) keep.name = r.name;
    const cut = (l) => l.map(r2), at = [r2(q.x), r2(q.z)];
    return [['n', node, { px: at[0], pz: at[1] }], ['s', id, id[0] === '+' ? null : { gone: 1 }],
      ['s', ids[0], { from: s.a, to: node, ...keep, line: cut([...s.p.slice(0, i), ...at]) }], ['s', ids[1], { from: node, to: s.b, ...keep, line: cut([...at, ...s.p.slice(i)]) }]];
  }

  // ---- Taking hold ----
  function hold(changes, x, y, text) {
    held = { changes }; dirty = true; const c = clashing(); // of the last picture: one frame behind is fine
    if (text) say(x, y, c.ids.size ? `${text} · runs into ${[...c.ids].map((i) => layer.now(i)?.name || 'a building')[0]}` : text, c.ids.size > 0);
  }
  const finish = () => { const h = held; held = null; say(null); if (h) model.set(h.changes); draw(); changed(); };
  const abandon = () => { held = null; say(null); draw(); changed(); };

  function nodeItem(id) {
    const n = net.nodes.get(id), x0 = n.x, z0 = n.z, b = baseNode(id); let p0 = null;
    const others = arms(net).get(id).map(({ s, end }) => net.nodes.get(end === 'a' ? s.b : s.a));
    const lines = others.flatMap((p, i) => others.slice(i + 1).filter((q) => { const c = ((p.x - x0) * (q.x - x0) + (p.z - z0) * (q.z - z0)) / (Math.hypot(p.x - x0, p.z - z0) * Math.hypot(q.x - x0, q.z - z0) || 1); return c < -0.85; }).map((q) => [p.x, p.z, q.x, q.z]));
    return {
      id, street: true, begin() { select({ kind: 'n', id }); },
      press(p) { p0 = p; },
      move(x, y, mods = {}) {
        const p = level(x, y); if (!p) return; let X = x0 + p.x - p0.x, Z = z0 + p.z - p0.z;
        if (!mods.alt) { if (b && Math.hypot(X - b.x, Z - b.z) < 1.5) { X = b.x; Z = b.z; } else for (const l of lines) { const q = nearestOn(l, X, Z); if (q.d < 2) { X = q.x; Z = q.z; break; } } } // in line with the streets on both sides
        hold([['n', id, nodeRec(id, { px: X, pz: Z })]], x, y, b ? `${Math.hypot(X - b.x, Z - b.z).toFixed(1)} m from today` : `${Math.hypot(X - x0, Z - z0).toFixed(1)} m`);
      },
      end: finish, cancel: abandon,
    };
  }
  function streetItem(id) {
    const s = net.streets.get(id), start = model.state.s[id]?.mid ?? [0, 0]; let p0 = null, t = 0.5, nx = 0, nz = 0;
    return {
      id, street: true, begin() { select({ kind: 's', id }); },
      press(p) { p0 = p; const q = nearestOn(s.p, p.x, p.z), a = q.a * RAD; nx = -Math.sin(a); nz = Math.cos(a); let d = 0; for (let i = 0; i < q.seg; i++) d += Math.hypot(s.p[i * 2 + 2] - s.p[i * 2], s.p[i * 2 + 3] - s.p[i * 2 + 1]); d += Math.hypot(q.x - s.p[q.seg * 2], q.z - s.p[q.seg * 2 + 1]); t = Math.min(0.75, Math.max(0.25, d / s.len)); },
      move(x, y, mods = {}) {
        const p = level(x, y); if (!p) return; const u = (p.x - p0.x) * nx + (p.z - p0.z) * nz;
        if (mods.shift) { // the whole street sideways, with both its intersections
          const c = [s.a, s.b].filter((k) => !net.nodes.get(k).rim).map((k) => { const n = model.state.n[k], b = baseNode(k), X = n?.px ?? b.x, Z = n?.pz ?? b.z; return ['n', k, nodeRec(k, { px: X + nx * u, pz: Z + nz * u })]; });
          hold(c, x, y, `moved ${Math.abs(u).toFixed(1)} m`); return;
        }
        const k = 4 * t * (1 - t); let m = [start[0] + (nx * u) / k, start[1] + (nz * u) / k]; if (!mods.alt && Math.hypot(...m) < 1.5) m = [0, 0];
        hold([['s', id, streetRec(id, { mid: m })]], x, y, Math.hypot(...m) ? `bent ${Math.hypot(...m).toFixed(1)} m` : 'as it runs today');
      },
      end: finish, cancel: abandon,
    };
  }
  /** Pulling a new street out of an intersection. Its end joins whatever it is dropped on. */
  function pullItem(from) {
    let ok = false;
    return {
      id: from, street: true, now: true, begin() { hot = true; },
      move(x, y) {
        const p = level(x, y), a = net.nodes.get(from); if (!p) return; const [n] = freeIds('n', 1), ids = freeIds('s', 3), far = Math.hypot(p.x - a.x, p.z - a.z); ok = far > 14;
        if (!ok) { hold([], x, y, 'Pull further to start a street'); return; }
        const was = held; held = null; if (was) draw(); const u = under(net, shape, p.x, p.z, 4); // look at what is there without the street being drawn
        const near = [...shape.nodes.values()].find((q) => q.node.id !== from && Math.hypot(q.node.x - p.x, q.node.z - p.z) < 14), end = near?.node.id ?? (u?.node !== from ? u?.node : null);
        const s = u?.street && !end ? net.streets.get(u.street) : null; let changes, text;
        if (end) { changes = [['s', ids[0], { from, to: end }]]; text = 'joins the intersection'; }
        else if (s && s.a !== from && s.b !== from) { changes = [...split(u.street, p.x, p.z, n, ids.slice(1)), ['s', ids[0], { from, to: n }]]; text = `joins ${s.n || 'the street'}`; }
        else { changes = [['n', n, { px: r2(p.x), pz: r2(p.z) }], ['s', ids[0], { from, to: n }]]; text = `${far.toFixed(0)} m new street`; }
        hold(changes, x, y, text); this.made = ids[0];
      },
      end() { hot = false; if (!ok) { abandon(); return; } finish(); select({ kind: 's', id: this.made }); }, cancel() { hot = false; abandon(); },
    };
  }

  // ---- The one handle: pull out a street (intersection) or bend it (street) ----
  const V = new THREE.Vector3();
  const spot = () => {
    if (!selected || held || !planOn || !canEdit()) return null;
    if (selected.kind === 's') { const s = net.streets.get(selected.id), q = along(s.p, s.len / 2); return [q[0], q[1]]; }
    const n = net.nodes.get(selected.id), a = gapAt(net, selected.id), d = 14; return [n.x + Math.cos(a) * d, n.z + Math.sin(a) * d];
  };
  function gripAt(x, y, src) {
    const p = spot(); if (!p) return false; V.set(p[0], 0.8, p[1]).project(camera); const r = dom.getBoundingClientRect();
    return V.z < 1 && Math.hypot(r.left + ((V.x + 1) / 2) * r.width - x, r.top + ((1 - V.y) / 2) * r.height - y) < (REACH[src] ?? 14);
  }
  const slackAt = (p, src) => (src === 'mouse' || !src ? 0 : camera.position.distanceTo(p) * 0.012);
  const at = (x, y, src) => { const p = level(x, y); return p && p.x > data.box[0] && p.x < data.box[2] && p.z > data.box[1] && p.z < data.box[3] ? [under(net, shape, p.x, p.z, slackAt(p, src)), p] : [null, p]; };

  // ---- Selecting ----
  function select(sel) {
    if (sel) unselectBuilding();
    selected = sel && (sel.kind === 'n' ? shape.nodes.has(sel.id) : shape.streets.has(sel.id)) ? sel : null; if (!selected && dirty && sel) selected = sel;
    mark(); changed();
  }
  const nameOf = (sel, short) => {
    if (sel.kind === 's') { const s = net.streets.get(sel.id); return s?.n || (s?.ws === 'plan' ? 'New street' : 'Unnamed street'); }
    const names = [...new Set((arms(net).get(sel.id) ?? []).map(({ s }) => s.n).filter(Boolean))].map((n) => (short ? n.replace(/^(North|South|East|West) /, '') : n)), one = [...new Set(names)];
    return one.length > 1 ? `${one[0]} & ${one[1]}` : one.length ? `${one[0]}: intersection` : 'Intersection';
  };

  const api = {
    root, network: () => net, shape: () => shape, today, todayShape, clashing, select, nameOf, nodeRec, streetRec, gapAt, split, freeIds,
    get selected() { return selected; }, get held() { return held; },
    get planOn() { return planOn; },
    grab(x, y, src, turn) {
      if (turn === 'first') { if (!gripAt(x, y, src)) return null; const p = level(x, y); if (!p) return null; if (selected.kind === 'n') return pullItem(selected.id); const it = streetItem(selected.id); it.press(p); it.now = true; return it; }
      const [u, p] = at(x, y, src); if (!u) return null;
      const it = u.node ? nodeItem(u.node) : streetItem(u.street); it.press(p); it.now = selected?.id === (u.node ?? u.street); it.click = true; return it;
    },
    click(x, y, src) { const [u] = at(x, y, src); select(u ? { kind: u.node ? 'n' : 's', id: u.node ?? u.street } : null); return !!u; },
    /** What the tooltip says about the street or handle under the pointer. */
    tip(x, y, src) { if (gripAt(x, y, src)) { hot = true; return selected.kind === 'n' ? 'Pull out a new street' : 'Bend the street'; } hot = !!held; const [u] = at(x, y, src); return u ? nameOf({ kind: u.node ? 'n' : 's', id: u.node ?? u.street }, true) : null; },
    remove() {
      if (!selected || !planOn) return false; const { kind, id } = selected, n = nameOf(selected); let list = [];
      if (kind === 's') list = [['s', id, id[0] === '+' ? null : { gone: 1 }]];
      else { list = arms(net).get(id).map(({ s }) => ['s', s.id, s.id[0] === '+' ? null : { gone: 1 }]); if (id[0] === '+') list.push(['n', id, null]); }
      select(null); model.set(list); notice(kind === 's' ? `${n} removed from the plan. Undo brings it back.` : `${n} removed with its ${list.length} streets. Undo brings them back.`); return true;
    },
    sync() { draw(); if (selected && !ringsOf(selected).length) { selected = null; } },
    setPlanOn(on) { planOn = on; draw(); },
    lines: () => [...net.streets.values()].map((s) => s.p),
    tick() {
      if (dirty) { draw(); changed(); }
      const p = spot(); grip.visible = !!p; if (p) { grip.position.set(p[0], 0.8, p[1]); grip.userData.fit(camera, dom, hot); }
    },
  };
  draw();
  return api;
}
