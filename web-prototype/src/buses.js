// Bus routes and stops from OpenStreetMap (data/buses.json, tools/bake_buses.py), as a layer planners can switch on: coloured
// lines side by side along the streets, a round marker at every stop, and up close a post with a plate.
//
// Where the lines run is worked out in plan/busgeo.js, on the streets as they are now, so they follow a plan. Their width is set
// in the vertex shader from how far away they are, so a line stays readable from the table and thin when you stand on the street.
// They lie just above the kerbs (0.21 m, see the heights in campus.js). Three draw calls; nothing is built or drawn until the layer is switched on.
//
// There is no timetable, so nothing here says how often a bus comes. The plate on the posts is a plain drawing, not the
// transit agency's real stop sign.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import DATA from '../data/buses.json';
import { inFront } from './campus.js';
import { layBuses, linesOn, carriers, copiesIn, ROW } from './plan/busgeo.js';

const $ = (id) => document.getElementById(id);
const WIDE = 5, THIN = 0.3, FAT = 4.4; // a line's width: 5 px on screen, but never under 0.3 m or over 4.4 m
const DISC = 7, DISC_MIN = 0.42, DISC_MAX = 4.5; // a stop marker's radius, the same way
const REACH = { mouse: 6, touch: 16, hand: 26, wii: 20 }; // how far beside a line you may point (px)
const POSTS = 170; // from this near the posts stand there (m)
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const light = (hex) => { const n = parseInt(hex.slice(1), 16), f = (v) => (v / 255) ** 2.2; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
const LINES = DATA.lines.map((l) => ({ ...l, ink: light(l.colour) > 0.3 ? '#13294B' : '#fff' }));

/** The number of a line in its own colour, as an element for cards. */
export function badge(line, tag = 'span') { const b = document.createElement(tag); b.className = 'bus-no'; b.textContent = line.ref; b.style.background = line.colour; b.style.color = line.ink; b.title = `${line.ref} ${line.name}`; return b; }

/**
 * The light a line has to send out so that it ends up on screen in its own colour. The model's look (the grade in style.js, then
 * AgX tone mapping) turns red into pink and yellow into sand, so the way back is searched for, one colour channel at a time. It cannot show a
 * pure yellow or red at all; those come out as gold and brick red, the nearest it has.
 */
function lit(hex) {
  const mul = (m, v) => [0, 1, 2].map((r) => m[r] * v[0] + m[r + 3] * v[1] + m[r + 6] * v[2]), want = new THREE.Color(hex).convertLinearToSRGB().toArray();
  const onScreen = (c) => {
    const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], k = 1.05 * (Math.max(l, 1e-4) / 0.24) ** 0.27; let v = c.map((q) => Math.max(0, l + (q - l) * 1.2) * k); // the grade by day, and the exposure
    v = mul([0.856627, 0.137319, 0.111898, 0.095121, 0.761242, 0.076799, 0.048252, 0.101439, 0.811302], mul([0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.088, 0.0433, 0.0113, 0.8956], v)); // three.js: AgXToneMapping
    v = v.map((q) => { const x = Math.min(1, Math.max(0, (Math.log2(Math.max(q, 1e-10)) + 12.47393) / 16.5)), y = x * x; return 15.5 * y * y * y - 40.14 * y * y * x + 31.96 * y * y - 6.868 * y * x + 0.4298 * y + 0.1191 * x - 0.00232; });
    v = mul([1.1271, -0.14133, -0.14133, -0.110607, 1.157824, -0.110607, -0.016494, -0.016494, 1.251936], v).map((q) => Math.max(0, q) ** 2.2);
    return mul([1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187], v).map((q) => Math.min(1, Math.max(0, q)) ** (1 / 2.2));
  };
  const miss = (c) => onScreen(c).reduce((a, q, i) => a + (q - want[i]) ** 2, 0); let c = new THREE.Color(hex).toArray().map((q) => q + 0.002), best = miss(c);
  for (let step = 0.6; step > 0.01; step *= 0.8) for (let i = 0; i < 3; i++) for (const f of [1 + step, 1 / (1 + step)]) { const t = c.slice(); t[i] = Math.min(4, t[i] * f); const m = miss(t); if (m < best) { best = m; c = t; } }
  return new THREE.Color().fromArray(c);
}
/** Unlit paint for lines and markers, so they read the same by day, at night and in snow. */
function paint(uniforms, vertex, fragment, order) {
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, ...inFront(order) });
  m.customProgramCacheKey = () => vertex[1]; // or three.js takes both paints for the same program
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uMpp;\nfloat sized(vec3 p, float px, float lo, float hi) { return clamp(-(viewMatrix * vec4(p, 1.0)).z * uMpp * px, lo, hi); }\n${vertex[0]}`).replace('#include <begin_vertex>', vertex[1]);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uDay;\n${fragment[0]}`).replace('#include <color_fragment>', `${fragment[1]}\ndiffuseColor.rgb *= uDay;`);
  };
  return m;
}

