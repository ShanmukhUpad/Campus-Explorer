// Lidar point cloud view: the whole campus as the USGS laser scan (April 2019), ~2.5 million points.
//
// The file is baked by tools/bake_pointcloud.py (see there for the format) and only downloaded when the view is
// switched on. Following the ArcGIS Pro point cloud workflow, it shows:
//   - all the points (noise removed), coloured by elevation
//   - a bare-earth digital elevation model (DEM) made from the ground points
//   - LAS dataset statistics (from the full 31 million points, before thinning)
//
// Rendering follows UIUC CS 418 (cs418.cs.illinois.edu/website/text/):
//   - per-instance frustum culling (nanite.html): the points are split into ~125 m tiles, each its own draw with a
//     bounding sphere, so tiles outside the view never reach the vertex shader;
//   - level of detail with no popping (nanite.html): each tile's points are shuffled once, so drawing only the first
//     part of a tile is an even random subset. Far tiles draw fewer, bigger points, keeping the gap between points on
//     screen about the same, and the count changes smoothly with distance;
//   - square-pixel coverage instead of point samples (aliasing.html): the round dot's edge becomes partial
//     multisample coverage (alpha to coverage on the 4x MSAA target), so dot edges are smooth and need no sorting;
//   - no discard and no depth writes from the fragment shader (gpu.html), so early depth testing keeps working, and
//     tiles are drawn near to far (three sorts opaque objects that way).

import * as THREE from 'three';

// Elevation ramp (low to high): deep blue, cyan, green, yellow, orange, red.
export const RAMP = [0x2c3e94, 0x2b9fd8, 0x4fc46b, 0xf2e64b, 0xf39a32, 0xd7302c];

const vertexShader = /* glsl */`
  uniform float uSize, uScale, uDensity;   // uDensity: share of the tile drawn (level of detail)
  uniform vec2 uElev;         // elevation colour range (m, relative to the median ground level)
  uniform vec3 uRamp[6];
  varying vec3 vColor;
  void main() {
    float t = clamp((position.y - uElev.x) / (uElev.y - uElev.x), 0.0, 1.0) * 5.0;
    int i = int(min(floor(t), 4.0));
    vColor = mix(uRamp[i], uRamp[i + 1], t - float(i));
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    // A point covers about uSize meters; when only part of a tile is drawn, the dots grow to fill the same area.
    gl_PointSize = clamp(uSize * uScale * inversesqrt(uDensity) / -mv.z, 1.5, 28.0);
  }`;
const fragmentShader = /* glsl */`
  varying vec3 vColor;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d), r2 = r * r;
    // Round dot with a soft one-pixel edge; alpha becomes multisample coverage (alpha to coverage).
    float alpha = 1.0 - smoothstep(0.5 - fwidth(r), 0.5, r);
    gl_FragColor = vec4(vColor * (1.0 - 0.9 * r2), alpha); // a little darker at the rim, so points read as dots
  }`;

const lin = (hex) => new THREE.Color(hex); // three converts sRGB hex to the linear working space
const TILE_M = 125;       // tile size for culling and level of detail (m)
const LOD_PX = 2.0;       // below this gap between neighbouring points on screen (pixels), draw fewer points
const _v = new THREE.Vector3();

/**
 * @param {object} o  url of the .bin.gz file, radius of the model (m), onProgress(0..1, text)
 */
