// Tests hand gestures and the Wii Remote driver without a camera or a remote: node tools/check_input.mjs
// A made-up hand (21 joints in 3D) points, pinches and moves in front of a made-up camera, with the shake a real tracker has. The same
// frames go through our rules and through those of the urban-ar-gis project. This compares rules, not people: real hands still decide.
import { createGestures, readHand } from '../src/input/gestures.js';
import { createFingerAim, createSetup, DOTS } from '../src/input/fingeraim.js';

let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(6.2832 * rnd());
/** Joints in meters, palm toward the camera, fingers up. c = [index, middle, ring, little] curl 0..1, pinch 0..1. */
function hand({ curl = [0, 0, 0, 0], pinch = 0, side = 1, yaw = 0 }) {
  const P = Array(21), add = (i, x, y, z) => { P[i] = { x: x * side, y: -y, z }; };
  add(0, 0, 0, 0);
  const knuckle = [[0.028, 0.088], [0.006, 0.092], [-0.014, 0.086], [-0.032, 0.076]], len = [[0.042, 0.025, 0.02], [0.046, 0.029, 0.021], [0.042, 0.027, 0.02], [0.033, 0.02, 0.018]];
  knuckle.forEach(([x, y], f) => {
    let a = 0, py = y, pz = 0; const c = curl[f] + (f === 0 ? pinch * 0.42 * (1 - curl[0]) : 0); add(5 + f * 4, x, y, 0);
    for (let j = 0; j < 3; j++) { a += c * [1.35, 1.65, 1.0][j]; py += Math.cos(a) * len[f][j]; pz -= Math.sin(a) * len[f][j]; add(6 + f * 4 + j, x, py, pz); }
  });
  add(1, 0.022, 0.022, -0.008); add(2, 0.042, 0.045, -0.014);
  const open = { x: 0.082, y: 0.092, z: -0.02 }, tip = { x: P[8].x * side, y: -P[8].y, z: P[8].z }, k = pinch, t = { x: open.x + (tip.x + 0.006 - open.x) * k, y: open.y + (tip.y - 0.008 - open.y) * k, z: open.z + (tip.z - open.z) * k };
  add(4, t.x, t.y, t.z); add(3, (t.x + 0.042) / 2 + 0.006, (t.y + 0.045) / 2, (t.z - 0.014) / 2);
  const c = Math.cos(yaw), s = Math.sin(yaw); return P.map((p) => ({ x: p.x * c + p.z * s, y: p.y, z: -p.x * s + p.z * c }));
}
/** What the tracker reports for a hand at (X, Y, Z) meters from a webcam (60 degree lens, 16:9), with shake. */
function shoot(joints, X, Y, Z, { shake = 0.0011, side = 'Right' } = {}) {
  const f = 0.5 / Math.tan((60 * Math.PI) / 360), aspect = 16 / 9;
  const lm = joints.map((p) => ({ x: 0.5 + ((-(X) + p.x * -1) * f) / (Z + p.z) + gauss() * shake, y: 0.5 + (((Y + p.y) * f) / (Z + p.z)) * aspect + gauss() * shake * aspect, z: (p.z * f) / Z + gauss() * shake * 2 }));
  return { lm, side, world: joints.map((p) => ({ x: -p.x + gauss() * 0.0012, y: p.y + gauss() * 0.0012, z: p.z + gauss() * 0.0025 })) };
}
/** The rules of urban-ar-gis (src/hand_tracker.py), in JavaScript: fixed smoothing, limits in picture units, fingertip as pointer. */
function oldRules() {
  let s = null, prev = false;
  return (h) => {
    const l = h.lm.map((p) => ({ ...p, x: 1 - p.x })), D = (a, b) => Math.hypot(l[a].x - l[b].x, l[a].y - l[b].y, l[a].z - l[b].z), palm = Math.max(1e-3, Math.hypot(l[5].x - l[17].x, l[5].y - l[17].y));
    let cx = l[0].x - l[9].x, cy = l[0].y - l[9].y; const n = Math.hypot(cx, cy) || 1e-6; cx /= n; cy /= n;
    const curl = [[5, 8], [9, 12], [13, 16], [17, 20]].map(([m, t]) => (l[t].x - l[m].x) * cx + (l[t].y - l[m].y) * cy).reduce((a, b) => a + b) / 4, fist = Math.max(0, Math.min(1, (curl - 0.01) / 0.1));
    const pointing = l[8].y < l[5].y - 0.08 && [[9, 12], [13, 16], [17, 20]].every(([m, t]) => l[t].y > l[m].y + 0.02), grab = !pointing && (D(4, 8) < 0.2 * palm || fist > 0.55);
    const raw = pointing ? [l[8].x, l[8].y] : [5, 9, 13, 17].reduce((a, i) => [a[0] + l[i].x / 4, a[1] + l[i].y / 4], [0, 0]);
    s = s && !(pointing && !prev) ? [s[0] * 0.25 + raw[0] * 0.75, s[1] * 0.25 + raw[1] * 0.75] : raw; prev = pointing;
    return { x: s[0], y: s[1], down: grab, pointing };
  };
}
let bad = 0; const ok = (t, what) => { if (!t) { bad++; console.log('!', what); } };
const DT = 1 / 30, SCREEN = [1920, 1080], POINT = [0, 1, 1, 1];

