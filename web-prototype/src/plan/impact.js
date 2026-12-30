// What a plan changes: floor space, street space, checks against city rules, and hours of sun on the ground.
// Facts about today come from the data; nothing here forecasts traffic or people.

import { bounds, boxesMeet, ringsOverlap, inside, signedArea } from './geom.js';
import { kerbSpan, streetRing, arms, compassOf } from './streetgeo.js';

export const WALK = 3.5; // ft per second: the usual walking speed for timing pedestrian signals
const FT = 3.28084, USES = ['academic', 'residential', 'commercial', 'civic', 'parking', 'other'];

export function buildingTotals(list) {
  const t = { count: 0, footprint: 0, floor: 0, tallest: 0, use: Object.fromEntries(USES.map((u) => [u, 0])) };
  for (const b of list) { t.count++; t.footprint += b.area; t.floor += b.area * b.f; t.use[b.use] = (t.use[b.use] ?? 0) + b.area * b.f; if (b.h > t.tallest) t.tallest = b.h; }
  return t;
}
export function streetTotals(shape) {
  const t = { asphalt: 0, length: 0, bike: 0, lanes: 0 };
  for (const n of shape.nodes.values()) t.asphalt += Math.abs(signedArea(n.ring));
  for (const p of shape.streets.values()) {
    t.asphalt += Math.abs(signedArea(streetRing(p, p.s.w / 2))) - (p.d1 - p.d0) * p.s.x.reduce((a, s) => a + (s[0] === 'm' ? s[1] : 0), 0);
    t.length += p.s.len; for (const s of p.s.x) { if (s[0] === 'b') t.bike += p.s.len; if ('ltu'.includes(s[0])) t.lanes += p.s.len; }
  }
  return t;
}
/** The way across each street at an intersection: name, side, meters. */
export function crossings(net, id) {
  const n = net.nodes.get(id); if (!n) return [];
  return (arms(net).get(id) ?? []).map(({ s, end }) => { const o = net.nodes.get(end === 'a' ? s.b : s.a); return { key: s.id, name: s.n || 'street', side: compassOf(o.x - n.x, o.z - n.z), w: kerbSpan(s.x).w }; });
}
export const seconds = (m) => (m * FT) / WALK;

/** The zoning area a point lies in, or null where we have no open data. */
export const zoneAt = (zoning, x, z) => zoning.find((q) => q.p.reduce((odd, r) => odd !== inside(r, x, z), false)) ?? null;

/** Things a planner should look at: [{ bad, text, id }]. Only what the plan changed is checked. */
export function checks({ state, layer, streets, zoning, dip }) {
  const out = [], name = (id) => layer.now(id)?.name || 'Unnamed building', shape = streets.shape(); let unzoned = 0, zoned = 0;
  const pairs = new Set();
  for (const [id, rec] of Object.entries(state.b)) {
    const st = layer.now(id, rec); if (!st) continue; const ring = st.rings[0], box = bounds(ring), was = layer.has(id) ? layer.baseOf(id).rings[0] : null;
    for (const o of layer.clashes(id)) { const k = [id, o].sort().join(); if (!pairs.has(k)) { pairs.add(k); out.push({ bad: true, id, text: `${name(id)} overlaps ${name(o)}` }); } }
    const road = [...shape.streets.values()].find((p) => { const r = streetRing(p, p.s.w / 2); return boxesMeet(box, bounds(r)) && ringsOverlap(ring, r, 0.4) && !(was && ringsOverlap(was, r, 0.4)); }) ?? [...shape.nodes.values()].find((n) => boxesMeet(box, bounds(n.ring)) && ringsOverlap(ring, n.ring, 0.4) && !(was && ringsOverlap(was, n.ring, 0.4)));
    if (road) out.push({ bad: true, id, text: `${name(id)} stands on ${road.s ? road.s.n || 'a street' : 'an intersection'}` });
    let low = 0; for (let i = 0; i < ring.length; i += 2) low = Math.min(low, dip(ring[i], ring[i + 1])); if (low < -0.6 && !(was && Math.hypot(rec.x ?? 0, rec.z ?? 0) < 0.5)) out.push({ bad: true, id, text: `${name(id)} stands on sloping ground, up to ${(-low).toFixed(1)} m below street level (creek or sunken court)` });
    const cx = (box.x0 + box.x1) / 2, cz = (box.z0 + box.z1) / 2, zone = zoneAt(zoning, cx, cz); if (!zone) { unzoned++; continue; } zoned++;
    const h = st.h * FT, over = zone.h && h > zone.h + 0.5, floors = zone.st && st.f > zone.st;
    const law = `${zone.c}, Champaign code ${zone.q}`;
    if (over || floors) out.push({ bad: true, id, text: `${name(id)}: ${over ? `${h.toFixed(0)} ft tall, ${zone.h} ft allowed` : `${st.f} floors, ${zone.st} allowed`} (${law})` });
    else if (st.block) out.push({ bad: false, id, text: `${name(id)}: within the ${zone.h} ft height limit (${law}). Setbacks there: front ${zone.f ?? '–'} ft, side ${zone.s ?? '–'} ft; not checked, lot lines are not in the data` });
  }
  for (const id of streets.clashing().ids) if (!out.some((o) => o.id === id && o.text.includes('stands on'))) out.push({ bad: true, id, text: `A changed street runs into ${name(id)}` });
  if (unzoned) out.push({ bad: false, text: `Zoning not checked for ${unzoned} building${unzoned > 1 ? 's' : ''}: no open zoning map there (Urbana side)` });
  if (zoned) out.push({ bad: false, text: 'The University says city codes do not bind its land: ask the city what applies' });
  return out;
}

