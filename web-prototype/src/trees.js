// Trees at their real places: data/trees_lidar.bin.gz (tools/bake_lidar_trees.py) has every treetop the USGS lidar scan
// found, with its height, crown width and, where OpenStreetMap knows it, its species group.
//
// They are modelled like the trees of a hand-made miniature: a tapering trunk with a crown of leaf clumps. There are four
// crown forms; known species pick theirs, unknown trees get one from their measured proportions (narrow or wide).
// InstancedMesh draws all copies of a shape in one call. Four detail levels (near to far) are re-sorted whenever
// the camera has moved enough, and trees outside the view are left out.
//
// Standing among them, the trees within REACH meters get real leaves: small cards with a sprig drawn on each (the leaf
// shapes come from leafPicture() below), bark, roots and, in winter, twigs. Nothing is swapped in one go: while you walk
// up, the leaves grow out of the crown, each at its own moment, and the crown shrinks away behind them.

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
function clump([x, y, z, r, squash], detail, rough, rand, Ball = THREE.IcosahedronGeometry) {
  let g = new Ball(1, detail);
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
/** Triangles deep inside another clump can never be seen: leave them out (about half of a crown). */
function openOnly(parts, clumps) {
  const inside = (p, i, own) => clumps.some(([x, y, z, r, q], k) => k !== own && Math.hypot((p.getX(i) - x) / r, (p.getY(i) - y) / (r * q), (p.getZ(i) - z) / r) < 0.76);
  return parts.map((g, own) => {
    const p = g.attributes.position, hid = Array.from({ length: p.count }, (_, i) => inside(p, i, own)), keep = [];
    for (let i = 0; i < g.index.count; i += 3) { const t = [0, 1, 2].map((k) => g.index.getX(i + k)); if (!t.every((v) => hid[v])) keep.push(...t); }
    g.setIndex(keep);
    return g;
  }).filter((g) => g.index.count);
}
/** Four levels: 0 near, 1 middle, 2 the same clumps as plain 20-sided lumps, 3 one lump. */
function crown(form, level) {
  const rand = mulberry32(form.length * 97 + 5), rough = [0.36, 0.34, 0.28, 0.2][level];
  if (form === 'conifer') { // stacked skirts of needles
    const tiers = [6, 4, 3, 2][level], parts = [];
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers, g = new THREE.ConeGeometry(0.95 * (1 - t) + 0.12, 1.25 / tiers + 0.12, [12, 9, 7, 6][level], 1, false);
      g.deleteAttribute('uv'); g.setAttribute('aBall', g.attributes.normal.clone()); g.translate(0, 0.08 + t * 0.86 + 0.6 / tiers, 0); g.rotateY(i * 0.7);
      parts.push(g);
    }
    return finishCrown(parts);
  }
  if (level === 3) return finishCrown([clump([0, 0.55, 0, 0.955, 0.5], 1, rough, rand, THREE.OctahedronGeometry)]);
  const clumps = FORMS[form].clumps(rand), k = level === 2 ? 1.13 : 1; // a lump with flat sides has to be a little bigger to look the same size
  return finishCrown(openOnly(clumps.map(([x, y, z, r, q]) => clump([x, y, z, r * k, q], 2 - level, rough, rand)), clumps));
}

/** The leaves of one crown: cards on and just under the surface of its clumps, some deeper inside. Their size in meters is up to the shader. */
const CARDS = 3400, LEAF = 0.108;
function sprigs(form) {
  const rand = mulberry32(form.length * 53 + 11), at = [], ball = [], off = [], uv = [], seed = [], normal = [], shade = [], idx = [];
  const v = new THREE.Vector3(), dir = new THREE.Vector3(), up = new THREE.Vector3(), face = new THREE.Vector3(), right = new THREE.Vector3(), lean = new THREE.Vector3();
  const card = (deep, wide, long) => {
    face.addScaledVector(up, -face.dot(up)).normalize(); right.crossVectors(up, face); const b = at.length / 3, s = rand(), k = 0.8 + rand() * 0.45, flip = rand() < 0.5 ? -1 : 1;
    lean.set(v.x, (v.y - 0.45) * 1.3, v.z).normalize().lerp(dir, 0.5).normalize();
    const c = THREE.MathUtils.clamp(0.15 + v.y * 0.62 + Math.hypot(v.x, v.z) * 0.28, 0, 1) * deep;
    for (const [x, y] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      at.push(v.x, v.y, v.z); ball.push(dir.x, dir.y, dir.z); normal.push(lean.x, lean.y, lean.z); shade.push(c); seed.push(s); uv.push(0.5 + x * flip, 1 - y);
      off.push(...[0, 1, 2].map((i) => (right.getComponent(i) * x * wide + up.getComponent(i) * (y - 0.5) * long) * k));
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  const any = () => new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
  if (form === 'conifer') { // boughs around the trunk, their ends hanging down
    for (let i = 0; i < 1500; i++) {
      const t = Math.sqrt(rand()) , y = 0.97 - t * 0.9, R = 0.95 * t + 0.1, a = rand() * 6.283, out = 0.25 + 0.75 * Math.sqrt(rand());
      dir.set(Math.cos(a), 0, Math.sin(a)); v.copy(dir).multiplyScalar(R * out * 0.9); v.y = y - out * out * 0.05;
      up.copy(dir).addScaledVector(any(), 0.35); up.y = -0.15 - 0.55 * out * rand(); up.normalize(); face.set(0, 1, 0).addScaledVector(any(), 0.7); dir.y = 0.5; dir.normalize();
      card(0.35 + 0.65 * out, 0.26, 0.3 + 0.2 * t);
    }
  } else {
    const clumps = FORMS[form].clumps(mulberry32(form.length * 97 + 5)), sum = clumps.reduce((n, c) => n + c[3] * c[3], 0); // the same clumps as in crown()
    while (idx.length < CARDS * 6) {
      let pick = rand() * sum, own = 0; while ((pick -= clumps[own][3] ** 2) > 0 && own < clumps.length - 1) own++;
      const [x, y, z, r, q] = clumps[own], inner = rand() < 0.16, t = inner ? 0.35 + rand() * 0.4 : 1.03 - 0.26 * rand() * rand(); dir.copy(any());
      v.set(x + dir.x * r * t, y + dir.y * r * q * t, z + dir.z * r * t);
      if (!inner && clumps.some(([a, b, c, m, w], k) => k !== own && Math.hypot((v.x - a) / m, (v.y - b) / (m * w), (v.z - c) / m) < 0.74)) continue;
      up.crossVectors(dir, any()).normalize().addScaledVector(dir, 0.45); up.y -= 0.35; up.normalize(); face.copy(dir).addScaledVector(any(), 0.75);
      card(inner ? 0.45 : 0.72 + 0.28 * (t - 0.77) / 0.26, 1, 1);
    }
  }
  const g = new THREE.BufferGeometry(), put = (name, list, size) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), size));
  put('position', at, 3); put('normal', normal, 3); put('aBall', ball, 3); put('aCard', off, 3); put('aAt', uv, 2); put('aCrown', shade, 1); put('aSeed', seed, 1); g.setIndex(idx);
  return g;
}

