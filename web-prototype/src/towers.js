// The student apartment blocks of Campustown, drawn after photographs of each building by its architect, builder, owner or
// Wikipedia (listed in data/facade_photos.json). Same format as facades.js. The photos were only looked at, not copied, and
// nothing here comes from Google's 3D imagery. `same` names a side no photo shows that is drawn like the one opposite.

const span = (n, p) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * p);

/** The same windows on n floors, fh apart, at each position us. look: colour of the wall right around them. */
function stack(f, us, w, h, y0, n, fh, words, look, d = 0.12) { for (let k = 0; k < n; k++) for (const u of us) f.win(u, y0 + k * fh, w, h, words, d, look); return f; }
/** A stretch of curtain wall from u0 to u1: n equal glass bays. */
function glaze(f, u0, u1, y0, y1, n, words = '3x3 dark blue bare', look = 'dkgrey', d = 0.12) { const p = (u1 - u0) / n; return f.row(y0, y1 - y0, p - 0.25, p, words, { n, from: u0, to: u1, d, look }); }
/** A balcony: slab, solid or glass front, returns at the sides. */
function balcony(f, u0, u1, y, out, front = 'railglass', slab = 'whitep') {
  f.box(u0, u1, y - 0.28, y, 0, out, slab).box(u0, u1, y + 0.05, y + 1.05, out - 0.08, out, front);
  for (const u of [u0, u1 - 0.08]) f.box(u, u + 0.08, y + 0.05, y + 1.05, 0, out, front);
}

/** HERE's facade: white panels, columns of windows, and light blue and dark grey strips two storeys tall that shift from floor to floor. */
function patchwork(f, u0, u1, y0, n = 20, fh = 3.02) {
  f.fill(y0, y0 + n * fh, 0, u0, u1);
  const cols = Math.round((u1 - u0) / 3.3), p = (u1 - u0) / cols, wide = (i) => i % 6 === 4;
  for (let i = 0; i < cols; i++) {
    const u = u0 + (i + 0.5) * p;
    for (let k = 0; k < n; k++) f.win(u, y0 + k * fh + 0.55, wide(i) ? 2.35 : 0.95, wide(i) ? 2.2 : 1.8, wide(i) ? '4x2 white blue bare' : '1x2 white blue bare', 0.12, 'whitep');
    if (i) for (let k = -(i % 2) - (i % 3 === 2 ? 1 : 0), q = i; k < n; k += 2, q++) f.patch(u - p / 2 - 0.6, u - p / 2 + 0.6, y0 + Math.max(0, k) * fh, y0 + Math.min(n, k + 2) * fh, ['sky', 'dkgrey', 'sky', 'greyp'][q % 4], 0.14);
  }
}

/** Burnham 310: grey bays with a stack of large and a stack of small windows each. */
function burnham(f, floors = 18, fh = 3.33) {
  const n = Math.max(1, Math.round(f.L / 3.4)), out = f.L > 6.3 || f.L < 5;
  for (let i = 0; i < n; i++) { const u = (i + 0.5 - n / 2) * (f.L / n), big = (i + (out ? 0 : 1)) % 2 === 0; stack(f, [u], big ? 1.75 : 1.0, big ? 1.9 : 1.25, 0.95, floors, fh, big ? '2x2 white bare' : '1x2 white bare'); }
}

/** Illini Tower: concrete piers, and between them a band of windows and blue-grey panels on every floor. */
function illini(f, bays, y0, floors, fh = 2.9, balconies = []) {
  const L = f.L, p = L / bays; f.fill(y0 - 0.4, 48.8);
  for (let k = 0; k < floors; k++) f.row(y0 + k * fh + 0.75, 1.5, p - 1.5, p, '5x1 white bare', { n: bays, d: 0.1, look: 'concrete' });
  for (let i = 0; i <= bays; i++) { const u = -L / 2 + i * p; f.box(u - 0.4, u + 0.4, 0, 48.8, 0, 0.55, 'concrete'); }
  f.box(-L / 2 - 0.3, L / 2 + 0.3, 47.2, 49.2, 0, 0.9, 'concrete');
  for (const u of balconies) for (let k = 0; k < floors; k++) f.box(u - 1.2, u + 1.2, y0 + k * fh, y0 + k * fh + 0.2, 0, 1.6, 'concrete').box(u - 1.2, u + 1.2, y0 + k * fh + 0.95, y0 + k * fh + 1.05, 1.5, 1.6, 'iron').box(u - 1.2, u + 1.2, y0 + k * fh + 0.2, y0 + k * fh + 0.7, 1.52, 1.58, 'iron');
}
/** Its windowless ends: ribbed grey-brown panels between concrete piers. */
function ribs(f, y0) {
  const w = f.L; f.patch(-w / 2, w / 2, y0, 47, 'ribbed', 0.06); for (const u of [-w / 2 + 0.6, -w / 6, w / 6, w / 2 - 0.6]) f.box(u - 0.6, u + 0.6, y0, 48.6, 0, 0.45, 'concrete');
  for (let u = -w / 2 + 1.8; u < w / 2 - 1; u += 0.9) f.box(u - 0.07, u + 0.07, y0, 47, 0.05, 0.2, 'ribbed'); f.box(-w / 2 - 0.3, w / 2 + 0.3, 47.2, 49, 0, 0.8, 'concrete');
}

/** Bromley Hall: white panels cut by dark strips of windows from bottom to top. */
function strips(f, us, y0, n, fh = 2.63) { for (const u of us) { f.patch(u - 0.8, u + 0.8, y0, y0 + n * fh, 'dkgrey', 0.06); for (let k = 0; k < n; k++) f.strip(u - 0.8, u + 0.8, u, 1.6, y0 + k * fh + 0.5, 1.35, 1.5, '2x2 white bare', 0.12, k, 'dkgrey'); } }

