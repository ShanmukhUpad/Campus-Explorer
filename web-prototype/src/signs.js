// The University's building signs: a dark bronze frame on two posts, a concrete strip in the lawn, and navy panels with the
// Block I, "University of Illinois", the building's name and its address. Copied from the project owner's photo of the
// Siebel Center's sign. Names, addresses and places: data/signs.json (tools/bake_signs.py).
//
// No measurements are published. In the photo the horizon crosses the sign at 86% of its height; with a camera held at about
// 1.6 m that makes it 1.85 m high, and the proportions give a width of 1.75 m. The strip shows in the 2023 aerial photo: 2.5 m.
//
// The words are drawn with Source Sans 3 (OFL): small on one sheet for all signs, and large for the few next to the camera.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crafted } from './campus.js';
import { place, RAD } from './plan/geom.js';
import DATA from '../data/signs.json';
import regular from '@fontsource/source-sans-3/files/source-sans-3-latin-400-normal.woff2';
import semibold from '@fontsource/source-sans-3/files/source-sans-3-latin-600-normal.woff2';

const W = 1.75, H = 1.85, POST = 0.085, INNER = W - 2 * POST, STRIP = [2.5, 0.07, 0.48];
const LOW = 0.75, MID = [1.5, 1.565], HIGH = 1.8; // the panels: from LOW to MID, and from MID to HIGH
const SHOW = 260, READ = 34, CLOSE = 6; // meters to the camera: frames appear, words get their own large picture; at most CLOSE of those
const NAVY = '#0b1a52', ORANGE = '#f26511', WHITE = '#f4f3ee', FONT = '"Campus Sign"';
const BLOCK_I = 'M14 14h160v48h-30q-8 0-8 8v122q0 8 8 8h30v48H14v-48h30q8 0 8-8V70q0-8-8-8H14z'; // as on the opening screen, 160 x 234 from 14, 14

/**
 * Breaks a name into one to three lines (four for the longest) that fit `width`, measured in letter heights by measure(text).
 * Lines come out about equally long, but "for", "of" and "and" start a line rather than end one, as on the real sign, and
 * an initial stays with its name.
 */
export function lines(name, width, measure) {
  const words = name.split(' '), weak = /^(for|of|and|the|in|&|to)$/i, initial = /^[A-Z]\.$/; let best = null;
  const cut = (from, left, done) => {
    if (left === 1) { done = [...done, words.slice(from).join(' ')]; const long = Math.max(...done.map(measure)); const cost = Math.max(1, long / width) * 10 + done.length * 1.2 + long / width + done.slice(0, -1).filter((l, i) => weak.test(l.split(' ').at(-1)) || initial.test(done[i + 1].split(' ')[0]) || (initial.test(l.split(' ').at(-1)) && !weak.test(done[i + 1].split(' ')[0]))).length * 1.5; if (!best || cost < best.cost) best = { cost, long, done }; return; }
    for (let i = from + 1; i <= words.length - left + 1; i++) cut(i, left - 1, [...done, words.slice(from, i).join(' ')]);
  };
  for (let n = 1; n <= Math.min(4, words.length); n++) cut(0, n, []);
  return best.done;
}

let font = null;
/** Loads the lettering once: "Campus Sign", weights 400 and 600. */
export const signFont = () => (font ??= Promise.all([[regular, '400'], [semibold, '600']].map(([bytes, weight]) => new FontFace('Campus Sign', bytes, { weight }).load())).then((fonts) => { for (const f of fonts) document.fonts.add(f); }));

/** Draws one sign's two panels into a rectangle of a canvas. */
function paint(g, x, y, w, sign) {
  const k = w / INNER, Y = (h) => y + (HIGH - h) * k, bold = (s) => { g.font = `600 ${s * k}px ${FONT}`; }, thin = (s) => { g.font = `400 ${s * k}px ${FONT}`; };
  g.fillStyle = NAVY; g.fillRect(x, y, w, (HIGH - LOW) * k); g.fillStyle = WHITE; g.textBaseline = 'alphabetic'; g.wordSpacing = `${0.012 * k}px`;
  // Block I, line, University of Illinois
  const top = HIGH - 0.045, i = (top - MID[1] - 0.047) / 234; g.save(); g.translate(x + 0.155 * k, Y(top)); g.scale(i * k, i * k); g.translate(-14, -14); const p = new Path2D(BLOCK_I); g.strokeStyle = WHITE; g.lineWidth = 11; g.lineJoin = 'round'; g.stroke(p); g.fillStyle = ORANGE; g.fill(p); g.restore();
  g.fillRect(x + 0.335 * k, Y(top + 0.004), Math.max(1, 0.007 * k), 0.128 * k);
  thin(0.108); g.textAlign = 'left'; g.fillText('University of Illinois', x + 0.425 * k, Y(MID[1] + 0.083));
  // Name and address
  g.textAlign = 'center'; let size = 0.124; bold(size); const list = lines(sign.n, INNER * 0.86 * k, (t) => g.measureText(t).width), long = Math.max(...list.map((t) => g.measureText(t).width));
  size *= Math.min(1, (INNER * 0.88 * k) / long, [1, 1, 1, 0.86, 0.72][list.length]); bold(size);
  list.forEach((t, n) => g.fillText(t, x + w / 2, Y(LOW + 0.375 - (n - (list.length - 1) / 2) * size * 1.21)));
  thin(0.086); g.fillText(sign.a, x + w / 2, Y(LOW + 0.062));
}

