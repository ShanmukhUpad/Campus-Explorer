// Where a fingertip points on the screen. Pure logic: no camera, no page, so tools/check_input.mjs can test it.
//
// The hand finder says where 21 points of the hand are in the picture and, in meters, how the hand is shaped. Together they give
// its distance, so the fingertip has a real place in front of the camera. The face finder does the same for the eyes. A straight
// line from the eyes through the fingertip meets the screen exactly at the spot the finger covers: that is where the pointer goes.
//
// What we cannot know beforehand (how wide the lens sees, how big the screen and the hand are, where the camera sits and how it is
// tilted) starts as a sensible guess and is worked out by pointing at a few dots once (createSetup).
//
// Places are in meters from the middle of the screen's top edge: x to the right, y down, z towards the person.

import { oneEuro } from './filter.js';

const EYES = 0.063; // m between the eyes of a grown-up
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const KEYS = ['lens', 'hand', 'pitch', 'yaw', 'cx', 'cy', 'dot', 'eye', 'sight'];
//             lens width  hand size  camera tilt    camera place    dot size  which eye  how far along the line of sight people aim
const GUESS = [Math.log(0.72), 0, 0, 0, 0, 0.008, Math.log(0.000255), 0, 1];
// A phone packs its dots closer together (about 153 to the inch) than a computer's screen.
if (globalThis.matchMedia?.('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600) GUESS[6] = Math.log(0.000166);
const DOUBT = [0.22, 0.12, 0.2, 0.1, 0.03, 0.03, 0.15, 0.7, 0.3]; // how far from the guess is still likely

/** The measurements of one picture that everything below is worked out from. eyes: two points in the picture, or null. */
export function measure(hand, aspect, eyes, filters, t) {
  const n = hand.lm.length, U = hand.lm.map((p) => p.x - 0.5), V = hand.lm.map((p) => (p.y - 0.5) / aspect), W = hand.world;
  const mean = (a) => a.reduce((s, x) => s + x, 0) / n, mu = mean(U), mv = mean(V); let vv = 0, a = 0, b = 0;
  for (let i = 0; i < n; i++) { const du = U[i] - mu, dv = V[i] - mv; vv += du * du + dv * dv; a += du * W[i].x + dv * W[i].y; b += (du * U[i] + dv * V[i]) * W[i].z; }
  // Least squares over all points: distance = lens * a - b. Shaky from picture to picture, so it is smoothed; the place in the picture is not.
  a = Math.max(0.02, a / (vv || 1e-9)); b /= vv || 1e-9;
  const f = filters, far = f ? f.far.next(Math.log(a), t) : Math.log(a);
  const at = (i, k) => { const q = W[i].z - b; return { u: U[i], v: V[i], q: f ? f[k].next(q, t, 0.05) : q }; };
  const m = { far: Math.exp(far), tip: at(8, 'q8'), knuckle: at(5, 'q5'), palm: at(9, 'q9'), eyes: null };
  if (eyes) { const [r, l] = eyes, ru = r.x - 0.5, lu = l.x - 0.5, rv = (r.y - 0.5) / aspect, lv = (l.y - 0.5) / aspect; m.eyes = { u: (ru + lu) / 2, v: (rv + lv) / 2, far: EYES / Math.max(0.01, Math.hypot(ru - lu, rv - lv)) }; }
  return m;
}
export const measureFilters = () => ({ far: oneEuro({ rest: 1.2, beta: 8 }), q8: oneEuro({ rest: 0.8, beta: 0.4 }), q5: oneEuro({ rest: 0.8, beta: 0.4 }), q9: oneEuro({ rest: 0.8, beta: 0.4 }) });

function solve(A, b) { // Gauss with pivoting
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]];
    for (let j = i + 1; j < n; j++) { const k = M[j][i] / M[i][i]; for (let c = i; c <= n; c++) M[j][c] -= k * M[i][c]; }
  }
  const x = Array(n); for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let c = i + 1; c < n; c++) s -= M[i][c] * x[c]; x[i] = s / M[i][i]; } return x;
}

