// The "look" of the frame: tone mapping and ambient occlusion (AO). The light itself: main.js and skylight.js.
//
// Instead of drawing straight to the screen, the frame goes through a short chain of passes:
//   RenderPass  -> draws the scene into an off-screen image
//   GTAOPass    -> darkens creases and contact areas (where walls meet the ground, narrow gaps)
//   Lens        -> tabletop model only: shallow focus and a gentle colour grade (style.js)
//   Storybook   -> photo view only: painterly filter and ink outlines (style.js)
//   Bloom       -> soft glow around the brightest areas
//   OutputPass  -> tone mapping + conversion to screen colors (sRGB). Must be last.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { PaintShader, InkShader, SharpenShader, LensShader } from './style.js';

export function setupLook(renderer, scene, camera, clipBox) {
  // Neutral tone mapping keeps whites white and colors close to what we picked.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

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
  ao.updateGtaoMaterial({ radius: 8, distanceExponent: 1.4, thickness: 6, scale: 1.45, samples: 8 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, rings: 2, samples: 6 });
  if (clipBox) ao.setSceneClipBox(clipBox); // only the model, not the sky dome
  composer.addPass(ao);

  // The lens reads the depth that the AO pass has already drawn, so it costs no extra scene pass.
  const lens = new ShaderPass(LensShader);
  composer.addPass(lens);

  // Storybook passes (photo view only).
  const paint = new ShaderPass(PaintShader), ink = new ShaderPass(InkShader);
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.18, 0.5, 0.9);
  for (const p of [paint, ink, bloom]) { p.enabled = false; composer.addPass(p); }
  const setRes = () => {
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    paint.uniforms.resolution.value.copy(s); ink.uniforms.resolution.value.copy(s);
    sharpen.uniforms.resolution.value.copy(s); lens.uniforms.resolution.value.copy(s);
  };
  composer.addPass(new OutputPass());
  // Light sharpening (a simplified AMD FidelityFX CAS) after everything else: keeps edges crisp when the
  // internal resolution is below the screen's, the same trick Living DC uses.
  const sharpen = new ShaderPass(SharpenShader);
  composer.addPass(sharpen);
  setRes();
  let night = 0;

  return {
    mode: 'model',
    /** Depth of the frame just drawn (half size), or null without the AO pass. */
    depth: () => (ao.enabled ? ao.depthTexture : null),
    render() {
      const u = lens.uniforms;
      u.tDepth.value = ao.depthTexture; u.useDepth.value = ao.enabled ? 1 : 0; // without the AO pass there is no fresh depth
      u.near.value = camera.near; u.far.value = camera.far;
      composer.render();
    },
    /** Focus on what is `distance` meters away. Overviews get the most blur; close up it nearly disappears. */
    setFocus(distance) {
      lens.uniforms.focus.value = distance;
      lens.uniforms.blur.value = 1.2 + 2.2 * THREE.MathUtils.smoothstep(distance, 250, 1300);
    },
    setSize(w, h) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); setRes(); },
    /** 'model' (painted tabletop), 'photo' (Google tiles with the Storybook filter) or 'points' (plain). */
    setMode(mode) {
      // AgX rolls light off softly, like film: shade stays airy and brick does not turn blood-red. Photos and points keep exact colours.
      renderer.toneMapping = mode === 'model' ? THREE.AgXToneMapping : THREE.NeutralToneMapping; renderer.toneMappingExposure = mode === 'model' ? 1.05 : 1.0;
      lens.enabled = mode === 'model';
      paint.enabled = ink.enabled = mode === 'photo';
      this.mode = mode; this.setNight(night);
      sharpen.uniforms.guard.value = mode === 'photo' ? 1 : 0; // the neon-green guard is for the photo tiles
    },
    /** Glow: always in the photo view; in the model only once the windows light up (it costs a few milliseconds). */
    setNight(n) {
      night = n; lens.uniforms.day.value = 1 - n;
      bloom.enabled = this.mode === 'photo' || (this.mode === 'model' && n > 0.05);
      bloom.strength = this.mode === 'model' ? 0.17 * n : 0.18;
    },
    setSeason(s) { paint.uniforms.season.value.set(+(s === 0), +(s === 1), +(s === 2), +(s === 3)); },
    setPhotoSeason(on) { paint.uniforms.photoSeason.value = on ? 1 : 0; },
    setAO(on) { ao.enabled = on; },
  };
}
