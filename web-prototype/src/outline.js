// The orange line around the selected building. The building itself is left as it is: its shape is drawn into a hidden
// one-colour picture, and every pixel just outside that shape is painted orange on top of the finished frame. Where
// something stands in front of the building the line is fainter.

import * as THREE from 'three';

const ORANGE = 0xff5f05, WIDTH = 3; // CSS pixels

export function createOutline(renderer) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const mask = new THREE.WebGLRenderTarget(size.x, size.y, { samples: 4, depthBuffer: true });
  const shape = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { tDepth: { value: null }, useDepth: { value: 0 }, near: { value: 1 }, far: { value: 1 }, res: { value: size.clone() } },
    vertexShader: 'varying float vD; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vD = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform sampler2D tDepth; uniform float useDepth, near, far; uniform vec2 res; varying float vD;
      void main() { float z = texture2D(tDepth, gl_FragCoord.xy / res).r, d = near * far / (far - z * (far - near));
        gl_FragColor = vec4(1.0, useDepth > 0.5 && d < vD - max(1.5, vD * 0.012) ? 0.0 : 1.0, 0.0, 1.0); }` })); // red: the shape, green: the part nothing hides
  shape.matrixAutoUpdate = false; shape.frustumCulled = false;
  const room = new THREE.Scene(); room.add(shape); room.matrixWorldAutoUpdate = false;

  const line = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { tMask: { value: mask.texture }, px: { value: new THREE.Vector2() }, color: { value: new THREE.Color(ORANGE).convertLinearToSRGB() } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tMask; uniform vec2 px; uniform vec3 color; varying vec2 vUv;
      void main() {
        float inside = texture2D(tMask, vUv).r; if (inside > 0.99) discard;
        vec2 near = vec2(0.0);
        for (int i = 0; i < 16; i++) { float a = float(i) * 0.392699; vec2 o = vec2(cos(a), sin(a)) * px; near = max(near, max(texture2D(tMask, vUv + o).rg, texture2D(tMask, vUv + o * 0.5).rg)); }
        float alpha = near.r * (1.0 - inside) * mix(0.35, 1.0, near.g); if (alpha < 0.01) discard;
        gl_FragColor = vec4(color, alpha); }` }));
  line.frustumCulled = false;
  const sheet = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); sheet.add(line);
  const clear = new THREE.Color();

  return {
    /** Draws the line around `mesh` over the frame that was just painted. depth: the scene's depth picture, if there is a fresh one. */
    render(camera, mesh, depth) {
      if (!mesh) return;
      renderer.getDrawingBufferSize(size); if (mask.width !== size.x || mask.height !== size.y) mask.setSize(size.x, size.y);
      const u = shape.material.uniforms; u.tDepth.value = depth; u.useDepth.value = depth ? 1 : 0; u.near.value = camera.near; u.far.value = camera.far; u.res.value.copy(size);
      const w = WIDTH * renderer.getPixelRatio(); line.material.uniforms.px.value.set(w / size.x, w / size.y);
      mesh.updateWorldMatrix(true, false); shape.geometry = mesh.geometry; shape.matrixWorld.copy(mesh.matrixWorld);
      const auto = renderer.autoClear, target = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), shadows = renderer.shadowMap.autoUpdate; renderer.getClearColor(clear);
      renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0x000000, 0); renderer.autoClear = true;
      renderer.setRenderTarget(mask); renderer.render(room, camera);
      renderer.setRenderTarget(null); renderer.autoClear = false; renderer.render(sheet, flat);
      renderer.setRenderTarget(target); renderer.autoClear = auto; renderer.setClearColor(clear, alpha); renderer.shadowMap.autoUpdate = shadows;
    },
  };
}
