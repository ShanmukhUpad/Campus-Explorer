// Draws the plan's buildings on top of today's campus.
//
// The campus is one big mesh. A building that changes is taken out of it (its slice of corners shrinks to a point) and drawn
// as a mesh of its own: the same walls and roof when it only moved or turned, or a plain card block with floor lines once its
// height or footprint changed, because then its photo front is no longer true. Undo puts the slice back exactly as it was.

import * as THREE from 'three';
import { crafted, CATEGORY_STYLE } from '../campus.js';
import { frameOf, footprintArea, placeFootprint, bounds, boxesMeet, ringsOverlap, insideFootprint, RAD } from './geom.js';

export const NEW_STOREY = 3.5; // meters a floor in new buildings: an assumption, said so on the card
const DEG = (r) => -r * RAD; // records turn clockwise on the map, three.js the other way

/** Ids that survive a new data bake: where the footprint starts plus its size. */
function makeIds(list) {
  const seen = new Map();
  return list.map((b) => {
    let k = `${b.r[0][0]},${b.r[0][1]},${Math.round(footprintArea(b.r))}`;
    const n = seen.get(k) ?? 0; seen.set(k, n + 1);
    return n ? `${k}#${n}` : k;
  });
}

const BLOCK = /* glsl */`
  vec3 face = normalize(cross(dFdx(vG), dFdy(vG)));
  float wallish = 1.0 - smoothstep(0.3, 0.6, abs(face.y)), k = vG.y / uStorey, e = min(fract(k), 1.0 - fract(k)) * uStorey;
  float line = (1.0 - smoothstep(0.07, 0.10 + mpp, e)) * wallish * step(0.4, vG.y) * (1.0 - smoothstep(0.5, 1.6, mpp));
  diffuseColor.rgb *= 1.0 - 0.42 * line;
  diffuseColor.rgb *= 1.0 + 0.05 * (gn(vG.xz * 0.8 + vG.y) - 0.5);`;

