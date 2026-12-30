// Realistic view: Google Photorealistic 3D Tiles (a 3D mesh built from aerial photos), streamed through
// Cesium ion with NASA's 3DTilesRenderer. They load once, during the opening
// screen, and stay in memory, so switching to this view is instant. Every visit therefore uses some of the free monthly
// quota. While the view is hidden, tiles for a new camera position are fetched only after the camera has come to rest.
//
// Google's rules: the logo and data credits must stay visible, and tiles may not be cached or saved.

import * as THREE from 'three';
import { TilesRenderer } from '3d-tiles-renderer';
import { CesiumIonAuthPlugin, GLTFExtensionsPlugin, ReorientationPlugin, TileCompressionPlugin } from '3d-tiles-renderer/plugins';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const GOOGLE_3D_TILES = 2275207; // Cesium ion asset id of Google Photorealistic 3D Tiles
const DEG = Math.PI / 180;

// Cut the world mesh down to our rectangle: any pixel outside it is thrown away.
function clipToTable(material, [x0, z0, x1, z1]) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;')
      .replace('void main() {', `void main() {\n  if (vWorldPos.x < ${x0.toFixed(1)} || vWorldPos.x > ${x1.toFixed(1)} || vWorldPos.z < ${z0.toFixed(1)} || vWorldPos.z > ${z1.toFixed(1)}) discard;`);
  };
  material.customProgramCacheKey = () => 'clip';
  material.needsUpdate = true;
}

// ---------- Pressing the scanned trees flat ----------
// Google's scan was taken in winter, so trees came out as grey melted lumps. Around every real mapped tree
// (OpenStreetMap) we push the scan's vertices down to the lowest point nearby (the real ground), then our
// own stylized tree stands on that spot. Building walls are protected: vertices inside a building footprint
// are never moved. Only our own data decides where this happens; nothing is traced from Google's mesh.
const FLAT_RADIUS = 10; // meters around each tree (big campus elms spread ~10 m)
const CELL = 10;         // grid cell size for fast "which tree is near this point?" lookups

function makeGrid(items, bounds) {
  const grid = new Map();
  items.forEach((item, i) => {
    const [x0, z0, x1, z1] = bounds(item);
    for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++)
      for (let iz = Math.floor(z0 / CELL); iz <= Math.floor(z1 / CELL); iz++) {
        const k = ix * 100003 + iz;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(i);
      }
  });
  return (x, z) => grid.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL)) || [];
}

// Is point (x, z) inside a flat [x0, z0, x1, z1, ...] ring? (ray-crossing test)
function inRing(r, x, z) {
  let inside = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    if ((r[i + 1] > z) !== (r[j + 1] > z) && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside;
  }
  return inside;
}

function makeFlattener(trees, footprints) {
  const R2 = FLAT_RADIUS * FLAT_RADIUS;
  const treesNear = makeGrid(trees, ([x, z]) => [x - FLAT_RADIUS, z - FLAT_RADIUS, x + FLAT_RADIUS, z + FLAT_RADIUS]);
  const boxes = footprints.map((r) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
    return [x0, z0, x1, z1];
  });
  const buildingsNear = makeGrid(boxes, (b) => b);
  const inBuilding = (x, z) => buildingsNear(x, z).some((i) => {
    const b = boxes[i];
    return x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3] && inRing(footprints[i], x, z);
  });
  const v = new THREE.Vector3(), inv = new THREE.Matrix4();

  return function flatten(scene) {
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh || !o.geometry.attributes.position) return;
      const pos = o.geometry.attributes.position, n = pos.count;
      const tree = new Int32Array(n).fill(-1), wy = new Float32Array(n), ground = new Map();
      // Pass 1: which vertices sit near a mapped tree, and how low does the scan go there (= the ground)?
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        let best = -1, bestD = R2;
        for (const t of treesNear(v.x, v.z)) {
          const d = (trees[t][0] - v.x) ** 2 + (trees[t][1] - v.z) ** 2;
          if (d < bestD) { bestD = d; best = t; }
        }
        if (best < 0 || inBuilding(v.x, v.z)) continue;
        tree[i] = best; wy[i] = v.y;
        ground.set(best, Math.min(ground.get(best) ?? Infinity, v.y));
      }
      if (!ground.size) return;
      // Pass 2: press everything that sticks up (up to 35 m) down onto that ground.
      inv.copy(o.matrixWorld).invert();
      for (let i = 0; i < n; i++) {
        if (tree[i] < 0) continue;
        const g = ground.get(tree[i]);
        if (wy[i] - g < 0.3 || wy[i] - g > 35) continue;
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        v.y = g;
        v.applyMatrix4(inv);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      pos.needsUpdate = true;
    });
  };
}