export function createPointCloud({ url, onProgress = () => {} }) {
  const group = new THREE.Group();
  group.name = 'pointcloud';
  group.visible = false;
  const material = new THREE.ShaderMaterial({
    vertexShader, fragmentShader,
    uniforms: { uSize: { value: 1.6 }, uScale: { value: 800 }, uDensity: { value: 1 }, uElev: { value: new THREE.Vector2(-5, 30) }, uRamp: { value: RAMP.map(lin) } },
    alphaToCoverage: true,
  });
  const tiles = []; // { points, n, center }
  let header = null, loading = null, dem = null;

  async function fetchBytes() {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const total = Number(res.headers.get('content-length')) || 0;
    const reader = res.body.getReader(), chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length;
      onProgress(total ? 0.9 * got / total : 0.5, `Downloading lidar points… ${(got / 1e6).toFixed(1)} MB`);
    }
    let bytes = new Uint8Array(got), o = 0;
    for (const c of chunks) { bytes.set(c, o); o += c.length; }
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) { // still gzipped (the server didn't decompress it): unzip here
      onProgress(0.92, 'Unpacking…');
      bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    }
    return bytes.buffer;
  }

  function build(buf) {
    const dv = new DataView(buf);
    if (String.fromCharCode(...new Uint8Array(buf, 0, 4)) !== 'CPC1') throw new Error('Not a campus point cloud file');
    const hlen = dv.getUint32(4, true);
    header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hlen)));
    const base = 8 + hlen, n = header.n, A = header.arrays;
    const view = (k, T) => new T(buf, base + A[k][0], A[k][2]);
    const x = view('x', Int16Array), z = view('z', Int16Array), y = view('y', Int16Array);
    const demRaw = view('dem', Uint16Array);
    const D = header.dem, nd = D.n;
    dem = new Float32Array(nd * nd);
    for (let i = 0; i < dem.length; i++) dem[i] = D.min + demRaw[i] * D.scale - header.zref; // relative to zref
    // Sort the points into square tiles (counting sort), then shuffle each tile so any prefix is a random subset.
    const T = TILE_M, NT = Math.ceil((2 * header.radius) / T), key = new Uint16Array(n), count = new Uint32Array(NT * NT);
    for (let i = 0; i < n; i++) {
      const tx = Math.min(NT - 1, Math.max(0, Math.floor((x[i] * 0.1 + header.radius) / T)));
      const tz = Math.min(NT - 1, Math.max(0, Math.floor((z[i] * 0.1 + header.radius) / T)));
      count[key[i] = tz * NT + tx]++;
    }
    const start = new Uint32Array(NT * NT + 1);
    for (let k = 0; k < NT * NT; k++) start[k + 1] = start[k] + count[k];
    const fill = start.slice(0, NT * NT), order = new Uint32Array(n);
    for (let i = 0; i < n; i++) order[fill[key[i]]++] = i;
    let seed = 12345;
    const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let k = 0; k < NT * NT; k++) for (let a = start[k + 1] - 1; a > start[k]; a--) {
      const b = start[k] + Math.floor(rand() * (a - start[k] + 1)), t = order[a]; order[a] = order[b]; order[b] = t;
    }
    const pos = new Float32Array(n * 3);
    for (let j = 0; j < n; j++) { const i = order[j]; pos[j * 3] = x[i] * 0.1; pos[j * 3 + 1] = y[i] * 0.01; pos[j * 3 + 2] = z[i] * 0.1; }
    const attr = new THREE.BufferAttribute(pos, 3); // one GPU buffer, shared by every tile (each draws its own range)
    for (let k = 0; k < NT * NT; k++) {
      const c = count[k];
      if (!c) continue;
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', attr);
      geom.setDrawRange(start[k], c);
      const box = new THREE.Box3();
      for (let j = start[k]; j < start[k + 1]; j++) box.expandByPoint(_v.fromArray(pos, j * 3));
      geom.boundingBox = box;
      geom.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const points = new THREE.Points(geom, material);
      const tile = { points, start: start[k], n: c, density: 1 };
      // Each tile sets its own level of detail just before it's drawn (the material is shared, so force the upload).
      points.onBeforeRender = () => { material.uniforms.uDensity.value = tile.density; material.uniformsNeedUpdate = true; };
      tiles.push(tile);
      group.add(points);
    }
    material.uniforms.uSize.value = header.voxel_m;
    // Elevation colours span the measured range (relative to the median ground level).
    const [e0, e1] = header.stats.elevation_m;
    material.uniforms.uElev.value.set(e0 - header.zref, Math.min(e1 - header.zref, 45));
    group.add(buildDem(header, dem));
  }

  // Bare-earth DEM as a shaded surface, coloured by elevation, clipped to the campus circle.
  function buildDem(h, d) {
    const D = h.dem, nd = D.n, pos = new Float32Array(nd * nd * 3), col = new Float32Array(nd * nd * 3);
    let lo = Infinity, hi = -Infinity;
    for (const v of d) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const c = new THREE.Color(), ramp = RAMP.map(lin);
    for (let r = 0; r < nd; r++) for (let q = 0; q < nd; q++) {
      const i = r * nd + q, t = Math.min(0.999, (d[i] - lo) / (hi - lo)) * 5, k = Math.floor(t);
      pos.set([D.origin[0] + (q + 0.5) * D.cell, d[i], D.origin[1] + (r + 0.5) * D.cell], i * 3);
      c.copy(ramp[k]).lerp(ramp[k + 1], t - k).multiplyScalar(0.85);
      col.set([c.r, c.g, c.b], i * 3);
    }
    const idx = [], R2 = h.radius * h.radius;
    for (let r = 0; r < nd - 1; r++) for (let q = 0; q < nd - 1; q++) {
      const i = r * nd + q, cx = pos[i * 3] + D.cell / 2, cz = pos[i * 3 + 2] + D.cell / 2;
      if (cx * cx + cz * cz > R2) continue;
      idx.push(i, i + nd, i + 1, i + 1, i + nd, i + nd + 1);
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geom.setIndex(idx);
    geom.computeVertexNormals();
    const mesh = new THREE.Mesh(geom, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    mesh.name = 'dem';
    mesh.position.y = -0.3; // just under the ground points
    mesh.receiveShadow = true;
    mesh.visible = false;
    mesh.userData.range = [lo, hi];
    return mesh;
  }

  return {
    group,
    get header() { return header; },
    get loaded() { return !!header; },
    load() {
      if (!loading) loading = fetchBytes().then((buf) => { onProgress(0.96, 'Building the point cloud…'); build(buf); onProgress(1, ''); })
        .catch((e) => { loading = null; throw e; });
      return loading;
    },
    setVisible(on) { group.visible = on; },
    /** Per frame: choose how much of each tile to draw from its distance (level of detail). No allocation. */
    update(camera) {
      if (!group.visible || !header) return;
      const scale = material.uniforms.uScale.value * material.uniforms.uSize.value;
      for (const t of tiles) {
        const s = t.points.geometry.boundingSphere;
        const dist = Math.max(1, camera.position.distanceTo(s.center) - s.radius);
        const gapPx = scale / dist;                          // spacing of neighbouring points on screen
        const f = Math.min(1, Math.max(0.03, (gapPx / LOD_PX) ** 2));
        t.density = f;
        t.points.geometry.setDrawRange(t.start, Math.max(32, Math.round(t.n * f)));
      }
    },
    stats() { // how many points the last update chose to draw (before frustum culling)
      let n = 0;
      for (const t of tiles) n += t.points.geometry.drawRange.count;
      return { tiles: tiles.length, points: n };
    },
    setPointSize(scale) { if (header) material.uniforms.uSize.value = header.voxel_m * scale; },
    setDem(on) { const m = group.getObjectByName('dem'); if (m) m.visible = on; },
    demRange() { return group.getObjectByName('dem')?.userData.range; },
    /** pixels per meter at distance 1: call on resize so point sizes follow the screen */
    setViewport(heightPx, fovDeg) { material.uniforms.uScale.value = heightPx / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2)); },
    elevationRange() { return material.uniforms.uElev.value.toArray(); },
  };
}
