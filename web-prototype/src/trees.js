// Trees from OpenStreetMap (data/trees.json, baked by tools/bake_trees.py): [[x, z, height], ...].
// Drawn as "lollipop" trees: one trunk shape and one canopy shape, each copied ~1,600 times with
// InstancedMesh. The GPU draws all copies in a single call, so thousands of trees stay cheap.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Small seeded random number generator, so the trees look the same every time you load the page.
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildTrees(trees) {
  const rand = mulberry32(42);
  const pickRand = mulberry32(7); // separate stream, so positions and sizes stay exactly as before
  const n = trees.length;

  // Unit shapes. Trunk: 1 m tall, reaching 0.25 m below the ground so trees never float where the real
  // ground dips. Canopy: a fluffy cluster of puffs (one big, four smaller around it) about 1 m in radius.
  const trunkGeom = new THREE.CylinderGeometry(0.18, 0.25, 1.25, 6).translate(0, 0.375, 0);
  const puff = (r, x, y, z) => new THREE.IcosahedronGeometry(r, 1).translate(x, y, z);
  const canopyGeom = mergeGeometries([
    puff(0.78, 0, 0.05, 0),
    puff(0.55, 0.5, -0.12, 0.15), puff(0.52, -0.42, -0.1, 0.3),
    puff(0.5, 0.05, -0.15, -0.5), puff(0.48, 0.1, 0.45, 0.05),
  ]);
  const trunk = new THREE.InstancedMesh(trunkGeom, new THREE.MeshStandardMaterial({ color: 0x6b5443, roughness: 1 }), n);
  const canopy = new THREE.InstancedMesh(canopyGeom,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), n);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
  const color = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
  // Per tree, kept for re-coloring by season: canopy matrices (full and leafless) and its random traits.
  const full = [], bare = [], traits = [];
  trees.forEach(([x, z, tagHeight], i) => {
    const h = tagHeight > 2 ? tagHeight : 9 + rand() * 7; // unknown height: 9-16 m
    const r = Math.max(3, h * (0.36 + rand() * 0.1));   // canopy radius grows with height

    // Trunk up to the middle of the canopy.
    m.compose(pos.set(x, 0, z), q.identity(), scl.set(h / 9, h * 0.6, h / 9));
    trunk.setMatrixAt(i, m);

    // Canopy: slightly squashed, randomly turned so the low-poly facets don't all line up.
    q.setFromAxisAngle(UP, rand() * Math.PI * 2);
    const sy = 0.85 + rand() * 0.2;
    full.push(new THREE.Matrix4().compose(pos.set(x, h - r * 0.85, z), q, scl.set(r, r * sy, r)));
    // Leafless crown for winter: a smaller, thinner shape where the branches are.
    bare.push(new THREE.Matrix4().compose(pos.set(x, h - r * 0.75, z), q, scl.set(r * 0.62, r * 0.62 * sy, r * 0.62)));
    traits.push({ hue: rand(), sat: rand(), lum: rand(), pick: pickRand() });
  });

  for (const mesh of [trunk, canopy]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere(); // so the camera doesn't cull trees by the unit shape's tiny bounds
  }
  const group = new THREE.Group();
  group.name = 'trees';
  group.add(trunk, canopy);

  // Season colors. Which tree is an evergreen or a blossom tree is not in the data: about 15% are picked at
  // random, for the look only.
  group.userData.setSeason = (s) => {
    traits.forEach((t, i) => {
      const evergreen = t.pick < 0.15;
      canopy.setMatrixAt(i, s === 3 && !evergreen ? bare[i] : full[i]);
      if (s === 0) { // spring: fresh light greens, some blossom
        if (t.pick > 0.85) color.setHSL(0.93 + t.hue * 0.05, 0.45 + t.sat * 0.2, 0.80 + t.lum * 0.08);
        else color.setHSL(0.23 + t.hue * 0.06, 0.48 + t.sat * 0.12, 0.40 + t.lum * 0.08);
      } else if (s === 1) { // summer: rich, deep greens
        color.setHSL(0.27 + t.hue * 0.07, 0.38 + t.sat * 0.12, 0.28 + t.lum * 0.08);
      } else if (s === 2) { // autumn: reds, oranges, golds, a few still green
        if (evergreen) color.setHSL(0.30, 0.35, 0.25);
        else if (t.hue < 0.3) color.setHSL(0.005 + t.sat * 0.02, 0.62, 0.36 + t.lum * 0.06);
        else if (t.hue < 0.75) color.setHSL(0.06 + t.sat * 0.03, 0.75, 0.45 + t.lum * 0.06);
        else color.setHSL(0.11 + t.sat * 0.02, 0.75, 0.50 + t.lum * 0.06);
      } else { // winter: snow-dusted evergreens, bare grey-brown crowns
        if (evergreen) color.setHSL(0.36, 0.25, 0.36 + t.lum * 0.08);
        else color.setHSL(0.07, 0.10 + t.sat * 0.06, 0.40 + t.lum * 0.08);
      }
      canopy.setColorAt(i, color);
    });
    canopy.instanceMatrix.needsUpdate = true;
    canopy.instanceColor.needsUpdate = true;
  };
  group.userData.setSeason(1);
  return group;
}
