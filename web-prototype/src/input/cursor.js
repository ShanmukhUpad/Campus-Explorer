// The on-screen pointer for hands and the Wii Remote. On the map it does what the mouse does (through pointer.js); on the toolbar and the
// cards it presses the buttons, drags the sliders and scrolls. Lists that the browser draws itself step to the next choice.

const CONTROL = 'button, label, input, select, summary, a[href], [role=option], [data-press]';
const REACH = { hand: 16, wii: 10 }; // px around the pointer in which a small button still counts

export function createCursor({ pointer, canvas, hover, unhover }) {
  const el = document.createElement('div'); el.id = 'cursor'; el.hidden = true; el.setAttribute('aria-hidden', 'true'); document.body.append(el);
  const at = { x: innerWidth / 2, y: innerHeight / 2 }, goal = { ...at };
  let src = null, ui = null, down = false, lit = null, idle = 0;

  function control(x, y) {
    const look = (u, v) => document.elementFromPoint(Math.max(1, Math.min(innerWidth - 2, u)), Math.max(1, Math.min(innerHeight - 2, v)));
    const e = look(x, y); if (!e) return null;
    let c = e.closest(CONTROL);
    if (!c) { const r = REACH[src] ?? 10; for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { c = look(x + a, y + b)?.closest(CONTROL); if (c) break; } }
    if (c) return { c };
    return e === canvas ? null : { c: null, box: e };
  }
  const fire = (e, type, x, y) => e.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 99, pointerType: 'mouse', isPrimary: true, button: 0 }));
  const tell = (e, ...types) => { for (const t of types) e.dispatchEvent(new Event(t, { bubbles: true })); };
  const inputOf = (c) => (c.matches('label') ? c.querySelector('input, select') : c);
  function slide(e, x) {
    const r = e.getBoundingClientRect(), lo = +e.min || 0, hi = +(e.max || 100), step = +e.step || 1, k = Math.max(0, Math.min(1, (x - r.left - 8) / (r.width - 16)));
    const v = String(+(lo + Math.round((k * (hi - lo)) / step) * step).toFixed(4)); if (v !== e.value) { e.value = v; tell(e, 'input'); }
  }
  function scroller(e) { for (; e && e !== document.body; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e; return null; }
  function activate(c) {
    const e = inputOf(c); if (!e || e.disabled) return;
    if (e.matches('select')) { e.selectedIndex = (e.selectedIndex + 1) % e.options.length; tell(e, 'input', 'change'); } // steps on: the browser's own list cannot be reached from here
    else if (e.matches('input') && !['checkbox', 'radio', 'button', 'range'].includes(e.type)) e.focus();
    else e.click();
  }
  function light(c) { if (c === lit) return; lit?.classList.remove('pointed'); lit = c; lit?.classList.add('pointed'); }
  const place = () => { el.style.transform = `translate(${at.x}px, ${at.y}px)`; };

  const api = {
    at, el, get src() { return src; }, get down() { return down; }, get onMap() { return !ui; },
    show(s) { idle = 0; if (src === s && !el.hidden) return; if (down) api.cancel(); src = s; el.hidden = false; el.dataset.src = s; place(); },
    hide() { if (down) api.cancel(); el.hidden = true; src = null; light(null); unhover(); },
    /** Where it should go. jump: at once, for a press that belongs to an earlier spot. */
    aim(x, y, jump) { idle = 0; goal.x = x; goal.y = y; if (jump) { at.x = x; at.y = y; place(); } },
    press() {
      if (down || !src) return; down = true; el.classList.add('down'); at.x = goal.x; at.y = goal.y; place(); unhover();
      const { x, y } = at, hit = control(x, y);
      if (!hit) { ui = null; document.activeElement?.blur?.(); pointer.down(x, y, src); return; }
      ui = { ...hit, x, y, moved: false }; const e = hit.c && inputOf(hit.c);
      if (hit.c) fire(hit.c, 'pointerdown', x, y);
      if (e?.type === 'range') { ui.range = e; slide(e, x); }
      ui.box = scroller(hit.c ?? hit.box); ui.top = ui.box?.scrollTop;
    },
    release() {
      if (!down) return; down = false; el.classList.remove('down');
      if (!ui) { pointer.up(at.x, at.y); return; }
      const u = ui; ui = null; if (u.c) fire(u.c, 'pointerup', at.x, at.y);
      if (u.range) { tell(u.range, 'change'); return; }
      if (u.c && !u.moved && u.c.isConnected) activate(u.c);
    },
    cancel() { if (!down) return; down = false; el.classList.remove('down'); if (ui) { if (ui.c) fire(ui.c, 'pointercancel', at.x, at.y); ui = null; } else pointer.cancel(); },
    tick(dt) {
      if (!src) return;
      if ((idle += dt) > 6 && !down) { el.classList.add('idle'); } else el.classList.remove('idle');
      const k = 1 - Math.exp(-dt * 38), dx = goal.x - at.x, dy = goal.y - at.y; if (Math.abs(dx) + Math.abs(dy) < 0.15) return; // fills in between camera pictures
      at.x += dx * k; at.y += dy * k; place(); const { x, y } = at;
      if (!down) { const h = control(x, y); light(h?.c ?? null); if (h) unhover(); else hover(x, y, src); return; }
      if (!ui) { pointer.move(x, y); return; }
      if (ui.range) { slide(ui.range, x); return; }
      if (Math.hypot(x - ui.x, y - ui.y) > 26) ui.moved = true;
      if (ui.c) fire(ui.c, 'pointermove', x, y);
      if (ui.moved && ui.box) ui.box.scrollTop = ui.top - (y - ui.y);
    },
  };
  return api;
}
