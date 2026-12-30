// The "look" of the frame: tone mapping and ambient occlusion (AO). The light itself: main.js and skylight.js.
//
// Instead of drawing straight to the screen, the frame goes through a short chain of passes:
//   ScenePass   -> draws the scene into an off-screen image and keeps its depth (how far away each pixel is), which the
//                  passes below, the outline and the lens all read. So the campus is drawn once per frame, not twice.
//   GTAOPass    -> how dark creases and contact areas are (where walls meet the ground, narrow gaps), as a small picture of its own
//   Lens        -> tabletop model only: applies that, shallow focus and a gentle colour grade (style.js). By day it also does the
//                  work of the OutputPass, which then rests: every pass less is one less trip of the whole picture through memory
//   Storybook   -> photo view only: painterly filter and ink outlines (style.js)
//   Bloom       -> soft glow around the brightest areas
//   OutputPass  -> tone mapping + conversion to screen colors (sRGB)
//   Sharpen     -> crisp edges and dithering (style.js). Must be last.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { PaintShader, InkShader, SharpenShader, LensShader, CreaseBlur, steadyCreases } from './style.js';

/** Draws the scene with 4x multisampling into its own picture; only this step needs smooth edges, the later ones are flat sheets. */
class ScenePass extends Pass {
  constructor(scene, camera, w, h) {
    super(); this.scene = scene; this.camera = camera; this.needsSwap = false; this.fresh = false;
    this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) });
  }
  setSize(w, h) { this.target.setSize(w, h); }
  render(renderer) { renderer.setRenderTarget(this.target); renderer.render(this.scene, this.camera); this.fresh = true; }
  dispose() { this.target.dispose(); }
}

export function setupLook(renderer, scene, camera, clipBox) {
  // Neutral tone mapping keeps whites white and colors close to what we picked.
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false }));
  const first = new ScenePass(scene, camera, size.x, size.y), depthPicture = first.target.depthTexture;
  composer.addPass(first);
  /** Whichever pass runs first after the scene reads the scene's picture; the rest read each other's, as usual. */
  const addPass = (pass) => {
    const draw = pass.render.bind(pass);
    pass.render = (r, write, read, ...rest) => { const from = first.fresh ? first.target : read; first.fresh = false; draw(r, write, from, ...rest); };
    composer.addPass(pass);
  };

  // AO is soft and blurry anyway, so compute it at half resolution: about 4x cheaper on high-DPI screens.
  const ao = new GTAOPass(scene, camera, size.x / 2, size.y / 2);
  const aoSetSize = ao.setSize.bind(ao);
  ao.setSize = (w, h) => aoSetSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
  ao.setGBuffer(depthPicture); // it works out which way surfaces face from the depth itself
  ao.output = GTAOPass.OUTPUT.Off; ao.needsSwap = false; // only makes its own picture (ao.gtaoMap); the lens darkens the scene with it
  // Distances are in meters (1 unit = 1 m). Radius = how far a crease "reaches".
  ao.updateGtaoMaterial({ radius: 8, distanceExponent: 1.4, thickness: 6, scale: 1.45, samples: 8 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 4, rings: 2, samples: 6 });
  // It passes on which way each surface faces, so that the smoothing after it need not work that out again for every neighbour it looks at.
  ao.gtaoMaterial.defines.FRAGMENT_OUTPUT = 'vec4(ao, viewNormal * 0.5 + 0.5)'; ao.pdMaterial.fragmentShader = CreaseBlur;
  ao.gtaoMaterial.fragmentShader = steadyCreases(ao.gtaoMaterial.fragmentShader);
  if (clipBox) ao.setSceneClipBox(clipBox); // only the model, not the sky dome
  composer.addPass(ao);

  const lens = new ShaderPass(LensShader);
  lens.uniforms.tAO.value = ao.gtaoMap; lens.material.toneMapped = false;
  addPass(lens);

  // Storybook passes (photo view only).
  const paint = new ShaderPass(PaintShader), ink = new ShaderPass(InkShader);
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.18, 0.5, 0.9);
  for (const p of [paint, ink, bloom]) { p.enabled = false; addPass(p); }
  const setRes = () => {
    const s = renderer.getDrawingBufferSize(new THREE.Vector2());
    paint.uniforms.resolution.value.copy(s); ink.uniforms.resolution.value.copy(s);
    sharpen.uniforms.resolution.value.copy(s); lens.uniforms.resolution.value.copy(s);
  };
  const output = new OutputPass();
  addPass(output);
  // Light sharpening (a simplified AMD FidelityFX CAS) after everything else: keeps edges crisp when the
  // internal resolution is below the screen's, the same trick Living DC uses.
  const sharpen = new ShaderPass(SharpenShader);
  addPass(sharpen);
  setRes();
  let night = 0, creases = true, mode = 'model';
  /** Which passes run. */
  function arrange() {
    const model = mode === 'model';
    lens.enabled = model; ao.enabled = model && creases; paint.enabled = ink.enabled = mode === 'photo';
    // Glow: always in the photo view; in the model only once the windows light up (it costs a few milliseconds).
    bloom.enabled = mode === 'photo' || (model && night > 0.05);
    output.enabled = !model || bloom.enabled; // the glow has to come before tone mapping
    lens.uniforms.finish.value = output.enabled ? 0 : 1; lens.uniforms.useAO.value = ao.enabled ? 1 : 0;
  }

  return {
    composer,
    get mode() { return mode; },
    /** Depth of the frame just drawn. */
    depth: () => depthPicture,
    render() {
      const u = lens.uniforms;
      u.tDepth.value = depthPicture; u.useDepth.value = 1; u.toneMappingExposure.value = renderer.toneMappingExposure;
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
    setMode(next) {
      mode = next;
      // AgX rolls light off softly, like film: shade stays airy and brick does not turn blood-red. Photos and points keep exact colours.
      renderer.toneMapping = mode === 'model' ? THREE.AgXToneMapping : THREE.NeutralToneMapping; renderer.toneMappingExposure = mode === 'model' ? 1.05 : 1.0;
      this.setNight(night);
      sharpen.uniforms.guard.value = mode === 'photo' ? 1 : 0; // the neon-green guard is for the photo tiles
    },
    setNight(n) {
      night = n; lens.uniforms.day.value = 1 - n;
      bloom.strength = mode === 'model' ? 0.17 * n : 0.18; arrange();
    },
    setSeason(s) { paint.uniforms.season.value.set(+(s === 0), +(s === 1), +(s === 2), +(s === 3)); },
    setPhotoSeason(on) { paint.uniforms.photoSeason.value = on ? 1 : 0; },
    setAO(on) { creases = on; arrange(); },
  };
}
