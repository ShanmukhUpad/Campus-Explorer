// What the assistant can look up: exact answers from the campus data and the plan, instead of what a model remembers.
// No three.js and no page, so tools/check_assistant.mjs can test it without a browser.
//
// Claude sees positions as meters east and north of the Main Quad centre. Inside the app z points south, so north = -z.
// Real buildings are called b<number> (their place in campus.json) and new ones +1, +2, ... as in the plan.

import { bounds, boxesMeet, ringsOverlap, insideFootprint, nearestOn, inside, RAD } from '../plan/geom.js';
import { kerbSpan, arms, coverOf, compassOf } from '../plan/streetgeo.js';
import { linesOn } from '../plan/busgeo.js';
import { zoneAt } from '../plan/impact.js';
import { makeIndex, search } from '../search.js';
import { STRIPS } from '../../assistant/tools.mjs';

const FT = 3.28084, r0 = Math.round, r1 = (v) => Math.round(v * 10) / 10;
export const NAME_OF = Object.fromEntries(Object.entries(STRIPS).map(([k, v]) => [v, k]));
const FROM = { uiuc: 'University Facilities & Services', web: 'published source', osm: 'OpenStreetMap', est: 'estimated from height', lidar: 'measured, 2019 laser scan', floors: 'estimated from floor count', typ: 'usual for its kind, not measured', overture: 'estimate, Overture Maps' };
const CONTROL = { signal: 'signal', all: 'all_way_stop', stop: 'stop', '': 'none' };
const middle = (r) => { const b = bounds(r); return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 }; };
/** Leaves out what we do not know, so that Claude never sees an empty field as a fact. */
const known = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)));
/** How far a point is from a footprint: 0 inside. */
const gapTo = (rings, x, z) => (insideFootprint(rings, x, z) ? 0 : nearestOn([...rings[0], rings[0][0], rings[0][1]], x, z).d);

