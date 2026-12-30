// Wii Remote over WebHID (Chrome and Edge), after the public protocol notes at wiibrew.org/wiki/Wiimote.
//
// Where it points, best source first:
//   infrared   the camera in its nose sees the two lights of a sensor bar: a true pointer
//   motion     a Wii Remote Plus has turn-rate sensors: exact for a while, then drifts a little
//   tilt       any remote: held like a tray, tilting moves the pointer. Clearly less exact.
// The decoding is separate from the connection, so tools/check_input.mjs can test it without a remote.

import { oneEuro } from './filter.js';

export const BUTTON = { left: 0x0100, right: 0x0200, down: 0x0400, up: 0x0800, plus: 0x1000, two: 0x0001, one: 0x0002, b: 0x0004, a: 0x0008, minus: 0x0010, home: 0x0080 };
const VENDOR = 0x057e, PRODUCTS = [0x0306, 0x0330];
const DEG = 180 / Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** One data report -> { buttons, accel in g (x: left side up, y: nose up, z: face up), dots, spin in degrees a second }. */
export function readReport(id, d) {
  if (d.length < 2 || id < 0x30) return null;
  const out = { buttons: ((d[0] << 8) | d[1]) & 0x1f9f, accel: null, dots: null, spin: null };
  if ([0x31, 0x33, 0x35, 0x37].includes(id) && d.length >= 5) out.accel = [d[2], d[3], d[4]].map((v) => (v - 128) / 26);
  if (id === 0x33 && d.length >= 17) { // four dots, 3 bytes each
    out.dots = []; for (let i = 5; i < 17; i += 3) { const [a, b, s] = [d[i], d[i + 1], d[i + 2]]; if (a !== 0xff || b !== 0xff) out.dots.push({ x: a | ((s & 0x30) << 4), y: b | ((s & 0xc0) << 2), size: s & 15 }); }
  }
  if (id === 0x37 && d.length >= 21) { // four dots, 5 bytes for two, then the motion sensor
    out.dots = [];
    for (let i = 5; i < 15; i += 5) {
      const s = d[i + 2];
      if (d[i] !== 0xff || d[i + 1] !== 0xff) out.dots.push({ x: d[i] | ((s & 0x30) << 4), y: d[i + 1] | ((s & 0xc0) << 2) });
      if (d[i + 3] !== 0xff || d[i + 4] !== 0xff) out.dots.push({ x: d[i + 3] | ((s & 0x03) << 8), y: d[i + 4] | ((s & 0x0c) << 6) });
    }
    const e = d.subarray ? d.subarray(15, 21) : d.slice(15, 21);
    if (e[5] & 0x02) { // 14 bits per axis; the "slow" flag says which of two ranges it is in
      const yaw = e[0] | ((e[3] & 0xfc) << 6), roll = e[1] | ((e[4] & 0xfc) << 6), pitch = e[2] | ((e[5] & 0xfc) << 6), k = (slow) => (slow ? 595 / 8192 : 2000 / 8192);
      out.spin = { yaw, roll, pitch, ky: k(e[3] & 2), kr: k(e[4] & 2), kp: k(e[3] & 1) };
    }
  }
  return out;
}