/** Every trunk and branch as a stick, 1 unit tall: { from, dir, len, r, d }. depth: how many times branches split (more for the bare winter crowns). */
function sticks(form, depth) {
  const rand = mulberry32(form.length * 31 + depth), out = [];
  const limb = (from, dir, len, r, d) => {
    out.push({ from, dir, len, r, d });
    if (d > 0) for (const c of split(form, from, dir, len, d === depth, rand)) limb(c.from, c.dir, c.len, r * 0.5, d - 1);
  };
  limb(new THREE.Vector3(0, -0.03, 0), new THREE.Vector3(0, 1, 0), form === 'conifer' ? 0.9 : 0.38, 0.026, form === 'conifer' ? 0 : depth);
  return out;
}
/** The branches at the end of a stick. */
function* split(form, from, dir, len, first, rand) {
  const end = from.clone().addScaledVector(dir, len), n = first ? 5 : 3, a0 = rand() * 6.28;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * 6.283, tilt = (first ? 0.55 : 0.6) + rand() * 0.25;
    const side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const nd = dir.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(side, Math.sin(tilt) * (form === 'oval' ? 0.8 : 1.15)); nd.y = Math.max(nd.y, 0.12); nd.normalize();
    yield { from: i === 0 ? end : from.clone().addScaledVector(dir, len * (0.72 + 0.28 * rand())), dir: nd, len: len * (first ? 0.72 : 0.62) };
  }
}
const UP = new THREE.Vector3(0, 1, 0);
/** thin: the last branches are flat slivers, for trees so far away that a branch is thinner than a pixel. */
function wood(form, depth, sides, thin) {
  return mergeGeometries(sticks(form, depth).map(({ from, dir, len, r, d }) => {
    if (thin && d === 0) {
      const w = new THREE.Vector3(-dir.z, 0, dir.x).normalize(), n = w.clone().cross(dir).multiplyScalar(-1), p = [from.clone().addScaledVector(w, r * 1.35), from.clone().addScaledVector(w, -r * 1.35), from.clone().addScaledVector(dir, len * 1.1)], g = new THREE.BufferGeometry();
      if (n.y < 0) n.negate(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.flatMap((v) => v.toArray())), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.flatMap(() => n.toArray())), 3)); g.setIndex([0, 1, 2, 2, 1, 0]);
      return g;
    }
    const g = new THREE.CylinderGeometry(r * 0.62, r, len, sides, 1, true);
    g.deleteAttribute('uv');
    return g.translate(0, len / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir)).translate(from.x, from.y, from.z);
  }));
}
/**
 * The same sticks for a viewer close by: rounder, the trunk uneven and wide at its roots, and split further into thin twigs.
 * What is new here grows with the viewer's approach: aGrow = how far a point moves out, or for twigs (aWide not 0) which way
 * the twig runs; the shader gives twigs their width, always facing the eye. aBark = place on the bark, and which furrow around the trunk.
 */
function woodNear(form, winter) {
  const depth = form === 'conifer' ? 0 : winter ? 4 : 1, rand = mulberry32(form.length * 17 + 3), at = [], normal = [], grow = [], wide = [], bark = [], idx = [];
  const point = (p, n, g, w, b) => { at.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z); grow.push(g.x, g.y, g.z); wide.push(w); bark.push(b.x, b.y, b.z, b.w ?? 0); return at.length / 3 - 1; };
  const tube = ({ from, dir, len, r }, sides, trunk) => {
    const turn = new THREE.Quaternion().setFromUnitVectors(UP, dir), rows = trunk ? [0, 0.05, 0.1, 0.16, 0.24, 0.36, 0.52, 0.76, 1] : [0, 1], b = at.length / 3, a0 = rand() * 6, shift = new THREE.Vector3(rand(), rand(), rand());
    for (const t of rows) for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * 6.2832, n = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), R = r * (1 - 0.38 * t), y = t * len, o = n.clone().multiplyScalar(R); o.y = y;
      const root = trunk ? Math.exp(-Math.max(0, y - 0.03) / 0.017) : 0, more = trunk ? R * (root * (0.5 + 0.28 * Math.cos(a * 5 + a0) + 0.16 * Math.cos(a * 3 - a0)) + 0.07 * Math.cos(a * 2 + y * 26 + a0) + 0.05 * Math.cos(a * 3 - y * 41)) : 0;
      const g = n.clone().multiplyScalar(more).applyQuaternion(turn), nn = n.clone(); nn.y = root * 0.5; nn.normalize().applyQuaternion(turn);
      const at = o.clone().applyQuaternion(turn).add(from); o.addScaledVector(n, more).addScaledVector(shift, trunk ? 0 : 1); point(at, nn, g, 0, { x: o.x, y: o.y, z: o.z, w: (i / sides) * Math.max(4, Math.round(r * 1400)) });
    }
    const w = sides + 1; for (let k = 0; k + 1 < rows.length; k++) for (let i = 0; i < sides; i++) { const q = b + k * w + i; idx.push(q, q + w, q + 1, q + 1, q + w, q + w + 1); }
  };
  const twig = (from, dir, len, r, whole) => { // whole: with a blunt end, more twigs come out of it
    const n = new THREE.Vector3(-dir.x * dir.y, 1 - dir.y * dir.y, -dir.z * dir.y).normalize(), end = from.clone().addScaledVector(dir, len), b = new THREE.Vector3(rand(), rand(), rand());
    const p = [point(from, n, dir, r, b), point(from, n, dir, -r, b), point(end, n, dir, r * (whole ? 0.5 : 0.12), b)]; idx.push(...p);
    if (whole) idx.push(p[2], p[1], point(end, n, dir, -r * 0.5, b));
  };
  const twigs = ({ from, dir, len, r }, count, more) => {
    for (let i = 0; i < count; i++) {
      const t = i === 0 ? 1 : 0.25 + 0.75 * rand(), nd = new THREE.Vector3(rand() - 0.5, rand() - 0.35, rand() - 0.5).normalize().multiplyScalar(i === 0 ? 0.35 : 0.95).add(dir).normalize(), start = from.clone().addScaledVector(dir, len * t), l = len * (0.45 + 0.4 * rand());
      twig(start, nd, l, r * (0.5 - 0.15 * t), more > 0); if (more > 0) twigs({ from: start, dir: nd, len: l, r: r * 0.42 }, more, 0);
    }
  };
  const wideAs = { round: 0.25, oval: 0.18, spreading: 0.36 }[form]; // no bare branch sticks out of the leaves
  const near = (l, level) => {
    if (level < (winter ? 5 : 4)) tube(l, [12, 8, 5, 4, 3][level], level === 0);
    if (l.d > 0 || form === 'conifer') return;
    if (winter) twigs(l, 5, 3); // thin twigs all along the last branches
    else if (level < 3) for (const c of split(form, l.from, l.dir, l.len, false, rand)) { const out = () => Math.hypot(c.from.x + c.dir.x * c.len, c.from.z + c.dir.z * c.len) > wideAs; if (out()) c.dir.set(c.dir.x * 0.3, c.dir.y + 0.3, c.dir.z * 0.3).normalize(); if (!out() && c.from.y + c.dir.y * c.len < 0.88) near({ ...c, r: l.r * 0.5, d: 0 }, level + 1); }
    else if (l.from.y > FORMS[form].base + 0.16) twigs(l, 4, 0);
  };
  for (const l of sticks(form, depth)) { near(l, depth - l.d); if (winter && l.d === 1) twigs(l, 4, 2); }
  const g = new THREE.BufferGeometry(), put = (name, list, size) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), size));
  put('position', at, 3); put('normal', normal, 3); put('aGrow', grow, 3); put('aWide', wide, 1); put('aBark', bark, 4); g.setIndex(idx);
  return g;
}

