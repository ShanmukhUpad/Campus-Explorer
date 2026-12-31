// The plan: nothing but the list of changes against today's campus. Real data is never overwritten, so "Today" is always one
// click away, and a plan is small enough to fit in a link.
//
//   { v: 1, name, b: { building id: record }, n: { intersection id: record }, s: { street id: record } }
//
// Building record: x, z moved (m) · r turned (degrees) · w, d stretched · f floors · gone · name, use.
// New ones have ids starting with "+", and say what they are: copy (id of a real building) or ring (their footprint).
// Intersection record: px, pz where it stands now · c corner radius · ctl signal, all, stop or none · zebra 1 or 0.
// Street record: gone · name · x its strips [[type, width, direction], ...] · mid [x, z] how far its middle is pushed.
// New streets run from one intersection to another; copy says which real street they are part of, line how they run.
//
// Records are never edited in place: every change makes a new state and undo goes back to the old one.

const EMPTY = Object.freeze({ v: 1, name: '', b: Object.freeze({}), n: Object.freeze({}), s: Object.freeze({}) });
export const PARTS = ['b', 'n', 's'];
export const isEmpty = (s) => PARTS.every((p) => !Object.keys(s[p]).length);

const DEFAULTS = { x: 0, z: 0, r: 0, w: 1, d: 1 };
const DIGITS = { x: 2, z: 2, r: 1, w: 4, d: 4 };
/** Rounds numbers to what a hand can mean, drops what equals the default, and returns null when nothing is left. */
export function tidy(rec, base = {}) {
  const out = {};
  for (const [k, v] of Object.entries(rec)) {
    if (v === undefined || v === null || v === false) continue;
    let x = v === true ? 1 : v;
    if (k in DIGITS && typeof v === 'number') { x = k === 'r' ? ((((v % 360) + 540) % 360) - 180) : v; x = Number(x.toFixed(DIGITS[k])); if (x === -180) x = 180; }
    if (x === DEFAULTS[k] || x === base[k]) continue;
    out[k] = Object.is(x, -0) ? 0 : x;
  }
  return Object.keys(out).length ? Object.freeze(out) : null;
}

