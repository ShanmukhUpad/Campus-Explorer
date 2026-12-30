// Unpacks the baked side data (gzip) and builds each building's walls and measured roof.
// data/roofs.bin.gz comes from tools/bake_roofs.py; see there for the format.

import * as THREE from 'three';
import { gunzipSync } from 'three/addons/libs/fflate.module.js';

/** Un-gzip a baked file: returns its JSON header (when it has one) and a reader for the arrays after it. */
export function unpack(bytes, tag) {
  const raw = gunzipSync(bytes), view = new DataView(raw.buffer, raw.byteOffset);
  if (String.fromCharCode(...raw.subarray(0, 4)) !== tag) throw new Error(`not a ${tag} file`);
  const n = view.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(raw.subarray(8, 8 + n)));
  let o = raw.byteOffset + 8 + n;
  return { header, take(Type, count) { const a = new Type(raw.buffer.slice(o, o + count * Type.BYTES_PER_ELEMENT)); o += a.byteLength; return a; } };
}

/** Per building (campus.json order): null, or { rings, xz, y, tri }. Points are stored from the first corner of the building's outline. */
export function readRoofs(bytes, buildings) {
  const f = unpack(bytes, 'ROOF'), H = f.header;
  const xz = f.take(Int16Array, H.points * 2), y = f.take(Uint16Array, H.points), tri = f.take(Uint16Array, H.triangles * 3);
  let p = 0, t = 0;
  return H.b.map((h, i) => {
    if (!h) return null;
    const from = buildings[i].r[0];
    const np = h.at(-2), nt = h.at(-1);
    const r = { rings: h.slice(0, -2), xz: Float32Array.from(xz.subarray(p * 2, (p + np) * 2), (v, k) => v * H.step + from[k & 1]),
      y: Float32Array.from(y.subarray(p, p + np), (v) => v / 100), tri: tri.subarray(t * 3, (t + nt) * 3) };
    p += np; t += nt;
    return r;
  });
}

const CREASE = Math.cos(THREE.MathUtils.degToRad(18));

/**
 * One building as plain triangles. Returns a BufferGeometry with position, normal, aWall (meters along the wall, wall
 * length) and `top` (local wall height), plus how many vertices are roof (they come first; group 0 roof, group 1 walls).
 */
