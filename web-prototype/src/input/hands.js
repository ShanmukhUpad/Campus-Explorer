// The webcam and the hand finder. The picture is never shown, stored or sent anywhere.

const BASE = 'hands';
const WHY = {
  NotAllowedError: 'The browser was not allowed to use the camera. Allow it in the address bar, then try again.',
  NotFoundError: 'No camera found.', NotReadableError: 'Another program is using the camera. Close it, then try again.', OverconstrainedError: 'That camera is not there any more.',
};

export function createHands({ onFrame, onState }) {
  const video = document.createElement('video'); video.muted = true; video.playsInline = true;
  let worker = null, ready = null, stream = null, busy = false, on = false, run = 0;
  const stats = { took: 0, fps: 0, at: 0 };

  function load() {
    return ready ??= new Promise((ok, fail) => {
      worker = new Worker(new URL(`${BASE}/worker.js`, document.baseURI), { type: 'module' });
      worker.onerror = (e) => fail(new Error(e.message || 'The hand finder could not start.'));
      worker.onmessage = ({ data }) => {
        if (data.ready) return ok();
        if (data.error) return fail(new Error(data.error));
        busy = false; if (!on) return;
        stats.took += ((data.took ?? 0) - stats.took) * 0.1; if (stats.at) stats.fps += (1000 / Math.max(1, data.t - stats.at) - stats.fps) * 0.1; stats.at = data.t;
        onFrame(data.t / 1000, data.hands, data.aspect);
      };
      worker.postMessage({ start: new URL(BASE, document.baseURI).href });
    }).catch((e) => { worker?.terminate(); worker = null; ready = null; throw e; });
  }
  const next = (f) => (video.requestVideoFrameCallback ? video.requestVideoFrameCallback((now) => f(now)) : requestAnimationFrame(f));
  function pump(id) {
    next(async (now) => {
      if (!on || id !== run) return;
      if (!busy && !document.hidden && video.videoWidth) {
        busy = true;
        try { const picture = await createImageBitmap(video); worker.postMessage({ picture, t: now }, [picture]); } catch { busy = false; }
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
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60, min: 15 }, ...(camera ? { deviceId: { exact: camera } } : { facingMode: 'user' }) } });
        if (id !== run) { stream.getTracks().forEach((t) => t.stop()); return false; }
        stream.getVideoTracks()[0].addEventListener('ended', () => { if (id === run) { api.stop(); onState('off', 'The camera was unplugged.'); } });
        video.srcObject = stream; await video.play();
        onState('starting', 'Loading the hand finder (about 8 MB, once)…');
        await load(); if (id !== run) return false;
        on = true; busy = false; onState('on', ''); pump(id); return true;
      } catch (e) { if (id === run) { api.stop(true); onState('off', WHY[e.name] ?? `Hand control could not start: ${e.message}`); } return false; }
    },
    stop(quiet) { on = false; run++; stream?.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; if (!quiet) onState('off', ''); },
    /** Cameras by name (names are only known once a camera was allowed). */
    async cameras() { const l = await navigator.mediaDevices?.enumerateDevices?.() ?? []; return l.filter((d) => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, name: d.label || `Camera ${i + 1}` })); },
    get camera() { return stream?.getVideoTracks()[0]?.getSettings().deviceId ?? ''; },
  };
  return api;
}
