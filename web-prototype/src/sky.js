// The sky: a big inside-out sphere with a shader, no image files. Everything follows the date and time sliders:
// blue by day, orange toward the sun at sunrise and sunset, violet at dusk, stars and the moon at night. Sun and moon
// stand where they really are over Champaign (sun.js), and the moon shows its real phase. Clouds and stars are decoration.

import * as THREE from 'three';

// Sky colours by the sun's height in degrees: overhead, at the horizon, and near the sun along the horizon.
const STOPS = [
  [-18, 0x050a1c, 0x0f1a38, 0x0f1a38],
  [-10, 0x0a1738, 0x22386a, 0x3f4a78],
  [-5,  0x17305f, 0x55709c, 0xc98068],
  [-1,  0x2c5596, 0x9fa3bd, 0xff9252],
  [3,   0x3f74b8, 0xcdbcc0, 0xffae62],
  [9,   0x1f74cc, 0xb2d3ea, 0xffdfb4],
  [20,  0x0f6cd2, 0xaed8f0, 0xdceaf0],
  [60,  0x0a62cc, 0xa8d5f2, 0xd2e6f2],
].map(([alt, ...c]) => [alt, ...c.map((h) => new THREE.Color(h))]);

export function createSky(radius = 15000) {
  const uniforms = {
    topColor: { value: new THREE.Color() }, horizonColor: { value: new THREE.Color() }, glowColor: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3(0, 1, 0) }, moonDir: { value: new THREE.Vector3(0, -1, 0) },
    day: { value: 1 }, night: { value: 0 }, clouds: { value: 1 },
  };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 48, 24),
    new THREE.ShaderMaterial({
      uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 topColor, horizonColor, glowColor, sunDir, moonDir;
        uniform float day, night, clouds;
        varying vec3 vDir;

        // Smooth random noise, layered at 5 sizes (fbm), for soft cloud shapes.
        float hash(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } // no sin(): GPUs round it differently from cell to cell
        float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }
        float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }

        float hashC(vec3 p) { p = fract((p + 0.37) * vec3(0.1031, 0.1130, 0.0973)); /* never exactly 0, which GPUs round either way */ p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        float noise3(vec3 p) {
          vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hashC(i), hashC(i + vec3(1,0,0)), f.x), mix(hashC(i + vec3(0,1,0)), hashC(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(hashC(i + vec3(0,0,1)), hashC(i + vec3(1,0,1)), f.x), mix(hashC(i + vec3(0,1,1)), hashC(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        // Heaped fair-weather clouds: round billows on a flatter base, bigger ones higher up.
        float heap(vec3 p) { float v = noise3(p) * 0.56; v += noise3(p * 2.1 + 5.0) * 0.26; v += noise3(p * 4.7 + 9.0) * 0.12; return v + noise3(p * 10.3) * 0.06; }

        void main() {
          vec3 d = normalize(vDir);
          float h = d.y, up = abs(h);
          // The table floats in the sky, so looking down past its rim shows sky too, a little paler than above.
          float k = pow(up, 0.55) * (h > 0.0 ? 1.0 : 0.72);
          vec3 col = mix(horizonColor, topColor, k);
          // Low sun: warm light spreads along the horizon on its side.
          float s = max(0.0, dot(d, sunDir)), side = max(0.0, dot(normalize(d.xz + 1e-5), normalize(sunDir.xz + 1e-5)));
          col = mix(col, glowColor, exp(-up * 5.0) * (0.25 + 0.75 * pow(side, 2.5)));
          // Stars: one possible star per small cell of the sphere, with random brightness.
          if (night > 0.01) {
            vec3 q = d * 170.0, c = floor(q); float r = hash3(c);
            vec3 at = c + 0.3 + 0.4 * vec3(hash3(c + 7.1), hash3(c + 13.7), hash3(c + 23.3));
            float star = step(0.975, r) * smoothstep(0.32, 0.05, length(q - at)) * (0.35 + 1.5 * pow(fract(r * 397.0), 5.0));
            col += vec3(0.85, 0.92, 1.0) * star * night * smoothstep(0.0, 0.2, up);
          }
          // Clouds: lit from the sun's side, with a cool shaded underside.
          if (clouds > 0.0 && up > 0.015) {
            vec3 cp = vec3(d.x, h * 2.1, d.z) * 3.0 + vec3(2.3, h > 0.0 ? 0.0 : 9.0, 7.7);
            float f = heap(cp), c = smoothstep(0.55, 0.60, f) * smoothstep(0.015, 0.11, up) * (1.0 - 0.75 * smoothstep(0.45, 0.85, up)) * (h > 0.0 ? 1.0 : 0.45) * clouds;
            if (c > 0.002) {
              float thick = smoothstep(0.55, 0.70, f), toSun = clamp(0.5 + 3.2 * (f - heap(cp + normalize(sunDir + vec3(0.0, 0.6, 0.0)) * 0.16)), 0.0, 1.0);
              vec3 lit = mix(vec3(1.9, 1.84, 1.74), glowColor * 1.5, 0.75 * (1.0 - smoothstep(0.02, 0.3, sunDir.y)));
              vec3 shade = mix(horizonColor, vec3(0.75, 0.80, 0.88), 0.55) * 0.95;
              vec3 cloud = mix(topColor * 1.5 + 0.004, mix(shade, lit, 0.25 + 0.75 * toSun), day);
              col = mix(col, cloud, c * mix(0.35, 0.8 + 0.2 * thick, day));
            }
          }
          // Sun and moon, drawn about three times their real size so they read on a screen.
          col += day * (vec3(1.0, 0.85, 0.6) * pow(s, 24.0) * 0.18 + vec3(1.6, 1.45, 1.15) * smoothstep(0.99985, 0.99993, s) * step(-0.01, h));
          float m = dot(d, moonDir), R = 0.017;
          vec3 off = (d - moonDir * m) / R; float rr = dot(off, off);
          if (m > 0.0 && rr < 1.3 && h > 0.0) {
            vec3 n = off - moonDir * sqrt(max(0.0, 1.0 - rr));                 // the visible half of a ball
            float light = smoothstep(-0.06, 0.12, dot(n, sunDir));              // the sun lights it: that is the phase
            vec3 moon = vec3(0.95, 0.94, 0.88) * (0.82 + 0.25 * noise(off.xy * 2.2 + off.z * 3.0));
            col = mix(col, max(col, moon), light * smoothstep(1.0, 0.9, rr) * mix(0.35, 1.0, 1.0 - day));
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  mesh.renderOrder = 10; // drawn after the model, so its shader only runs where sky is really visible
  mesh.frustumCulled = false;

  /** altitude: the sun's height in degrees; dir, moon: unit vectors toward the sun and the moon. */
  mesh.userData.setSun = (dir, altitude, moon) => {
    uniforms.sunDir.value.copy(dir).normalize();
    if (moon) uniforms.moonDir.value.copy(moon).normalize();
    let i = 0; while (i < STOPS.length - 2 && altitude > STOPS[i + 1][0]) i++;
    const a = STOPS[i], b = STOPS[i + 1], t = THREE.MathUtils.clamp((altitude - a[0]) / (b[0] - a[0]), 0, 1);
    uniforms.topColor.value.lerpColors(a[1], b[1], t);
    uniforms.horizonColor.value.lerpColors(a[2], b[2], t);
    uniforms.glowColor.value.lerpColors(a[3], b[3], t);
    uniforms.day.value = THREE.MathUtils.smoothstep(altitude, -6, 3);
    uniforms.night.value = 1 - THREE.MathUtils.smoothstep(altitude, -13, -5);
  };
  /** The colour distant things fade into (used for the haze), and the overhead colour (used for the fill light). */
  mesh.userData.horizon = () => uniforms.horizonColor.value;
  const mist = new THREE.Color(), pale = new THREE.Color(0xe6ebea);
  mesh.userData.mist = () => mist.copy(uniforms.horizonColor.value).lerp(pale, 0.12 * uniforms.day.value);
  mesh.userData.zenith = () => uniforms.topColor.value;
  return mesh;
}
