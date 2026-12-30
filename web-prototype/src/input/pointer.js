// One pointer for every way of pointing. The mouse and touch come in through the canvas; hands and the Wii Remote call
// down / move / up directly. What a press does is decided in one place, so all of them can do the same things.
//
//   press and release            click
//   press on something held      grab(x, y, src) returned { now, begin, move, end, cancel } and the press moved or lasted
//   press on empty ground        the mouse turns the camera (OrbitControls), hands and the remote pull the map along
//
// While walking (walk.js sets `look`) a mouse or touch drag looks around instead, buildings are lifted only by holding them still, and streets stay put.

const HOLD = 300; // ms before a still press lifts what is under it
const SLIP = { mouse: 5, touch: 10, hand: 12, wii: 9 }; // px a press may wander and still be a click

export function createPointer({ dom, controls, grab, click, onHold, pan }) {
  let press = null;
  const free = () => { clearTimeout(press?.timer); press = null; controls.enabled = !api.look; };
  function begin() {
    clearTimeout(press.timer);
    controls.enabled = false; // the camera lets go, whatever it was about to do
    press.on = true; press.item.begin(press.src);
    onHold?.(true, press.src);
  }
  const api = {
    /** look(dx, dy) in pixels, set while walking. */
    look: null,
    /** Where hands or the remote hold down empty ground, once that lasts too long to be a click; null otherwise. */
    get ground() { if (!press || press.item || press.src === 'mouse' || press.src === 'touch' || performance.now() - press.at < HOLD) return null; press.moved = true; return press.last; },
    get busy() { return !!press; },
    get dragging() { return !!press?.on; },
    /** What is being held, once it is lifted. */
    get item() { return press?.on ? press.item : null; },
    /** Lifts what is under the press right now, without waiting for it to move. */
    lift() { if (press?.item && !press.on) begin(); return press?.on ? press.item : null; },
    down(x, y, src = 'mouse', mods = {}) {
      if (press) return;
      let item = grab(x, y, src); if (api.look && item?.street) item = null;
      press = { x, y, src, item, on: false, moved: false, last: [x, y], at: performance.now() };
      if (!item) return;
      press.now = src === 'hand' || src === 'wii' || !!(item.now && !(api.look && item.click)); // held at once: nothing else to mix it up with
      if (press.now) controls.enabled = false;
      if (!item.click || !press.now) press.timer = setTimeout(() => { if (press && !press.on && !press.moved) { begin(); item.move(...press.last, mods); } }, HOLD);
    },
    move(x, y, mods = {}) {
      if (!press) return;
      const far = Math.hypot(x - press.x, y - press.y) > SLIP[press.src];
      const [lx, ly] = press.last; press.last = [x, y];
      if (press.on) { press.item.move(x, y, mods); return; }
      if (!far && !press.moved) return;
      if (press.item && press.now) { begin(); press.item.move(x, y, mods); return; }
      press.moved = true; clearTimeout(press.timer);
      const byHand = press.src === 'hand' || press.src === 'wii';
      if (api.look) { if (!byHand) api.look(x - lx, y - ly); } else if (byHand) pan(lx, ly, x, y);
    },
    up(x, y, mods = {}) {
      if (!press) return;
      const p = press;
      free();
      if (p.on) { p.item.end(x, y, mods); onHold?.(false, p.src); } else if (!p.moved) click(x, y, p.src);
    },
    cancel() { if (!press) return; const p = press; free(); if (p.on) { p.item.cancel(); onHold?.(false, p.src); } },
  };

  const mods = (e) => ({ alt: e.altKey, shift: e.shiftKey });
  let id = null;
  // Capture phase: decide what the press means before OrbitControls sees it.
  dom.addEventListener('pointerdown', (e) => {
    if (id !== null && e.pointerId !== id) { api.cancel(); id = null; return; } // a second finger: zooming, not dragging
    if (e.button !== 0 || press) return;
    id = e.pointerId; api.down(e.clientX, e.clientY, e.pointerType === 'touch' ? 'touch' : 'mouse', mods(e));
    if (press && !controls.enabled) dom.setPointerCapture(e.pointerId); // keeps the drag alive over the toolbar and outside the window
  }, true);
  window.addEventListener('pointermove', (e) => { if (e.pointerId === id) api.move(e.clientX, e.clientY, mods(e)); });
  window.addEventListener('pointerup', (e) => { if (e.pointerId === id) { id = null; api.up(e.clientX, e.clientY, mods(e)); } });
  window.addEventListener('pointercancel', (e) => { if (e.pointerId === id) { id = null; api.cancel(); } });
  return api;
}
