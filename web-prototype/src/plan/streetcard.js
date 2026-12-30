// The card of a selected street or intersection. A street shows its cross-section as a strip of lanes: drag the lines
// between them, or pick one and use the buttons (those also work with a hand or the Wii Remote).

import { seconds } from './impact.js';
import { LANES, USUAL, RADIUS, kerbSpan, isWalk, arms, compassOf } from './streetgeo.js';

const $ = (id) => document.getElementById(id);
const FT = 3.28084, ft = (m, d = 1) => `${(m * FT).toFixed(d)} ft`;
const KIND = { primary: 'Main road', secondary: 'Main road', tertiary: 'Connecting street', unclassified: 'Minor street', residential: 'Local street', living_street: 'Shared street', busway: 'Bus road' };
const CONTROL = { signal: 'Traffic signal', all: 'All-way stop', stop: 'Stop signs on side streets', none: 'No signal or signs' };

export function createStreetCard({ streets, model }) {
  const box = $('street'), bar = $('st-strips'); let pick = 0, shown = null, drag = null, buses = null;
  for (const [k, v] of Object.entries(LANES)) { $('st-type').add(new Option(v, k)); $('st-add').add(new Option(v, k)); }
  for (const [k, v] of Object.entries(CONTROL)) $('st-control').add(new Option(v, k));
  const cur = () => streets.selected && (streets.selected.kind === 's' ? streets.network().streets.get(streets.selected.id) : streets.network().nodes.get(streets.selected.id));
  const strips = () => cur().x.map((s) => s.slice());
  const put = (x, tag) => { const id = streets.selected.id; model.set([['s', id, streets.streetRec(id, { x })]], tag && `${tag} ${id}`); };

  function widthText(s) {
    const src = s.redrawn ? 'in this plan' : { measured: 'measured in the city\u2019s street outlines', typical: 'estimate: usual width of measured streets like it', plan: 'proposal' }[s.ws], was = streets.today.streets.get(s.id);
    return `${s.w.toFixed(1)} m (${ft(s.w, 0)}) from kerb to kerb, ${src}${s.redrawn && was && Math.abs(was.w - s.w) > 0.05 ? `. Today ${was.w.toFixed(1)} m` : ''}`;
  }
  /** Which bus routes run here, whether the bus layer is on or not. */
  function drawBuses(sel) {
    const list = sel.kind === 's' ? buses?.routesOn(sel.id) ?? [] : [], p = $('st-buses'); p.hidden = !list.length; if (!list.length) return;
    p.replaceChildren(`Bus route${list.length > 1 ? 's' : ''} `, ...list.map((r) => { const b = document.createElement('span'); b.className = 'bus-no'; b.textContent = r.ref; b.title = `${r.ref} ${r.name}: ${r.runs}`; b.style.background = r.colour; b.style.color = r.ink; return b; }));
    if (!buses.hasLane(sel.id)) { const n = document.createElement('span'); n.className = 'bad'; n.textContent = ` No car or bus lane is left in this plan: ${list.length > 1 ? 'they' : 'it'} would need a detour.`; p.append(n); }
  }
  function refresh() {
    const sel = streets.selected, s = sel && cur(); box.hidden = !s; if (!s) { shown = null; return; }
    if (shown !== sel.id) { shown = sel.id; pick = Math.max(0, sel.kind === 's' ? s.x.findIndex((q) => q[0] === 'l') : 0); }
    $('st-name').textContent = streets.nameOf(sel); $('st-road').hidden = sel.kind !== 's' || !streets.planOn; $('st-node').hidden = sel.kind !== 'n' || !streets.planOn; $('st-btns').hidden = !streets.planOn;
    $('st-reset').hidden = sel.id[0] === '+' || !model.state[sel.kind][sel.id]; $('st-remove').textContent = sel.kind === 's' ? 'Remove street' : 'Remove with its streets';
    drawBuses(sel);
    if (sel.kind === 's') {
      $('st-kind').textContent = [KIND[s.k], s.o && 'one-way', s.sp && `${s.sp} mph limit`, `${Math.round(s.len)} m long`].filter(Boolean).join(' · ');
      $('st-width').textContent = widthText(s);
      $('st-traffic').textContent = s.t ? `${s.t[0].toLocaleString()} cars a day (counted by Illinois DOT, ${s.t[1]})` : s.fresh ? '' : 'No traffic count published for this street';
      $('st-source').textContent = s.redrawn || s.ws === 'plan' ? '' : s.xs === 'osm' ? 'Lanes from OpenStreetMap; their widths are the street\u2019s width shared out' : 'Lanes not mapped: a usual layout for its kind is assumed, so no lane paint is drawn';
      drawStrips(s);
    } else {
      const list = arms(streets.network()).get(sel.id) ?? [], legs = list.map(({ s: q, end }) => { const o = streets.network().nodes.get(end === 'a' ? q.b : q.a); return { q, dir: compassOf(o.x - s.x, o.z - s.z) }; });
      $('st-kind').textContent = `Intersection of ${list.length} streets`;
      const was = streets.today.nodes.get(sel.id); $('st-width').textContent = `Corners: ${(s.r ?? RADIUS).toFixed(1)} m (${ft(s.r ?? RADIUS, 0)}) radius, ${was && was.r === s.r ? (was.r === undefined ? 'usual value, not measured here' : 'measured average') : 'in this plan'}`;
      $('st-traffic').textContent = `To cross: ${legs.map(({ q, dir }) => `${dir} ${ft(q.w, 0)} (${seconds(q.w).toFixed(0)} s)`).join(', ')}. Seconds at 3.5 ft/s, the usual speed for timing signals`; $('st-source').textContent = ''; $('st-note').textContent = (s.r ?? RADIUS) * FT > 15.5 ? 'NACTO advises 10 to 15 ft corners in cities: smaller ones slow turning cars and shorten the crossing.' : '';
      $('st-control').value = s.c || 'none'; if (document.activeElement !== $('st-radius')) $('st-radius').value = Number((s.r ?? RADIUS).toFixed(1));
      const z = list.map(({ s: q, end }) => s.zebra ?? (end === 'a' ? q.za : q.zb) ?? 0); $('st-zebra').checked = z.every(Boolean); $('st-zebra').indeterminate = z.some(Boolean) && !z.every(Boolean);
    }
  }
  function drawStrips(s) {
    pick = Math.min(pick, s.x.length - 1); const total = s.x.reduce((a, q) => a + q[1], 0);
    if (!drag) {
      bar.replaceChildren(...s.x.map((q, i) => {
        const b = document.createElement('button'); b.className = `strip ${q[0]}`; b.dataset.i = i; b.setAttribute('aria-pressed', String(i === pick)); b.setAttribute('aria-label', `${LANES[q[0]]}, ${q[1].toFixed(1)} meters`); b.title = `${LANES[q[0]]} · ${q[1].toFixed(2)} m (${ft(q[1])})`;
        b.innerHTML = `<i>${q[2] === 1 ? '↑' : q[2] === -1 ? '↓' : ''}</i><span></span>`;
        b.addEventListener('click', () => { pick = i; refresh(); }); return b;
      }));
      for (let i = 1; i < s.x.length; i++) { const h = document.createElement('div'); h.className = 'edge'; h.dataset.i = i; bar.append(h); }
    }
    let u = 0; const kids = [...bar.children], n = s.x.length;
    s.x.forEach((q, i) => { kids[i].style.flexGrow = q[1]; kids[i].lastChild.textContent = q[1] / total > 0.09 ? q[1].toFixed(1) : ''; if (i) kids[n + i - 1].style.left = `${(u / total) * 100}%`; u += q[1]; });
    const p = s.x[pick]; $('st-note').textContent = p[0] === 'l' && p[1] * FT > 11.2 ? 'NACTO advises 10 ft car lanes on city streets, 11 ft where many buses or trucks run.' : ''; $('st-type').value = p[0]; if (document.activeElement !== $('st-size')) $('st-size').value = p[1].toFixed(1); $('st-feet').textContent = `(${ft(p[1])})`; $('st-turn').disabled = !p[2]; $('st-drop').disabled = n < 2; $('st-left').disabled = pick === 0; $('st-right').disabled = pick === n - 1;
  }
  // Dragging a line between two strips gives width from one to the other; the outer strips' total stays the same.
  bar.addEventListener('pointerdown', (e) => {
    if (!e.target.classList.contains('edge')) return; const x = strips(), i = Number(e.target.dataset.i), total = x.reduce((a, q) => a + q[1], 0);
    drag = { i, x, x0: e.clientX, k: total / bar.clientWidth, tag: `edge${performance.now()}` }; bar.setPointerCapture(e.pointerId); e.preventDefault();
  });
  bar.addEventListener('pointermove', (e) => {
    if (!drag) return; const { i, x, x0, k } = drag, both = x[i - 1][1] + x[i][1], a = Math.min(both - 0.5, Math.max(0.5, Math.round((x[i - 1][1] + (e.clientX - x0) * k) * 10) / 10)), y = x.map((q) => q.slice()); y[i - 1][1] = a; y[i][1] = both - a; put(y, drag.tag);
  });
  for (const t of ['pointerup', 'pointercancel']) bar.addEventListener(t, () => { if (drag) { drag = null; refresh(); } });

  const change = (f, tag) => { const x = strips(); f(x); put(x, tag); refresh(); };
  const size = (v) => change((x) => { x[pick][1] = Math.min(20, Math.max(0.5, v)); }, `size${pick}`);
  $('st-less').addEventListener('click', () => size(strips()[pick][1] - 0.1)); $('st-more').addEventListener('click', () => size(strips()[pick][1] + 0.1));
  $('st-size').addEventListener('change', (e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) size(v); refresh(); });
  /** Which way traffic in a new strip runs: the same as its neighbour, or by side of the street. */
  const way = (x, i) => { const near = x[i - 1]?.[2] || x[i + 1]?.[2]; return near || (i < x.length / 2 ? -1 : 1); };
  const make = (type, x, i, w = USUAL[type]) => ('lub'.includes(type) ? [type, w, way(x, i)] : [type, w]);
  $('st-type').addEventListener('change', (e) => change((x) => { const d = x[pick][2]; x[pick] = make(e.target.value, x, pick, USUAL[e.target.value]); if (d && x[pick][2]) x[pick][2] = d; }));
  $('st-add').addEventListener('change', (e) => { const t = e.target.value; e.target.value = ''; if (!t) return; change((x) => { if (x.length >= 24) return; const at = isWalk([t]) ? x.length : pick + 1; x.splice(at, 0, null); x[at] = make(t, x, at); pick = at; }); });
  $('st-drop').addEventListener('click', () => change((x) => { if (x.length > 1) x.splice(pick, 1); pick = Math.max(0, pick - 1); }));
  $('st-turn').addEventListener('click', () => change((x) => { if (x[pick][2]) x[pick][2] *= -1; }));
  const shift = (d) => change((x) => { const j = pick + d; if (j < 0 || j >= x.length) return; [x[pick], x[j]] = [x[j], x[pick]]; pick = j; });
  $('st-left').addEventListener('click', () => shift(-1)); $('st-right').addEventListener('click', () => shift(1));

  const node = (patch, tag) => { const id = streets.selected.id; model.set([['n', id, streets.nodeRec(id, patch)]], tag && `${tag} ${id}`); refresh(); };
  $('st-control').addEventListener('change', (e) => node({ ctl: e.target.value }));
  const radius = (v) => node({ c: Math.min(20, Math.max(0, Math.round(v * 10) / 10)) }, 'radius'), now = () => cur().r ?? RADIUS;
  $('st-rless').addEventListener('click', () => radius(now() - 0.5)); $('st-rmore').addEventListener('click', () => radius(now() + 0.5));
  $('st-radius').addEventListener('change', (e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) radius(v); });
  $('st-zebra').addEventListener('change', (e) => node({ zebra: e.target.checked ? 1 : 0 }));
  $('st-remove').addEventListener('click', () => streets.remove());
  $('st-reset').addEventListener('click', () => { const { kind, id } = streets.selected; model.set([[kind, id, null]]); });
  return { refresh, /** Which bus routes run here: see src/buses.js */ setBuses(b) { buses = b; refresh(); } };
}