export function createBuses(world) {
  const root = new THREE.Group(), shown = new THREE.Group(); root.name = 'buses'; root.add(shown); shown.visible = false;
  const { streets, camera, dom } = world, today = streets.today, base = today.streets, N = LINES.length;
  const records = () => (streets.planOn ? world.editor.model.state.s : {});
  const fill = world.scene.children.find((o) => o.isHemisphereLight); // tells how light the sky is (main.js, updateSun)
  const u = { uMpp: { value: 0.001 }, uDay: { value: 1 }, uColor: { value: LINES.map((l) => lit(l.colour)) }, uEdge: { value: LINES.map((l) => (l.ink === '#fff' ? new THREE.Color(1.5, 1.5, 1.5) : new THREE.Color(0x1b2230))) }, uShow: { value: new Float32Array(N).fill(1) } };

  // ---- Lines ----
  const lines = new THREE.Mesh(new THREE.BufferGeometry(), paint(u, [`
    attribute vec3 aOff; attribute vec3 aSide; attribute vec3 aLine; uniform vec3 uColor[${N}]; uniform vec3 uEdge[${N}]; uniform float uShow[${N}];
    varying vec3 vCore; varying vec3 vRim; varying float vAcross; varying float vFar; varying float vGone; varying float vRimAt;`, `
    int id = int(aLine.x + 0.5); float wide = min(sized(position, ${WIDE.toFixed(1)}, ${THIN}, ${FAT}), aOff.z), show = uShow[id];
    vec3 transformed = vec3(position.x + aOff.x * wide + aSide.x * wide * 0.5, 0.24 + 0.16 * wide + (aLine.x * 0.008 + show * 0.15 + aLine.z * 0.2) * (0.3 + wide), position.z + aOff.y * wide + aSide.y * wide * 0.5);
    vec3 dim = vec3(0.17, 0.18, 0.2); vCore = mix(dim, aLine.z > 0.5 ? vec3(0.75, 0.015, 0.025) : uColor[id], 0.12 + 0.88 * show); vRim = mix(dim * 1.25, aLine.z > 0.5 ? vec3(1.5) : uEdge[id], show);
    vAcross = aSide.z; vFar = aLine.y; vGone = aLine.z;
    vRimAt = mix(0.9, 0.76, smoothstep(2.0, 5.0, wide / (-(viewMatrix * vec4(position, 1.0)).z * uMpp))); // from far away the colour needs the room`], ['varying vec3 vCore; varying vec3 vRim; varying float vAcross; varying float vFar; varying float vGone; varying float vRimAt;', `
    if (vGone > 0.5 && fract(vFar / 7.0) > 0.62) discard;
    float soft = fwidth(vAcross); diffuseColor.rgb = mix(vCore, vRim, smoothstep(vRimAt - soft, vRimAt + soft, abs(vAcross)));`], 12));
  lines.name = 'bus-lines'; lines.frustumCulled = false; shown.add(lines);

  // ---- Stops: a round marker on the ground, and up close a post ----
  const total = DATA.stops.length, spots = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4), round = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
  const discGeo = new THREE.InstancedBufferGeometry(); discGeo.index = round.index; discGeo.setAttribute('position', round.attributes.position); discGeo.setAttribute('aSpot', spots); discGeo.instanceCount = total; // x, z, gone, shown
  const discs = new THREE.Mesh(discGeo, paint(u, ['attribute vec4 aSpot; varying float vR; varying vec3 vRing; varying float vShow;', `
    vec3 spot = vec3(aSpot.x, 0.0, aSpot.y); float r = sized(spot, ${DISC.toFixed(1)}, ${DISC_MIN}, ${DISC_MAX}) * (0.55 + 0.45 * aSpot.w); vR = length(position.xz); vShow = aSpot.w;
    vec3 transformed = spot + position * r; transformed.y = 0.25 + 0.7 * (r - ${DISC_MIN} * 0.55); vRing = aSpot.z > 0.5 ? vec3(0.75, 0.015, 0.025) : vec3(0.007, 0.022, 0.07);`], ['varying float vR; varying vec3 vRing; varying float vShow;', `
    float soft = fwidth(vR); diffuseColor.rgb = mix(vec3(0.3), mix(vec3(1.5), vRing, smoothstep(0.58 - soft, 0.58 + soft, vR)), 0.15 + 0.85 * vShow);`], 13));
  discs.name = 'bus-stops'; discs.frustumCulled = false; shown.add(discs);
  let posts = null; // made when the layer is first switched on
  function makePosts() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), box = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
    g.fillStyle = '#6d747c'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, 112, 128); g.fillStyle = '#1d3f78'; box(5, 5, 102, 118, 8); // navy plate with a white rim
    g.fillStyle = '#fff'; box(26, 24, 60, 66, 9); g.fillRect(32, 88, 11, 13); g.fillRect(69, 88, 11, 13); g.fillStyle = '#1d3f78'; box(32, 39, 48, 25, 3); box(41, 29, 30, 6, 2); g.beginPath(); g.arc(36, 77, 4.500, 0, 7); g.arc(76, 77, 4.500, 0, 7); g.fill();
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const pole = new THREE.CylinderGeometry(0.035, 0.035, 2.7, 6, 1, true).translate(0, 1.35, 0), plate = new THREE.BoxGeometry(0.42, 0.48, 0.025).translate(0, 2.4, 0.04);
    const plain = (geo, all) => { const uv = geo.attributes.uv, nz = geo.attributes.normal; for (let i = 0; i < uv.count; i++) if (all || Math.abs(nz.getZ(i)) < 0.5) uv.setXY(i, 0.95, 0.5); else uv.setX(i, uv.getX(i) * 0.875); return geo; };
    posts = new THREE.InstancedMesh(mergeGeometries([plain(pole, true), plain(plate)]), new THREE.MeshStandardMaterial({ map, roughness: 0.6 }), total); posts.name = 'bus-posts'; posts.frustumCulled = false; posts.count = 0; shown.add(posts);
  }

  let on = false, laid = null, drawn = null, picked = null, eyeX = 1e9, eyeZ = 0, gone = new Set();

  function build() {
    drawn = streets.network(); laid = layBuses(DATA, today, streets.todayShape, drawn, streets.shape(), records());
    let points = 0; for (const r of laid.ribbons) points += r.pts.length / ROW;
    const pos = new Float32Array(points * 6), off = new Float32Array(points * 6), side = new Float32Array(points * 6), about = new Float32Array(points * 6), index = new Uint32Array((points - laid.ribbons.length) * 6); let v = 0, i = 0;
    for (const r of laid.ribbons) {
      const p = r.pts, n = p.length / ROW; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let k = 0; k < n; k++) {
        const q = k * ROW, x = p[q], z = p[q + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
        if (k) { const a = v - 2; index[i++] = a; index[i++] = a + 1; index[i++] = v; index[i++] = v; index[i++] = a + 1; index[i++] = v + 1; }
        for (let s = -1; s < 2; s += 2, v++) { const w = v * 3; pos[w] = x; pos[w + 2] = z; off[w] = p[q + 2]; off[w + 1] = p[q + 3]; off[w + 2] = p[q + 6]; side[w] = p[q + 4] * s; side[w + 1] = p[q + 5] * s; side[w + 2] = s; about[w] = r.line; about[w + 1] = p[q + 7]; about[w + 2] = r.gone ? 1 : 0; }
      }
      r.box = [x0, z0, x1, z1];
    }
    lines.geometry.dispose(); const g = lines.geometry = new THREE.BufferGeometry(); g.setIndex(new THREE.BufferAttribute(index, 1));
    for (const [name, a] of [['position', pos], ['aOff', off], ['aSide', side], ['aLine', about]]) g.setAttribute(name, new THREE.BufferAttribute(a, 3));
    eyeX = 1e9; mark();
  }
  /** Lines and stops that belong to what was picked keep their colour, the rest steps back. */
  function mark() {
    const keep = picked && (picked.only ?? (picked.stop !== undefined ? DATA.stops[picked.stop][3] : [picked.line])), show = u.uShow.value; for (let i = 0; i < N; i++) show[i] = !keep?.length || keep.includes(i) ? 1 : 0;
    laid?.stops.forEach((s, i) => { const has = DATA.stops[i][3]; spots.setXYZW(i, s.x, s.z, s.gone ? 1 : 0, !picked || picked.stop === i || (picked.stop === undefined && has.includes(picked.line)) || picked.only?.some((l) => has.includes(l)) ? 1 : 0); }); spots.needsUpdate = true;
  }
  const M = new THREE.Matrix4();
  function placePosts() {
    eyeX = camera.position.x; eyeZ = camera.position.z; let n = 0; const far = POSTS + 12;
    if (camera.position.y < POSTS) for (const s of laid.stops) if (!s.gone && Math.hypot(s.x - eyeX, s.z - eyeZ) < far) { M.makeRotationY(Math.atan2(s.dx, s.dz)).setPosition(s.x, world.groundAt(s.x, s.z), s.z); posts.setMatrixAt(n++, M); }
    posts.count = n; if (n) posts.instanceMatrix.needsUpdate = true;
  }

  // ---- What is under the pointer ----
  const V = new THREE.Vector4(), MVP = new THREE.Matrix4(); let W = 1, H = 1, L = 0, T = 0;
  /** Where a point of the ground is on screen (px); V.w is its distance. */
  const toScreen = (x, y, z) => { V.set(x, y, z, 1).applyMatrix4(MVP); return V.w > 0.5 ? [L + (V.x / V.w * 0.5 + 0.5) * W, T + (0.5 - V.y / V.w * 0.5) * H, V.w] : null; };
  const sized = (depth, px, lo, hi) => Math.min(hi, Math.max(lo, depth * u.uMpp.value * px));
  function find(x, y, src) {
    if (!on || !laid || !root.visible || world.overlayOn()) return null; const p = world.level(x, y), r = dom.getBoundingClientRect(); W = r.width; H = r.height; L = r.left; T = r.top;
    camera.updateMatrixWorld(); MVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); scale(); const reach = REACH[src] ?? REACH.mouse; let best = null;
    laid.stops.forEach((s, i) => {
      const q = toScreen(s.x, 0.5, s.z); if (!q || Math.abs(q[0] - x) > 200 || Math.abs(q[1] - y) > 400) return; const px = sized(q[2], DISC, DISC_MIN, DISC_MAX) / (q[2] * u.uMpp.value); let d = Math.hypot(q[0] - x, q[1] - y) - px;
      if (q[2] < POSTS && !s.gone) { const top = toScreen(s.x, 2.4, s.z); if (top) d = Math.min(d, Math.hypot(top[0] - x, top[1] - y) - 0.3 / (top[2] * u.uMpp.value)); }
      if (d < reach * 0.7 && (!best || d < best.d)) best = { d, stop: i };
    });
    if (best || !p) return best;
    const room = 60 + 3 * (reach + 60) * p.distanceTo(camera.position) * u.uMpp.value; // roughly: how far around that spot a line can be and still be near on screen
    for (const b of laid.ribbons) {
      if (p.x < b.box[0] - room || p.x > b.box[2] + room || p.z < b.box[1] - room || p.z > b.box[3] + room) continue; let was = null;
      for (let k = 0; k < b.pts.length; k += ROW) {
        const e = b.pts; let q = toScreen(e[k], 0.4, e[k + 1]); if (q) { const w = Math.min(sized(q[2], WIDE, THIN, FAT), e[k + 6]); q = toScreen(e[k] + e[k + 2] * w, 0.24 + 0.16 * w, e[k + 1] + e[k + 3] * w); if (q) q.push(w); }
        if (q && was) { const ux = q[0] - was[0], uy = q[1] - was[1], t = Math.min(1, Math.max(0, ((x - was[0]) * ux + (y - was[1]) * uy) / (ux * ux + uy * uy || 1))), z = was[2] + (q[2] - was[2]) * t, d = Math.hypot(was[0] + ux * t - x, was[1] + uy * t - y) - q[3] / 2 / (z * u.uMpp.value); if (d < reach && (!best || d < best.d)) best = { d, line: b.line, street: b.street, base: b.base, road: b.road, gone: b.gone }; }
        was = q;
      }
    }
    return best;
  }

  // ---- The card ----
  const make = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  const when = (date) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;
  const say = (words) => words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
  /** Which runs of a line, in words: "north and south, weekday daytime". */
  function runsText(l, mask = -1) {
    const by = new Map(); LINES[l].runs.forEach(([, way, time], k) => { if (!(mask & (1 << k))) return; const extra = time.match(/ \((.*)\)$/)?.[1], t = time.replace(/ \(.*\)$/, '').replace(/ (mornings|afternoons)$/, ' daytime'), key = extra ? `${t} (${extra})` : t; if (!by.has(key)) by.set(key, new Set()); if (way) by.get(key).add(way); });
    for (const t of [...by.keys()]) if (/\(Hopper\)/.test(t) && by.has(t.replace(' (Hopper)', ''))) by.delete(t); // a Hopper only leaves its line early
    return [...by].map(([t, ways]) => [say([...ways]), t].filter(Boolean).join(', ')).join('; ');
  }
  const here = (at) => (at.road !== undefined ? DATA.roads[at.road].l : at.street ? linesOn(DATA, base, records(), at.street) : at.base ? DATA.streets[at.base] : []);
  function show(at) { picked = at; mark(); card(); world.wake(); }
  function card() {
    const box = $('bus-card'); if (!box) return; box.hidden = !picked; if (!picked) return; const out = [], head = make('div', undefined, 'bus-head'), close = make('button', '×', 'bus-close'); close.setAttribute('aria-label', 'Close'); close.addEventListener('click', () => show(null));
    const pick = (l, on2) => { const b = badge(LINES[l], 'button'); b.setAttribute('aria-label', `Show ${LINES[l].ref} ${LINES[l].name}`); b.setAttribute('aria-pressed', String(!!on2)); b.addEventListener('click', () => show({ ...picked, ...(picked.stop !== undefined ? { only: picked.only?.length === 1 && picked.only[0] === l ? undefined : [l] } : { line: l }) })); return b; };
    let dates;
    if (picked.stop !== undefined) {
      const [name, , , ls] = DATA.stops[picked.stop]; head.append(make('h3', name || 'Bus stop')); out.push(make('p', ls.length ? 'Bus stop. Routes mapped here:' : 'Bus stop. None of the mapped routes lists it.', 'muted')); dates = ls.map((l) => LINES[l].edited);
      const list = make('ul'); for (const l of ls) { const li = make('li'); li.append(pick(l, picked.only?.[0] === l), make('span', LINES[l].name), make('small', runsText(l), 'muted')); list.append(li); } out.push(list);
      if (laid?.stops[picked.stop].gone) out.push(make('p', 'Its street is removed in this plan.', 'bad'));
    } else {
      const l = picked.line, all = here(picked), mine = all.find((e) => e[0] === l), others = all.filter((e) => e[0] !== l).sort((a, b) => a[0] - b[0]); head.append(badge(LINES[l]), make('h3', LINES[l].name)); dates = [LINES[l].edited];
      const id = picked.street, name = id ? streets.nameOf({ kind: 's', id }) : picked.base ? base.get(picked.base).n || 'this street' : null;
      out.push(make('p', `${name && id ? `On ${name}: ` : ''}${runsText(l, mine?.[1])}`)); const none = id && !hasLane(id);
      if (picked.gone || none) out.push(make('p', `${name} ${none ? 'has no car or bus lane' : 'is removed'} in this plan: ${sentence(all.map((e) => e[0]))}`, 'bad'));
      if (others.length) { const row = make('p', 'Also here ', 'bus-row'); row.append(...others.map((e) => pick(e[0]))); out.push(row); }
      if (id) { const b = make('button', 'Select this street', 'bus-street'); b.addEventListener('click', () => { show(null); streets.select({ kind: 's', id }); world.wake(); }); out.push(b); }
    }
    head.append(close); out.push(make('p', `OpenStreetMap${dates.length ? `, last edited ${when(dates.sort().at(-1))}` : ''}; no timetable. Evening and Sunday routes are not in the map data.`, 'muted note')); box.replaceChildren(head, ...out);
  }
  const hasLane = (id) => drawnNow().streets.get(id)?.x.some((s) => s[0] === 'l' || s[0] === 'u') ?? true, drawnNow = () => streets.network();
  /** "Bus routes 13 and 22 use this street and would need a detour." */
  const sentence = (ls) => { const n = [...new Set(ls)].sort((a, b) => a - b).map((l) => LINES[l].ref); return `Bus route${n.length > 1 ? 's' : ''} ${say(n)} use${n.length > 1 ? '' : 's'} this street and would need a detour.`; };

  // ---- When the plan changes ----
  /** Real streets with bus lines of which the plan leaves nothing, or not all. */
  function missing() { const out = new Set(); if (!streets.planOn) return out; const net = streets.network(), rec = records(), copies = copiesIn(rec); for (const id of Object.keys(rec)) if (rec[id].gone && DATA.streets[id] && base.has(id)) { let to = 0; for (const c of carriers(base.get(id), net, copies)) if (c.a <= to + 0.02) to = c.b; if (to < 0.98) out.add(id); } return out; }
  function sync() {
    const now = missing(), fresh = [...now].filter((id) => !gone.has(id)); gone = now;
    // Removing a street says so in a notice (streets.js); the buses it takes away belong into the same sentence.
    if (fresh.length) queueMicrotask(() => { const t = $('notice')?.textContent ?? ''; if (/ removed .*Undo brings/.test(t) && !/Bus route/.test(t)) world.notice(`${t} ${sentence(fresh.flatMap((id) => DATA.streets[id].map((e) => e[0])))}`); });
    if (!on) return; build();
    if (picked && picked.stop === undefined && picked.base) { const c = carriers(base.get(picked.base), drawn, copiesIn(records())); if (!c.some((q) => q.id === picked.street)) picked = { ...picked, street: c[0]?.id ?? null, gone: !c.length }; else picked.gone = false; mark(); }
    card();
  }
  const scale = () => { u.uMpp.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / (camera.zoom * Math.max(1, dom.clientHeight)); };

  return {
    root, sync,
    get on() { return on; },
    update() {
      if (!on) return; scale(); u.uDay.value = fill ? 0.5 + 0.5 * THREE.MathUtils.clamp((fill.intensity - 0.42) / 0.33, 0, 1) : 1;
      if (streets.network() !== drawn) build(); // while a street is being dragged
      if (Math.hypot(camera.position.x - eyeX, camera.position.z - eyeZ) > 8 || (posts.count === 0) === (camera.position.y < POSTS)) placePosts();
    },
    setOn(v) { on = v; shown.visible = v; if (v) { if (!posts) makePosts(); build(); } else if (picked) show(null); world.wake(); },
    /** Shows the card of the line or stop there. Anywhere else closes it. */
    click(x, y, src) { if (!on) return false; const at = find(x, y, src); if (at || picked) show(at); return !!at; },
    tip(x, y, src) { if (!on) return null; const at = find(x, y, src); if (!at) return null; if (at.stop !== undefined) { const [name, , , ls] = DATA.stops[at.stop]; return [name || 'Bus stop', ls.map((l) => LINES[l].ref).join(', ')].filter(Boolean).join(': '); } return `${LINES[at.line].ref} ${LINES[at.line].name}${at.gone ? ': street removed in this plan' : ''}`; },
    /** Closes the card, for clicks that never get here (on a building). */
    close() { if (picked) show(null); },
    /** Which lines use a street, whether the layer is on or not: [{ ref, name, colour, ink, runs }, ...] by number. */
    routesOn: (id) => linesOn(DATA, base, records(), id).map(([l, runs]) => ({ ref: LINES[l].ref, name: LINES[l].name, colour: LINES[l].colour, ink: LINES[l].ink, runs: runsText(l, runs) })).sort((a, b) => a.ref - b.ref),
    hasLane, get laid() { return laid; },
  };
}
