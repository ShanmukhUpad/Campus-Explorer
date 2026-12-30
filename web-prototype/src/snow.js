// Falling snow for winter.
//
// About 9,000 flakes live in a box that travels with the camera, so it is always snowing wherever you look and
// the box grows when you zoom out (flakes keep about the same size on screen). All movement happens on the GPU:
// each flake has a fixed starting point, and the shader moves it down and sideways with time, wrapping it back
// to the top of the box when it leaves the bottom. The flakes are drawn after the Storybook paint filter, so
// they stay crisp instead of being smeared into the painting. While nothing else moves, the campus isn't drawn again for
// them: the finished picture is kept as a copy, and each frame is that copy with the flakes at their new places.

import * as THREE from 'three';

const COUNT = 9000;

export function createSnow() {
  const base = new Float32Array(COUNT * 3), seed = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    base[i * 3] = Math.random(); base[i * 3 + 1] = Math.random(); base[i * 3 + 2] = Math.random();
    seed[i] = Math.random();
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(base, 3)); // 0..1 inside the box
  geom.setAttribute('seed', new THREE.BufferAttribute(seed, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uCenter: { value: new THREE.Vector3() },
      uBox: { value: 400 },              // box edge length in meters
      uPixel: { value: 1 },              // screen height / 2 / tan(fov / 2): meters to pixels at distance 1
    },
    vertexShader: /* glsl */`
      attribute float seed;
      uniform float uTime, uBox, uPixel;
      uniform vec3 uCenter;
      varying float vAlpha;
      void main() {
        float fall = (0.035 + 0.025 * seed) * uTime;                        // share of the box per second
        vec3 p = position;
        p.y -= fall;
        p.x += 0.012 * sin(uTime * (0.6 + seed) + seed * 40.0) + 0.006 * uTime; // flutter plus a light breeze
        p.z += 0.010 * cos(uTime * (0.5 + seed) + seed * 25.0);
        // Wrap into the box around the camera, using world-anchored cells so flakes don't slide when you move.
        vec3 world = (fract(p - uCenter / uBox) - 0.5) * uBox + uCenter;
        vec4 mv = modelViewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mv;
        float size = uBox * (0.0022 + 0.002 * seed);                         // flake size grows with the box
        gl_PointSize = clamp(size * uPixel / -mv.z, 1.5, 11.0);
        vAlpha = 0.95 * smoothstep(0.0, 0.08, -mv.z / uBox);                 // fade flakes right at the lens
      }`,
    fragmentShader: /* glsl */`
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = (1.0 - smoothstep(0.3, 0.5, d)) * vAlpha;                   // soft round flake
        if (a < 0.01) discard;
        // A faint grey rim, so flakes still read against snowy ground and white roofs.
        gl_FragColor = vec4(mix(vec3(1.0), vec3(0.62, 0.66, 0.74), smoothstep(0.18, 0.42, d)), a);
      }`,
  });

  const points = new THREE.Points(geom, material);
  points.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(points);
  const size = new THREE.Vector2();
  let on = false, kept = null; // the picture without flakes
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tKept: { value: null } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D tKept; void main() { gl_FragColor = vec4(texelFetch(tKept, ivec2(gl_FragCoord.xy), 0).rgb, 1.0); }' }));
  sheet.frustumCulled = false; const under = new THREE.Scene(); under.add(sheet);
  function keep(renderer) {
    renderer.getDrawingBufferSize(size);
    if (kept?.image.width !== size.x || kept.image.height !== size.y) { kept?.dispose(); kept = new THREE.FramebufferTexture(size.x, size.y); sheet.material.uniforms.tKept.value = kept; }
    renderer.setRenderTarget(null); renderer.copyFramebufferToTexture(kept);
  }

  return {
    setVisible(v) { on = v; },
    /** Draw on top of the finished frame. target: the point the camera orbits (the box sits between them). fresh: the campus was just drawn; otherwise its last picture is put back first. */
    render(renderer, camera, target, dt, fresh) {
      if (!on || !(fresh || kept)) return;
      const auto = renderer.autoClear;
      if (fresh) keep(renderer);
      renderer.autoClear = false;
      if (!fresh) renderer.render(under, camera);
      const u = material.uniforms;
      u.uTime.value += dt;
      const dist = camera.position.distanceTo(target);
      u.uBox.value = THREE.MathUtils.clamp(dist * 1.1, 120, 2500);
      u.uCenter.value.lerpVectors(camera.position, target, 0.45);
      renderer.getSize(size);
      u.uPixel.value = size.y / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
      renderer.render(scene, camera);
      renderer.autoClear = auto;
    },
  };
}