/** The Tower at Third has ten equal sides: a wide band of windows between ribbed bronze corners. */
function bronze(f) {
  for (let k = 0; k < 20; k++) f.row(4.4 + k * 3.0, 2.05, 1.3, 1.42, '1x2 dark blue bare', { n: 4, d: 0.1, look: k % 5 === 4 ? 'steelb' : 'slateb' });
  if (f.eave() > 60) for (const s of [-1, 1]) for (let u = 3.5; u < f.L / 2 - 0.2; u += 0.55) f.box(s * u - 0.08, s * u + 0.08, 4, 64, 0, 0.14, 'ribbed');
  f.patch(-f.L / 2, f.L / 2, 0, 3.6, 'dark', 0.05).row(0.3, 2.8, 2.2, 2.5, '2x1 dark bare', { d: 0.1, look: 'dark', n: 4 }).box(-f.L / 2, f.L / 2, 3.4, 4.0, 0, 0.5, 'ribbed');
}

/** Park Place Tower: a column of balconies with plum railings, deep in shadow, between plain brick walls. */
function parkPlace(f, u0, u1, y0, n, fh) {
  f.patch(u0, u1, y0 - 0.5, y0 + n * fh, 'dark', 0.05);
  for (let k = 0; k < n; k++) { const y = y0 + k * fh; f.row(y + 0.15, 2.1, 1.6, 2.4, '2x1 white bare', { from: u0, to: u1, d: 0.1, look: 'dark' }).box(u0 - 0.1, u1 + 0.1, y - 0.3, y + 0.05, 0, 1.5, 'whitep').box(u0 - 0.1, u1 + 0.1, y - 0.12, y + 0.12, 1.45, 1.6, 'plum').box(u0 - 0.1, u1 + 0.1, y + 0.9, y + 1.05, 1.45, 1.55, 'plum').box(u0 - 0.1, u1 + 0.1, y + 0.45, y + 0.53, 1.47, 1.53, 'plum'); }
}

/** One vertical zone of The Dean. kind: grey (narrow windows, pale lines at each floor), dark (piers and wide windows), red (brick piers, grey top floors). */
function dean(f, kind, u0, u1, cols, { y0 = 9, n = 15, fh = 3.2, fins = [], w } = {}) {
  const top = y0 + n * fh, p = (u1 - u0) / Math.max(1, cols), us = Array.from({ length: cols }, (_, i) => u0 + (i + 0.5) * p);
  if (kind === 'grey') { f.patch(u0, u1, y0, top, 'greyp', 0.06); for (let k = 1; k < n; k++) f.patch(u0, u1, y0 + k * fh - 0.1, y0 + k * fh + 0.1, 'whitep', 0.08); stack(f, us, w ?? 0.95, 1.9, y0 + 0.65, n, fh, '1x2 dark blue bare', 'greyp'); for (const u of fins) f.box(u - 0.16, u + 0.16, y0, top, 0, 0.18, 'midgrey'); }
  if (kind === 'dark') { f.patch(u0, u1, y0, top, 'dkgrey', 0.06); stack(f, us, w ?? Math.min(2.2, p - 1.2), 1.75, y0 + 0.75, n, fh, '3x1 dark blue bare', 'dkgrey'); for (let i = 0; i <= cols; i++) f.box(u0 + i * p - 0.3, u0 + i * p + 0.3, y0, top + 0.3, 0, 0.45, 'dkgrey'); }
  if (kind === 'red') {
    f.patch(u0, u1, y0, top, 'greyp', 0.06); stack(f, us, w ?? Math.min(2.4, p - 1.3), 2.1, y0 + 0.55, n, fh, '3x1 dark blue bare', 'dkgrey');
    for (let i = 0; i <= cols; i++) { const a = Math.max(u0, u0 + i * p - 0.75), b = Math.min(u1, u0 + i * p + 0.75); f.box(a, b, y0, top - 2 * fh - 0.8, 0, 0.35, 'redp'); }
    f.box(u0, u1, top - 2 * fh - 0.8, top - 2 * fh - 0.2, 0, 0.6, 'dkgrey').box(u0, u1, top - 0.35, top + 0.35, 0, 0.6, 'dkgrey');
  }
}
/** Its two-storey base: shop windows, then a charcoal band. */
function deanBase(f, u0 = -f.L / 2, u1 = f.L / 2) {
  f.patch(u0, u1, 0, 9, 'dkgrey', 0.06); glaze(f, u0 + 0.4, u1 - 0.4, 0.4, 5.4, Math.max(1, Math.round((u1 - u0) / 5)), '4x2 dark bare'); f.box(u0, u1, 5.9, 6.3, 0, 0.6, 'dkgrey').box(u0, u1, 8.6, 9, 0, 0.45, 'dkgrey');
  for (let u = u0; u <= u1 + 0.01; u += (u1 - u0) / Math.max(1, Math.round((u1 - u0) / 5))) f.box(u - 0.3, u + 0.3, 0, 8.7, 0, 0.35, 'dkgrey');
}

/** One stretch of Icon: stone ground floor, four brick floors, a grey top floor under a dark flat cornice. kind: brick, bay (grey, sticking out) or dark. */
function icon(f, kind, u0, u1, us, w = 1.05) {
  const d = kind === 'bay' ? 0.9 : 0.06, look = kind === 'brick' ? 'redb' : kind === 'bay' ? 'greyp' : 'dkgrey', words = w > 1.4 ? '2x2 dark bare' : '1x2 dark bare';
  if (kind === 'dark') f.patch(u0, u1, 0, 21, look, d); else { f.patch(u0, u1, 0, 4.1, 'palep', 0.05).patch(u0, u1, 17.4, 21, 'greyp', 0.05); if (kind === 'bay') f.box(u0, u1, 4.3, 17.6, 0, d, look).box(u0 - 0.1, u1 + 0.1, 4.0, 4.3, 0, d + 0.1, 'dkgrey'); else f.patch(u0, u1, 4.1, 17.4, look, d); }
  for (let k = 0; k < 4; k++) for (const u of us) f.win(u, 4.9 + k * 3.35, w, 1.9, words, d + 0.05, look);
  for (const u of us) f.win(u, 18.2, w, 1.9, words, 0.12, kind === 'dark' ? look : 'greyp').win(u, 0.9, Math.max(w, 1.3), 2.4, words, 0.12, kind === 'dark' ? look : 'palep');
}
/** A long side of Icon, brick with regular windows. */
function iconSide(f) {
  if (f.L < 5) return; const n = Math.max(2, Math.round(f.L / 3.4)), o = { n, d: 0.12 };
  f.patch(-f.L / 2, f.L / 2, 0, 4.1, 'palep', 0.05).patch(-f.L / 2, f.L / 2, 17.4, 21.2, 'greyp', 0.05).row(0.7, 2.7, 2.1, 3.4, '3x2 dark bare', { ...o, look: 'palep' }).row(18.2, 1.9, 1.5, 3.4, '2x2 dark bare', { ...o, look: 'greyp' });
  for (let k = 0; k < 4; k++) f.row(4.9 + k * 3.35, 1.9, 1.5, 3.4, '2x2 dark bare', o); f.box(-f.L / 2, f.L / 2, 21, 21.5, 0, 0.9, 'dkgrey');
}

