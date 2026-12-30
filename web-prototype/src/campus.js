// Turns campus.json (footprints, roads, grass, water in meters) into three.js meshes.
// 1 three.js unit = 1 meter. x = east, z = south, y = up.

import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { addFacade, MAT } from './facade.js';
import { buildingGeometry } from './roofs.js';
import { LANDMARKS } from './landmarks.js';
import { FACADES, DEEP, frontKey } from './facades.js';
import { dress } from './facadekit.js';
import { canopy, COURT } from './foundfacades.js';
import { valleyGeometry, waterGeometry, reedGeometry, drapeLine } from './creek.js';
import { chains, strip, patch, bed, thin } from './paving.js';
import CHIMNEYS from '../data/chimneys.json';
import { gunzipSync } from 'three/addons/libs/fflate.module.js';

// One color per building type, like an architect's massing model.
export const CATEGORY_STYLE = {
  academic:    { label: 'Academic',      wall: 0xb5523b, roof: 0xe9e1d3 }, // brick
  residential: { label: 'Residential',   wall: 0xe8dcc4, roof: 0xf6f1e7 }, // cream
  commercial:  { label: 'Commercial',    wall: 0x8fa3b3, roof: 0xe4e8ea }, // blue-grey
  civic:       { label: 'Civic & sport', wall: 0xd6a85c, roof: 0xf1e6cf }, // sand
  parking:     { label: 'Parking',       wall: 0x9a9a96, roof: 0xc9c9c4 }, // concrete
  other:       { label: 'Other',         wall: 0xc8beb0, roof: 0xeeeae2 }, // stone
};

// A flat list [x0,z0,x1,z1,...] becomes a THREE.Shape. Shapes live in the XY plane,
// so we store -z as y; rotating the extrusion -90 degrees about X later puts it back on the ground.
function toShapePoints(flat) {
  const pts = [];
  for (let i = 0; i < flat.length; i += 2) pts.push(new THREE.Vector2(flat[i], -flat[i + 1]));
  return pts;
}

function ringsToShape([outer, ...holes]) {
  const shape = new THREE.Shape(toShapePoints(outer));
  for (const h of holes) shape.holes.push(new THREE.Path(toShapePoints(h)));
  return shape;
}

// Footprint area with the shoelace formula, for the info panel.
function ringArea(flat) {
  let a = 0;
  for (let i = 0; i < flat.length; i += 2) {
    const j = (i + 2) % flat.length;
    a += flat[i] * flat[j + 1] - flat[j] * flat[i + 1];
  }
  return Math.abs(a / 2);
}

const FLOOR = 3.5; // default storey height (m) when a building has no floor count
/** On a pitched roof, level spots under 30 m² (ridges, valleys, dormer tops) take the sloped paint, not the flat-roof one. */
function mergeSmallFlats(pos, part, start, count) {
  const parent = new Map(), area = new Map();
  const key = (j) => `${Math.round(pos[j * 3] * 10)},${Math.round(pos[j * 3 + 2] * 10)}`;
  const find = (k) => { while (parent.get(k) !== k) { parent.set(k, parent.get(parent.get(k))); k = parent.get(k); } return k; };
  let sloped = false;
  const flats = [];
  for (let j = start; j < start + count; j += 3) {
    if (part[j] === 1) sloped = true;
    if (part[j] !== 0) continue;
    const ks = [key(j), key(j + 1), key(j + 2)];
    for (const k of ks) if (!parent.has(k)) parent.set(k, k);
    parent.set(find(ks[1]), find(ks[0])); parent.set(find(ks[2]), find(ks[0]));
    flats.push([j, ks[0]]);
  }
  if (!sloped) return;
  for (const [j, k] of flats) {
    const [ax, az, bx, bz, cx, cz] = [0, 1, 2].flatMap((q) => [pos[(j + q) * 3], pos[(j + q) * 3 + 2]]);
    area.set(find(k), (area.get(find(k)) ?? 0) + Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) / 2);
  }
  for (const [j, k] of flats) if (area.get(find(k)) < 30) part[j] = part[j + 1] = part[j + 2] = 1;
}

/** Storey height for the facade: the building's height split over its floors, kept to a believable range. */
export function storeyHeight(b) { return b.f ? Math.min(5.5, Math.max(2.8, b.h / b.f)) : FLOOR; }
export const KIND = { residential: 0, parking: 2 }; // anything else: 1 (larger windows). 0 = house, 2 = no windows
const kindOf = (b) => (b.c === 'residential' && b.h >= 14 ? 1 : KIND[b.c] ?? 1); // apartment blocks aren't houses

/**
 * One building's triangles: hand-modelled (landmarks.js), or its measured walls and roof, dressed with what a photo shows
 * (facades.js) when there is one. The added pieces go after the walls; `plain` marks wall corners that get no pattern.
 */
/** Takes a bump out of a scanned roof where the spec models that part properly itself. to(x, y, z) gives the new height. */
function trimRoof(base, to) {
  const { position: p, normal: n } = base.geometry.attributes, [A, B, C] = [0, 1, 2].map(() => new THREE.Vector3());
  for (let i = 0; i < base.roofCount; i += 3) {
    let moved = false;
    for (let k = i; k < i + 3; k++) { const y = p.getY(k), t = to(p.getX(k), y, p.getZ(k)); if (t !== y) { p.setY(k, t); base.top[k] = t; moved = true; } }
    if (!moved) continue;
    A.fromBufferAttribute(p, i); B.fromBufferAttribute(p, i + 1).sub(A); C.fromBufferAttribute(p, i + 2).sub(A); B.cross(C);
    if (B.length() < 1e-6) continue;
    B.normalize(); for (let k = i; k < i + 3; k++) n.setXYZ(k, B.x, B.y, B.z);
  }
}

