// Hand points in, pointer and gestures out. Pure logic: no camera, no page, so tools/check_input.mjs can test it.
//
// The gestures are those of the urban-ar-gis project (point, pinch or fist to grab, open hand to pan, closing the other hand
// to zoom, two hands to zoom and turn), with these differences that make it precise:
//   · all sizes are measured against the hand itself, in 3D, so standing nearer or further changes nothing
//   · the pointer follows where the hand is, not how fast it goes, through a filter that is calm at rest and quick in motion
//   · closing and opening have separate limits and must last a few frames; a press counts where you aimed before you pinched
//   · each hand keeps its own identity from frame to frame
//
// Input per frame: update(t, hands, aspect) with t in seconds and hands = [{ lm: 21 points in the picture (0..1), world: the same in
// meters, side }]. Pictures are not mirrored; this file mirrors them, so moving right moves the pointer right.

import { oneEuro } from './filter.js';

const WRIST = 0, THUMB = 4, INDEX = 5, INDEX_TIP = 8, MIDDLE = 9, PINKY = 17;
const FINGERS = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]]; // knuckle, middle joint, tip
const d3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** How closed the hand is (0 flat, 1 fist), how close thumb and index are, and what the fingers do. */
export function readHand(world) {
  const palm = (d3(world[INDEX], world[PINKY]) + d3(world[WRIST], world[MIDDLE])) / 2 || 1e-6;
  const reach = FINGERS.map(([k, , tip]) => d3(world[tip], world[WRIST]) / (d3(world[k], world[WRIST]) || 1e-6)); // about 1.9 straight, 1 curled
  const curl = reach.map((r) => clamp((1.75 - r) / 0.6, 0, 1));
  return { pinch: d3(world[THUMB], world[INDEX_TIP]) / palm, clench: (curl[0] + curl[1] + curl[2] + curl[3]) / 4, others: (curl[1] + curl[2] + curl[3]) / 3, index: 1 - curl[0] };
}

const PINCH_ON = 0.36, PINCH_OFF = 0.58, FIST_ON = 0.78, FIST_OFF = 0.55;
const CLOSE_FRAMES = 2, OPEN_FRAMES = 3, POSE_FRAMES = 3;
const AIM_BACK = 0.09; // s: a press lands where the pointer was this long before the fingers began to close
const LOST = 0.35; // s without seeing a hand before it counts as gone
const EDGE = 0.14; // how far past the screen edge the pointer can push (moves the view)

function makeTrack(side) {
  const f = {}; for (const k of ['px', 'py', 'gx', 'gy', 'size', 'mx', 'my']) f[k] = oneEuro(k === 'size' ? { rest: 0.5, beta: 0 } : { rest: 1.1, beta: 1.1 });
  return { side, f, seen: 0, first: 0, pose: 'open', want: 'open', n: 0, grip: false, gripN: 0, closing: null, gripAt: 0, clench: oneEuro({ rest: 2, beta: 0.5 }), last: null };
}