export function createFingerAim() {
  let P = [...GUESS], known = false;
  const scr = { w: 1440, h: 800, cx: 720, cy: 0 }; // the page in CSS pixels, and where the middle of the screen's top edge lies in it

  function place(p, m, q = P) {
    const lens = Math.exp(q[0]), z = Math.max(0.03, Math.exp(q[1]) * (lens * m.far + p.q)), x = (-p.u * z) / lens, y = (p.v * z) / lens;
    return turn(x, y, z, q);
  }
  function turn(x, y, z, q) {
    const ca = Math.cos(q[2]), sa = Math.sin(q[2]), cb = Math.cos(q[3]), sb = Math.sin(q[3]), y1 = y * ca + z * sa, z1 = z * ca - y * sa;
    return { x: x * cb + z1 * sb + q[4], y: y1 - q[5], z: z1 * cb - x * sb };
  }
  function eyesAt(m, q = P) {
    if (!m.eyes) return null; const lens = Math.exp(q[0]), z = lens * m.eyes.far, e = turn((-m.eyes.u * z) / lens, (m.eyes.v * z) / lens, z, q); e.x += (q[7] * EYES) / 2; return e;
  }
  /** Where the line from the eyes through a point meets the screen, in pixels of the page. Without a face: eyes a bent arm behind the hand. */
  function hit(p, eye, q = P) {
    const e = eye ?? { x: 0, y: 0.06, z: Math.max(0.6, p.z + 0.4) }, k = q[8] * clamp(p.z / Math.max(0.1, e.z - p.z), 0, 5), dot = Math.exp(q[6]);
    return { x: (p.x + (p.x - e.x) * k) / dot + scr.cx, y: (p.y + (p.y - e.y) * k) / dot + scr.cy, k };
  }

  const guess = (m, q) => hit(place(m.tip, m, q), eyesAt(m, q), q);
  /** Finds the numbers that put every measured fingertip on its dot, without straying further from the guess than the dots ask for. */
  function fit(samples) {
    const n = KEYS.length, q = [...GUESS]; let damp = 1e-2;
    const errors = (q) => { const r = []; for (const s of samples) { const h = guess(s.m, q), dx = (h.x - s.x) / 10, dy = (h.y - s.y) / 10, w = 1 / Math.sqrt(1 + Math.hypot(dx, dy) / 6); r.push(dx * w, dy * w); } for (let i = 0; i < n; i++) r.push((q[i] - GUESS[i]) / DOUBT[i]); return r; };
    const cost = (r) => r.reduce((s, x) => s + x * x, 0); let r = errors(q), c = cost(r);
    for (let step = 0; step < 40; step++) {
      const J = KEYS.map((_, i) => { const h = DOUBT[i] * 1e-3, p = [...q]; p[i] += h; return errors(p).map((x, k) => (x - r[k]) / h); });
      const g = J.map((ji) => -ji.reduce((s, x, k) => s + x * r[k], 0)), H = J.map((ji) => J.map((jj) => ji.reduce((s, x, k) => s + x * jj[k], 0))); for (let i = 0; i < n; i++) H[i][i] *= 1 + damp;
      const d = solve(H, g), p = q.map((x, i) => x + d[i]), r2 = errors(p), c2 = cost(r2);
      if (c2 < c) { const small = c - c2 < 1e-5 * c; q.splice(0, n, ...p); r = r2; c = c2; damp = Math.max(1e-7, damp / 5); if (small) break; } else { damp *= 6; if (damp > 1e6) break; }
    }
    return q;
  }
  const off = (q, s) => { const h = guess(s.m, q); return Math.hypot(h.x - s.x, h.y - s.y); };

  return {
    screen: scr, place, eyesAt, hit,
    get known() { return known; },
    /** Works out this person's numbers. Returns the usual miss in pixels, judged fairly: each dot by a fit that did not use it. */
    learn(samples) {
      const miss = samples.map((s, i) => off(fit(samples.filter((_, j) => j !== i)), s)).sort((a, b) => a - b);
      P = fit(samples); known = true; return { off: miss[miss.length >> 1], worst: miss.at(-1) };
    },
    save: () => P.map((x) => +x.toFixed(6)),
    load(p) { const good = Array.isArray(p) && p.length === GUESS.length && p.every(Number.isFinite); P = good ? [...p] : [...GUESS]; known = good; return good; },
  };
}

/** Dots to point at, as shares of the page. The first is in the middle, the next always a good way off. */
export const DOTS = [[0.5, 0.5], [0.1, 0.14], [0.9, 0.14], [0.5, 0.1], [0.1, 0.52], [0.9, 0.52], [0.12, 0.86], [0.5, 0.84], [0.88, 0.86]];
const REST = 0.55, LOOK = 0.45; // s a finger must rest on a dot; s to find a new dot first
const middle = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };

