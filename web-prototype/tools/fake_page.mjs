// The campus without a browser, for tools/check_assistant.mjs: the real data, the real plan model and the real geometry, with a
// building layer and a street layer that only calculate (the app's own ones, src/plan/buildings.js and streets.js, also draw).
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createModel } from '../src/plan/model.js';
import { bounds, boxesMeet, footprintArea, frameOf, placeFootprint, ringsOverlap } from '../src/plan/geom.js';
import { network, shapes, coverOf } from '../src/plan/streetgeo.js';
export const json = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));

export function fakePage() {
  const data = json('campus.json'), streetData = json('streets.json'), model = createModel(), ids = data.buildings.map((b) => `${b.r[0][0]},${b.r[0][1]},${Math.round(footprintArea(b.r))}`), index = new Map(ids.map((id, i) => [id, i])), base = new Map();
  const baseOf = (id, rec = model.state.b[id]) => {
    if (!base.has(id)) { const i = index.get(id), d = data.buildings[i]; if (d) { const f = d.f ?? Math.max(1, Math.round(d.h / 3.5)); base.set(id, { id, i, rings: d.r, frame: frameOf(d.r[0]), h: d.h, f, storey: Math.min(6, Math.max(2.6, d.h / f)), use: d.c, name: d.n }); } else if (rec?.ring) return { id, i: -1, rings: [rec.ring], frame: frameOf(rec.ring), h: 0, f: rec.f ?? 1, storey: 3.5, use: rec.use, name: rec.name ?? 'New building', fresh: true }; else return null; }
    return base.get(id);
  };
  let planOn = true;
  const now = (id, rec = model.state.b[id]) => { const b = baseOf(id, rec); if (!b || rec?.gone) return null; const rings = rec ? placeFootprint(b.frame, rec, b.rings) : b.rings, f = rec?.f ?? b.f; return { id, rings, h: b.fresh || (rec?.f && rec.f !== b.f) ? f * b.storey : b.h, f, use: rec?.use ?? b.use, name: rec?.name ?? b.name, area: footprintArea(rings), block: !!rec && (b.fresh || (rec.w ?? 1) !== 1 || (rec.d ?? 1) !== 1 || (rec.f ?? b.f) !== b.f), base: b }; };
  const layer = {
    ids, now, baseOf, has: (id) => index.has(id), get planOn() { return planOn; }, treesLost: () => 0,
    * all(today) { for (const id of ids) { const s = now(id, today ? null : model.state.b[id]); if (s) yield s; } if (!today) for (const id of Object.keys(model.state.b)) if (id[0] === '+') { const s = now(id); if (s) yield s; } },
    clashes(id) { const st = now(id); if (!st) return []; const box = bounds(st.rings[0]), out = []; for (const o of layer.all()) if (o.id !== id && boxesMeet(box, bounds(o.rings[0])) && ringsOverlap(st.rings[0], o.rings[0]) && !(index.has(id) && index.has(o.id) && ringsOverlap(baseOf(id).rings[0], baseOf(o.id).rings[0]))) out.push(o.id); return out; },
  };
  const today = network(streetData), todayShape = shapes(today); let net = today, shape = todayShape;
  const streets = { today, todayShape, network: () => net, shape: () => shape, clashing: () => ({ ids: new Set(), rings: [] }), select() {}, selected: null, held: false,
    streetRec: (id, patch) => ({ ...(model.state.s[id] ?? {}), ...patch }), nodeRec: (id, patch) => ({ ...(model.state.n[id] ?? {}), ...patch }), freeIds: (part, n) => Array.from({ length: n }, (_, i) => `+${i + 1}`) };
  model.on((s) => { net = network(streetData, s); shape = shapes(net); });
  const raw = gunzipSync(readFileSync(new URL('../data/ground.bin.gz', import.meta.url))), v = new DataView(raw.buffer, raw.byteOffset), nx = v.getUint32(4, true), nz = v.getUint32(8, true);
  const green = { data: raw.subarray(24, 24 + nx * nz), nx, nz, cell: v.getFloat32(20, true), x0: v.getFloat32(12, true), z0: v.getFloat32(16, true) };
  return { data, streetData, model, layer, streets, green, coverOf, official: json('uiuc_floors.json'), heritage: json('heritage.json'), zoning: json('zoning.json'), buses: json('buses.json'), setPlanOn: (on) => { planOn = on; } };
}