export function createLookup({ data, official, heritage, zoning, buses, layer, model, streets, green = null, trees = [] }) {
  const index = new Map(layer.ids.map((id, i) => [id, i])), own = new Map(official.map((o) => [o.id, o]));
  const refOf = (id) => (index.has(id) ? `b${index.get(id)}` : id);
  const facts = (list) => { const m = new Map(); for (const e of list) data.buildings.forEach((b, i) => { if (e.id ? b.id === e.id : b.n === e.n) m.set(i, [...(m.get(i) ?? []), e]); }); return m; };
  const listed = facts(heritage.listed), decided = facts(heritage.decided), planned = facts(heritage.masterPlan);
  const source = (k) => heritage.sources[k];
  const ownerOf = (i) => { const o = own.get(data.buildings[i]?.id); return !o ? 'unknown' : o.own === 'Owned' ? 'university' : 'other'; };

  // ---- Names and places ----
  let names = null, namesFor = null;
  function byName() { // the names in the plan, so renamed and new buildings are found too
    if (names && namesFor === model.state) return names;
    const map = new Map(); for (const b of layer.all()) if (b.name) { if (!map.has(b.name)) map.set(b.name, []); map.get(b.name).push(b); }
    for (const [id, r] of Object.entries(model.state.b)) if (r.gone && index.has(id)) { const n = layer.baseOf(id).name; if (n && !map.has(n)) map.set(n, [{ id, name: n, area: 0 }]); }
    for (const l of map.values()) l.sort((a, b) => b.area - a.area);
    names = { map, index: makeIndex([...map.keys()]) }; namesFor = model.state; return names;
  }
  /** Names in the plan that are spelled almost like this: "Follenger" gives Foellinger Auditorium. */
  function similar(text) {
    const words = (t) => t.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !/^(hall|building|laboratory|center|house|library)$/.test(w)), want = words(text); if (!want.length) return [];
    const apart = (a, b) => { let row = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; } return row[b.length] / Math.max(a.length, b.length); };
    return [...byName().map.keys()].map((n) => [n, Math.min(1, ...want.flatMap((w) => words(n).map((v) => apart(w, v))))]).filter(([, d]) => d < 0.36).sort((a, b) => a[1] - b[1]).slice(0, 4).map(([n]) => `${n} (${refOf(byName().map.get(n)[0].id)})`);
  }
  /** The app's id of a building Claude named by id, name or acronym. Says what to do when that is not clear. */
  function building(ref, { gone = false } = {}) {
    const t = String(ref).trim(); let id = null;
    if (/^b\d+$/.test(t)) id = layer.ids[Number(t.slice(1))]; else if (/^\+\d+$/.test(t)) id = model.state.b[t] ? t : undefined;
    else if (index.has(t)) id = t;
    else {
      const { map, index: list } = byName(), hits = search(list, t, 6), exact = hits.length === 1 || (hits[0] && (hits[0].full === t.toLowerCase() || hits[0].short.some((s) => s.toLowerCase() === t.toLowerCase()) || hits[0].name.toLowerCase() === t.toLowerCase() || hits[0].initials.includes(t.toLowerCase())));
      if (!hits.length) { const near = similar(t); throw new Error(`No building is called "${t}". ${near.length ? `Spelled alike: ${near.join(', ')}.` : 'Try find_buildings with fewer words, or with an area.'}`); }
      if (!exact) throw new Error(`"${t}" could be several buildings: ${hits.map((h) => `${h.name} (${refOf(map.get(h.name)[0].id)})`).join(', ')}. Use the id.`);
      id = map.get(hits[0].name)[0].id;
    }
    if (!id) throw new Error(`There is no building ${t} in this plan.`);
    if (!gone && !layer.now(id)) throw new Error(`${layer.baseOf(id)?.name ?? t} (${t}) is removed in this plan. Reset it to bring it back.`);
    return id;
  }
  const WAY = /^(north|south|east|west) /, KIND = / (street|avenue|drive|road|court|place|boulevard|lane|way)$/;
  /** All pieces of a street: "Green Street" and "Green" mean East and West Green Street too, "West Green Street" only itself. */
  function streetsCalled(name) {
    const q = name.toLowerCase().trim().replace(/^([nsew])\.? /, (m, c) => ({ n: 'north ', s: 'south ', e: 'east ', w: 'west ' })[c]).replace(/ st\.?$/, ' street').replace(/ ave?\.?$/, ' avenue').replace(/ dr\.?$/, ' drive').replace(/ rd\.?$/, ' road');
    const l = [...streets.network().streets.values()].filter((s) => s.n).map((s) => [s, s.n.toLowerCase()]), hit = (f) => l.filter(([, n]) => f(n)).map(([s]) => s);
    if (WAY.test(q)) { const own = hit((n) => n === q); if (own.length) return own; }
    const bare = q.replace(WAY, ''), any = hit((n) => n.replace(WAY, '') === bare); return any.length ? any : hit((n) => n.replace(WAY, '').replace(KIND, '') === bare);
  }
  /** A spot for a place in words: { x, z, id? building, r radius, name }. */
  function place(ref) {
    const t = String(ref).trim(), m = t.match(/^\(?\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)?$/);
    if (m) return { x: +m[1], z: -m[2] || 0, r: 0, name: 'that spot' };
    const area = heritage.protected.find((p) => p.n.toLowerCase() === t.toLowerCase().replace(/^the /, ''));
    if (area) { const [x0, z0, x1, z1] = area.box; return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2, name: area.n }; }
    const node = streets.network().nodes.get(t); if (node) return { x: node.x, z: node.z, r: 10, name: 'the intersection' };
    const seg = streets.network().streets.get(t), road = seg ? [seg] : streetsCalled(t);
    if (road.length) { const p = road.flatMap((s) => s.p), b = bounds(p), c = { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 }, q = road.map((s) => nearestOn(s.p, c.x, c.z)).sort((a, d) => a.d - d.d)[0]; return { x: q.x, z: q.z, r: Math.min(600, Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2), name: road[0].n || 'the street' }; }
    const id = building(t), st = layer.now(id), c = middle(st.rings[0]), b = bounds(st.rings[0]);
    return { ...c, id, r: Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 2, name: st.name || 'the building' };
  }
  /** A test for points, from the area Claude asked for. */
  function areaTest(a = {}) {
    const tests = [], sides = { north_of: (q, x, z) => z < q.z, south_of: (q, x, z) => z > q.z, east_of: (q, x) => x > q.x, west_of: (q, x) => x < q.x };
    let near = null;
    for (const [k, side] of Object.entries(sides)) if (a[k]) {
      const list = streetsCalled(a[k]); if (!list.length) throw new Error(`No street is called "${a[k]}". Names in the model look like "West Green Street" or "Green Street".`);
      tests.push((x, z) => { let q = null; for (const s of list) { const n = nearestOn(s.p, x, z); if (!q || n.d < q.d) q = n; } return side(q, x, z); });
    }
    if (a.near) { near = place(a.near); const d = (a.within_m ?? 300) + near.r; tests.push((x, z) => Math.hypot(x - near.x, z - near.z) <= d); } else if (a.within_m) throw new Error('within_m needs near.');
    return { test: (x, z) => tests.every((t) => t(x, z)), near };
  }

  // ---- Buildings ----
  /** The middle of a building's frame: the point it is placed and turned by. */
  function centre(id, rec = model.state.b[id]) { const f = layer.baseOf(id, rec).frame; return { x: f.x + (rec?.x ?? 0), z: f.z + (rec?.z ?? 0), a: f.a + (rec?.r ?? 0), w: f.w * (rec?.w ?? 1), d: f.d * (rec?.d ?? 1) }; }
  function brief(b) {
    const i = index.get(b.id), d = data.buildings[i] ?? {}, c = centre(b.id), l = listed.get(i)?.[0];
    return known({ id: refOf(b.id), name: b.name || 'unnamed', use: b.use, kind: d.k?.replaceAll('_', ' '), floors: b.f, floors_estimated: (d.fs === 'est' || (i !== undefined && !d.f)) || undefined, footprint_m2: r0(b.area), floor_area_m2: r0(b.area * b.f), year: d.y, owner: i === undefined ? undefined : ownerOf(i),
      east: r0(c.x), north: r0(-c.z), heritage: l ? (l.landmark ? 'National Historic Landmark' : 'National Register') : undefined, demolition_decided: decided.has(i) || undefined, changed_in_plan: !!model.state.b[b.id] || undefined });
  }
  function findBuildings(q) {
    const { test, near } = areaTest(q.area); let list = [];
    const named = q.text ? new Set(search(byName().index, q.text, 40).map((h) => h.name)) : null;
    for (const b of layer.all()) {
      const i = index.get(b.id), d = data.buildings[i] ?? {}, c = middle(b.rings[0]);
      if (named && !named.has(b.name)) continue; if (q.use?.length && !q.use.includes(b.use)) continue; if (q.owner && ownerOf(i) !== q.owner) continue;
      if (q.heritage !== undefined && listed.has(i) !== q.heritage) continue; if (q.built_before && !(d.y && d.y < q.built_before)) continue;
      if (b.f < (q.min_floors ?? 0) || b.f > (q.max_floors ?? 999) || b.area < (q.min_footprint_m2 ?? 0) || b.area > (q.max_footprint_m2 ?? 1e9)) continue;
      if (test(c.x, c.z)) list.push({ b, i, d, away: near ? gapTo(b.rings, near.x, near.z) : 0 });
    }
    const by = { nearest: (a, b) => a.away - b.away, largest: (a, b) => b.b.area - a.b.area, smallest: (a, b) => a.b.area - b.b.area, tallest: (a, b) => b.b.h - a.b.h, lowest: (a, b) => a.b.h - b.b.h, oldest: (a, b) => (a.d.y ?? 9999) - (b.d.y ?? 9999) };
    if (q.sort === 'nearest' && !near) throw new Error('Sorting by nearest needs area.near.');
    const rank = named ? [...named] : null, sort = q.sort ? by[q.sort] : rank ? (a, b) => rank.indexOf(a.b.name) - rank.indexOf(b.b.name) : by[near ? 'nearest' : 'largest'];
    list.sort(sort); const show = list.slice(0, q.limit ?? 15);
    return known({ found: list.length, shown: show.length, buildings: show.map((e) => known({ ...brief(e.b), distance_m: near ? r0(e.away) : undefined })), spelled_alike: q.text && !list.length && similar(q.text).length ? similar(q.text) : undefined, note: q.built_before ? `Only ${data.buildings.filter((b) => b.y).length} of ${data.buildings.length} buildings have a known year.` : undefined });
  }
  const stopsNear = (x, z, within) => buses.stops.map(([name, sx, sz, l]) => ({ stop: name || 'unnamed', distance_m: r0(Math.hypot(sx - x, sz - z)), lines: l.map((k) => buses.lines[k].ref) })).filter((s) => s.distance_m <= within).sort((a, b) => a.distance_m - b.distance_m);
  const roadsNear = (x, z, within) => { const m = new Map(); for (const s of streets.network().streets.values()) { const d = nearestOn(s.p, x, z).d; if (s.n && d <= within && !(m.get(s.n) <= d)) m.set(s.n, d); } return [...m].sort((a, b) => a[1] - b[1]).map(([n, d]) => `${n} (${r0(d)} m)`); };
  function getBuilding(ref) {
    const id = building(ref, { gone: true }), i = index.get(id), d = data.buildings[i] ?? {}, o = own.get(d.id), today = index.has(id) ? layer.now(id, null) : null, st = layer.now(id) ?? today, c = centre(id), z = zoneAt(zoning, c.x, c.z), rec = model.state.b[id], l = listed.get(i)?.[0], box = bounds(st.rings[0]);
    const around = []; for (const b of layer.all()) if (b.id !== id) { const q = bounds(b.rings[0]); if (q.x0 - 45 < box.x1 && q.x1 + 45 > box.x0 && q.z0 - 45 < box.z1 && q.z1 + 45 > box.z0) around.push([b, gapTo(b.rings, c.x, c.z)]); }
    return known({ ...brief(st), long_m: r1(c.w), deep_m: r1(c.d), angle: r0(c.a), height_m: r1(st.h), height_from: st.block ? 'the plan' : FROM[d.hs], floors_from: st.block ? 'the plan' : FROM[d.fs], floors_below_ground: d.fb, rebuilt: d.yr, address: o?.addr, university_number: d.id, status: o?.status, walls: d.wm,
      national_register: l && `Listed as "${l.as}"${l.year ? ` in ${l.year}` : ''}${l.landmark ? ', National Historic Landmark' : ''}. ${l.from ? source(l.from) : `https://npgallery.nps.gov/AssetDetail/NRIS/${l.ref}`}`,
      decided: decided.get(i)?.map((e) => `${e.says} ${source(e.from)}`), master_plan: planned.get(i)?.map((e) => `${e.says} ${source(e.from)}`),
      zoning: z ? `${z.c} (${z.n}), Champaign code ${z.q}${z.h ? `, up to ${z.h} ft` : ''}${z.st ? `, ${z.st} floors` : ''}. The University says city codes do not bind its land.` : 'not in our data (Urbana publishes no open zoning map)',
      nearest_streets: roadsNear(c.x, c.z, 150).slice(0, 4), bus_stops: stopsNear(c.x, c.z, 350).slice(0, 4), neighbours: around.sort((a, b) => a[1] - b[1]).slice(0, 8).map(([b]) => `${b.name || 'unnamed'} (${refOf(b.id)}, ${b.f} floors)`),
      in_plan: !rec ? undefined : rec.gone ? 'removed' : index.has(id) ? { today: { floors: today.f, footprint_m2: r0(today.area), east: r0(centre(id, null).x), north: r0(-centre(id, null).z) }, moved_m: r1(Math.hypot(rec.x ?? 0, rec.z ?? 0)), turned: rec.r } : 'new in this plan',
      unknown: [!d.y && index.has(id) && 'year built', index.has(id) && !o && 'owner', 'structural condition', 'who uses it now'].filter(Boolean) });
  }

  // ---- Streets ----
  const strip = ([t, w, dir]) => known({ type: NAME_OF[t], width_m: r1(w), direction: dir ? (dir > 0 ? 'forward' : 'back') : undefined });
  const busOn = (id) => linesOn(buses, streets.today.streets, model.state.s, id).map(([l]) => buses.lines[l]?.ref).filter(Boolean);
  function crossingName(net, id, not) { const o = [...new Set((arms(net).get(id) ?? []).map(({ s }) => s.n).filter((n) => n && n !== not))]; return known({ id, at: o.join(' & ') || undefined, control: CONTROL[net.nodes.get(id)?.c ?? ''] ?? 'none' }); }
  function segment(id) {
    const net = streets.network(), s = net.streets.get(id); if (!s) throw new Error(`There is no street segment ${id} in this plan.`);
    const k = kerbSpan(s.x), a = net.nodes.get(s.a), b = net.nodes.get(s.b);
    return known({ id, name: s.n || 'unnamed', from: crossingName(net, s.a, s.n), to: crossingName(net, s.b, s.n), runs: compassOf(b.x - a.x, b.z - a.z), length_m: r0(s.len), kerb_to_kerb_m: r1(k.w), strips: s.x.map(strip), strips_from: s.redrawn || s.fresh ? 'the plan' : ({ typical: 'typical for this kind of street, not measured' }[s.xs] ?? 'mapped'), one_way: s.o ? true : undefined, speed_mph: s.sp, vehicles_per_day: s.t, bus_lines: busOn(id), east: r0((a.x + b.x) / 2), north: r0(-(a.z + b.z) / 2) });
  }
  function segments(refs) {
    const net = streets.network(), out = new Set();
    for (const r of refs) { if (net.streets.has(r)) { out.add(r); continue; } const l = streetsCalled(r); if (!l.length) throw new Error(`"${r}" is neither a segment id nor a street name in this plan.`); for (const s of l) out.add(s.id); }
    return [...out];
  }
  function getStreets(q) {
    const { test, near } = areaTest(q.area), net = streets.network(); let list = q.name ? streetsCalled(q.name) : [...net.streets.values()];
    if (q.name && !list.length) throw new Error(`No street is called "${q.name}" in this plan.`);
    list = list.filter((s) => { const m = nearestOn(s.p, (s.p[0] + s.p.at(-2)) / 2, (s.p[1] + s.p.at(-1)) / 2); return test(m.x, m.z) && (!q.bus_lines_only || busOn(s.id).length); });
    const away = (s) => (near ? nearestOn(s.p, near.x, near.z).d : 0); list.sort((a, b) => (near ? away(a) - away(b) : (a.n || '~').localeCompare(b.n || '~') || a.p[0] - b.p[0] || a.p[1] - b.p[1]));
    return { found: list.length, segments: list.slice(0, q.limit ?? 20).map((s) => segment(s.id)) };
  }

  // ---- Room for a building ----
  // The model is painted onto a grid of 2 m cells: which building stands there, and where nothing may be built. Candidates
  // are tried on the grid, which is quick, and the few best are measured on the exact outlines.
  const CELL = 2, [X0, Z0, X1, Z1] = data.box, NX = Math.ceil((X1 - X0) / CELL), NZ = Math.ceil((Z1 - Z0) / CELL);
  let grid = null;
  function paint(ring, f) {
    const b = bounds(ring); for (let j = Math.max(0, Math.floor((b.z0 - Z0) / CELL)); j <= Math.min(NZ - 1, Math.floor((b.z1 - Z0) / CELL)); j++) {
      const z = Z0 + (j + 0.5) * CELL, xs = []; for (let i = 0; i < ring.length; i += 2) { const k = (i + 2) % ring.length, a = ring[i + 1], c = ring[k + 1]; if (a > z !== c > z) xs.push(ring[i] + ((ring[k] - ring[i]) * (z - a)) / (c - a)); }
      xs.sort((p, q) => p - q); for (let m = 0; m + 1 < xs.length; m += 2) for (let i = Math.max(0, Math.ceil((xs[m] - X0) / CELL - 0.5)); i < Math.min(NX, (xs[m + 1] - X0) / CELL - 0.5); i++) f(j * NX + i);
    }
  }
  function survey() {
    if (grid?.state === model.state) return grid;
    const closed = new Uint8Array(NX * NZ), who = new Uint16Array(NX * NZ), list = [...layer.all()], shape = streets.shape(), rail = data.roads.filter((r) => r.t === 'rail'), wet = data.water.map((w) => (Array.isArray(w[0]) ? w : w.p ?? w.r)).filter(Boolean);
    const hard = [...[...shape.streets.values()].map(coverOf), ...[...shape.nodes.values()].map((n) => n.kerb), ...wet.map((w) => w[0]), ...heritage.protected.map(({ box: [a, b, c, d] }) => [a, b, c, b, c, d, a, d])];
    for (const r of hard) paint(r, (k) => { closed[k] = 1; });
    const line = (p, w) => { for (let i = 0; i + 3 < p.length; i += 2) { const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) || 1, nx = (-(p[i + 3] - p[i + 1]) / l) * w, nz = ((p[i + 2] - p[i]) / l) * w; const q = [p[i] + nx, p[i + 1] + nz, p[i + 2] + nx, p[i + 3] + nz, p[i + 2] - nx, p[i + 3] - nz, p[i] - nx, p[i + 1] - nz]; hard.push(q); paint(q, (k) => { closed[k] = 1; }); } };
    for (const r of rail) line(r.p, 8); for (const s of data.streams ?? []) line(s.p ?? s, 5);
    list.forEach((b, i) => paint(b.rings[0], (k) => { who[k] = i + 1; }));
    list.forEach((b, i) => { b.box = bounds(b.rings[0]); b.fixed = listed.has(index.get(b.id)) || !index.has(b.id); b.no = i; });
    const sum = new Uint32Array((NX + 1) * (NZ + 1)); // closed cells up to here, so that any square is counted in four steps
    for (let j = 0; j < NZ; j++) { let row = 0; for (let i = 0; i < NX; i++) { row += closed[j * NX + i]; sum[(j + 1) * (NX + 1) + i + 1] = sum[j * (NX + 1) + i + 1] + row; } }
    grid = { state: model.state, closed, who, sum, list, angles: new Map(), hard: hard.map((r) => ({ r, b: bounds(r) })) }; return grid;
  }
  const rect = (x, z, w, d, a) => { const c = Math.cos(a), s = Math.sin(a); return [[-w, -d], [w, -d], [w, d], [-w, d]].flatMap(([u, v]) => [x + (u * c - v * s) / 2, z + (u * s + v * c) / 2]); };
  const greenAt = (x, z) => { if (!green) return null; const i = Math.floor((x - green.x0) / green.cell), j = Math.floor((z - green.z0) / green.cell); return i < 0 || j < 0 || i >= green.nx || j >= green.nz ? 0 : green.data[j * green.nx + i] / 255; };
  function streetAngle(x, z) { let best = null; for (const s of streets.network().streets.values()) { const n = nearestOn(s.p, x, z); if (!best || n.d < best.d) best = n; } return best && best.d < 220 ? best.a : 0; }

  /** Runs in short slices, so that the page keeps moving while it searches. */
  async function findSites(q) {
    const g = survey(), { test } = areaTest(q.area), keep = new Set((q.keep ?? []).map((k) => building(k))); let long = q.long_m, deep = q.deep_m, self = null;
    if (q.for_building) { self = building(q.for_building); ({ w: long, d: deep } = centre(self)); }
    if (!long || !deep) throw new Error('Give long_m and deep_m, or for_building.'); if (deep > long) [long, deep] = [deep, long];
    const most = q.max_removed ?? 4, limit = q.limit ?? 4, kinds = q.buildings_in_the_way === 'none' ? ['open'] : q.buildings_in_the_way === 'allowed' ? ['clear'] : ['open', 'clear'], got = { open: [], clear: [] };
    const M = 3, w = long + 2 * M, d = deep + 2 * M, lu = Math.ceil(w / 5), lv = Math.ceil(d / 5), offs = []; // sampled every 5 m or less, with 3 m of air around the building
    for (let i = 0; i <= lu; i++) for (let j = 0; j <= lv; j++) offs.push([(i / lu - 0.5) * w, (j / lv - 0.5) * d]);
    offs.sort((a, b) => Math.hypot(...b) - Math.hypot(...a)); // the corners fail first
    const open = Math.floor((deep / Math.SQRT2 / 2 + M / 2) / CELL), N1 = NX + 1; // this many cells around the middle are always built on, whichever way it faces
    const shut = (i, j) => { const a = Math.max(0, i - open), b = Math.max(0, j - open), c = Math.min(NX, i + open + 1), e = Math.min(NZ, j + open + 1); return g.sum[e * N1 + c] - g.sum[b * N1 + c] - g.sum[e * N1 + a] + g.sum[b * N1 + a] > 0; };
    const angleAt = (x, z) => { const k = Math.floor(x / 24) * 10000 + Math.floor(z / 24); let a = g.angles.get(k); if (a === undefined) { a = streetAngle((Math.floor(x / 24) + 0.5) * 24, (Math.floor(z / 24) + 0.5) * 24); g.angles.set(k, a); } return a; };
    let since = performance.now();
    const uni = q.university_only ? g.list.filter((b) => ownerOf(index.get(b.id)) === 'university').map((b) => middle(b.rings[0])) : null, seen = new Uint16Array(g.list.length + 1); let pass = 0;
    for (let z = Z0 + deep / 2; z < Z1 - deep / 2; z += 8) { if (performance.now() - since > 14) { await new Promise((r) => { setTimeout(r); }); since = performance.now(); } for (let x = X0 + deep / 2; x < X1 - deep / 2; x += 8) {
      if (shut(Math.floor((x - X0) / CELL), Math.floor((z - Z0) / CELL)) || !test(x, z)) continue;
      if (uni && !uni.some((c) => Math.hypot(c.x - x, c.z - z) < 60 + long)) continue;
      const base = angleAt(x, z) * RAD;
      for (const a of [base, base + Math.PI / 2]) {
        if (++pass > 65000) { seen.fill(0); pass = 1; }
        const c = Math.cos(a), s = Math.sin(a), hit = []; let ok = true;
        for (const [u, v] of offs) {
          const i = Math.floor((x + u * c - v * s - X0) / CELL), j = Math.floor((z + u * s + v * c - Z0) / CELL); if (i < 0 || j < 0 || i >= NX || j >= NZ || g.closed[j * NX + i]) { ok = false; break; }
          const k = g.who[j * NX + i]; if (!k || seen[k] === pass) continue; seen[k] = pass; const b = g.list[k - 1]; if (b.id === self) continue;
          if (b.fixed || keep.has(b.id) || hit.length >= most || (uni && ownerOf(index.get(b.id)) !== 'university')) { ok = false; break; } hit.push(b);
        }
        if (!ok || (hit.length ? !kinds.includes('clear') : !kinds.includes('open'))) continue;
        const cost = hit.reduce((t, b) => t + b.area * b.f + (b.name ? 400 : 0) + (b.use === 'residential' ? 300 : 0), 0); let plants = 0; for (const [u, v] of offs) plants += greenAt(x + u * c - v * s, z + u * s + v * c) ?? 0;
        got[hit.length ? 'clear' : 'open'].push({ x, z, a, cost: cost + (plants / offs.length) * (hit.length ? 200 : 1) });
      }
    } }
    const out = {};
    for (const kind of kinds) {
      const best = [], cand = got[kind].sort((p, q2) => p.cost - q2.cost);
      for (const p of cand) { if (best.length >= limit) break; if (best.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < Math.max(60, long * 0.8))) continue; const s = exact(p, g, { long, deep, self, keep, most }); if (s && !s.must_go === (kind === 'open')) best.push({ ...p, s }); }
      out[kind === 'open' ? 'open_ground' : 'after_removing_buildings'] = best.map((b) => b.s);
    }
    return { size: { long_m: r1(long), deep_m: r1(deep) }, ...out, note: 'Lowest cost first: floor area lost, with named and residential buildings counting more; on open ground the most paved first. Being free here does not mean available: ownership of land, lot lines, pipes and permits are not in the data.' };
  }
  /** Measures one candidate on the real outlines. Null when it does not fit after all. */
  function exact({ x, z, a }, g, { long, deep, self, keep, most }) {
    const ring = rect(x, z, long, deep, a), box = bounds(ring); if (box.x0 < X0 || box.x1 > X1 || box.z0 < Z0 || box.z1 > Z1) return null;
    if (g.hard.some((h) => boxesMeet(box, h.b) && ringsOverlap(ring, h.r, 0.3))) return null;
    const close = g.list.filter((b) => boxesMeet(box, b.box)), gone = close.filter((b) => b.id !== self && ringsOverlap(ring, b.rings[0])); if (gone.length > most || gone.some((b) => b.fixed || keep.has(b.id))) return null;
    let lawn = 0, n = 0; for (let u = -0.45; u < 0.5; u += 0.1) for (let v = -0.45; v < 0.5; v += 0.1) { const px = x + u * long * Math.cos(a) - v * deep * Math.sin(a), pz = z + u * long * Math.sin(a) + v * deep * Math.cos(a); if (!close.some((b) => inside(b.rings[0], px, pz))) { lawn += greenAt(px, pz) ?? 0; n++; } }
    const zone = zoneAt(zoning, x, z), beside = g.list.filter((b) => !gone.includes(b) && b.id !== self && b.name).map((b) => [b, gapTo(b.rings, x, z)]).sort((p, q) => p[1] - q[1]).slice(0, 4), deg = ((((a / RAD + 90) % 180) + 180) % 180) - 90;
    return known({ east: r1(x), north: r1(-z), angle: r1(deg), long_m: r1(long), deep_m: r1(deep), must_go: gone.map(brief), floor_area_lost_m2: r0(gone.reduce((t, b) => t + b.area * b.f, 0)) || undefined, trees_in_the_way: trees.filter((t) => t.x > box.x0 && t.x < box.x1 && t.z > box.z0 && t.z < box.z1 && inside(ring, t.x, t.z)).length,
      ground: green && n ? `${r0((lawn / n) * 100)}% plants, ${r0(100 - (lawn / n) * 100)}% paved (from the aerial photo)` : undefined, near: beside.map(([b, d]) => `${b.name} (${refOf(b.id)}, ${r0(d)} m)`), streets: roadsNear(x, z, 150).slice(0, 3), bus_stops_within_300_m: stopsNear(x, z, 300).length, zoning: zone ? `${zone.c}${zone.h ? `, up to ${zone.h} ft` : ''}` : undefined });
  }
  return { building, refOf, place, centre, brief, findBuildings, getBuilding, segment, segments, getStreets, findSites, streetAngle, rect, ownerOf, rules: heritage.rules.map((r) => `${r.says} ${source(r.from)}`), FT };
}