// ---- 1. Holding still, then pinching 40 times, from three distances ----
const rows = [];
for (const REST of [POINT, [0, 0, 0, 0]]) for (const Z of [0.45, 0.8, 1.3]) {
  const r = { Z, from: REST === POINT ? 'pointing' : 'open hand', ours: { shake: [], jump: [], hit: 0, extra: 0 }, old: { shake: [], jump: [], hit: 0, extra: 0 } };
  for (const who of ['ours', 'old']) {
    seed = 11; const g = who === 'ours' ? createGestures() : oldRules(); let t = 0; const R = r[who];
    const feed = (pose, x = -0.03, y = 0.25) => { t += DT; const h = shoot(hand(pose), x, y, Z); return who === 'ours' ? g.update(t, [h]) : g(h); };
    for (let i = 0; i < 20; i++) feed({ curl: REST });
    for (let k = 0; k < 40; k++) {
      let prev = null, mean = [0, 0], N = 24, before; const pts = [];
      for (let i = 0; i < 12; i++) if (feed({ curl: REST }).down) R.extra++; // let go of the last pinch
      for (let i = 0; i < N; i++) { const o = feed({ curl: REST }); if (o.down) R.extra++; R.seen = o.x > 0.1 && o.x < 0.9 && o.y > 0.1 && o.y < 0.9; pts.push([o.x * SCREEN[0], o.y * SCREEN[1]]); }
      for (const p of pts) { mean[0] += p[0] / N; mean[1] += p[1] / N; } R.shake.push(Math.sqrt(pts.reduce((s, p) => s + (p[0] - mean[0]) ** 2 + (p[1] - mean[1]) ** 2, 0) / N)); before = mean;
      let downs = 0, at = null;
      for (let i = 0; i < 22; i++) { const o = feed({ curl: REST, pinch: Math.min(1, i / 5) }); if (o.down && !prev) { downs++; at ??= [o.x * SCREEN[0], o.y * SCREEN[1]]; } prev = o.down; }
      if (downs === 1) R.hit++; else if (downs > 1) R.extra += downs - 1; if (at) R.jump.push(Math.hypot(at[0] - before[0], at[1] - before[1]));
      for (let i = 0; i < 10; i++) feed({ curl: REST, pinch: Math.max(0, 1 - i / 5) });
    }
  }
  rows.push(r);
}
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
console.log('40 pinches                        ours                                                   urban-ar-gis rules');
for (const r of rows) { const f = (R) => `shake ${avg(R.shake).toFixed(1).padStart(5)} px, press ${avg(R.jump).toFixed(0).padStart(4)} px off, ${String(R.hit).padStart(2)} clean, ${R.extra} false`; console.log(`  ${r.from.padEnd(10)} ${r.Z.toFixed(2)} m   ${f(r.ours).padEnd(56)} ${f(r.old)}`); ok(r.ours.hit >= 39 && r.ours.extra === 0, `pinching at ${r.Z} m, ${r.from}`); ok(avg(r.ours.shake) < (r.Z > 1 ? 14 : 4) && r.ours.seen, `pointer shakes at ${r.Z} m`); ok(avg(r.ours.jump) < (r.Z > 1 ? 18 : 14), `presses land beside the target at ${r.Z} m`); }