function buildingPart(b, roof) {
  const made = LANDMARKS[b.n]?.();
  if (made) return made;
  const spec = FACADES[frontKey(b)] ?? (b.k === 'roof' || b.k === 'shelter' ? canopy(b) : null);
  if (roof && spec?.eave) { const n = roof.rings.reduce((a, b) => a + b, 0); roof = { ...roof, y: roof.y.map((y, i) => (i < n && Math.abs(y - spec.eave) < 3.5 ? spec.eave : y)) }; }
  if (roof && spec?.lift) roof = { ...roof, y: roof.y.map((y, i) => spec.lift(roof.xz[i * 2], y, roof.xz[i * 2 + 1])) };
  const base = buildingGeometry(b.r, roof, spec?.height ?? b.h);
  if (!spec) return base;
  if (spec.wall) { b.wm = spec.wall; b.ws = 'photo'; }
  if (spec.roof) { b.rc = spec.roof; b.rs = 'seen'; }
  if (spec.trimRoof) trimRoof(base, spec.trimRoof);
  const d = dress(spec, base, MAT[b.wm] ?? MAT.stucco, CHIMNEYS[b.n]), n = base.top.length, more = d.top.length;
  const g = new THREE.BufferGeometry(), old = base.geometry.attributes;
  const join = (a, extra) => { const out = new Float32Array(a.length + extra.length); out.set(a); out.set(extra, a.length); return new THREE.BufferAttribute(out, 3); };
  g.setAttribute('position', join(old.position.array, d.pos)); g.setAttribute('normal', join(old.normal.array, d.nrm));
  g.addGroup(0, base.roofCount, 0); g.addGroup(base.roofCount, n + more - base.roofCount, 1);
  const plain = new Uint8Array(n);
  for (const w of base.walls) if (d.seen.has(w)) plain.fill(1, w.start, w.end);
  const p = g.attributes.position.array; // walls left out (open porches) shrink to nothing
  for (const w of d.hidden) for (let k = w.start * 3; k < w.end * 3; k++) p[k] = p[w.start * 3 + (k % 3)];
  const wall = base.wall.slice(), top = base.top.slice();
  for (const v of d.wall) wall.push(v);
  for (const v of d.top) top.push(v);
  return { geometry: g, wall, top, roofCount: base.roofCount, plain, extra: { from: n, mats: d.mats, colors: d.colors, pane: d.pane } };
}

/** 0 by day, 1 at night: lights up the windows of the merged building mesh. */
export function setFacadeNight(group, night) { group.userData.merged.material.userData.facade.uNight.value = night; }
/** 1 covers the roofs in snow (winter), 0 clears them. */
export function setSnow(group, amount) { group.userData.merged.material.userData.facade.uSnow.value = amount; }
/** Show or hide the window pattern. */
export function setWindows(group, on) { group.userData.merged.material.userData.facade.uWindows.value = on ? 1 : 0; }

// ---- Model paints ----
// Roofs: eight paints, matched to the aerial photo per building by tools/bake_colors.py (rc = [flat, sloped] index), and more that only facades.js picks.
const ROOF_PAINT = [0x4d5159, 0x7d7e80, 0xc6c2b8, 0xa39782, 0xa85a3c, 0x67503f, 0x6f8f7e, 0x62778c, 0x985241]; // charcoal, grey, white, gravel, terracotta, brown, copper green, steel blue; the Union's new clay tile
// Walls by material (wm). Several tones where a material varies; which one a building gets is only for variety.
const WALL_PAINT = {
  brick: [0xa0604e, 0x965747, 0xab6d58, 0x8f574b], buff: [0xcfae82, 0xc4a27a, 0xd8bd95], orange: [0xb87552], terra: [0xa3664c], russet: [0x8c4432],
  limestone: [0xcac2ae], sandstone: [0xb8a48e], concrete: [0xbdb8ad, 0xb0aca3], stucco: [0xdccfb6, 0xcfc2ac, 0xe0d8c8],
  wood: [0xe6e1d4, 0xd9d2bf, 0xb7bfa6, 0xadbac2, 0xd8c39a, 0xc9b8a4],
  whitepanel: [0xdde0e0], greypanel: [0x85878a], navypanel: [0x3a4155], bronzepanel: [0x7a7064], taupe: [0xa89e8f], // apartment towers (towers.js)
};
const linear = (hex) => new THREE.Color(hex);
const ROOF_C = ROOF_PAINT.map(linear), WALL_C = Object.fromEntries(Object.entries(WALL_PAINT).map(([k, v]) => [k, v.map(linear)]));
const TYPE_ROOF = {}, TYPE_WALL = {};
for (const [cat, st] of Object.entries(CATEGORY_STYLE)) { TYPE_ROOF[cat] = linear(st.roof); TYPE_WALL[cat] = linear(st.wall); }
const hash = (i) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

/**
 * Buildings, drawn fast: every building is merged into ONE mesh, so the GPU draws the whole town in a single call
 * (instead of ~6 calls per building for view, shadow and AO). Each building also keeps its own invisible mesh
 * ("stand-in") in the returned group: clicking, hovering, search and the info panel use those, and the selected
 * building's stand-in gives outline.js the shape to draw its orange line around.
 * `roofs` holds the measured roof shapes (see roofs.js); buildings without one get a flat top at their height.
 */
