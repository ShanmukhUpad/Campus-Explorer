// Trees at their real places: data/trees_lidar.bin.gz (tools/bake_lidar_trees.py) has every treetop the USGS lidar scan
// found, with its height, crown width and, where OpenStreetMap knows it, its species group.
//
// They are modelled like the trees of a hand-made miniature: a tapering trunk with a crown of leaf clumps. There are four
// crown forms; known species pick theirs, unknown trees get one from their measured proportions (narrow or wide).
// InstancedMesh draws all copies of a shape in one call. Three detail levels (near, middle, far) are re-sorted whenever
// the camera has moved enough, and trees outside the view are left out.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { builtOver } from './newbuildings.js';
import { unpack } from './roofs.js';

// Small seeded random number generator, so the trees look the same every time you load the page.
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Shapes ----
// A crown is modelled 1 unit tall and about 1 unit in radius, standing on y = 0. Clumps: [x, y, z, radius, squash].
const FORMS = {
  round: { base: 0.24, clumps: (r) => ring(r, 5, 0.52, 0.42, 0.46).concat(ring(r, 4, 0.34, 0.70, 0.42), [[0, 0.56, 0, 0.56, 0.62], [0.04, 0.82, 0.02, 0.36, 0.5]]) },
  oval: { base: 0.2, clumps: (r) => ring(r, 4, 0.46, 0.34, 0.46).concat(ring(r, 4, 0.40, 0.58, 0.42), ring(r, 3, 0.2, 0.80, 0.34), [[0, 0.5, 0, 0.54, 0.7]]) },
  spreading: { base: 0.3, clumps: (r) => ring(r, 7, 0.66, 0.54, 0.36).concat(ring(r, 4, 0.36, 0.76, 0.38), [[0, 0.62, 0, 0.5, 0.55]]) },
  conifer: { base: 0.08, clumps: null },
};
function ring(rand, n, dist, y, size) {
  const a0 = rand() * 6.28;
  return Array.from({ length: n }, (_, i) => {
    const a = a0 + (i / n) * 6.283 + (rand() - 0.5) * 0.5;
    return [Math.cos(a) * dist, y + (rand() - 0.5) * 0.1, Math.sin(a) * dist, size * (0.88 + rand() * 0.24), 0.62 + rand() * 0.14];
  });
}

/** One leaf clump: a sphere with a lumpy surface. aCrown = how exposed each point is (dark inside and below, light on top). */
function clump([x, y, z, r, squash], detail, rough, rand) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-3);
  const p = g.attributes.position, n = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i), k = 1 + (rand() - 0.5) * rough;
    n.set([v.x, v.y, v.z], i * 3);
    p.setXYZ(i, x + v.x * r * k, y + v.y * r * squash * k, z + v.z * r * k);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setAttribute('aBall', new THREE.BufferAttribute(n.slice(), 3)); // the clump's own roundness, for its leafy outline
  return g;
}
function finishCrown(parts) {
  const g = mergeGeometries(parts), p = g.attributes.position, n = g.attributes.normal, a = new Float32Array(p.count);
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    a[i] = THREE.MathUtils.clamp(0.15 + v.y * 0.62 + Math.hypot(v.x, v.z) * 0.28, 0, 1);
    // Lean the normals toward the outside of the whole crown, so it is lit as one soft volume, not as separate balls.
    c.set(v.x, (v.y - 0.45) * 1.3, v.z).normalize().lerp(new THREE.Vector3().fromBufferAttribute(n, i), 0.5).normalize();
    n.setXYZ(i, c.x, c.y, c.z);
  }
  g.setAttribute('aCrown', new THREE.BufferAttribute(a, 1));
  return g;
}
function crown(form, level) {
  const rand = mulberry32(form.length * 97 + 5), rough = [0.36, 0.34, 0.2][level];
  if (form === 'conifer') { // stacked skirts of needles
    const tiers = [6, 4, 2][level], parts = [];
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, g = new THREE.ConeGeometry(0.95 * (1 - t) + 0.12, 1.25 / tiers + 0.12, [12, 9, 6][level], 1, false);
      g.deleteAttribute('uv'); g.setAttribute('aBall', g.attributes.normal.clone()); g.translate(0, 0.08 + t * 0.86 + 0.6 / tiers, 0); g.rotateY(i * 0.7);
      parts.push(g);
    }
    return finishCrown(parts);
  }
  if (level === 2) return finishCrown([clump([0, 0.55, 0, 0.92, 0.5], 1, rough, rand)]);
  return finishCrown(FORMS[form].clumps(rand).map((c) => clump(c, level === 0 ? 2 : 1, rough, rand)));
}

