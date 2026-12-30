// The terrace in front of Foellinger Auditorium: a half-round paved forecourt behind a stone railing, at the south end of
// the Main Quad.
//   Measured (USGS lidar, 2019): the railing's curve (radius 10.7 m), its height (1.09 m, piers 1.16 m, one every 32 degrees),
//   the straight railings east and west, the openings between them, and the clipped hedges.
//   From USGS/USDA aerial photos (2023, 2025): the edge of the paving, its darker spokes and ring, the flower bed, the tall grass.
//   From a public domain photo (Daderot, 2011, "Foellinger Auditorium - UIUC - DSC09127" on Wikimedia Commons): the shape of
//   the balusters, 18 between two piers, and the roses.
//   Simplified: the real lawn lies 0.8 m lower than the terrace, but our ground is flat. The gates are plain bars. The piers
//   of the straight railings are spaced like those of the curve.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crafted } from './campus.js';

const CX = 1.55, CZ = 122.19, R = 10.68, STEP = 32, RAIL_Z = 123.25, TOP = 1.09;
const rad = THREE.MathUtils.degToRad;
/** Point on a circle around the terrace's centre. a: degrees from north, positive to the east. */
const polar = (a, r) => [CX + Math.sin(rad(a)) * r, CZ - Math.cos(rad(a)) * r];

// Seasons: spring, summer, autumn, winter.
const LEAF = { hedge: [0x4d6b38, 0x41602f, 0x465d33, 0x3d5236], rose: [0x55793c, 0x476a33, 0x6d6a38, 0x6b5a49], grass: [0x86a04f, 0x668a3c, 0xb89c62, 0xb9a479] };
const BLOOM = [0xc8788a, 0xc23a4e, 0x9c4a3a, 0x6b5a49];

function box(w, h, d, x, y, z, turn = 0) {
  return new THREE.BoxGeometry(w, h, d).rotateY(turn).translate(x, y, z);
}
/** Curved block between two angles, following the railing: r0..r1 wide, y0..y1 high. */
function curved(a0, a1, r0, r1, y0, y1) {
  const s = new THREE.Shape(), n = 10, at = (i) => rad(a0 + ((a1 - a0) * i) / n);
  for (let i = 0; i <= n; i++) s[i ? 'lineTo' : 'moveTo'](Math.sin(at(i)) * r1, Math.cos(at(i)) * r1);
  for (let i = n; i >= 0; i--) s.lineTo(Math.sin(at(i)) * r0, Math.cos(at(i)) * r0);
  return new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(CX, y0, CZ);
}

