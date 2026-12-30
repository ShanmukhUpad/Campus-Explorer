// Keyboard flying: WASD / arrow keys move across the table, Q/E turn, R/F zoom, Shift goes faster.
// Works alongside OrbitControls by moving both the camera and the point it orbits around.

import * as THREE from 'three';

const BINDINGS = {
  KeyW: 'fwd', ArrowUp: 'fwd', KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  KeyQ: 'turnL', KeyE: 'turnR', KeyR: 'in', KeyF: 'out',
};

// Typing in these should never move the camera.
const isTextField = (el) => el && (el.tagName === 'TEXTAREA' || el.isContentEditable
  || (el.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes(el.type)));

/** The keys held down right now. Flying (below) and walking (walk.js) both read them. */
export const pressed = { held: new Set(), shift: false };

export function createKeyControls(camera, controls) {
  const { held } = pressed;

  window.addEventListener('keydown', (e) => {
    pressed.shift = e.shiftKey;
    const action = BINDINGS[e.code];
    if (!action || e.ctrlKey || e.metaKey || e.altKey || isTextField(e.target)) return;
    // Focus fix: after clicking a slider, checkbox or button, arrow keys would nudge that control
    // instead of the camera. Drop focus so the keys go to the map.
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    e.preventDefault();
    if (!e.repeat) held.add(action); // a key still down when walk mode ends must not move the table
  });
  window.addEventListener('keyup', (e) => { pressed.shift = e.shiftKey; held.delete(BINDINGS[e.code]); });
  window.addEventListener('blur', () => held.clear()); // don't keep flying after alt-tab

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), move = new THREE.Vector3(), offset = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);

  // Call once per frame with seconds since the last frame.
  return function update(dt) {
    if (!held.size) return;
    const boost = pressed.shift ? 3 : 1;
    offset.copy(camera.position).sub(controls.target);
    const dist = offset.length();

    // Move: speed scales with zoom so it feels the same up close and far away.
    camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    right.crossVectors(fwd, UP);
    move.set(0, 0, 0);
    if (held.has('fwd')) move.add(fwd);
    if (held.has('back')) move.sub(fwd);
    if (held.has('right')) move.add(right);
    if (held.has('left')) move.sub(right);
    if (move.lengthSq()) {
      move.normalize().multiplyScalar(dist * 0.8 * boost * dt);
      camera.position.add(move);
      controls.target.add(move);
    }

    // Turn: spin the camera around the point it's looking at.
    const turn = (held.has('turnL') ? 1 : 0) - (held.has('turnR') ? 1 : 0);
    if (turn) offset.applyAxisAngle(UP, turn * 1.2 * boost * dt);

    // Zoom: scale the distance to the target, within OrbitControls' limits.
    const zoom = (held.has('out') ? 1 : 0) - (held.has('in') ? 1 : 0);
    if (zoom) offset.setLength(THREE.MathUtils.clamp(dist * Math.exp(zoom * 1.5 * boost * dt), controls.minDistance, controls.maxDistance));

    if (turn || zoom) camera.position.copy(controls.target).add(offset);
  };
}
