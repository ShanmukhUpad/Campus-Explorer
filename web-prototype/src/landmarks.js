// Hand-modelled buildings, for the ones people know by heart. Each replaces the automatic version of the same name.
//
// Foellinger Auditorium
//   Measured (USGS lidar, 2019): block 29.5 m wide with its roof at 16.5 m, dome 36 m across with its cap at 27 m, wings.
//   From a photo of the north front: columns, doors, windows, panels, cornices, steps and lamps, scaled from the
//   block's measured width. The sides and back have no openings here because the photo doesn't show them.
//   Doors and end-bay windows stand 15 cm behind the wall: typical, not measured.

import * as THREE from 'three';
import { MAT } from './facade.js';
import { DEEP } from './facades.js';
import { RECESS } from './facadekit.js';

const C = Object.fromEntries(Object.entries({ brick: 0x8a5646, stone: 0xc9c1ad, copper: 0x74a08d, dome: 0x86a39a, tar: 0x5a5b5e, wood: 0x9b6b43, glass: 0x1c2630,
  lamp: 0xf2efe6, iron: 0x3a3f42, terracotta: 0xcdbf9f, column: 0xcfc8b6, white: 0xd6d5d0 }).map(([k, v]) => [k, new THREE.Color(v)]));
const KIND = { brick: MAT.brick, stone: MAT.limestone, copper: MAT.flat, dome: MAT.flat, tar: MAT.flat, wood: MAT.stucco, glass: MAT.glass, lamp: MAT.lamp,
  iron: MAT.stucco, column: MAT.stucco, terracotta: MAT.stucco, white: MAT.flat };

function kit() {
  const pos = [], nrm = [], wall = [], top = [], mats = [], colors = [];
  const add = (geometry, look) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry, p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i)); nrm.push(n.getX(i), n.getY(i), n.getZ(i));
      wall.push(Math.abs(n.getX(i)) > 0.7 ? p.getZ(i) : p.getX(i), 0); top.push(p.getY(i));
      mats.push(KIND[look]); colors.push(C[look].r, C[look].g, C[look].b);
    }
  };
  return {
    add,
    box: (x0, x1, y0, y1, z0, z1, look) => add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), look),
    tube: (x, z, y0, y1, r0, r1, look, sides = 16) => add(new THREE.CylinderGeometry(r1, r0, y1 - y0, sides).translate(x, (y0 + y1) / 2, z), look),
    done: () => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      geometry.addGroup(0, top.length, 1);
      return { geometry, wall, top, roofCount: 0, mats, colors };
    },
  };
}

