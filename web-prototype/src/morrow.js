// The Morrow Plots: America's oldest experimental field, between the Observatory and Gregory Drive.
//
//   Which plot is which: the National Register nomination (1975): "the two north plots have grown corn continuously since 1876", the
//   middle ones a rotation of two crops (corn and soybeans today), the south ones corn, oats and hay.
//   Edges of plots, hedges and openings: measured on the public USDA aerial photos of 2019, 2023 and 2025 (0.3 to 0.6 m a pixel), to
//   about half a meter; the hedge is also OpenStreetMap way 128248683, 1.5 m high. The tall row in the north is 4 m high in the lidar scan.
//   Crops shown are those of 2025, the newest aerial photo: corn on plots 3 and 4; plot 5 was already cut in September. That it grew oats
//   follows from the three-year rhythm (oats in the open photos of 2007 and 2010, and in 2019).
//   The signs in the two openings: open photos from 2005 and 2019. Their lettering is a wide Optima-like capital; here it is Source Sans 3
//   stretched to the same widths. Size estimated from the hedge.
//   In autumn 2025 the University announced that the old hedge would go and the surroundings be redone. No open photo shows that yet.

import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { crafted } from './campus.js';
import { signFont } from './signs.js';

// Everything here is [x0, z0, x1, z1] in meters. The crop, from north to south: plots 3, 4 and 5.
export const PLOTS = [[69.6, 271.4, 112.4, 296.8], [69.6, 296.8, 112.4, 320.4], [70, 321.9, 112.4, 345.8]];
export const HEDGES = [[58.7, 266.2, 61.4, 308.3], [58.7, 309.8, 61.4, 347.5], [121, 266.2, 123.6, 308.3], [121, 309.7, 123.6, 347.5], [58.7, 347.4, 113.4, 349.1], [119.4, 347.4, 123.6, 349.1], [58.7, 260.6, 123.6, 266.2]];
export const SIGNS = [[58.4, 309.05, -Math.PI / 2], [123.9, 309, Math.PI / 2]]; // x, z, facing: before the openings, toward the paths
const TALL = [1.6, 1.6, 1.6, 1.6, 1.6, 1.6, 3.3], FIELD = [58.7, 260.6, 123.6, 349.1];
const WEAK = [[71.5, 78.5, 285.5, 292.5], [81, 88.5, 285, 294], [80, 89.5, 271, 282], [82, 88, 303.5, 307]]; // thin spots of the unfertilized corner in the 2023 photo
const ROW = 0.762, SEG = 2, TOP = 2.35, OATS = 0.95; // 30 inch rows; heights of ripe corn and oats
const NEAR = 6, SMALL = 13, CARDS = 230, LEAFY = 6.5; // meters to the camera: whole corn plants, seedlings and stubble, painted rows, sprigs on the hedge

const hash = (a, b = 0) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, w = z - j, s = u * u * (3 - 2 * u), t = w * w * (3 - 2 * w); return (hash(i, j) * (1 - s) + hash(i + 1, j) * s) * (1 - t) + (hash(i, j + 1) * (1 - s) + hash(i + 1, j + 1) * s) * t; };
/** How well the corn does at a place, as a share of its full height. */
const vigour = (x, z) => {
  let weak = 0; for (const [a, b, c, d] of WEAK) { const e = Math.hypot((x - (a + b) / 2) / (b - a), (z - (c + d) / 2) / (d - c)) * 2 + 0.7 * (noise(x * 0.45, z * 0.45) - 0.5), k = Math.min(1, Math.max(0, (1.3 - e) / 0.7)); weak = Math.max(weak, k * k * (3 - 2 * k)); }
  return (0.9 + 0.14 * noise(x * 0.16, z * 0.16)) * (1 - 0.38 * weak);
};

