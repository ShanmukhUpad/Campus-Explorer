// Street names as crisp HTML labels laid over the 3D view.
//
// They are HTML, not 3D text, on purpose: the Storybook filter paints over everything drawn in 3D, which
// would smear small text. Each frame we project a few anchor points on every street to the screen, turn
// each label to follow its street, and drop labels that would overlap a more important one.

import * as THREE from 'three';

const RANK = { primary: 0, secondary: 1, tertiary: 2, residential: 3, unclassified: 3 };
const MAX_DIST = [4000, 3000, 2200, 1300]; // hide small streets sooner when zoomed out (meters to camera)
const SIZE = [14, 13, 12, 11];             // font size in px by street rank
const SPACING = 350;                       // one label per ~350 m of street

// Walk along a flat [x0, z0, x1, z1, ...] polyline: point and direction at distance d from its start.
function along(p, d) {
  for (let i = 0; i + 3 < p.length; i += 2) {
    const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], len = Math.hypot(dx, dz);
    if (d <= len || i + 4 >= p.length) {
      const t = len ? Math.min(1, d / len) : 0;
      return { x: p[i] + dx * t, z: p[i + 1] + dz * t, dx: dx / (len || 1), dz: dz / (len || 1) };
    }
    d -= len;
  }
}
const lengthOf = (p) => { let L = 0; for (let i = 0; i + 3 < p.length; i += 2) L += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); return L; };

// How far the street runs straight on each side of distance d (stops at bends over ~20 degrees, or at 120 m).
function straightSpan(p, d, L) {
  const at = along(p, d), span = [0, 0];
  [-1, 1].forEach((sign, k) => {
    for (let s = 5; s <= 120; s += 5) {
      const dd = d + sign * s;
      if (dd < 0 || dd > L) break;
      const b = along(p, dd);
      if (b.dx * at.dx + b.dz * at.dz < 0.94) break;
      span[k] = s;
    }
  });
  return span;
}

export function createStreetLabels(roads, camera, container, { groundAt, realOn } = {}) {
  // 1. Pick anchor points: along every named piece of road at least 60 m long.
  const anchors = [];
  for (const r of roads) {
    if (!r.n) continue;
    const L = lengthOf(r.p);
    if (L < 60) continue;
    const count = Math.max(1, Math.floor(L / SPACING));
    for (let i = 0; i < count; i++) {
      // Center the label on the straightest stretch around this point, so it never hangs past a bend.
      const d0 = ((i + 0.5) * L) / count;
      const [back, fwd] = straightSpan(r.p, d0, L);
      const d = d0 + (fwd - back) / 2, half = (fwd + back) / 2;
      if (half < 15) continue; // too short or curvy to carry a name
      const a = { ...along(r.p, d), p: r.p, d, half, gy: null };
      const rank = RANK[r.k] ?? 3;
      // Same street, too close to a label we already have: skip (streets come in many short pieces).
      if (anchors.some((b) => b.name === r.n && Math.hypot(b.x - a.x, b.z - a.z) < SPACING * 0.6)) continue;
      anchors.push({ ...a, name: r.n, rank });
    }
  }
  anchors.sort((a, b) => a.rank - b.rank); // important streets get first pick of screen space

  // 2. One HTML element per anchor, created once.
  for (const a of anchors) {
    const el = document.createElement('div');
    el.className = `street r${a.rank}`;
    el.textContent = a.name;
    el.style.fontSize = `${SIZE[a.rank]}px`;
    container.appendChild(el);
    a.el = el;
    a.w = a.name.length * SIZE[a.rank] * 0.58 + 8; // estimated width, so we never force a layout read
    a.h = SIZE[a.rank] + 6;
  }

  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3();
  let visible = true, probeIndex = 0;

  // In Realistic view the photo ground isn't at height 0: probe it under a few labels per frame (raycasts are
  // costly), taking turns, so every label ends up pinned to the real street surface.
  function probeGround(real) {
    if (!real || !groundAt) return;
    for (let k = 0; k < 3; k++) {
      const a = anchors[probeIndex++ % anchors.length];
      if (a.el.style.display === 'none' && a.gy !== null) continue;
      const g = groundAt(a.x, a.z);
      if (g !== null) a.gy = g;
    }
  }

  // 3. Every frame: place, rotate, fade, and resolve overlaps.
  function update() {
    if (!visible) return;
    const W = window.innerWidth, H = window.innerHeight, placed = [];
    const real = realOn ? realOn() : false;
    probeGround(real);
    for (const a of anchors) {
      const wy = real ? (a.gy ?? 0) + 0.5 : 0.4; // label height in the world; our model's roads sit at ~0.15 m
      p0.set(a.x, wy, a.z);
      const dist = p0.distanceTo(camera.position);
      p0.project(camera);
      let show = dist < MAX_DIST[a.rank] && p0.z < 1 && Math.abs(p0.x) < 1.1 && Math.abs(p0.y) < 1.1;
      let x = 0, y = 0, ang = 0;
      if (show) {
        x = (p0.x * 0.5 + 0.5) * W; y = (-p0.y * 0.5 + 0.5) * H;
        // The straight stretch of street on screen: its ends set the label's angle, and the label only shows
        // if the stretch is at least as long as the name (otherwise it would run into the houses).
        const e1 = along(a.p, a.d - a.half), e2 = along(a.p, a.d + a.half);
        p1.set(e1.x, wy, e1.z).project(camera);
        p2.set(e2.x, wy, e2.z).project(camera);
        const sx = (p2.x - p1.x) * W / 2, sy = (p2.y - p1.y) * H / 2;
        ang = Math.atan2(-sy, sx);
        if (Math.hypot(sx, sy) < a.w + 6 || p1.z > 1 || p2.z > 1) show = false;
        if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI; // never upside down
        // Screen box of the rotated label, plus a little breathing room.
        const c = Math.abs(Math.cos(ang)), s = Math.abs(Math.sin(ang));
        const bw = (a.w * c + a.h * s) / 2 + 6, bh = (a.w * s + a.h * c) / 2 + 6;
        const box = [x - bw, y - bh, x + bw, y + bh];
        show = show && !placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
        if (show) placed.push(box);
      }
      if (show) {
        a.el.style.display = '';
        a.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) rotate(${ang.toFixed(3)}rad)`;
        a.el.style.opacity = (1 - Math.max(0, dist / MAX_DIST[a.rank] - 0.7) / 0.3).toFixed(2); // fade near the limit
      } else if (a.el.style.display !== 'none') {
        a.el.style.display = 'none';
      }
    }
  }

  return {
    update,
    count: anchors.length,
    setVisible(on) { visible = on; container.hidden = !on; },
  };
}
