// Editing the campus: what can be grabbed, what dragging it does, and keeping the picture, the card and the plan in step.
// Mouse, touch, hands and the Wii Remote all arrive here through src/input/pointer.js.

import * as THREE from 'three';
import { createModel, tidy, isEmpty } from './model.js';
import { createBuildingLayer, dashed, NEW_STOREY } from './buildings.js';
import { createHandles } from './handles.js';
import { nearestOn, bounds, footprintArea, RAD } from './geom.js';

const $ = (id) => document.getElementById(id);
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const signed = (v, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}`;

export function createEditor({ scene, camera, dom, group, data, trees, box, select, selected, pickAt, refreshShadows, notice, canEdit }) {
  const model = createModel({ storage: window.localStorage });
  const layer = createBuildingLayer({ group, data, trees });
  const handles = createHandles({ camera, dom });
  scene.add(layer.root, handles.root);
  let held = null; // the change being made right now, not yet in the plan
  let armed = null; // 'building': the next drag on the ground draws a new one
  const changed = new Set(); const tell = () => { for (const f of changed) f(); };

  // ---- Small helpers ----
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), hitAt = new THREE.Vector3();
  function rayAt(x, y) { const r = dom.getBoundingClientRect(); ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1); camera.updateMatrixWorld(); ray.setFromCamera(ndc, camera); return ray; }
  /** Where the pointer meets the level plane at height y, or null when it points at the sky. */
  function level(x, y, h = 0) {
    plane.normal.set(0, 1, 0); plane.constant = -h;
    const p = rayAt(x, y).ray.intersectPlane(plane, hitAt);
    return p && p.distanceTo(camera.position) < 8000 ? p.clone() : null;
  }
  const idOf = (mesh) => mesh?.userData.id ?? null;
  const recOf = (id) => (held?.id === id ? held.rec : model.state.b[id]) ?? {};
  function neat(id, rec) { const b = layer.baseOf(id, rec); return tidy(rec, b?.fresh ? {} : { f: b?.f }); }
  const angleGap = (a, b, step) => { const d = (((a - b) % step) + step * 1.5) % step - step / 2; return d; };

  /** The direction of the nearest street, for lining buildings up. */
  const roads = data.roads.filter((r) => r.t === 'road');
  let streetLines = () => roads.map((r) => r.p);
  function streetAngle(x, z) { let best = { d: 70 }; for (const l of streetLines()) { const n = nearestOn(l, x, z); if (n.d < best.d) best = n; } return best.a ?? null; }

  // ---- The mark on the ground around the selected building ----
  const mark = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xff5f05, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -14, polygonOffsetUnits: -14 }));
  mark.renderOrder = 5; mark.visible = false; mark.name = 'plan-selected-outline'; layer.root.add(mark);
  function drawMark() {
    const id = idOf(selected()), st = id && canEdit() && layer.planOn ? layer.now(id, held?.id === id ? held.rec : model.state.b[id]) : null;
    mark.visible = !!st && (!!held || !!model.state.b[id]);
    if (st) {
      const f = layer.baseOf(id, recOf(id)).frame, r = recOf(id);
      handles.place({ x: f.x + (r.x ?? 0), z: f.z + (r.z ?? 0), a: f.a + (r.r ?? 0), w: f.w * (r.w ?? 1), d: f.d * (r.d ?? 1), h: st.h });
    } else handles.place(null);
    if (!mark.visible) return;
    const pos = []; for (const ring of st.rings) dashed(ring, pos, 0.9, 1e9, 0, 0.4);
    mark.geometry.dispose(); mark.geometry = new THREE.BufferGeometry(); mark.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    mark.material.color.setHex((held?.clash ?? layer.clashes(id)).length ? 0xe0202c : 0xff5f05);
  }

  // Redrawing every shadow on campus takes a whole frame, so while something is dragged that happens a few times a second.
  let shadowAt = 0;
  function softShadows() { const t = performance.now(); if (t - shadowAt > 110) { shadowAt = t; refreshShadows(); } }

  // ---- Changing one building ----
  let lift = 0, liftTo = 0;
  function preview(id, rec) {
    const r = neat(id, rec) ?? {};
    held = { ...held, id, rec: r, clash: layer.clashes(id, r) };
    layer.show(id, r, lift); drawMark(); card(); softShadows();
  }
  function commit(tag) {
    const h = held; held = null; lift = liftTo = 0;
    if (h) { const rec = neat(h.id, h.rec); model.set([['b', h.id, rec]], tag); layer.sync(model.state); }
    after();
  }
  function abandon() { held = null; lift = liftTo = 0; layer.sync(model.state); after(); }
  function after() { drawMark(); card(); bar(); refreshShadows(); say(null); tell(); }

  function movable(id, from) { // from: where on the building the pointer took hold
    const start = recOf(id), b = layer.baseOf(id, start), turn0 = start.r ?? 0; let p0 = null, twist = 0, grown = 1;
    const put = (x, y, mods = {}) => {
      const p = level(x, y, from.y); if (!p || !p0) return;
      let nx = (start.x ?? 0) + p.x - p0.x, nz = (start.z ?? 0) + p.z - p0.z;
      nx = Math.min(box[2], Math.max(box[0], b.frame.x + nx)) - b.frame.x; nz = Math.min(box[3], Math.max(box[1], b.frame.z + nz)) - b.frame.z; // stay on the table
      if (!mods.alt && b.i >= 0 && Math.hypot(nx, nz) < 1.5) nx = nz = 0; // drops back into its real place
      preview(id, { ...recOf(id), ...(grown === 1 ? { w: start.w, d: start.d } : { w: (start.w ?? 1) * grown, d: (start.d ?? 1) * grown }), x: nx, z: nz, r: twist ? turnTo(b, turn0 + twist, nx, nz, mods) : turn0 });
      say(x, y, nx || nz ? `${Math.hypot(nx, nz).toFixed(1)} m ${heading(nx, nz)}${twist ? ` · ${Math.round(recOf(id).r ?? 0)}°` : ''}` : 'where it stands today');
    };
    return {
      id, begin() { p0 = from.clone(); held = { id, rec: start, clash: [] }; liftTo = 2.5; if (calm) lift = liftTo; layer.show(id, start, lift); layer.marks(); select(layer.standIn(id)); },
      move: put,
      /** Turned by twisting a hand or the remote while it is held. */
      twist(deg, x, y) { twist = deg; put(x, y); },
      /** Both hands on it: turned by one angle and made larger or smaller by one factor (1 = as it was). */
      both(deg, k, x, y) { twist = deg; grown = k; put(x, y); },
      /** Floors added or taken off while it is held. */
      floors(n) { preview(id, { ...recOf(id), f: Math.max(1, (recOf(id).f ?? b.f) + n) }); },
      end() { commit(); }, cancel() { abandon(); },
    };
  }
  const heading = (x, z) => ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'][(Math.round(Math.atan2(z, x) / (Math.PI / 4)) + 8) % 8];
  /** Snaps a turn to the nearest street, else to steps of 15 degrees. */
  function turnTo(b, r, x, z, mods) {
    if (mods.alt) return r;
    const s = streetAngle(b.frame.x + x, b.frame.z + z);
    if (s !== null) { const g = angleGap(b.frame.a + r, s, 90); if (Math.abs(g) < 4) return r - g; }
    const g = angleGap(r, 0, 15); return Math.abs(g) < 4 ? r - g : r;
  }

  function handleItem(name, id, src) {
    const start = recOf(id), b = layer.baseOf(id, start), f = b.frame, cx = f.x + (start.x ?? 0), cz = f.z + (start.z ?? 0);
    let p0 = null, a0 = 0, y0 = 0, x1 = 0, y1 = 0;
    const st = layer.now(id, start), wall = new THREE.Plane();
    const upright = (x, y) => { const n = camera.position.clone().sub(new THREE.Vector3(cx, 0, cz)); n.y = 0; n.normalize(); wall.setFromNormalAndCoplanarPoint(n, new THREE.Vector3(cx, 0, cz)); return rayAt(x, y).ray.intersectPlane(wall, new THREE.Vector3())?.y ?? null; };
    return {
      id, now: true, handle: name,
      begin() { held = { id, rec: start, clash: [] }; handles.setHot(name); p0 = level(x1, y1); a0 = p0 ? Math.atan2(p0.z - cz, p0.x - cx) / RAD : 0; y0 = upright(x1, y1) ?? st.h; },
      press(x, y) { x1 = x; y1 = y; },
      move(x, y, mods = {}) {
        if (name === 'height') {
          const y2 = upright(x, y); if (y2 === null) return;
          const n = Math.max(1, Math.min(60, Math.round((st.h + y2 - y0) / b.storey)));
          preview(id, { ...start, f: n }); say(x, y, `${n} floor${n > 1 ? 's' : ''} · ${layer.now(id, recOf(id)).h.toFixed(1)} m`); return;
        }
        const p = level(x, y); if (!p || !p0) return;
        if (name === 'turn') {
          const r = turnTo(b, (start.r ?? 0) + Math.atan2(p.z - cz, p.x - cx) / RAD - a0, start.x ?? 0, start.z ?? 0, mods);
          preview(id, { ...start, r }); say(x, y, `${Math.round(recOf(id).r ?? 0)}°`); return;
        }
        // Stretching: the opposite side stays where it is.
        const long = name[0] === 'w', sign = name[1] === '+' ? 1 : -1, a = (f.a + (start.r ?? 0) + (long ? 0 : 90)) * RAD, ux = Math.cos(a) * sign, uz = Math.sin(a) * sign;
        const size0 = (long ? f.w * (start.w ?? 1) : f.d * (start.d ?? 1)); let size = size0 + (p.x - p0.x) * ux + (p.z - p0.z) * uz;
        if (!mods.alt) size = Math.abs(size - (long ? f.w : f.d)) < 0.8 ? (long ? f.w : f.d) : Math.round(size * 2) / 2;
        size = Math.max(3, Math.min(300, size)); const grow = (size - size0) / 2;
        preview(id, { ...start, [long ? 'w' : 'd']: size / (long ? f.w : f.d), x: (start.x ?? 0) + ux * grow, z: (start.z ?? 0) + uz * grow });
        say(x, y, `${size.toFixed(1)} m ${long ? 'long' : 'deep'}`);
      },
      end() { handles.setHot(null); commit(); }, cancel() { handles.setHot(null); abandon(); },
    };
  }

  /** Drawing a new building: drag from one corner to the other. It lines up with the nearest street. */
  function drawItem(p0) {
    const a = (streetAngle(p0.x, p0.z) ?? 0) * RAD, c = Math.cos(a), s = Math.sin(a), id = model.newId('b'); let ok = false;
    return {
      now: true, id, begin() {},
      move(x, y) {
        const p = level(x, y); if (!p) return;
        let u = (p.x - p0.x) * c + (p.z - p0.z) * s, v = -(p.x - p0.x) * s + (p.z - p0.z) * c;
        u = Math.sign(u || 1) * Math.max(4, Math.round(Math.abs(u) * 2) / 2); v = Math.sign(v || 1) * Math.max(4, Math.round(Math.abs(v) * 2) / 2);
        const at = (i, j) => [p0.x + i * c - j * s, p0.z + i * s + j * c].map((q) => Number(q.toFixed(1)));
        const ring = u * v > 0 ? [...at(0, 0), ...at(u, 0), ...at(u, v), ...at(0, v)] : [...at(0, 0), ...at(0, v), ...at(u, v), ...at(u, 0)];
        layer.sync(model.state); // drops the last try, so the footprint is read again
        held = { id, rec: { ring, f: 4, use: 'academic' }, clash: [] }; ok = true;
        layer.show(id, held.rec); held.clash = layer.clashes(id, held.rec); softShadows();
        say(x, y, `${Math.abs(u).toFixed(1)} × ${Math.abs(v).toFixed(1)} m`);
      },
      end() { arm(null); if (!ok) return; const h = held; held = null; model.set([['b', id, h.rec]]); select(layer.standIn(id)); after(); },
      cancel() { arm(null); held = null; layer.sync(model.state); after(); },
    };
  }

  // ---- What a press takes hold of ----
  const others = []; // streets add theirs
  function grab(x, y, src) {
    if (!canEdit() || !layer.planOn) return null;
    if (armed === 'building') { const p = level(x, y); return p && drawItem(p); }
    for (const f of others) { const it = f.grab(x, y, src, 'first'); if (it) return it; }
    const sel = idOf(selected()), h = sel && handles.hit(x, y, src);
    if (h) { const it = handleItem(h, sel, src); it.press(x, y); return it; }
    const hit = pickAt(x, y);
    if (hit) { const id = idOf(hit.object), it = movable(id, hit.point); it.now = selected() === hit.object; it.click = true; return it; }
    for (const f of others) { const it = f.grab(x, y, src, 'last'); if (it) return it; }
    return null;
  }
  function hover(x, y, src) { const h = canEdit() && selected() && layer.planOn ? handles.hit(x, y, src) : null; if (!held) handles.setHot(h); return h; }
  function arm(what) { if (armed && !what) notice(''); armed = what; document.body.classList.toggle('placing', !!what); for (const b of document.querySelectorAll('[data-arm]')) { b.classList.toggle('on', b.dataset.arm === what); b.setAttribute('aria-pressed', String(b.dataset.arm === what)); } if (what === 'building') notice('Drag on the ground to draw the footprint. Esc cancels.'); }

  // ---- The line of text next to the pointer while something is held ----
  function say(x, y, text, bad = !!held?.clash?.length) { const t = $('drag-note'); t.hidden = (x ?? null) === null; if (t.hidden) return; t.textContent = held?.clash?.length ? `${text} · overlaps ${nameOf(held.clash[0])}` : text; t.classList.toggle('bad', bad); t.style.left = `${x + 18}px`; t.style.top = `${y + 18}px`; }
  const nameOf = (id) => layer.now(id)?.name || 'an unnamed building';
  function namesOf(ids) {
    const named = [...new Set(ids.map((id) => layer.now(id)?.name).filter(Boolean))], rest = ids.filter((id) => !layer.now(id)?.name).length;
    const parts = named.slice(0, 2); const more = named.length - parts.length + rest;
    if (more) parts.push(parts.length ? `${more} more` : more === 1 ? 'an unnamed building' : `${more} unnamed buildings`);
    return parts.join(' and ');
  }

  // ---- The card ----
  const field = (id, v, digits = 1) => { const e = $(id); if (document.activeElement !== e) e.value = Number(v.toFixed(digits)); };
  function card() {
    const mesh = selected(), id = idOf(mesh), box = $('edit');
    box.hidden = !id || !canEdit() || !layer.planOn;
    if (box.hidden) return;
    const r = recOf(id), st = layer.now(id, r), b = layer.baseOf(id, r);
    if (!st) { box.hidden = true; return; }
    field('ed-floors', st.f, 0); field('ed-turn', r.r ?? 0); field('ed-long', b.frame.w * (r.w ?? 1)); field('ed-deep', b.frame.d * (r.d ?? 1));
    field('ed-east', r.x ?? 0); field('ed-north', -(r.z ?? 0)); $('ed-use').value = st.use; $('ed-use').disabled = !st.block;
    $('ed-reset').hidden = !model.state.b[id] || id[0] === '+';
    const clash = held?.id === id ? held.clash : layer.clashes(id), notes = [];
    if (clash.length) notes.push(`Overlaps ${namesOf(clash)}.`);
    if (st.block) notes.push(b.fresh ? `Proposal. Height assumes ${NEW_STOREY} m a floor.` : `Proposal: shown as a plain block because its real front no longer fits. ${b.storey.toFixed(1)} m a floor, ${b.knownFloors ? 'as today' : 'estimated'}.`);
    $('ed-note').textContent = notes.join(' '); $('ed-note').classList.toggle('bad', clash.length > 0);
    // The facts above the fields follow the plan.
    $('info-height').textContent = `${st.h.toFixed(1)} m (${(st.h * 3.281).toFixed(0)} ft) tall`;
    if (st.block || r.r || r.x || r.z || id[0] === '+') {
      $('info-area').textContent = `${Math.round(st.area).toLocaleString()} m² footprint · about ${Math.round(st.area * st.f).toLocaleString()} m² of floor`;
      $('info-floors').textContent = `${st.f} floor${st.f > 1 ? 's' : ''}${st.block && !b.fresh && st.f !== b.f ? ` (today ${b.knownFloors ? '' : 'about '}${b.f})` : ''}`;
    }
  }
  function edit(patch, tag) { const id = idOf(selected()); if (!id) return; const rec = neat(id, { ...(model.state.b[id] ?? {}), ...patch }); model.set([['b', id, rec]], tag && `${tag} ${id}`); }
  const typed = (id, f) => $(id).addEventListener('change', (e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) f(v); card(); });
  const frame = () => { const id = idOf(selected()); return layer.baseOf(id, recOf(id)).frame; };
  typed('ed-floors', (v) => edit({ f: Math.max(1, Math.min(60, Math.round(v))) }));
  typed('ed-turn', (v) => edit({ r: v })); typed('ed-long', (v) => edit({ w: Math.max(3, v) / frame().w })); typed('ed-deep', (v) => edit({ d: Math.max(3, v) / frame().d }));
  typed('ed-east', (v) => edit({ x: v })); typed('ed-north', (v) => edit({ z: -v }));
  $('ed-use').addEventListener('change', (e) => edit({ use: e.target.value }));
  const step = (n) => { const id = idOf(selected()), st = id && layer.now(id); if (st) edit({ f: Math.max(1, Math.min(60, st.f + n)) }, 'floors'); };
  $('ed-less').addEventListener('click', () => step(-1)); $('ed-more').addEventListener('click', () => step(1));
  function remove() { const id = idOf(selected()); if (!id || !canEdit()) return; const n = nameOf(id); select(null); model.set([['b', id, id[0] === '+' ? null : { gone: 1 }]]); notice(`${n} removed from the plan. Undo brings it back.`); }
  $('ed-remove').addEventListener('click', remove);
  $('ed-reset').addEventListener('click', () => { const id = idOf(selected()); model.set([['b', id, null]]); });
  $('ed-copy').addEventListener('click', () => {
    const id = idOf(selected()), r = model.state.b[id] ?? {}, b = layer.baseOf(id, r), a = (b.frame.a + (r.r ?? 0) + 90) * RAD, off = b.frame.d * (r.d ?? 1) + 6, n = model.newId('b');
    const { gone, ...keep } = r, src = b.fresh ? { ring: r.ring } : { copy: r.copy ?? id };
    model.set([['b', n, tidy({ ...keep, ...src, x: (r.x ?? 0) + Math.cos(a) * off, z: (r.z ?? 0) + Math.sin(a) * off })]]);
    select(layer.standIn(n));
  });

  // ---- The plan bar: undo, redo, today or plan ----
  function bar() {
    const s = model.state, n = Object.keys(s.b).length + Object.keys(s.n).length + Object.keys(s.s).length;
    $('planbar').hidden = !(n || model.canUndo || model.canRedo); $('help').hidden = !$('planbar').hidden;
    $('pb-undo').disabled = !model.canUndo; $('pb-redo').disabled = !model.canRedo;
    $('plan-clear').disabled = !n;
    $('pb-count').textContent = n ? `${n} change${n > 1 ? 's' : ''}` : 'No changes';
    for (const [id, on] of [['pb-today', !layer.planOn], ['pb-plan', layer.planOn]]) { $(id).classList.toggle('on', on); $(id).setAttribute('aria-pressed', String(on)); }
  }
  for (const b of document.querySelectorAll('[data-arm]')) b.addEventListener('click', () => { showPlan(true); arm(armed === b.dataset.arm ? null : b.dataset.arm); });
  $('plan-clear').addEventListener('click', () => { if (isEmpty(model.state)) return; model.clear(); notice('Back to today\u2019s campus. Undo brings the plan back.'); });
  function showPlan(on) { if (layer.planOn === on) return; for (const f of others) f.setPlanOn?.(on); layer.setPlanOn(on); const m = selected(); if (m) select(m.parent && !m.userData.gone ? m : null); after(); }
  $('pb-undo').addEventListener('click', () => undo()); $('pb-redo').addEventListener('click', () => redo());
  $('pb-today').addEventListener('click', () => showPlan(false)); $('pb-plan').addEventListener('click', () => showPlan(true));
  const undo = () => { showPlan(true); return model.undo(); }, redo = () => { showPlan(true); return model.redo(); };
  const typing = (el) => el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes(el.type)));
  window.addEventListener('keydown', (e) => {
    if (typing(e.target)) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
    else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); }
    else if (k === 'delete') { if (selected()) remove(); else for (const f of others) if (f.remove?.()) break; }
    else if (k === 'escape') arm(null);
  });

  model.on((s) => {
    for (const f of others) f.sync?.(s);
    layer.sync(s);
    const m = selected(), id = idOf(m);
    if (m && (m.userData.gone || !m.parent)) select(null); else if (m) select(layer.standIn(id));
    after();
  });

  return {
    model, layer, handles, grab, hover, arm, undo, redo, showPlan, level, streetAngle, say, others,
    get held() { return held; }, get armed() { return armed; },
    onChange(f) { changed.add(f); },
    setStreetLines(f) { streetLines = f; },
    remove, floors: step,
    /** Called whenever another building is selected, or the view mode changed. */
    refresh() { drawMark(); card(); bar(); },
    commit, abandon,
    recOf, idOf,
    tick(dt) {
      if (held && lift < liftTo) { lift = Math.min(liftTo, lift + (liftTo - lift) * Math.min(1, dt * 14) + 0.01); layer.show(held.id, held.rec, lift); }
      handles.update();
    },
    /** True when a real building's front should not be painted over by the selection colour. */
    holding: () => !!held,
    empty: () => isEmpty(model.state),
  };
}