// ---- Shapes ----
const UP = new THREE.Vector3(0, 1, 0);
/** Collects triangles with a colour per corner. Normals lean upward, so that thin leaves take the light softly from both sides. */
function heap() {
  const pos = [], nrm = [], col = [], c = new THREE.Color(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  return {
    tri(p, q, r, ...hex) {
      a.subVectors(q, p); n.crossVectors(a, b.subVectors(r, p)).normalize(); if (n.y < 0) n.negate(); n.lerp(UP, 0.45).normalize();
      [p, q, r].forEach((v, i) => { pos.push(v.x, v.y, v.z); nrm.push(n.x, n.y, n.z); c.setHex(hex[i] ?? hex[0]); col.push(c.r, c.g, c.b); });
    },
    done() { const g = new THREE.BufferGeometry(); for (const [k, v] of [['position', pos], ['normal', nrm], ['color', col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3)); return g; },
  };
}
/** One corn plant, 1 unit = 1 m: stalk, arching leaves left and right in turn, an ear and the tassel. 88 triangles. */
function cornPlant(dry) {
  const h = heap(), V = (x, y, z) => new THREE.Vector3(x, y, z), T = TOP - 0.32, c = new THREE.Color();
  const shade = (hex, y) => c.setHex(hex).multiplyScalar(0.42 + 0.58 * Math.min(1, y / (T * 0.85))).getHex(), [stalk, low, tip, rib] = dry ? [0xa08856, 0xa98f5b, 0xcdb47c, 0xbca26c] : [0x5d7c33, 0x335a1f, 0x54802f, 0x648f3b]; // less light reaches the lower leaves
  for (let i = 0; i < 3; i++) { const p = (k, r, y) => V(Math.cos(k * 2.094) * r, y, Math.sin(k * 2.094) * r), lo = shade(stalk, 0), hi = stalk; h.tri(p(i, 0.014, 0), p(i + 1, 0.014, 0), p(i, 0.006, T), lo, lo, hi); h.tri(p(i + 1, 0.014, 0), p(i + 1, 0.006, T), p(i, 0.006, T), lo, hi, hi); }
  for (let i = 0; i < 10; i++) {
    const y = 0.22 + (i / 10) * (T - 0.3), s = i % 2 ? 1 : -1, len = (0.4 + 0.42 * Math.sin((i + 1.5) * 0.33)) * (0.85 + 0.3 * hash(i, 3)), a = (hash(i, 5) - 0.5) * 1.5, rise = dry ? 0.12 : 0.34 + 0.16 * hash(i, 7), fall = dry ? 0.62 + 0.3 * hash(i, 8) : 0.24 + 0.3 * hash(i, 8);
    const at = (u, e) => { const d = len * u * (dry ? 0.72 : 1), w = 0.04 * e * Math.sin(0.55 + u * 2.4); return V(s * d * Math.cos(a) - w * Math.sin(a), y + rise * Math.sin(u * 2.3) - fall * u * u - Math.abs(e) * 0.012, s * d * Math.sin(a) + w * Math.cos(a)); }, U = [0, 0.26, 0.52, 0.78], tone = (hex) => shade(hex, y);
    for (let k = 0; k < 3; k++) { const p = at(U[k], -1), q = at(U[k], 1), r = at(U[k + 1], -1), o = at(U[k + 1], 1), f = k ? rib : low, g = k === 2 ? tip : rib; h.tri(p, q, r, tone(f), tone(low), tone(g)); h.tri(q, o, r, tone(low), tone(tip), tone(g)); }
    h.tri(at(0.78, -1), at(0.78, 1), at(1, 0), tone(rib), tone(tip), tone(dry ? 0xd8c290 : tip));
  }
  const ear = dry ? 0xbfa76d : 0x7f9a45; for (let i = 0; i < 3; i++) h.tri(V(0.03 + Math.cos(i * 2.094) * 0.024, 0.98, Math.sin(i * 2.094) * 0.024), V(0.03 + Math.cos(i * 2.094 + 2.094) * 0.024, 0.98, Math.sin(i * 2.094 + 2.094) * 0.024), V(0.08, 1.22, 0), ear);
  for (let i = 0; i < 9; i++) { const a = i * 0.785, l = i < 8 ? 0.055 + 0.05 * hash(i, 11) : 0, y = T - 0.02 + (i < 8 ? 0.02 * i : 0), top = y + (i < 8 ? 0.17 + 0.05 * hash(i, 12) : 0.33), w = 0.0045, d = V(-Math.sin(a) * w, y, Math.cos(a) * w); h.tri(d, V(-d.x, y, -d.z), V(Math.cos(a) * l, top, Math.sin(a) * l), 0xa8925a, 0xa8925a, 0xc9b57c); }
  return h.done();
}
function seedling() { const h = heap(), V = (x, y, z) => new THREE.Vector3(x, y, z); for (let i = 0; i < 4; i++) { const a = i * 2.2, c = Math.cos(a), s = Math.sin(a), l = 0.09 + 0.03 * (i % 2); h.tri(V(-s * 0.008, 0, c * 0.008), V(s * 0.008, 0, -c * 0.008), V(c * l * 0.55, 0.1 + 0.03 * i, s * l * 0.55), 0x5f8a34); h.tri(V(c * l * 0.4 - s * 0.012, 0.09 + 0.02 * i, s * l * 0.4 + c * 0.012), V(c * l * 0.4 + s * 0.012, 0.09 + 0.02 * i, s * l * 0.4 - c * 0.012), V(c * l * 1.3, 0.09 + 0.02 * i, s * l * 1.3), 0x7fae45); } return h.done(); }
function stubble() { const h = heap(), p = (k, r, y) => new THREE.Vector3(Math.cos(k * 2.094) * r + y * 0.12, y, Math.sin(k * 2.094) * r); for (let i = 0; i < 3; i++) { h.tri(p(i, 0.014, 0), p(i + 1, 0.014, 0), p(i, 0.013, 0.26), 0x9c8250, 0x9c8250, 0xd2bb85); h.tri(p(i + 1, 0.014, 0), p(i + 1, 0.013, 0.22), p(i, 0.013, 0.26), 0x9c8250, 0xd2bb85, 0xd2bb85); } return h.done(); }
/** A spray of yew needles sticking out of the hedge along +y. */
function sprig() { const h = heap(), V = (x, y, z) => new THREE.Vector3(x, y, z); for (let i = 0; i < 3; i++) { const a = i * 2.094, c = Math.cos(a), s = Math.sin(a); h.tri(V(-s * 0.007, -0.01, c * 0.007), V(s * 0.007, -0.01, -c * 0.007), V(c * 0.03, 0.05, s * 0.03), 0x33491f, 0x33491f, 0x5c7a3c); } const g = h.done(), n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return g; } // lit like the hedge it grows from

/** The clipped hedges: boxes with rounded edges and an uneven surface. */
function hedgeGeometry(step, rough) {
  const parts = HEDGES.map(([x0, z0, x1, z1], k) => {
    const h = TALL[k], w = x1 - x0, d = z1 - z0, n = (l) => Math.max(1, Math.round(l / step)); let g = new THREE.BoxGeometry(w, h, d, n(w), n(h), n(d)); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-3);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 0.22, ex = Math.max(0, Math.abs(x) - w / 2 + r), ey = Math.max(0, y - h / 2 + r), ez = Math.max(0, Math.abs(z) - d / 2 + r), l = Math.hypot(ex, ey, ez), f = l > r ? r / l : 1; // round the edges and corners
      const X = x + (x0 + x1) / 2, Z = z + (z0 + z1) / 2, b = rough * (k === 6 ? 5 : 1) * (noise(X * 2.3 + y * 1.7, Z * 2.3 - y * 1.1) - 0.5), foot = y < -h / 2 + 0.05 ? 0.1 : 0;
      p.setXYZ(i, X - Math.sign(x) * (ex * (1 - f) + (ex > 0 ? foot - b : 0)), Math.max(0, y + h / 2 - ey * (1 - f) + (ey > 0 ? b : 0)), Z - Math.sign(z) * (ez * (1 - f) + (ez > 0 ? foot - b : 0)));
    }
    return g;
  });
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
}
/** The closed mass of a crop below its leaves: low ridges along the rows, with walls all round. It stays behind the outermost rows of leaves. */
function mass([x0, z0, x1, z1], row, top, inset, dip) {
  const pos = [], n = Math.floor((z1 - z0) / row), m = Math.round((x1 - x0 - 2 * inset) / 1.5), X = (i) => x0 + inset + ((x1 - x0 - 2 * inset) * i) / m, Z = (r) => z0 + row * (r / 2 + 0.5), first = 1, last = 2 * (n - 1) - 1; // r even: on a row, odd: between two
  const Y = (i, r) => top(X(i), Z(r)) * (r % 2 ? dip : 1) * (0.95 + 0.1 * hash(i, r)), quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < m; i++) { for (let r = first; r < last; r++) quad([X(i), Y(i, r), Z(r)], [X(i), Y(i, r + 1), Z(r + 1)], [X(i + 1), Y(i + 1, r + 1), Z(r + 1)], [X(i + 1), Y(i + 1, r), Z(r)]); for (const [r, s] of [[first, 1], [last, -1]]) { const A = [X(i), 0, Z(r)], B = [X(i + 1), 0, Z(r)], C = [X(i + 1), Y(i + 1, r), Z(r)], D = [X(i), Y(i, r), Z(r)]; if (s > 0) quad(A, D, C, B); else quad(A, B, C, D); } }
  for (let r = first; r < last; r++) for (const i of [0, m]) { const A = [X(i), 0, Z(r)], B = [X(i), 0, Z(r + 1)], C = [X(i), Y(i, r + 1), Z(r + 1)], D = [X(i), Y(i, r), Z(r)]; if (i) quad(A, D, C, B); else quad(A, B, C, D); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const N = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < N.count; i++) { v.fromBufferAttribute(N, i).lerp(UP, 0.6).normalize(); N.setXYZ(i, v.x, v.y, v.z); } return g; // leaves, not a wall
}

