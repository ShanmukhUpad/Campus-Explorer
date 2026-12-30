// Flat geometry for the planning tools. Points lie on the ground: x = east, z = south, in meters.
// A ring is a flat list [x0, z0, x1, z1, ...]; a footprint is [outer ring, ...holes]. No three.js in here, so
// tools/check_plan.mjs can test it without a browser.

export const RAD = Math.PI / 180;

/** Signed area: positive when the ring runs clockwise on a map with z pointing south. */
export function signedArea(r) {
  let a = 0;
  for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; a += r[i] * r[j + 1] - r[j] * r[i + 1]; }
  return a / 2;
}
export const footprintArea = ([outer, ...holes]) => Math.abs(signedArea(outer)) - holes.reduce((s, h) => s + Math.abs(signedArea(h)), 0);

export function bounds(r) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
  return { x0, x1, z0, z1 };
}
export const boxesMeet = (a, b, gap = 0) => a.x0 < b.x1 + gap && a.x1 > b.x0 - gap && a.z0 < b.z1 + gap && a.z1 > b.z0 - gap;

export function inside(r, x, z) {
  let odd = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const zi = r[i + 1], zj = r[j + 1];
    if (zi > z !== zj > z && x < ((r[j] - r[i]) * (z - zi)) / (zj - zi) + r[i]) odd = !odd;
  }
  return odd;
}
export const insideFootprint = ([outer, ...holes], x, z) => inside(outer, x, z) && !holes.some((h) => inside(h, x, z));

/** Where segment ab crosses segment cd, as [x, z, position on ab, position on cd], or null. */
export function crossing(ax, az, bx, bz, cx, cz, dx, dz) {
  const ux = bx - ax, uz = bz - az, vx = dx - cx, vz = dz - cz, k = ux * vz - uz * vx;
  if (Math.abs(k) < 1e-9) return null;
  const s = ((cx - ax) * vz - (cz - az) * vx) / k, t = ((cx - ax) * uz - (cz - az) * ux) / k;
  return s >= 0 && s <= 1 && t >= 0 && t <= 1 ? [ax + ux * s, az + uz * s, s, t] : null;
}

/** Do two outer rings overlap? Walls that only touch (up to `slack` meters) do not count. */
export function ringsOverlap(a, b, slack = 0.3) {
  const A = shrink(a, slack), ba = bounds(A), bb = bounds(b);
  if (!boxesMeet(ba, bb)) return false;
  for (let i = 0; i < A.length; i += 2) {
    const j = (i + 2) % A.length;
    for (let k = 0; k < b.length; k += 2) { const l = (k + 2) % b.length; if (crossing(A[i], A[i + 1], A[j], A[j + 1], b[k], b[k + 1], b[l], b[l + 1])) return true; }
  }
  return inside(b, A[0], A[1]) || inside(A, b[0], b[1]);
}
/** The ring pulled a little toward its middle: good enough to forgive shared walls. */
function shrink(r, d) {
  const b = bounds(r), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, kx = Math.max(0.5, 1 - (2 * d) / Math.max(1, b.x1 - b.x0)), kz = Math.max(0.5, 1 - (2 * d) / Math.max(1, b.z1 - b.z0));
  return r.map((v, i) => (i % 2 ? cz + (v - cz) * kz : cx + (v - cx) * kx));
}

/**
 * The tightest rectangle around a ring: middle (x, z), direction of its long side in degrees (a), length (w) and depth (d).
 * One of its sides always lies along a wall, so trying every wall finds it.
 */
export function frameOf(r) {
  let best = null;
  for (let i = 0; i < r.length; i += 2) {
    const j = (i + 2) % r.length, ex = r[j] - r[i], ez = r[j + 1] - r[i + 1], l = Math.hypot(ex, ez);
    if (l < 0.5) continue;
    const c = ex / l, s = ez / l;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let k = 0; k < r.length; k += 2) { const u = r[k] * c + r[k + 1] * s, v = -r[k] * s + r[k + 1] * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const area = (u1 - u0) * (v1 - v0);
    if (best && area > best.area - 1e-6) continue;
    const u = (u0 + u1) / 2, v = (v0 + v1) / 2;
    best = { area, x: u * c - v * s, z: u * s + v * c, a: Math.atan2(s, c) / RAD, w: u1 - u0, d: v1 - v0 };
  }
  if (!best) { const b = bounds(r); best = { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, a: 0, w: b.x1 - b.x0, d: b.z1 - b.z0 }; }
  if (best.d > best.w) { [best.w, best.d] = [best.d, best.w]; best.a += 90; }
  best.a = ((((best.a + 90) % 180) + 180) % 180) - 90; // the direction of a side has no front or back
  delete best.area;
  return best;
}

/**
 * Where a changed building stands. Its record holds x, z (moved, meters), r (turned, degrees, clockwise on a map),
 * w, d (stretched along its long and short side). Turning and stretching happen around the middle of its frame.
 */
export function place(frame, rec, x, z) {
  const c = Math.cos(frame.a * RAD), s = Math.sin(frame.a * RAD), px = x - frame.x, pz = z - frame.z;
  const u = (px * c + pz * s) * (rec.w ?? 1), v = (-px * s + pz * c) * (rec.d ?? 1);
  const a = (frame.a + (rec.r ?? 0)) * RAD, c2 = Math.cos(a), s2 = Math.sin(a);
  return [frame.x + (rec.x ?? 0) + u * c2 - v * s2, frame.z + (rec.z ?? 0) + u * s2 + v * c2];
}
export const placeRing = (frame, rec, ring) => { const out = []; for (let i = 0; i < ring.length; i += 2) out.push(...place(frame, rec, ring[i], ring[i + 1])); return out; };
export const placeFootprint = (frame, rec, rings) => rings.map((r) => placeRing(frame, rec, r));

/** Nearest point on a polyline: { x, z, d distance, seg, t, a direction in degrees }. */
export function nearestOn(line, x, z) {
  let best = { d: Infinity };
  for (let i = 0; i + 3 < line.length; i += 2) {
    const ax = line[i], az = line[i + 1], ux = line[i + 2] - ax, uz = line[i + 3] - az, l2 = ux * ux + uz * uz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / l2)), qx = ax + ux * t, qz = az + uz * t, d = Math.hypot(x - qx, z - qz);
    if (d < best.d) best = { x: qx, z: qz, d, seg: i / 2, t, a: Math.atan2(uz, ux) / RAD };
  }
  return best;
}
export function lineLength(line) { let s = 0; for (let i = 0; i + 3 < line.length; i += 2) s += Math.hypot(line[i + 2] - line[i], line[i + 3] - line[i + 1]); return s; }
