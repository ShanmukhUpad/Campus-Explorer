// The terrace in front of Engineering Hall: a half-round porch that looks out over the creek and the Bardeen Quad.
//   Measured (USGS lidar, 2019): the railing's curve (radius 8.95 m) and height (1.06 m), the floor, 1 to 1.3 m below the walk along
//   the building, the wall behind it with its piers, the stair between them.
//   From photos supplied by the project's owner: balusters without piers between them, dark plaques on the base course,
//   brick paving with a pale edge, metal handrails. Number of balusters, plaques and steps: estimated from those photos.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crafted } from './campus.js';

// The mapped outline of the hall lies 1.9 m west and 1.3 m north of the scanned one; the terrace is moved along with it.
const CX = 18.1, CZ = -420.3, R = 8.95, OUT = R + 0.28, BACK = -417.5, STAIR = [15.55, 20.95], TOP = -413.7;
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** Places covered by the terrace and its stair: the mapped paths stop there. */
export const underPorch = (x, z) => (z <= CZ ? Math.hypot(x - CX, z - CZ) < OUT + 0.1 : z < BACK ? Math.abs(x - CX) < OUT + 0.1 : z < TOP && x > STAIR[0] - 0.4 && x < STAIR[1] + 0.4);

export function buildPorch() {
  const group = new THREE.Group(), snow = { type: 'float', value: 0 }, F = -1.0; // floor level
  const whiten = `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.94), uSnow * smoothstep(0.5, 0.9, abs(normalize(cross(dFdx(vG), dFdy(vG))).y)) * 0.92);`;
  const mesh = (geometry, material, name, cast = true) => { const m = new THREE.Mesh(geometry, material); m.name = name; m.castShadow = cast; m.receiveShadow = true; group.add(m); return m; };
  /** Half ring seen from above, r0..r1 wide, from y0 up to y1. */
  const ring = (r0, r1, y0, y1) => {
    const s = new THREE.Shape(), n = 64;
    for (let i = 0; i <= n; i++) s[i ? 'lineTo' : 'moveTo'](Math.cos((Math.PI * i) / n) * r1, Math.sin((Math.PI * i) / n) * r1);
    for (let i = n; i >= 0; i--) s.lineTo(Math.cos((Math.PI * i) / n) * r0, Math.sin((Math.PI * i) / n) * r0);
    return new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(CX, y0, CZ);
  };

  // ---- Floor: brick in rows, with a pale stone edge along the railing ----
  const s = new THREE.Shape();
  s.moveTo(CX - R, -BACK); s.lineTo(CX + R, -BACK); for (let i = 0; i <= 64; i++) s.lineTo(CX + Math.cos((Math.PI * i) / 64) * R, -CZ + Math.sin((Math.PI * i) / 64) * R);
  mesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).translate(0, F + 0.17, 0), crafted({ color: 0x9c7664, roughness: 1 }, `
    vec2 q = vG.xz - vec2(${CX}, ${CZ}); float near = 1.0 - smoothstep(0.02, 0.09, mpp), row = floor(vG.z / 0.11);
    vec2 b = vec2(vG.x / 0.22 + 0.5 * mod(row, 2.0), vG.z / 0.11), f = abs(fract(b) - 0.5);
    diffuseColor.rgb *= mix(1.0, (0.86 + 0.28 * gh(floor(b))) * (1.0 - 0.3 * max(smoothstep(0.44, 0.48, f.x), smoothstep(0.40, 0.46, f.y))), near);
    diffuseColor.rgb *= 0.9 + 0.2 * gn(vG.xz * 0.5);
    float edge = q.y < 0.0 ? smoothstep(${(R - 0.75).toFixed(2)}, ${(R - 0.72).toFixed(2)}, length(q)) : 0.0;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.53, 0.47), edge);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.81, 0.83), uSnow * (0.35 + 0.45 * gn(vG.xz * 0.5)));`, { uSnow: snow }), 'porch-floor', false);

  // ---- Stone: wall under the curve, railing, back walls with piers, stair ----
  const stone = [ring(R - 0.3, OUT, -5, F + 0.12), ring(R - 0.27, R + 0.27, F + 0.12, F + 0.42), ring(R - 0.21, R + 0.21, F + 0.95, F + 1.12)], spots = [];
  const pier = (x, z, y0, y1, w = 0.72) => stone.push(box(w, y1 - y0 - 0.14, w, x, (y0 + y1 - 0.14) / 2, z), box(w + 0.18, 0.14, w + 0.18, x, y1 - 0.07, z));
  for (const k of [-1, 1]) {
    pier(CX + k * R, CZ + 0.25, F - 0.3, F + 1.42);
    const inner = k < 0 ? STAIR[0] - 0.36 : STAIR[1] + 0.36, outer = CX + k * (R + 0.9);
    stone.push(box(Math.abs(outer - inner), 0.95 + 0.5, 0.4, (outer + inner) / 2, F + 0.95 / 2 - 0.25, BACK + 0.2), box(Math.abs(outer - inner), 0.1, 0.52, (outer + inner) / 2, F + 1.0, BACK + 0.2));
    pier(outer, BACK + 0.2, F - 0.5, F + 1.45); pier(inner, BACK + 0.2, F - 0.5, F + 1.45); pier(inner, TOP + 0.4, -0.6, 1.0); pier(inner, -411.2, -0.1, 1.0, 0.62);
    const cheek = new THREE.Shape([[BACK, F - 0.5], [TOP + 0.2, -0.6], [TOP + 0.2, 0.55], [BACK, F + 0.75]].map(([z, y]) => new THREE.Vector2(-z, y))); // wall that climbs with the stair
    stone.push(new THREE.ExtrudeGeometry(cheek, { depth: 0.4, bevelEnabled: false }).rotateY(Math.PI / 2).translate(inner - 0.2, 0, 0));
  }
  const steps = Math.max(2, Math.round((0.14 - F) / 0.16)), rise = (0.14 - F - 0.17) / steps, run = (TOP - BACK) / steps;
  for (let i = 0; i < steps; i++) { const z0 = BACK + run * i; stone.push(box(STAIR[1] - STAIR[0], rise * (i + 1) + 0.6, TOP - z0, (STAIR[0] + STAIR[1]) / 2, F + 0.17 + (rise * (i + 1) - 0.6) / 2, (z0 + TOP) / 2)); }
  mesh(mergeGeometries(stone.map((g) => { const m = g.index ? g.toNonIndexed() : g; m.deleteAttribute('uv'); return m; })), crafted({ color: 0xbdb5a4, roughness: 0.95 }, `
    diffuseColor.rgb *= 1.0 + 0.18 * (gn(vG.xz * 1.3 + vG.y * 2.0) - 0.5);
    float low = step(vG.y, ${(F + 0.1).toFixed(2)}) * step(length(vG.xz - vec2(${CX}, ${CZ})), ${(OUT + 0.1).toFixed(2)}) * step(vG.z, ${CZ.toFixed(2)}), row = floor(vG.y / 0.34), u = atan(vG.x - ${CX}, ${CZ} - vG.z) * ${OUT} / 0.85 + 0.5 * mod(row, 2.0);
    float gapY = min(fract(vG.y / 0.34), 1.0 - fract(vG.y / 0.34)) * 0.34, gapX = min(fract(u), 1.0 - fract(u)) * 0.85;
    diffuseColor.rgb *= 1.0 - low * (0.12 + 0.4 * (1.0 - smoothstep(0.012, 0.03 + mpp, min(gapX, gapY))) * (1.0 - smoothstep(0.05, 0.3, mpp)) - 0.16 * (gh(vec2(floor(u), row)) - 0.5)); ${whiten}`, { uSnow: snow }), 'porch-stone');

  const count = 50, at = (i, r) => { const a = Math.PI * i; return [CX - Math.cos(a) * r, CZ - Math.sin(a) * r, a]; };
  for (let i = 0; i < count; i++) spots.push(at(0.03 + (0.94 * (i + 0.5)) / count, R));
  const vase = [[0.1, 0], [0.1, 0.06], [0.06, 0.09], [0.115, 0.2], [0.1, 0.28], [0.055, 0.42], [0.06, 0.45], [0.1, 0.48], [0.1, 0.54]];
  const balusters = new THREE.InstancedMesh(new THREE.LatheGeometry(vase.map(([r, y]) => new THREE.Vector2(r, y)), 10), new THREE.MeshStandardMaterial({ color: 0xbdb5a4, roughness: 0.95 }), count);
  spots.forEach(([x, z], i) => balusters.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, F + 0.41, z)));
  balusters.castShadow = balusters.receiveShadow = true; balusters.name = 'porch-balusters'; balusters.computeBoundingSphere(); group.add(balusters);

  // ---- Dark plaques on the inside of the base course, and the handrails ----
  const dark = [];
  for (let i = 0; i < 16; i++) { const [x, z, a] = at((i + 0.5) / 16, R - 0.275); dark.push(new THREE.BoxGeometry(0.42, 0.19, 0.02).rotateY(Math.PI / 2 - a).translate(x, F + 0.29, z)); }
  const slope = Math.atan2(0.14 - F - 0.17, TOP - BACK), long = Math.hypot(0.14 - F - 0.17, TOP - BACK);
  for (const x of [STAIR[0] + 0.25, CX + 0.15, STAIR[1] - 0.25]) {
    dark.push(new THREE.CylinderGeometry(0.03, 0.03, long, 8).rotateX(Math.PI / 2 - slope).translate(x, (F + 0.31) / 2 + 0.88, (TOP + BACK) / 2));
    for (const [z, y] of [[BACK, F + 0.17], [TOP, 0.14]]) dark.push(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8).translate(x, y + 0.44, z));
  }
  mesh(mergeGeometries(dark), new THREE.MeshStandardMaterial({ color: 0x2b3033, roughness: 0.55 }), 'porch-metal');

  group.userData.setSeason = (season) => { snow.value = season === 3 ? 1 : 0; };
  group.name = 'porch';
  return group;
}
