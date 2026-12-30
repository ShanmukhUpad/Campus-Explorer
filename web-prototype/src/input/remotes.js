// Hands and the Wii Remote, wired to the page: their switches, what each gesture and button does, and the small badge that says
// what the camera sees. Everything they do goes through the same pointer as the mouse, so nothing here knows about buildings.

import { createHands } from './hands.js';
import { createGestures } from './gestures.js';
import { createWiimote, BUTTON } from './wiimote.js';
import { createCursor } from './cursor.js';
import { createPractice } from './practice.js';
import { createHandSetup } from './handsetup.js';

const $ = (id) => document.getElementById(id);
const DOING = { none: 'Show a hand', open: 'Open hand: moves the map', point: 'Pointing', grip: 'Holding', 'both-open': 'Two hands: zoom and turn', 'both-grip': 'Two hands: twist and stretch' };

/** view: { pan(dx, dy) in screens, push(x, y, dt), zoom(k), orbit(across, down), home() }. While walking, view.walk has the same and is used instead. */
export function createRemotes({ pointer, canvas, hover, unhover, view, editor }) {
  const cursor = createCursor({ pointer, canvas, hover, unhover }), rules = createGestures(), px = (o) => [o.x * innerWidth, o.y * innerHeight];
  const now = () => view.walk ?? view;
  let hand = null, wasIn = false, twistOn = false, growOn = false, push = null;
  const badge = (text, ok) => { $('hand-badge').hidden = !text; $('hand-badge').textContent = text; $('hand-badge').classList.toggle('off', !ok); };

  // ---- Hands ----
  function frame(t, list, aspect, eyes) {
    setup.check(); const g = rules.update(t, list, aspect, eyes); hand = g;
    if (setup.on) { push = null; if (cursor.src === 'hand') cursor.hide(); wasIn = false; setup.feed(t); return; }
    push = g.push;
    if (g.hands) { if (!wasIn) cursor.show('hand'); wasIn = true; } else if (!cursor.down && wasIn && !rules.tracks.length) { wasIn = false; cursor.hide(); }
    badge(!g.hands ? DOING.none : g.unseen ? 'Fingertip out of the camera\u2019s view: move your hand back' : view.walk && g.mode === 'open' ? 'Open hand: looks around' : DOING[g.mode], g.hands > 0 && !g.unseen);
    if (cursor.src !== 'hand') return;
    const [x, y] = px(g);
    if (g.release) cursor.release();
    if (g.mode !== 'both-open') cursor.aim(x, y, g.press);
    if (g.press) { cursor.press(); twistOn = growOn = false; }
    if (g.mode === 'both-grip') {
      const item = cursor.onMap && pointer.lift();
      if (item?.both) { // a building in both hands; small wobbles do nothing
        twistOn ||= Math.abs(g.twist) > 7; growOn ||= Math.abs(g.spread - 1) > 0.18;
        if (twistOn || growOn) item.both(twistOn ? g.twist : 0, growOn ? g.spread : 1, cursor.at.x, cursor.at.y);
        return;
      }
      if (item) { cursor.aim(x, y); return; } // a handle: just keeps being pulled
      if (cursor.down) cursor.cancel(); // nothing in them: the same as two open hands
    }
    if (g.pan) now().pan(...g.pan);
    if (g.zoom !== 1) now().zoom(g.zoom);
    if (g.orbit || g.tilt) now().orbit(g.orbit * 2.6, g.tilt * 1.5);
  }
  const hands = createHands({ onFrame: frame, onState(state, text) {
    const on = state !== 'off'; $('hand-on').checked = on; $('hand-note').textContent = text; $('hand-note').classList.toggle('bad', !on && !!text); lamp();
    if (state === 'on') { badge(DOING.none, false); listCameras(); if (setup.recall()) tellSetup(); else setup.start(); } else { badge('', false); if (cursor.src === 'hand') cursor.hide(); wasIn = false; push = null; setup.stop(); }
  } });
  const setup = createHandSetup({ rules, camera: () => hands.camera, onDone(got, why) { tellSetup(why); } });
  function tellSetup(why) {
    const r = setup.result; $('hand-fit').textContent = why ?? (r ? `Set up: the pointer lands about ${Math.round(r.off)} pixels from your fingertip.` : 'Not set up yet, so the pointer is only roughly at your finger.'); $('hand-fit').classList.toggle('bad', !!why || !r);
  }
  $('hand-setup').addEventListener('click', async () => { if (!hands.on && !(await startHands())) return; setup.start(); });
  async function listCameras() {
    const l = await hands.cameras(), s = $('hand-camera'); s.replaceChildren(...l.map((c) => new Option(c.name, c.id))); s.value = hands.camera; $('hand-camera-row').hidden = l.length < 2;
  }
  const saved = () => { try { return localStorage.getItem('campus-camera') ?? ''; } catch { return ''; } };
  async function startHands(id) {
    const want = id ?? saved(); let ok = await hands.start(want); if (!ok && want && !id) ok = await hands.start(''); // the camera from last time may be gone
    if (ok) try { localStorage.setItem('campus-camera', hands.camera); } catch { /* private window */ }
    return ok;
  }
  $('hand-on').addEventListener('change', (e) => (e.target.checked ? startHands() : hands.stop()));
  $('hand-camera').addEventListener('change', (e) => startHands(e.target.value));

  // ---- Wii Remote ----
  let was = 0, buttons = 0, roll0 = 0, turned = false, drag = null, clash = false, lifted = false, wasOn = false;
  const edge = (bit) => (buttons & bit) && !(was & bit), off = (bit) => !(buttons & bit) && (was & bit);
  function report(t, r, aim) {
    const p = aim.update(t, r); was = buttons; buttons = r.buttons;
    if (cursor.src !== 'wii') { if (cursor.src && !buttons) return; cursor.show('wii'); } // a button takes over from the hands
    const [x, y] = px(p); cursor.aim(x, y);
    if (wasOn !== p.mode) { wasOn = p.mode; $('wii-note').textContent = { infrared: 'Pointing by the sensor bar.', motion: 'No sensor bar seen: pointing by turning the remote. Press Home and 1 together to centre.', tilt: 'No sensor bar seen: tilt the remote to point.' }[p.mode] ?? ''; }
    if ((buttons & BUTTON.home) && edge(BUTTON.one)) { aim.centre(); return; }
    if (edge(BUTTON.a)) { cursor.press(); roll0 = p.roll; turned = false; }
    if (buttons & BUTTON.a && cursor.onMap) {
      let d = p.roll - roll0; d -= Math.round(d / 360) * 360;
      if (Math.abs(d) > 14 && !turned) { const it = pointer.lift(); turned = !!it?.twist; if (turned) roll0 += Math.sign(d) * 14; }
      else if (turned) pointer.item?.twist?.(d * 1.5, cursor.at.x, cursor.at.y);
    }
    if (off(BUTTON.a)) cursor.release();
    if (edge(BUTTON.b)) drag = [x, y];
    if (buttons & BUTTON.b && drag && !view.walk) { view.pan((x - drag[0]) / innerWidth, (y - drag[1]) / innerHeight); drag = [x, y]; } else drag = null;
    const held = pointer.item;
    if (edge(BUTTON.plus) && held?.floors) held.floors(1); if (edge(BUTTON.minus) && held?.floors) held.floors(-1);
    if (off(BUTTON.home) && !(was & BUTTON.one)) now().home();
    if (edge(BUTTON.one)) editor.undo(); if (edge(BUTTON.two)) editor.showPlan(!editor.layer.planOn);
  }
  const wii = createWiimote({ onReport: report, onState(state, x) {
    if (state === 'battery') { $('wii-battery').textContent = `Battery ${x}%`; return; }
    $('wii-connect').textContent = state === 'on' ? 'Disconnect Wii Remote' : state === 'starting' ? 'Connecting…' : 'Connect Wii Remote'; $('wii-note').textContent = x; $('wii-note').classList.toggle('bad', state === 'off' && !!x);
    if (state !== 'on') $('wii-battery').textContent = ''; wasOn = false; lamp();
    if (state === 'off') { buttons = was = 0; if (cursor.src === 'wii') cursor.hide(); }
  } });
  $('wii-connect').addEventListener('click', () => (wii.on ? wii.disconnect() : wii.connect()));
  $('wii-bar').addEventListener('change', (e) => { wii.aim.cfg.bar = e.target.value; });
  if (!wii.supported()) { $('wii-connect').disabled = true; $('wii-note').textContent = 'Needs Chrome or Edge on a computer.'; }

  const lamp = () => $('remote-tool').classList.toggle('on', hands.on || wii.on);
  const practice = createPractice({ cursor, rules });
  $('practice').addEventListener('click', () => practice.start());

  return {
    cursor, rules, hands, wii, practice, setup, frame, report,
    get last() { return hand; },
    tick(dt) {
      cursor.tick(dt);
      if (push && cursor.src === 'hand') now().push(...push, dt);
      const walk = view.walk, spot = walk && pointer.ground; if (spot) walk.toward(...spot);
      if (!wii.on && !buttons) return;
      const held = pointer.item, b = buttons, k = (p, q) => (b & p ? 1 : 0) - (b & q ? 1 : 0);
      if (walk && b & BUTTON.b && cursor.onMap) walk.toward(cursor.at.x, cursor.at.y);
      if (!held?.floors && k(BUTTON.plus, BUTTON.minus)) now().zoom(Math.exp(k(BUTTON.plus, BUTTON.minus) * 1.3 * dt));
      if (b & 0x0f00 && walk) walk.pad(k(BUTTON.right, BUTTON.left), k(BUTTON.up, BUTTON.down));
      else if (b & 0x0f00) view.orbit(k(BUTTON.right, BUTTON.left) * 1.1 * dt, k(BUTTON.up, BUTTON.down) * 0.7 * dt);
      const bad = !!editor.held?.clash?.length, up = !!held; // a buzz when something is picked up, and when it starts to overlap
      if ((up && !lifted) || (bad && !clash)) wii.buzz(bad ? 160 : 70); lifted = up; clash = bad;
    },
  };
}
