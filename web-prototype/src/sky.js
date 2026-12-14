// Daytime sky: a big inside-out sphere with a gradient shader (deep blue overhead, pale near the horizon)
// and a soft glow where the sun is. No image files needed. It follows the sun slider: blue at midday,
// warm at sunrise/sunset, dark at night.

import * as THREE from 'three';

const DAY = { top: new THREE.Color(0x1d5fc4), horizon: new THREE.Color(0xb4d0ec) };
const DUSK = { top: new THREE.Color(0x2b3a67), horizon: new THREE.Color(0xf2a96b) };
const NIGHT = { top: new THREE.Color(0x05070d), horizon: new THREE.Color(0x141a26) };

export function createSky(radius = 15000) {
  const uniforms = {
    topColor: { value: DAY.top.clone() },
    horizonColor: { value: DAY.horizon.clone() },
    groundColor: { value: new THREE.Color(0x8a9199) },
    sunDir: { value: new THREE.Vector3(0, 1, 0) },
    sunGlow: { value: 1 },
    clouds: { value: 0 }, // 0 = clear sky, 1 = storybook clouds
  };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 32, 16),
    new THREE.ShaderMaterial({
      uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 topColor, horizonColor, groundColor, sunDir;
        uniform float sunGlow, clouds;
        varying vec3 vDir;

        // Smooth random noise, layered at 5 sizes (fbm), for soft cloud shapes.
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }

        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = h > 0.0 ? mix(horizonColor, topColor, pow(h, 0.55))
                             : mix(horizonColor, groundColor, min(1.0, -h * 6.0));
          float s = max(0.0, dot(d, normalize(sunDir)));
          col += sunGlow * (vec3(1.0, 0.85, 0.6) * pow(s, 12.0) * 0.35 + vec3(1.0, 0.97, 0.9) * pow(s, 900.0));
          if (clouds > 0.0 && h > 0.0) {
            vec2 cp = d.xz / (h + 0.12) * 1.4;                       // project onto a flat cloud layer
            float c = smoothstep(0.5, 0.7, fbm(cp)) * smoothstep(0.02, 0.18, h) * clouds;
            vec3 cloudCol = mix(vec3(1.0, 0.98, 0.95), horizonColor, 0.2) * (0.82 + 0.3 * fbm(cp * 2.0 + 3.0));
            col = mix(col, cloudCol * max(0.15, sunGlow), c * 0.9);
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;

  // altitude in degrees; dir = unit vector toward the sun. Returns the horizon colour (use it for fog).
  mesh.userData.setSun = (dir, altitude) => {
    uniforms.sunDir.value.copy(dir).normalize();
    const day = THREE.MathUtils.smoothstep(altitude, -4, 6);    // 0 at night, 1 in full day
    const w = Math.max(0, 1 - Math.abs(altitude - 1) / 7) * 0.7; // warm tint only within a few degrees of sunrise/sunset
    for (const k of ['top', 'horizon']) {
      const u = uniforms[k + 'Color'].value;
      u.copy(NIGHT[k]).lerp(DAY[k], day).lerp(DUSK[k], w * (k === 'top' ? 0.4 : 1));
    }
    uniforms.groundColor.value.copy(uniforms.horizonColor.value).multiplyScalar(0.55);
    uniforms.sunGlow.value = THREE.MathUtils.smoothstep(altitude, -3, 2);
    return uniforms.horizonColor.value;
  };
  mesh.userData.setClouds = (on) => { uniforms.clouds.value = on ? 1 : 0; };
  return mesh;
}