/** One side of 316 Healey: dark brick below, green siding above. bays = white bays that rise through the eaves: [[middle, width, windows]]. */
function healey(f, bays = [], wins = [], low = wins) {
  const h = f.L / 2, W = 1.35, H = 1.8, Y = [0.75, 4.0, 7.05], pane = '2x2 dark bare';
  f.patch(-h, h, 0, 3.25, 'umber', 0.04).patch(-h, h, 3.25, 9.4, 'olive', 0.04).box(-h, h, 3.2, 3.36, 0, 0.12, 'dark');
  for (const [u, w = W] of low) f.win(u, Y[0], w, H, pane, 0.08, 'umber');
  for (const [u, w = W] of wins) for (const y of Y.slice(1)) f.win(u, y, w, H, pane, 0.08, 'olive');
  for (const [u, w, at] of bays) {
    f.box(u - w / 2, u + w / 2, 0, 6.3, 0, 0.6, 'umber').box(u - w / 2, u + w / 2, 6.3, 10.75, -3.4, 0.6, 'batten').box(u - w / 2 - 0.5, u + w / 2 + 0.5, 10.75, 10.98, -4.2, 1.15, 'darkroof');
    for (const a of at) { f.win(u + a, Y[0], 1.15, H, '1x2 dark sill', 0.64, 'umber').win(u + a, Y[1], 1.15, H, '1x2 dark sill', 0.64, 'umber').win(u + a, Y[2], 1.15, H, '1x2 dark bare', 0.64, 'batten'); }
  }
}