export function buildBuildings(data, roofs) {
  const group = new THREE.Group();
  group.name = 'buildings';
  const standInMaterial = new THREE.MeshBasicMaterial();
  const parts = data.buildings.map((b, i) => buildingPart(b, roofs[i]));
  const total = parts.reduce((s, p) => s + p.top.length, 0);
  const pos = new Float32Array(total * 3), nrm = new Float32Array(total * 3), build = new Float32Array(total * 4), wall = new Float32Array(total * 3);
  const owner = new Uint16Array(total), part = new Uint8Array(total); // which building, and 0 roof / 1 sloped roof / 2 wall
  const own = new Float32Array(total * 3).fill(-1); // hand-modelled parts bring their own colours
  const pane = new Float32Array(total * 4); // rows of windows, see facade.js
  const start = new Uint32Array(parts.length + 1); // each building's own stretch of corners, so the plan can lift it out
  let v = 0;
  data.buildings.forEach((b, i) => {
    const { geometry, wall: w, top, roofCount, mats, colors, plain, extra } = parts[i], n = top.length, N = geometry.attributes.normal.array;
    const mesh = new THREE.Mesh(geometry, standInMaterial);
    mesh.visible = false; // never drawn unless selected; raycasting still finds it
    // f floors at/above ground (fs: uiuc|web|osm|est), fb below ground, fg: count includes a ground floor,
    // hs: where the height comes from (lidar|osm|web|floors|typ|overture), y: year built, id: UIUC building number,
    // wm/ws: wall material and its source (osm|web|typ), rs: roof colour source (photo|typ)
    mesh.userData = { name: b.n, height: b.h, category: b.c, kind: b.k, area: ringArea(b.r[0]),
      floors: b.f ?? null, floorsSource: b.fs ?? null, below: b.fb ?? 0, groundFloor: !!b.fg,
      heightSource: b.hs ?? 'overture', year: b.y ?? null, rebuilt: b.yr ?? null, uiucId: b.id ?? null,
      roofMeasured: !!roofs[i] && !b.added, added: b.added ?? null, roofColor: b.rs ?? 'typ', wall: b.wm ?? null, wallSource: b.ws ?? 'typ', modelled: !!mats, facade: FACADES[frontKey(b)] && !mats ? frontKey(b) : null, same: FACADES[frontKey(b)]?.same, deep: DEEP.includes(frontKey(b)), shape: geometry };
    group.add(mesh);
    pos.set(geometry.attributes.position.array, v * 3); nrm.set(N, v * 3); owner.fill(i, v, v + n);
    const storey = b.f && b.fs !== 'est' ? storeyHeight(b) : 0, kind = kindOf(b), mat = MAT[b.wm] ?? MAT.stucco, seed = hash(i);
    for (let k = 0; k < n; k++) {
      const up = N[k * 3 + 1], j = v + k, isWall = k >= roofCount, f = k - (k % 3);
      // A steep "roof" face at least 4 m tall is a step between two levels: painted like a wall (an exactly upright one from 1.4 m). Smaller ones (dormers,
      // chimneys, roof equipment) keep the roof's colour.
      const step = !isWall && up < 0.4 && Math.max(top[f], top[f + 1], top[f + 2]) - Math.min(top[f], top[f + 1], top[f + 2]) > (up < 0.02 ? 1.4 : 4);
      part[j] = isWall || step ? 2 : up < 0.975 ? 1 : 0;
      build[j * 4] = top[k]; build[j * 4 + 1] = step ? 2 : kind; build[j * 4 + 2] = storey;
      build[j * 4 + 3] = part[j] === 2 ? mat : part[j] ? MAT.sloped : MAT.flat;
      wall[j * 3] = step ? pos[j * 3] + pos[j * 3 + 2] : w[k * 2]; wall[j * 3 + 1] = w[k * 2 + 1]; wall[j * 3 + 2] = seed;
    }
    // The three corners of a face must agree on what the face is, or patterns would blend across it.
    for (let k = 0; k < roofCount; k += 3) {
      const j = v + k, p = Math.min(part[j], part[j + 1], part[j + 2]) === 2 ? 2 : Math.min(2, Math.round((part[j] + part[j + 1] + part[j + 2]) / 3)) === 0 ? 0 : 1;
      for (let q = 0; q < 3; q++) part[j + q] = p;
    }
    if (mats) {
      own.set(colors, v * 3);
      for (let k = 0; k < n; k++) { part[v + k] = mats[k] >= MAT.flat ? 0 : 2; build[(v + k) * 4 + 1] = 2; build[(v + k) * 4 + 3] = mats[k]; }
    }
    mergeSmallFlats(pos, part, v, roofCount);
    for (let j = v; j < v + roofCount; j++) { build[j * 4 + 1] = part[j] === 2 ? 2 : kind; build[j * 4 + 3] = part[j] === 2 ? mat : part[j] ? MAT.sloped : MAT.flat; }
    if (plain) for (let k = 0; k < plain.length; k++) if (plain[k]) build[(v + k) * 4 + 1] = 2;
    if (extra) {
      const e = v + extra.from;
      own.set(extra.colors, e * 3); pane.set(extra.pane, e * 4);
      for (let k = 0; k < extra.mats.length; k++) { part[e + k] = extra.mats[k] >= MAT.flat ? 0 : 2; build[(e + k) * 4 + 1] = 2; build[(e + k) * 4 + 3] = extra.mats[k]; }
    }
    v += n; start[i + 1] = v;
  });

  // The merged mesh, with a color per vertex so walls, roofs and building types can differ without extra draws.
  const merged = new THREE.BufferGeometry();
  const attr = (name, arr, size) => merged.setAttribute(name, new THREE.BufferAttribute(arr, size));
  attr('position', pos, 3); attr('normal', nrm, 3); attr('aBuild', build, 4); attr('aWall', wall, 3); attr('aPane', pane, 4); attr('color', new Float32Array(total * 3), 3);
  const mesh = new THREE.Mesh(merged, addFacade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })));
  mesh.name = 'buildings-merged';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { owner, part, own, start, buildings: data.buildings };
  group.userData.merged = mesh;
  paint(mesh, 'painted');
  return group;
}