// ---- 2. Moving, dragging, the other gestures ----
const run = (frames, step) => { const g = createGestures(); let t = 0; const out = []; for (let i = 0; i < frames; i++) { t += DT; out.push(g.update(t, step(i, i / frames))); } return out; };
{ const o = run(60, (i) => [shoot(hand({ curl: POINT }), -0.05 + Math.min(1, i / 30) * 0.06, 0, 0.7)]); ok(o.at(-1).x > o[5].x + 0.2, `moving the hand right moves the pointer ${(o.at(-1).x - o[5].x).toFixed(2)}`); }
{ const o = run(90, (i) => [shoot(hand({ curl: POINT, pinch: i > 20 ? Math.min(1, (i - 20) / 5) : 0 }), -0.05 + (i > 40 ? Math.min(1, (i - 40) / 25) * 0.06 : 0), 0, 0.7)]); ok(o.filter((f) => f.press).length === 1 && !o.some((f) => f.release) && o.at(-1).x > o[45].x + 0.15, 'a pinch does not hold while dragging'); }
{ const o = run(60, (i) => [shoot(hand({ curl: i > 20 ? [1, 1, 1, 1] : [0, 0, 0, 0] }), 0, 0, 0.7)]); ok(o.filter((f) => f.press).length === 1 && o.at(-1).down, 'a fist does not grab'); }
{ const o = run(60, (i, k) => [shoot(hand({}), k * 0.15, 0, 0.7)]), s = o.reduce((a, f) => a + (f.pan?.[0] ?? 0), 0); ok(s > 0.2 && !o.some((f) => f.press) && o.every((f) => f.zoom === 1), `an open hand does not just pan (${s.toFixed(2)})`); }
const pair = (a, b, da, db = da, o = {}) => { const L = shoot(hand({ ...a, side: -1 }), da[0], da[1], 0.8, { side: 'Left' }), R = shoot(hand(b), db[0], db[1], 0.8); return o.swap ? [R, L] : [L, R]; };
const product = (o) => o.reduce((a, f) => a * f.zoom, 1);
{ const o = run(80, (i, k) => pair({ curl: Array(4).fill(Math.min(1, Math.max(0, (i - 25) / 30)) * 0.95) }, { curl: POINT }, [-0.15, 0], [0.15, 0], { swap: i % 2 })); ok(product(o) > 2.5 && !o.some((f) => f.press), `closing the other hand does not zoom in (${product(o).toFixed(2)})`); }
{ const o = run(80, (i, k) => pair({}, {}, [-0.08 - k * 0.1, 0], [0.08 + k * 0.1, 0], { swap: i % 3 === 0 })); ok(product(o) > 1.6, `hands apart do not zoom in (${product(o).toFixed(2)})`); }
{ const o = run(80, (i, k) => pair({}, {}, [-0.2 + k * 0.15, 0], [0.05 + k * 0.15, 0])), s = o.reduce((a, f) => a + f.orbit, 0); ok(s > 0.08 && Math.abs(Math.log(product(o))) < 0.15, `sweeping both hands does not turn the view (${s.toFixed(2)}, zoom ${product(o).toFixed(2)})`); }
{ const G = { curl: [1, 1, 1, 1] }, o = run(90, (i) => { const a = Math.max(0, (i - 40) / 50) * 0.6; return pair(G, G, [-0.12 * Math.cos(a), -0.12 * Math.sin(a)], [0.12 * Math.cos(a), 0.12 * Math.sin(a)]); }); ok(Math.abs(Math.abs(o.at(-1).twist) - 34) < 9 && o.at(-1).mode === 'both-grip', `twisting with both hands gives ${o.at(-1).twist.toFixed(0)} degrees, wanted 34`); }
{ const o = run(70, (i) => (i > 30 && i < 36 ? [] : [shoot(hand({ curl: POINT, pinch: i > 12 ? 1 : 0 }), 0, 0, 0.7)])); ok(!o.some((f) => f.release), 'losing the hand for a moment drops the building'); }
{ const o = run(70, (i) => (i > 30 ? [] : [shoot(hand({ curl: POINT, pinch: i > 12 ? 1 : 0 }), 0, 0, 0.7)])); ok(o.filter((f) => f.release).length === 1, 'a hand that leaves does not let go'); }
{ const o = run(80, (i, k) => [shoot(hand({ curl: POINT }), -0.03 + Math.min(1, k * 2) * 0.084, 0.25, 0.7)]); ok(o.at(-1).push?.[0] > 0.1 && o.at(-1).x === 1, 'pointing past the edge does not push the view'); }
{ const o = run(60, (i) => [shoot(hand({ curl: POINT }), 0.0, i > 20 ? -0.22 : 0, 0.7)]); ok(!o.some((f) => f.push && Math.abs(f.push[1]) > 1), 'the push is too strong'); }