/** Frame and strip in one piece, standing on y = 0. The strip reaches down into the ground. */
function frame() {
  const paintOf = (g, hex) => { const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) c.toArray(a, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
  const box = (w, h, d, x, y, hex = 0x39322c) => paintOf(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, 0), hex), x = (W - POST) / 2;
  return mergeGeometries([box(POST, H, POST, -x, 0), box(POST, H, POST, x, 0), box(INNER, H - HIGH, POST, 0, HIGH), box(INNER, MID[1] - MID[0], POST, 0, MID[0]), box(INNER, 0.07, POST, 0, LOW - 0.07), paintOf(new THREE.BoxGeometry(STRIP[0], 0.3, STRIP[2]).translate(0, STRIP[1] - 0.15, 0), 0xbfbab0)]);
}
/** Front and back of the panels, set a little back between the frame's bars. */
function panels() {
  const h = HIGH - LOW, front = new THREE.PlaneGeometry(INNER, h).translate(0, LOW + h / 2, 0.016);
  return mergeGeometries([front, front.clone().rotateY(Math.PI)]);
}

export function createSigns(world) {
  const { layer, data, groundAt, renderer } = world, root = new THREE.Group(); root.name = 'signs';
  const at = new Map(data.buildings.map((b, i) => [`${b.r[0][0]},${b.r[0][1]}`, layer.ids[i]]));
  // m: where the sign stands now. A sign belongs to its building: it is moved, turned and removed with it.
  const signs = DATA.signs.map((s, i) => ({ ...s, i, building: at.get(`${s.at[0]},${s.at[1]}`), m: new THREE.Matrix4(), px: s.x, pz: s.z, py: 0, rec: null, gone: false, d: 0 })).filter((s) => s.building);

  const snow = { type: 'float', value: 0 }, UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), P = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4();
  const metal = crafted({ color: 0xffffff, vertexColors: true, roughness: 0.62 }, `diffuseColor.rgb *= 1.0 + 0.10 * (gn(vG.xz * 9.0 + vG.y * 7.0) - 0.5);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.94), uSnow * smoothstep(0.6, 0.9, abs(normalize(cross(dFdx(vG), dFdy(vG))).y)));`, { uSnow: snow });
  const frames = new THREE.InstancedMesh(frame(), metal, signs.length); frames.name = 'sign-frames'; frames.castShadow = frames.receiveShadow = true;

  // The sheet with all signs in small, each instance showing its own cell.
  const COLS = 16, CW = 128, CH = Math.round((CW * (HIGH - LOW)) / INNER), ROWS = Math.ceil(DATA.signs.length / COLS), sheet = document.createElement('canvas'); sheet.width = COLS * CW; sheet.height = ROWS * CH;
  const picture = (canvas) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; };
  const ink = sheet.getContext('2d'); ink.fillStyle = NAVY; ink.fillRect(0, 0, sheet.width, sheet.height);
  const small = new THREE.MeshStandardMaterial({ map: picture(sheet), roughness: 0.42 });
  small.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = (aCell + vec2(uv.x, 1.0 - uv.y)) / vec2(${COLS}.0, ${ROWS}.0); vMapUv.y = 1.0 - vMapUv.y;`); };
  const board = panels(), cells = new THREE.InstancedBufferAttribute(new Float32Array(signs.length * 2), 2), wide = board.clone(); wide.setAttribute('aCell', cells);
  const faces = new THREE.InstancedMesh(wide, small, signs.length); faces.name = 'sign-panels'; faces.receiveShadow = true;
  for (const m of [frames, faces]) { m.frustumCulled = false; m.count = 0; m.visible = false; root.add(m); }

  // Large pictures for the few signs you can read, made when you get there and used again elsewhere later.
  const large = Array.from({ length: CLOSE }, () => ({ mesh: null, sign: null }));
  function enlarge(slot, sign) {
    if (!slot.mesh) {
      const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round((1024 * (HIGH - LOW)) / INNER);
      slot.canvas = c; slot.mesh = new THREE.Mesh(board, new THREE.MeshStandardMaterial({ map: picture(c), roughness: 0.42 })); slot.mesh.matrixAutoUpdate = false; slot.mesh.receiveShadow = true; slot.mesh.name = 'sign-close'; root.add(slot.mesh);
    }
    if (slot.sign !== sign) { slot.sign = sign; paint(slot.canvas.getContext('2d'), 0, 0, 1024, sign); slot.mesh.material.map.needsUpdate = true; }
  }

  let ready = false, dirty = true;
  const last = new THREE.Vector3(1e9, 0, 0);
  signFont().then(() => {
    for (const s of signs) paint(ink, (s.i % COLS) * CW, Math.floor(s.i / COLS) * CH, CW, s);
    small.map.needsUpdate = true; ready = dirty = true; world.wake();
  }).catch(() => {}); // without the font the signs stay blue and empty rather than in another typeface

  const NONE = {};
  /** Puts a sign where its building is in this plan. */
  function settle(s, rec) {
    if (s.rec === rec) return;
    s.rec = rec; s.gone = !!rec.gone; dirty = true;
    const [x, z] = rec === NONE ? [s.x, s.z] : place(layer.baseOf(s.building).frame, rec, s.x, s.z);
    s.px = x; s.pz = z; s.py = groundAt(x, z); s.m.compose(P.set(x, s.py, z), Q.setFromAxisAngle(UP, (s.turn - (rec.r ?? 0)) * RAD), ONE);
  }
  const sync = () => { const on = layer.planOn; for (const s of signs) { const r = on ? layer.record(s.building) : NONE; settle(s, Object.keys(r).length ? r : NONE); } };
  for (const s of signs) settle(s, NONE);

  function update(camera) {
    const held = world.editor.held; if (held?.id) for (const s of signs) if (s.building === held.id) settle(s, held.rec); // it moves along while its building is being moved
    const c = camera.position; if (!dirty && last.distanceToSquared(c) < 2) return;
    dirty = false; last.copy(c); let near = 0, n = 0, f = 0;
    for (const s of signs) { s.d = s.gone ? Infinity : Math.hypot(c.x - s.px, c.y - s.py - 1, c.z - s.pz); s.big = false; }
    if (ready && c.y < READ + 5) { // which signs get a large picture: the nearest ones; those that have one keep it
      for (let k = 0; k < CLOSE; k++) { let best = null; for (const s of signs) if (!s.big && s.d < READ && (!best || s.d < best.d)) best = s; if (!best) break; best.big = true; near++; }
      for (const s of signs) if (s.big && !large.some((l) => l.sign === s)) enlarge(large.find((l) => !l.sign?.big), s);
    }
    for (const l of large) if (l.mesh) { l.mesh.visible = !!l.sign?.big; if (l.mesh.visible) { l.mesh.matrix.copy(l.sign.m); l.mesh.matrixWorldNeedsUpdate = true; } }
    for (const s of signs) {
      if (s.d > SHOW) continue;
      frames.setMatrixAt(f++, s.m);
      if (!s.big) { cells.setXY(n, s.i % COLS, Math.floor(s.i / COLS)); faces.setMatrixAt(n++, s.m); }
    }
    frames.count = f; faces.count = n; frames.visible = f > 0; faces.visible = n > 0;
    if (f) { frames.instanceMatrix.needsUpdate = true; faces.instanceMatrix.needsUpdate = cells.needsUpdate = true; }
  }
  return {
    root, update, sync, signs,
    setSeason(s) { snow.value = s === 3 ? 1 : 0; },
    /** Is this spot under a sign's concrete strip (or right beside it)? */
    covers: (x, z) => signs.some((s) => { if (s.gone || Math.abs(x - s.px) > 1.5 || Math.abs(z - s.pz) > 1.5) return false; const a = (s.turn - (s.rec.r ?? 0)) * RAD, dx = x - s.px, dz = z - s.pz; return Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) < STRIP[0] / 2 + 0.05 && Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) < STRIP[2] / 2 + 0.05; }),
  };
}