/** Trunk and branches, 1 unit tall. depth: how many times branches split (more for the bare winter crowns). */
function wood(form, depth, sides) {
  const rand = mulberry32(form.length * 31 + depth), parts = [], up = new THREE.Vector3(0, 1, 0);
  const limb = (from, dir, len, r, d) => {
    const g = new THREE.CylinderGeometry(r * 0.62, r, len, sides, 1, true);
    g.deleteAttribute('uv');
    g.translate(0, len / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir)).translate(from.x, from.y, from.z);
    parts.push(g);
    if (d === 0) return;
    const end = from.clone().addScaledVector(dir, len), n = d === depth ? 5 : 3, a0 = rand() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.283, tilt = (d === depth ? 0.55 : 0.6) + rand() * 0.25;
      const side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const nd = dir.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(side, Math.sin(tilt) * (form === 'oval' ? 0.8 : 1.15)); nd.y = Math.max(nd.y, 0.12); nd.normalize();
      limb(i === 0 ? end : from.clone().addScaledVector(dir, len * (0.72 + 0.28 * rand())), nd, len * (d === depth ? 0.72 : 0.62), r * 0.5, d - 1);
    }
  };
  limb(new THREE.Vector3(0, -0.03, 0), up, form === 'conifer' ? 0.9 : 0.38, 0.026, form === 'conifer' ? 0 : depth);
  return mergeGeometries(parts);
}

// ---- Colours by species group and season [spring, summer, autumn, winter]: [hue, saturation, lightness] ----
const GREEN = [[0.222, 0.48, 0.28], [0.245, 0.44, 0.17]];
const AUTUMN = { // russet, gold and bronze, with some trees still green
  unknown: [[0.075, 0.60, 0.26], [0.045, 0.60, 0.235], [0.105, 0.58, 0.28], [0.17, 0.38, 0.22], [0.02, 0.58, 0.20], [0.23, 0.36, 0.20]],
  maple: [[0.008, 0.68, 0.22], [0.035, 0.70, 0.26], [0.06, 0.72, 0.29]], oak: [[0.045, 0.50, 0.19], [0.065, 0.48, 0.21]],
  elm: [[0.12, 0.62, 0.29]], ginkgo: [[0.132, 0.78, 0.36]], honeylocust: [[0.118, 0.70, 0.33]], tulip: [[0.125, 0.66, 0.30]],
  flowering: [[0.0, 0.50, 0.19], [0.06, 0.56, 0.24]], other: [[0.09, 0.54, 0.26], [0.18, 0.36, 0.21]],
};
const FORM_OF = { maple: 'round', oak: 'spreading', elm: 'spreading', ginkgo: 'oval', honeylocust: 'spreading', tulip: 'oval', conifer: 'conifer', flowering: 'round' };

