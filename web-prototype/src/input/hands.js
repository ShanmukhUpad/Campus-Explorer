// The webcam, the hand finder and the eye finder. The picture is never shown, stored or sent anywhere.

const BASE = 'hands';
const WHY = {
  NotAllowedError: 'The browser was not allowed to use the camera. Allow it in the address bar, then try again.',
  NotFoundError: 'No camera found.', NotReadableError: 'Another program is using the camera. Close it, then try again.', OverconstrainedError: 'That camera is not there any more.',
};

export function createHands({ onFrame, onState }) {
  const video = document.createElement('video'); video.muted = true; video.playsInline = true;
  let worker = null, ready = null, stream = null, busy = false, on = false, run = 0, eyes = null; const face = { worker: null, busy: true, at: 0 };
  let bad = 0, plain = false; // failures in a row; whether pictures must go through a canvas
  const EVERY = 50; // ms between two looks at the face: the head moves slowly
  const stats = { took: 0, fps: 0, at: 0 };

  function begin(find, got) {
    return new Promise((ok, fail) => {
      const w = new Worker(new URL(`${BASE}/worker.js`, document.baseURI), { type: 'module' });
      w.onerror = (e) => { w.terminate(); fail(new Error(e.message || 'The hand finder could not start.')); };
      w.onmessage = ({ data }) => { if (data.ready) ok(w); else if (data.error) { w.terminate(); fail(new Error(data.error)); } else got(data); };
      w.postMessage({ start: new URL(BASE, document.baseURI).href, find });
    });
  }
  function load() {
    if (!face.worker) begin('eyes', (data) => { face.busy = false; if (data.eyes) eyes = data.eyes; }).then((w) => { face.worker = w; face.busy = false; }, () => { /* pointing works without, only less exactly */ });
    return ready ??= begin('hands', (data) => {
      busy = false; if (!on) return;
      if (data.problem && data.problem !== 'restarting') { if (++bad > 4) { api.stop(true); onState('off', `Hand control stopped: ${data.problem}`); return; } } else if (!data.problem) bad = 0;
      stats.took += ((data.took ?? 0) - stats.took) * 0.1; if (stats.at) stats.fps += (1000 / Math.max(1, data.t - stats.at) - stats.fps) * 0.1; stats.at = data.t;
      const e = eyes; eyes = null; onFrame(data.t / 1000, data.hands, data.aspect, e);
    }).then((w) => { worker = w; }, (e) => { ready = null; throw e; });
  }
  /** Calls f with the next camera picture. Some phones never announce pictures of a video that is not on the page: then look anyway. */
  function next(f) {
    if (!video.requestVideoFrameCallback) { requestAnimationFrame(f); return; }
    let done = false; const go = (now) => { if (done) return; done = true; clearTimeout(late); f(now); };
    const late = setTimeout(() => go(performance.now()), 250); video.requestVideoFrameCallback(go);
  }
  /** One picture from the camera, w pixels wide if given. */
  async function shot(w) {
    const h = w && Math.round((w * video.videoHeight) / video.videoWidth);
    if (!plain) try { return await createImageBitmap(video, ...(w ? [{ resizeWidth: w, resizeHeight: h }] : [])); } catch { plain = true; }
    const c = document.createElement('canvas'); c.width = w || video.videoWidth; c.height = h || video.videoHeight; c.getContext('2d').drawImage(video, 0, 0, c.width, c.height); return createImageBitmap(c);
  }
  function pump(id) {
    next(async (now) => {
      if (!on || id !== run) return;
      if (!busy && !document.hidden && video.videoWidth) {
        busy = true;
        try { const picture = await shot(); worker.postMessage({ picture, t: now }, [picture]); } catch { busy = false; }
        if (face.worker && !face.busy && now - face.at > EVERY) { face.busy = true; face.at = now; try { const picture = await shot(480); face.worker.postMessage({ picture, t: now }, [picture]); } catch { face.busy = false; } }
      }
      pump(id);
    });
  }
  const api = {
    get on() { return on; }, stats,
    async start(camera) {
      api.stop(true); const id = ++run;
      if (!navigator.mediaDevices?.getUserMedia) { onState('off', 'This browser has no camera access here. It needs a secure (https) page.'); return false; }
      onState('starting', 'Starting the camera…');
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 960 }, resizeMode: { ideal: 'none' },  frameRate: { ideal: 60, min: 15 }, ...(camera ? { deviceId: { exact: camera } } : { facingMode: 'user' }) } });
        if (id !== run) { stream.getTracks().forEach((t) => t.stop()); return false; }
        stream.getVideoTracks()[0].addEventListener('ended', () => { if (id === run) { api.stop(); onState('off', 'The camera was unplugged.'); } });
        video.srcObject = stream; await video.play();
        onState('starting', 'Loading the hand finder (about 8 MB, once)…');
        await load(); if (id !== run) return false;
        on = true; busy = false; bad = 0; onState('on', ''); pump(id); return true;
      } catch (e) { if (id === run) { api.stop(true); onState('off', WHY[e.name] ?? `Hand control could not start: ${e.message}`); } return false; }
    },
    stop(quiet) { on = false; run++; stream?.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; if (!quiet) onState('off', ''); },
    /** Cameras by name (names are only known once a camera was allowed). */
    async cameras() { const l = await navigator.mediaDevices?.enumerateDevices?.() ?? []; return l.filter((d) => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, name: d.label || `Camera ${i + 1}` })); },
    get camera() { return stream?.getVideoTracks()[0]?.getSettings().deviceId ?? ''; },
  };
  return api;
}