/** Turns reports into a pointer (0..1), the twist of the remote in degrees, and says which source it uses. */
export function createAim({ bar = 'above' } = {}) {
  const fx = oneEuro({ rest: 1.1, beta: 7 }), fy = oneEuro({ rest: 1.1, beta: 7 }), fr = oneEuro({ rest: 1.5, beta: 0.05 }), fp = oneEuro({ rest: 1.5, beta: 0.05 });
  const cfg = { bar }; let gap = null, seenAt = -9, p = { x: 0.5, y: 0.5 }, zero = null, still = 0, motionAt = -9, lastT = null, level = null, mode = 'none', known = null;
  /** The middle between the two lights. With only one in view, the other is taken to be where it was relative to it. */
  function middle(dots) {
    if (dots.length >= 2) {
      const s = [...dots].sort((a, b) => (b.size ?? 0) - (a.size ?? 0)).slice(0, 2), up = level ? level.roll / DEG : 0;
      const across = (d) => d.x * Math.cos(up) + d.y * Math.sin(up); s.sort((a, b) => across(a) - across(b));
      gap = { x: s[1].x - s[0].x, y: s[1].y - s[0].y }; known = s; return { x: (s[0].x + s[1].x) / 2, y: (s[0].y + s[1].y) / 2 };
    }
    if (!gap || !known) return null;
    const d = dots[0], i = Math.hypot(d.x - known[0].x, d.y - known[0].y) < Math.hypot(d.x - known[1].x, d.y - known[1].y) ? 0 : 1, sg = i ? -1 : 1;
    known = i ? [{ x: d.x - gap.x, y: d.y - gap.y }, d] : [d, { x: d.x + gap.x, y: d.y + gap.y }];
    return { x: d.x + (sg * gap.x) / 2, y: d.y + (sg * gap.y) / 2 };
  }
  return {
    cfg, get mode() { return mode; },
    centre() { p = { x: 0.5, y: 0.5 }; fx.reset(0.5); fy.reset(0.5); },
    update(t, r) {
      const dt = lastT === null ? 0.01 : clamp(t - lastT, 0.001, 0.1); lastT = t;
      if (r.accel) { const [x, y, z] = r.accel, g = Math.hypot(x, y, z); if (g > 0.6 && g < 1.5) level = { roll: fr.next(Math.atan2(x, Math.max(z, 0.05)) * DEG, t), pitch: fp.next(Math.atan2(y, Math.hypot(x, z)) * DEG, t) }; }
      // Turn rates, with their resting values learned whenever the remote lies still.
      let spin = null;
      if (r.spin) {
        const s = r.spin; zero ??= [s.yaw, s.roll, s.pitch]; const off = [s.yaw - zero[0], s.roll - zero[1], s.pitch - zero[2]];
        still = Math.max(...off.map(Math.abs)) < 60 ? still + dt : 0; const k = still > 0.25 ? dt * 2 : 0; for (let i = 0; i < 3; i++) zero[i] += off[i] * k;
        spin = { yaw: off[0] * s.ky, pitch: off[2] * s.kp }; motionAt = t;
      }
      const m = r.dots?.length ? middle(r.dots) : null;
      if (m) {
        const roll = gap ? Math.atan2(gap.y, gap.x) : 0, c = Math.cos(-roll), s = Math.sin(-roll), dx = m.x - 512, dy = m.y - 384, x = 512 + dx * c - dy * s, y = 384 + dx * s + dy * c;
        const u = 0.5 - (x - 512) / 560, v = 0.5 + (y - 384 - (cfg.bar === 'above' ? 95 : -95)) / 380;
        if (t - seenAt > 0.3) { fx.reset(p.x); fy.reset(p.y); }
        p = { x: fx.next(u, t), y: fy.next(v, t) }; seenAt = t; mode = 'infrared';
      } else if (t - seenAt < 0.25 && !spin) { /* a blink: stay */ } else if (spin && t - motionAt < 0.2) {
        const a = (level?.roll ?? 0) / DEG, yaw = spin.yaw * Math.cos(a) - spin.pitch * Math.sin(a), pitch = spin.pitch * Math.cos(a) + spin.yaw * Math.sin(a);
        const quiet = (v) => (Math.abs(v) < 0.6 ? 0 : v); p = { x: p.x - (quiet(yaw) * dt) / 34, y: p.y - (quiet(pitch) * dt) / 22 }; mode = 'motion';
      } else if (level) { p = { x: fx.next(0.5 + level.roll / 60, t), y: fy.next(0.5 - level.pitch / 45, t) }; mode = 'tilt'; }
      p.x = clamp(p.x, -0.1, 1.1); p.y = clamp(p.y, -0.1, 1.1);
      const deep = gap && mode === 'infrared' ? Math.atan2(gap.y, gap.x) * DEG : level?.roll ?? 0;
      return { x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1), roll: deep, mode };
    },
  };
}