export function createGestures({ reach = 3.4 } = {}) {
  let tracks = [], main = null, zoom0 = null, two = null, frameT = 0;
  const pointer = { x: 0.5, y: 0.5, ox: 0, oy: 0 }, trail = [];
  const cfg = { reach }, speed = { x: 0, y: 0 };

  function match(t, hands, aspect) {
    const seen = hands.map((h) => {
      const p = (i) => ({ x: (1 - h.lm[i].x) * aspect, y: h.lm[i].y });
      const w = p(WRIST), m = p(MIDDLE), i = p(INDEX), k = p(PINKY), mid = { x: (i.x + m.x + k.x) / 3, y: (i.y + m.y + k.y) / 3 };
      // Picture size of the hand. The larger of palm length and width hides foreshortening when the hand tilts.
      const size = Math.max(Math.hypot(w.x - m.x, w.y - m.y), 1.15 * Math.hypot(i.x - k.x, i.y - k.y), 0.02);
      return { h, p, mid, size, tip: p(INDEX_TIP), knuckle: i };
    });
    // Nearest hand first; the same hand cannot jump further than about two hand sizes between frames.
    const pairs = [];
    for (const s of seen) for (const tr of tracks) if (tr.last) pairs.push([Math.hypot(s.mid.x - tr.last.x, s.mid.y - tr.last.y) / s.size + (s.h.side && s.h.side !== tr.side ? 0.6 : 0), s, tr]);
    pairs.sort((a, b) => a[0] - b[0]);
    const usedS = new Set(), usedT = new Set();
    for (const [d, s, tr] of pairs) { if (d > 2.6 || usedS.has(s) || usedT.has(tr)) continue; usedS.add(s); usedT.add(tr); s.track = tr; }
    for (const s of seen) if (!s.track && tracks.length < 2) { s.track = makeTrack(s.h.side); s.track.first = t; tracks.push(s.track); }
    return seen.filter((s) => s.track);
  }

  function readTrack(s, t) {
    const tr = s.track, r = readHand(s.h.world);
    tr.seen = t; tr.last = s.mid; tr.size = tr.f.size.next(s.size, t); tr.now = r; tr.clenchNow = tr.clench.next(r.clench, t);
    // Gripping: a pinch or a fist, with different limits for closing and opening, held for a few frames.
    const fist = r.clench > (tr.grip ? FIST_OFF : FIST_ON) && r.index < 0.5, pinch = r.pinch < (tr.grip ? PINCH_OFF : PINCH_ON), want = fist || pinch;
    if (!tr.grip && r.pinch < PINCH_OFF * 1.25 && tr.closing === null) tr.closing = t; else if (!tr.grip && r.pinch > PINCH_OFF * 1.35 && r.clench < FIST_OFF) tr.closing = null;
    if (want !== tr.grip) { if (++tr.gripN >= (want ? CLOSE_FRAMES : OPEN_FRAMES)) { tr.grip = want; tr.gripN = 0; tr.gripAt = t; tr.changed = true; if (!want) tr.closing = null; } } else tr.gripN = 0;
    const pose = tr.grip ? 'grip' : r.index > 0.6 && r.others > 0.45 ? 'point' : 'open';
    if (pose === 'grip' || tr.pose === 'grip') { tr.pose = pose; tr.n = 0; } else if (pose !== tr.pose) { if (++tr.n >= POSE_FRAMES) { tr.pose = pose; tr.n = 0; } } else tr.n = 0;
    // Where the hand is. Pointing uses finger and knuckle; gripping only the knuckle, which hardly moves when you pinch.
    // Steps are in hand sizes. A hand far from the camera is small in the picture and shakes more, so it is smoothed more.
    const u = tr.size, calm = clamp(u / 0.17, 0.35, 1), a = { x: s.tip.x * 0.45 + s.knuckle.x * 0.55, y: s.tip.y * 0.45 + s.knuckle.y * 0.55 };
    const step = (fx, fy, p) => { const x0 = tr.f[fx].value, y0 = tr.f[fy].value, x = tr.f[fx].next(p.x, t, u, calm), y = tr.f[fy].next(p.y, t, u, calm); return x0 === null ? [0, 0] : [(x - x0) / u, (y - y0) / u]; };
    tr.aim = step('px', 'py', a); tr.held = step('gx', 'gy', s.knuckle); tr.palm = step('mx', 'my', s.mid);
    for (const v of [tr.aim, tr.held, tr.palm]) if (Math.hypot(...v) > 1.2) v[0] = v[1] = 0;
  }

  function movePointer([dx, dy], dt, aspect) {
    const k = Math.min(1, dt / 0.12); speed.x += (dx / dt - speed.x) * k; speed.y += (dy / dt - speed.y) * k;
    const v = Math.hypot(speed.x, speed.y); // hand sizes per second, evened out so that shaking does not count as moving
    const gain = (0.22 + 0.42 * clamp((v - 0.04) / 0.3, 0, 1) + 0.75 * clamp((v - 0.35) / 2.4, 0, 1)) / cfg.reach; // slow is fine work, fast crosses the screen
    pointer.x = clamp(pointer.x + dx * gain, -EDGE, 1 + EDGE); pointer.y = clamp(pointer.y + dy * gain * aspect, -EDGE, 1 + EDGE);
  }

  return {
    cfg,
    get tracks() { return tracks; },
    /** Puts the pointer somewhere (0..1), e.g. where the mouse was. */
    centre(x = 0.5, y = 0.5) { pointer.x = x; pointer.y = y; trail.length = 0; },
    update(t, hands, aspect = 16 / 9) {
      const dt = clamp(t - frameT, 0.001, 0.2); frameT = t;
      for (const s of match(t, hands, aspect)) readTrack(s, t);
      tracks = tracks.filter((tr) => t - tr.seen < LOST);
      const live = tracks.filter((tr) => tr.seen === t), out = { hands: live.length, mode: 'none', press: false, release: false, pan: null, zoom: 1, orbit: 0, tilt: 0, push: null, twist: 0, spread: 1, second: null };

      // Which hand holds the pointer: the one that grips or points; it keeps it until it opens or goes away.
      const gone = main && !tracks.includes(main);
      if (gone) { if (main.pressing) out.release = true; main = null; }
      if (main && !main.pressing && main.pose === 'open') { const o = live.find((tr) => tr !== main && tr.pose !== 'open'); if (o) main = o; }
      if (!main) main = live.find((tr) => tr.pose === 'grip') ?? live.find((tr) => tr.pose === 'point') ?? live[0] ?? null;
      const other = live.find((tr) => tr !== main && t - tr.first > 0.15) ?? null;

      if (main && live.includes(main)) {
        const both = other && main.pose === 'open' && other.pose === 'open', bothGrip = other && main.grip && other.grip;
        if (main.changed && main.grip) { // aimed before pinching: go back to that spot
          const t0 = (main.closing ?? t) - AIM_BACK, spot = [...trail].reverse().find((p) => p.t <= t0) ?? trail[0];
          if (spot && t - spot.t < 0.7) { pointer.x = spot.x; pointer.y = spot.y; }
          main.pressing = true; out.press = true;
        } else if (main.changed && !main.grip && main.pressing) { main.pressing = false; out.release = true; main.after = t; }
        else if (main.pose === 'point' && !(main.closing !== null && t - main.closing < 0.5)) { if (!(t - (main.after ?? -1) < 0.12)) movePointer(main.aim, dt, aspect); }
        else if (main.pose === 'grip') movePointer(main.held, dt, aspect);
        if (both || bothGrip) {
          const a = main.last, b = other.last, dx = b.x - a.x, dy = b.y - a.y, now = { d: Math.hypot(dx, dy) / ((main.size + other.size) / 2), a: Math.atan2(dy, dx), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          two ??= { d: oneEuro({ rest: 1.5, beta: 1 }), x: oneEuro({ rest: 1.5, beta: 3 }), y: oneEuro({ rest: 1.5, beta: 3 }), a0: now.a, turn: 0, grip: bothGrip, d0: now.d };
          if (two.grip !== !!bothGrip) two = null; else {
            const d0 = two.d.value, x0 = two.x.value, y0 = two.y.value, d = two.d.next(now.d, t), x = two.x.next(now.x, t), y = two.y.next(now.y, t);
            let da = now.a - two.a0; da -= Math.round(da / (2 * Math.PI)) * 2 * Math.PI; two.turn = two.turn + (da - two.turn) * 0.45;
            if (d0 !== null) { out.zoom = clamp(d / d0, 0.8, 1.25); out.orbit = (x - x0) / aspect; out.tilt = y - y0; }
            out.twist = (two.turn * 180) / Math.PI; out.spread = d / two.d0; out.mode = bothGrip ? 'both-grip' : 'both-open';
          }
        } else two = null;
        if (!two) {
          out.mode = main.pose === 'grip' ? 'grip' : main.pose;
          if (main.pose === 'open' && !other) out.pan = [main.palm[0] / cfg.reach, (main.palm[1] * aspect) / cfg.reach];
          // The other hand closing zooms in, opening zooms out, from wherever the zoom is now.
          if (other && main.pose === 'point' && other.pose !== 'point') { const c = other.clenchNow; if (zoom0 !== null) out.zoom = Math.exp((c - zoom0) * 2.0); zoom0 = c; } else zoom0 = null;
        } else zoom0 = null;
        if (main.pose !== 'open') { const ex = pointer.x < 0 ? pointer.x : pointer.x > 1 ? pointer.x - 1 : 0, ey = pointer.y < 0 ? pointer.y : pointer.y > 1 ? pointer.y - 1 : 0; if (ex || ey) out.push = [ex / EDGE, ey / EDGE]; }
      } else { two = null; zoom0 = null; }
      for (const tr of tracks) tr.changed = false;
      trail.push({ t, x: pointer.x, y: pointer.y }); while (trail.length && t - trail[0].t > 1) trail.shift();
      out.x = clamp(pointer.x, 0, 1); out.y = clamp(pointer.y, 0, 1); out.down = !!main?.pressing;
      return out;
    },
  };
}
