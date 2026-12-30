// The valley of Boneyard Creek: real depths from the lidar scan (tools/bake_creek.py). The rest of the model's ground is flat.
// Other sunken places come in the same form (tools/bake_hollows.py).
// Drawn in 12 m blocks; the flat ground leaves those blocks out (see `hole`), and paths and trees ask `dip` how far to go down.

import * as THREE from 'three';
import { gunzipSync } from 'three/addons/libs/fflate.module.js';

const NONE = 32767;

/** Adds the blocks of one file to `map`. */
function readBlocks(bytes, map) {
  const raw = gunzipSync(bytes), v = new DataView(raw.buffer, raw.byteOffset), n = v.getUint32(4, true);
  const { cell, block, blocks, unit = 100 } = JSON.parse(new TextDecoder().decode(raw.subarray(8, 8 + n))), N = block * block;
  let o = 8 + n;
  const take = (T, bytesEach) => { const a = new T(raw.slice(o, o + N * bytesEach).buffer); o += N * bytesEach; return a; };
  for (const [i, j] of blocks) map.set(`${i},${j}`, { i, j, dip: Float32Array.from(take(Int16Array, 2), (d) => (d * 100) / unit), water: take(Int16Array, 2), lawn: take(Uint8Array, 1), stone: take(Uint8Array, 1), reeds: take(Uint8Array, 1) });
  return { cell, block };
}

export function readCreek(...files) {
  const map = new Map(); let cell, block;
  for (const bytes of files) ({ cell, block } = readBlocks(bytes, map)); // both files use the same grid
  const blocks = [...map.values()].map((k) => [k.i, k.j]);
  /** Value of a grid point (a, b count cells from the middle of campus); `none` outside the blocks. */
  const at = (key, a, b, none = 0) => {
    const i = Math.floor(a / block), j = Math.floor(b / block), k = map.get(`${i},${j}`);
    return k ? k[key][(b - j * block) * block + a - i * block] : none;
  };
  /** Ground depth at a place, in metres (0 or below). */
  const dip = (x, z) => {
    const a = Math.floor(x / cell), b = Math.floor(z / cell), u = x / cell - a, w = z / cell - b;
    return ((at('dip', a, b) * (1 - u) + at('dip', a + 1, b) * u) * (1 - w) + (at('dip', a, b + 1) * (1 - u) + at('dip', a + 1, b + 1) * u) * w) / 100;
  };
  // Which blocks to leave out of the flat ground, as a tiny picture the ground shaders look up.
  const size = cell * block, least = (k) => Math.min(...blocks.map((b) => b[k])) - 1, most = (k) => Math.max(...blocks.map((b) => b[k])) + 1; // one empty block around them all
  const i0 = least(0), j0 = least(1), wide = most(0) - i0 + 1, deep = most(1) - j0 + 1, px = new Uint8Array(wide * deep);
  for (const [i, j] of blocks) px[(j - j0) * wide + i - i0] = 255;
  const texture = new THREE.DataTexture(px, wide, deep, THREE.RedFormat); texture.unpackAlignment = 1; texture.needsUpdate = true; // nearest: no blending
  const hole = { uniforms: { uHole: { type: 'sampler2D', value: texture } }, code: `if (texture2D(uHole, (vG.xz - vec2(${(i0 * size).toFixed(1)}, ${(j0 * size).toFixed(1)})) / vec2(${(wide * size).toFixed(1)}, ${(deep * size).toFixed(1)})).r > 0.5) discard;` };
  return { cell, block, blocks: map, at, dip, hole };
}