// ---- Painted rows: a 2 m piece of a crop on a see-through card, for everything that is not right in front of you ----
function card(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
/** Draws something three times, one card width apart, so that the pieces join without a seam. */
const joined = (g, w, f) => { for (const o of [-w, 0, w]) { g.save(); g.translate(o, 0); f(); g.restore(); } };
function cornCard(dry) {
  return card(1024, 1024, (g, w, h) => {
    const k = h / 2.5, tone = (i, s) => (dry ? `hsl(${40 + hash(i, 1) * 7}, ${36 + hash(i, 2) * 14}%, ${42 + s * 30}%)` : `hsl(${88 + hash(i, 1) * 14}, ${42 + hash(i, 2) * 12}%, ${17 + s * 24}%)`);
    for (let layer = 0; layer < 2; layer++) for (let p = 0; p < 10; p++) joined(g, w, () => {
      const x = ((p + 0.5 * layer + 0.3 * hash(p, layer)) / 10) * w, T = (TOP - 0.32) * (0.93 + 0.12 * hash(p, layer + 9)) * k, id = p + layer * 31, dim = layer ? 0.5 : 0.1;
      g.strokeStyle = dry ? '#a48b58' : '#6b8a3b'; g.lineWidth = 0.024 * k; g.beginPath(); g.moveTo(x, h); g.lineTo(x, h - T); g.stroke();
      for (let i = 0; i < 11; i++) {
        const y = h - 0.18 * k - (i / 11) * (T - 0.25 * k), s = (i + p) % 2 ? 1 : -1, len = (0.34 + 0.4 * hash(id, i)) * k, rise = (dry ? 0.1 : 0.34) * k * (0.6 + 0.6 * hash(id, i + 20)), fall = (dry ? 0.55 : 0.16) * k * (0.5 + hash(id, i + 40)), wd = 0.05 * k;
        g.fillStyle = tone(id + i * 7, dim + 0.5 * hash(id, i + 60)); g.beginPath(); g.moveTo(x, y + wd * 0.3); g.quadraticCurveTo(x + s * len * 0.45, y - rise - wd * 0.5, x + s * len, y - rise * 0.35 + fall); g.quadraticCurveTo(x + s * len * 0.42, y - rise + wd, x, y - wd * 0.3); g.fill();
      }
      g.strokeStyle = dry ? '#d3bd85' : '#cbb676'; g.lineWidth = 0.009 * k; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(x, h - T); g.lineTo(x + (i - 2.5) * 0.035 * k, h - T - (0.3 - Math.abs(i - 2.5) * 0.04) * k); g.stroke(); }
    });
  });
}
function oatCard(ripe) {
  return card(1024, 512, (g, w, h) => {
    for (let p = 0; p < 620; p++) joined(g, w, () => {
      const x = hash(p, 1) * w, T = h * (0.62 + 0.34 * hash(p, 2)), lean = (hash(p, 3) - 0.5) * 60, l = 0.4 + 0.5 * hash(p, 4);
      g.strokeStyle = ripe ? `hsl(${42 + hash(p, 5) * 10}, ${34 + hash(p, 6) * 12}%, ${40 + l * 28}%)` : `hsl(${92 + hash(p, 5) * 14}, 40%, ${18 + l * 26}%)`; g.lineWidth = ripe ? 2.4 : 6; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x, h - T * 0.6, x + lean, h - T); g.stroke();
      if (ripe) { g.fillStyle = `hsl(${40 + hash(p, 7) * 8}, 42%, ${54 + 24 * hash(p, 8)}%)`; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(x + lean * (1 - i * 0.03) + (i % 2 ? 1 : -1) * (3 + i * 1.6), h - T + i * 11, 2.6, 6.5, (i % 2 ? -0.5 : 0.5), 0, 7); g.fill(); } }
    });
  });
}