// 'painted': real roof colours and wall materials. 'type': one plain colour per building type.
function paint(mesh, mode) {
  const { owner, part, own, buildings } = mesh.userData, col = mesh.geometry.attributes.color;
  let last = -1, wall, roofs;
  for (let i = 0; i < owner.length; i++) {
    if (owner[i] !== last) {
      const b = buildings[last = owner[i]], walls = WALL_C[b.wm] ?? WALL_C.stucco;
      wall = mode === 'type' ? TYPE_WALL[b.c] : walls[Math.floor(hash(last + 0.5) * walls.length)];
      roofs = mode === 'type' ? [TYPE_ROOF[b.c], TYPE_ROOF[b.c]] : (b.rc ?? [2, 2]).map((k) => ROOF_C[k]);
    }
    if (mode !== 'type' && own[i * 3] >= 0) { col.setXYZ(i, own[i * 3], own[i * 3 + 1], own[i * 3 + 2]); continue; }
    const c = part[i] === 2 ? wall : roofs[part[i]];
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
  mesh.material.userData.facade.uPaint.value = mode === 'type' ? 0 : 1;
}

/** Switch the buildings to 'painted', 'type' (colors) or 'hidden' (Realistic view: still clickable, not drawn). */
export function setColorMode(group, mode) {
  const m = group.userData.merged;
  m.material.visible = mode !== 'hidden';
  m.castShadow = mode !== 'hidden';
  if (mode !== 'hidden') paint(m, mode);
}

// Flat layers lie a few centimetres apart and are pushed apart a little more in the depth buffer, by a fixed number of its steps.
// (Not by a share of their slope: at eye level that let roads cover the feet of whatever stands in front of them.)
export const inFront = (order) => ({ polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -8 * order });
/** Strips from paving.js as a mesh geometry, with what the SLABS shader needs. */
export function bedGeometry({ pos, up, slab, ends }) {
  const g = new THREE.BufferGeometry();
  for (const [name, a, n] of [['position', pos, 3], ['normal', up, 3], ['aSlab', slab, 4], ['aEnds', ends, 4]]) if (a) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
  return g;
}
const onGround = (p, y = 0) => { const out = []; for (let i = 0; i < p.length; i += 2) out.push(p[i], y, p[i + 1]); return out; };

function flatShapes(ringsList, y) {
  const geoms = ringsList.map((r) => {
    const g = new THREE.ShapeGeometry(ringsToShape(r));
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    g.deleteAttribute('uv'); // ribbons have no uv, and merged pieces must share the same attributes
    return g.toNonIndexed();
  });
  return geoms.length ? mergeGeometries(geoms) : new THREE.BufferGeometry();
}

// Lots of small pieces are merged into one geometry per layer: one draw call instead of thousands.
function flatMesh(geom, color, order) {
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: 1, side: THREE.DoubleSide, ...inFront(order),
  });
  const m = new THREE.Mesh(geom, mat);
  m.receiveShadow = true;
  return m;
}

