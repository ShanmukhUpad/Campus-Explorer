// What the assistant can do on the page. Every edit goes through the same plan as the mouse (src/plan/model.js), and every switch
// through the page's own control, so there is no second way of doing things that could fall behind.
// An action returns what is true afterwards; when it cannot be done it throws, and Claude reads the reason.

import { tidy } from '../plan/model.js';
import { bounds, RAD, nearestOn } from '../plan/geom.js';
import { kerbSpan, under } from '../plan/streetgeo.js';
import { STRIPS } from '../../assistant/tools.mjs';

const r0 = Math.round, r1 = (v) => Math.round(v * 10) / 10, clean = (v, n = 80) => v?.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n) || undefined;
const CTL = { signal: 'signal', all_way_stop: 'all', stop: 'stop', none: 'none' }, SEASONS = { auto: 'auto', spring: '0', summer: '1', autumn: '2', winter: '3' };
const NARROW = { l: 3, t: 3, u: 3.2 }; // how far car, turning and bus lanes may be narrowed (m)

/** Adds a strip along the kerb of one or both sides. What it needs beyond `take` makes the street wider. */
export function addStrip(x, { type, width_m: w }, side = 'both', take = 'nothing', oneWay = false) {
  let out = x.map((s) => [...s]); const t = STRIPS[type], lane = 'ltub'.includes(t);
  for (const right of side === 'both' ? [false, true] : [side === 'right']) {
    if ('bs'.includes(t)) { let at = 0; const all = out.reduce((a, s) => a + s[1], 0); if (out.some((s) => { const c = at + s[1] / 2; at += s[1]; return s[0] === t && c > all / 2 === right; })) continue; } // one bike lane and one sidewalk a side is enough
    let need = w; const mid = () => { let at = 0; const all = out.reduce((a, s) => a + s[1], 0); return out.map((s) => { const c = at + s[1] / 2; at += s[1]; return c > all / 2 === right; }); };
    if (take !== 'nothing') { // space nobody uses goes first
      const here = mid(); for (const kind of take === 'parking' ? ['p', 'h'] : ['h']) out.forEach((s, i) => { if (s[0] === kind && here[i] && need > 0.01) { const g = kind === 'p' ? s[1] : Math.min(s[1], need); s[1] -= g; need -= g; } });
      if (take === 'car' && need > 0.01) { const lanes = out.filter((s, i) => here[i] && s[1] > (NARROW[s[0]] ?? 99)), room = lanes.reduce((a, s) => a + s[1] - NARROW[s[0]], 0), k = Math.min(1, need / (room || 1)); for (const s of lanes) s[1] -= (s[1] - NARROW[s[0]]) * k; }
      out = out.filter((s) => s[1] > 0.25);
    }
    const { i, j } = kerbSpan(out), walk = t === 's', strip = lane ? [t, w, right || oneWay ? 1 : -1] : [t, w]; out.splice(walk ? (right ? out.length : 0) : right ? j : i, 0, strip);
  }
  return out;
}