/**
 * Collects the pointing samples. feed(t, m, r): the measurements and the reading of the hand (gestures.js), or null when no hand is seen.
 * It says { step, of, k (0..1, how far this dot is), kind: 'dot' | 'pinch' | 'done' }. A finger that stays where the last dot was does not count.
 */
export function createSetup(aim) {
  const samples = [], calm = []; let step = 0, since = null, run = [], last = null, pinch = { on: false, n: 0, low: [], t: 0 };
  const px = ([x, y]) => ({ x: x * aim.screen.w, y: y * aim.screen.h }), blind = createFingerAim(); Object.assign(blind.screen, aim.screen);
  const mean = (ms, get) => middle(ms.map(get));
  const merge = (ms) => {
    const pt = (k) => ({ u: mean(ms, (m) => m[k].u), v: mean(ms, (m) => m[k].v), q: mean(ms, (m) => m[k].q) }), e = ms.filter((m) => m.eyes);
    return { far: mean(ms, (m) => m.far), tip: pt('tip'), knuckle: pt('knuckle'), palm: pt('palm'), eyes: e.length > ms.length / 2 ? { u: mean(e, (m) => m.eyes.u), v: mean(e, (m) => m.eyes.v), far: mean(e, (m) => m.eyes.far) } : null };
  };
  const where = (m) => { const h = blind.hit(blind.place(m.tip, m), blind.eyesAt(m)); return [h.x, h.y]; };
  const state = (k = 0) => (step < DOTS.length ? { step, of: DOTS.length, k, kind: 'dot' } : { step, of: DOTS.length, k: pinch.n / 2, kind: pinch.n < 2 ? 'pinch' : 'done' });
  return {
    samples,
    /** Leaves out a dot (or the pinching) that does not work, e.g. because the camera cannot see the hand there. */
    skip() { if (step >= DOTS.length) pinch.n = 2; else { step++; run = []; since = null; } },
    feed(t, m, r) {
      since ??= t; if (!m || !r) { run = []; return state(); }
      if (step < DOTS.length) {
        if (t - since < LOOK) return state();
        const p = where(m); run.push({ t, m, p, r });
        // Resting: the last half second stays within a small circle (measured roughly, so a generous one).
        while (run.length > 1 && Math.hypot(p[0] - run[0].p[0], p[1] - run[0].p[1]) > aim.screen.w * 0.035) run.shift();
        if (last && samples.length) { // it must have gone towards the new dot
          const a = samples.at(-1), g = px(DOTS[step]), dx = g.x - a.x, dy = g.y - a.y, d2 = dx * dx + dy * dy; if (((p[0] - last[0]) * dx + (p[1] - last[1]) * dy) / d2 < 0.3) { run = []; return state(); }
        }
        const k = (t - run[0].t) / REST; if (k < 1 || run.length < 6) return state(clamp(k, 0, 1));
        samples.push({ ...px(DOTS[step]), m: merge(run.map((s) => s.m)) }); last = [middle(run.map((s) => s.p[0])), middle(run.map((s) => s.p[1]))]; calm.push(...run.map((s) => s.r)); run = []; since = t; step++;
        return state();
      }
      const usual = middle(calm.map((c) => c.pinch)); // the thumb's distance while pointing
      if (!pinch.on && r.pinch < usual * 0.62) { pinch.low.push(r.pinch); if (++pinch.t >= 3) { pinch.on = true; pinch.t = 0; } } else if (pinch.on && r.pinch > usual * 0.8) { pinch.on = false; pinch.n++; } else if (pinch.on) pinch.low.push(r.pinch); else pinch.t = 0;
      return state();
    },
    /** This hand's own limits for "pinching": between how it points and how it pinches. */
    limits() {
      const p = calm.map((c) => c.pinch).sort((a, b) => a - b), open = p[Math.floor(p.length * 0.05)] ?? 0.8, shut = pinch.low.length > 4 ? pinch.low.sort((a, b) => a - b)[pinch.low.length >> 2] : Math.min(0.2, open * 0.4), on = clamp(shut + (open - shut) * 0.45, 0.14, 0.42);
      return { pinchOn: +on.toFixed(3), pinchOff: +clamp(shut + (open - shut) * 0.75, on * 1.25, 0.62).toFixed(3) };
    },
  };
}
