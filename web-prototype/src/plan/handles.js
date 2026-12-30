// Grab handles around the selected building: a ring to turn it, an arrow on the roof for its height, and four arrows to
// stretch it. They keep the same size on screen at any zoom, and are found by distance on screen rather than by hitting
// a thin 3D shape, so a hand or a Wii Remote can catch them too.

import * as THREE from 'three';
import { RAD } from './geom.js';

const REACH = { mouse: 13, touch: 26, hand: 34, wii: 24 }; // px
const paint = (hex, opacity = 1) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide });

/** A round grip with a navy rim that keeps its size on screen. Streets use one too. */
export function knob() {
  const g = new THREE.Group(), ball = new THREE.SphereGeometry(1, 20, 14), rim = new THREE.Mesh(ball, paint(0x13294b)), face = new THREE.Mesh(ball, paint(0xffffff));
  rim.scale.setScalar(1.3); rim.renderOrder = 30; face.renderOrder = 31; g.add(rim, face);
  const v = new THREE.Vector3();
  g.userData = { face, fit(camera, dom, hot) { v.copy(g.position).applyMatrix4(camera.matrixWorldInverse); g.scale.setScalar(7 * (Math.max(1, -v.z) * 2 * Math.tan((camera.fov * RAD) / 2)) / dom.clientHeight); face.material.color.setHex(hot ? 0xff5f05 : 0xffffff); } };
  return g;
}

export function createHandles({ camera, dom }) {
  const root = new THREE.Group(); root.name = 'plan-handles'; root.visible = false;
  const NAVY = 0x13294b, ORANGE = 0xff5f05;
  const cone = new THREE.ConeGeometry(1, 2.1, 20);
  const arrow = (name) => {
    const g = new THREE.Group(), rim = new THREE.Mesh(cone, paint(NAVY)), m = new THREE.Mesh(cone, paint(0xffffff));
    rim.scale.setScalar(1.28); rim.position.y = -0.1; rim.renderOrder = 30; m.renderOrder = 31;
    g.add(rim, m); g.name = name; g.userData = { face: m }; root.add(g);
    return g;
  };
  const ring = new THREE.Mesh(new THREE.BufferGeometry(), paint(0xffffff, 0.9)); ring.renderOrder = 29;
  const ringRim = new THREE.Mesh(new THREE.BufferGeometry(), paint(NAVY, 0.85)); ringRim.renderOrder = 28;
  const turn = knob(); turn.name = 'turn';
  root.add(ringRim, ring, turn);
  const top = arrow('height'), sides = ['w+', 'w-', 'd+', 'd-'].map(arrow);
  let at = null, hot = null, ringSize = 0;

  /** at = { x, z, a (direction of the long side, degrees), w, d, h } or null to hide. */
  function place(next) {
    at = next; root.visible = !!next;
    if (!next) hot = null;
  }
  function annulus(mesh, r, w) { mesh.geometry.dispose(); mesh.geometry = new THREE.RingGeometry(r - w, r + w, 96).rotateX(-Math.PI / 2); }

  const V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  const pixel = (p) => { V.copy(p).applyMatrix4(camera.matrixWorldInverse); return (Math.max(1, -V.z) * 2 * Math.tan((camera.fov * RAD) / 2)) / dom.clientHeight; }; // meters per pixel at p
  const radius = () => Math.hypot(at.w, at.d) / 2 + 5;

  function update() {
    if (!at) return;
    camera.updateMatrixWorld();
    const c = Math.cos(at.a * RAD), s = Math.sin(at.a * RAD), mid = new THREE.Vector3(at.x, 0.6, at.z), mpp = pixel(mid), size = 8 * mpp, R = Math.max(radius(), 26 * mpp);
    if (Math.abs(ringSize - R) > R * 0.01 || Math.abs(ring.userData.w - mpp) > mpp * 0.15) { ringSize = R; ring.userData.w = mpp; annulus(ring, R, 1.3 * mpp); annulus(ringRim, R, 2.6 * mpp); }
    ring.position.copy(mid); ringRim.position.copy(mid);
    turn.position.set(at.x + (c - s) * 0.7071 * R, 0.6, at.z + (s + c) * 0.7071 * R); turn.scale.setScalar(size * 0.8);
    top.position.set(at.x, at.h + 20 * mpp, at.z); top.scale.setScalar(size);
    const out = Math.max(3, 16 * mpp);
    sides.forEach((g, i) => {
      const long = i < 2, sign = i % 2 ? -1 : 1, off = ((long ? at.w : at.d) / 2 + out) * sign;
      dir.set((long ? c : -s) * sign, 0, (long ? s : c) * sign);
      g.position.set(at.x + (long ? c : -s) * off, 1.2, at.z + (long ? s : c) * off);
      g.quaternion.setFromUnitVectors(UP, dir); g.scale.setScalar(size * 0.85);
    });
    for (const g of [turn, top, ...sides]) g.userData.face.material.color.setHex(hot === g.name ? ORANGE : 0xffffff);
    ring.material.color.setHex(hot === 'turn' ? ORANGE : 0xffffff);
  }

  const P = new THREE.Vector3();
  const toScreen = (p) => { P.copy(p).project(camera); const r = dom.getBoundingClientRect(); return [r.left + ((P.x + 1) / 2) * r.width, r.top + ((1 - P.y) / 2) * r.height, P.z]; };
  /** Which handle is under this spot on screen, if any. */
  function hit(x, y, src = 'mouse') {
    if (!at || !root.visible) return null;
    const reach = REACH[src] ?? 14; let best = null, d0 = reach;
    for (const g of [top, ...sides, turn]) { const [sx, sy, z] = toScreen(g.position), d = Math.hypot(sx - x, sy - y); if (z < 1 && d < d0) { d0 = d; best = g.name; } }
    if (best) return best;
    // The ring itself, as a line on screen.
    const q = new THREE.Vector3(); let last = null, dr = Math.min(10, reach * 0.6);
    for (let i = 0; i <= 64; i++) {
      const t = (i / 64) * Math.PI * 2; q.set(at.x + Math.cos(t) * ringSize, 0.6, at.z + Math.sin(t) * ringSize);
      const p = toScreen(q);
      if (last && p[2] < 1) { const ux = p[0] - last[0], uy = p[1] - last[1], l = ux * ux + uy * uy || 1, k = Math.max(0, Math.min(1, ((x - last[0]) * ux + (y - last[1]) * uy) / l)); dr = Math.min(dr, Math.hypot(x - last[0] - ux * k, y - last[1] - uy * k)); }
      last = p;
    }
    return dr < Math.min(10, reach * 0.6) ? 'turn' : null;
  }
  return { root, place, update, hit, setHot(n) { hot = n; }, get hot() { return hot; }, points: () => (at ? [top, ...sides, turn].map((g) => ({ name: g.name, at: toScreen(g.position) })) : []) };
}
