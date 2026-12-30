// Light from the sky. Shade outdoors isn't grey: it is lit by the blue sky above, the bright haze near the sun and the
// lawns and pavement below. So the real sky dome (sky.js) is photographed into a small panorama whenever the sun moves,
// and the whole model is lit by that picture. Windows mirror the same picture, clouds included.

import * as THREE from 'three';

export function createSkyLight(renderer, scene, sky) {
  const pmrem = new THREE.PMREMGenerator(renderer), room = new THREE.Scene();
  const ground = new THREE.Mesh(new THREE.CircleGeometry(9000, 48).rotateX(-Math.PI / 2).translate(0, -500, 0), new THREE.MeshBasicMaterial({ fog: false }));
  room.add(new THREE.Mesh(sky.geometry, sky.material), ground);
  room.children[0].frustumCulled = false;
  let target = null;
  const top = sky.material.uniforms.topColor.value, kept = new THREE.Color(), pale = new THREE.Color(0xa9b8c6);
  /** sunOnGround: how strongly the sun lights level ground (0 at night); snow: 0 or 1. */
  return function update(sunOnGround, snow) {
    const sun = 0.05 + 0.32 * sunOnGround; // sunlight that lawns, brick and paving throw back up, slightly warm
    ground.material.color.setRGB(sun * (snow ? 1.9 : 0.62), sun * (snow ? 1.95 : 0.56), sun * (snow ? 2.1 : 0.40), THREE.LinearSRGBColorSpace);
    if (sunOnGround <= 0) ground.material.color.setRGB(0.004, 0.006, 0.012, THREE.LinearSRGBColorSpace);
    // The painted sky is a deeper blue than real skylight; used as it is, it would turn every shaded roof navy.
    kept.copy(top); if (sunOnGround > 0) top.lerp(pale, 0.7 * Math.min(1, sunOnGround * 3));
    const next = pmrem.fromScene(room, 0, 1, 20000);
    top.copy(kept);
    scene.environment = next.texture; target?.dispose(); target = next;
  };
}