function foellinger() {
  const k = kit(), cx = 1.6, F = 1.7, front = 135.6, inner = 138.6, back = 187.7; // F: portico floor. The front faces north (-z).
  const X = (u) => cx + u;
  const box = (u0, u1, y0, y1, z0, z1, look) => k.box(X(u0), X(u1), y0, y1, z0, z1, look);
  const both = (fn) => { fn(1); fn(-1); };
  const mirrored = (s, u0, u1, ...rest) => box(Math.min(s * u0, s * u1), Math.max(s * u0, s * u1), ...rest);
  // On the list of buildings with set-back windows (facades.js), doors and windows stand `set` meters behind the wall (typical, not measured).
  const set = DEEP.includes('Foellinger Auditorium') ? RECESS : 0, thick = set + 0.1;
  const archPath = (r, y0, spring, u = 0) => { const p = new THREE.Path(); p.moveTo(u - r, y0); p.lineTo(u - r, spring); p.absarc(u, spring, r, Math.PI, 0, true); p.lineTo(u + r, y0); p.closePath(); return p; };
  /** A block whose north face (z0) has openings in it: a slab as thick as they are deep, and the rest of the block behind it. */
  const pierced = (u0, u1, y0, y1, z0, z1, look, holes) => {
    if (!set) return box(u0, u1, y0, y1, z0, z1, look);
    const s = new THREE.Shape([[u0, y0], [u1, y0], [u1, y1], [u0, y1]].map(([u, y]) => new THREE.Vector2(u, y))); s.holes = holes;
    k.add(new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 14 }).translate(cx, 0, z0), look); box(u0, u1, y0, y1, z0 + thick, z1, look);
  };
  const hole = (a, b, y0, y1) => new THREE.Path([[a, y0], [a, y1], [b, y1], [b, y0]].map(([u, y]) => new THREE.Vector2(u, y)));

  // Main block, end bays, portico floor.
  const DOORS = [-5.95, 0, 5.95], PANES = [[8.75, 10.75], [2.4, 4.85]];
  pierced(-14.75, 14.75, 0, 16.3, inner, back, 'brick', DOORS.map((u) => archPath(1.54, F - 0.05, 5.0, u)));
  both((s) => pierced(Math.min(s * 8.95, s * 14.75), Math.max(s * 8.95, s * 14.75), 0, 11.05, front, inner, 'brick', PANES.map(([y0, y1]) => hole(Math.min(s * 11.05, s * 12.95), Math.max(s * 11.05, s * 12.95), y0 - 0.12, y1 + 0.12))));
  box(-8.95, 8.95, 0, F, front, inner, 'stone');
  box(-14.9, 14.9, 0, F - 0.1, inner - 0.05, back + 0.12, 'stone');
  both((s) => mirrored(s, 8.95, 14.9, 0, F - 0.1, front - 0.12, inner, 'stone'));
  // Entablature, main cornice, brick attic, copper cornice, flat roof.
  box(-14.95, 14.95, 11.05, 12.65, front - 0.2, back + 0.2, 'stone');
  box(-15.25, 15.25, 12.65, 13.45, front - 0.5, back + 0.5, 'stone');
  box(-15.75, 15.75, 13.45, 14.15, front - 1.0, back + 0.9, 'stone');
  box(-14.65, 14.65, 14.15, 16.05, front + 0.1, back, 'brick');
  box(-15.2, 15.2, 16.05, 16.55, front - 0.45, back + 0.45, 'copper');
  box(-14.5, 14.5, 16.55, 16.62, front + 0.4, back - 0.3, 'tar');
  for (let u = -14.7; u < 14.8; u += 0.75) box(u - 0.17, u + 0.17, 13.08, 13.45, front - 0.85, front - 0.5, 'stone'); // dentils
  // Copper crest ornaments, large and small, and the limestone panels of the attic.
  for (const [u, h] of [[-14.5, 1.3], [-12.2, 0.6], [-10, 1.3], [-6, 0.6], [-3, 1.2], [0, 0.6], [3, 1.2], [6, 0.6], [10, 1.3], [12.2, 0.6], [14.5, 1.3]]) {
    k.add(new THREE.ConeGeometry(h * 0.5, h, 5).scale(1, 1, 0.45).translate(X(u), 16.55 + h / 2, front - 0.1), 'copper');
    if (h > 1) k.add(new THREE.SphereGeometry(0.28, 8, 6).translate(X(u), 16.55 + h * 0.75, front - 0.1), 'copper');
  }
  for (const [a, b] of [[-12.9, -10.9], [-7.3, -4.4], [-1.4, 1.4], [4.4, 7.3], [10.9, 12.9]]) box(a, b, 14.6, 15.25, front, front + 0.2, 'terracotta');
  for (const u of [-2.95, 2.95]) k.add(new THREE.CylinderGeometry(0.28, 0.28, 0.12, 16).rotateX(Math.PI / 2).translate(X(u), 14.92, front + 0.08), 'terracotta');

  // Six Ionic columns: a single one at each end, two pairs between the doors.
  for (const u of [-8.35, -3.72, -2.28, 2.28, 3.72, 8.35]) {
    const z = front + 0.75;
    k.box(X(u) - 0.72, X(u) + 0.72, F, F + 0.28, z - 0.72, z + 0.72, 'column');
    k.tube(X(u), z, F + 0.28, F + 0.55, 0.68, 0.62, 'column', 20);
    k.tube(X(u), z, F + 0.55, 10.45, 0.57, 0.49, 'column', 20);
    both((s) => k.add(new THREE.CylinderGeometry(0.27, 0.27, 1.15, 12).rotateX(Math.PI / 2).translate(X(u) + s * 0.52, 10.58, z), 'column')); // volutes
    k.box(X(u) - 0.72, X(u) + 0.72, 10.72, 11.05, z - 0.66, z + 0.66, 'column');
  }
  // Three arched doorways with a stone panel above each.
  const arch = (u, r, y0, spring, z, look) => {
    const s = new THREE.Shape(); s.moveTo(-r, y0); s.lineTo(-r, spring); s.absarc(0, spring, r, Math.PI, 0, true); s.lineTo(r, y0);
    k.add(new THREE.ShapeGeometry(s, 14).rotateY(Math.PI).translate(X(u), 0, z), look);
  };
  for (const u of DOORS) {
    const z = set ? inner + set + 0.08 : inner; // what the door's parts are placed from
    if (set) { // the stone arch lines the opening
      const s = new THREE.Shape(archPath(1.72, F, 5.0).getPoints(14).reverse()); s.holes = [archPath(1.5, F + 0.001, 5.0)];
      k.add(new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 14 }).translate(X(u), 0, inner - 0.04), 'stone'); box(u - 1.54, u + 1.54, F - 0.05, F + 0.004, inner - 0.04, inner + thick, 'stone');
    } else arch(u, 1.72, F, 5.0, inner - 0.04, 'stone');
    arch(u, set ? 1.53 : 1.5, F, 5.0, z - 0.08, 'wood'); arch(u, 1.34, 5.15, 5.15, z - 0.12, 'glass');
    for (const a of [-0.62, 0, 0.62]) box(u + a - 0.05, u + a + 0.05, 5.1, 5.1 + Math.sqrt(1.34 ** 2 - a * a), z - 0.17, z - 0.1, 'wood');
    for (const a of [-0.97, 0, 0.97]) box(u + a - 0.34, u + a + 0.34, F + 0.35, 4.6, z - 0.14, z - 0.05, 'glass');
    box(u - 0.28, u + 0.28, 6.45, 7.1, inner - 0.3, inner, 'stone');                      // keystone
    box(u - 1.5, u + 1.5, 7.95, 9.95, inner - 0.12, inner, 'stone'); box(u - 1.2, u + 1.2, 8.25, 9.65, inner - 0.17, inner, 'terracotta');
    k.add(new THREE.TorusGeometry(0.52, 0.08, 6, 20).translate(X(u), 8.95, inner - 0.18), 'stone');
  }
  for (const [a, b] of [[-7.75, -4.35], [-1.7, 1.7], [4.35, 7.75]]) box(a, b, 7.08, 7.34, inner - 0.14, inner, 'stone');
  // End bays: one window above, one below, with stone sills and small panels.
  const pane = (s, y0, y1) => {
    const z = set ? front + set + 0.08 : front;
    mirrored(s, 11.05, 12.95, y0 - 0.12, y1 + 0.12, z - 0.05, z + 0.1, 'wood'); mirrored(s, 11.2, 12.8, y0, y1, z - 0.08, z + 0.1, 'glass');
    mirrored(s, 11.2, 12.8, (y0 + y1) / 2 - 0.05, (y0 + y1) / 2 + 0.05, z - 0.12, z, 'wood'); mirrored(s, 10.85, 13.15, y0 - 0.4, y0 - 0.14, front - 0.16, front, 'stone');
  };
  both((s) => {
    for (const p of PANES) pane(s, ...p);
    mirrored(s, 10.4, 13.6, 7.55, 7.85, front - 0.12, front, 'stone'); mirrored(s, 11.1, 12.9, 6.35, 6.95, front - 0.08, front, 'terracotta'); mirrored(s, 11.7, 12.3, 5.15, 5.85, front - 0.14, front, 'stone');
    // Low wings beside the front: half-octagons with a stone cornice, a pale hipped roof and one stone panel each.
    const P = [[14.7, 136.9], [18.6, 136.9], [21.3, 139.7], [21.3, 145.2], [18.6, 148], [14.7, 148]].map(([u, z]) => new THREE.Vector2(X(s * u), z));
    const wing = (y0, y1, grow, look) => {
      const c = new THREE.Vector2(X(s * 15.5), 142.45), sh = new THREE.Shape(P.map((p) => p.clone().sub(c).multiplyScalar(grow).add(c)).map((p) => new THREE.Vector2(p.x, -p.y)));
      k.add(new THREE.ExtrudeGeometry(sh, { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0, 0), look);
    };
    wing(0, F - 0.1, 1.02, 'stone'); wing(F - 0.1, 11.4, 1, 'brick'); wing(11.4, 12.6, 1.02, 'stone'); wing(12.6, 13.3, 1.09, 'stone'); wing(13.3, 13.8, 0.96, 'white'); wing(13.8, 14.3, 0.6, 'white');
    mirrored(s, 15.5, 18.1, 7.6, 9.6, 136.75, 137, 'stone'); mirrored(s, 16.0, 17.6, 5.85, 6.35, 136.78, 137, 'terracotta'); mirrored(s, 15, 18.5, 6.95, 7.2, 136.72, 137, 'stone');
    // Stone blocks beside the steps, each with a five-globe lamp.
    mirrored(s, 9.6, 14.2, 0, 1.9, 131.6, front, 'stone'); mirrored(s, 12, 14.2, 0, 1.2, 130.2, 131.6, 'stone');
    const lx = X(s * 13), lz = 132.6; k.tube(lx, lz, 1.9, 2.3, 0.35, 0.25, 'iron', 8); k.tube(lx, lz, 2.3, 5.3, 0.1, 0.07, 'iron', 8);
    for (const [a, b, c] of [[0, 5.75, 0], [0.55, 5.2, 0], [-0.55, 5.2, 0], [0, 5.2, 0.55], [0, 5.2, -0.55]]) k.add(new THREE.SphereGeometry(0.27, 12, 8).translate(lx + a, b, lz + c), 'lamp');
  });
  for (let i = 0; i < 11; i++) box(-9.6, 9.6, 0, F * (1 - i / 11), front - 0.44 * (i + 1), front - 0.44 * i, 'stone'); // steps
  both((s) => { // handrails: a sloping bar on thin posts
    const z0 = front - 4.6, z1 = front - 0.3, len = Math.hypot(z1 - z0, F);
    for (const h of [0.5, 0.95]) k.add(new THREE.BoxGeometry(0.05, 0.05, len).rotateX(-Math.atan2(F, z1 - z0)).translate(X(s * 3), F / 2 + h, (z0 + z1) / 2), 'iron');
    for (let i = 0; i <= 4; i++) { const t = i / 4, z = z0 + (z1 - z0) * t; box(s * 3 - 0.025, s * 3 + 0.025, F * t - 0.1, F * t + 0.95, z - 0.025, z + 0.025, 'iron'); }
  });

  // Round auditorium and its dome, turned on a lathe from the scan's cross-section.
  const turn = (profile, look, seg = 72) => k.add(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg).translate(cx, 0, 162), look);
  turn([[17.55, 0], [17.55, F - 0.1], [17.4, F - 0.1]], 'stone'); turn([[17.4, F - 0.1], [17.4, 13.2]], 'brick');
  turn([[17.4, 13.2], [17.7, 13.2], [17.7, 14.6], [18.1, 15.2], [18.1, 15.9], [17.4, 16.0]], 'stone');
  turn([[17.4, 15.9], [18.2, 16.0], [18.2, 16.6], [17.8, 16.9], [14.7, 19.4], [14.6, 20.0], [13.6, 20.1]], 'dome');
  const shell = [[13.6, 20.1], [13.2, 20.5], [12.2, 21.5], [11, 22.5], [9.6, 23.5], [8, 24.4], [6.2, 25.2]];
  turn(shell, 'dome');
  turn([[6.0, 25.1], [6.0, 26.3], [6.35, 26.4], [6.35, 26.75], [4, 27.2], [1.5, 27.5], [0.25, 27.6], [0.2, 28.4], [0, 28.5]], 'dome');
  for (const line of [shell, [[17.8, 16.9], [14.7, 19.4]]]) for (let i = 0; i < 36; i++) for (let j = 1; j < line.length; j++) { // standing seams of the copper
    const [r0, y0] = line[j - 1], [r1, y1] = line[j], l = Math.hypot(r1 - r0, y1 - y0);
    k.add(new THREE.BoxGeometry(0.14, 0.2, l + 0.05).rotateX(Math.atan2(y1 - y0, r0 - r1)).translate(0, (y0 + y1) / 2, (r0 + r1) / 2).rotateY((i / 36) * Math.PI * 2).translate(cx, 0, 162), 'dome');
  }
  return k.done();
}

/** name -> function returning { geometry, wall, top, roofCount, mats, colors } (like buildingGeometry, plus own colours). */
export const LANDMARKS = { 'Foellinger Auditorium': foellinger };