// ---- Leaf shapes ----
// One picture with a sprig per cell, drawn here once at the start. Red = shade, green = a number per leaf (which way it tilts), blue = wood.
const CELLS = ['oval', 'maple', 'oak', 'ginkgo', 'honeylocust', 'tulip', 'conifer', 'blossom'], CELL = 512;
/** Half of a leaf's outline as [across, along] from the stalk (0) to the tip (1); the other half mirrors it. */
const OUTLINE = {
  oval: Array.from({ length: 13 }, (_, i) => [0.29 * Math.sin(Math.PI * (i / 12) ** 0.85) ** 0.85, i / 12]),
  maple: [[0, 0.14], [0.05, 0.19], [0.16, 0.15], [0.32, 0.2], [0.47, 0.25], [0.41, 0.36], [0.29, 0.42], [0.4, 0.47], [0.52, 0.55], [0.46, 0.63], [0.55, 0.78], [0.38, 0.74], [0.3, 0.64], [0.16, 0.58], [0.13, 0.72], [0.18, 0.85], [0.07, 0.87], [0, 1]],
  oak: Array.from({ length: 34 }, (_, i) => { const t = i / 33; return [0.33 * Math.sin(Math.PI * t ** 1.25) ** 0.7 * (0.76 - 0.3 * Math.cos(t * 21 - 0.4)), t]; }),
  ginkgo: [[0.012, 0], [0.015, 0.36], ...Array.from({ length: 15 }, (_, i) => { const a = 1.25 * (1 - i / 14), r = 0.62 * (1 + 0.04 * Math.sin(i * 2.6)) * (i > 12 ? 0.8 : 1); return [Math.sin(a) * r, 0.36 + Math.cos(a) * r]; })],
  honeylocust: Array.from({ length: 9 }, (_, i) => [0.19 * Math.sin(Math.PI * i / 8) ** 0.6, i / 8]),
  tulip: [[0, 0.08], [0.2, 0.1], [0.4, 0.24], [0.47, 0.46], [0.42, 0.6], [0.26, 0.64], [0.32, 0.8], [0.31, 0.98], [0.15, 0.93], [0, 0.84]],
};
function leafPicture() {
  const W = CELL * 4, H = CELL * 2, rand = mulberry32(71), [shape, paint] = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c.getContext('2d', { willReadFrequently: true }); });
  shape.fillStyle = '#000'; shape.fillRect(0, 0, W, H); paint.fillStyle = 'rgb(118,128,0)'; paint.fillRect(0, 0, W, H);
  const both = (f) => { f(shape, true); f(paint, false); };
  const line = (x0, y0, x1, y1, w, colour, bend = 0) => both((g, mask) => { g.strokeStyle = mask ? '#fff' : colour; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + bend, (y0 + y1) / 2, x1, y1); g.stroke(); });
  const leaf = (kind, x, y, angle, size) => {
    const o = OUTLINE[kind], tone = 98 + rand() * 62, id = Math.floor(rand() * 255), tint = (k) => `rgb(${Math.max(0, Math.min(255, Math.round(tone + k)))},${id},0)`;
    both((g, mask) => {
      g.save(); g.translate(x, y); g.rotate(angle); g.scale(size, -size);
      g.beginPath(); o.forEach(([u, v], i) => (i ? g.lineTo(u, v) : g.moveTo(u, v))); for (let i = o.length - 1; i >= 0; i--) g.lineTo(-o[i][0], o[i][1]); g.closePath();
      if (mask) g.fillStyle = '#fff'; else { const s = g.createLinearGradient(-0.45, 0, 0.45, 0.2); s.addColorStop(0, tint(18)); s.addColorStop(0.49, tint(4)); s.addColorStop(0.51, tint(-14)); s.addColorStop(1, tint(-26)); g.fillStyle = s; }
      g.fill();
      if (!mask && size > 50) { g.strokeStyle = tint(38); g.lineWidth = 0.022; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 0.93); g.stroke(); g.lineWidth = 0.012; for (const v of [0.25, 0.42, 0.6]) for (const m of [-1, 1]) { g.beginPath(); g.moveTo(0, v); g.lineTo(m * 0.22, v + 0.15); g.stroke(); } }
      g.restore();
    });
  };
  const twigColour = 'rgb(120,128,255)';
  CELLS.forEach((kind, n) => {
    const ox = (n % 4) * CELL, oy = (n >> 2) * CELL, X = (u) => ox + u * CELL, Y = (v) => oy + (1 - v) * CELL; // v: 0 at the twig's foot
    both((g) => { g.save(); g.beginPath(); g.rect(ox + 6, oy + 6, CELL - 12, CELL - 12); g.clip(); });
    const mid = (v) => 0.5 + 0.05 * Math.sin(v * 5);
    for (let i = 0; i < 12; i++) line(X(mid(i / 13)), Y(i / 13), X(mid((i + 1) / 13)), Y((i + 1) / 13), 6 - i * 0.35, kind === 'conifer' ? twigColour : 'rgb(116,128,150)');
    if (kind === 'conifer') {
      for (let i = 0; i < 30; i++) {
        const v = 0.02 + i * 0.029, m = i % 2 ? 1 : -1, L = 0.4 * (1 - v) ** 0.7 + 0.05, x1 = mid(v) + m * L * 0.86, y1 = v + L * 0.5;
        line(X(mid(v)), Y(v), X(x1), Y(y1), 4, twigColour);
        for (let k = 0; k <= L * 60; k++) { const t = k / (L * 60), px = mid(v) + (x1 - mid(v)) * t, py = v + (y1 - v) * t, c = `rgb(${Math.round(88 + rand() * 80)},${Math.floor(rand() * 255)},0)`; for (const q of [-1, 1]) line(X(px), Y(py), X(px + m * 0.028 + q * 0.012), Y(py + 0.02 + q * 0.032), 4.5, c); }
      }
    } else if (kind === 'honeylocust') { // each leaf is a stalk with two rows of small leaflets
      for (let i = 0; i < 13; i++) {
        const v = 0.03 + i * 0.066, m = i % 2 ? 1 : -1, a = m * (0.5 + rand() * 0.6), L = 0.36 + rand() * 0.1, x0 = mid(v), dx = Math.sin(a) * L, dy = Math.cos(a) * L;
        line(X(x0), Y(v), X(x0 + dx), Y(v + dy), 3, 'rgb(130,128,90)');
        for (let k = 1; k <= 11; k++) for (const q of [-1, 1]) leaf(kind, X(x0 + dx * k / 11), Y(v + dy * k / 11), a + q * 1.15, 50 + rand() * 8);
      }
    } else if (kind === 'blossom') {
      for (let i = 0; i < 74; i++) {
        const v = 0.06 + (i / 74) * 0.84, x = X(mid(v) + (rand() - 0.5) * 0.72 * Math.sin(Math.PI * (0.12 + v * 0.8))), y = Y(v + (rand() - 0.5) * 0.08), a0 = rand() * 6, r = 15 + rand() * 6, tone = 118 + rand() * 60, id = Math.floor(rand() * 255);
        for (let k = 0; k < 5; k++) both((g, mask) => { g.fillStyle = mask ? '#fff' : `rgb(${Math.round(tone + (k % 2) * 10)},${id},0)`; g.beginPath(); g.ellipse(x + Math.cos(a0 + k * 1.2566) * r * 0.75, y + Math.sin(a0 + k * 1.2566) * r * 0.75, r * 0.72, r * 0.6, a0 + k * 1.2566, 0, 7); g.fill(); });
        both((g, mask) => { if (!mask) { g.fillStyle = `rgb(60,${id},40)`; g.beginPath(); g.arc(x, y, r * 0.28, 0, 7); g.fill(); } });
      }
    } else {
      const size = { oval: 112, maple: 138, oak: 142, ginkgo: 104, tulip: 124 }[kind], N = { oval: 40, maple: 24, oak: 28, ginkgo: 34, tulip: 27 }[kind];
      for (let i = 0; i < N; i++) {
        const v = 0.02 + (i / N) * 0.8, m = i % 2 ? 1 : -1, out = rand() * 0.27 * Math.sin(Math.PI * (0.2 + v * 0.75)), a = m * (0.35 + rand() * 0.9 + out), x = mid(v) + m * out, y = v + out * 0.5;
        if (out > 0.06) line(X(mid(v)), Y(v), X(x), Y(y), 3, 'rgb(112,128,50)');
        leaf(kind, X(x), Y(y), a, size * (0.75 + rand() * 0.4));
      }
      leaf(kind, X(mid(0.8)), Y(0.8), rand() * 0.4 - 0.2, size * 0.9);
    }
    both((g) => g.restore());
  });
  const a = shape.getImageData(0, 0, W, H).data, c = paint.getImageData(0, 0, W, H).data, out = new Uint8Array(W * H * 4);
  for (let i = 0; i < out.length; i += 4) { out[i] = c[i]; out[i + 1] = c[i + 1]; out[i + 2] = c[i + 2]; out[i + 3] = a[i]; }
  const t = new THREE.DataTexture(out, W, H);
  Object.assign(t, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4, needsUpdate: true });
  return t;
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
const LEAF_OF = { maple: 1, oak: 2, ginkgo: 3, honeylocust: 4, tulip: 5, conifer: 6 }; // cell in the leaf picture; everything else gets the plain oval leaf

