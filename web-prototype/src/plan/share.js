// Ways to pass a plan on. The link holds the plan itself (packed into the part after #, which browsers never send to a
// server), so nothing is uploaded. Files: the plan, GeoJSON for GIS programs, and a one-page picture with the numbers.

import { deflateSync, inflateSync, strToU8 } from 'three/addons/libs/fflate.module.js';
import { sanitize } from './model.js';

const MOST = 2_000_000; // bytes a link or file may unpack to

export function encode(state) {
  const b = deflateSync(strToU8(JSON.stringify(state)), { level: 9 }); let s = ''; for (const v of b) s += String.fromCharCode(v);
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
/** A plan from the text of a link, or null when it isn't one. */
export function decode(text) {
  try {
    if (text.length > 200_000) return null;
    const raw = atob(text.replaceAll('-', '+').replaceAll('_', '/')), b = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    return sanitize(JSON.parse(new TextDecoder().decode(inflateSync(b, { out: new Uint8Array(MOST) }))));
  } catch { return null; }
}

/** The plan as GeoJSON in longitude and latitude (WGS 84). */
export function geojson({ state, layer, network, today, lat, lon }) {
  const k = Math.cos((lat * Math.PI) / 180) * 111320, at = (x, z) => [Number((lon + x / k).toFixed(7)), Number((lat - z / 110540).toFixed(7))];
  const line = (p) => { const out = []; for (let i = 0; i < p.length; i += 2) out.push(at(p[i], p[i + 1])); return out; }, ring = (r) => { const q = line(r); q.push(q[0]); return q; }, features = [];
  const put = (type, coordinates, properties) => features.push({ type: 'Feature', geometry: { type, coordinates }, properties });
  for (const [id, r] of Object.entries(state.b)) {
    const st = layer.now(id, r), was = layer.has(id) ? layer.baseOf(id) : null, b = st ?? was; if (!b) continue;
    put('Polygon', (st ?? was).rings.map(ring), { layer: 'building', id, change: r.gone ? 'removed' : id[0] === '+' ? 'new' : 'changed', name: b.name || null, use: b.use, floors: b.f, height_m: Number(b.h.toFixed(1)), moved_east_m: r.x ?? 0, moved_north_m: -(r.z ?? 0), turned_deg: r.r ?? 0 });
  }
  const same = (a, b) => a && a.p.length === b.p.length && a.p.every((v, i) => Math.abs(v - b.p[i]) < 0.02) && JSON.stringify(a.x) === JSON.stringify(b.x);
  for (const s of network.streets.values()) if (!same(today.streets.get(s.id), s)) put('LineString', line(s.p), { layer: 'street', id: s.id, change: today.streets.has(s.id) ? 'changed' : 'new', name: s.n || null, kerb_to_kerb_m: Number(s.w.toFixed(2)), section_left_to_right: s.x.map((q) => `${q[0]}${q[1]}${q[2] === -1 ? ' back' : ''}`).join(', ') });
  for (const s of today.streets.values()) if (!network.streets.has(s.id)) put('LineString', line(s.p), { layer: 'street', id: s.id, change: 'removed', name: s.n || null });
  for (const [id, r] of Object.entries(state.n)) { const n = network.nodes.get(id); if (n) put('Point', at(n.x, n.z), { layer: 'intersection', id, change: id[0] === '+' ? 'new' : 'changed', control: n.c || 'none', corner_radius_m: n.r ?? null }); }
  return { type: 'FeatureCollection', name: state.name || 'Campus plan', features };
}

function save(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const slug = (s) => (s || 'campus-plan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'campus-plan';

export function createShare({ model, layer, streets, impact, lat, lon, snapshot, notice }) {
  const $ = (id) => document.getElementById(id), json = (o) => new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' });
  const link = () => `${location.origin}${location.pathname}#plan=${encode(model.state)}`;
  const refresh = () => { $('share').hidden = model.empty; if (document.activeElement !== $('plan-name')) $('plan-name').value = model.state.name; };
  $('plan-name').addEventListener('input', (e) => model.rename(e.target.value.slice(0, 80)));
  $('share-link').addEventListener('click', async () => {
    const url = link(); try { await navigator.clipboard.writeText(url); notice(`Link copied (${url.length.toLocaleString('en-US')} characters). The whole plan is inside it; nothing was uploaded.`); }
    catch { $('share-text').hidden = false; $('share-text').value = url; $('share-text').select(); notice('Copy the link from the box.'); }
  });
  $('share-save').addEventListener('click', () => save(`${slug(model.state.name)}.json`, json(model.state)));
  $('share-geo').addEventListener('click', () => save(`${slug(model.state.name)}.geojson`, json(geojson({ state: model.state, layer, network: streets.network(), today: streets.today, lat, lon }))));
  $('share-open').addEventListener('click', () => $('share-file').click());
  $('share-file').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; let ok = false; try { ok = f.size < MOST && model.open(JSON.parse(await f.text())); } catch {} notice(ok ? `Opened ${f.name}. Undo brings back what was there.` : 'That file is not a campus plan.'); });
  $('share-picture').addEventListener('click', async () => { const b = await picture(); save(`${slug(model.state.name)}.png`, b); });

  /** One page: the view as it is on screen, the numbers, the checks and where the data comes from. */
  async function picture() {
    const shot = await snapshot(), W = 1600, H = Math.round((shot.height / shot.width) * W), rows = impact.rows.slice(0, 16), list = impact.checks.filter((c) => c.bad), c = document.createElement('canvas'), g = c.getContext('2d'), font = (s, w = 400) => { g.font = `${w} ${s}px system-ui, sans-serif`; };
    const wrap = (text, width) => { const out = []; let l = ''; for (const w of text.split(' ')) { if (l && g.measureText(`${l} ${w}`).width > width) { out.push(l); l = w; } else l = l ? `${l} ${w}` : w; } out.push(l); return out; };
    font(20); const notes = [...list.map((q) => q.text), ...(impact.sunText ? [impact.sunText] : [])].slice(0, 12).flatMap((t) => wrap(t, 690).map((l, i) => (i ? `   ${l}` : `•  ${l}`)));
    if (!notes.length) notes.push('•  No overlaps or limits found by the checks');
    font(15); const small = wrap(`${$('credits').textContent}. Not a legal zoning review, engineering design or traffic forecast.`, W - 80), body = Math.max(rows.length * 28 + 34, notes.length * 28); c.width = W; c.height = H + 100 + body + 40 + small.length * 20 + 24;
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(shot, 0, 0, W, H); g.fillStyle = '#13294b'; font(34, 700); g.fillText(model.state.name || 'Campus plan', 40, H + 54);
    let y = H + 100; font(17); g.fillStyle = '#5a6680'; g.textAlign = 'right'; g.fillText('Today', 470, y); g.fillText('Plan', 600, y); g.fillText('Change', 740, y); g.textAlign = 'left';
    for (const r of rows) { y += 28; font(20); g.fillStyle = '#13294b'; g.fillText((r.unit ? `${r.name}, ${r.unit}` : r.name).slice(0, 34), 40, y); g.textAlign = 'right'; g.fillText(r.a, 470, y); g.fillText(r.b, 600, y); font(20, 700); g.fillText(r.d, 740, y); g.textAlign = 'left'; }
    y = H + 100; font(20); for (const l of notes) { g.fillText(l, 830, y); y += 28; }
    font(15); g.fillStyle = '#5a6680'; y = H + 100 + body + 40; for (const l of small) { g.fillText(l, 40, y); y += 20; }
    return new Promise((r) => { c.toBlob(r, 'image/png'); });
  }
  return {
    refresh, link, picture,
    /** Opens the plan in the address, if there is one. Returns what to tell the visitor. */
    fromAddress() {
      const m = location.hash.match(/^#plan=([\w-]+)$/); if (!m) return null;
      history.replaceState(null, '', location.pathname + location.search); // so a reload keeps later changes instead of starting over
      const s = decode(m[1]); if (!s) return 'The plan in this link could not be read.';
      model.open(s); return `Opened ${s.name ? `the plan \u201c${s.name}\u201d` : 'a shared plan'}. Switch to Today to see campus as it is.`;
    },
  };
}