// ---- 2b. The pointer under the fingertip ----
// A made-up person in front of a made-up laptop: everything the app has to guess (lens, tilt, screen size, hand size, eyes) differs from its guess.
// The person covers a spot with the fingertip, seen from one eye, and the pointer should be there. The head and the distance of the hand wander.
const add = (a, b, k = 1) => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
function person({ lens = 0.62, tilt = 0.09, wide = 0.302, px = 1536, size = 1.08, eye = 1, aspect = 4 / 3, cam = [0, -0.007], face = true, late = 0 }) {
  const dot = wide / px, SCR = { w: px, h: 780, cx: px / 2, cy: -120 }, ca = Math.cos(tilt), sa = Math.sin(tilt);
  const world = (x, y) => ({ x: (x - SCR.cx) * dot, y: (y - SCR.cy) * dot, z: 0 });
  const see = (p) => { const x = p.x - cam[0], y0 = p.y - cam[1], y = y0 * ca - p.z * sa, z = p.z * ca + y0 * sa; return { x: 0.5 - (x * lens) / z, y: 0.5 + ((y * lens) / z) * aspect, d: z }; };
  /** Hand shapes leaning towards the screen by `lean` (0 upright, 1.5 pointing straight into it). */
  function look(x, y, { head = [0, 0.05, 0.62], away = 0.27, lean = 0.9, pose = { curl: [0, 1, 1, 1] }, seen = true, tremor = 0 } = {}) {
    const E = { x: head[0] + (eye * 0.0315), y: head[1], z: head[2] }, S = world(x, y), k = away / E.z, tip = add(S, add(E, S, -1), k); tip.x += gauss() * tremor; tip.y += gauss() * tremor;
    const J = hand(pose).map((p) => { const c = Math.cos(lean), s = Math.sin(lean); return { x: -p.x * size, y: (p.y * c - p.z * s) * size, z: (p.z * c + p.y * s) * size }; }); // x: the picture is seen from the front
    const straight = hand({ curl: [0, 1, 1, 1] })[8], c = Math.cos(lean), s = Math.sin(lean), T = { x: -straight.x * size, y: (straight.y * c - straight.z * s) * size, z: (straight.z * c + straight.y * s) * size };
    const at = J.map((p) => add(p, add(tip, T, -1))), lm = at.map((p) => { const q = see(p); return { x: q.x + gauss() * 0.001, y: q.y + gauss() * 0.001 * aspect, z: 0 }; });
    const real = at.map((p) => { const x = p.x, y = p.y * ca - p.z * sa, z = p.z * ca + p.y * sa; return { x: -x, y, z }; }), mid = real.reduce((a, p) => add(a, p, 1 / 21), { x: 0, y: 0, z: 0 });
    const eyes = face && seen ? [1, -1].map((e) => { const q = see({ x: head[0] + e * 0.0315, y: head[1], z: head[2] }); return { x: q.x + gauss() * 0.0015, y: q.y + gauss() * 0.0015 * aspect }; }) : null;
    return { eyes, hands: [{ side: 'Right', lm, world: real.map((p) => { const q = add(p, mid, -1); return { x: q.x / size + gauss() * 0.0012, y: q.y / size + gauss() * 0.0012, z: q.z / size + gauss() * 0.0025 }; }) }] };
  }
  return { SCR, look, aspect };
}
const wander = (i) => [0.03 * Math.sin(i / 37), 0.05 + 0.015 * Math.sin(i / 23), 0.62 + 0.03 * Math.sin(i / 51)];
function trial(o, { setup = true, move = 1 } = {}) {
  seed = 7; const p = person(o), aim = createFingerAim(); Object.assign(aim.screen, p.SCR); const g = createGestures(aim); let t = 0, n = 0;
  const step = (x, y, more = {}) => { t += DT; n++; const f = p.look(x, y, { head: wander(n * move), tremor: 0.0006, ...more, seen: n % 2 === 0 }); return g.update(t, f.hands, p.aspect, f.eyes); };
  let fitOff = null, frames = 0; const reachOut = DOTS.map(() => 0.27 + 0.02 * gauss()); // nobody holds the hand equally far out every time
  if (setup) {
    const s = createSetup(aim); let st = { step: 0, kind: 'dot' }, was = -1, wait = 0;
    for (; st.kind !== 'done' && frames < 1500; frames++) {
      if (st.kind === 'dot') { const [x, y] = DOTS[st.step]; if (st.step !== was) { was = st.step; wait = 12; } const from = DOTS[Math.max(0, st.step - 1)], k = Math.min(1, Math.max(0, 1 - (wait -= 1) / 12)); step((from[0] + (x - from[0]) * k) * p.SCR.w, (from[1] + (y - from[1]) * k) * p.SCR.h, { away: reachOut[st.step] }); }
      else step(p.SCR.w / 2, p.SCR.h / 2, { pose: { curl: [0, 1, 1, 1], pinch: Math.max(0, Math.sin(frames / 8)) } });
      const tr = g.tracks[0]; st = s.feed(t, tr?.m ?? null, tr?.now);
    }
    ok(s.samples.length === DOTS.length && st.kind === 'done', `the setup stops after ${s.samples.length} dots`); fitOff = aim.learn(s.samples).off; Object.assign(g.cfg, s.limits());
  }
  const off = [], press = []; let falseGrip = 0, doubt = 0, all = 0;
  for (let k = 0; k < 30; k++) {
    const x = p.SCR.w * (0.06 + 0.88 * rnd()), y = p.SCR.h * (0.08 + 0.84 * rnd()), more = { away: 0.2 + 0.12 * rnd(), lean: 0.4 + 0.9 * rnd() }; let q;
    for (let i = 0; i < 26; i++) { q = step(x, y, more); if (i > 14) { off.push(Math.hypot(q.x * p.SCR.w - x, q.y * p.SCR.h - y)); all++; if (q.down) falseGrip++; if (q.mode !== 'point') doubt++; } }
    let hit = null; for (let i = 0; i < 14; i++) { q = step(x, y, { ...more, pose: { curl: [0, 1, 1, 1], pinch: Math.min(1, i / 5) } }); if (q.press) hit = Math.hypot(q.x * p.SCR.w - x, q.y * p.SCR.h - y); } if (hit !== null) press.push(hit);
    for (let i = 0; i < 12; i++) step(x, y, { ...more, pose: { curl: [0, 1, 1, 1], pinch: Math.max(0, 1 - i / 5) } });
  }
  const m = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], p90 = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length * 0.9)];
  return { off: m(off), p90: p90(off), press: m(press), hits: press.length, falseGrip, doubt: doubt / all, fitOff, sec: frames * DT, g, step, p };
}
console.log('Pointer against fingertip (page 1536 px wide, 0.2 mm per px; the head moves 3 cm either way)');
const people = { 'this laptop': {}, 'wide lens, other eye': { lens: 0.5, eye: -1, size: 0.92 }, 'camera tilted, big screen': { lens: 0.78, tilt: 0.25, wide: 0.53, px: 1920, cam: [0.02, -0.03] }, 'face not found': { face: false } };
for (const [name, o] of Object.entries(people)) {
  const a = trial(o), b = trial(o, { setup: false }); const f = (r) => `${r.off.toFixed(0).padStart(4)} px usual, ${r.p90.toFixed(0).padStart(4)} px at worst (9 in 10), presses ${r.press?.toFixed(0)} px off, ${r.hits}/30 pinches, ${r.falseGrip} false, not pointing ${(100 * r.doubt).toFixed(1)}%`;
  console.log(`  ${name.padEnd(26)} set up (${a.sec.toFixed(0)} s, says ${a.fitOff.toFixed(0)} px): ${f(a)}\n  ${''.padEnd(26)} not set up:              ${f(b)}`);
  if (name !== 'face not found') ok(a.off < 25 && a.p90 < 60, `the pointer is ${a.off.toFixed(0)} px off the fingertip (${name})`); ok(a.hits >= 29 && !a.falseGrip && a.doubt < 0.01, `pinching or pointing is misread (${name})`);
}
{ // Following a moving finger, and carrying something
  const r = trial({}), { step, p } = r, lag = []; for (let i = 0; i < 20; i++) step(300, 400); for (let i = 0; i < 45; i++) { const x = 300 + i * 18, q = step(x, 400); if (i > 8) lag.push(Math.abs(q.x * p.SCR.w - x)); } console.log(`  a finger that crosses the screen in 2.5 s is ${avg(lag).toFixed(0)} px ahead of the pointer`); ok(avg(lag) < 45, `the pointer lags ${avg(lag).toFixed(0)} px`);
  for (let i = 0; i < 20; i++) step(400, 300); let q; for (let i = 0; i < 12; i++) q = step(400, 300, { pose: { curl: [0, 1, 1, 1], pinch: Math.min(1, i / 5) } }); const x0 = q.x * p.SCR.w; for (let i = 0; i < 40; i++) q = step(400 + Math.min(1, i / 25) * 600, 300, { pose: { curl: [0, 1, 1, 1], pinch: 1 } }); ok(q.down && Math.abs(q.x * p.SCR.w - x0 - 600) < 60, `carrying over 600 px goes ${(q.x * p.SCR.w - x0).toFixed(0)} px`);
}
{ // A finger aimed straight at the camera, poorly seen: its depth comes out much too short
  const squash = (h, k) => ({ ...h, world: h.world.map((q) => ({ ...q, z: q.z * k })) }); const p = person({}), aim = createFingerAim(); Object.assign(aim.screen, p.SCR); const g = createGestures(aim); let t = 0, wrong = 0; seed = 3;
  for (let i = 0; i < 200; i++) { t += DT; const f = p.look(700, 300, { lean: 1.35 + 0.15 * Math.sin(i / 9), away: 0.3 }), q = g.update(t, f.hands.map((h) => squash(h, 0.55)), p.aspect, f.eyes); if (i > 5 && (q.mode !== 'point' || q.down)) wrong++; } ok(wrong === 0, `a finger aimed at the camera is misread in ${wrong} of 194 pictures`);
}
const w = readHand(hand({})); ok(w.clench < 0.1 && readHand(hand({ curl: [1, 1, 1, 1] })).clench > 0.9 && readHand(hand({ pinch: 1 })).pinch < 0.2, 'hand reading is off');
console.log(`gestures: ${bad} problems`);