const REACH = 52, BAND = 18; // meters: leaves begin to grow at REACH and are full size BAND closer
/** How close a tree is to the eye, 0 (REACH or further) to 1. Looking down from above only the height over the treetop counts, so the table never shows single leaves. */
const closeness = (cam, x, top, z) => { const dx = cam.x - x, dy = Math.max(0, cam.y - top), dz = cam.z - z; return (REACH - Math.sqrt(dx * dx + dy * dy + dz * dz)) / BAND; };
const VERTEX = `
        varying float vNear; vec3 iScale;
        float closeness() { iScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vec3 o = instanceMatrix[3].xyz;
          return clamp((${REACH}.0 - length(vec3(cameraPosition.x - o.x, max(0.0, cameraPosition.y - o.y - iScale.y), cameraPosition.z - o.z))) / ${BAND}.0, 0.0, 1.0); }`;
const NOISE = `
        float lh(vec3 p) { p = fract((p + 0.37) * vec3(0.1031, 0.1130, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        float ln(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(lh(i), lh(i + vec3(1,0,0)), f.x), mix(lh(i + vec3(0,1,0)), lh(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(lh(i + vec3(0,0,1)), lh(i + vec3(1,0,1)), f.x), mix(lh(i + vec3(0,1,1)), lh(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

/**
 * Leaves: soft light through the crown, darker inside, and a fine leafy speckle that fades with distance.
 * kind 'crown' = the clumps, 'fir' = the same for conifers, 'sprig' = the leaf cards for close by. All share the same colours and light.
 * Many cards lie behind each other, so they are drawn twice: 'veil' only cuts the leaves out and notes how far away they are,
 * then 'sprig' does the costly light and colour once per point, for the leaf in front.
 */
function leafMaterial(kind, shared) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), veil = kind === 'veil', sprig = kind === 'sprig' || veil;
  if (sprig) m.side = THREE.DoubleSide;
  if (veil) { m.alphaToCoverage = true; m.colorWrite = false; } // soft leaf edges without sorting: the scene is drawn with 4 samples per pixel
  else if (sprig) { m.depthFunc = THREE.EqualDepth; m.depthWrite = false; }
  m.customProgramCacheKey = () => `tree-${kind}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute float aCrown; attribute vec3 aBall; varying float vCrown; varying vec3 vLeaf, vBall, vEye; varying float vTop, vWide;${VERTEX}
        ${sprig ? 'attribute vec3 aCard; attribute vec2 aAt; attribute float aSeed, aCell; varying vec2 vAt;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vNear = closeness(); vWide = 2.5 * iScale.x + iScale.y;
        vCrown = aCrown; vTop = objectNormal.y;
        ${sprig ? `
        bool fir = aCell == 6.0; // boughs of conifers grow with the tree; leaves stay about leaf size, small crowns simply have fewer
        float want = ${LEAF} * sqrt(iScale.x * (iScale.x + iScale.y) * 0.5), size = clamp(want, 0.5, 1.35), keep = want * want / (size * size);
        if (fir) { size = iScale.x; keep = 1.0; }
        transformed += aCard * size / iScale * (aSeed > keep ? 0.0 : smoothstep(0.0, 1.0, clamp(vNear * 2.0 - aSeed, 0.0, 1.0)));
        vAt = (vec2(mod(aCell, 4.0), floor(aCell * 0.25)) + aAt) * vec2(0.25, 0.5);` : kind === 'fir' ? `
        transformed.xz *= 1.0 - 0.5 * vNear; vCrown *= 1.0 - 0.6 * vNear; // the needles' dark inside` : `
        float gone = smoothstep(0.4, 1.0, vNear); transformed = mix(transformed, vec3(0.0, 0.5, 0.0), gone); vCrown *= 1.0 - 0.8 * gone; // behind the leaves`}
        vLeaf = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vEye = cameraPosition - vLeaf;
        vBall = mat3(instanceMatrix) * (aBall / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uSnow, uSunStep; uniform sampler2D uLeaves; varying float vCrown, vNear, vWide; varying vec3 vLeaf, vBall, vEye; varying float vTop; ${sprig ? 'varying vec2 vAt;' : ''}${NOISE}`)
      .replace('#include <color_fragment>', sprig ? `
        vec4 bit = texture2D(uLeaves, vAt);${veil ? `
        vec2 px = vAt * vec2(${CELL * 4}.0, ${CELL * 2}.0), ax = dFdx(px), ay = dFdy(px);
        float a = bit.a * (1.0 + 0.22 * max(0.0, 0.5 * log2(max(dot(ax, ax), dot(ay, ay))))); // smaller copies of the picture are blurred: keep the leaves as full as they are close up
        a *= smoothstep(0.06, 0.34, abs(dot(normalize(cross(dFdx(vLeaf), dFdy(vLeaf))), normalize(vEye)))) * 0.6 + 0.4; // a card seen from its edge would show as a streak: let it thin out
        diffuseColor.a = clamp((a - 0.5) / max(fwidth(a), 0.001) + 0.5, 0.0, 1.0); if (diffuseColor.a < 0.1) discard;
        gl_FragColor = vec4(0.0, 0.0, 0.0, diffuseColor.a); return;` : ''}
        #include <color_fragment>
        float leaf = (ln(vLeaf * 1.15 + 7.0) - 0.5) * 0.85 + (bit.r - 0.5) * 1.5;` : `#include <color_fragment>
        float mpp = length(fwidth(vLeaf)), near = 1.0 - smoothstep(0.14, 0.48, mpp), mid = 1.0 - smoothstep(0.5, 1.6, mpp);
        float tuft = mid > 0.0 ? ln(vLeaf * 1.15 + 7.0) : 0.5, blade = near > 0.0 ? ln(vLeaf * vec3(3.1, 4.2, 3.1)) : 0.5;
        // Ragged outline: where a clump turns away from the eye, only some leaves remain.
        float facing = abs(dot(normalize(vBall), normalize(vEye)));
        float fine = 1.0 - smoothstep(0.03, 0.085, mpp), speck = fine > 0.0 ? ln(vLeaf * vec3(10.0, 12.0, 10.0)) : 0.5; // single leaves, just before real ones take over
        if (facing < (0.12 + 0.62 * near * blade + 0.42 * mid * tuft + 0.5 * fine * (speck - 0.5)) * mid) discard;
        float leaf = (tuft - 0.5) * 0.85 * mid + (blade - 0.5) * (1.15 - 0.45 * fine) * near + (speck - 0.5) * 1.1 * fine;`)
      .replace('#include <alphamap_fragment>', `
        vec3 ball = normalize(vBall);
        diffuseColor.rgb *= mix(0.62, 1.14, smoothstep(-0.55, 0.75, ball.y + leaf * 0.4)); // each clump is dark below and bright on top
        diffuseColor.rgb *= mix(0.50, 1.20, vCrown) * (1.0 + leaf);
        diffuseColor.rgb *= mix(vec3(0.90, 0.98, 1.06), vec3(1.13, 1.05, 0.86), clamp(vCrown * 0.8 + leaf * 0.5, 0.0, 1.0)); // warm where the sun gets in
        ${sprig ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.072, 0.05), bit.b);' : ''}
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.94), uSnow * smoothstep(0.25, 0.7, vTop + leaf * 0.3) * 0.9);
        #include <alphamap_fragment>`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHT_SHADOWS > 0
          if (vNear > 0.0) { // close by you see the sun through the leaves; only what stands beyond this crown can shade it
            vec3 toSun = directionalLights[0].direction; float away = 0.5 - 0.5 * dot(normal, toSun), into = max(0.0, -dot(geometryViewDir, toSun));
            float lit = receiveShadow ? getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias - vWide * uSunStep, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]) : 1.0;
            float full = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) + 0.0001; vec3 deep = pow(diffuseColor.rgb / full, vec3(1.7)) * full; // light that went through a leaf has more colour than light off it
            reflectedLight.directDiffuse += deep * directionalLights[0].color * lit * vNear * away * (0.07 + 0.26 * into * into * into) * (1.0 - uSnow);
          }
        #endif`);
    if (sprig) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', `
        float turnBy = bit.g * 6.2832; vec3 normal = normalize(normalize(vNormal) + 0.38 * vec3(cos(turnBy), sin(turnBy * 3.0), sin(turnBy))), nonPerturbedNormal = normal; // both sides are lit alike, as part of the crown; each leaf tilts a little`);
  };
  return m;
}

