// Turns campus.json (footprints, roads, grass, water in meters) into three.js meshes.
// 1 three.js unit = 1 meter. x = east, z = south, y = up.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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

// Facades, drawn by the GPU instead of with textures, so they stay sharp at any zoom (the Living DC approach).
// The building SHAPES and HEIGHTS are real data; the window pattern is representative: a regular grid sized by
// building type, not each building's real windows. Per building the shader knows its height, type and storey height (aBuild).
//   - a faint floor line every storey: height / floor count when the floor count is known, else every 3.5 m
//   - windows only on whole floors that fit under the roof line; houses get small, spaced windows,
//     larger buildings get wide window bands; parking decks get none
//   - far away, the window grid melts into its average tone instead of shimmering
//   - after sunset about a third of the windows light up warm (uNight), which the Storybook glow picks up
const FLOOR = 3.5; // default storey height (m) when a building has no floor count

/** Storey height for the facade: the building's height split over its floors, kept to a believable range. */
export function storeyHeight(b) { return b.f ? Math.min(5.5, Math.max(2.8, b.h / b.f)) : FLOOR; }
export const KIND = { residential: 0, parking: 2 }; // anything else: 1 (wide window bands)
function addFacade(material) {
  const uniforms = { uNight: { value: 0 }, uWindows: { value: 1 }, uSnow: { value: 0 } };
  material.userData.facade = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aBuild;          // x: building height (m), y: kind, z: storey height (m)
        varying vec3 vFacadePos;
        varying vec2 vWallDir;
        varying vec3 vBuild;
        varying float vWall;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFacadePos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWall = 1.0 - step(0.5, abs(objectNormal.y));
        vWallDir = normalize(vec2(-objectNormal.z, objectNormal.x) + 1e-5); // along the wall, horizontally
        vBuild = aBuild;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uNight;
        uniform float uWindows;
        uniform float uSnow;
        varying vec3 vFacadePos;
        varying vec2 vWallDir;
        varying vec3 vBuild;
        varying float vWall;
        float facadeHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        // Soft-edged 0..1 "inside [a, b]" with antialiasing width w.
        float facadeBox(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float winMask = 0.0, winLit = 0.0;
        if (vWall > 0.5) {
          float storey = vBuild.z, y = vFacadePos.y, fy = y / storey;
          float storeyPx = fwidth(fy);                                  // how big one storey is on screen
          float near = 1.0 - smoothstep(0.12, 0.35, storeyPx);          // 1 close up, 0 far away
          float band = 1.0 - smoothstep(0.0, max(storeyPx * 1.5, 0.07), fract(fy));
          diffuseColor.rgb *= 1.0 - 0.12 * band * near;
          float kind = vBuild.y, height = vBuild.x;
          if (uWindows > 0.5 && kind < 1.5) {
            bool house = kind < 0.5;
            float spacing = house ? 3.4 : 2.2;                          // meters between window centers
            float halfW = house ? 0.17 : 0.36;                          // window width, as a share of spacing
            vec2 lo_hi = house ? vec2(0.30, 0.72) : vec2(0.22, 0.86);   // window bottom/top within a storey
            float u = dot(vFacadePos.xz, vWallDir) / spacing;
            float fu = fract(u), fl = floor(fy);
            float wu = fwidth(u) * 0.75, wv = fwidth(fy) * 0.75;
            float whole = step((fl + 1.0) * storey, height - 0.4) * step(0.0, fl); // full storey under the roof
            float m = facadeBox(fu, 0.5 - halfW, 0.5 + halfW, wu) * facadeBox(fract(fy), lo_hi.x, lo_hi.y, wv);
            float avg = 2.0 * halfW * (lo_hi.y - lo_hi.x);              // average coverage, used far away
            winMask = mix(avg * 0.6, m, near) * whole;
            winLit = step(facadeHash(vec3(floor(u), fl, floor(height * 13.0) + floor(vFacadePos.x * 0.05) + floor(vFacadePos.z * 0.05))), 0.34);
          }
          vec3 glass = mix(vec3(0.20, 0.25, 0.31), vec3(0.42, 0.50, 0.58), fract(fy) * 0.8); // sky reflection, lighter up top
          diffuseColor.rgb = mix(diffuseColor.rgb, glass, winMask * 0.85);
        } else {
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 0.98, 1.0), uSnow); // winter: snow on the roofs
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.3, winMask);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * 1.4 * uNight * winMask * winLit;`);
  };
  return material;
}

/** 0 by day, 1 at night: lights up the windows of the merged building mesh. */
export function setFacadeNight(group, night) { group.userData.merged.material.userData.facade.uNight.value = night; }
/** 1 covers the roofs in snow (winter), 0 clears them. */
export function setSnow(group, amount) { group.userData.merged.material.userData.facade.uSnow.value = amount; }
/** Show or hide the window pattern. */
export function setWindows(group, on) { group.userData.merged.material.userData.facade.uWindows.value = on ? 1 : 0; }

// Colors. Hex values are converted to linear light by three.js, which is what vertex colors expect.
const WHITE_ROOF = new THREE.Color(0xf4f1ea), WHITE_WALL = new THREE.Color(0xe9e4da);
const TYPE_ROOF = {}, TYPE_WALL = {};
for (const [cat, st] of Object.entries(CATEGORY_STYLE)) { TYPE_ROOF[cat] = new THREE.Color(st.roof); TYPE_WALL[cat] = new THREE.Color(st.wall); }

/**
 * Buildings, drawn fast: every building is merged into ONE mesh, so the GPU draws the whole town in a single call
 * (instead of ~6 calls per building for view, shadow and AO). Each building also keeps its own invisible mesh
 * ("stand-in") in the returned group: clicking, hovering, search and the info panel use those, and the selected
 * building's stand-in is shown with the highlight material on top of the merged mesh.
 */
export function buildBuildings(data) {
  const group = new THREE.Group();
  group.name = 'buildings';
  const standInMaterial = new THREE.MeshBasicMaterial();
  const geoms = [];

  for (const b of data.buildings) {
    const geom = new THREE.ExtrudeGeometry(ringsToShape(b.r), { depth: b.h, bevelEnabled: false });
    geom.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geom, standInMaterial);
    mesh.visible = false; // never drawn unless selected; raycasting still finds it
    // f floors at/above ground (fs: uiuc|web|osm|est), fb below ground, fg: count includes a ground floor,
    // hs: where the height comes from (lidar|osm|web|floors|overture), y: year built, id: UIUC building number
    mesh.userData = { name: b.n, height: b.h, category: b.c, kind: b.k, area: ringArea(b.r[0]),
      floors: b.f ?? null, floorsSource: b.fs ?? null, below: b.fb ?? 0, groundFloor: !!b.fg,
      heightSource: b.hs ?? 'overture', year: b.y ?? null, uiucId: b.id ?? null };
    group.add(mesh);
    geoms.push(geom);
  }

  // The merged mesh, with a color per vertex so walls, roofs and building types can differ without extra draws.
  const merged = mergeGeometries(geoms.map((g) => { const c = g.clone(); c.clearGroups(); return c; }));
  const owner = new Uint16Array(merged.attributes.position.count); // which building each vertex belongs to
  let v = 0;
  geoms.forEach((g, i) => { owner.fill(i, v, v + g.attributes.position.count); v += g.attributes.position.count; });
  merged.setAttribute('color', new THREE.BufferAttribute(new Float32Array(owner.length * 3), 3));
  const build = new Float32Array(owner.length * 3); // per vertex: its building's height, kind and storey height, for the facade shader
  const storeys = data.buildings.map(storeyHeight);
  for (let i = 0; i < owner.length; i++) {
    const b = data.buildings[owner[i]];
    build[i * 3] = b.h; build[i * 3 + 1] = KIND[b.c] ?? 1; build[i * 3 + 2] = storeys[owner[i]];
  }
  merged.setAttribute('aBuild', new THREE.BufferAttribute(build, 3));
  const mesh = new THREE.Mesh(merged, addFacade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })));
  mesh.name = 'buildings-merged';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { owner, categories: data.buildings.map((b) => b.c) };
  group.userData.merged = mesh;
  paint(mesh, 'white');
  return group;
}

// Walls are faces whose normal points sideways; roofs (caps) point up.
function paint(mesh, mode) {
  const { owner, categories } = mesh.userData;
  const col = mesh.geometry.attributes.color, nrm = mesh.geometry.attributes.normal;
  for (let i = 0; i < owner.length; i++) {
    const wall = Math.abs(nrm.getY(i)) < 0.5, cat = categories[owner[i]];
    const c = mode === 'type' ? (wall ? TYPE_WALL[cat] : TYPE_ROOF[cat]) : (wall ? WHITE_WALL : WHITE_ROOF);
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
}

/** Switch the buildings to 'white', 'type' (colors) or 'hidden' (Realistic view: still clickable, not drawn). */
export function setColorMode(group, mode) {
  const m = group.userData.merged;
  m.material.visible = mode !== 'hidden';
  m.castShadow = mode !== 'hidden';
  if (mode !== 'hidden') paint(m, mode);
}

/** Thin dark outlines on every building corner, merged into one object (one draw call), like a drawn model. */
export function buildEdges(group) {
  const geoms = group.children.map((m) => new THREE.EdgesGeometry(m.geometry, 30)); // 30° = only real corners
  const lines = new THREE.LineSegments(mergeGeometries(geoms),
    new THREE.LineBasicMaterial({ color: 0x2e2e2e, transparent: true, opacity: 0.5 }));
  for (const g of geoms) g.dispose();
  lines.name = 'edges';
  return lines;
}

// A polyline becomes a flat ribbon of quads, `width` meters wide, lying at height y.
function ribbon(flat, width, y) {
  const pos = [];
  const half = width / 2;
  for (let i = 0; i + 3 < flat.length; i += 2) {
    const ax = flat[i], az = flat[i + 1], bx = flat[i + 2], bz = flat[i + 3];
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const nx = (-(bz - az) / len) * half, nz = ((bx - ax) / len) * half; // sideways offset
    pos.push(ax + nx, y, az + nz, ax - nx, y, az - nz, bx + nx, y, bz + nz,
             bx + nx, y, bz + nz, ax - nx, y, az - nz, bx - nx, y, bz - nz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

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
    color, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order,
  });
  const m = new THREE.Mesh(geom, mat);
  m.receiveShadow = true;
  return m;
}

/** Ground layers: base disc, grass, water, roads, paths, rail. Each is a named mesh so it can be toggled. */
export function buildGround(data) {
  const layers = {};
  const R = data.radius;

  const base = new THREE.Mesh(new THREE.CircleGeometry(R, 128).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xe0dbcf, roughness: 1 }));
  base.receiveShadow = true;
  layers.base = base;

  layers.grass = flatMesh(flatShapes(data.grass, 0.05), 0xa2c487, 1);
  const water = mergeGeometries([flatShapes(data.water, 0.1),
    ...data.streams.map((l) => ribbon(l, 5, 0.1))].filter((g) => g.attributes.position));
  layers.water = flatMesh(water, 0x5b9fc4, 2);

  const byType = { road: [], path: [], rail: [] };
  for (const r of data.roads) byType[r.t].push(ribbon(r.p, r.w, 0.15));
  layers.roads = flatMesh(mergeGeometries(byType.road), 0x84878c, 3);
  layers.paths = flatMesh(mergeGeometries(byType.path), 0xf3ead7, 4);
  if (byType.rail.length) layers.rail = flatMesh(mergeGeometries(byType.rail), 0x7a5a45, 4);

  for (const [name, m] of Object.entries(layers)) m.name = name;
  return layers;
}

/** The wooden table the model sits on, slightly bigger than the campus circle. */
export function buildTable(radius) {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.6 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.06, radius * 1.06, 40, 128), wood);
  top.position.y = -20.05;
  top.receiveShadow = true;
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.15, radius * 0.25, 700, 48), wood);
  leg.position.y = -390;
  group.add(top, leg);
  return group;
}