/** Light from above whichever side of a leaf you see. */
const softLight = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };

const SOIL = /* glsl */`
  float south = step(321.0, vG.z), k = (vG.z - (vG.z > 296.8 ? 296.8 : 271.4)) / 0.762, on = abs(fract(k) - 0.5), fine = 1.0 - smoothstep(0.10, 0.42, mpp), close = 1.0 - smoothstep(0.012, 0.05, mpp);
  float clod = 0.6 * gw(vG.xz * 13.0) + 0.4 * gw(vG.xz * 37.0);
  diffuseColor.rgb *= 0.88 + 0.26 * gw(vG.xz * 0.35) + 0.22 * (gw(vG.xz * 4.0) - 0.5) * fine + 0.55 * (clod - 0.5) * close;
  diffuseColor.rgb *= 1.0 + 0.12 * cos(6.2832 * k) * fine * (1.0 - south);
  // Chopped straw: short bright flecks lying either way, in some places more than in others.
  mat2 turn = mat2(0.88, 0.47, -0.47, 0.88); float fleck = max(max(smoothstep(0.74, 0.88, gw(vG.xz * vec2(14.0, 80.0))), smoothstep(0.76, 0.9, gw(turn * vG.xz * vec2(78.0, 15.0) + 31.0))), smoothstep(0.76, 0.9, gw(vG.xz * turn * vec2(16.0, 74.0) + 57.0))), cover = mix(uStraw.x, uStraw.y, south) * (0.55 + 0.9 * gw(vG.xz * 1.1 + 9.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.50, 0.40, 0.235) * (0.8 + 0.4 * gw(vG.xz * 17.0)), clamp(cover * mix(0.5, 0.18 + 1.1 * fleck, close), 0.0, 1.0));
  // The row itself, from where its plants are too small to be drawn one by one.
  float line = (1.0 - smoothstep(0.03, 0.13, on)) * smoothstep(0.3, 0.6, gw(vec2(vG.x * 5.0, floor(k) * 7.0))) * mix(0.4, 1.0, fine) * (1.0 - close) * (1.0 - south);
  float drift = 0.5 * gw(vG.xz * 0.4) + 0.3 * gw(vG.xz * 1.7 + 5.0) + 0.2 * gw(vG.xz * 6.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.94), uSnow * smoothstep(0.27, 0.40, drift + 0.05 * cos(6.2832 * k) * (1.0 - south)));
  diffuseColor.rgb = mix(diffuseColor.rgb, uLine, line * uLines);`;
