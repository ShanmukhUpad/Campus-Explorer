// The "look" of the frame: tone mapping, soft environment light, and ambient occlusion (AO).
//
// Instead of drawing straight to the screen, the frame goes through a short chain of passes:
//   RenderPass  -> draws the scene into an off-screen image
//   GTAOPass    -> darkens creases and contact areas (where walls meet the ground, narrow gaps)
//   Storybook   -> optional painterly filter, ink outlines and glow (style.js)
//   OutputPass  -> tone mapping + conversion to screen colors (sRGB). Must be last.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { PaintShader, InkShader, SharpenShader } from './style.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function setupLook(renderer, scene, camera, clipBox) {
  // Neutral tone mapping keeps whites white and colors close to what we picked.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

  // A soft, blurry "room" all around the model: gentle bounce light and faint reflections.
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;
  pmrem.dispose();

  // Off-screen image with 4x multisampling, so edges stay smooth (the composer loses the canvas's antialiasing).
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);

  composer.addPass(new RenderPass(scene, camera));

  // AO is soft and blurry anyway, so compute it at half resolution: about 4x cheaper on high-DPI screens.
  const ao = new GTAOPass(scene, camera, size.x / 2, size.y / 2);
  const aoSetSize = ao.setSize.bind(ao);
  ao.setSize = (w, h) => aoSetSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
  ao.output = GTAOPass.OUTPUT.Default; // scene with AO blended in
  ao.blendIntensity = 1.0;
  // Distances are in meters (1 unit = 1 m). Radius = how far a crease "reaches".
  ao.updateGtaoMaterial({ radius: 10, distanceExponent: 1.5, thickness: 5, scale: 1.4, samples: 12 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, rings: 2, samples: 8 });
  if (clipBox) ao.setSceneClipBox(clipBox); // only the model, not the sky dome
  composer.addPass(ao);

  // Storybook passes (off until switched on).
  const paint = new ShaderPass(PaintShader), ink = new ShaderPass(InkShader);
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.18, 0.5, 0.9);
  const storybook = [paint, ink, bloom];
  for (const p of storybook) { p.enabled = false; composer.addPass(p); }
  const setRes = () => {
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    paint.uniforms.resolution.value.copy(s); ink.uniforms.resolution.value.copy(s);
    sharpen.uniforms.resolution.value.copy(s);
  };
  composer.addPass(new OutputPass());
  // Light sharpening (a simplified AMD FidelityFX CAS) after everything else: keeps edges crisp when the
  // internal resolution is below the screen's, the same trick Living DC uses.
  const sharpen = new ShaderPass(SharpenShader);
  composer.addPass(sharpen);
  setRes();

  return {
    render: () => composer.render(),
    setSize(w, h) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); setRes(); },
    setStorybook(on) { for (const p of storybook) p.enabled = on; },
    setSeason(s) { paint.uniforms.season.value.set(+(s === 0), +(s === 1), +(s === 2), +(s === 3)); },
    setPhotoSeason(on) { paint.uniforms.photoSeason.value = on ? 1 : 0; },
    setAO(on) { ao.enabled = on; },
  };
}