export function buildingGeometry(rings, roof, height) {
  const pos = [], nrm = [], wall = [], top = [], walls = [];
  let outline;
  if (roof) {
    const { xz, y, tri } = roof, nt = tri.length / 3;
    const P = (i) => [xz[i * 2], y[i], xz[i * 2 + 1]];
    // Face normals, then per corner the average over neighbouring faces that bend less than the crease angle: domes and
    // gently curved roofs look smooth while ridges and steps stay sharp.
    const fn = new Float32Array(nt * 3), area = new Float32Array(nt), at = Array.from({ length: y.length }, () => []);
    for (let f = 0; f < nt; f++) {
      const a = P(tri[f * 3]), b = P(tri[f * 3 + 1]), c = P(tri[f * 3 + 2]);
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1, s = ny < 0 ? -1 : 1;
      fn[f * 3] = (s * nx) / l; fn[f * 3 + 1] = (s * ny) / l; fn[f * 3 + 2] = (s * nz) / l; area[f] = l;
      for (let k = 0; k < 3; k++) at[tri[f * 3 + k]].push(f);
      if (s < 0) { const q = tri[f * 3 + 1]; tri[f * 3 + 1] = tri[f * 3 + 2]; tri[f * 3 + 2] = q; }
    }
    for (let f = 0; f < nt; f++) {
      const x = fn[f * 3], yy = fn[f * 3 + 1], z = fn[f * 3 + 2];
      for (let k = 0; k < 3; k++) {
        const i = tri[f * 3 + k]; let sx = 0, sy = 0, sz = 0;
        for (const g of at[i]) {
          const gx = fn[g * 3], gy = fn[g * 3 + 1], gz = fn[g * 3 + 2];
          if (gx * x + gy * yy + gz * z > CREASE) { sx += gx * area[g]; sy += gy * area[g]; sz += gz * area[g]; }
        }
        const l = Math.hypot(sx, sy, sz) || 1;
        pos.push(xz[i * 2], y[i], xz[i * 2 + 1]); nrm.push(sx / l, sy / l, sz / l); wall.push(0, 0); top.push(y[i]);
      }
    }
    let o = 0;
    outline = roof.rings.map((n) => { const r = []; for (let i = o; i < o + n; i++) r.push([xz[i * 2], xz[i * 2 + 1], y[i]]); o += n; return r; });
  } else {
    const pts = rings.map((r) => { const q = []; for (let i = 0; i < r.length; i += 2) q.push(new THREE.Vector2(r[i], r[i + 1])); return q; });
    const all = pts.flat();
    for (const t of THREE.ShapeUtils.triangulateShape(pts[0], pts.slice(1))) {
      const [a, b, c] = t.map((i) => all[i]);
      const up = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0;
      for (const v of up ? [a, b, c] : [a, c, b]) { pos.push(v.x, height, v.y); nrm.push(0, 1, 0); wall.push(0, 0); top.push(height); }
    }
    outline = pts.map((r) => r.map((v) => [v.x, v.y, height]));
  }
  const roofCount = top.length;

  outline.forEach((r, ringIndex) => {
    const n = r.length;
    let A = 0; for (let i = 0; i < n; i++) { const a = r[i], b = r[(i + 1) % n]; A += a[0] * b[1] - b[0] * a[1]; }
    const out = (A > 0 ? 1 : -1) * (ringIndex ? -1 : 1); // +1: outside is to the right of the walking direction (x east, z south)
    const dir = r.map((a, i) => { const b = r[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; });
    // Where the roof steps along a wall the same spot is listed twice, at two heights. That is no corner of the building.
    for (let i = 1; i <= n; i++) { const d = dir[i % n], e = dir[i - 1]; if (Math.hypot(r[(i + 1) % n][0] - r[i % n][0], r[(i + 1) % n][1] - r[i % n][1]) < 1e-3) { d[0] = e[0]; d[1] = e[1]; d[2] = 0; } }
    const turns = dir.map((d, i) => { const e = dir[(i + n - 1) % n]; return d[0] * e[0] + d[1] * e[1] < 0.995; });
    let s = turns.indexOf(true); if (s < 0) s = 0;
    // Walk the ring wall by wall: segments in one straight line count as one wall, so its windows line up.
    for (let k = 0; k < n;) {
      let m = 1; while (k + m < n && !turns[(s + k + m) % n]) m++;
      let L = 0; for (let j = 0; j < m; j++) L += dir[(s + k + j) % n][2];
      let u = 0;
      const first = (s + k) % n, [wx, wz] = dir[first], w = { ring: ringIndex, L, nx: wz * out, nz: -wx * out, start: top.length, segs: [], flip: out > 0 };
      for (let j = 0; j < m; j++) {
        const i = (s + k + j) % n, a = r[i], b = r[(i + 1) % n], [dx, dz, l] = dir[i];
        if (!l) continue;
        const nx = dz * out, nz = -dx * out;
        const v = [[a, 0, u], [b, 0, u + l], [b, b[2], u + l], [a, a[2], u]];
        for (const q of out > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
          pos.push(v[q][0][0], v[q][1], v[q][0][1]); nrm.push(nx, 0, nz); wall.push(v[q][2], L); top.push(q % 3 ? b[2] : a[2]); // the roof edge right above, so the cornice follows a gable
        }
        const seg = w.flip ? [L - u - l, L - u, b, a] : [u, u + l, a, b]; w.segs.push(seg);
        u += l;
      }
      // For facadekit.js: the wall as seen from outside, from its left end to its right end.
      const p0 = r[first], p1 = r[(first + m) % n], left = w.flip ? p1 : p0;
      w.end = top.length; w.x = left[0]; w.z = left[1]; w.rx = w.nz; w.rz = -w.nx; w.segs.sort((a, b) => a[0] - b[0]); walls.push(w);
      // "Straight" walls may bend a few degrees: measure from the line between their two ends, and note how far each bit is off it.
      if (m > 1 && m < n) {
        const [q0, q1] = w.flip ? [p1, p0] : [p0, p1], l = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]);
        if (l > 0.9 * L) { w.rx = (q1[0] - q0[0]) / l; w.rz = (q1[1] - q0[1]) / l; w.nx = -w.rz; w.nz = w.rx; }
      }
      const off = (q) => (q[0] - w.x) * w.nx + (q[1] - w.z) * w.nz;
      w.segs = w.segs.map(([u0, u1, a, b]) => [u0, u1, a[2], b[2], off(a), off(b)]); // from, to, roof edge there, distance off the line
      k += m;
    }
  });

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.addGroup(0, roofCount, 0); g.addGroup(roofCount, top.length - roofCount, 1);
  return { geometry: g, wall, top, roofCount, walls };
}