const YEW = /* glsl */`
  vec3 fn = normalize(cross(dFdx(vG), dFdy(vG))); vec2 q = abs(fn.y) > 0.65 ? vG.xz : abs(fn.x) > abs(fn.z) ? vG.zy : vG.xy;
  float fine = 1.0 - smoothstep(0.012, 0.06, mpp), mid = 1.0 - smoothstep(0.08, 0.5, mpp), tuft = 0.6 * gw(q * 7.0) + 0.4 * gw(q.yx * 15.0 + 3.7), needle = 0.55 * gw(q * 41.0) + 0.45 * gw(q.yx * 83.0 + 1.3);
  float l = 0.62 + 0.55 * (tuft - 0.5) * mid + 0.95 * (needle - 0.5) * fine + 0.18 * (gw(q * 0.7) - 0.5);
  float near = 1.0 - smoothstep(0.003, 0.009, mpp);
  if (near > 0.0) { // needles crossing each other, the highest one wins
    vec2 w = q * 1.45 + 0.06 * vec2(gw(q * 6.0), gw(q.yx * 6.0 + 2.0)), top = vec2(0.10, 0.0), n; float a = 0.35;
    for (int i = 0; i < 6; i++) { n = blades(mat2(cos(a), sin(a), -sin(a), cos(a)) * w + float(i) * 3.7); if (n.y > top.y) top = n; a += 1.13; }
    l = mix(l, 0.05 + 0.62 * top.x * (0.45 + 0.6 * top.y) + 0.45 * (tuft - 0.4), near);
  }
  diffuseColor.rgb *= mix(0.45, 1.55, clamp(l, 0.0, 1.0)); diffuseColor.rgb *= mix(vec3(0.82, 0.95, 0.9), vec3(1.16, 1.06, 0.78), clamp(l * 1.3 - 0.3, 0.0, 1.0)); diffuseColor.rgb *= 0.72 + 0.28 * smoothstep(0.0, 0.7, vG.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.94), uSnow * smoothstep(0.55, 0.85, abs(fn.y)) * smoothstep(0.12, 0.4, l));`;

const WORDS = [['THE MORROW PLOTS', 0.137, 0.8, 0.0548], ["AMERICA'S OLDEST EXPERIMENTAL FIELD", 0.306, 0.89, 0.0347], ['ESTABLISHED IN 1876', 0.479, 0.522, 0.0347], ["AMERICA'S FIRST EXPERIMENT ON THE", 0.6625, 0.838, 0.0347], ['SUSTAINABILITY OF CROPPING SYSTEMS', 0.792, 0.87, 0.0347], ['AND FERTILIZATION PRACTICES.', 0.917, 0.683, 0.0347]]; // text, baseline from the top, width, capital height (shares of the panel, from the 2019 photo)

