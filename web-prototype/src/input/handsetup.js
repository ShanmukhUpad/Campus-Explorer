// The short setup of hand control: point at nine dots, then pinch twice. fingeraim.js does the working out; this is what the person sees.
// Afterwards the pointer sits where the finger covers the screen. The result is kept in this browser, for this camera and screen.

import { createSetup, DOTS } from './fingeraim.js';

const STORE = 'campus-hands', PATIENCE = 12; // s before a dot that does not work is left out
const read = () => { try { return JSON.parse(localStorage.getItem(STORE)) ?? {}; } catch { return {}; } };

export function createHandSetup({ rules, camera, onDone }) {
  const aim = rules.aim, limits0 = { ...rules.cfg }; let box = null, dot, ring, title, note, run = null, at = 0, step = -1, result = null;
  const key = () => `${camera()}|${screen.width}x${screen.height}@${screen.availLeft ?? 0},${screen.availTop ?? 0}`;

  // Where the page lies on the screen. The browser tells exactly with every mouse move; until then it is worked out from the window.
  let shift = null;
  const place = () => {
    const x = shift?.x ?? window.mozInnerScreenX ?? screenX + (outerWidth - innerWidth) / 2, y = shift?.y ?? window.mozInnerScreenY ?? screenY + (outerHeight - innerHeight);
    Object.assign(aim.screen, { w: innerWidth, h: innerHeight, cx: (screen.left ?? screen.availLeft ?? 0) + screen.width / 2 - x, cy: (screen.top ?? 0) - y });
  };
  window.addEventListener('pointermove', (e) => { if (e.isTrusted && e.pointerType === 'mouse') { shift = { x: e.screenX - e.clientX, y: e.screenY - e.clientY, at: `${screenX},${screenY},${outerWidth},${outerHeight},${innerWidth},${innerHeight}` }; place(); } }, { passive: true });
  const check = () => { if (shift && shift.at !== `${screenX},${screenY},${outerWidth},${outerHeight},${innerWidth},${innerHeight}`) shift = null; place(); }; // the window was moved or resized

  function stop() { box?.remove(); box = null; run = null; }
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box) { stop(); onDone(null); } });
  const api = {
    get on() { return !!box; }, get result() { return result; }, check,
    /** Uses what was measured before with this camera and screen, if anything. */
    recall() { const s = read()[key()]; result = null; Object.assign(rules.cfg, limits0); if (!aim.load(s?.p)) return false; if (s.limits) Object.assign(rules.cfg, s.limits); result = { off: s.off }; return true; },
    start() {
      stop(); check(); run = createSetup(aim); step = -1;
      box = document.createElement('div'); box.id = 'practice-box'; box.className = 'setup';
      box.innerHTML = '<div class="panel practice-head"><div><b></b><p class="muted"></p></div><button>Cancel</button></div><div class="setup-dot"><svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="34"/><circle class="k" cx="40" cy="40" r="34" pathLength="1"/></svg></div>';
      document.body.append(box); title = box.querySelector('b'); note = box.querySelector('p'); dot = box.querySelector('.setup-dot'); ring = box.querySelector('.k');
      box.querySelector('button').addEventListener('click', () => { stop(); onDone(null); });
      show({ step: 0, of: DOTS.length, k: 0, kind: 'dot' }, null);
    },
    stop,
    /** Every camera picture while the setup is open. */
    feed(t) {
      if (!box) return; check(); const tr = rules.tracks.filter((x) => x.seen === t).sort((a, b) => b.size - a.size)[0] ?? null;
      let s = run.feed(t, tr?.m ?? null, tr?.now); const id = s.kind === 'dot' ? s.step : 100 + s.k;
      if (id !== step) { step = id; at = t; }
      if (t - at > PATIENCE && (tr || s.kind !== 'dot')) { run.skip(); at = t; s = run.feed(t, null); }
      show(s, tr); if (s.kind === 'done') finish();
    },
  };
  function show(s, tr) {
    const [x, y] = s.kind === 'dot' ? DOTS[s.step] : [0.5, 0.5]; dot.style.left = `${x * 100}%`; dot.style.top = `${y * 100}%`; ring.style.strokeDashoffset = String(1 - s.k); box.dataset.kind = s.kind;
    title.textContent = s.kind === 'dot' ? `Cover the dot with your fingertip and hold still (${s.step + 1} of ${s.of})` : 'Now pinch thumb and finger together, twice';
    note.textContent = !tr ? 'No hand in view. Hold it up in front of the camera, a forearm away from the screen.' : tr.out ? 'The camera cannot see your fingertip. Bring your hand a little back from the screen.' : !rules.eyes ? 'The camera cannot see your face, which makes pointing less exact. Move so that it can.' : 'Look at the dot with your head where you normally hold it.';
    note.classList.toggle('bad', !tr || !!tr.out || !rules.eyes);
  }
  function finish() {
    const s = run.samples, l = run.limits(); stop();
    if (s.length < 5) { onDone(null, 'Too few dots could be measured. Sit so the camera sees your whole hand, then set up again.'); return; }
    const got = aim.learn(s); Object.assign(rules.cfg, l); result = got;
    try { localStorage.setItem(STORE, JSON.stringify({ ...read(), [key()]: { p: aim.save(), limits: l, off: Math.round(got.off) } })); } catch { /* private window */ }
    onDone(got);
  }
  return api;
}
