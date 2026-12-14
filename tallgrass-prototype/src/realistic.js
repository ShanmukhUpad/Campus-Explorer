// Realistic view: Google Photorealistic 3D Tiles (a 3D mesh built from aerial photos), streamed through
// Cesium ion with NASA's 3DTilesRenderer. Tiles load only after you first switch the view on, so a page
// visit that never uses it costs nothing from the free monthly quota.
//
// Google's rules: the logo and data credits must stay visible, and tiles may not be cached or saved.

import * as THREE from 'three';
import { TilesRenderer } from '3d-tiles-renderer';
import { CesiumIonAuthPlugin, GLTFExtensionsPlugin, ReorientationPlugin, TileCompressionPlugin } from '3d-tiles-renderer/plugins';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const GOOGLE_3D_TILES = 2275207; // Cesium ion asset id of Google Photorealistic 3D Tiles
const DEG = Math.PI / 180;

// Cut the world mesh down to the site box: any pixel outside the (convex) outline is thrown away.
// For each edge we test which side the pixel is on; outside any edge = discard.
function polygonTest(outline) {
  const pts = [];
  for (let i = 0; i < outline.length; i += 2) pts.push([outline[i], outline[i + 1]]);
  let area = 0;
  pts.forEach(([x0, z0], i) => { const [x1, z1] = pts[(i + 1) % pts.length]; area += x0 * z1 - x1 * z0; });
  const s = Math.sign(area);
  return pts.map(([x0, z0], i) => {
    const [x1, z1] = pts[(i + 1) % pts.length];
    const f = (v) => v.toFixed(2);
    return `${s.toFixed(1)} * ((${f(x1 - x0)}) * (vWorldPos.z - (${f(z0)})) - (${f(z1 - z0)}) * (vWorldPos.x - (${f(x0)}))) < 0.0`;
  }).join(' || ');
}

function clipToSite(material, outline) {
  const test = polygonTest(outline);
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;')
      .replace('void main() {', `void main() {\n  if (${test}) discard;`);
  };
  material.customProgramCacheKey = () => 'clip-site';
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

export function createRealistic({ loaderEl, renderer, camera, lat, lon, outline, creditsEl, trees = [], footprints = [] }) {
  const token = typeof __CESIUM_TOKEN__ === 'string' ? __CESIUM_TOKEN__ : '';
  let tiles = null, aligned = false;
  const flatten = makeFlattener(trees, footprints);
  const pending = new Set(); // tiles waiting to be flattened once they're placed in the scene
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
    // Rotate and move the globe so the site centre sits at (0, 0, 0) with +Y pointing up, in meters.
    // Height is the ground's height above the ellipsoid (~212 m above sea level, minus ~33 m geoid offset).
    tiles.registerPlugin(new ReorientationPlugin({ lat: lat * DEG, lon: lon * DEG, height: 179 }));
    tiles.errorTarget = 12; // lower = sharper but more downloads
    tiles.setCamera(camera);
    tiles.setResolutionFromRenderer(camera, renderer);
    tiles.addEventListener('load-model', ({ scene }) => {
      scene.traverse((o) => { if (o.material) clipToSite(o.material, outline); });
      pending.add(scene);
    });
    tiles.addEventListener('dispose-model', ({ scene }) => pending.delete(scene));
    tiles.addEventListener('load-error', ({ error }) => console.warn('3D tiles:', error.message));
    tiles.addEventListener('tiles-load-end', alignGround);
    group.add(tiles.group);
  }

  // The height above is a guess. Once detailed tiles arrive, find the real ground under the centre and
  // shift our wrapper group so it sits at y = 0. (The plugin owns tiles.group's position, so never touch that.)
  // Hits more than 200 m off are coarse whole-Earth tiles, not the ground: ignore them and try again later.
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 2000, 0), new THREE.Vector3(0, -1, 0));
  function alignGround() {
    if (aligned || !group.visible) return;
    const hit = ray.intersectObject(tiles.group, true)[0];
    if (!hit || Math.abs(hit.point.y) > 200) return;
    group.position.y -= hit.point.y;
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

  // ---------- Loading screen ----------
  // Tiles stream in piece by piece, so the first seconds look messy. Cover the view with a progress bar
  // until: nothing is still downloading, the ground is aligned, the winter trees are flattened, and a few
  // frames have been drawn. A 30 s fallback makes sure it can never get stuck.
  let loading = false, shown = 0, loadStart = 0, quietFrames = 0;
  const bar = loaderEl && loaderEl.querySelector('.bar i'), pct = loaderEl && loaderEl.querySelector('.pct');
  function showLoader() {
    if (!loaderEl) return;
    loading = true; shown = 0; quietFrames = 0; loadStart = performance.now();
    loaderEl.hidden = false; loaderEl.classList.remove('done');
  }
  function hideLoader() {
    loading = false;
    if (!loaderEl) return;
    bar.style.width = '100%'; pct.textContent = '100%';
    loaderEl.classList.add('done');                       // CSS fades it out
    setTimeout(() => { if (!loading) loaderEl.hidden = true; }, 600);
  }
  function updateLoader() {
    if (!loading) return;
    // The library's estimate starts at "100%" before it knows how many tiles exist, and dips as new tiles
    // get queued. So: cap it by a slow time ramp, ease towards it, and only ever move forward.
    const elapsed = performance.now() - loadStart;
    const target = Math.min(0.95, tiles.loadProgress * 0.9 + (aligned ? 0.05 : 0), 0.1 + elapsed / 15000);
    shown = Math.max(shown, shown + (target - shown) * 0.06);
    bar.style.width = `${(shown * 100).toFixed(0)}%`;
    pct.textContent = `${(shown * 100).toFixed(0)}%`;
    const settled = !tiles.isLoading && aligned && pending.size === 0 && tiles.root;
    quietFrames = settled ? quietFrames + 1 : 0;
    if (quietFrames > 20 || performance.now() - loadStart > 30000) hideLoader();
  }

  let frame = 0, everLoaded = false;
  // Height of the real (photo) ground at x, z, for pinning street names onto it. Takes the LOWEST hit, so a
  // tree or roof over the spot doesn't count. Null when the photo mesh isn't shown or nothing was hit.
  const probe = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3();
  function groundAt(x, z) {
    if (!tiles || !group.visible || !aligned) return null;
    probe.set(from.set(x, 300, z), DOWN);
    const hits = probe.intersectObject(tiles.group, true).filter((h) => Math.abs(h.point.y) < 60);
    return hits.length ? hits[hits.length - 1].point.y : null;
  }

  return {
    group,
    groundAt,
    available: !!token,
    setVisible(on) {
      if (on && !tiles) start();
      if (on && !everLoaded) { everLoaded = true; showLoader(); }
      if (!on && loading) hideLoader();
      group.visible = on;
      updateCredits();
    },
    update() {
      if (!tiles || !group.visible) return;
      tiles.update();
      // Flatten newly placed tiles (they need a parent first so their world position is known).
      for (const s of pending) if (s.parent) { flatten(s); pending.delete(s); }
      updateLoader();
      if (++frame % 30 === 0) { updateCredits(); alignGround(); }
    },
    resize() { if (tiles) tiles.setResolutionFromRenderer(camera, renderer); },
  };
}
