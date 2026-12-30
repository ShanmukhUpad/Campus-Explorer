// Finds hands in camera pictures, in the background so the 3D view stays smooth. Built into dist/hands/ by build.mjs and only
// loaded when hand control is switched on. Pictures come in, 21 points per hand go out, nothing is kept.

import './own_site_only.js';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

let finder = null, last = 0, how = null;
async function start(base, delegate) {
  how = [base, delegate]; last = 0;
  const files = await FilesetResolver.forVisionTasks(base, true); // the module build: workers of this kind cannot load the other one
  finder = await HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: `${base}/hand_landmarker.task`, delegate },
    runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.6, minTrackingConfidence: 0.6,
  });
}
self.onmessage = async ({ data }) => {
  if (data.start) {
    try { await start(data.start, data.delegate ?? 'CPU'); self.postMessage({ ready: true }); } catch (e) { self.postMessage({ error: e.message || String(e) }); }
    return;
  }
  const { picture, t } = data, t0 = performance.now();
  try {
    if (!finder) throw new Error('restarting');
    last = Math.max(last + 1, Math.round(t) || 0); // must always grow
    const r = finder.detectForVideo(picture, last);
    self.postMessage({ t, took: performance.now() - t0, aspect: picture.width / picture.height, hands: r.landmarks.map((lm, i) => ({ lm, world: r.worldLandmarks[i], side: r.handedness[i]?.[0]?.categoryName })) });
  } catch (e) {
    self.postMessage({ t, hands: [], aspect: 16 / 9, problem: e.message || String(e) });
    if (finder) { const old = finder; finder = null; try { old.close(); } catch {} start(...how).catch((x) => self.postMessage({ error: x.message || String(x) })); } // one bad picture stops the finder for good: begin again
  }
  picture.close();
};
