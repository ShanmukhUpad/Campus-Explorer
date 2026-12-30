// Hand points in, pointer and gestures out. Pure logic: no camera, no page, so tools/check_input.mjs can test it.
//
// The gestures are those of the urban-ar-gis project (point, pinch or fist to grab, open hand to pan, closing the other hand
// to zoom, two hands to zoom and turn), with these differences that make it precise:
//   · all sizes are measured against the hand itself, in 3D, so standing nearer or further changes nothing
//   · the pointer sits where the fingertip covers the screen, seen from the eyes (fingeraim.js), through a filter that is calm at rest and
//     quick in motion
//   · closing and opening have separate limits and must last a few frames; a press counts where you aimed before you pinched
//   · each hand keeps its own identity from frame to frame
//
// Input per frame: update(t, hands, aspect, eyes) with t in seconds and hands = [{ lm: 21 points in the picture (0..1), world: the same in
// meters, side }], eyes two points in the picture or null. Pictures are not mirrored; this file mirrors them, so right stays right.

import { oneEuro } from './filter.js';
import { createFingerAim, measure, measureFilters } from './fingeraim.js';

const WRIST = 0, THUMB = 4, INDEX = 5, INDEX_TIP = 8, MIDDLE = 9, PINKY = 17;
const FINGERS = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]]; // knuckle, middle joint, tip
const d3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** What the fingers do: how close thumb and index are (in palms), how closed the hand is (0 flat, 1 fist), how far the index sticks out. */
export function readHand(world) {
  const palm = (d3(world[INDEX], world[PINKY]) + d3(world[WRIST], world[MIDDLE])) / 2 || 1e-6;
  const reach = FINGERS.map(([k, , tip]) => d3(world[tip], world[WRIST]) / (d3(world[k], world[WRIST]) || 1e-6)); // about 1.9 straight, 1 curled
  const curl = reach.map((r) => clamp((1.75 - r) / 0.6, 0, 1));
  // A finger aimed at the screen points into the camera, where its length is hard to see. But then its tip is the nearest part of the hand.
  const ahead = ((world[12].z + world[16].z + world[20].z) / 3 - world[INDEX_TIP].z) / palm;
  const a = world[THUMB], b = world[INDEX_TIP];
  return { pinch: Math.hypot(a.x - b.x, a.y - b.y, (a.z - b.z) * 1.25) / palm, clench: (curl[0] + curl[1] + curl[2] + curl[3]) / 4, others: (curl[1] + curl[2] + curl[3]) / 3, flat: 1 - Math.max(...curl), index: Math.max(1 - curl[0], clamp((ahead - 0.1) / 0.5, 0, 1)) };
}

const FIST_ON = 0.78, FIST_OFF = 0.55;
const CLOSE_FRAMES = 2, OPEN_FRAMES = 3, POSE_FRAMES = { point: 2, loose: 4, open: 6 }; // an open hand moves the map, so it takes longer to be believed
const AIM_BACK = 0.09; // s: a press lands where the pointer was this long before the fingers began to close
const STILL = 5; // px
const LOST = 0.35; // s without seeing a hand before it counts as gone
const EDGE = 0.14, NEAR = 0.025, WAIT = 0.35; // pointing this far past the screen edge moves the view, after a moment. Further out the hand is just resting

function makeTrack(side) {
  const f = { size: oneEuro({ rest: 0.5, beta: 0 }), mx: oneEuro({ rest: 1.1, beta: 14 }), my: oneEuro({ rest: 1.1, beta: 14 }), m: measureFilters() };
  return { side, f, seen: 0, first: 0, pose: 'loose', want: 'loose', n: 0, grip: false, gripN: 0, closing: null, gripAt: 0, clench: oneEuro({ rest: 2, beta: 0.5 }), last: null, rels: [], keep: null, mix: 0 };
}