export const TOWERS = {
  // Drawn from the picture of the design that the user supplied; the sides it does not show get the same walls without windows.
  '316 Healey': { wall: 'wood', cornice: [0.22, 0.6, 'darkroof'], faces: {
    'S#0': (f) => { // Healey Street: two white bays, the entrance between them under a flat canopy
      const ends = [[-14.4], [-10.3], [10.3], [14.4]];
      healey(f, [[-6, 4.2, [0]], [6, 4.2, [0]]], [...ends, [-2.6], [2.6]], [...ends, [2.4]]);
      f.box(-3.9, 3.9, 3.0, 3.3, 0, 1.7, 'dark').patch(-3.4, 1.0, 0, 3.0, 'dark', 0.06).win(-1.2, 0.05, 1.9, 2.4, '2x1 dark door bare', 0.1, 'dark');
    },
    'E#0': (f) => healey(f, [[0.3, 5, [-1.25, 1.25]]], [[-6, 2.4], [6.2, 1.7]]), // Fourth Street
    'N#0 W#0': (f) => healey(f),
  } },

  'HERE Champaign': { wall: 'whitepanel', faces: {
    'S#0': (f) => { // Green Street: glazed corner on the right, tower above
      patchwork(f, -25.4, f.L / 2, 14.4); glaze(f, 4, f.L / 2, 4.6, 14.0, 6, '4x4 grey blue bare', 'greyp'); glaze(f, -26, 4, 0.4, 4.0, 8, '3x2 grey blue bare', 'greyp'); glaze(f, 4, f.L / 2, 0.3, 4.0, 6, '3x2 grey blue bare', 'greyp');
      f.patch(-27.2, 4, 4.6, 14.2, 'dkgrey', 0.05); for (let i = 0; i < 8; i++) f.patch(-26.6 + i * 3.8, -25.2 + i * 3.8, 5 + (i % 2) * 3, 10 + (i % 2) * 3.8, i % 3 ? 'sky' : 'greyp', 0.08);
      f.box(-27.2, f.L / 2, 4.1, 4.6, 0, 0.5, 'whitep').box(4, f.L / 2, 14, 14.5, 0, 0.5, 'whitep').box(4, f.L / 2, 9.2, 9.5, 0.1, 0.35, 'whitep');
    },
    'E#0': (f) => { patchwork(f, -f.L / 2, 18.6, 14.4); glaze(f, -f.L / 2, 8, 4.6, 14.0, 6, '4x4 grey blue bare', 'greyp'); glaze(f, -f.L / 2, 8, 0.3, 4.0, 6, '3x2 grey blue bare', 'greyp'); f.box(-f.L / 2, 8, 4.1, 4.6, 0, 0.5, 'whitep').box(-f.L / 2, 18.6, 14, 14.5, 0, 0.5, 'whitep').box(-f.L / 2, 8, 9.2, 9.5, 0.1, 0.35, 'whitep'); },
  }, extra: (at) => { // the sides that rise from the roof terrace
    patchwork(at(-606.7, -335.6, 'W', 17.4, 75), -8.7, 8.7, 14.4); patchwork(at(-589.1, -347.4, 'N', 35.2, 75), -17.6, 17.6, 14.4);
    patchwork(at(-571.6, -356.4, 'W', 22, 75), -11, 11, 14.4); patchwork(at(-563, -367.6, 'N', 17.2, 75), -8.6, 8.6, 14.4);
  } },

  '309 Green': { wall: 'whitepanel', faces: {
    'N#0': (f) => { // Green Street: two slabs with a gap between
      for (let k = 0; k < 17; k++) { const y = 24.2 + k * 3.1;
        f.row(y + 0.1, 2.3, 2.7, 3, '3x1 dark blue bare', { from: 0.6, to: 19.2, d: 0.08 }); balcony(f, 3.4, 17.2, y, 1.6);
        f.patch(-19, -7.2, y, y + 2.5, 'dark', 0.05).box(-19.2, -7, y - 0.45, y, 0, 0.3, 'whitep').box(-19, -7.2, y + 0.05, y + 1.05, 0.15, 0.22, 'railglass'); }
      for (const u of [-19.2, -13.4, -7.2]) f.box(u - 0.25, u + 0.25, 23.5, 77, 0, 0.35, 'whitep');
    },
    'W#0': (f) => { for (let k = 0; k < 17; k++) { const y = 24.9 + k * 3.1, band = k % 6 > 1 && k % 6 < 5; f.row(y, 1.5, 0.95, 2.6, '1x2 dark blue bare', { from: -15, to: -2, n: 5, d: 0.1, look: band ? 'midgrey' : 'whitep' }).row(y, 1.5, 0.95, 2.9, '1x2 dark blue bare', { from: -2, to: 13, n: 5, d: 0.1, look: 'whitep' }); f.win(-17.8, y - 0.5, 2.6, 2.4, '2x1 dark blue bare', 0.1); } },
    'E#0': (f) => { for (let k = 0; k < 17; k++) { const y = 24.9 + k * 3.1, a = -13 + ((k * 7) % 5) * 1.6; f.row(y, 1.5, 0.95, 3.0, '1x2 dark blue bare', { from: -10, to: 15, n: 8, d: 0.1, look: 'whitep' }).patch(a + 2, a + 9, y - 1.1, y - 0.5, 'greyl', 0.06).patch(a + 12, a + 20, y + 1.9, y + 2.3, 'greyl', 0.06).win(17.8, y - 0.6, 2.5, 2.5, '2x1 dark blue bare', 0.12); if (k > 8) f.patch(-13, -10.8, y - 0.7, y + 1.7, 'dark', 0.08); } },
  }, extra: (at) => {
    const w1 = at(-624.9, -273.6, 'S', 6, 77), w2 = at(-614.8, -271.3, 'S', 14.2, 77), e = at(-595.3, -272.7, 'S', 13.4, 76.6); for (const f of [w1, w2, e]) f.fill(23.4, 77);
    const inner = at(-607.5, -288.5, 'E', 33, 77), back = at(-601.8, -288.5, 'W', 33, 77); back.fill(23.4, 76.5);
    for (let k = 0; k < 17; k++) { const y = 24.2 + k * 3.1;
      w1.win(0, y + 0.1, 5, 2.4, '4x2 dark blue bare', 0.08); w2.row(y + 0.1, 2.3, 3.0, 3.4, '3x1 dark blue bare', { n: 4, d: 0.08 }); balcony(w2, -6.9, 6.9, y, 2);
      inner.win(-13.9, y + 0.1, 3, 2.3, '2x1 dark blue bare', 0.1).win(-9.5, y + 0.7, 1, 1.6, '1x2 dark blue bare', 0.1).win(9.5, y + 0.7, 1, 1.6, '1x2 dark blue bare', 0.1).win(13.4, y + 0.7, 1, 1.6, '1x2 dark blue bare', 0.1);
      if (k > 8) { e.patch(-6.2, -2, y, y + 2.55, 'dark', 0.05).patch(-1.3, 6.2, y, y + 2.55, 'dark', 0.05).box(-6.2, -2, y + 0.05, y + 1.05, 0.1, 0.18, 'railglass').box(-1.3, 6.2, y + 0.05, y + 1.05, 0.1, 0.18, 'greyl'); }
      else { e.win(3.8, y + 0.1, 4.8, 2.4, '4x2 dark blue bare', 0.08).row(y + 0.1, 2.3, 3.2, 3.8, '3x1 dark blue bare', { n: 2, from: -6.4, to: 1.2, d: 0.08 }); balcony(e, -6.6, 2.4, y, 1.9); } }
  } },

  'The Tower at Third': { wall: 'bronzepanel', faces: { 'N S E W NE SE SW NW': bronze }, extra: (at) => { const f = at(-666.9, -207.2, [-0.95, 0.31], 10.4, 64.5); f.fill(5, 64.6); bronze(f); } }, // one side stands back behind a low annex

  'Burnham 310': { wall: 'greypanel', faces: {
    'N#0': (f) => { f.box(5.4, f.L / 2, 0, 15.2, 0, 0.12, 'rustp'); for (let k = 0; k < 4; k++) f.win(-4.6, 1.2 + k * 3.6, 1.9, 1.9, '2x2 white bare', 0.12).win(1.2, 1.2 + k * 3.6, 1.9, 1.9, '2x2 white bare', 0.12); },
    'W#0': (f) => { for (let k = 0; k < 4; k++) f.row(1.1 + k * 3.6, 1.9, 1.7, 3.6, '2x2 white bare', { n: 11, d: 0.1 }); for (const u of span(4, 10.8)) f.box(u - 1.7, u + 1.7, 0, 15.3, 0, 0.09, 'midgrey'); },
    'E#0': (f) => { for (let k = 0; k < 4; k++) f.row(1.1 + k * 3.6, 1.9, 1.7, 3.6, '2x2 white bare', { from: -17, to: 14, d: 0.1 }); },
    'N>3': (f) => { burnham(f); if (f.z0 < -613.55 && f.x0 > -601) f.patch(-f.L / 2, -f.L / 2 + 1.6, 0, 61, 'rustp', 0.16); },
    'E#1': (f) => f.patch(-f.L / 2, f.L / 2, 0, 61, 'rustp', 0.06),
    'S#5': (f) => { f.patch(-f.L / 2, -0.4, 0, 60, 'silverp', 0.08); stack(f, [1.6], 2.4, 2.4, 0.6, 18, 3.33, '2x2 white blue bare', 'silverp'); },
    'S#4': () => {}, 'S>3': (f) => burnham(f), 'W<5': (f) => f.patch(-f.L / 2, f.L / 2, 0, 60, 'silverp', 0.08),
  }, extra: (at) => { // the orange lift shaft and the silver fin at the west end
    at(-672.2, -613.5, 'N', 8.8, 64.5).fill(15, 64.4).patch(-4.4, 4.4, 15, 64.4, 'rustp', 0.06); const w = at(-676.7, -608.6, 'W', 9.6, 64.5); w.fill(15, 64.4).patch(-4.8, 4.8, 15, 64.4, 'rustp', 0.06);
    stack(w, [4.1], 0.8, 2.0, 16, 14, 3.33, '1x2 dark bare', 'rustp'); w.box(4.9, 5.6, 0, 67.5, -8, 2.4, 'silverp');
  } },

  'Illini Tower': { wall: 'concrete', same: 'west', faces: {
    'E#1': (f) => illini(f, 2, 5, 15), 'E#2': (f) => illini(f, 1, 5, 15), 'N#0': (f) => ribs(f, 5.2), 'S#0': (f) => ribs(f, 5.2),
    'E#0': (f) => f.row(0.6, 3.2, 2.6, 3.2, '2x2 dark bare', { d: 0.1 }).box(-f.L / 2, f.L / 2, 4.5, 5.2, 0, 0.6, 'concrete'),
  }, extra: (at) => { illini(at(-429.9, 107, 'E', 33.5, 49.5), 5, 5, 15, 2.9, [-6.7]); illini(at(-456.6, 107, 'W', 27, 49.5), 4, 5, 15, 2.9, [6.7]); illini(at(-454.4, 85.6, 'W', 15.6, 49.5), 2, 5, 15); illini(at(-454.4, 126.6, 'W', 12, 49.5), 2, 5, 15); } },

  'Bromley Hall': { wall: 'whitepanel', same: 'east', faces: {
    'E#0': (f) => { strips(f, span(14, 4.1).map((u) => u + 5.6), 6.3, 13); f.patch(-f.L / 2, f.L / 2, 0, 5.4, 'stone', 0.05); },
    'W#0': (f) => { f.patch(-f.L / 2, f.L / 2, 0, 5.6, 'stone', 0.05).patch(-f.L / 2 + 1, 8, 0, 4.4, 'dark', 0.08); f.box(-f.L / 2 + 1, 8, 4.2, 5.6, 0, 0.3, 'buff'); for (let u = -f.L / 2 + 2; u < 8; u += 1.9) f.box(u - 0.12, u + 0.12, 0.2, 4.2, 0.08, 0.35, 'white'); },
    'S#0': (f) => { f.patch(-f.L / 2, f.L / 2, 0, 5.6, 'stone', 0.05); for (const c of [-4, 9]) { f.patch(c - 4, c + 4, 0.6, 4.2, 'dark', 0.08); for (let u = c - 4; u <= c + 4; u += 1.6) f.box(u - 0.12, u + 0.12, 0.6, 4.4, 0.08, 0.4, 'white'); } },
  }, extra: (at) => { const w = at(-661.9, 35, 'W', 59, 40), s = at(-652.3, 65.4, 'S', 18.8, 40), n = at(-652.3, 5.2, 'N', 18.8, 40); for (const f of [w, s]) f.fill(5.6, 40.2); strips(w, span(14, 4.1), 6.3, 13); strips(s, [-0.6, 4.6], 6.3, 13); void n; } },

  'Seven07': { wall: 'navypanel', faces: { 'E#0': (f) => { // the corner of Fourth and John
    f.patch(-1.5, 10.7, 11.3, 45.2, 'whitep', 0.06).patch(-4.3, -2.2, 11.3, 45.2, 'dkgrey', 0.05);
    for (let k = 0; k < 11; k++) { const y = 11.9 + k * 3.08;
      for (const [u, w, x] of [[-16, 0.9], [-11, 1.6], [-8.4, 1.6], [-5.6, 0.9], [-3.2, 1.0, 'dkgrey'], [0.6, 2.2, 'whitep'], [4.6, 2.2, 'whitep'], [8.9, 2.4, 'whitep'], [14.3, 2.3], [16.9, 1.2]]) f.win(u, y, w, 2.0, w > 1.4 ? '2x2 dark blue bare' : '1x2 dark blue bare', 0.12, x ?? 'navy');
      for (const u of [2.6, 6.7]) f.patch(u - 0.3, u + 0.3, y + 0.5, y + 1.5, 'dkgrey', 0.1); }
    glaze(f, 0.2, 10, 4.6, 10.6, 3, '4x3 dark blue bare', 'navy'); glaze(f, 13.4, 18.2, 4.6, 10.6, 1, '3x3 dark blue bare', 'navy'); glaze(f, -15.6, -11.6, 4.6, 10.2, 1, '4x3 dark bare', 'navy');
    glaze(f, -1.4, 9.6, 0.5, 3.6, 4, '3x1 dark bare', 'dkgrey'); glaze(f, 13.4, 18.2, 0.3, 3.7, 1, '3x2 dark bare', 'navy'); f.win(11.4, 0.05, 2.2, 3.2, '2x2 dark bare', 0.12, 'navy').patch(-18.4, -2.6, 0, 3.8, 'whitep', 0.06).box(9.4, 18.4, 3.9, 4.4, 0, 0.6, 'navy');
    f.box(10.2, 14.6, 4.45, 5.15, 0.5, 0.62, 'white');
  } } },

  'The Dean': { wall: 'greypanel', faces: {
    'W#0': (f) => { // facing the plaza; Green Street corner on the left
      const a = -f.L / 2; deanBase(f); dean(f, 'grey', a, a + 6, 1, { fins: [a + 0.6, a + 1.7, a + 4.4, a + 5.5] }); dean(f, 'dark', a + 6, a + 18, 3); dean(f, 'red', a + 18, a + 55, 8); dean(f, 'dark', a + 55, a + 58.4, 0); dean(f, 'red', a + 58.4, a + 62.4, 1); dean(f, 'dark', a + 62.4, a + 70, 2); dean(f, 'grey', a + 70, -a, 1);
      f.box(a + 1.2, a + 4.9, 52.4, 55.4, 0.1, 0.5, 'whitep');
    },
    'N#0': (f) => { deanBase(f); dean(f, 'grey', -f.L / 2, f.L / 2, 5, { w: 1.5 }); },
    'E#0': (f) => { const a = -f.L / 2; deanBase(f); dean(f, 'grey', a, a + 9, 3); dean(f, 'dark', a + 9, a + 23, 4); dean(f, 'red', a + 23, -a, 6); },
    'S#0': (f) => { deanBase(f); dean(f, 'grey', 1.6, f.L / 2, 1, { fins: [2.4, 3.6, 4.8, 6.8] }); dean(f, 'dark', -5.4, 1.6, 2); dean(f, 'red', -f.L / 2, -5.4, 1); },
    'S#1 N#1 E#1': (f) => deanBase(f),
  } },

  'Hub Champaign Daniel': { wall: 'greypanel', height: 19.5, faces: { 'S#0': (f) => { // brick frames with a glass storey on top; two glass towers stand on it (extra)
    const n = 10, p = f.L / n; f.patch(-f.L / 2, f.L / 2, 0, 15.6, 'redb', 0.05); glaze(f, -f.L / 2, f.L / 2, 16, 19.2, 20, '2x2 dark blue bare');
    for (const [y, h] of [[0.4, 3.7], [5.2, 3.9], [10.2, 4.3]]) f.row(y, h, p - 1.5, p, '4x3 dark blue bare', { n, d: 0.12, look: 'redb' }); f.box(-f.L / 2, f.L / 2, 15.4, 15.9, 0, 0.4, 'dkgrey').box(-f.L / 2, f.L / 2, 4.3, 4.8, 0, 0.35, 'palep');
  } }, extra: (at, k, box) => {
    for (const [x, w] of [[-236.8, 21.5], [-197.6, 22]]) { // widths judged from the photo: this building is newer than the lidar scan
      k.add(box(w, 23.2, 26).translate(x, 31.1, -90.2), 'dkgrey'); const f = at(x, -77.1, 'S', w, 42.7);
      f.patch(-w / 2, w / 2, 19.6, 20.6, 'dark', 0.06); for (let i = 0; i < 7; i++) f.row(20.9 + i * 3.1, 2.2, w / 3 - 1.1, w / 3, '5x2 dark blue bare', { n: 3, d: 0.12, look: 'dkgrey' }); for (let i = 0; i <= 3; i++) f.box(-w / 2 + (i * (w - 0.8)) / 3, -w / 2 + 0.8 + (i * (w - 0.8)) / 3, 19.6, 42.6, 0, 0.45, 'palep');
    }
    k.add(box(61, 20.6, 21).translate(-217.4, 29.8, -112.6), 'greyp'); const b = at(-216.8, -102, 'S', 16.5, 40); for (let i = 0; i < 6; i++) b.row(20.6 + i * 3.1, 1.9, 1.3, 2.3, '1x2 dark blue bare', { n: 7, d: 0.1, look: 'greyp' });
  } },

  'Park Place Tower': { wall: 'brick', faces: {
    'S#0': (f) => { f.patch(-f.L / 2, f.L / 2, 0, 5.4, 'palep', 0.05); glaze(f, -17.5, -5.5, 0.4, 3.1, 4, '2x1 dark bare', 'palep'); glaze(f, 5.5, 17.5, 0.4, 3.1, 4, '2x1 dark bare', 'palep'); f.arcade(-4.6, 4.6, 0, 5.8, [[-2.7, 1.8, 3.2, 1], [0, 1.8, 3.2, 1], [2.7, 1.8, 3.2, 1]], 0.5, 1.4, 'brick').patch(-4.6, 4.6, 0, 3.4, 'dark', 0.1).box(-5.6, 5.6, 6.0, 6.5, 0, 2, 'plum'); },
  }, extra: (at) => {
    for (const [z, d] of [[-322.7, 'S'], [-366.9, 'N']]) { const f = at(d === 'S' ? -808.6 : -807.2, z, d, 9, 34); f.fill(5, 34); parkPlace(f, -4.2, 4.2, 6.8, 8, 3.05); f.slab([[-5.6, 32.2], [5.6, 32.2], [4.2, 33.6], [2, 34.6], [0, 35], [-2, 34.6], [-4.2, 33.6]], -3, 2.2, 'plum'); }
    for (const [x, d] of [[-789.7, 'E'], [-827.6, 'W']]) for (const z of [-352, -334.5]) { const f = at(x, z, d, 13, 29.5); f.fill(5, 29.2); parkPlace(f, -3, 3, 6.8, 7, 3.05); }
  } },

  'Green Street Towers': { wall: 'taupe', faces: { 'S#0': (f) => { // two storeys of brick, stone piers and shops on Green Street
    const n = 9, p = f.L / n; f.patch(-f.L / 2, f.L / 2, 0, 8, 'orangeb', 0.05).patch(-f.L / 2, f.L / 2, 0, 3.4, 'dark', 0.07); glaze(f, -f.L / 2 + 0.6, f.L / 2 - 0.6, 0.3, 3.1, n * 2, '2x1 dark bare', 'dark'); f.row(5.0, 1.7, 2.3, p, '3x2 dark bare', { n, d: 0.12, look: 'orangeb' });
    f.box(-f.L / 2, f.L / 2, 3.4, 4.2, 0, 0.5, 'palep').box(-f.L / 2, f.L / 2, 7.2, 8.2, 0, 0.5, 'palep'); for (let i = 0; i <= n; i++) f.box(-f.L / 2 + i * p - 0.45, -f.L / 2 + i * p + 0.45, 0, 7.3, 0, 0.45, 'palep');
  } }, extra: (at) => {
    for (const [x, w, n] of [[-222.4, 14.6, 2], [-194.6, 28, 4]]) { const f = at(x, -333.2, 'S', w, 26.2), p = w / n; f.fill(8, 26.4);
      for (let i = 0; i < n; i++) { const c = -w / 2 + (i + 0.5) * p; f.box(c - 2, c + 2, 8, 25.6, 0, 0.8, 'taupe').box(c - 2.5, c - 1.9, 8, 26.4, 0, 1.1, 'palep').box(c + 1.9, c + 2.5, 8, 26.4, 0, 1.1, 'palep'); for (let k = 0; k < 6; k++) f.win(c, 9.2 + k * 2.85, 2.5, 1.7, '3x2 white sill', 0.85, 'taupe').win(c + p / 2 - 0.55, 9.2 + k * 2.85, 0.8, 1.6, '1x2 dark bare', 0.1, 'taupe'); }
      f.box(-w / 2, w / 2, 25.9, 26.5, 0, 0.5, 'palep'); }
  } },

  'Octave': { wall: 'greypanel', faces: {
    'W#0': (f) => {
      const h = f.L / 2, y = (k) => 4.9 + (k - 1) * 3.15; if (f.z0 < -830) { f.patch(-h, h, 0, 4, 'brownb', 0.05); return; } // the block behind: only its colours show in the photo
      // 210 South Fourth Street: brick shops, white left half, grey right half, dark corner, orange frame over three floors
      f.patch(-h, -3.6, 4.2, 23.4, 'whitep', 0.05).patch(-3.6, 0, 4.2, 23.4, 'whitep', 0.05).patch(0, h - 4.2, 4.2, 23.4, 'greyp', 0.05).patch(h - 4.2, h, 4.2, 23.4, 'midgrey', 0.05);
      f.patch(-h, h, 0, 4, 'brownb', 0.05); glaze(f, -h + 0.6, h - 0.6, 0.4, 3.2, 7, '4x1 dark bare', 'brownb'); f.box(-h, h, 3.7, 4.1, 0, 1.5, 'dkgrey');
      for (let k = 1; k <= 6; k++) { f.win(-h + 2.3, y(k), 1.7, 1.7, '2x2 white bare', 0.12, 'whitep').win(h - 2.1, y(k), 2.6, 1.7, '3x2 white bare', 0.12, 'midgrey').win(-1.8, y(k), 1.4, 1.5, '2x1 dark bare', 0.12, 'whitep');
        if (k < 3 || k > 5) f.win(-h + 6.2, y(k), 2.6, 1.7, '3x2 white bare', 0.12, 'whitep').win(-5.4, y(k), 1.7, 1.7, '2x2 white bare', 0.12, 'whitep').win(2.4, y(k), 1.7, 1.7, '2x2 white bare', 0.12, 'greyp').win(6, y(k), 1.7, 1.7, '2x2 white bare', 0.12, 'greyp');
        else f.patch(-h + 4.4, h - 5.2, y(k) - 0.9, y(k) + 2.2, 'midgrey', 0.08).row(y(k), 1.75, 2.6, 3.1, '3x1 white bare', { n: 2, from: -h + 4.6, to: -3.7, d: 0.14, look: 'midgrey' }).row(y(k), 1.75, 2.6, 3.1, '3x1 white bare', { n: 2, from: 0.3, to: h - 5.4, d: 0.14, look: 'midgrey' }).box(-3.4, -0.2, y(k) - 1.1, y(k) - 0.7, 0, 0.7, 'rustp'); }
      const a = -h + 4.2, b = h - 5, lo = y(3) - 1.1, hi = y(5) + 2.4; f.box(a, b, lo - 0.6, lo, 0, 0.75, 'rustp').box(a, b, hi, hi + 0.6, 0, 0.75, 'rustp'); for (const u of [a, -3.6, 0, b - 0.6]) f.box(u, u + 0.6, lo, hi, 0, 0.75, 'rustp');
      f.box(-1, 5, 4.2, 5.1, 1.3, 1.45, 'whitep').box(0.2, h, 23, 23.7, 0, 1.0, 'midgrey');
    },
    'S#1 S#2 S#3': (f) => { // White Street side of the same block: dark corner, white shaft, orange-red bay
      if (f.z0 < -830) return; const h = f.L / 2, y = (k) => 4.9 + (k - 1) * 3.15, red = f.L > 15;
      f.patch(-h, h, 0, 4, 'brownb', 0.05); glaze(f, -h + 0.5, h - 0.5, 0.4, 3.2, Math.max(1, Math.round(f.L / 4)), '4x1 dark bare', 'brownb'); f.patch(-h, h, 4, 23.3, f.L < 9 ? 'whitep' : 'midgrey', 0.05); if (red) f.box(-4, 4, 4.2, 20.6, 0, 0.6, 'rustp');
      for (let k = 1; k <= 6; k++) if (red) f.win(-7.4, y(k), 1.7, 1.7, '2x2 white bare', 0.12, 'midgrey').win(7.4, y(k), 1.7, 1.7, '2x2 white bare', 0.12, 'midgrey').win(-1.9, y(k), 1.9, 1.7, '2x2 white bare', k < 6 ? 0.66 : 0.12, k < 6 ? 'rustp' : 'midgrey').win(1.9, y(k), 1.9, 1.7, '2x2 white bare', k < 6 ? 0.66 : 0.12, k < 6 ? 'rustp' : 'midgrey'); else if (f.L > 9) f.win(-h + 1.8, y(k), 2.2, 1.7, '3x2 white bare', 0.12, 'midgrey').win(2.4, y(k), 1.7, 1.7, '2x2 white bare', 0.12, 'midgrey');
    },
  } },

  'Icon': { wall: 'brick', faces: {
    'N#1': (f) => { icon(f, 'brick', -4.7, -1.7, [-3.4]); icon(f, 'bay', -1.7, 2, [0.1], 1.8); icon(f, 'brick', 2, 4.7, [3.3]); f.box(-5.6, 4.9, 21, 21.6, 0, 1.2, 'dkgrey'); },
    'N#2': (f) => { icon(f, 'dark', -2.2, 2.2, [-1.1, 1.1], 1.5); f.box(-1.6, 1.6, 4.3, 5.1, 0.4, 0.55, 'whitep').box(-2.2, 2.2, 3.6, 4, 0, 1, 'dkgrey'); },
    'N#0': (f) => { icon(f, 'brick', -8.4, -3.8, [-7.2, -5]); icon(f, 'bay', -3.8, 2.9, [-2.2, 1], 1.9); icon(f, 'brick', 2.9, 8.4, [4.1, 6.6]); f.box(-8.6, 9.3, 21, 21.6, 0, 1.2, 'dkgrey'); },
    'E>5': iconSide,
  } },

  'The Suites at Third': { wall: 'greypanel', faces: {
    'E#0': (f) => { // Third Street
      const fh = 3.55; f.patch(-f.L / 2, f.L / 2, 0, 4.4, 'redb', 0.05).box(-f.L / 2 - 0.4, f.L / 2 + 0.6, 4.4, 5.0, 0, 1.5, 'silverp'); f.box(-9.7, -3.9, 5, 25.6, 0, 1.0, 'silverp').box(2.6, 8.4, 5, 23, 0, 0.8, 'silverp').box(-12.4, -2.6, 25.8, 26.4, -8, 2.2, 'silverp');
      for (let k = 0; k < 5; k++) { const y = 5.8 + k * fh; f.win(-6.8, y, 4.6, 2.8, '4x3 dark blue bare', 1.05, 'silverp').win(5.5, y, 4.4, 2.7, '4x3 white blue bare', 0.85, 'silverp').win(0.6, y + 0.5, 1.2, 1.7, '2x2 white bare', 0.1).win(10.4, y + 0.5, 1.2, 1.7, '2x2 white bare', 0.1); }
      glaze(f, -9.6, -7, 0.3, 3.8, 1, '3x2 dark bare', 'redb'); glaze(f, -5.6, -3, 0.1, 3.8, 1, '3x2 white bare', 'redb'); glaze(f, -1.2, 2, 0.8, 3.5, 1, '4x2 dark bare', 'redb'); glaze(f, 3.4, 7.2, 0.8, 3.5, 1, '4x2 dark bare', 'redb'); glaze(f, 8.8, 11.6, 0.3, 3.5, 1, '3x2 dark bare', 'redb');
    },
    'N#0': (f) => { // the alley side: a pale end bay, then navy blocks stepping back
      f.patch(-f.L / 2, f.L / 2, 0, 4.4, 'redb', 0.05); f.row(1.2, 2.0, 1.2, 3.4, '1x3 dark bare', { d: 0.12, look: 'redb', from: -30 }); f.patch(-f.L / 2, -30, 4.4, 22.4, 'silverp', 0.05).patch(-30, -2.5, 4.4, 22, 'navy', 0.05).patch(19, 32, 4.4, 22, 'navy', 0.05);
      for (let k = 0; k < 5; k++) { const y = 6.3 + k * 3.55; f.win(-32.4, y, 1.5, 1.7, '2x2 white bare', 0.12, 'silverp').row(y, 1.7, 1.2, 3.6, '2x2 white bare', { from: -29, to: -3, d: 0.12, look: 'navy' }).row(y, 1.7, 1.2, 3.6, '2x2 white bare', { from: 20, to: 31, d: 0.12, look: 'navy' }); }
    },
  } },

  '1008 S 4th': { wall: 'whitepanel', faces: {
    'W#0': (f) => { // Fourth Street
      f.patch(-f.L / 2, f.L / 2, 0, 3.7, 'brownb', 0.05).patch(-11, -7.6, 3.7, 17, 'brownb', 0.06).patch(-7.6, 8.6, 3.7, 16.8, 'brownb', 0.06).patch(-f.L / 2, -11, 3.7, 17, 'greyl', 0.05).box(-9.8, -9.2, 7, 14.5, 0.1, 0.25, 'whitep');
      for (let k = 0; k < 4; k++) { const y = 4.7 + k * 3.35; f.win(-19.4, y, 0.95, 1.8, '1x2 white bare', 0.1, 'greyl').win(-16.8, y, 0.95, 1.8, '1x2 white bare', 0.1, 'greyl').win(-13.2, y, 1.9, 1.8, '2x2 white bare', 0.1, 'greyl').win(12.6, y, 1.9, 1.9, '2x2 white bare', 0.1).win(18, y + 0.35, 2.2, 1.9, '2x2 white bare', 0.1);
        for (const u of span(4, 4.05)) f.win(u + 0.5, y - 0.85, 2.2, 2.5, '3x1 white bare', 0.12, 'brownb').box(u - 1.4, u + 2.2, y - 1.15, y - 0.9, 0, 1.6, 'dark').box(u - 1.4, u + 2.2, y + 0.1, y + 0.2, 1.5, 1.6, 'dark').box(u - 1.4, u + 2.2, y - 0.4, y - 0.32, 1.52, 1.58, 'dark'); }
      for (const u of span(5, 4.05)) f.box(u - 0.25 + 0.5, u + 0.25 + 0.5, 3.7, 17.3, 0, 1.7, 'dark'); for (const u of span(4, 4.05)) f.box(u - 1.5, u + 2.5, 17, 17.4, 0, 1.9, 'dark'); f.row(0.4, 2.6, 2.4, 4.4, '3x2 white bare', { from: -6, to: 20, d: 0.12, look: 'brownb' });
    },
    'S#0': (f) => { f.patch(-f.L / 2, f.L / 2, 0, 3.7, 'brownb', 0.05); for (let k = 0; k < 4; k++) f.row(4.7 + k * 3.35, 1.8, 1.0, 3.1, '1x2 white bare', { n: 8, from: -17, to: 8, d: 0.1 }); },
  } },
};