/** Leaves: soft light through the crown, darker inside, and a fine leafy speckle that fades with distance. */
function leafMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  m.userData.snow = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uSnow = m.userData.snow;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute float aCrown; attribute vec3 aBall; varying float vCrown; varying vec3 vLeaf, vBall, vEye; varying float vTop;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCrown = aCrown; vTop = objectNormal.y;
        vLeaf = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vEye = cameraPosition - vLeaf;
        vBall = mat3(instanceMatrix) * (aBall / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uSnow; varying float vCrown; varying vec3 vLeaf, vBall, vEye; varying float vTop;
        float lh(vec3 p) { p = fract((p + 0.37) * vec3(0.1031, 0.1130, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        float ln(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(lh(i), lh(i + vec3(1,0,0)), f.x), mix(lh(i + vec3(0,1,0)), lh(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(lh(i + vec3(0,0,1)), lh(i + vec3(1,0,1)), f.x), mix(lh(i + vec3(0,1,1)), lh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float mpp = length(fwidth(vLeaf)), near = 1.0 - smoothstep(0.14, 0.48, mpp), mid = 1.0 - smoothstep(0.5, 1.6, mpp);
        float tuft = mid > 0.0 ? ln(vLeaf * 1.15 + 7.0) : 0.5, blade = near > 0.0 ? ln(vLeaf * vec3(3.1, 4.2, 3.1)) : 0.5;
        // Ragged outline: where a clump turns away from the eye, only some leaves remain.
        float facing = abs(dot(normalize(vBall), normalize(vEye)));
        if (facing < (0.12 + 0.62 * near * blade + 0.42 * mid * tuft) * mid) discard;
        vec3 ball = normalize(vBall); float leaf = (tuft - 0.5) * 0.85 * mid + (blade - 0.5) * 1.15 * near;
        diffuseColor.rgb *= mix(0.62, 1.14, smoothstep(-0.55, 0.75, ball.y + leaf * 0.4)); // each clump is dark below and bright on top
        diffuseColor.rgb *= mix(0.50, 1.20, vCrown) * (1.0 + leaf);
        diffuseColor.rgb *= mix(vec3(0.90, 0.98, 1.06), vec3(1.13, 1.05, 0.86), clamp(vCrown * 0.8 + leaf * 0.5, 0.0, 1.0)); // warm where the sun gets in
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.94), uSnow * smoothstep(0.25, 0.7, vTop + leaf * 0.3) * 0.9);`);
  };
  return m;
}

const NEAR = 260, MID = 780; // meters from the camera

export function buildTrees(bytes, ground = () => 0) {
  const f = unpack(bytes, 'TREE'), n = f.header.n, groups = f.header.groups;
  const xz = f.take(Int16Array, n * 2), hs = f.take(Uint8Array, n), rs = f.take(Uint8Array, n), gs = f.take(Uint8Array, n);
  const rand = mulberry32(42), leaves = leafMaterial();
  const bark = new THREE.MeshStandardMaterial({ color: 0x6f5a49, roughness: 1 });
  const names = Object.keys(FORMS), group = new THREE.Group();
  group.name = 'trees';

  // Per tree: place, size, form and random traits (used for tone only).
  const trees = Array.from({ length: n }, (_, i) => {
    const x = xz[i * 2] / 10, z = xz[i * 2 + 1] / 10, h = hs[i] / 5, r = rs[i] / 10, g = groups[gs[i]], ratio = r / h, y = ground(x, z); // lower on the banks of the creek
    const form = FORM_OF[g] ?? (ratio < 0.27 ? 'oval' : ratio > 0.40 ? 'spreading' : 'round');
    const base = h * FORMS[form].base, turn = rand() * 6.283, q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn);
    return { x, z, h, r, group: g, form: names.indexOf(form), a: rand(), b: rand(), c: rand(), evergreen: g === 'conifer',
      crown: new THREE.Matrix4().compose(new THREE.Vector3(x, y + base, z), q, new THREE.Vector3(r, h - base, r)),
      wood: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(Math.max(h, r * 2.2), h, Math.max(h, r * 2.2))),
      colour: new THREE.Color() };
  }).filter((t) => !builtOver(t.x, t.z));
  const count = names.map((_, k) => trees.reduce((s, t) => s + (t.form === k), 0));

  const inst = (geometry, material, max, name) => {
    const m = new THREE.InstancedMesh(geometry, material, Math.max(1, max));
    m.name = name; m.frustumCulled = false; m.receiveShadow = true; m.count = 0;
    group.add(m);
    return m;
  };
  // [form][level]: crowns, plain trunks (under leaves) and branching ones (winter).
  const crowns = names.map((s, k) => [0, 1, 2].map((l) => inst(crown(s, l), leaves, count[k], `crown-${s}-${l}`)));
  for (const c of crowns.flat()) c.setColorAt(0, new THREE.Color());
  const trunks = names.map((s, k) => inst(wood(s, s === 'conifer' ? 0 : 1, 5), bark, count[k], `trunk-${s}`));
  const branches = names.map((s, k) => (s === 'conifer' ? null : [inst(wood(s, 4, 3), bark, count[k], `branches-${s}`), inst(wood(s, 3, 3), bark, count[k], `branches-far-${s}`)]));

  // The sun's shadow map is only redrawn on request, so ALL trees cast their shadow from one simple set that is drawn
  // for that single frame and hidden the rest of the time.
  const caster = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const shadows = names.map((s, k) => { const m = inst(crown(s, 1), caster, count[k], `shadow-${s}`); m.castShadow = true; m.receiveShadow = false; return m; });
  const bareShadows = names.map((s, k) => { if (s === 'conifer') return null; const m = inst(wood(s, 3, 3), caster, count[k], `shadow-bare-${s}`); m.castShadow = true; m.receiveShadow = false; return m; });
  const fillShadows = () => {
    const nth = names.map(() => 0);
    for (const t of trees) { if (t.hidden) continue; const i = nth[t.form]++; shadows[t.form].setMatrixAt(i, t.crown); bareShadows[t.form]?.setMatrixAt(i, t.wood); }
    names.forEach((_, k) => { for (const m of [shadows[k], bareShadows[k]]) if (m) { m.count = nth[k]; m.instanceMatrix.needsUpdate = true; } });
  };
  fillShadows();

  let winter = false, dirty = true, showShadow = true;
  const last = { p: new THREE.Vector3(1e9, 0, 0), q: new THREE.Quaternion(), fov: 0 };
  const frustum = new THREE.Frustum(), M = new THREE.Matrix4(), ball = new THREE.Sphere();

  /** Sort trees into detail levels for this camera (only when it has moved enough). */
  group.userData.update = (camera) => {
    const moved = last.p.distanceTo(camera.position), near = Math.max(3, camera.position.y * 0.03);
    const stale = dirty || moved > near || last.q.angleTo(camera.quaternion) > 0.03 || last.fov !== camera.aspect;
    for (const s of shadows) s.visible = showShadow && (!winter || s === shadows[3]);
    for (const s of bareShadows) if (s) s.visible = showShadow && winter;
    showShadow = false;
    if (!stale || !group.visible) return;
    dirty = false; last.p.copy(camera.position); last.q.copy(camera.quaternion); last.fov = camera.aspect;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const all = [...crowns.flat(), ...trunks, ...branches.flat()].filter(Boolean);
    for (const m of all) m.count = 0;
    for (const t of trees) {
      ball.center.set(t.x, t.h * 0.5, t.z); ball.radius = t.h * 0.6 + t.r + 15; // margin for turning until the next sort
      if (t.hidden || !frustum.intersectsSphere(ball)) continue;
      const d = Math.hypot(camera.position.x - t.x, camera.position.y, camera.position.z - t.z) * (11 / Math.max(7, t.h)), l = d < NEAR ? 0 : d < MID ? 1 : 2;
      if (winter && !t.evergreen) { const b = branches[t.form][l === 0 ? 0 : 1]; b.setMatrixAt(b.count++, t.wood); continue; }
      const c = crowns[t.form][l]; c.setMatrixAt(c.count, t.crown); c.setColorAt(c.count++, t.colour);
      if (l < 2) { const w = trunks[t.form]; w.setMatrixAt(w.count++, t.wood); }
    }
    for (const m of all) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; }
  };
  /** Call together with a shadow map refresh. */
  group.userData.castShadows = () => { showShadow = true; };
  /** Takes out the trees a plan builds over: test(tree) says which, null brings all back. Returns how many are out. */
  group.userData.setHidden = (test) => {
    let changed = false, out = 0;
    for (const t of trees) { const h = !!test && test(t); if (h) out++; if (h !== !!t.hidden) { t.hidden = h; changed = true; } }
    if (changed) { dirty = true; fillShadows(); }
    return out;
  };

  group.userData.setSeason = (s) => {
    winter = s === 3; dirty = true;
    leaves.userData.snow.value = winter ? 1 : 0;
    bark.color.setHex(winter ? 0x7d7068 : 0x6f5a49);
    for (const t of trees) {
      let c;
      if (t.evergreen) c = [0.40, 0.26, 0.24];
      else if (s === 0 && t.group === 'flowering') c = [0.94 + t.a * 0.04, 0.42, 0.80]; // blossom only where the species is known to flower
      else if (s === 2) { const a = AUTUMN[t.group] ?? AUTUMN.unknown; c = a[Math.floor(t.a * a.length)]; }
      else c = GREEN[Math.min(s, 1)];
      t.colour.setHSL(c[0] + (t.b - 0.5) * 0.03, c[1] * (0.9 + t.c * 0.2), c[2] * (0.86 + t.a * 0.28));
    }
  };
  group.userData.setSeason(1);
  group.userData.count = n;
  group.userData.box = new THREE.Box3().setFromPoints(trees.map((t) => new THREE.Vector3(t.x, t.h, t.z)));
  return group;
}