export function createBuildingLayer({ group, data, trees }) {
  const merged = group.userData.merged, ids = makeIds(data.buildings), index = new Map(ids.map((id, i) => [id, i]));
  const { start } = merged.userData, A = merged.geometry.attributes, slices = ['normal', 'aBuild', 'aWall', 'aPane', 'color'];
  const base = new Map(); // id -> what the building is before any change
  const shown = new Map(); // id -> { rec, mesh, standIn } for everything the plan changes
  const root = new THREE.Group(); root.name = 'plan-buildings';
  let mode = 'painted', planOn = true, state = { b: {} };
  data.buildings.forEach((b, i) => { group.children[i].userData.id = ids[i]; });

  function baseOf(id, rec) {
    if (base.has(id)) return base.get(id);
    let b = null;
    if (index.has(id)) {
      const i = index.get(id), d = data.buildings[i], standIn = group.children[i];
      b = { id, i, rings: d.r, frame: frameOf(d.r[0]), h: d.h, f: d.f ?? Math.max(1, Math.round(d.h / 3.5)), knownFloors: !!d.f, storey: 0, use: d.c, name: d.n, standIn, geometry: standIn.geometry };
      b.storey = Math.min(6, Math.max(2.6, d.h / b.f));
    } else if (rec?.copy && index.has(rec.copy)) { const o = baseOf(rec.copy); b = { ...o, id, from: o.i, i: -1, standIn: null }; }
    else if (rec?.ring) { b = { id, i: -1, rings: [rec.ring], frame: frameOf(rec.ring), h: 0, f: rec.f ?? 1, knownFloors: true, storey: NEW_STOREY, use: rec.use ?? 'other', name: rec.name ?? 'New building', fresh: true }; }
    if (b) base.set(id, b);
    return b;
  }
  const sizeChanged = (b, rec) => b.fresh || (rec.w ?? 1) !== 1 || (rec.d ?? 1) !== 1 || (rec.f !== undefined && rec.f !== b.f);
  const heightOf = (b, rec) => (rec?.f !== undefined && (b.fresh || rec.f !== b.f) ? rec.f * b.storey : b.fresh ? b.f * b.storey : b.h);

  /** The building as it stands in this plan: footprint, height, floors, use. Null when it is gone. */
  function now(id, rec = state.b[id]) {
    const b = baseOf(id, rec);
    if (!b || rec?.gone) return null;
    const rings = rec ? placeFootprint(b.frame, rec, b.rings) : b.rings;
    return { id, rings, h: heightOf(b, rec), f: rec?.f ?? b.f, use: rec?.use ?? b.use, name: rec?.name ?? b.name, area: footprintArea(rings), block: !!rec && sizeChanged(b, rec), base: b };
  }

  function hideSlice(i, hidden) {
    const p = A.position, s = start[i], e = start[i + 1], own = group.children[i].userData.shape.attributes.position.array;
    if (hidden) p.array.fill(0, s * 3, e * 3); else p.array.set(own, s * 3);
    p.addUpdateRange(s * 3, (e - s) * 3); p.needsUpdate = true;
  }
  function realMesh(b) {
    const i = b.i >= 0 ? b.i : b.from, s = start[i], e = start[i + 1], g = new THREE.BufferGeometry();
    g.setAttribute('position', b.geometry.attributes.position);
    for (const k of slices) g.setAttribute(k, new THREE.BufferAttribute(A[k].array.slice(s * A[k].itemSize, e * A[k].itemSize), A[k].itemSize));
    const m = new THREE.Mesh(g, merged.material);
    m.userData.slice = [s, e];
    return m;
  }
  const blockColor = (use) => (mode === 'type' ? CATEGORY_STYLE[use].wall : 0xf1ece1);
  function blockMesh(b, use) {
    const storey = { type: 'float', value: b.storey };
    const m = new THREE.Mesh(new THREE.BufferGeometry(), crafted({ color: blockColor(use), roughness: 0.94 }, BLOCK, { uStorey: storey }));
    m.userData.block = use;
    return m;
  }
  function blockGeometry(rings, h) {
    const pts = rings.map((r) => { const q = []; for (let i = 0; i < r.length; i += 2) q.push(new THREE.Vector2(r[i], -r[i + 1])); return q; });
    const shape = new THREE.Shape(pts[0]); shape.holes = pts.slice(1).map((p) => new THREE.Path(p));
    return new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.5, h), bevelEnabled: false }).rotateX(-Math.PI / 2);
  }
  const matrixOf = (b, rec, lift = 0) => new THREE.Matrix4().makeTranslation(b.frame.x + (rec.x ?? 0), lift, b.frame.z + (rec.z ?? 0))
    .multiply(new THREE.Matrix4().makeRotationY(DEG(rec.r ?? 0))).multiply(new THREE.Matrix4().makeTranslation(-b.frame.x, 0, -b.frame.z));
  const setMatrix = (m, M) => { m.matrixAutoUpdate = false; m.matrix.copy(M); m.matrixWorldNeedsUpdate = true; m.updateMatrixWorld(true); };
  const IDENTITY = new THREE.Matrix4();

  function drop(id) {
    const s = shown.get(id);
    if (!s) return;
    shown.delete(id);
    if (s.mesh) { root.remove(s.mesh); s.mesh.geometry.dispose(); if (s.mesh.userData.block) s.mesh.material.dispose(); }
    const b = base.get(id);
    if (b.i >= 0) {
      hideSlice(b.i, false);
      const u = b.standIn.userData; delete u.now; delete u.gone; b.standIn.geometry = u.shape; setMatrix(b.standIn, IDENTITY);
    } else if (s.standIn) { group.remove(s.standIn); base.delete(id); }
  }

  /** Shows one building as its record says. `lift` raises it a little while it is held. */
  function show(id, rec, lift = 0) {
    const b = baseOf(id, rec);
    if (!b) return;
    let s = shown.get(id);
    if (!s) {
      s = { mesh: null, standIn: b.standIn };
      if (b.i >= 0) hideSlice(b.i, true);
      else { s.standIn = new THREE.Mesh(b.geometry ?? new THREE.BufferGeometry(), group.children[0].material); s.standIn.visible = false; s.standIn.userData = { ...(b.from >= 0 ? group.children[b.from].userData : {}), id, shape: b.geometry, name: b.name, category: b.use, added: true }; group.add(s.standIn); }
      shown.set(id, s);
    }
    s.rec = rec;
    const u = s.standIn.userData;
    u.gone = !!rec.gone;
    if (rec.gone) { if (s.mesh) { root.remove(s.mesh); s.mesh = null; } return; }
    const st = now(id, rec), block = st.block;
    if (!s.mesh || !!s.mesh.userData.block !== block) {
      if (s.mesh) { root.remove(s.mesh); s.mesh.geometry.dispose(); }
      s.mesh = block ? blockMesh(b, st.use) : realMesh(b);
      Object.assign(s.mesh, { castShadow: true, receiveShadow: true, name: `plan ${id}` });
      root.add(s.mesh);
    }
    if (block) {
      s.mesh.geometry.dispose(); s.mesh.geometry = blockGeometry(st.rings, st.h);
      s.mesh.userData.block = st.use; s.mesh.material.color.setHex(blockColor(st.use));
      s.standIn.geometry = s.mesh.geometry; setMatrix(s.standIn, IDENTITY);
      setMatrix(s.mesh, new THREE.Matrix4().makeTranslation(0, lift, 0));
    } else {
      s.standIn.geometry = b.geometry; const M = matrixOf(b, rec); setMatrix(s.standIn, M);
      setMatrix(s.mesh, lift ? matrixOf(b, rec, lift) : M);
    }
    u.now = { name: st.name, height: st.h, floors: st.f, area: st.area, category: st.use, block, fresh: !!b.fresh, moved: Math.hypot(rec.x ?? 0, rec.z ?? 0), turned: rec.r ?? 0 };
  }

  /** Makes the picture match a plan. Only records that differ are touched. */
  function sync(next) {
    state = next;
    const want = planOn ? next.b : {};
    for (const id of [...shown.keys()]) if (!want[id]) drop(id);
    for (const [id, rec] of Object.entries(want)) if (shown.get(id)?.rec !== rec) show(id, rec);
    marks(); clearTrees();
  }

  // ---- Where things really stand: a dashed outline on the ground under everything that moved, changed or went ----
  const dash = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xff5f05, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -12 }));
  dash.name = 'plan-today-outline'; dash.renderOrder = 4; root.add(dash);
  function marks() {
    const pos = [];
    for (const id of shown.keys()) if (index.has(id)) for (const r of baseOf(id).rings) dashed(r, pos, 0.5, 2.2, 1.6);
    dash.geometry.dispose(); dash.geometry = new THREE.BufferGeometry();
    dash.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); dash.visible = pos.length > 0;
  }

  // ---- Trees that a building now stands on ----
  let lost = 0; const extraClear = [];
  function clearTrees() {
    const polys = [];
    for (const id of shown.keys()) { const st = now(id, shown.get(id).rec); if (st) polys.push({ box: bounds(st.rings[0]), hit: (x, z) => insideFootprint(st.rings, x, z) }); }
    if (planOn) polys.push(...extraClear.flatMap((f) => f()));
    lost = trees.userData.setHidden(polys.length ? (t) => polys.some((p) => t.x > p.box.x0 && t.x < p.box.x1 && t.z > p.box.z0 && t.z < p.box.z1 && p.hit(t.x, t.z)) : null);
  }

  // ---- Who is in the way ----
  const boxes = data.buildings.map((b) => bounds(b.r[0]));
  /** Buildings that this one would run into (pairs that already overlap in today's map data are left out). */
  function clashes(id, rec = state.b[id]) {
    const st = now(id, rec), out = [];
    if (!st) return out;
    const ring = st.rings[0], box = bounds(ring), own = base.get(id);
    const test = (other, r) => { if (ringsOverlap(ring, r) && !(own.i >= 0 && index.has(other) && ringsOverlap(own.rings[0], baseOf(other).rings[0]))) out.push(other); };
    data.buildings.forEach((b, i) => { if (ids[i] !== id && !(planOn && state.b[ids[i]]) && boxesMeet(box, boxes[i])) test(ids[i], b.r[0]); });
    if (planOn) for (const other of Object.keys(state.b)) { if (other === id) continue; const o = now(other); if (o && boxesMeet(box, bounds(o.rings[0]))) test(other, o.rings[0]); }
    return out;
  }

  return {
    root, ids, now, baseOf, sync, show, clashes, clearTrees, marks,
    has: (id) => index.has(id),
    record: (id) => state.b[id] ?? {},
    isBlock: (id) => !!now(id)?.block,
    standIn: (id) => shown.get(id)?.standIn ?? (index.has(id) ? group.children[index.get(id)] : null),
    meshOf: (id) => shown.get(id)?.mesh ?? null,
    pickable: () => group.children.filter((m) => !m.userData.gone),
    treesLost: () => lost,
    /** Lets another layer (streets) say where trees have to go. */
    alsoClear(f) { extraClear.push(f); },
    /** Every building standing in the plan (or today, with `today`). */
    * all(today = false) {
      for (const id of ids) { const s = now(id, today ? null : state.b[id]); if (s) yield s; }
      if (!today) for (const id of Object.keys(state.b)) if (id[0] === '+') { const s = now(id); if (s) yield s; }
    },
    setPlanOn(on) { planOn = on; sync(state); },
    get planOn() { return planOn; },
    /** Follows the app's building colours ('painted', 'type' or 'hidden'). */
    setMode(m) {
      root.visible = m !== 'hidden';
      if (m === 'hidden') return;
      mode = m;
      for (const s of shown.values()) {
        if (!s.mesh) continue;
        if (s.mesh.userData.block) s.mesh.material.color.setHex(blockColor(s.mesh.userData.block));
        else { const [a, e] = s.mesh.userData.slice, c = s.mesh.geometry.attributes.color; c.array.set(A.color.array.subarray(a * 3, e * 3)); c.needsUpdate = true; }
      }
    },
  };
}

/** Adds the dashes of a closed ring to `pos` as flat quads. */
export function dashed(ring, pos, width, on, off, y = 0.35, closed = true) {
  let along = 0;
  const n = ring.length / 2, h = width / 2, step = on + off;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const j = (i + 1) % n, ax = ring[i * 2], az = ring[i * 2 + 1], dx = ring[j * 2] - ax, dz = ring[j * 2 + 1] - az, l = Math.hypot(dx, dz);
    if (l < 1e-3) continue;
    const ux = dx / l, uz = dz / l, nx = -uz * h, nz = ux * h;
    for (let s = -(along % step); s < l; s += step) {
      const a = Math.max(0, s), b = Math.min(l, s + on);
      if (b <= a) continue;
      const x0 = ax + ux * a, z0 = az + uz * a, x1 = ax + ux * b, z1 = az + uz * b;
      pos.push(x0 + nx, y, z0 + nz, x0 - nx, y, z0 - nz, x1 + nx, y, z1 + nz, x1 + nx, y, z1 + nz, x0 - nx, y, z0 - nz, x1 - nx, y, z1 - nz);
    }
    along += l;
  }
}