export function createGestures(aim = createFingerAim()) {
  const sx = oneEuro({ rest: 0.8, beta: 14 }), sy = oneEuro({ rest: 0.8, beta: 14 }), ex = oneEuro({ rest: 1.5, beta: 12 }), ey = oneEuro({ rest: 1.5, beta: 12 }), ez = oneEuro({ rest: 0.5, beta: 3 });
  let eyes = null, lastEyes = null, eyesAt = -9, held = null, outside = null;
  let tracks = [], main = null, zoom0 = null, two = null;
  const pointer = { x: 0.5, y: 0.5, ox: 0, oy: 0 }, trail = [];
  const cfg = { pinchOn: 0.36, pinchOff: 0.58 }; // limits for "pinching", in palms; the setup measures a person's own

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

  function readTrack(s, t, aspect) {
    const tr = s.track, r = readHand(s.h.world);
    tr.seen = t; tr.last = s.mid; tr.size = tr.f.size.next(s.size, t); tr.now = r; tr.clenchNow = tr.clench.next(r.clench, t);
    // Gripping: a pinch or a fist, with different limits for closing and opening, held for a few frames.
    const fist = r.clench > (tr.grip ? FIST_OFF : FIST_ON) && r.index < 0.4, pinch = r.pinch < (tr.grip ? cfg.pinchOff : cfg.pinchOn), want = fist || pinch;
    if (!tr.grip && r.pinch < cfg.pinchOff * 1.25 && tr.closing === null) tr.closing = t; else if (!tr.grip && r.pinch > cfg.pinchOff * 1.35 && r.clench < FIST_OFF) tr.closing = null;
    if (want !== tr.grip) { if (++tr.gripN >= (want ? CLOSE_FRAMES : OPEN_FRAMES)) { tr.grip = want; tr.gripN = 0; tr.gripAt = t; tr.changed = true; if (!want) tr.closing = null; } } else tr.gripN = 0;
    // Only a flat hand with all fingers out counts as open, and only an index finger that sticks out further than the others as pointing.
    // Anything between ("loose") keeps moving the pointer, so a doubtful picture never takes it away.
    const lead = r.index - (1 - r.others), stay = (p) => (tr.pose === p ? 0.12 : 0);
    const pose = tr.grip ? 'grip' : r.flat > 0.55 - stay('open') && r.others < 0.25 + stay('open') && lead < 0.3 ? 'open' : r.index > 0.45 - stay('point') && lead > 0.25 - stay('point') ? 'point' : 'loose';
    if (pose === 'grip' || tr.pose === 'grip') { tr.pose = pose === 'open' ? 'loose' : pose; tr.n = 0; } else if (pose !== tr.pose) { if (pose !== tr.want) { tr.want = pose; tr.n = 0; } if (++tr.n >= POSE_FRAMES[pose]) { tr.pose = pose; tr.n = 0; } } else tr.n = 0;
    // Where the hand is, in front of the screen.
    const m = measure(s.h, aspect, null, tr.f.m, t); tr.m = m; tr.at = { tip: aim.place(m.tip, m), knuckle: aim.place(m.knuckle, m), palm: aim.place(m.palm, m) };
    tr.out = s.h.lm[INDEX_TIP].y > 1 || s.h.lm[INDEX_TIP].y < 0 || s.h.lm[INDEX_TIP].x < 0 || s.h.lm[INDEX_TIP].x > 1; // the camera does not see the fingertip
    const h = aim.hit(tr.at.palm, eyes), was = tr.map, now = [tr.f.mx.next(h.x / aim.screen.w, t, 1 + h.k), tr.f.my.next(h.y / aim.screen.h, t, 1 + h.k)]; tr.map = now; tr.step = was && Math.hypot(now[0] - was[0], now[1] - was[1]) < 0.5 ? [now[0] - was[0], now[1] - was[1]] : [0, 0];
    // From knuckle to fingertip. Closing the hand bends the finger away from what it pointed at, so then the last good one is kept.
    const a = tr.at, rel = { x: a.tip.x - a.knuckle.x, y: a.tip.y - a.knuckle.y, z: a.tip.z - a.knuckle.z };
    tr.rels.push({ t, rel }); while (t - tr.rels[0].t > 0.6) tr.rels.shift();
    const shutting = tr.grip || (tr.closing !== null && t - tr.closing < 0.5);
    if (shutting && !tr.keep) { const t0 = (tr.closing ?? t - 0.12) - AIM_BACK; tr.keep = (tr.rels.findLast((q) => q.t <= t0) ?? tr.rels[0]).rel; tr.mix = 1; }
    else if (!shutting && tr.keep) { tr.mix *= 0.72; if (tr.mix < 0.03) tr.keep = null; }
    const k = tr.keep ? tr.mix : 0, o = tr.keep ?? rel; tr.finger = { x: a.knuckle.x + rel.x + (o.x - rel.x) * k, y: a.knuckle.y + rel.y + (o.y - rel.y) * k, z: a.knuckle.z + rel.z + (o.z - rel.z) * k };
  }

  /** Puts the pointer where the finger is seen against the screen. While something is held it keeps the small offset it was picked up with. */
  function follow(tr, t) {
    if (tr !== followed) { sx.reset(); sy.reset(); followed = tr; held = null; }
    const h = aim.hit(tr.finger, eyes), calm = 1 / (1 + 0.6 * h.k + 0.2 * h.k * h.k), // from far away a small movement goes a long way on the screen, and so does shaking
       x = sx.next(h.x / aim.screen.w, t, 1 + h.k, calm), y = sy.next(h.y / aim.screen.h, t, 1 + h.k, calm);
    if (held && !tr.pressing) { held.x *= 0.75; held.y *= 0.75; }
    // A finger is never quite still. The pointer rests until the finger has really moved, by about a millimeter.
    const gx = x + (held?.x ?? 0), gy = y + (held?.y ?? 0), wide = aim.screen.w, tall = aim.screen.h, d = Math.hypot((gx - pointer.x) * wide, (gy - pointer.y) * tall), rest = STILL * (0.7 + 0.4 * h.k), k = d > rest ? 1 - rest / d : 0;
    pointer.x += (gx - pointer.x) * k; pointer.y += (gy - pointer.y) * k;
  }
  let followed = null;

  return {
    cfg, aim,
    get tracks() { return tracks; }, get eyes() { return eyes; },
    update(t, hands, aspect = 16 / 9, face = null) {
      // The eyes move slowly and are looked for less often than the hands. When the face is hidden the last place stays good for a while.
      if (face && hands.length) { const e = measure(hands[0], aspect, face).eyes; lastEyes = { u: ex.next(e.u, t), v: ey.next(e.v, t), far: ez.next(e.far, t) }; eyesAt = t; }
      if (t - eyesAt > 20) { lastEyes = null; ex.reset(); ey.reset(); ez.reset(); }
      eyes = lastEyes && aim.eyesAt({ eyes: lastEyes });
      for (const s of match(t, hands, aspect)) { readTrack(s, t, aspect); s.track.m.eyes = lastEyes; }
      tracks = tracks.filter((tr) => t - tr.seen < LOST);
      const live = tracks.filter((tr) => tr.seen === t), out = { hands: live.length, mode: 'none', press: false, release: false, pan: null, zoom: 1, orbit: 0, tilt: 0, push: null, twist: 0, spread: 1, second: null };

      // Which hand holds the pointer: the one that grips or points; it keeps it until it opens or goes away.
      const gone = main && !tracks.includes(main);
      if (gone) { if (main.pressing) out.release = true; main = null; }
      if (main && !main.pressing && main.pose === 'open') { const o = live.find((tr) => tr !== main && (tr.pose === 'point' || tr.pose === 'grip')); if (o) main = o; }
      if (!main) main = live.find((tr) => tr.pose === 'grip') ?? live.find((tr) => tr.pose === 'point') ?? live.find((tr) => tr.pose === 'loose') ?? live[0] ?? null;
      const other = live.find((tr) => tr !== main && t - tr.first > 0.15) ?? null;

      if (main && live.includes(main)) {
        const both = other && main.pose === 'open' && other.pose === 'open', bothGrip = other && main.grip && other.grip;
        follow(main, t);
        if (main.changed && main.grip) { // aimed before pinching: press on that spot
          const t0 = Math.max(main.closing ?? 0, t - 0.4) - AIM_BACK, spot = trail.findLast((p) => p.t <= t0) ?? trail[0];
          if (spot && t - spot.t < 0.7) { held = { x: spot.x - sx.value, y: spot.y - sy.value }; pointer.x = spot.x; pointer.y = spot.y; }
          main.pressing = true; out.press = true;
        } else if (main.changed && !main.grip && main.pressing) { main.pressing = false; out.release = true; }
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
          out.mode = main.pose === 'loose' ? 'point' : main.pose;
          if (main.pose === 'open' && !other) out.pan = main.step; // the map sticks to the hand
          // The other hand closing zooms in, opening zooms out, from wherever the zoom is now.
          if (other && (main.pose === 'point' || main.pose === 'loose') && other.pose !== 'point') { const c = other.clenchNow; if (zoom0 !== null) out.zoom = Math.exp((c - zoom0) * 2.0); zoom0 = c; } else zoom0 = null;
        } else zoom0 = null;
        const past = (v) => (v < 0 ? v : v > 1 ? v - 1 : 0), px = past(pointer.x), py = past(pointer.y), far = Math.max(Math.abs(px), Math.abs(py));
        if (main.pose === 'open' || far < NEAR || far > EDGE * 1.6) outside = null; else outside ??= t;
        if (outside !== null && t - outside > WAIT) out.push = [clamp(px / EDGE, -1, 1), clamp(py / EDGE, -1, 1)];
        out.unseen = main.out;
      } else { two = null; zoom0 = null; outside = null; }
      for (const tr of tracks) tr.changed = false;
      trail.push({ t, x: pointer.x, y: pointer.y }); while (trail.length && t - trail[0].t > 1) trail.shift();
      out.x = clamp(pointer.x, 0, 1); out.y = clamp(pointer.y, 0, 1); out.down = !!main?.pressing;
      return out;
    },
  };
}