// ---- 3. Wii Remote: made-up reports, as the remote would send them ----
import { readReport, createAim, createWiimote, BUTTON } from '../src/input/wiimote.js';
const before = bad;
/** Lights of a sensor bar as the remote's camera sees them when it aims at (u, v) of the screen, rolled by `roll` degrees clockwise. */
const seen = (u, v, roll = 0, spread = 180) => [-1, 1].map((s) => { const x = (0.5 - u) * 560 + (s * spread) / 2, y = (v - 0.5) * 380 + 95, a = (roll * Math.PI) / 180; return { x: Math.round(512 + x * Math.cos(a) - y * Math.sin(a) + gauss() * 0.6), y: Math.round(384 + x * Math.sin(a) + y * Math.cos(a) + gauss() * 0.6) }; }).filter((d) => d.x >= 0 && d.x < 1023 && d.y >= 0 && d.y < 767);
const accel = (roll = 0, pitch = 0) => { const r = (roll * Math.PI) / 180, p = (pitch * Math.PI) / 180; return [Math.sin(r) * Math.cos(p), Math.sin(p), Math.cos(r) * Math.cos(p)].map((g) => Math.round(128 + 26 * g)); };
const r33 = (buttons, acc, dots) => { const d = new Uint8Array(17).fill(0xff); d[0] = buttons >> 8; d[1] = buttons & 255; d.set(acc, 2); dots.forEach((p, i) => { d[5 + i * 3] = p.x & 255; d[6 + i * 3] = p.y & 255; d[7 + i * 3] = ((p.y >> 8) << 6) | ((p.x >> 8) << 4) | 3; }); return d; };
const r37 = (buttons, acc, dots, [yaw, roll, pitch]) => {
  const d = new Uint8Array(21).fill(0xff), n = [yaw, roll, pitch].map((w) => Math.max(0, Math.min(16383, Math.round(8100 + (w * 8192) / 595)))); d[0] = buttons >> 8; d[1] = buttons & 255; d.set(acc, 2);
  for (let i = 0; i < 2; i++) { const [p, q] = [dots[i * 2], dots[i * 2 + 1]]; let s = 0; if (p) { d[5 + i * 5] = p.x & 255; d[6 + i * 5] = p.y & 255; s |= ((p.y >> 8) << 6) | ((p.x >> 8) << 4); } else s |= 0xf0; if (q) { d[8 + i * 5] = q.x & 255; d[9 + i * 5] = q.y & 255; s |= ((q.y >> 8) << 2) | (q.x >> 8); } else s |= 0x0f; d[7 + i * 5] = s; }
  d.set([n[0] & 255, n[1] & 255, n[2] & 255, ((n[0] >> 8) << 2) | 3, ((n[1] >> 8) << 2) | 2, ((n[2] >> 8) << 2) | 2], 15); return d;
};
{ const r = readReport(0x33, r33(BUTTON.a | BUTTON.plus, accel(0, 0), [{ x: 700, y: 300 }, { x: 260, y: 640 }])); ok(r.buttons === (BUTTON.a | BUTTON.plus) && r.dots.length === 2 && r.dots[0].x === 700 && r.dots[0].y === 300 && r.dots[1].x === 260 && r.dots[1].y === 640 && Math.abs(r.accel[2] - 1) < 0.05, `report 33 read as ${JSON.stringify(r)}`); }
{ const r = readReport(0x37, r37(BUTTON.home, accel(), [{ x: 700, y: 300 }, { x: 260, y: 640 }], [40, 0, -20])); ok(r.buttons === BUTTON.home && r.dots.length === 2 && r.dots[1].x === 260 && r.dots[1].y === 640 && Math.abs((r.spin.yaw - 8100) * r.spin.ky - 40) < 0.2 && Math.abs((r.spin.pitch - 8100) * r.spin.kp + 20) < 0.2, `report 37 read as ${JSON.stringify(r)}`); }
const aimed = (steps) => { const a = createAim(); let t = 0, o; const all = []; for (const s of steps) { t += 0.01; o = a.update(t, readReport(s.id ?? 0x33, s.d)); all.push(o); } return all; };
for (const [u, v, roll] of [[0.5, 0.5, 0], [0.2, 0.3, 0], [0.8, 0.7, 25], [0.35, 0.6, -40]]) { const o = aimed(Array.from({ length: 150 }, () => ({ d: r33(0, accel(roll), seen(u, v, roll)) }))).at(-1); ok(Math.hypot(o.x - u, o.y - v) < 0.012 && Math.abs(o.roll - roll) < 2, `aiming at ${u},${v} rolled ${roll} gives ${o.x.toFixed(3)},${o.y.toFixed(3)} rolled ${o.roll.toFixed(0)}`); }
{ const o = aimed(Array.from({ length: 300 }, () => ({ d: r33(0, accel(), seen(0.5, 0.5)) }))).slice(100), m = avg(o.map((p) => p.x)); const shake = Math.sqrt(avg(o.map((p) => (p.x - m) ** 2))) * 1920; ok(shake < 2, 'the infrared pointer shakes'); console.log(`Wii Remote held still, infrared: shake ${shake.toFixed(2)} px`); }
{ const o = aimed([...Array.from({ length: 60 }, () => ({ d: r33(0, accel(), seen(0.5, 0.5)) })), ...Array.from({ length: 60 }, () => ({ d: r33(0, accel(), seen(0.5, 0.5).slice(1)) }))]); ok(Math.abs(o.at(-1).x - 0.5) < 0.01, `losing one light moves the pointer to ${o.at(-1).x.toFixed(2)}`); }
{ const o = aimed([...Array.from({ length: 80 }, () => ({ id: 0x37, d: r37(0, accel(), [], [0, 0, 0]) })), ...Array.from({ length: 50 }, () => ({ id: 0x37, d: r37(0, accel(), [], [-20, 0, 0]) })), ...Array.from({ length: 50 }, () => ({ id: 0x37, d: r37(0, accel(), [], [0, 0, 0]) }))]); ok(o.at(-1).mode === 'motion' && o.at(-1).x > 0.7 && o.at(-1).x < 0.9 && Math.abs(o.at(-1).y - 0.5) < 0.02, `turning 10 degrees moves the motion pointer to ${o.at(-1).x.toFixed(2)}`); }
{ const o = aimed(Array.from({ length: 200 }, () => ({ d: r33(0, accel(15, 10), []) }))).at(-1); ok(o.mode === 'tilt' && o.x > 0.7 && o.y < 0.35, `tilting gives ${o.mode} ${o.x.toFixed(2)},${o.y.toFixed(2)}`); }
{ // The connection, against a stand-in remote that confirms every order
  const sent = [], states = [], got = []; let hear = null;
  const dev = { vendorId: 0x057e, productId: 0x0330, opened: false, async open() { this.opened = true; }, async close() { this.opened = false; }, addEventListener: (n, f) => { hear = f; }, removeEventListener() { hear = null; }, async sendReport(id, b) { sent.push([id, ...b]); if (id === 0x16) say(0x22, [0, 0, 0x16, 0]); if (id === 0x15) say(0x20, [0, 0, 0, 0, 0, 160]); } };
  const say = (id, d) => hear?.({ reportId: id, data: new DataView(Uint8Array.from(d).buffer) });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { hid: { getDevices: async () => [], requestDevice: async () => [dev], addEventListener() {} } } });
  const w = createWiimote({ onReport: (t, r) => got.push(r), onState: (s, x) => states.push([s, x]) }); await w.connect();
  ok(states.some(([s]) => s === 'on') && states.some(([s, x]) => s === 'battery' && x === 80), `states ${JSON.stringify(states)}`);
  ok(w.plus && sent.at(-1)[0] === 0x12 && sent.at(-1)[2] === 0x37, 'the last order does not ask for motion data'); ok(sent.some((s) => s[0] === 0x16 && s[2] === 0xb0 && s[4] === 0x33 && s[6] === 1), 'the infrared camera is not set up');
  say(0x37, r37(BUTTON.a, accel(), [], [0, 0, 0])); ok(got.length === 1 && got[0].buttons === BUTTON.a, 'reports do not arrive');
  w.buzz(30); await new Promise((r) => setTimeout(r, 90)); const b = sent.filter((s) => s[0] === 0x11).slice(-2); ok((b[0][1] & 1) === 1 && (b[1][1] & 1) === 0, 'the buzz does not stop');
}
console.log(`Wii Remote: ${bad - before} problems`);
process.exit(bad ? 1 : 0);