export function createMorrow(world) {
  const root = new THREE.Group(); root.name = 'morrow-plots';
  const add = (m, name, cast = false) => { m.name = name; m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; root.add(m); return m; };
  // The 2019 photo behind the lawn map caught plot 5 bare; the borders around the plots are grass.
  const { green } = world; if (green) { for (let j = 0; j < green.nz; j++) for (let i = 0; i < green.nx; i++) { const x = green.x0 + (i + 0.5) * green.cell, z = green.z0 + (j + 0.5) * green.cell; if (x > FIELD[0] && x < FIELD[2] && z > FIELD[1] && z < FIELD[3]) green.data[j * green.nx + i] = 255; } green.texture.needsUpdate = true; }

  const snow = { type: 'float', value: 0 }, straw = { type: 'vec2', value: new THREE.Vector2() }, lineOn = { type: 'float', value: 0 }, lineColor = { type: 'vec3', value: new THREE.Color() };
  const soil = add(new THREE.Mesh(mergeGeometries(PLOTS.map(([x0, z0, x1, z1]) => new THREE.PlaneGeometry(x1 - x0 + 0.5, z1 - z0 + 0.4).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0.07, (z0 + z1) / 2))),
    crafted({ color: 0x5b4a3a, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }, SOIL, { uSnow: snow, uStraw: straw, uLines: lineOn, uLine: lineColor })), 'morrow-soil');
  const yew = crafted({ color: 0x3b552b, roughness: 1 }, YEW, { uSnow: snow }), hedge = [hedgeGeometry(0.45, 0.1), hedgeGeometry(1.4, 0)], hedges = add(new THREE.Mesh(hedge[1], yew), 'morrow-hedge', true);
  const crop = crafted({ color: 0x4f7a2c, roughness: 1 }, `if (distance(vG, cameraPosition) < 7.6) discard; // whole plants stand here, see fillPlants
    float fine = 1.0 - smoothstep(0.05, 0.35, mpp); diffuseColor.rgb *= 0.70 + 0.5 * gn(vG.xz * vec2(0.5, 0.35)) * 0.5 + 0.42 * gn(vG.xz * vec2(5.0, 3.0) + vG.y * 3.0) * fine + 0.2 * (1.0 - fine);
    diffuseColor.rgb *= mix(0.42, 1.12, smoothstep(0.3 * uHigh, uHigh, vG.y)); diffuseColor.rgb = mix(diffuseColor.rgb, uTassel, 0.34 * smoothstep(0.78 * uHigh, 1.02 * uHigh, vG.y));`, { uHigh: { type: 'float', value: TOP * 0.8 }, uTassel: { type: 'vec3', value: new THREE.Color(0xb9a45e) } });
  const corn = add(new THREE.Mesh(mergeGeometries(PLOTS.slice(0, 2).map((p) => mass(p, ROW, (x, z) => TOP * 0.76 * vigour(x, z), 0.9, 0.84))), crop), 'morrow-corn-mass', true);
  const grain = crafted({ color: 0xc2ab6b, roughness: 1 }, `float fine = 1.0 - smoothstep(0.03, 0.2, mpp); diffuseColor.rgb *= 0.78 + 0.3 * gn(vG.xz * 0.4) + 0.4 * (gn(vG.xz * 9.0 + vG.y * 6.0) - 0.3) * fine; diffuseColor.rgb *= mix(0.72, 1.05, smoothstep(0.1, 0.7, vG.y));`);
  const oats = add(new THREE.Mesh(mass(PLOTS[2], 0.6, (x, z) => OATS * (0.74 + 0.08 * noise(x * 0.3, z * 0.3)), 0.45, 0.94), grain), 'morrow-oat-mass', true);

  // ---- Pieces of rows: painted cards, or whole plants close to the camera ----
  const rows = (p, row, high) => { const out = [], [x0, z0, x1, z1] = p, m = Math.round((x1 - x0) / SEG); for (let r = 0; (r + 1) * row <= z1 - z0; r++) for (let i = 0; i < m; i++) { const x = x0 + 0.4 + ((i + 0.5) * (x1 - x0 - 0.8)) / m, z = z0 + row * (r + 0.5); out.push({ x, z, a: 0, h: high(x, z), w: (x1 - x0 - 0.8) / m / SEG, id: out.length + r * 0.37, shift: hash(i, r) }); }
    const e = Math.round((z1 - z0) / SEG); for (const x of [x0 + 0.2, x0 + 0.55, x1 - 0.55, x1 - 0.2]) for (let i = 0; i < e; i++) { const z = z0 + ((i + 0.5) * (z1 - z0)) / e; out.push({ x, z, a: Math.PI / 2, h: high(x, z) * 0.97, w: (z1 - z0 - 0.5) / e / SEG, id: out.length + 0.71, shift: hash(i, x) }); } // across the ends of the rows, so that the field is leafy from there too
    return out; };
  const cornRows = [...rows(PLOTS[0], ROW, vigour), ...rows(PLOTS[1], ROW, vigour)], oatRows = rows(PLOTS[2], 0.48, (x, z) => 0.92 + 0.14 * noise(x * 0.4, z * 0.4));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  function cards(list, high) {
    const g = new THREE.PlaneGeometry(SEG, high).translate(0, high / 2, 0), n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); // all cards take the same light, whichever way they stand
   
    const shift = new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1); g.setAttribute('aShift', shift);
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, alphaTest: 0.4 });
    mat.onBeforeCompile = (s) => { softLight(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aShift; varying float vTall;').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv.x += aShift;\n#endif\nvTall = uv.y;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTall;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.5, 1.08, smoothstep(0.0, 0.75, vTall));'); };
    const m = add(new THREE.InstancedMesh(g, mat, list.length), 'morrow-rows'); m.frustumCulled = false; m.count = 0; m.visible = false; return { m, shift, list };
  }
  const cornCards = cards(cornRows, 2.5), oatCards = cards(oatRows, 1); let pictures = null;
  const plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }); plantMat.onBeforeCompile = softLight;
  const PLANTS = 10, MAX = 3600, plant = add(new THREE.InstancedMesh(new THREE.BufferGeometry(), plantMat, MAX), 'morrow-plants'); plant.setColorAt(0, C.setRGB(1, 1, 1)); plant.frustumCulled = false; plant.count = 0; plant.visible = false;
  const shapes = [seedling, () => cornPlant(false), () => cornPlant(true), stubble], shape = [];

  // Sprigs all over the hedge, sorted into 2 m pieces.
  const sprigMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }); sprigMat.onBeforeCompile = softLight;
  const pieces = HEDGES.flatMap(([x0, z0, x1, z1], k) => { const along = x1 - x0 > z1 - z0, L = along ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(L / 2)); return Array.from({ length: n }, (_, i) => { const a = (L * i) / n, b = (L * (i + 1)) / n; return { box: along ? [x0 + a, z0, x0 + b, z1] : [x0, z0 + a, x1, z0 + b], h: TALL[k], ends: [i === 0, i === n - 1], along, id: k * 97 + i }; }); });
  const SPRIGS = 14000, sprigs = add(new THREE.InstancedMesh(sprig(), sprigMat, SPRIGS), 'morrow-sprigs'); sprigs.setColorAt(0, C); sprigs.frustumCulled = false; sprigs.count = 0; sprigs.visible = false;

  // ---- The two signs ----
  const W = 1.95, HIGH = 1.98, LOW = 0.96, B = 0.075, bronze = crafted({ color: 0x322c27, roughness: 0.6 }, 'diffuseColor.rgb *= 1.0 + 0.12 * (gn(vG.xz * 11.0 + vG.y * 9.0) - 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.94), uSnow * smoothstep(0.6, 0.9, abs(normalize(cross(dFdx(vG), dFdy(vG))).y)));', { uSnow: snow });
  const bar = (w, h, x, y) => new THREE.BoxGeometry(w, h, B).translate(x, y + h / 2, 0), one = mergeGeometries([bar(B, HIGH, (B - W) / 2, 0), bar(B, HIGH, (W - B) / 2, 0), bar(W - 2 * B, 0.055, 0, HIGH - 0.055), bar(W - 2 * B, 0.055, 0, LOW)]);
  const PW = W - 2 * B, PH = HIGH - LOW - 0.11, sheet = document.createElement('canvas'); sheet.width = 1024; sheet.height = Math.round((1024 * PH) / PW); const ink = sheet.getContext('2d'); ink.fillStyle = '#3a2c25'; ink.fillRect(0, 0, 1024, sheet.height);
  const words = new THREE.CanvasTexture(sheet); words.colorSpace = THREE.SRGBColorSpace; words.anisotropy = 16;
  const face = new THREE.PlaneGeometry(PW, PH).translate(0, LOW + 0.055 + PH / 2, 0.012), both = SIGNS, stand = (g) => mergeGeometries(both.map(([x, z, a]) => g.clone().rotateY(a).translate(x, 0, z)));
  add(new THREE.Mesh(stand(one), bronze), 'morrow-sign', true); add(new THREE.Mesh(stand(face), new THREE.MeshStandardMaterial({ map: words, roughness: 0.6 })), 'morrow-sign-text');
  add(new THREE.Mesh(stand(face.clone().rotateY(Math.PI)), bronze), 'morrow-sign-back');
  signFont().then(() => {
    ink.fillStyle = '#e9e4da'; ink.textAlign = 'center';
    for (const [text, y, wide, cap] of WORDS) { ink.font = `400 ${(cap * 1024) / 0.66}px "Campus Sign"`; ink.save(); ink.translate(512, y * sheet.height); ink.scale((wide * 1024) / ink.measureText(text).width, 1); ink.fillText(text, 0, 0); ink.restore(); }
    words.needsUpdate = true; world.wake();
  }).catch(() => {});

  let season = 1, dirty = true; const last = new THREE.Vector3(1e9, 0, 0);
  const away = (c, x, z, y = 0) => Math.hypot(c.x - x, c.y - y, c.z - z);
  function fillCards({ m, shift, list }, c, from, on) {
    let n = 0;
    if (on) for (const s of list) { if (from && away(c, s.x, s.z, 1.4) < from) continue; M.compose(P.set(s.x, 0.02, s.z), Q.setFromAxisAngle(UP, s.a + (hash(s.id, 4) - 0.5) * 0.06), S.set(s.w * 1.05, s.h * (season === 0 ? 0.2 : 1), 1)); m.setMatrixAt(n, M); shift.setX(n++, s.shift); }
    m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = shift.needsUpdate = true;
  }
  function fillPlants(c, reach) {
    let n = 0; const tall = season === 1 || season === 2;
    if (reach) for (const s of cornRows) {
      if (s.a) continue;
      if (away(c, s.x, s.z, tall ? 1.4 : 0) >= reach) continue;
      for (let i = 0; i < PLANTS && n < MAX; i++) {
        const r = hash(s.id, i), t = hash(s.id, i + 50); if (s.h < 0.7 && t < 0.35) continue; // gaps where it does badly
        const k = (tall ? s.h : 1) * (0.92 + 0.14 * r); M.compose(P.set(s.x + ((i + 0.5) / PLANTS - 0.5) * SEG * s.w + (r - 0.5) * 0.07, 0.05, s.z + (t - 0.5) * 0.06), Q.setFromAxisAngle(UP, (t < 0.5 ? 0.6 : 2.4) + r * 1.4), S.set(k, k, k)); plant.setMatrixAt(n, M);
        plant.setColorAt(n++, season === 2 ? C.setRGB(0.88 + 0.24 * t, 0.86 + 0.22 * t, 0.78 + 0.26 * r) : C.setRGB(0.85 + 0.3 * r, 0.9 + 0.2 * t, 0.85 + 0.2 * r));
      }
    }
    plant.count = n; plant.visible = n > 0; if (n) plant.instanceMatrix.needsUpdate = plant.instanceColor.needsUpdate = true;
  }
  function fillSprigs(c) {
    let n = 0;
    for (const { box: [x0, z0, x1, z1], h, ends, along, id } of pieces) {
      const dx = Math.max(x0 - c.x, 0, c.x - x1), dz = Math.max(z0 - c.z, 0, c.z - z1), d = Math.hypot(dx, dz, Math.max(0, c.y - h)); if (d > LEAFY) continue;
      const w = x1 - x0, l = z1 - z0, sides = [[w * l, 0], [(along ? w : l) * h, 1], [(along ? w : l) * h, 2], [ends[0] ? (along ? l : w) * h : 0, 3], [ends[1] ? (along ? l : w) * h : 0, 4]];
      for (const [area, side] of sides) {
        const many = Math.round(area * (d < 3 ? 260 : 130));
        for (let i = 0; i < many && n < SPRIGS; i++) {
          const a = hash(id + side * 7, i), b = hash(id + side * 7 + 0.5, i + 0.3), y = 0.06 + b * (h - 0.1); let nx = 0, ny = 0, nz = 0;
          if (side === 0) { P.set(x0 + a * w, h, z0 + b * l); ny = 1; } else { const s = side % 2 ? -1 : 1, across = side < 3 ? !along : along; if (across) { P.set(s < 0 ? x0 : x1, y, z0 + a * l); nx = s; } else { P.set(x0 + a * w, y, s < 0 ? z0 : z1); nz = s; } }
          if (!side && (Math.min(P.x - x0, x1 - P.x) < 0.1 && !along || Math.min(P.z - z0, z1 - P.z) < 0.1 && along)) P.y -= 0.07; // follow the rounded edge
          S.set(nx + (hash(i, id) - 0.5) * 1.1, ny + 0.45 + (a - 0.5) * 0.5, nz + (hash(i, id + 1) - 0.5) * 1.1).normalize(); Q.setFromUnitVectors(UP, S); const k = 0.7 + 0.6 * hash(i, id + 2); M.compose(P, Q, S.set(k, k, k)); sprigs.setMatrixAt(n, M);
          const t = 0.55 + 0.7 * hash(i + 0.7, id); sprigs.setColorAt(n++, snow.value && side === 0 && i % 3 ? C.setRGB(2.2 * t + 1.2, 1.7 * t + 1.0, 3.2 * t + 1.6) : C.setRGB(t * 1.05, t, t * 0.9));
        }
      }
    }
    sprigs.count = n; sprigs.visible = n > 0; if (n) sprigs.instanceMatrix.needsUpdate = sprigs.instanceColor.needsUpdate = true;
  }
  function update(camera) {
    const c = camera.position, dx = Math.max(FIELD[0] - c.x, 0, c.x - FIELD[2]), dz = Math.max(FIELD[1] - c.z, 0, c.z - FIELD[3]), d = Math.hypot(dx, dz, Math.max(0, c.y - 2));
    if (!dirty && (last.distanceToSquared(c) < 1 || (d > CARDS + 20 && !cornCards.m.visible && !oatCards.m.visible))) return;
    dirty = false; last.copy(c); hedges.geometry = hedge[d < 40 ? 0 : 1];
    const tall = season === 1 || season === 2, show = d < CARDS;
    if (show && !pictures) { pictures = [oatCard(false), cornCard(false), cornCard(true), oatCard(true)]; dirty = true; }
    if (pictures) { for (const [q, t] of [[cornCards, pictures[season === 2 ? 2 : 1]], [oatCards, pictures[season === 0 ? 0 : 3]]]) if (q.m.material.map !== t) { const first = !q.m.material.map; q.m.material.map = t; if (first) q.m.material.needsUpdate = true; } }
    fillCards(cornCards, c, NEAR, show && tall); fillCards(oatCards, c, 0, show && season < 2);
    plant.geometry = shape[season] ??= shapes[season](); fillPlants(c, d < SMALL ? (tall ? NEAR : SMALL) : 0); fillSprigs(c);
  }

  const here = (x, z) => x > FIELD[0] && x < FIELD[2] && z > FIELD[1] && z < FIELD[3];
  return {
    root, update, sync() {},
    setSeason(s) {
      season = s; dirty = true; snow.value = s === 3 ? 1 : 0; corn.visible = s === 1 || s === 2; oats.visible = s === 1;
      crop.color.setHex(s === 2 ? 0xb0935a : 0x4c7529); crop.userData.uniforms.uTassel.value.setHex(s === 2 ? 0xd9c288 : 0xb5a55c);
      straw.value.set([0.1, 0.2, 0.55, 0.6][s], [0.08, 0.3, 1, 0.9][s]); lineOn.value = [0.5, 0, 0, 0.6][s]; lineColor.value.setHex(s === 0 ? 0x6f9a3c : 0xb79d66);
    },
    /** What is under the pointer, for the little label. */
    tip(x, y) { const p = world.level(x, y); return p && here(p.x, p.z) ? 'Morrow Plots' : null; },
    about: (x, z) => (here(x, z) ? 'Morrow Plots, begun in 1876: America\u2019s oldest experimental field. From north to south: corn every year, corn and soybeans in turn, and corn, oats and hay in turn. Shown with the crops of 2025 and the hedge as photographed until then; that plot 5 grew oats, and the size of the signs, are estimates.' : null),
  };
}
