// One Euro filter (Casiez, Roussel and Vogel, CHI 2012): smooths strongly while something is nearly still, so a pointer
// does not shake, and hardly at all while it moves fast, so it does not lag behind. Times are in seconds.

const alpha = (cutoff, dt) => { const r = 2 * Math.PI * cutoff * dt; return r / (r + 1); };

export function oneEuro({ rest = 1.2, beta = 0.6, speedCut = 1.2 } = {}) {
  let x = null, v = 0, t = 0;
  return {
    get value() { return x; },
    reset(to = null) { x = to; v = 0; },
    /** `scale`: the unit that speed is judged in, e.g. the size of the hand in the picture. */
    next(raw, now, scale = 1, calm = 1) {
      if (x === null) { x = raw; v = 0; t = now; return x; }
      const dt = Math.max(1e-3, Math.min(0.2, now - t)); t = now;
      v += alpha(speedCut, dt) * ((raw - x) / dt - v);
      x += alpha(rest * calm + (beta * Math.abs(v)) / scale, dt) * (raw - x);
      return x;
    },
  };
}