/** Bark close by: long furrows, thin twigs that keep their width towards the eye, snow on top in winter. */
function barkMaterial(plain, shared) {
  const m = plain.clone(); m.color = plain.color; m.side = THREE.DoubleSide; m.customProgramCacheKey = () => 'tree-bark';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 aGrow; attribute vec4 aBark; attribute float aWide; varying vec4 vBark; varying float vUp;${VERTEX}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vNear = closeness(); vBark = vec4(aBark.xyz * iScale.y, aBark.w); vUp = normalize(objectNormal / iScale).y * (aWide == 0.0 ? 1.0 : 0.6);
        if (aWide == 0.0) transformed += aGrow * vNear;
        else {
          mat3 turn = mat3(instanceMatrix); vec3 eye = cameraPosition - (instanceMatrix * vec4(position, 1.0)).xyz;
          vec3 side = normalize(cross(turn * aGrow, eye)) * sign(aWide) * max(abs(aWide) * iScale.y, 0.00022 * length(eye)) * vNear;
          transformed += side * turn / (iScale * iScale);
        }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uSnow; varying vec4 vBark; varying float vNear, vUp;${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float mpp = length(fwidth(vBark.xyz)), fine = vNear * (1.0 - smoothstep(0.008, 0.035, mpp));
        float wander = ln(vBark.xyz * vec3(4.0, 1.6, 4.0)), knit = ln(vBark.xyz * vec3(13.0, 6.0, 13.0) + 9.0), crumb = ln(vBark.xyz * vec3(70.0, 26.0, 70.0));
        float furrow = abs(sin(3.1416 * (vBark.w + wander * 2.2 + knit * 1.3))); // long furrows that wander, and close where the ridges knit together
        float ridge = max(smoothstep(0.05, 0.6, furrow), smoothstep(0.62, 0.8, knit)) * 0.75 + crumb * 0.25;
        diffuseColor.rgb *= 1.0 + vNear * (wander - 0.5) * 0.35 + fine * (ridge - 0.72) * 0.9;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.83, 0.88), uSnow * vNear * smoothstep(0.35, 0.75, vUp + (wander - 0.5) * 0.4) * 0.85);`)
      .replace('#include <normal_fragment_begin>', `
        vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;
        if (fine > 0.0) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1), high = ridge * 0.011 * fine;
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(high) * r1 + dFdy(high) * r2)); }`);
  };
  return m;
}

const LEVELS = [170, 420, 780]; // meters from the camera (for a tree of 11 m; tall trees keep their detail longer)

export function buildTrees(bytes, ground = () => 0) {
  const f = unpack(bytes, 'TREE'), n = f.header.n, groups = f.header.groups;
  const xz = f.take(Int16Array, n * 2), hs = f.take(Uint8Array, n), rs = f.take(Uint8Array, n), gs = f.take(Uint8Array, n);
  const rand = mulberry32(42), shared = { uSnow: { value: 0 }, uLeaves: { value: leafPicture() }, uSunStep: { value: 0 } };
  const leaves = leafMaterial('crown', shared), firs = leafMaterial('fir', shared), cards = leafMaterial('sprig', shared), veil = leafMaterial('veil', shared);
  const bark = new THREE.MeshStandardMaterial({ color: 0x6f5a49, roughness: 1 }), barkNear = barkMaterial(bark, shared);
  const names = Object.keys(FORMS), group = new THREE.Group(), ball = new THREE.Sphere();
  group.name = 'trees';

  // Per tree: place, size, form and random traits (used for tone only).
  const trees = Array.from({ length: n }, (_, i) => {
    const x = xz[i * 2] / 10, z = xz[i * 2 + 1] / 10, h = hs[i] / 5, r = rs[i] / 10, g = groups[gs[i]], ratio = r / h, y = ground(x, z); // lower on the banks of the creek
    const form = FORM_OF[g] ?? (ratio < 0.27 ? 'oval' : ratio > 0.40 ? 'spreading' : 'round');
    const base = h * FORMS[form].base, turn = rand() * 6.283, q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn);
    return { x, z, h, r, group: g, form: names.indexOf(form), a: rand(), b: rand(), c: rand(), evergreen: g === 'conifer',
      crown: new THREE.Matrix4().compose(new THREE.Vector3(x, y + base, z), q, new THREE.Vector3(r, h - base, r)),
      wood: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(Math.max(h, r * 2.2), h, Math.max(h, r * 2.2))) };
  }).filter((t) => !builtOver(t.x, t.z));
  // Neighbours next to each other in the list, in blocks of 150 m, so whole blocks outside the view are skipped at once.
  const block = (t) => Math.floor(t.x / 150) * 1000 + Math.floor(t.z / 150);
  trees.sort((a, b) => block(a) - block(b));
  const blocks = [];
  trees.forEach((t, i) => { if (!i || block(t) !== block(trees[i - 1])) blocks.push({ from: i, box: new THREE.Box3() }); const b = blocks.at(-1); b.to = i + 1; b.box.expandByPoint(ball.center.set(t.x - t.r, 0, t.z - t.r)).expandByPoint(ball.center.set(t.x + t.r, t.h, t.z + t.r)); });
  for (const b of blocks) b.ball = b.box.getBoundingSphere(new THREE.Sphere());
  // Plain number lists for the sorting below, which runs while you move.
  const N = trees.length, crownAt = new Float32Array(N * 16), woodAt = new Float32Array(N * 16), tone = new Float32Array(N * 3), top = Float32Array.from(trees, (t) => t.crown.elements[13] + t.crown.elements[5]);
  trees.forEach((t, i) => { t.crown.toArray(crownAt, i * 16); t.wood.toArray(woodAt, i * 16); });
  const count = names.map((_, k) => trees.reduce((s, t) => s + (t.form === k), 0));

  const inst = (geometry, material, max, name, tinted) => {
    const m = new THREE.InstancedMesh(geometry, material, Math.max(1, max));
    m.name = name; m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.visible = false;
    if (tinted) m.setColorAt(0, new THREE.Color());
    for (const a of [m.instanceMatrix, m.instanceColor]) if (a) { a.setUsage(THREE.DynamicDrawUsage); a.span = { start: 0, count: 0 }; }
    group.add(m);
    return m;
  };
  /** Adds tree i to a set. */
  const put = (m, i, from) => { const a = m.instanceMatrix.array, o = m.count++ * 16; for (let k = 0, j = i * 16; k < 16; k++) a[o + k] = from[j + k]; };
  const tint = (m, i) => { const a = m.instanceColor.array, o = (m.count - 1) * 3; a[o] = tone[i * 3]; a[o + 1] = tone[i * 3 + 1]; a[o + 2] = tone[i * 3 + 2]; };
  /** Sends only the part of a list that is in use. */
  const send = (a, n) => { a.span.count = n; if (!a.updateRanges.length) a.updateRanges.push(a.span); a.needsUpdate = true; };
  const finish = (m) => { m.visible = m.count > 0; if (m.visible) { send(m.instanceMatrix, m.count * 16); if (m.instanceColor) send(m.instanceColor, m.count * 3); if (m.cells) send(m.cells, m.count); } if (m.cut) { m.cut.visible = m.visible; m.cut.count = m.count; } };
  // [form][level]: crowns, plain trunks (under leaves) and branching ones (winter).
  const crowns = names.map((s, k) => [0, 1, 2, 3].map((l) => inst(crown(s, l), s === 'conifer' ? firs : leaves, count[k], `crown-${s}-${l}`, true)));
  const trunks = names.map((s, k) => inst(wood(s, s === 'conifer' ? 0 : 1, 5), bark, count[k], `trunk-${s}`));
  const branches = names.map((s, k) => (s === 'conifer' ? null : [inst(wood(s, 4, 3), bark, count[k], `branches-${s}`), inst(wood(s, 3, 3), bark, count[k], `branches-mid-${s}`), inst(wood(s, 3, 3, true), bark, count[k], `branches-far-${s}`)]));
  // The trees around the viewer. There is room for more than the densest spot on campus has within REACH, counted all around.
  const CLOSE = 96;
  const close = names.map((s) => {
    const leaf = inst(sprigs(s), cards, CLOSE, `leaves-${s}`, true); leaf.cells = new THREE.InstancedBufferAttribute(new Float32Array(CLOSE), 1).setUsage(THREE.DynamicDrawUsage); leaf.cells.span = { start: 0, count: 0 }; leaf.geometry.setAttribute('aCell', leaf.cells);
    const cut = new THREE.InstancedMesh(leaf.geometry, veil, 1); Object.assign(cut, { name: `veil-${s}`, instanceMatrix: leaf.instanceMatrix, instanceColor: leaf.instanceColor, frustumCulled: false, receiveShadow: true, renderOrder: -1, visible: false }); group.add(cut); leaf.cut = cut;
    return { leaf, trunk: inst(woodNear(s, false), barkNear, CLOSE, `trunk-near-${s}`), bare: s === 'conifer' ? null : inst(woodNear(s, true), barkNear, CLOSE, `branches-near-${s}`) };
  });
  const all = [...crowns.flat(), ...trunks, ...branches.flat(), ...close.flatMap((c) => [c.leaf, c.trunk, c.bare])].filter(Boolean);

  // The sun's shadow map is only redrawn on request, so the trees cast their shadow from one simple set that is drawn
  // for that single frame and hidden the rest of the time. Only trees inside the area the map covers are in it.
  const caster = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const flecks = { uFlecks: { value: 0 }, uSlope: { value: new THREE.Vector2() } }, dapple = new THREE.MeshDepthMaterial();
  dapple.customProgramCacheKey = () => 'tree-shadow';
  dapple.onBeforeCompile = (s) => { // seen from close by, the shade of a crown has small gaps where the sun comes through
    Object.assign(s.uniforms, flecks);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFloor; uniform vec2 uSlope;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 stand = instanceMatrix * vec4(transformed, 1.0); vFloor = stand.xz - uSlope * stand.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vFloor; uniform float uFlecks;${NOISE}`)
      .replace('#include <map_fragment>', 'if (uFlecks > 0.0 && ln(vec3(vFloor * 0.8, 3.0)) * 0.5 + ln(vec3(vFloor * 1.7, 8.0)) * 0.5 > 1.0 - 0.36 * uFlecks) discard;');
  };
  const shadowShapes = names.map((s, k) => [crowns[k][1].geometry, crowns[k][2].geometry]);
  const shadows = names.map((s, k) => inst(shadowShapes[k][0], caster, count[k], `shadow-${s}`)), bareShadows = names.map((s, k) => (s === 'conifer' ? null : inst(branches[k][1].geometry, caster, count[k], `shadow-bare-${s}`)));
  const casters = [...shadows, ...bareShadows].filter(Boolean);
  for (const m of shadows) m.customDepthMaterial = dapple;
  for (const m of casters) { m.castShadow = true; m.receiveShadow = false; m.onAfterShadow = () => { m.count = 0; }; } // nothing left to draw in the picture itself
  const ax = new THREE.Vector3(), ay = new THREE.Vector3(), az = new THREE.Vector3();
  let sun = null;
  const fillShadows = () => {
    sun ??= group.parent?.children.find((o) => o.isDirectionalLight && o.castShadow) ?? null; // main.js fits this light's camera to the view before we get here
    const c = sun?.shadow.camera, at = sun?.target.position, wide = c ? c.right : 0;
    if (c) { az.copy(sun.position).sub(at).normalize(); ax.crossVectors(UP, az).normalize(); ay.crossVectors(az, ax); shared.uSunStep.value = 1 / (c.far - c.near); flecks.uSlope.value.set(az.x, az.z).divideScalar(Math.max(0.1, az.y)); }
    flecks.uFlecks.value = c ? 1 - THREE.MathUtils.smoothstep(wide, 290, 420) : 0;
    for (const m of casters) m.count = 0;
    for (let k = 0; k < names.length; k++) shadows[k].geometry = shadowShapes[k][wide > 0 && wide < 600 ? 0 : 1];
    for (let i = 0; i < N; i++) {
      const t = trees[i]; if (t.hidden) continue;
      if (c) { const x = t.x - at.x, y = t.h * 0.5 - at.y, z = t.z - at.z, R = wide + t.h * 0.5 + t.r; if (Math.abs(x * ax.x + y * ax.y + z * ax.z) > R || Math.abs(x * ay.x + y * ay.y + z * ay.z) > R) continue; }
      const m = (winter && bareShadows[t.form]) || shadows[t.form]; put(m, i, m === shadows[t.form] ? crownAt : woodAt);
    }
    for (const m of casters) finish(m);
  };

  let winter = false, dirty = true, showShadow = true;
  const last = { p: new THREE.Vector3(1e9, 0, 0), q: new THREE.Quaternion(), fov: 0 };
  const frustum = new THREE.Frustum(), M = new THREE.Matrix4();

  /** Sort trees into detail levels for this camera (only when it has moved enough). */
  group.userData.update = (camera) => {
    if (showShadow) { fillShadows(); showShadow = false; } else for (const m of casters) m.visible = false;
    const eye = camera.position, moved = last.p.distanceTo(eye), step = Math.max(3, eye.y * 0.03);
    const stale = dirty || moved > step || last.q.angleTo(camera.quaternion) > 0.03 || last.fov !== camera.aspect;
    if (!stale || !group.visible) return;
    dirty = false; last.p.copy(eye); last.q.copy(camera.quaternion); last.fov = camera.aspect;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const m of all) m.count = 0;
    const slack = (step + 0.5) / BAND; // the shaders follow the eye exactly; this list may be `step` meters behind
    for (const b of blocks) {
      ball.center.copy(b.ball.center); ball.radius = b.ball.radius + 15; if (!frustum.intersectsSphere(ball)) continue;
      for (let i = b.from; i < b.to; i++) {
        const t = trees[i]; if (t.hidden) continue;
        ball.center.set(t.x, t.h * 0.5, t.z); ball.radius = t.h * 0.6 + t.r + 15; // margin for turning until the next sort
        if (!frustum.intersectsSphere(ball)) continue;
        const near = closeness(eye, t.x, top[i], t.z), c = close[t.form], leafy = !winter || t.evergreen;
        if (near > -slack && c.trunk.count < CLOSE) {
          if (!leafy) { if (c.bare.count < CLOSE) { put(c.bare, i, woodAt); continue; } }
          else {
            put(c.trunk, i, woodAt); put(c.leaf, i, crownAt); tint(c.leaf, i); c.leaf.cells.array[c.leaf.count - 1] = t.cell;
            if (near < 1 + slack || t.evergreen) { const m = crowns[t.form][0]; put(m, i, crownAt); tint(m, i); } // the clumps the leaves grow out of
            continue;
          }
        }
        const dx = eye.x - t.x, dz = eye.z - t.z, d = Math.sqrt(dx * dx + eye.y * eye.y + dz * dz) * (11 / Math.max(7, t.h));
        if (!leafy) { put(branches[t.form][d < 260 ? 0 : d < LEVELS[2] ? 1 : 2], i, woodAt); continue; }
        const l = d < LEVELS[0] ? 0 : d < LEVELS[1] ? 1 : d < LEVELS[2] ? 2 : 3, m = crowns[t.form][l]; put(m, i, crownAt); tint(m, i);
        if (l < 3) put(trunks[t.form], i, woodAt);
      }
    }
    for (const m of all) finish(m);
  };
  /** Call together with a shadow map refresh. */
  group.userData.castShadows = () => { showShadow = true; };
  /** Takes out the trees a plan builds over: test(tree) says which, null brings all back. Returns how many are out. */
  group.userData.setHidden = (test) => {
    let changed = false, out = 0;
    for (const t of trees) { const h = !!test && test(t); if (h) out++; if (h !== !!t.hidden) { t.hidden = h; changed = true; } }
    if (changed) dirty = showShadow = true;
    return out;
  };

  const paint = new THREE.Color();
  group.userData.setSeason = (s) => {
    winter = s === 3; dirty = true;
    shared.uSnow.value = winter ? 1 : 0;
    bark.color.setHex(winter ? 0x7d7068 : 0x6f5a49);
    trees.forEach((t, i) => {
      let c;
      if (t.evergreen) c = [0.40, 0.26, 0.24];
      else if (s === 0 && t.group === 'flowering') c = [0.94 + t.a * 0.04, 0.42, 0.80]; // blossom only where the species is known to flower
      else if (s === 2) { const a = AUTUMN[t.group] ?? AUTUMN.unknown; c = a[Math.floor(t.a * a.length)]; }
      else c = GREEN[Math.min(s, 1)];
      paint.setHSL(c[0] + (t.b - 0.5) * 0.03, c[1] * (0.9 + t.c * 0.2), c[2] * (0.86 + t.a * 0.28)).toArray(tone, i * 3);
      t.cell = s === 0 && t.group === 'flowering' ? 7 : LEAF_OF[t.group] ?? 0;
    });
  };
  group.userData.setSeason(1);
  group.userData.count = n;
  group.userData.list = trees; // grass.js: tufts around trunks, fallen leaves
  group.userData.box = new THREE.Box3().setFromPoints(trees.map((t) => new THREE.Vector3(t.x, t.h, t.z)));
  return group;
}