/**
 * Hours of direct sun on the ground, today and in the plan. Runs on its own in a worker, so it may use nothing from outside.
 * Buildings are straight blocks of their full height; trees, roof shapes and hills are left out.
 * job: { box: [x0, z0, x1, z1] (50 m wider than the model), cell, today, plan: [[ring, height], ...], near: [{ x, z, r }] places to work out, suns: [[toward x, toward z, tan(altitude)], ...], every: hours per sun }
 */
export function sunHours({ box, cell, today, plan, near, suns, every }) {
  const [ox, oz, ex, ez] = box, n = Math.ceil((ex - ox) / cell), rows = Math.ceil((ez - oz) / cell); // columns, rows
  const raster = (list) => {
    const H = new Float32Array(n * rows); let top = 0;
    for (const [r, h] of list) {
      top = Math.max(top, h); let z0 = Infinity, z1 = -Infinity; for (let i = 1; i < r.length; i += 2) { z0 = Math.min(z0, r[i]); z1 = Math.max(z1, r[i]); }
      for (let j = Math.max(0, Math.floor((z0 - oz) / cell)); j <= Math.min(rows - 1, Math.floor((z1 - oz) / cell)); j++) {
        const z = (j + 0.5) * cell + oz, xs = [];
        for (let i = 0; i < r.length; i += 2) { const k = (i + 2) % r.length, a = r[i + 1], b = r[k + 1]; if (a > z !== b > z) xs.push(r[i] + ((r[k] - r[i]) * (z - a)) / (b - a)); }
        xs.sort((p, q) => p - q);
        for (let m = 0; m + 1 < xs.length; m += 2) for (let i = Math.max(0, Math.ceil((xs[m] - ox) / cell - 0.5)); i < Math.min(n, (xs[m + 1] - ox) / cell - 0.5); i++) if (h > H[j * n + i]) H[j * n + i] = h;
      }
    }
    return { H, top };
  };
  const A = raster(today), B = raster(plan); let i0 = n, i1 = 0, j0 = rows, j1 = 0; const clamp = (v, top) => Math.max(0, Math.min(top - 1, v));
  for (const p of near) { i0 = Math.min(i0, clamp(Math.floor((p.x - p.r - ox) / cell), n)); i1 = Math.max(i1, clamp(Math.ceil((p.x + p.r - ox) / cell), n)); j0 = Math.min(j0, clamp(Math.floor((p.z - p.r - oz) / cell), rows)); j1 = Math.max(j1, clamp(Math.ceil((p.z + p.r - oz) / cell), rows)); }
  const w = Math.max(1, i1 - i0 + 1), h = Math.max(1, j1 - j0 + 1), change = new Float32Array(w * h); let less = 0, more = 0, most = 0;
  const lit = ({ H, top }, i, j) => {
    let hours = 0;
    for (const [dx, dz, t] of suns) { let free = true; for (let d = 1; (d - 0.5) * cell * t < top; d++) { const a = Math.floor(i + 0.5 + dx * d), b = Math.floor(j + 0.5 + dz * d); if (a < 0 || b < 0 || a >= n || b >= rows) break; if (H[b * n + a] > (d - 0.5) * cell * t) { free = false; break; } } if (free) hours += every; }
    return hours;
  };
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = (i + 0.5) * cell + ox, z = (j + 0.5) * cell + oz, k = j * n + i; if (B.H[k] || A.H[k] || x < ox + 50 || x > ex - 50 || z < oz + 50 || z > ez - 50 || !near.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < p.r * p.r)) continue;
    const c = lit(B, i, j) - lit(A, i, j); change[(j - j0) * w + i - i0] = c; if (c <= -1) less += cell * cell; if (c >= 1) more += cell * cell; if (c < most) most = c;
  }
  return { x: i0 * cell + ox, z: j0 * cell + oz, w, h, cell, change, less, more, most };
}