/** Checks a plan that came from a link or a file: anything unexpected is dropped, never trusted. */
export function sanitize(raw) {
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const flat = (r, max) => Array.isArray(r) && r.length >= 4 && r.length <= max && r.length % 2 === 0 && r.every((v) => num(v, -3000, 3000));
  const text = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').slice(0, n) : undefined);
  const id = (k) => typeof k === 'string' && k.length < 40 && /^[+\-\d.,#a-z]+$/i.test(k) && k !== '__proto__';
  if (!raw || typeof raw !== 'object' || raw.v !== 1) return null;
  const out = { v: 1, name: text(raw.name, 80) ?? '', b: {}, n: {}, s: {} };
  for (const [k, r] of Object.entries(raw.b ?? {})) {
    if (!id(k) || !r || typeof r !== 'object') continue;
    const o = {};
    if (num(r.x, -3000, 3000)) o.x = r.x; if (num(r.z, -3000, 3000)) o.z = r.z; if (num(r.r, -360, 360)) o.r = r.r;
    if (num(r.w, 0.02, 50)) o.w = r.w; if (num(r.d, 0.02, 50)) o.d = r.d;
    if (num(r.f, 1, 120)) o.f = Math.round(r.f); if (r.gone) o.gone = 1;
    if (text(r.name, 80)) o.name = text(r.name, 80);
    if (['academic', 'residential', 'commercial', 'civic', 'parking', 'other'].includes(r.use)) o.use = r.use;
    if (k[0] === '+') { if (id(r.copy) && r.copy[0] !== '+') o.copy = r.copy; else if (flat(r.ring, 400) && r.ring.length >= 6) o.ring = r.ring.slice(); else continue; }
    const t = tidy(o); if (t) out.b[k] = t;
  }
  for (const [k, r] of Object.entries(raw.n ?? {})) {
    if (!id(k) || !r || typeof r !== 'object') continue;
    const o = {};
    if (num(r.px, -3000, 3000) && num(r.pz, -3000, 3000)) { o.px = r.px; o.pz = r.pz; }
    if (num(r.c, 0, 30)) o.c = r.c; if (['signal', 'all', 'stop', 'none'].includes(r.ctl)) o.ctl = r.ctl; if (r.zebra === 0 || r.zebra === 1) o.zebra = r.zebra;
    if (k[0] === '+' && !('px' in o)) continue;
    if (Object.keys(o).length) out.n[k] = Object.freeze(o);
  }
  for (const [k, r] of Object.entries(raw.s ?? {})) {
    if (!id(k) || !r || typeof r !== 'object') continue;
    const o = {};
    if (r.gone) o.gone = 1; if (id(r.from)) o.from = r.from; if (id(r.to)) o.to = r.to; if (text(r.name, 60)) o.name = text(r.name, 60);
    if (Array.isArray(r.mid) && r.mid.length === 2 && r.mid.every((v) => num(v, -3000, 3000))) o.mid = r.mid.slice(); if (flat(r.line, 400)) o.line = r.line.slice(); if (id(r.copy) && r.copy[0] !== '+') o.copy = r.copy;
    if (Array.isArray(r.x) && r.x.length > 0 && r.x.length <= 24 && r.x.every((p) => Array.isArray(p) && typeof p[0] === 'string' && /^[ltubpmhsg]$/.test(p[0]) && num(p[1], 0.2, 40) && (p[2] === undefined || p[2] === 1 || p[2] === -1))) o.x = r.x.map((p) => p.slice(0, 3));
    if (k[0] === '+' && !(o.from && o.to)) continue;
    if (Object.keys(o).length) out.s[k] = Object.freeze(o);
  }
  return out;
}

/** The plan with undo, redo and autosave. `storage` is localStorage in the browser, or nothing in tests. */
export function createModel({ storage = null, key = 'campus-plan' } = {}) {
  let state = EMPTY, past = [], future = [], lastTag = null;
  const listeners = new Set();
  const tell = (why) => { try { isEmpty(state) && !state.name ? storage?.removeItem(key) : storage?.setItem(key, JSON.stringify(state)); } catch {} for (const f of listeners) f(state, why); };
  const go = (next, why, tag) => {
    if (next === state) return;
    // Quick repeats of the same change (typing a number, holding +) are one step to undo.
    if (!tag || tag !== lastTag) past.push(state);
    if (past.length > 200) past.shift();
    lastTag = tag ?? null; future = []; state = Object.freeze(next); tell(why);
  };
  const model = {
    get state() { return state; },
    get empty() { return isEmpty(state); },
    get canUndo() { return past.length > 0; },
    get canRedo() { return future.length > 0; },
    /** Whether undo can bring back exactly this state. */
    canReturnTo(s) { return past.includes(s); },
    on(f) { listeners.add(f); return () => listeners.delete(f); },
    /** Sets several records at once, as one undo step: [[part, id, record or null], ...]. */
    set(changes, tag) {
      const next = { ...state }; let same = true;
      for (const [part, id, rec] of changes) {
        if (JSON.stringify(next[part][id] ?? null) === JSON.stringify(rec ?? null)) continue;
        same = false;
        const map = { ...next[part] };
        if (rec) map[id] = Object.freeze(rec); else delete map[id];
        next[part] = Object.freeze(map);
      }
      if (!same) go(next, 'edit', tag);
    },
    rename(name, tag = 'name') { if (name !== state.name) go({ ...state, name }, 'edit', tag); },
    undo() { if (!past.length) return false; future.push(state); state = past.pop(); lastTag = null; tell('undo'); return true; },
    redo() { if (!future.length) return false; past.push(state); state = future.pop(); lastTag = null; tell('redo'); return true; },
    clear() { if (!isEmpty(state)) go({ ...EMPTY, name: '' }, 'clear'); },
    /** Opens a plan from a link, a file or the last visit. Can be undone, like everything else. */
    open(raw) { const s = sanitize(raw); if (!s) return false; go(s, 'open'); return true; },
    restore() { try { const s = sanitize(JSON.parse(storage?.getItem(key) ?? 'null')); if (s && !isEmpty(s)) { state = Object.freeze(s); tell('open'); return true; } } catch {} return false; },
    newId(part) { let i = 1; while (state[part][`+${i}`]) i++; return `+${i}`; },
  };
  return model;
}
