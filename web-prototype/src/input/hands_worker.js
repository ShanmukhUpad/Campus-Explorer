// Finds hands, or eyes, in camera pictures, in the background so the 3D view stays smooth. Built into dist/hands/ by build.mjs and only
// loaded when hand control is switched on. hands.js starts it twice, once for each, so that looking for the face never holds up
// the hands. Pictures come in, 21 points per hand or two per face go out, nothing is kept.

import './own_site_only.js';
import { FaceDetector, FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

let finder = null, last = 0, how = null, loads = 0;
/** Can this browser draw off-screen in the background? The library needs it to read pictures. iPhones can from iOS 17 on. */
function canDraw() { try { const gl = new OffscreenCanvas(1, 1).getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; } catch { return false; } }
async function start(base, find) {
  how = [base, find];
  if (!canDraw()) throw new Error('this browser is too old for it. On an iPhone or iPad it needs iOS 17 or newer.');
  const files = await FilesetResolver.forVisionTasks(base, true); // the module build: workers of this kind cannot load the other one
  files.wasmLoaderPath += `?${++loads}`; // the loader does its work only the first time an address is loaded, and this may be a restart
  const options = (file) => ({ baseOptions: { modelAssetPath: `${base}/${file}`, delegate: 'CPU' }, runningMode: 'VIDEO',
    canvas: new OffscreenCanvas(1, 1) }); // the library picks one by the browser's name, and wrongly asks for the page (`document`) in Chrome, Edge and Firefox on iPhones. CPU: the graphics chip is busy with the campus: there it takes three times as long
  finder = find === 'eyes' ? await FaceDetector.createFromOptions(files, { ...options('face_finder.tflite'), minDetectionConfidence: 0.5 })
    : await HandLandmarker.createFromOptions(files, { ...options('hand_landmarker.task'), numHands: 2, minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.6, minTrackingConfidence: 0.6 });
}
/** The eyes of the nearest face: the person's right one, then the left. */
const eyesOf = (r) => (r.detections.length ? r.detections.reduce((a, b) => (b.boundingBox.width > a.boundingBox.width ? b : a)).keypoints.slice(0, 2).map((p) => ({ x: p.x, y: p.y })) : null);
const handsOf = (r) => r.landmarks.map((lm, i) => ({ lm, world: r.worldLandmarks[i], side: r.handedness[i]?.[0]?.categoryName }));

self.onmessage = async ({ data }) => {
  if (data.start) {
    try { await start(data.start, data.find); self.postMessage({ ready: true }); } catch (e) { self.postMessage({ error: e.message || String(e) }); }
    return;
  }
  const { picture, t } = data, t0 = performance.now(), eyes = how?.[1] === 'eyes';
  try {
    if (!finder) throw new Error('restarting');
    last = Math.max(last + 1, Math.round(t) || 0); // must always grow
    const r = finder.detectForVideo(picture, last);
    self.postMessage({ t, took: performance.now() - t0, aspect: picture.width / picture.height, ...(eyes ? { eyes: eyesOf(r) } : { hands: handsOf(r) }) });
  } catch (e) {
    self.postMessage({ t, hands: [], eyes: null, aspect: 16 / 9, problem: e.message || String(e) });
    if (finder) { const old = finder; finder = null; try { old.close(); } catch {} start(...how).catch((x) => self.postMessage({ error: x.message || String(x) })); } // one bad picture stops the finder for good: begin again
  }
  picture.close();
};
