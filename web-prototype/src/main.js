// Campus planning table, mouse-and-screen prototype.
// Sets up the 3D scene, then wires the UI: select a building, search, sun/shadow slider, measure, layers.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import campus from '../data/campus.json';
import treeData from '../data/trees.json';
import { buildBuildings, buildEdges, buildGround, buildTable, setColorMode, setFacadeNight, setWindows, setSnow, CATEGORY_STYLE } from './campus.js';
import { SEASON_NAMES, seasonFromDate, GRASS, BASE } from './seasons.js';
import { createSnow } from './snow.js';

const snow = createSnow(); // falling snow, shown in winter
import { buildTrees } from './trees.js';
import { setupLook } from './look.js';
import { createRealistic } from './realistic.js';
import { createPointCloud, RAMP } from './pointcloud.js';
import { sunPosition } from './sun.js';
import { createKeyControls } from './keys.js';
import { createSky } from './sky.js';

const [LAT, LON] = campus.center;
const $ = (id) => document.getElementById(id);

// ---------- Renderer, scene, camera ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// The sun's shadow map covers the whole site and stays put in the world, so it only needs redrawing when the
// sun, the layers or the view mode change, not every frame. refreshShadows() asks for one redraw.
renderer.shadowMap.autoUpdate = false;
const refreshShadows = () => { renderer.shadowMap.needsUpdate = true; };
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// Daytime sky dome; its colour follows the sun slider. Fog uses the horizon colour so the edge blends in.
const sky = createSky();
scene.add(sky);
scene.fog = new THREE.Fog(0xcfe3f5, 4000, 9000);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 5, 20000);
camera.position.set(900, 1100, 1500);

// OrbitControls: left-drag to rotate, right-drag to pan, scroll to zoom. This is the "mouse" baseline for M5.
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.47; // don't go under the table
controls.minDistance = 60;
controls.maxDistance = 5000;
controls.target.set(0, 0, 0);
const updateKeys = createKeyControls(camera, controls); // WASD / arrows, Q/E turn, R/F zoom

// ---------- The model ----------
const table = buildTable(campus.radius);
const tableWood = table.children[0].material, WOOD = tableWood.color.getHex();
scene.add(table);
const ground = buildGround(campus);
for (const m of Object.values(ground)) scene.add(m);
const buildings = buildBuildings(campus);
const buildingMesh = buildings.userData.merged; // the one mesh that actually draws all buildings
const edges = buildEdges(buildings); // kept outside `buildings` so clicking and search only see buildings
const trees = buildTrees(treeData);
scene.add(buildings, buildingMesh, edges); // stylized trees are built but not shown (removed from the scene)

// Realistic view (Google Photorealistic 3D Tiles), off until switched on.
const realistic = createRealistic({ loaderEl: $('loading'), renderer, camera, lat: LAT, lon: LON, radius: campus.radius, creditsEl: $('google-credits'),
  trees: [], footprints: campus.buildings.map((b) => b.r[0]) });
scene.add(realistic.group);

// Lidar point cloud view (USGS 3DEP scan, April 2019). The ~15 MB file is only downloaded when switched on.
const pointcloud = createPointCloud({ url: 'campus_points.bin.gz', onProgress: (p, text) => { $('pc-status').textContent = text; } });
scene.add(pointcloud.group);

// ---------- Lights ----------
// Soft sky light so shadowed sides aren't black, plus one directional "sun" that casts shadows.
scene.add(new THREE.HemisphereLight(0xdfe9f5, 0x4a4033, 0.55));
const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
const S = campus.radius * 1.1;
Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 10, far: 6000 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 1.2;
sun.shadow.radius = 3; // blur shadow edges a little, like real sunlight
scene.add(sun, sun.target);