export function createRealistic({ renderer, camera, lat, lon, box, creditsEl, trees = [], footprints = [] }) {
  const token = typeof __CESIUM_TOKEN__ === 'string' ? __CESIUM_TOKEN__ : '';
  let tiles = null, aligned = false, models = 0, startedAt = 0;
  const status = { state: token ? 'idle' : 'failed', error: token ? '' : 'no-token', progress: 0 }; // state: idle, loading, ready, failed
  const flatten = makeFlattener(trees, footprints);
  // Tiles waiting to be flattened once they're placed in the scene. Some never are: the library also loads coarser pieces it ends up
  // not showing. So nothing may wait for this list to become empty, only for the placed ones in it.
  const pending = new Set();
  const placed = () => { for (const m of pending) if (m.parent) return true; return false; };
  const group = new THREE.Group();
  // The tiles plugin puts north at +Z and west at +X; our map has north at -Z and east at +X.
  // Half a turn about the vertical axis lines the photo mesh up with the map data (streets, trees, footprints).
  group.rotation.y = Math.PI;
  group.name = 'realistic';
  group.visible = false;

  function start() {
    tiles = new TilesRenderer();
    tiles.registerPlugin(new CesiumIonAuthPlugin({ apiToken: token, assetId: GOOGLE_3D_TILES, autoRefreshToken: true }));
    const draco = new DRACOLoader().setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    tiles.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: draco }));
    tiles.registerPlugin(new TileCompressionPlugin());
    // Rotate and move the globe so the Main Quad sits at (0, 0, 0) with +Y pointing up, in meters.
    // Height is the ground's height above the ellipsoid (~222 m above sea level, minus ~33 m geoid offset).
    tiles.registerPlugin(new ReorientationPlugin({ lat: lat * DEG, lon: lon * DEG, height: 189 }));
    tiles.errorTarget = 12; // lower = sharper but more downloads
    tiles.setCamera(camera);
    tiles.setResolutionFromRenderer(camera, renderer);
    tiles.addEventListener('load-model', ({ scene }) => {
      // Trilinear mipmapping is already on for the photo textures; anisotropic filtering on top keeps the ground
      // sharp at the shallow angles a tabletop view uses, instead of blurring into the distance.
      const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      scene.traverse((o) => {
        if (!o.material) return;
        clipToTable(o.material, box);
        if (o.material.map) { o.material.map.anisotropy = aniso; o.material.map.needsUpdate = true; }
      });
      models++; pending.add(scene);
      scene.traverse((o) => { if (o.material?.map) renderer.initTexture(o.material.map); }); // send the photo to the GPU now, not at the first look
    });
    tiles.addEventListener('dispose-model', ({ scene }) => pending.delete(scene));
    tiles.addEventListener('load-error', ({ error }) => {
      console.warn('3D tiles:', error.message);
      if (!models) fail(/401|403/.test(error.message) ? 'refused' : 'offline'); // nothing at all arrived
    });
    tiles.addEventListener('tiles-load-end', alignGround);
    group.add(tiles.group);
  }

  // The height above is a guess. Once detailed tiles arrive, find the real ground under the centre and
  // shift our wrapper group so it sits at y = 0. (The plugin owns tiles.group's position, so never touch that.)
  // Hits more than 200 m off are coarse whole-Earth tiles, not the ground: ignore them and try again later.
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 2000, 0), new THREE.Vector3(0, -1, 0));
  function alignGround() {
    if (aligned || !tiles) return;
    const hit = ray.intersectObject(tiles.group, true)[0];
    if (!hit || Math.abs(hit.point.y) > 200) return;
    group.position.y -= hit.point.y; group.updateMatrixWorld(); // not every update is followed by a drawn picture, which would do this
    aligned = Math.abs(hit.point.y) < 0.5;
  }

  // Google and data-provider credits, required on screen whenever tiles are shown.
  let lastCredits = '';
  function updateCredits() {
    if (!tiles || !group.visible) { creditsEl.hidden = true; return; }
    const html = tiles.getAttributions().map((a) => {
      if (a.type === 'html') return a.value;
      if (a.type === 'image') return a.value ? `<img src="${a.value}" alt="Google">` : '';
      const span = document.createElement('span'); span.textContent = a.value; return span.outerHTML;
    }).join(' ');
    if (html !== lastCredits) { creditsEl.innerHTML = html; lastCredits = html; }
    creditsEl.hidden = false;
  }

  // ---------- Loading ----------
  function fail(why) { if (status.state === 'loading') { status.state = 'failed'; status.error = why; status.progress = 1; } }
  // Ready = nothing is still downloading, the ground is aligned, the tiles are prepared, and that held for a few updates.
  let quiet = 0;
  function track() {
    if (status.state !== 'loading') return;
    const elapsed = performance.now() - startedAt;
    // The library's estimate starts at "100%" before it knows how many tiles exist, so cap it by a slow time ramp.
    status.progress = Math.max(status.progress, Math.min(0.97, tiles.loadProgress * 0.95, 0.05 + elapsed / 14000));
    quiet = !tiles.isLoading && aligned && !placed() && tiles.root ? quiet + 1 : 0;
    if (quiet > 12) { status.state = 'ready'; status.progress = 1; renderer.compile(group, camera, group.parent); }
    else if (elapsed > 40000 && !models) fail('offline');
  }

  let frame = 0, still = 0;
  const seen = new THREE.Vector3(), look = new THREE.Quaternion();
  return {
    group, status,
    /** Still fetching or preparing photo tiles, so the picture will change. */
    get busy() { return !!tiles && status.state !== 'failed' && (tiles.isLoading || placed()); },
    /** Start loading (once). Later calls do nothing, unless the last try failed. */
    load() {
      if (!token || status.state === 'loading' || status.state === 'ready') return;
      if (tiles) { group.remove(tiles.group); tiles.dispose(); }
      status.state = 'loading'; status.error = ''; status.progress = 0; startedAt = performance.now(); aligned = false; models = 0;
      start();
    },
    setVisible(on) { group.visible = on; still = 0; updateCredits(); },
    update() {
      if (!tiles || status.state === 'failed') return;
      frame++;
      if (!group.visible && status.state === 'ready') { // hidden: keep up with the camera, but only once it rests
        still = seen.distanceToSquared(camera.position) < 1 && look.angleTo(camera.quaternion) < 0.01 ? still + 1 : 0;
        seen.copy(camera.position); look.copy(camera.quaternion);
        if (still < 40 || frame % 6) return;
      }
      tiles.update();
      // Prepare newly placed tiles (they need a parent first so their world position is known).
      for (const m of pending) if (m.parent) { flatten(m); pending.delete(m); }
      track();
      if (frame % 30 === 0) { updateCredits(); alignGround(); }
    },
    resize() { if (tiles) tiles.setResolutionFromRenderer(camera, renderer); },
  };
}