// Little additions to the standard material for the hand-made surfaces. `code` runs where the surface colour is known;
// it can use vG (world position in meters), mpp (meters per pixel) and the noise functions.
export function crafted(params, code, uniforms = {}, rough = '') {
  const m = new THREE.MeshStandardMaterial(params);
  m.userData.uniforms = uniforms;
  m.customProgramCacheKey = () => code + rough; // three.js would otherwise reuse the first crafted shader for all of them
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    const mixed = code.includes('vMix'); // the valley of the creek: what the ground is made of, per point
    if (mixed) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMix; varying vec3 vMix, vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = aMix; vUp = normal;');
    const slabs = code.includes('vSlab'); // laid by paving.js: how far to the edges and joints
    if (slabs) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSlab, aEnds; varying vec4 vSlab, vEnds;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSlab = aSlab; vEnds = aEnds;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        ${mixed ? 'varying vec3 vMix, vUp;' : ''} ${slabs ? 'varying vec4 vSlab, vEnds;' : ''} varying vec3 vG; ${Object.keys(uniforms).map((k) => `uniform ${uniforms[k].type} ${k};`).join(' ')}
        float gh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }
        // The same with whole numbers: gh runs out of digits for grains of millimetres far from the middle of campus.
        float gi(vec2 p) { uvec2 q = uvec2(ivec2(p)) * uvec2(1597334673u, 3812015801u); return float((q.x ^ q.y) * 1597334673u) / 4294967295.0; }
        float gw(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(gi(i), gi(i + vec2(1, 0)), f.x), mix(gi(i + vec2(0, 1)), gi(i + vec2(1, 1)), f.x), f.y); }
        // One layer of short pointed blades lying one way: x = how light this spot is, y = how high the blade stands (0: a gap).
        vec2 blades(vec2 p) { p *= vec2(115.0, 13.0); float row = floor(p.x); p.y += 9.0 * gi(vec2(row, 17.0)); vec2 id = vec2(row, floor(p.y)); float f = fract(p.y), v = gi(id);
          return step(abs(fract(p.x) - 0.5), 0.5 - 0.5 * f * f) * vec2(0.62 + 0.45 * f + 0.5 * (v - 0.5), 0.1 + v); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float mpp = max(length(fwidth(vG.xz)), 1e-4); ${code} }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        ${rough}`);
  };
  return m;
}
// Flocked lawn: broad patches of tone plus a fine fibre speckle close up.
const LAWN = /* glsl */`
  float flock = gn(vG.xz * 3.1) * (1.0 - smoothstep(0.1, 0.35, mpp)) + 0.5 * smoothstep(0.1, 0.35, mpp);
  float patchy = gn(vG.xz * 0.035) * 0.6 + gn(vG.xz * 0.17 + 9.0) * 0.4;
  vec3 lawnTone = vec3(1.0 + 0.34 * (patchy - 0.5) + 0.34 * (flock - 0.5));
  lawnTone.r *= 1.0 + 0.30 * (patchy - 0.5);
  { // blades of grass, close up only: streaks a few metres away, single blades around your feet
    float close = 1.0 - smoothstep(0.02, 0.09, mpp), feet = 1.0 - smoothstep(0.003, 0.010, mpp);
    if (close > 0.0) {
      vec2 q = vG.xz + 0.12 * vec2(gn(vG.xz * 2.0), gn(vG.zx * 2.0 + 5.0)), a = mat2(0.82, 0.57, -0.57, 0.82) * q, b = mat2(0.64, -0.77, 0.77, 0.64) * q;
      lawnTone *= 1.0 + close * (0.50 - 0.24 * feet) * (gw(a * vec2(34.0, 8.0)) * 0.42 + gw(b * vec2(29.0, 7.0) + 3.0) * 0.36 + gw(q * 13.0) * 0.22 - 0.5);
      if (feet > 0.0) {
        vec2 top = vec2(0.40, 0.0), l = blades(a); if (l.y > top.y) top = l; l = blades(b + 3.0); if (l.y > top.y) top = l; l = blades(q.yx + 7.0); if (l.y > top.y) top = l;
        lawnTone *= mix(1.0, top.x * 1.178, 0.75 * feet); // 1.178 keeps the average tone as it is
      }
    }
  }`;

const TURF = [-783.5, -711.5, 829.5, 972]; // the football field's artificial turf: x from, to, z from, to
/** GLSL: is this place inside a box [x from, to, z from, to]? */
const within = (box) => box.map((v, i) => `vG.${i < 2 ? 'x' : 'z'} ${i % 2 ? '<' : '>'} ${v.toFixed(2)}`).join(' && ');
/** Reads data/ground.bin.gz (tools/bake_ground.py): where the aerial photo shows plants (white) or paving (black). */
function greenMap(bytes) {
  const raw = gunzipSync(bytes), v = new DataView(raw.buffer, raw.byteOffset), nx = v.getUint32(4, true), nz = v.getUint32(8, true), cell = v.getFloat32(20, true);
  const t = new THREE.DataTexture(raw.slice(24, 24 + nx * nz), nx, nz, THREE.RedFormat); t.unpackAlignment = 1;
  const x0 = v.getFloat32(12, true), z0 = v.getFloat32(16, true), a = t.image.data; // no lawn under the football turf (stadium in venues.js)
  for (let j = Math.max(0, Math.ceil((TURF[2] - z0) / cell - 0.5)); (j + 0.5) * cell + z0 < TURF[3]; j++) for (let i = Math.max(0, Math.ceil((TURF[0] - x0) / cell - 0.5)); (i + 0.5) * cell + x0 < TURF[1]; i++) a[j * nx + i] = 0;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
  t.needsUpdate = true;
  return { texture: t, data: t.image.data, nx, nz, cell, x0: v.getFloat32(12, true), z0: v.getFloat32(16, true), frame: new THREE.Vector4(v.getFloat32(12, true), v.getFloat32(16, true), nx * cell, nz * cell) }; // corner and size
}

/** Ribbon along a line of x, y, z points. `thick` adds the sides and underside of a bridge deck. */
function ribbon3(line, width, lift, thick = 0) {
  const pos = [], L = [], n = line.length / 3, h = width / 2;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3, dx = line[b] - line[a], dz = line[b + 2] - line[a + 2], l = Math.hypot(dx, dz) || 1;
    const x = line[i * 3], y = line[i * 3 + 1] + lift, z = line[i * 3 + 2], ox = (-dz / l) * h, oz = (dx / l) * h;
    L.push([[x + ox, y, z + oz], [x - ox, y, z - oz], [x - ox, y - thick, z - oz], [x + ox, y - thick, z + oz]]);
  }
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...c, ...b, ...d);
  for (let i = 0; i + 1 < n; i++) for (let k = 0; k < (thick ? 4 : 1); k++) quad(L[i][k], L[i][(k + 1) % 4], L[i + 1][k], L[i + 1][(k + 1) % 4]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}

const COURT_CUT = within(COURT.box);
// Asphalt: broad patches, and close up the stones in it with a few hairline cracks.
export const ASPHALT = /* glsl */`diffuseColor.rgb *= 1.0 + 0.20 * (gn(vG.xz * 0.12) - 0.5) + 0.16 * (gn(vG.xz * 2.2) - 0.5) * (1.0 - smoothstep(0.12, 0.45, mpp));
  float close = 1.0 - smoothstep(0.02, 0.09, mpp);
  if (close > 0.0) {
    float feet = 1.0 - smoothstep(0.003, 0.012, mpp), crack = abs(gn(vG.xz * 0.45 + 0.35 * gw(vG.xz * 3.0) + 7.0) - 0.5);
    diffuseColor.rgb *= 1.0 + close * 0.16 * (gw(vG.xz * 31.0) - 0.5) + feet * (0.34 * (gw(vG.xz * 95.0) - 0.5) + 0.30 * smoothstep(0.70, 0.92, gw(vG.xz * 150.0 + 40.0)) - 0.03);
    diffuseColor.rgb *= 1.0 - 0.30 * close * (1.0 - smoothstep(0.0015, 0.004 + mpp * 0.4, crack)) * smoothstep(0.50, 0.62, gn(vG.xz * 0.21 + 30.0));
  }`;
// Close-up grain of plain paving.
const GRIT = 'if (mpp < 0.09) paving *= 1.0 + 0.12 * (1.0 - smoothstep(0.02, 0.09, mpp)) * (gw(vG.xz * 27.0) - 0.5) + 0.16 * (1.0 - smoothstep(0.003, 0.012, mpp)) * (gw(vG.xz * 190.0) - 0.5);';
// What every strip from paving.js knows close up: `side` = meters to the nearest edge, which gives way a little where soil and
// grass have crept over it. Needs a material made with SOFT, so that the ragged edge is smooth.
const EDGE = /* glsl */`float close = 1.0 - smoothstep(0.02, 0.09, mpp), feet = 1.0 - smoothstep(0.0015, 0.006, mpp), side = min(vSlab.x, vSlab.y);
  if (abs(vEnds.z + 2.0) < 0.5) side = min(side, vEnds.x);
  if (abs(vEnds.w + 2.0) < 0.5) side = min(side, vEnds.y);
  float aa = max(fwidth(side) * 0.7, 0.002), ragged = close > 0.0 ? close * (0.060 * gw(vG.xz * 2.6) * gw(vG.xz * 8.0 + 5.0) + 0.008 * gw(vG.xz * 30.0)) : 0.0;
  if (close > 0.0) diffuseColor.a *= mix(1.0, smoothstep(ragged - aa, ragged + aa, side), min(1.0, close * 3.0));`;
/** Edges drawn by how much of a pixel they cover, without the cost and sorting of see-through surfaces. The picture itself stays opaque. */
const SOFT = { alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
/** Concrete slabs: joints, a broomed surface with a smooth border around each slab, every slab a little different. From afar just the tone. */
export const SLABS = /* glsl */`${EDGE}
  float size = vSlab.w, slabNo = floor(vSlab.z), cut = abs(vSlab.z - floor(vSlab.z + 0.5)) * size, px = max(fwidth(vSlab.z) * size, 1e-4);
  if (abs(vSlab.z - vEnds.z) < 0.5) { cut = abs(vEnds.x); slabNo = vEnds.z - step(vEnds.x, 0.0); }
  if (abs(vSlab.z - vEnds.w) < 0.5) { cut = abs(vEnds.y); slabNo = vEnds.w - step(0.0, vEnds.y); }
  diffuseColor.rgb *= 1.0 + 0.12 * (gn(vG.xz * 0.3) - 0.5) + 0.14 * (gn(vG.xz * 3.7) * 0.6 + gn(vG.xz * 13.0) * 0.4 - 0.5) * (1.0 - smoothstep(0.03, 0.2, mpp));
  diffuseColor.rgb *= 1.0 + (0.10 * (gi(vec2(slabNo, 3.0)) - 0.5) + 0.05 * (gi(vec2(slabNo, 8.0)) - 0.5) * (fract(vSlab.z) - 0.5)) * (1.0 - smoothstep(0.05, 0.3, mpp));
  diffuseColor.rgb *= 1.0 - 0.55 * (1.0 - smoothstep(0.003, 0.007 + px, cut)) * min(1.0, 0.016 / px) * (1.0 - smoothstep(0.12, 0.4, px));
  if (close > 0.0) {
    float field = smoothstep(0.045, 0.06, min(cut, side - ragged)), broom = gw(vec2(vSlab.z * size * 150.0, vSlab.x * 4.0)) - 0.5, grit = gw(vG.xz * 260.0) - 0.5;
    diffuseColor.rgb *= 1.0 + close * (0.05 * smoothstep(0.1, 0.8, side) - 0.03 + 0.03 * (1.0 - field)) + feet * (0.16 * broom * field + 0.10 * grit);
    diffuseColor.rgb *= 1.0 - close * vec3(0.32, 0.35, 0.42) * (1.0 - smoothstep(0.0, 0.035 + 0.05 * gw(vG.xz * 5.0), side - ragged)); // soil along the edge
  }`;
/** What buildGround laid down, for src/plan/streets.js: kerbs are lowered where walks and drives cross them. */
export const laidOut = { walks: [], drives: [], soil: null };
/** Ground layers: base disc (paving and lawns from the aerial photo), mapped grass, water, roads, paths, rail. */
export function buildGround(data, green, creek, underPorch, skip = new Set()) {
  const inCourt = (x, z) => x > COURT.box[0] && x < COURT.box[1] && z > COURT.box[2] && z < COURT.box[3];
  const layers = {}, hole = { ...creek.hole, code: `${creek.hole.code} if (${COURT_CUT}) discard;` }; // the creek's valley and the library's sunken court
  const [X0, Z0, X1, Z1] = data.box, map = greenMap(green);

  const uniforms = { uGreen: { type: 'sampler2D', value: map.texture }, uFrame: { type: 'vec4', value: map.frame }, uLawn: { type: 'vec3', value: new THREE.Color(0x6f8f4e) } };
  const base = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0).rotateX(-Math.PI / 2).translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2), crafted({ color: 0xb2ada2, roughness: 1 }, `${hole.code} ${LAWN}
    float g = texture2D(uGreen, (vG.xz - uFrame.xy) / uFrame.zw).r, e = clamp(mpp * 0.35, 0.06, 0.4);
    float isLawn = smoothstep(0.5 - e, 0.5 + e, g + 0.10 * (gn(vG.xz * 0.6) - 0.5) + (mpp < 0.09 ? 0.16 * (1.0 - smoothstep(0.02, 0.09, mpp)) * (gw(vG.xz * 19.0) - 0.5) : 0.0));
    vec3 paving = diffuseColor.rgb * (1.0 + 0.16 * (gn(vG.xz * 0.08) - 0.5) + 0.10 * (gn(vG.xz * 0.9) - 0.5) * (1.0 - smoothstep(0.3, 1.0, mpp))); ${GRIT}
    diffuseColor.rgb = mix(paving, uLawn * lawnTone, isLawn);`, { ...uniforms, ...hole.uniforms }));
  base.receiveShadow = true;
  base.userData.lawn = uniforms.uLawn.value;
  base.userData.green = map; // for grass.js: data[iz * nx + ix] is 0 (paved) to 255 (plants), cells of `cell` meters from x0, z0
  layers.base = base;

  layers.grass = flatMesh(flatShapes(data.grass, 0.02), 0xa2c487, 1);
  const swap = (mesh, code, rough, extra = {}, uniforms = {}) => {
    const old = mesh.material;
    mesh.material = crafted({ color: old.color, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: old.polygonOffsetUnits, ...extra }, code, uniforms, rough);
    old.dispose();
  };
  swap(layers.grass, `${hole.code} if (${within(TURF)}) discard; ${LAWN} diffuseColor.rgb *= lawnTone;`, '', {}, hole.uniforms);
  // The creek's valley: lawn down to the water, layered limestone where the bank is steep, reeds on the low ground.
  const snow = { type: 'float', value: 0 }, reedy = { type: 'vec3', value: new THREE.Color(0x7f8a4a) };
  layers.valley = new THREE.Mesh(valleyGeometry(creek), crafted({ color: 0xb2ada2, roughness: 1 }, `${LAWN}
    vec3 paving = diffuseColor.rgb * (1.0 + 0.16 * (gn(vG.xz * 0.08) - 0.5) + 0.10 * (gn(vG.xz * 0.9) - 0.5) * (1.0 - smoothstep(0.3, 1.0, mpp))); ${GRIT}
    diffuseColor.rgb = mix(paving, uLawn * lawnTone, smoothstep(0.4, 0.6, vMix.x + 0.10 * (gn(vG.xz * 0.6) - 0.5)));
    diffuseColor.rgb = mix(diffuseColor.rgb, uReeds * (0.72 + 0.5 * gn(vG.xz * 1.7)), vMix.z);
    float bend = 0.5 * gn(vG.xz * 0.35), ledge = (vG.y + bend) / 0.24, course = floor(ledge), seam = 1.0 - smoothstep(0.06, 0.2 + mpp * 2.0, min(fract(ledge), 1.0 - fract(ledge)));
    float along = (vG.x + vG.z * 0.7 + course * 1.37) / 0.9, joint = 1.0 - smoothstep(0.03, 0.08 + mpp, min(fract(along), 1.0 - fract(along)));
    vec3 rock = vec3(0.50, 0.475, 0.42) * (0.78 + 0.42 * gh(vec2(course, floor(along)))) * (1.0 - 0.5 * max(seam, joint * 0.7) * (1.0 - smoothstep(0.1, 0.5, mpp)));
    float rocky = smoothstep(0.35, 0.6, vMix.y + 0.35 * (gn(vG.xz * 0.8) - 0.5));
    diffuseColor.rgb = mix(diffuseColor.rgb, rock, rocky);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.94), uSnow * rocky * smoothstep(0.55, 0.85, normalize(vUp).y));`,
  { uLawn: uniforms.uLawn, uReeds: reedy, uSnow: snow }));
  layers.valley.receiveShadow = layers.valley.castShadow = true;
  layers.reeds = new THREE.Mesh(reedGeometry(creek), new THREE.MeshStandardMaterial({ color: 0x7f8a4a, roughness: 1, side: THREE.DoubleSide }));
  layers.reeds.receiveShadow = true;
  layers.valley.userData.setSeason = (season) => { // spring still has last year's dry reeds between the new ones
    snow.value = season === 3 ? 1 : 0;
    reedy.value.setHex([0x93904e, 0x6d8440, 0xb18f55, 0xb9a077][season]); layers.reeds.material.color.copy(reedy.value).multiplyScalar(1.12);
  };
  const water = mergeGeometries([flatShapes(data.water, 0.03), waterGeometry(creek)].filter((g) => g.attributes.position));
  layers.water = flatMesh(water, 0x2b4a4c, 2);
  swap(layers.water, 'diffuseColor.rgb *= 0.85 + 0.3 * gn(vG.xz * 0.05);', '', { roughness: 0.12 }); // cast resin

  // Drives: a pale edge a little wider than the road goes underneath, then the asphalt. Walks lie on top of drives and below the
  // streets drawn by src/plan/streets.js. Heights: lawn 0.02, water 0.03, edges 0.035, street kerbs 0.045, drives 0.055, walks 0.06 to 0.09, streets 0.1.
  const drives = [], walks = [], rails = bed(), decks = [];
  for (const [i, r] of data.roads.entries()) {
    if (skip.has(i)) continue; // drawn by src/plan/streets.js
    if (r.t === 'path' && inCourt(r.p[0], r.p[1]) && inCourt(r.p.at(-2), r.p.at(-1))) continue; // drawn at the bottom of the court
    if (r.t === 'rail') strip(rails, onGround(r.p), r.w, { lift: 0.06 }); else (r.t === 'road' ? drives : walks).push(r);
  }
  const edges = bed(), roads = bed(), paths = bed(), D = chains(drives), W = chains(walks, drives);
  for (const l of D.lines) { const p = onGround(l.p); strip(edges, p, l.w + 1.1, { lift: 0.035, loop: l.loop }); strip(roads, p, l.w, { lift: 0.055, loop: l.loop }); }
  for (const q of D.patches) { patch(edges, q.x, 0.035, q.z, q.r + 0.55); patch(roads, q.x, 0.055, q.z, q.r); }
  W.lines.forEach((l, seed) => {
    const lift = 0.06 + 0.002 * Math.min(l.level, 15), laid = drapeLine(creek, l.p, underPorch); // of two walks that cross, always the same one lies on top
    if (!laid) { strip(paths, onGround(l.p), l.w, { lift, seed, loop: l.loop, free: l.ends }); return; }
    laid.forEach(({ line, bridge }, k) => { if (bridge) decks.push(ribbon3(line, l.w + 0.5, 0.16, 0.4)); else strip(paths, thin(line), l.w, { lift, seed: seed + k, free: [!k && l.ends[0], k === laid.length - 1 && l.ends[1]] }); });
  });
  for (const q of W.patches) if (creek.dip(q.x, q.z) > -0.05) patch(paths, q.x, 0.058, q.z, q.r);
  layers.kerbs = flatMesh(bedGeometry(edges), 0xb5ad9e, 3);
  swap(layers.kerbs, `${EDGE} if (close > 0.0) { // a kerb stone, a dark line at its foot and a gutter, drawn flat
    float grit = 0.10 * (gw(vG.xz * 29.0) - 0.5) + feet * 0.12 * (gw(vG.xz * 230.0) - 0.5);
    diffuseColor.rgb *= 1.0 + close * (grit + 0.05 - 0.10 * smoothstep(0.16, 0.20, side) - 0.38 * (1.0 - smoothstep(0.008, 0.02 + aa, abs(side - 0.19))) - 0.25 * smoothstep(0.50, 0.56, side) - 0.25 * (1.0 - smoothstep(0.0, 0.05, side - ragged)));
  }`, '', SOFT);
  layers.roads = flatMesh(bedGeometry(roads), 0x54575e, 5);
  swap(layers.roads, ASPHALT);
  layers.paths = flatMesh(bedGeometry(paths), 0xd0cbc0, 6);
  swap(layers.paths, SLABS, '', SOFT);
  if (decks.length) { layers.bridges = flatMesh(mergeGeometries(decks), 0xc9c2b4, 0); layers.bridges.castShadow = true; }
  if (rails.pos.length) layers.rail = flatMesh(bedGeometry(rails), 0x6d5748, 6);
  Object.assign(laidOut, { walks: W.lines, drives: D.lines, soil: base.material }); // for the kerbs of the streets

  for (const [name, m] of Object.entries(layers)) m.name = name;
  return layers;
}

/**
 * The walnut planning table the model sits on: the model's bevelled plinth and a thin wooden rim, so the campus fills
 * nearly the whole table. The rim is just wide enough for the edge buildings, which reach a little past the model's edge.
 */
export function buildTable([X0, Z0, X1, Z1]) {
  const group = new THREE.Group();
  const grain = (along) => `
    vec2 w = ${along}; float rings = gn(vec2(w.x * 0.004, w.y * 0.075) + 3.0) * 6.0;
    float line = 0.5 + 0.5 * sin(6.2832 * (rings + 0.25 * gn(w * vec2(0.02, 0.5))));
    float board = gh(vec2(floor(w.y / 92.0), 4.0));
    diffuseColor.rgb *= (0.74 + 0.34 * board) * (1.0 - 0.34 * line * (0.4 + 0.6 * gn(w * vec2(0.006, 0.05))));
    diffuseColor.rgb *= 1.0 + 0.22 * (gn(w * vec2(0.05, 1.4)) - 0.5) * (1.0 - smoothstep(1.0, 4.0, mpp));
    diffuseColor.rgb *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 1.0 + mpp, abs(fract(w.y / 92.0 + 0.5) - 0.5) * 92.0));`; // joints between boards
  const wood = crafted({ color: 0x7a4f33, roughness: 0.42 }, `if (${COURT_CUT}) discard; ${grain('vG.xz')}`); // the library's court reaches below the table top
  // A profile swept around the rectangle: points are [meters outside the model's edge, height]; corners are rounded.
  const profile = (pts, lid = true) => {
    const pos = [], index = [], K = 10, ring = 4 * (K + 1);
    for (const [out, y] of pts) for (const [cx, cz, a0] of [[X1, Z0, -90], [X1, Z1, 0], [X0, Z1, 90], [X0, Z0, 180]]) for (let k = 0; k <= K; k++) {
      const a = THREE.MathUtils.degToRad(a0 + (k / K) * 90), r = Math.max(0, out); pos.push(cx + Math.cos(a) * r + Math.min(0, out) * Math.sign(cx - X0 - 1), y, cz + Math.sin(a) * r + Math.min(0, out) * Math.sign(cz - Z0 - 1));
    }
    for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < ring; k++) { const p = i * ring + k, q = i * ring + ((k + 1) % ring); index.push(p, q, p + ring, q, q + ring, p + ring); }
    if (lid) for (let k = 1; k + 1 < ring; k++) { index.push(0, k + 1, k); const o = (pts.length - 1) * ring; index.push(o, o + k, o + k + 1); }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g = toCreasedNormals(g, 0.6); return g;
  };
  const RIM = 50, top = new THREE.Mesh(profile([[RIM - 10, -5], [RIM - 3, -7], [RIM, -12], [RIM, -46], [RIM - 5, -54]]), wood);
  top.receiveShadow = true;
  // The model's own edge: a painted plinth with a small bevel, like the base board of a museum model.
  const edge = new THREE.Mesh(profile([[-0.2, 0], [2, -0.4], [5, -2], [5, -6]], false),
    new THREE.MeshStandardMaterial({ color: 0x19284a, roughness: 0.55, side: THREE.DoubleSide }));
  edge.receiveShadow = true; edge.castShadow = true;
  const legWood = crafted({ color: 0x5f3d28, roughness: 0.5 }, grain('vG.xz')); legWood.fog = false; // haze would make it look see-through
  const legs = [];
  for (const [x, z] of [[X0 + 90, Z0 + 90], [X1 - 90, Z0 + 90], [X0 + 90, Z1 - 90], [X1 - 90, Z1 - 90]]) legs.push(new THREE.CylinderGeometry(105, 62, 1500, 4, 1).toNonIndexed().rotateY(Math.PI / 4).translate(x, -803, z)); // square, tapered
  const leg = new THREE.Mesh(mergeGeometries(legs), legWood);
  group.add(top, edge, leg);
  group.userData = { wood, edge, legWood };
  return group;
}
