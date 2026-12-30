// The sunken patio behind the Siebel Center, at the foot of a sloping lawn. The slope itself comes from the lidar scan
// (tools/bake_hollows.py, which also holds this outline and level); here are the things that stand on it.
//   From the 2023 aerial photo: outline of the patio, place and length of the three concrete walls.
//   From photos supplied by the project's owner: brick paving, wedge-like walls that hold the lawn back, red benches.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crafted } from './campus.js';

const LEVEL = -3.3;
const PATIO = [[200.7, -726.4], [201.3, -729.6], [202.5, -733], [204, -736.3], [206, -738.6], [208.5, -740.1], [211.5, -740.9], [214.3, -740.4], [217.4, -736], [218.5, -730], [219.2, -726], [202, -721.5]];
const WALLS = [[198.3, -734.3, 204.4, -739.7], [195.5, -728.7, 202.2, -732.5], [196.8, -726.2, 201.4, -728.4]]; // from up the slope to the patio
const BENCHES = [[201.6, -729.6, 0.32], [203.4, -734.0, 0.42], [204.6, -736.2, 0.6]]; // x, z, turned with the edge

/** dip: ground depth at a place, from creek.js. */
export function buildCourtyard(dip) {
  const group = new THREE.Group(), snow = { type: 'float', value: 0 }; group.name = 'courtyard';
  const white = (k) => `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.94), uSnow * ${k} * smoothstep(0.5, 0.9, abs(normalize(cross(dFdx(vG), dFdy(vG))).y)));`;
  const add = (geometry, material, name, cast) => { const m = new THREE.Mesh(geometry, material); m.name = name; m.castShadow = cast; m.receiveShadow = true; group.add(m); };

  // Small brick pavers in a running bond.
  add(new THREE.ShapeGeometry(new THREE.Shape(PATIO.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, LEVEL, 0), crafted({ color: 0x9a7564, roughness: 1, side: THREE.DoubleSide }, `
    float near = 1.0 - smoothstep(0.02, 0.09, mpp), row = floor(vG.z / 0.11); vec2 b = vec2(vG.x / 0.22 + 0.5 * mod(row, 2.0), vG.z / 0.11), f = abs(fract(b) - 0.5);
    diffuseColor.rgb *= mix(1.0, (0.82 + 0.34 * gh(floor(b))) * (1.0 - 0.3 * max(smoothstep(0.44, 0.48, f.x), smoothstep(0.40, 0.46, f.y))), near) * (0.88 + 0.24 * gn(vG.xz * 0.45));
    ${white('0.8')}`, { uSnow: snow }), 'patio', false);

  // Walls: level along the top while the lawn falls away beside them.
  const walls = WALLS.map(([ax, az, bx, bz]) => {
    const L = Math.hypot(bx - ax, bz - az), top = Math.max(LEVEL + 0.9, dip(ax, az) + 0.2), s = new THREE.Shape([[0, LEVEL - 1], [L, LEVEL - 1], [L, top - 0.12], [0, top]].map(([u, y]) => new THREE.Vector2(u, y)));
    return new THREE.ExtrudeGeometry(s, { depth: 0.42, bevelEnabled: false }).translate(0, 0, -0.21).rotateY(-Math.atan2(bz - az, bx - ax)).translate(ax, 0, az);
  });
  add(mergeGeometries(walls), crafted({ color: 0xb3afa6, roughness: 0.95 }, `diffuseColor.rgb *= 1.0 + 0.2 * (gn(vG.xz * 1.6 + vG.y * 2.0) - 0.5); ${white('0.92')}`, { uSnow: snow }), 'patio-walls', true);

  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z), seats = [];
  for (const [x, z, turn] of BENCHES) { // along local z, the back towards the lawn (west)
    const g = mergeGeometries([box(0.5, 0.07, 2.3, 0, 0.44, 0), box(0.07, 0.4, 2.3, -0.27, 0.72, 0), box(0.45, 0.42, 0.07, 0, 0.21, -1), box(0.45, 0.42, 0.07, 0, 0.21, 1)]);
    seats.push(g.rotateY(turn).translate(x + 0.5, LEVEL, z + 0.2));
  }
  add(mergeGeometries(seats), new THREE.MeshStandardMaterial({ color: 0xb8444b, roughness: 0.6 }), 'patio-benches', true);

  group.userData.setSeason = (season) => { snow.value = season === 3 ? 1 : 0; };
  return group;
}