/** The ground of the valley: height, and how much lawn, stone and reed there is at each point. */
export function valleyGeometry(creek) {
  const { cell, block, at } = creek, pos = [], mix = [], index = [], seen = new Map();
  const vert = (a, b) => {
    const key = a * 100003 + b;
    if (!seen.has(key)) {
      seen.set(key, pos.length / 3); pos.push(a * cell, at('dip', a, b) / 100, b * cell);
      mix.push(at('lawn', a, b, -255) / 255, at('stone', a, b) / 255, at('reeds', a, b) / 255); // lawn -1: edge, filled in below
    }
    return seen.get(key);
  };
  for (const k of creek.blocks.values()) for (let y = 0; y < block; y++) for (let x = 0; x < block; x++) {
    const a = k.i * block + x, b = k.j * block + y, p = vert(a, b), q = vert(a + 1, b), r = vert(a + 1, b + 1), s = vert(a, b + 1);
    if (Math.abs(pos[p * 3 + 1] - pos[r * 3 + 1]) < Math.abs(pos[q * 3 + 1] - pos[s * 3 + 1])) index.push(p, s, r, p, r, q); else index.push(p, s, q, q, s, r);
  }
  const g = new THREE.BufferGeometry();
  for (let i = 0; i < mix.length; i += 3) if (mix[i] < 0) { const a = Math.round(pos[i] / cell), b = Math.round(pos[i + 2] / cell); mix[i] = Math.max(0, at('lawn', a - 1, b, -1), at('lawn', a, b - 1, -1), at('lawn', a - 1, b - 1, -1)) / 255; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aMix', new THREE.Float32BufferAttribute(mix, 3));
  g.setIndex(index); g.computeVertexNormals();
  return g;
}

/** The water surface. It reaches a little under the banks, so the shoreline follows the ground. */
export function waterGeometry(creek) {
  const { cell, block, at } = creek, pos = [];
  for (const k of creek.blocks.values()) for (let y = 0; y < block; y++) for (let x = 0; x < block; x++) {
    const a = k.i * block + x, b = k.j * block + y, c = [[a, b], [a, b + 1], [a + 1, b + 1], [a + 1, b]], h = c.map(([i, j]) => at('water', i, j, NONE));
    if (h.some((v) => v === NONE)) continue;
    for (const i of [0, 1, 2, 0, 2, 3]) pos.push(c[i][0] * cell, h[i] / 100, c[i][1] * cell);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}

/** Reed blades on the low, level ground beside the water. */
export function reedGeometry(creek) {
  const rand = ((s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; })(41), pos = [], nor = [], { cell, block, at } = creek;
  for (const k of creek.blocks.values()) for (let y = 0; y < block; y++) for (let x = 0; x < block; x++) {
    const a = k.i * block + x, b = k.j * block + y, m = at('reeds', a, b) / 255;
    if (m < 0.35) continue;
    for (let n = 0; n < 14 * m; n++) {
      const px = (a + rand()) * cell, pz = (b + rand()) * cell, y0 = creek.dip(px, pz), t = rand() * 6.283, dx = Math.cos(t), dz = Math.sin(t), h = 0.55 + rand() * 0.6, w = 0.05, lean = 0.12 + rand() * 0.4;
      pos.push(px - dz * w, y0 - 0.05, pz + dx * w, px + dz * w, y0 - 0.05, pz - dx * w, px + dx * lean, y0 + h, pz + dz * lean);
      for (let i = 0; i < 3; i++) nor.push(dx * 0.35, 0.85, dz * 0.35);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/**
 * Lay a path over the valley: cut its line into short steps that follow the ground, and carry it straight across wherever the
 * ground drops away (a bridge). Returns [{ line: [x, y, z, ...], bridge }], or null where the land is flat anyway.
 */
export function drapeLine(creek, flat, skip) {
  const pts = [];
  for (let i = 0; i + 3 < flat.length; i += 2) {
    const [ax, az, bx, bz] = flat.slice(i, i + 4), n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
    for (let k = i ? 1 : 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n; pts.push({ x, z, y: creek.dip(x, z) }); }
  }
  if (!pts.some((p) => p.y < -0.03)) return null;
  const DEEP = -1.35; // no path on campus lies this far below its surroundings: from here on it is a bridge
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].y > DEEP) continue;
    let j = i; while (j + 1 < pts.length && pts[j + 1].y <= DEEP) j++;
    let a = i, b = j; // back up to where the bank is nearly level again
    while (a > 0 && pts[a - 1].y < pts[a].y + 2 && pts[a].y < -0.25 && i - a < 5) a--;
    while (b < pts.length - 1 && pts[b].y < -0.25 && b - j < 5) b++;
    const ya = pts[a].y > DEEP ? pts[a].y : 0, yb = pts[b].y > DEEP ? pts[b].y : 0;
    for (let k = a; k <= b; k++) { pts[k].y = ya + ((yb - ya) * (k - a)) / Math.max(1, b - a); pts[k].bridge = true; }
    i = b;
  }
  const out = [];
  for (const p of pts) {
    if (skip?.(p.x, p.z)) { out.push(null); continue; }
    const last = out.at(-1);
    if (last && last.bridge === !!p.bridge) last.line.push(p.x, p.y, p.z);
    else { if (last) last.line.push(p.x, p.y, p.z); out.push({ line: [p.x, p.y, p.z], bridge: !!p.bridge }); }
  }
  return out.filter((s) => s && s.line.length > 3);
}
