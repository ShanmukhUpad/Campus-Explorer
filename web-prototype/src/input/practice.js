// One minute of practice for hands and the Wii Remote: press ten targets, carry three blocks. It reports what was measured, so the
// pointer can be judged and tuned by numbers instead of by feel. Works with the mouse too, to compare.

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

export function createPractice({ cursor }) {
  let box = null, timer = 0;
  const stop = () => { clearInterval(timer); box?.remove(); box = null; };
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') stop(); });
  function start() {
    stop(); const got = { hits: 0, misses: 0, times: [], off: [], shake: [], carried: 0, drops: 0 }; let step = 0, since = performance.now(), recent = [], begun = since;
    box = document.createElement('div'); box.id = 'practice-box'; box.innerHTML = '<div class="panel practice-head"><b></b><button>Stop</button></div>'; document.body.append(box);
    const head = box.querySelector('b'); box.querySelector('button').addEventListener('click', (e) => { e.stopPropagation(); stop(); });
    timer = setInterval(() => { if (cursor.src) { recent.push([cursor.at.x, cursor.at.y]); if (recent.length > 60) recent.shift(); } }, 25);
    const place = (e, x, y) => { e.style.left = `${x}px`; e.style.top = `${y}px`; };
    const spot = () => [innerWidth * (0.12 + 0.76 * Math.random()), innerHeight * (0.2 + 0.62 * Math.random())];
    // The stillest quarter second on the way to a press: how much the pointer wandered while it was meant to stay put.
    const wander = () => {
      let best = Infinity;
      for (let i = 0; i + 10 <= recent.length; i++) { const l = recent.slice(i, i + 10), mx = l.reduce((t, p) => t + p[0], 0) / 10, my = l.reduce((t, p) => t + p[1], 0) / 10; best = Math.min(best, Math.sqrt(l.reduce((t, p) => t + (p[0] - mx) ** 2 + (p[1] - my) ** 2, 0) / 10)); }
      if (best < 12) got.shake.push(best); // more than that: it never came to rest
    };
    function target() {
      if (step === 10) return carry(0);
      head.textContent = `Press the target (${step + 1} of 10)`; const b = document.createElement('div'); b.className = 'practice-dot'; b.dataset.press = ''; const [x, y] = spot(); place(b, x, y); box.append(b); since = performance.now(); recent = [];
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); got.hits++; got.times.push(performance.now() - since); got.off.push(Math.hypot(e.clientX - x, e.clientY - y)); wander(); b.remove(); step++; setTimeout(() => box && target(), 250); });
    }
    box.addEventListener('pointerdown', (e) => { if (e.target === box) got.misses++; });
    function carry(n) {
      if (n === 3) return done();
      head.textContent = `Carry the block into the ring (${n + 1} of 3)`; const b = document.createElement('div'), r = document.createElement('div'); b.className = 'practice-block'; r.className = 'practice-ring'; b.dataset.press = '';
      const [x, y] = spot(); let q; do q = spot(); while (Math.hypot(q[0] - x, q[1] - y) < 260); place(b, x, y); place(r, ...q); box.append(r, b); let hold = null;
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); hold = [e.clientX, e.clientY, parseFloat(b.style.left), parseFloat(b.style.top)]; });
      const move = (e) => { if (hold) place(b, hold[2] + e.clientX - hold[0], hold[3] + e.clientY - hold[1]); };
      const up = () => { if (!hold) return; hold = null; const d = Math.hypot(parseFloat(b.style.left) - q[0], parseFloat(b.style.top) - q[1]); if (d < 34) { got.carried++; box.removeEventListener('pointermove', move); box.removeEventListener('pointerup', up); b.remove(); r.remove(); setTimeout(() => box && carry(n + 1), 250); } else got.drops++; };
      box.addEventListener('pointermove', move); box.addEventListener('pointerup', up);
    }
    function done() {
      clearInterval(timer); const tries = got.hits + got.misses;
      head.textContent = 'Done'; const p = document.createElement('div'); p.className = 'panel practice-end';
      const rows = [['Targets hit first time', `${Math.max(0, 10 - got.misses)} of 10 (${Math.round((100 * got.hits) / tries)}% of presses)`], ['Usual time per target', `${(median(got.times) / 1000).toFixed(1)} s`], ['Usual distance from the middle', `${median(got.off).toFixed(0)} px`], ['Pointer shake when still', got.shake.length ? `${median(got.shake).toFixed(1)} px` : 'measured with hands or the remote only'], ['Blocks dropped on the way', String(got.drops)], ['Total time', `${Math.round((performance.now() - begun) / 1000)} s`]];
      const t = document.createElement('table'); for (const [k, v] of rows) { const tr = t.insertRow(); tr.insertCell().textContent = k; tr.insertCell().textContent = v; }
      const again = document.createElement('button'); again.textContent = 'Again'; again.addEventListener('click', start); p.append(t, again); box.append(p); api.result = got;
    }
    target();
  }
  const api = { start, stop, result: null };
  return api;
}