function updateSun() {
  const date = $('date').valueAsDate || new Date();
  const hour = parseFloat($('time').value);
  const { azimuth, altitude } = sunPosition(date, hour, LAT, LON);

  // Turn compass angles into a direction vector (x = east, z = south, y = up).
  const az = THREE.MathUtils.degToRad(azimuth), alt = THREE.MathUtils.degToRad(altitude);
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
  sky.userData.setSun(dir, altitude);
  sun.position.copy(dir.multiplyScalar(3000));

  // Below the horizon: no direct sun, just dim blue light.
  const up = Math.max(0, Math.min(1, altitude / 10));
  sun.intensity = 2.2 * up;
  setFacadeNight(buildings, THREE.MathUtils.clamp((3 - altitude) / 9, 0, 1)); // windows light up around sunset
  scene.fog.color.copy(sky.material.uniforms.horizonColor.value);

  const h = Math.floor(hour), m = Math.round((hour - h) * 60);
  const label = `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  $('time-label').textContent = label;
  $('sun-info').textContent = altitude > 0
    ? `Sun ${altitude.toFixed(0)}° up, from the ${compass(azimuth)}`
    : 'Sun is down';
  refreshShadows();
  applySeason(date);
}

// ---------- Seasons ----------
// Trees, grass, ground, roof snow and the photo filter follow the date ("Auto") or the season picked by hand.
// look (the render pipeline) is created further down; until then, only remember the season.
const seasonState = { current: -1, ready: false };
function applySeason(date = $('date').valueAsDate || new Date()) {
  if (!seasonState.ready) return;
  const pick = $('season').value;
  const s = pick === 'auto' ? seasonFromDate(date) : Number(pick);
  $('season').options[0].textContent = `Auto from date (${SEASON_NAMES[seasonFromDate(date)]})`;
  // The toolbar button shows the season's icon; its hover label names the choice.
  $('season-tool').dataset.season = s;
  $('season-tool').dataset.label = `Season: ${pick === 'auto' ? `auto from date (${SEASON_NAMES[s]})` : SEASON_NAMES[s]}`;
  if (s === seasonState.current) return;
  seasonState.current = s;
  trees.userData.setSeason(s);
  ground.grass.material.color.setHex(GRASS[s]);
  ground.base.material.color.setHex(BASE[s]);
  setSnow(buildings, s === 3 ? 1 : 0);
  look.setSeason(s);
  snow.setVisible(s === 3);
  refreshShadows(); // winter trees are smaller, so their shadows change
}
const compass = (a) => ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(a / 45) % 8];

// ---------- Selecting a building ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const highlight = [
  new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0x6a4c00, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  new THREE.MeshStandardMaterial({ color: 0xffc94d, emissive: 0x6a4c00, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
];
let selected = null;

function pick(event, objects) {
  const r = renderer.domElement.getBoundingClientRect();
  pointer.set(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  return raycaster.intersectObjects(objects, false)[0] || null;
}

// Where each number on the info card comes from (see tools/enrich_buildings.py). Estimates are labelled as such.
const FLOORS_SOURCE = { uiuc: 'UIUC Facilities & Services', web: 'published source', osm: 'OpenStreetMap', est: 'estimated from measured height' };
const HEIGHT_SOURCE = { lidar: 'measured (USGS lidar, 2019)', osm: 'OpenStreetMap', web: 'published source',
  floors: 'estimated from floor count', overture: 'estimate (Overture Maps)' };
function floorsText(d) {
  if (!d.floors) return 'Floors: unknown';
  const n = d.floors, word = n === 1 ? 'floor' : 'floors';
  let t = d.floorsSource === 'est' ? `About ${n} ${word}` : `${n} ${word}`;
  if (d.groundFloor && n > 1) t += ` (ground + ${n - 1})`;
  if (d.below) t += `, ${d.below} below ground`;
  return t;
}

function select(mesh) {
  if (selected) selected.visible = false; // stand-ins are only drawn while selected
  selected = mesh;
  const panel = $('info');
  if (!mesh) { panel.hidden = true; return; }
  mesh.material = highlight;
  mesh.visible = !overlayOn(); // no highlight over the photo or the point cloud: they stay untouched
  const d = mesh.userData;
  $('info-name').textContent = d.name || 'Unnamed building';
  $('info-type').textContent = `${CATEGORY_STYLE[d.category].label} · ${d.kind.replaceAll('_', ' ')}`;
  $('info-floors').textContent = floorsText(d);
  $('info-height').textContent = `${d.height.toFixed(1)} m (${(d.height * 3.281).toFixed(0)} ft) tall`;
  $('info-area').textContent = `${Math.round(d.area).toLocaleString()} m² footprint` + (d.year ? ` · built ${d.year}` : '');
  $('info-source').textContent = `Floors: ${FLOORS_SOURCE[d.floorsSource] ?? 'no data'} · Height: ${HEIGHT_SOURCE[d.heightSource]}`;
  panel.hidden = false;
}

// Fly the camera to a building (used by search).
// The flight is stepped by the main loop (one clock for everything). The look-at point moves in a straight line
// (lerp); the viewing direction turns along the sphere (quaternion slerp, CS 418 lerp.html) and the distance is
// lerped on its own, so the camera swings around instead of cutting through the scene. Smootherstep easing
// (6t^5 - 15t^4 + 10t^3) starts and stops with no jolt in speed or acceleration.
const flight = { on: false, t: 0, dur: 1.1, fromT: new THREE.Vector3(), toT: new THREE.Vector3(), dir: new THREE.Vector3(),
  q: new THREE.Quaternion(), qk: new THREE.Quaternion(), d0: 0, d1: 0 };
const _q0 = new THREE.Quaternion(), _off = new THREE.Vector3();
function flyTo(mesh) {
  const box = new THREE.Box3().setFromObject(mesh);
  const c = box.getCenter(new THREE.Vector3());
  _off.copy(camera.position).sub(controls.target);
  flight.fromT.copy(controls.target); flight.toT.copy(c);
  flight.d0 = _off.length(); flight.d1 = Math.max(250, box.getSize(new THREE.Vector3()).length() * 3);
  flight.dir.copy(_off).normalize();
  flight.q.identity(); // same viewing direction at both ends today; slerp keeps any future turn on the sphere
  flight.t = 0; flight.on = true;
  select(mesh);
}
function stepFlight(dt) {
  if (!flight.on) return;
  flight.t = Math.min(1, flight.t + dt / flight.dur);
  const k = flight.t, e = k * k * k * (k * (k * 6 - 15) + 10);
  controls.target.lerpVectors(flight.fromT, flight.toT, e);
  flight.qk.slerpQuaternions(_q0, flight.q, e);
  _off.copy(flight.dir).applyQuaternion(flight.qk).multiplyScalar(THREE.MathUtils.lerp(flight.d0, flight.d1, e));
  camera.position.copy(controls.target).add(_off);
  if (k >= 1) flight.on = false;
}
// Depth precision (CS 418 clipping.html: use the depth buffer's bits well). Depth resolution is spent mostly near
// the near plane, so keep it as far out as the view allows: a fixed 5 m wasted most of it when zoomed out, and
// the flat ground layers could flicker. Updated only when it changes by more than 10%.
function fitNearPlane() {
  const near = THREE.MathUtils.clamp(camera.position.distanceTo(controls.target) * 0.03, 2, 120);
  if (Math.abs(near - camera.near) > camera.near * 0.1) { camera.near = near; camera.updateProjectionMatrix(); }
}

// ---------- Measure tool ----------
// Click two points anywhere on the model. Shows straight-line, ground and height difference.
let measuring = false, measurePts = [];
const measureGroup = new THREE.Group();
scene.add(measureGroup);
const dotGeom = new THREE.SphereGeometry(4, 16, 12);
const dotMat = new THREE.MeshBasicMaterial({ color: 0xff3b6b, depthTest: false });
const lineMat = new THREE.LineBasicMaterial({ color: 0xff3b6b, depthTest: false });

function addMeasurePoint(p) {
  if (measurePts.length === 2) { measureGroup.clear(); measurePts = []; }
  measurePts.push(p);
  const dot = new THREE.Mesh(dotGeom, dotMat);
  dot.position.copy(p);
  dot.renderOrder = 10;
  measureGroup.add(dot);
  if (measurePts.length === 2) {
    const [a, b] = measurePts;
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), lineMat);
    line.renderOrder = 10;
    measureGroup.add(line);
    const straight = a.distanceTo(b), flat = Math.hypot(a.x - b.x, a.z - b.z), rise = Math.abs(a.y - b.y);
    $('measure-out').innerHTML = `<b>${straight.toFixed(1)} m</b> straight line (${(straight * 3.281).toFixed(0)} ft)<br>`
      + `${flat.toFixed(1)} m along the ground, ${rise.toFixed(1)} m height difference`
      + `<br><span class="muted">≈ ${Math.max(1, Math.round(flat / 80))} min walk</span>`;
  } else {
    $('measure-out').textContent = 'Now click the second point.';
  }
}

$('measure').addEventListener('click', () => {
  measuring = !measuring;
  $('measure').classList.toggle('on', measuring);
  $('measure').setAttribute('aria-pressed', String(measuring));
  $('measure-out').hidden = !measuring;
  measureGroup.clear(); measurePts = [];
  $('measure-out').textContent = measuring ? 'Click the first point on the model.' : '';
  renderer.domElement.style.cursor = measuring ? 'crosshair' : '';
});

// ---------- Mouse handling ----------
// A "click" is a press and release without dragging, so rotating the view never selects by accident.
let downAt = null;
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5 || e.button !== 0) return;
  if (measuring) {
    const hit = pick(e, [...buildings.children, ground.base]);
    if (hit) addMeasurePoint(hit.point);
  } else {
    const hit = pick(e, buildings.children);
    select(hit ? hit.object : null);
  }
});

// Hover: show the building name next to the cursor.
const tip = $('tooltip');
let hoverQueued = false;
renderer.domElement.addEventListener('pointermove', (e) => {
  if (hoverQueued || e.buttons) { tip.hidden = true; return; }
  hoverQueued = true;
  requestAnimationFrame(() => {
    hoverQueued = false;
    const hit = pick(e, buildings.children);
    const name = hit && hit.object.userData.name;
    tip.hidden = !name;
    if (name) { tip.textContent = name; tip.style.left = `${e.clientX + 14}px`; tip.style.top = `${e.clientY + 10}px`; }
  });
});

// ---------- Search ----------
const named = buildings.children.filter((m) => m.userData.name);
const list = $('names');
for (const n of [...new Set(named.map((m) => m.userData.name))].sort()) {
  const o = document.createElement('option'); o.value = n; list.appendChild(o);
}
$('search').addEventListener('change', (e) => {
  const q = e.target.value.trim().toLowerCase();
  if (!q) return;
  const hit = named.find((m) => m.userData.name.toLowerCase() === q)
    || named.find((m) => m.userData.name.toLowerCase().includes(q));
  if (hit) flyTo(hit);
});

// ---------- Layers ----------
const layerTargets = {
  buildings: [buildings, buildingMesh, edges], trees: [trees], roads: [ground.roads, ground.rail].filter(Boolean),
  paths: [ground.paths], grass: [ground.grass], water: [ground.water],
};
for (const box of document.querySelectorAll('[data-layer]')) {
  box.addEventListener('change', () => {
    for (const o of layerTargets[box.dataset.layer]) {
      o.userData.layerOn = box.checked;
      o.visible = box.checked && (o === buildings || o === buildingMesh || o === trees || !overlayOn());
    }
    refreshShadows();
  });
}
const legend = $('legend');
for (const s of Object.values(CATEGORY_STYLE)) {
  const li = document.createElement('li');
  li.innerHTML = `<i style="background:#${s.wall.toString(16).padStart(6, '0')}"></i>${s.label}`;
  legend.appendChild(li);
}

// ---------- Toolbar popovers ----------
// Search, shadow study and layers each open a small box under the toolbar; only one at a time. Esc closes it.
function openPop(name) {
  for (const b of document.querySelectorAll('[data-pop]')) {
    const on = b.dataset.pop === name;
    b.classList.toggle('open', on);
    b.setAttribute('aria-expanded', String(on));
    $(`pop-${b.dataset.pop}`).hidden = !on;
  }
  if (name === 'search') $('search').select();
}
for (const b of document.querySelectorAll('[data-pop]')) b.addEventListener('click', () => openPop(b.classList.contains('open') ? null : b.dataset.pop));
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') openPop(null); });

// ---------- Look toggles ----------
// Building style depends on the switches: Realistic view or the point cloud replace our model (only one of the two
// at a time), otherwise white or type colors.
const overlayOn = () => $('realistic').checked || $('pointcloud').checked;
function applyStyle() {
  const real = $('realistic').checked, points = $('pointcloud').checked, overlay = real || points;
  const byType = $('color-by-type').checked;
  setColorMode(buildings, overlay ? 'hidden' : byType ? 'type' : 'white', selected);
  if (selected) selected.visible = !overlay; // highlight box only in our own model, never over the photo or points
  legend.hidden = overlay || !byType;
  $('color-by-type').disabled = overlay;
  realistic.setVisible(real);
  // The photo mesh replaces our own ground, edges and trees; it also has its own baked-in lighting and shadows.
  // Trees are off in both views, and the scan's own trees are left as they are (not flattened).
  for (const o of [edges, ...Object.values(ground)]) o.visible = !overlay && (o.userData.layerOn ?? true);
  look.setAO(!overlay && $('ao').checked);
  look.setPhotoSeason(real); // seasonal recoloring is for the photo tiles only
  $('sun-note').hidden = !real;
  table.position.y = overlay ? -12 : 0; // real ground isn't flat: drop the table so low spots aren't hidden
  // Under the point cloud the wooden top would show brown through the gaps between points: make it a dark backdrop.
  tableWood.color.setHex(points ? 0x0b1428 : WOOD);
  $('pc-panel').hidden = !points;
  $('look-extra').hidden = legend.hidden && !points; // the box under the toolbar only appears when it has something
  pointcloud.setVisible(points && pointcloud.loaded);
  if (points && !pointcloud.loaded) {
    pointcloud.load().then(() => { showPointCloudInfo(); applyStyle(); })
      .catch((e) => { $('pc-status').textContent = `Could not load the point cloud (${e.message}).`; });
  }
  refreshShadows();
}

// ---------- Point cloud controls ----------
// Every point is shown, coloured by elevation; the legend gives the elevation range (and the DEM's when it's on).
const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;
function pcLegend() {
  const ul = $('pc-legend'), h = pointcloud.header;
  ul.innerHTML = '';
  if (!h) return;
  const ramp = (lo, hi) => {
    const li = document.createElement('li'); li.className = 'ramp';
    li.innerHTML = `<b style="background:linear-gradient(90deg,${RAMP.map(hex).join(',')})"></b><span><em>${lo}</em><em>${hi}</em></span>`;
    ul.appendChild(li);
  };
  const [lo, hi] = pointcloud.elevationRange();
  ramp(`${(lo + h.zref).toFixed(0)} m`, `${(hi + h.zref).toFixed(0)} m above sea level`);
  if ($('pc-dem').checked && pointcloud.demRange()) {
    const [dlo, dhi] = pointcloud.demRange();
    ramp(`DEM ${(dlo + h.zref).toFixed(0)} m`, `${(dhi + h.zref).toFixed(0)} m`);
  }
}
function showPointCloudInfo() {
  const h = pointcloud.header, st = h.stats, M = (v) => `${(v / 1e6).toFixed(1)} million`;
  const rows = [
    ['Captured', new Date(h.source.captured + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })],
    ['Points in the 1 km circle', M(st.points)], ['Density', `${st.density_per_m2} per m²`],
    ['1st returns', `${st.first_return_pct}%`], ['Single returns', `${st.single_return_pct}%`], ['Ground', `${st.ground_pct}%`],
    ['Elevation', `${st.elevation_m[0]} – ${st.elevation_m[1]} m`],
    ['Shown here', `${M(h.n)} (one per ${h.voxel_m} m cube)`],
    ...Object.entries(st.classes).map(([name, c]) => [`${name} (class ${c.code})`, `${c.pct}%`]),
  ];
  $('pc-stats').innerHTML = rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');
  $('pc-stats-box').hidden = false;
  $('pc-status').textContent = '';
  pcLegend();
}
$('pc-size').addEventListener('input', (e) => pointcloud.setPointSize(parseFloat(e.target.value)));
$('pc-dem').addEventListener('change', (e) => { pointcloud.setDem(e.target.checked); pcLegend(); refreshShadows(); });
// The point cloud is shown plain: Storybook (paint, ink, bloom) is switched off while it's on, and restored after.
let storybookBefore = null;
function setStorybookFor(points) {
  const box = $('storybook');
  if (points && storybookBefore === null) { storybookBefore = box.checked; box.checked = false; }
  else if (!points && storybookBefore !== null) { box.checked = storybookBefore; storybookBefore = null; }
  else return;
  box.disabled = points;
  box.dispatchEvent(new Event('change'));
}
$('pointcloud').addEventListener('change', (e) => {
  if (e.target.checked) $('realistic').checked = false;
  setStorybookFor(e.target.checked);
  applyStyle();
});
$('realistic').addEventListener('change', (e) => { if (e.target.checked) { $('pointcloud').checked = false; setStorybookFor(false); } });
$('color-by-type').addEventListener('change', applyStyle);
$('realistic').addEventListener('change', applyStyle);
if (!realistic.available) { $('realistic').disabled = true; $('realistic').parentElement.title = 'Add Cesium_Token to .env and rebuild'; }
legend.hidden = true;
$('storybook').addEventListener('change', (e) => { look.setStorybook(e.target.checked); sky.userData.setClouds(e.target.checked); });
$('season').addEventListener('change', () => applySeason());
$('windows').addEventListener('change', (e) => setWindows(buildings, e.target.checked));
$('ao').addEventListener('change', (e) => look.setAO(e.target.checked && !overlayOn()));

// ---------- Sun controls ----------
$('date').valueAsDate = new Date(new Date().getFullYear(), 5, 21); // opens on June 21 (summer, long shadows)
$('time').addEventListener('input', updateSun);
$('date').addEventListener('input', updateSun);
$('solstice').addEventListener('click', () => {
  $('date').valueAsDate = new Date(new Date().getFullYear(), 5, 21);
  updateSun();
});
updateSun();

$('stats').textContent = `${buildings.children.length.toLocaleString()} buildings within ${campus.radius / 1000} km of the Main Quad`;

// ---------- Render loop ----------
// Ambient occlusion only needs to cover the model itself, not the sky dome.
const modelBox = new THREE.Box3().setFromObject(buildings).union(new THREE.Box3().setFromObject(trees)).expandByScalar(20);
modelBox.min.y = -1;
const look = setupLook(renderer, scene, camera, modelBox);
seasonState.ready = true;
applySeason();
look.setStorybook($('storybook').checked);
sky.userData.setClouds($('storybook').checked);
// ---------- Resolution budget ----------
// Render at most ~2.4 million pixels (about 1920x1250), whatever the screen's density, and step the internal
// resolution down when the frame rate drops, back up when there's headroom. The sharpening pass hides the difference.
const PIXEL_BUDGET = 2.4e6;
const budgetRatio = () => Math.min(window.devicePixelRatio, 2, Math.sqrt(PIXEL_BUDGET / (window.innerWidth * window.innerHeight)));
let maxRatio = budgetRatio(), ratio = maxRatio;
function applyRatio(r) {
  ratio = r;
  renderer.setPixelRatio(r);
  renderer.setSize(window.innerWidth, window.innerHeight);
  look.setSize(window.innerWidth, window.innerHeight);
  realistic.resize();
  pointcloud.setViewport(window.innerHeight * r, camera.fov); // point sizes are in framebuffer pixels
}
applyRatio(ratio);
let fpsTime = 0, fpsFrames = 0, lastFrame = performance.now(), goodSeconds = 0;
function adaptResolution(now) {
  const dt = now - lastFrame; lastFrame = now;
  if (document.hidden || dt > 250) return; // background tab or a one-off stall: don't judge
  fpsTime += dt; fpsFrames++;
  if (fpsTime < 1000) return;
  const fps = (fpsFrames * 1000) / fpsTime; fpsTime = 0; fpsFrames = 0;
  if (fps < 45 && ratio > 0.75) { applyRatio(Math.max(0.75, ratio - 0.15)); goodSeconds = 0; }
  else if (fps > 57 && ratio < maxRatio) { if (++goodSeconds >= 3) { applyRatio(Math.min(maxRatio, ratio + 0.1)); goodSeconds = 0; } }
  else goodSeconds = 0;
}
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  maxRatio = budgetRatio();
  applyRatio(Math.min(ratio, maxRatio));
});
const timer = new THREE.Timer();
renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.1);
  updateKeys(dt);
  stepFlight(dt);
  sky.position.copy(camera.position); // keep the sky centred on the viewer
  controls.update();
  fitNearPlane();
  pointcloud.update(camera);
  realistic.update();
  look.render();
  snow.render(renderer, camera, controls.target, dt); // on top of the painted frame, so flakes stay crisp
  adaptResolution(performance.now());
});
window.__campus = { scene, camera, controls, buildings, flyTo, select, renderer, pointcloud, getRatio: () => ratio }; // handy for debugging in the console

// Opening view: Realistic on (when a token is built in), then fly to the Illini Union.
if (realistic.available) applyStyle(); else $('realistic').checked = false;
$('search').value = 'Illini Union';
$('search').dispatchEvent(new Event('change'));