export function createWiimote({ onReport, onState }) {
  let dev = null, rumble = 0, plus = false, timer = 0, waiting = [], chain = Promise.resolve();
  const aim = createAim();
  // One thing at a time: the remote loses orders that come too fast.
  const send = (id, bytes) => { const d = dev; chain = chain.then(async () => { if (d && d === dev && d.opened) { const b = Uint8Array.from(bytes); b[0] |= rumble; await d.sendReport(id, b); } }).catch(() => {}); return chain; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  /** Writes to a register; resolves true when the remote confirms it. */
  async function write(addr, bytes) {
    const ack = new Promise((ok) => { const w = { id: 0x16, ok }; waiting.push(w); setTimeout(() => { waiting = waiting.filter((q) => q !== w); ok(null); }, 350); });
    await send(0x16, [0x04, addr >> 16, (addr >> 8) & 255, addr & 255, bytes.length, ...bytes, ...Array(16 - bytes.length).fill(0)]);
    const err = await ack; await sleep(20); return err === 0;
  }
  const mode = () => send(0x12, [0x04, plus ? 0x37 : 0x33]);
  async function setup() {
    await send(0x11, [0x10]); await send(0x15, [0]); await sleep(60);
    await write(0xa600f0, [0x55]); plus = await write(0xa600fe, [0x04]); // answers only when it has turn-rate sensors
    await send(0x13, [0x04]); await sleep(30); await send(0x1a, [0x04]); await sleep(30);
    await write(0xb00030, [0x08]); await write(0xb00000, [0x02, 0, 0, 0x71, 0x01, 0, 0xaa, 0, 0x64]); await write(0xb0001a, [0x63, 0x03]); await write(0xb00033, [plus ? 1 : 3]); await write(0xb00030, [0x08]);
    await mode();
  }
  function input(e) {
    const d = new Uint8Array(e.data.buffer, e.data.byteOffset, e.data.byteLength), id = e.reportId;
    if (id === 0x20) { mode(); onState('battery', Math.round(clamp(d[5] / 2, 0, 100))); return; } // after any status report the remote waits for the mode again
    if (id === 0x22) { const w = waiting.find((q) => q.id === d[2]); if (w) { waiting = waiting.filter((q) => q !== w); w.ok(d[3]); } return; }
    const r = readReport(id, d); if (r) onReport(performance.now() / 1000, r, aim);
  }
  async function open(device) {
    dev = device; onState('starting', 'Connecting…');
    if (!dev.opened) await dev.open();
    dev.addEventListener('inputreport', input); await setup(); onState('on', '');
  }
  const api = {
    aim, get on() { return !!dev; }, get plus() { return plus; }, supported: () => !!navigator.hid,
    async connect() {
      if (!navigator.hid) { onState('off', 'This browser cannot talk to a Wii Remote. Use Chrome or Edge on a computer.'); return false; }
      try {
        const known = (await navigator.hid.getDevices()).find((d) => d.vendorId === VENDOR && PRODUCTS.includes(d.productId));
        const d = known ?? (await navigator.hid.requestDevice({ filters: PRODUCTS.map((productId) => ({ vendorId: VENDOR, productId })) }))[0];
        if (!d) { onState('off', 'No Wii Remote chosen. If the list was empty, pair it in Windows first (see below).'); return false; }
        await open(d); return true;
      } catch (e) { dev = null; onState('off', `The Wii Remote did not answer (${e.message}). Remove it in Windows Bluetooth settings, pair it again, then retry.`); return false; }
    },
    async disconnect() { const d = dev; if (!d) return; rumble = 0; await send(0x11, [0x10]); dev = null; d.removeEventListener('inputreport', input); await d.close().catch(() => {}); onState('off', ''); },
    /** A short buzz. */
    buzz(ms = 90) { if (!dev) return; rumble = 1; send(0x11, [0x10]); clearTimeout(timer); timer = setTimeout(() => { rumble = 0; send(0x11, [0x10]); }, ms); },
  };
  globalThis.navigator?.hid?.addEventListener('disconnect', (e) => { if (e.device === dev) { dev = null; onState('off', 'The Wii Remote went away. Press any button on it, then connect again.'); } });
  return api;
}