export function buildTerrace() {
  const group = new THREE.Group(), snow = { type: 'float', value: 0 };
  const rand = ((s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(77);
  const whiten = (from) => `vec3 up = normalize(cross(dFdx(vG), dFdy(vG)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.94), uSnow * smoothstep(${from}, 0.9, abs(up.y)) * 0.92);`;
  const mesh = (geometry, material, name, shadow = true) => {
    const m = new THREE.Mesh(geometry, material); m.name = name; m.castShadow = shadow; m.receiveShadow = true; group.add(m); return m;
  };

  // ---- Paving: half disc, forecourt up to the steps, and the walk that passes in front of the building ----
  const s = new THREE.Shape(), arc = (r) => { for (let a = -90; a <= 90; a += 4.5) { const [x, z] = polar(a, r); s.lineTo(x, -z); } };
  s.moveTo(-25.6, -128); s.lineTo(-25.6, -123); arc(R + 0.1); s.lineTo(34, -123); s.lineTo(34, -128); s.lineTo(12.2, -128); s.lineTo(12.2, -131.2); s.lineTo(-9, -131.2); s.lineTo(-9, -128);
  const paving = crafted({ color: 0xd2cabd, roughness: 1, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }, `
    vec2 q = vG.xz - vec2(${CX}, ${CZ}); float r = length(q), e = max(mpp * 0.7, 0.02), band = 0.0, joint = 0.0;
    if (q.y < 0.3) {
      for (int i = -1; i <= 1; i++) { // three spokes: north, and toward the second pier on either side
        float a = radians(${(1.5 * STEP).toFixed(1)}) * float(i), off = abs(q.x * cos(a) + q.y * sin(a)), along = q.x * sin(a) - q.y * cos(a);
        float on = step(0.0, along); band = max(band, on * (1.0 - smoothstep(0.62 - e, 0.62 + e, off))); joint = max(joint, on * (1.0 - smoothstep(0.02, 0.02 + e, abs(off - 0.62))));
      }
      band = max(band, 1.0 - smoothstep(0.42 - e, 0.42 + e, abs(r - 6.2))); joint = max(joint, 1.0 - smoothstep(0.02, 0.02 + e, abs(abs(r - 6.2) - 0.42)));
    }
    joint = max(joint, step(r, 10.8) * (1.0 - smoothstep(0.02, 0.02 + e, abs(q.y - 0.4))));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.80, 0.78, 0.78), band) * (1.0 - 0.35 * joint * (1.0 - smoothstep(0.05, 0.3, mpp)));
    diffuseColor.rgb *= 1.0 + 0.14 * (gn(vG.xz * 0.35) - 0.5) + 0.12 * (gn(vG.xz * 2.7) * 0.6 + gn(vG.xz * 12.0) * 0.4 - 0.5) * (1.0 - smoothstep(0.03, 0.2, mpp));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.81, 0.83), uSnow * (0.35 + 0.45 * gn(vG.xz * 0.5)));`, { uSnow: snow });
  mesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).translate(0, 0.17, 0), paving, 'terrace-paving', false);

  // ---- Stone railing: base course, balusters, top rail, piers ----
  const stone = [], spots = [];
  const pier = (x, z, turn) => stone.push(box(0.78, 0.26, 0.72, x, 0.3, z, turn), box(0.62, 0.62, 0.56, x, 0.72, z, turn), box(0.8, 0.15, 0.74, x, 1.085, z, turn));
  for (let a = -2.5 * STEP; a <= 2.5 * STEP; a += STEP) {
    pier(...polar(a, R), -rad(a));
    if (a > 2 * STEP) break;
    stone.push(curved(a, a + STEP, R - 0.25, R + 0.25, 0.1, 0.34), curved(a, a + STEP, R - 0.2, R + 0.2, TOP - 0.17, TOP));
    for (let i = 0; i < 18; i++) spots.push(polar(a + 2.2 + ((STEP - 4.4) * (i + 0.5)) / 18, R));
  }
  for (const [x0, x1] of [[-25.3, -9.0], [12.1, 28.5]]) {
    const w = (x1 - x0) / 3;
    for (let k = 0; k <= 3; k++) pier(x0 + w * k, RAIL_Z, 0);
    stone.push(box(x1 - x0, 0.24, 0.5, (x0 + x1) / 2, 0.22, RAIL_Z), box(x1 - x0, 0.17, 0.4, (x0 + x1) / 2, TOP - 0.085, RAIL_Z));
    for (let k = 0; k < 3; k++) for (let i = 0; i < 16; i++) spots.push([x0 + w * k + 0.42 + ((w - 0.84) * (i + 0.5)) / 16, RAIL_Z]);
  }
  const limestone = crafted({ color: 0xc6beae, roughness: 0.95 }, `diffuseColor.rgb *= 1.0 + 0.16 * (gn(vG.xz * 1.3 + vG.y * 2.0) - 0.5); ${whiten('0.5')}`, { uSnow: snow });
  mesh(mergeGeometries(stone.map((g) => (g.index ? g.toNonIndexed() : g))), limestone, 'terrace-railing');
  const vase = [[0.085, 0], [0.085, 0.06], [0.05, 0.09], [0.088, 0.2], [0.075, 0.3], [0.042, 0.46], [0.045, 0.5], [0.075, 0.53], [0.075, 0.6]];
  const balusters = new THREE.InstancedMesh(new THREE.LatheGeometry(vase.map(([r, y]) => new THREE.Vector2(r, y)), 8).translate(0, 0.33, 0), new THREE.MeshStandardMaterial({ color: 0xc6beae, roughness: 0.95 }), spots.length);
  spots.forEach(([x, z], i) => balusters.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, z)));
  balusters.castShadow = balusters.receiveShadow = true; balusters.name = 'terrace-balusters'; balusters.computeBoundingSphere(); group.add(balusters);

  // ---- Iron gates in the two openings between the curve and the straight railings ----
  const iron = [];
  for (const side of [-1, 1]) {
    const [x, z0] = polar(side * 2.5 * STEP, R), a = z0 + 0.4, b = RAIL_Z - 0.4;
    for (const y of [0.3, 0.92]) iron.push(box(0.05, 0.05, b - a, x, y, (a + b) / 2));
    for (let z = a; z <= b + 0.01; z += (b - a) / 16) iron.push(box(0.025, 0.72, 0.025, x, 0.58, z));
  }
  mesh(mergeGeometries(iron), new THREE.MeshStandardMaterial({ color: 0x26282a, roughness: 0.6 }), 'terrace-gates');

  // ---- Planting ----
  const speckle = `diffuseColor.rgb *= 0.72 + 0.62 * gn(vG.xz * 5.0 + vG.y * 4.0) * (1.0 - smoothstep(0.08, 0.3, mpp)) + 0.31 * smoothstep(0.08, 0.3, mpp); diffuseColor.rgb *= 0.72 + 0.4 * smoothstep(0.0, 0.9, vG.y);`;
  const leafy = (color) => crafted({ color, roughness: 1 }, `${speckle} ${whiten('0.35')}`, { uSnow: snow });
  const lump = (x, z, rx, h, rz) => {
    const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { // the same point always gets the same bump, so faces stay joined
      const k = 1 + 0.16 * Math.sin(p.getX(i) * 9 + x * 3) * Math.sin(p.getZ(i) * 8 + z * 5) * Math.cos(p.getY(i) * 7 + x);
      p.setXYZ(i, x + p.getX(i) * rx * k, Math.max(0, h * 0.45 + p.getY(i) * h * 0.55 * k), z + p.getZ(i) * rz * k);
    }
    g.computeVertexNormals(); g.deleteAttribute('uv');
    return g;
  };
  // Clipped hedges along the straight railings, about 0.95 m tall in the scan.
  const hedges = [];
  for (const [x0, x1] of [[-24.6, -14.2], [18, 27.6]]) for (let x = x0; x <= x1; x += 1.05) hedges.push(lump(x, 121.5 + rand() * 0.15, 0.85, 0.95, 1.0));
  const hedge = mesh(mergeGeometries(hedges), leafy(LEAF.hedge[1]), 'terrace-hedges');
  // Flower bed outside the curve, open in the middle, with a row of roses against the railing.
  const beds = [[-42, -5], [5, 40]];
  mesh(mergeGeometries(beds.map(([a, b]) => curved(a, b, R + 0.3, R + 3.0, 0.02, 0.1))), crafted({ color: 0x6b5443, roughness: 1 }, `diffuseColor.rgb *= 0.8 + 0.4 * gn(vG.xz * 6.0); ${whiten('0.5')}`, { uSnow: snow }), 'terrace-bed', false);
  const roses = [], blooms = [];
  for (const [a0, a1] of beds) for (let row = 0; row < 2; row++) for (let a = a0 + 3 + row * 2.5; a < a1 - 1; a += 5.2) {
    const [x, z] = polar(a, R + 0.95 + row * 1.1 + rand() * 0.15), h = (row ? 0.5 : 0.9) + rand() * 0.2, w = row ? 0.52 : 0.6;
    roses.push(lump(x, z, w, h, w));
    for (let i = 0; i < 16; i++) { const t = rand() * 6.283, v = 0.25 + rand() * 0.7; blooms.push(new THREE.OctahedronGeometry(0.08 + rand() * 0.05).translate(x + Math.cos(t) * w * (1.05 - v * 0.45), h * (0.35 + v * 0.65), z + Math.sin(t) * w * (1.05 - v * 0.45))); }
  }
  const rose = mesh(mergeGeometries(roses), leafy(LEAF.rose[1]), 'terrace-roses');
  const bloom = mesh(mergeGeometries(blooms), new THREE.MeshStandardMaterial({ color: BLOOM[1], roughness: 0.9 }), 'terrace-blooms', false);
  // Two clumps of tall ornamental grass on either side: arching blades.
  const pos = [], nor = [];
  for (const [cx, cz, w, h] of [[-10.9, 116, 1.6, 1.25], [-12.4, 119.7, 1.3, 1.1], [14.1, 116, 1.6, 1.25], [16.2, 119.9, 1.3, 1.1]]) {
    for (let i = 0; i < 1300; i++) {
      const t = rand() * 6.283, out = Math.sqrt(rand()), dx = Math.cos(t), dz = Math.sin(t), b = 0.016, H = h * (0.75 + rand() * 0.35) * (1 - out * 0.3), root = out * w * 0.5;
      const P = [[root, 0], [root + out * w * 0.25, H * 0.8], [root + out * w * 0.6, H * (1 - out * 0.55)]].map(([r, y]) => [cx + dx * r, y, cz + dz * r]);
      const L = (p, k) => [p[0] - dz * b * k, p[1], p[2] + dx * b * k];
      for (const v of [L(P[0], 1), L(P[0], -1), L(P[1], -1), L(P[0], 1), L(P[1], -1), L(P[1], 1), L(P[1], 1), L(P[1], -1), P[2]]) { pos.push(...v); nor.push(dx * 0.45, 0.8, dz * 0.45); }
    }
  }
  const tuft = new THREE.BufferGeometry();
  tuft.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tuft.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const grass = mesh(tuft, crafted({ color: LEAF.grass[1], roughness: 1, side: THREE.DoubleSide }, 'diffuseColor.rgb *= 0.45 + 0.75 * smoothstep(0.0, 1.0, vG.y) + 0.25 * (gn(vG.xz * 9.0) - 0.5);'), 'terrace-grass');

  group.userData.setSeason = (season) => {
    snow.value = season === 3 ? 1 : 0;
    hedge.material.color.setHex(LEAF.hedge[season]); rose.material.color.setHex(LEAF.rose[season]); grass.material.color.setHex(LEAF.grass[season]);
    bloom.material.color.setHex(BLOOM[season]); bloom.visible = season === 1 || season === 2;
  };
  group.name = 'terrace';
  return group;
}