export function createActions(page) {
  const { $, lookup, model, layer, streets, editor, impact, share, walk, view, camera, controls, buses, V3 } = page, box = page.box;
  let tag = 'ai', touched = false;
  const fire = (el, ...types) => { for (const t of types) el.dispatchEvent(new Event(t, { bubbles: true })); };
  function flip(id, on) { const e = typeof id === 'string' ? $(id) : id; if (e.checked === on) return; if (e.disabled) throw new Error(`${e.getAttribute('aria-label') ?? id} cannot be switched in this view.`); e.checked = on; fire(e, 'change'); }
  const inBox = (x, z) => x >= box[0] && x <= box[2] && z >= box[1] && z <= box[3];
  const needInside = (x, z) => { if (!inBox(x, z)) throw new Error(`That lies outside the model, which reaches from ${box[0]} to ${box[2]} m east and from ${-box[3]} to ${-box[1]} m north.`); };

  /** Makes the plan editable: the model view, nothing being measured, the plan and not today. */
  function ready() {
    if (editor.held || streets.held) throw new Error('The person is moving something right now. Try again.');
    if (page.overlayOn()) look('model'); if (page.measuring()) page.stopMeasuring(); editor.arm(null); editor.showPlan(true); touched = true;
  }
  const bad = () => impact.checks.filter((c) => c.bad).map((c) => c.text);
  const numbers = () => impact.rows.filter((r) => r.d && r.d !== '0').slice(0, 14).map((r) => `${r.name.trim()}: ${r.a} → ${r.b}${r.unit ? ` ${r.unit}` : ''} (${r.d})`);
  const outcome = () => { const p = bad(); return { problems_in_the_plan: p.length ? p.slice(0, 12) : 'none found', plan_against_today: numbers(), trees_in_the_way: layer.treesLost() }; };
  /** Brings what changed into view, from the side the camera is on now. */
  function show(rings) {
    if (walk.on || !rings.length) return; const b = bounds(rings.flat()), d = Math.min(2500, Math.max(260, Math.hypot(b.x1 - b.x0, b.z1 - b.z0) * 2.2)), t = new V3((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2);
    glide(t, d);
  }
  function glide(target, distance, seconds = 1.3) { const off = new V3().copy(camera.position).sub(controls.target); if (off.y < off.length() * 0.35) off.y = off.length() * 0.5; page.flyPose(target, off.setLength(distance).add(target), seconds); }

  // ---- Buildings ----
  function editBuildings({ changes }) {
    ready(); const next = new Map(), ids = [], recOf = (id) => (next.has(id) ? next.get(id) : model.state.b[id]) ?? {}, made = [];
    const fresh = () => { let i = 1; while (model.state.b[`+${i}`] || next.has(`+${i}`)) i++; return `+${i}`; };
    changes.forEach((c, n) => {
      const where = `Change ${n + 1}: `, fail = (t) => { throw new Error(`${where}${t} Nothing was changed.`); };
      try {
        if (c.action === 'add') {
          if (c.east === undefined || c.north === undefined || !c.long_m || !c.deep_m || !c.floors) fail('a new building needs east, north, long_m, deep_m and floors.');
          const x = c.east, z = -c.north; needInside(x, z); const a = (c.angle ?? lookup.streetAngle(x, z)) * RAD, id = fresh();
          next.set(id, { ring: lookup.rect(x, z, c.long_m, c.deep_m, a).map((v) => r1(v)), f: c.floors, use: c.use ?? 'other', ...(clean(c.name) && { name: clean(c.name) }) }); ids.push(id); made.push(id); return;
        }
        if (!c.building) fail('it needs a building.');
        const id = lookup.building(c.building, { gone: c.action === 'reset' });
        if (c.action === 'remove' || c.action === 'reset') { next.set(id, id[0] === '+' || c.action === 'reset' ? null : { gone: 1 }); ids.push(id); return; }
        if (next.get(id)?.gone) fail(`${c.building} was removed just before.`);
        const base = layer.baseOf(id, recOf(id)), f = base.frame, r = { ...recOf(id) }; delete r.gone;
        if (c.east !== undefined) r.x = c.east - f.x; if (c.north !== undefined) r.z = -c.north - f.z; if (c.move_east_m) r.x = (r.x ?? 0) + c.move_east_m; if (c.move_north_m) r.z = (r.z ?? 0) - c.move_north_m;
        needInside(f.x + (r.x ?? 0), f.z + (r.z ?? 0));
        if (c.angle !== undefined) r.r = ((((c.angle - f.a + 90) % 180) + 180) % 180) - 90; if (c.turn_by) r.r = (r.r ?? 0) + c.turn_by;
        if (c.long_m) r.w = c.long_m / f.w; if (c.deep_m) r.d = c.deep_m / f.d; if (c.floors) r.f = c.floors; if (c.name) r.name = clean(c.name); if (c.use) r.use = c.use;
        next.set(id, tidy(r, base.fresh ? {} : { f: base.f })); ids.push(id);
      } catch (e) { if (e.message.startsWith(where)) throw e; fail(e.message); }
    });
    const before = [...new Set(ids)].map((id) => layer.now(id)).filter(Boolean).map((s) => s.rings[0]);
    model.set([...next].map(([id, rec]) => ['b', id, rec]), tag);
    const uniq = [...new Set(ids)], now = uniq.map((id) => [id, layer.now(id)]); show([...before, ...now.filter(([, s]) => s).map(([, s]) => s.rings[0])]);
    const focus = made.at(-1) ?? now.findLast(([, s]) => s)?.[0]; if (focus && !walk.on) page.select(layer.standIn(focus));
    return { buildings: now.map(([id, s]) => { if (!s) return { id: lookup.refOf(id), state: 'removed' }; const o = layer.clashes(id).map((k) => `${layer.now(k)?.name || 'unnamed'} (${lookup.refOf(k)})`); return { ...lookup.brief(s), height_m: r1(s.h), overlaps: o.length ? o : undefined, shown_as_plain_block: s.block && !s.base.fresh ? true : undefined }; }), ...outcome() };
  }

  // ---- Streets ----
  const setAll = (list) => model.set(list, tag);
  function editStreets({ changes }) {
    ready(); const seen = new Set(), notes = [], rings = [], nodesSeen = new Set(); let done = 0;
    /** The intersection at one end of a new street: an existing one, a new one in the street it meets, or one of its own. */
    const end = (ref, other) => {
      const net = streets.network(); if (net.nodes.has(ref)) return ref; const p = lookup.place(ref); if (p.id) throw new Error('A street has to end at an intersection or at "east,north", not at a building.'); needInside(p.x, p.z);
      const near = [...streets.shape().nodes.values()].filter((n) => n.node.id !== other).map((n) => [n.node.id, Math.hypot(n.node.x - p.x, n.node.z - p.z)]).sort((a, b) => a[1] - b[1])[0]; if (near && near[1] < 14) return near[0];
      const u = under(net, streets.shape(), p.x, p.z, 4), [n] = streets.freeIds('n', 1);
      setAll(u?.street ? streets.split(u.street, p.x, p.z, n, streets.freeIds('s', 2)) : [['n', n, { px: r1(p.x), pz: r1(p.z) }]]); return n;
    };
    for (const [n, c] of changes.entries()) try {
      const segs = c.segments ? lookup.segments(c.segments) : []; for (const id of segs) rings.push(streets.network().streets.get(id).p);
      const need = (...k) => { for (const q of k) if (c[q] === undefined) throw new Error(`${c.action} needs ${q}.`); }, net = streets.network(), each = (f) => setAll(segs.map((id) => ['s', id, f(id, net.streets.get(id))]));
      if (!['add_street', 'intersection'].includes(c.action) && !(c.action === 'reset' && c.intersection)) need('segments');
      if (c.action === 'set_strips') { need('strips'); each((id) => streets.streetRec(id, { x: c.strips.map((s) => ('ltub'.includes(STRIPS[s.type]) ? [STRIPS[s.type], s.width_m, s.direction === 'back' ? -1 : 1] : [STRIPS[s.type], s.width_m])) })); }
      else if (c.action === 'add_strip') { need('strip'); const same = []; setAll(segs.flatMap((id) => { const s = net.streets.get(id), x = addStrip(s.x, c.strip, c.side, c.take_from, !!s.o); if (JSON.stringify(x) === JSON.stringify(s.x)) { same.push(id); return []; } return [['s', id, streets.streetRec(id, { x })]]; })); if (same.length) notes.push(`${same.length} of ${segs.length} segments already had a ${c.strip.type} strip there and stayed as they were.`); }
      else if (c.action === 'remove_strips') { need('type'); each((id, s) => { const all = s.x.reduce((a, q) => a + q[1], 0); let at = 0; const x = s.x.filter((q) => { const right = at + q[1] / 2 > all / 2; at += q[1]; return !(q[0] === STRIPS[c.type] && (!c.side_only || (c.side_only === 'right') === right)); }); if (!x.length) throw new Error('That would leave a street without any strips. Remove the street instead.'); return streets.streetRec(id, { x }); }); }
      else if (c.action === 'remove') each((id) => (id[0] === '+' ? null : { gone: 1 }));
      else if (c.action === 'bend') { need('east', 'north'); each((id) => streets.streetRec(id, { mid: [c.east, -c.north] })); }
      else if (c.action === 'rename') { need('name'); each((id) => streets.streetRec(id, { name: clean(c.name, 60) })); }
      else if (c.action === 'reset') { if (c.intersection) setAll([['n', c.intersection, null]]); else each(() => null); }
      else if (c.action === 'add_street') { need('from', 'to'); const a = end(c.from), b = end(c.to, a); if (a === b) throw new Error('Both ends are the same intersection.'); const [id] = streets.freeIds('s', 1); setAll([['s', id, { from: a, to: b, ...(clean(c.name, 60) && { name: clean(c.name, 60) }) }]]); segs.push(id); rings.push(streets.network().streets.get(id)?.p ?? []); }
      else { need('intersection'); const node = net.nodes.get(c.intersection); if (!node) throw new Error(`There is no intersection ${c.intersection}. get_streets gives their ids.`); if ((c.east === undefined) !== (c.north === undefined)) throw new Error('A new position needs east and north.'); if (c.east !== undefined) needInside(c.east, -c.north);
        setAll([['n', c.intersection, streets.nodeRec(c.intersection, { ...(c.east !== undefined && { px: c.east, pz: -c.north }), ...(c.control && { ctl: CTL[c.control] }), ...(c.crossings !== undefined && { zebra: c.crossings ? 1 : 0 }), ...(c.corner_radius_m !== undefined && { c: c.corner_radius_m }) })]]); nodesSeen.add(c.intersection); rings.push([node.x - 60, node.z - 60, node.x + 60, node.z + 60]); }
      for (const id of segs) seen.add(id); done++;
    } catch (e) { throw new Error(`Change ${n + 1}: ${e.message} ${done ? `The ${done} before it are in the plan.` : 'Nothing was changed.'}`); }
    show(rings.filter((r) => r.length)); const net = streets.network(), hit = [...streets.clashing().ids].map((id) => `${layer.now(id)?.name || 'unnamed'} (${lookup.refOf(id)})`);
    return { segments: [...seen].slice(0, 12).map((id) => { if (!net.streets.has(id)) return { id, state: 'removed' }; const s = lookup.segment(id), was = streets.today.streets.get(id); return { ...s, width_change_m: was ? r1(kerbSpan(net.streets.get(id).x).w - kerbSpan(was.x).w) : undefined }; }), more_segments: Math.max(0, seen.size - 12) || undefined, intersections: [...nodesSeen].map((id) => { const q = net.nodes.get(id); return { id, control: Object.keys(CTL).find((k) => CTL[k] === (q?.c || 'none')), east: r0(q?.x), north: r0(-q?.z) }; }), buildings_in_the_way: hit.length ? hit.slice(0, 12) : 'none', notes: notes.length ? notes : undefined, ...outcome() };
  }

  // ---- The plan ----
  function plan({ action, name, steps = 1 }) {
    const some = () => { if (model.empty) throw new Error('The plan has no changes yet, so there is nothing to share or show.'); };
    if (action === 'undo' || action === 'redo') { let n = 0; while (n < steps && editor[action]()) n++; if (!n) throw new Error(`There is nothing to ${action}.`); return { steps: n, changes_left: count() }; }
    if (action === 'clear') { if (model.empty) throw new Error('The plan is already empty.'); editor.showPlan(true); model.clear(); return { done: 'The plan is empty. Undo brings it back.' }; }
    if (action === 'show_today' || action === 'show_plan') { if (page.overlayOn()) look('model'); editor.showPlan(action === 'show_plan'); return { shows: action === 'show_plan' ? 'the plan' : 'campus as it is today' }; }
    if (action === 'rename') { if (!clean(name)) throw new Error('rename needs a name.'); model.rename(clean(name), tag); share.refresh(); return { name: model.state.name }; }
    if (action === 'open_file') { page.openPop('plan'); return { done: 'The Plan box is open. The person has to press "Open a plan file" and choose it: browsers do not let a page do that by itself.' }; }
    some(); if (action === 'show_impact') { page.openPop('plan'); return outcome(); }
    if (action === 'link') { page.openPop('plan'); $('share-text').hidden = false; $('share-text').value = share.link(); return { done: 'The link stands in the Plan box. The person presses "Copy link" there.' }; }
    $({ save_file: 'share-save', save_geojson: 'share-geo', save_picture: 'share-picture' }[action]).click(); return { done: 'The browser saves it to the downloads folder.' };
  }
  const count = () => ['b', 'n', 's'].reduce((a, k) => a + Object.keys(model.state[k]).length, 0);
  function getPlan() {
    const s = model.state, b = Object.keys(s.b).map((id) => { const st = layer.now(id); return st ? { ...lookup.brief(st), moved_m: r0(Math.hypot(s.b[id].x ?? 0, s.b[id].z ?? 0)) || undefined } : { id: lookup.refOf(id), name: layer.baseOf(id).name || 'unnamed', state: 'removed' }; });
    return { name: s.name || undefined, changes: count(), shown_now: layer.planOn ? 'plan' : 'today', buildings: b.slice(0, 40), streets: Object.entries(s.s).slice(0, 25).map(([id, r]) => (r.gone ? { id, name: streets.today.streets.get(id)?.n, state: r.gone && Object.values(s.s).some((q) => q.copy === id) ? 'cut in two by a new intersection' : 'removed' } : streets.network().streets.has(id) ? lookup.segment(id) : { id })), intersections: Object.keys(s.n).slice(0, 25), can_undo: model.canUndo, can_redo: model.canRedo, ...outcome(), university_rule: lookup.rules };
  }

  // ---- The view ----
  const compass = () => ['south', 'southwest', 'west', 'northwest', 'north', 'northeast', 'east', 'southeast'][(r0(Math.atan2(controls.target.x - camera.position.x, controls.target.z - camera.position.z) / (Math.PI / 4)) * -1 + 8) % 8];
  function getView() {
    const sel = page.selected(), st = streets.selected, on = (id) => $(id).checked;
    return { looking_at: { east: r0(controls.target.x), north: r0(-controls.target.z) }, camera_distance_m: r0(camera.position.distanceTo(controls.target)), looking: compass(), walking: walk.on, selected: sel ? lookup.brief(layer.now(sel.userData.id) ?? layer.now(sel.userData.id, null)) : st?.kind === 's' ? lookup.segment(st.id) : st ? { intersection: st.id } : 'nothing',
      look: on('realistic') ? 'photo' : on('pointcloud') ? 'lidar' : 'model', shows: layer.planOn ? 'plan' : 'today', plan_changes: count(), date: $('date').value, time: Number($('time').value), sun: $('sun-info').textContent, season: Object.keys(SEASONS).find((k) => SEASONS[k] === $('season').value), season_shown: ['spring', 'summer', 'autumn', 'winter'][$('season-tool').dataset.season], bus_routes: on('buses'), color_by_type: on('color-by-type'), typical_windows: on('windows'), corner_shadows: on('ao'), sun_map: on('sun-map'), layers: Object.fromEntries([...document.querySelectorAll('[data-layer]')].map((e) => [e.dataset.layer, e.checked])), model_reaches: { west: box[0], east: box[2], south: -box[3], north: -box[1] } };
  }
  function setView({ action, place, distance_m, degrees, factor }) {
    const turn = () => { if (degrees === undefined) throw new Error(`${action} needs degrees.`); return degrees * RAD; }, v = view.walk ?? view;
    if (action === 'deselect') { page.select(null); streets.select(null); return { selected: 'nothing' }; }
    if (action === 'table' || action === 'home') { if (walk.on) walk.stop(); if (action === 'home') { if (walk.on) walk.stop(); view.home(); } return { done: action === 'home' ? 'Opening view.' : 'Back at the table.' }; }
    if (action === 'turn') { if (walk.on) v.orbit(-turn() / 0.6, 0); else v.orbit(turn(), 0); return { done: `Turned by ${degrees} degrees.` }; }
    if (action === 'tilt') { if (walk.on) v.orbit(0, -turn() / 0.6); else v.orbit(0, turn()); return { done: 'Tilted.' }; }
    if (action === 'zoom') { if (!factor) throw new Error('zoom needs factor.'); if (walk.on) throw new Error('There is no zoom while walking. Use table first.'); view.zoom(factor); return { camera_distance_m: r0(camera.position.distanceTo(controls.target)) }; }
    if (!place) throw new Error(`${action} needs a place.`); const p = lookup.place(place); needInside(p.x, p.z);
    if (action === 'walk_to') { if (page.overlayOn()) look('model'); if (!(p.id ? walk.visit(layer.standIn(p.id)) : walk.visitAt(p.x, p.z))) throw new Error('There is no free spot to stand near there.'); if (p.id) page.select(layer.standIn(p.id)); return { standing_at: p.name, keys: 'W A S D or arrows walk, drag to look around, Esc goes back' }; }
    if (walk.on) { walk.stop(); if (walk.on) walk.stop(); } glide(new V3(p.x, 0, p.z), distance_m ?? Math.max(250, p.r * 5)); if (p.id) page.select(layer.standIn(p.id));
    return { shows: p.name, east: r0(p.x), north: r0(-p.z) };
  }
  function look(kind) {
    if (kind === 'photo') { flip('realistic', true); if (!$('realistic').checked) throw new Error($('notice').textContent || 'The photo city is not available here.'); }
    else if (kind === 'lidar') flip('pointcloud', true); else { flip('realistic', false); flip('pointcloud', false); }
  }
  async function setOptions(o) {
    if (o.look) { if (o.look !== 'model' && walk.on) { walk.stop(); if (walk.on) walk.stop(); } look(o.look); }
    if (o.date) { if (!/^\d{4}-\d\d-\d\d$/.test(o.date)) throw new Error('date must look like 2026-12-21.'); const e = $('date'), was = e.value; e.value = o.date; if (!e.value) { e.value = was; throw new Error(`${o.date} is not a day.`); } fire(e, 'input', 'change'); }
    if (o.time !== undefined) { $('time').value = o.time; fire($('time'), 'input'); }
    if (o.season) { $('season').value = SEASONS[o.season]; fire($('season'), 'change'); }
    for (const [k, id] of [['bus_routes', 'buses'], ['color_by_type', 'color-by-type'], ['typical_windows', 'windows'], ['corner_shadows', 'ao'], ['lidar_bare_earth', 'pc-dem']]) if (o[k] !== undefined) flip(id, o[k]);
    for (const [k, on] of Object.entries(o.layers ?? {})) flip(document.querySelector(`[data-layer="${k}"]`), on);
    if (o.lidar_point_size) { $('pc-size').value = o.lidar_point_size; fire($('pc-size'), 'input'); }
    if (o.open_box) page.openPop({ hands: 'remote', none: null }[o.open_box] ?? (o.open_box === 'none' ? null : o.open_box));
    let sun; if (o.sun_map !== undefined) { if (o.sun_map && model.empty) throw new Error('The sun map compares the plan with today, and the plan has no changes.'); flip('sun-map', o.sun_map); if (o.sun_map) { for (let i = 0; i < 80 && /Working out/.test($('sun-out').textContent); i++) await new Promise((r) => { setTimeout(r, 100); }); sun = $('sun-out').textContent; } }
    page.wake(); const v = getView(); return { look: v.look, date: v.date, time: v.time, sun: v.sun, season_shown: v.season_shown, bus_routes: v.bus_routes, sun_map: sun, note: o.date && v.season !== 'auto' ? 'The season is set by hand, so the date does not change it.' : undefined };
  }
  function measure({ from, to }) {
    const a = lookup.place(from), b = lookup.place(to); needInside(a.x, a.z); needInside(b.x, b.z); if (walk.on) { walk.stop(); if (walk.on) walk.stop(); }
    page.measureBetween([a.x, a.z], [b.x, b.z]); const d = Math.hypot(a.x - b.x, a.z - b.z); glide(new V3((a.x + b.x) / 2, 0, (a.z + b.z) / 2), Math.max(260, d * 1.7));
    return { from: a.name, to: b.name, ids: [a, b].map((p) => (p.id ? lookup.refOf(p.id) : `@${r0(p.x)},${r0(-p.z)}`)), straight_line_m: r1(d), feet: r0(d * 3.28084), walk_minutes_in_a_straight_line: Math.max(1, r0(d / 80)), measured: 'between the middles, not along paths' };
  }

  return {
    /** A new request: everything it changes is one step to undo. */
    begin(id) { tag = `ai-${id}`; touched = false; }, get touched() { return touched; },
    run: {
      find_buildings: lookup.findBuildings, get_building: ({ buildings }) => ({ buildings: buildings.map((b) => { try { return lookup.getBuilding(b); } catch (e) { return { asked: b, error: e.message }; } }), university_rule: lookup.rules }),
      find_sites: lookup.findSites, get_streets: lookup.getStreets, get_plan: getPlan, get_view: getView,
      edit_buildings: editBuildings, edit_streets: editStreets, plan, set_view: setView, set_options: setOptions, measure,
    },
  };
}
