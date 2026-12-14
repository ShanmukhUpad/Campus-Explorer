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
import { createStreetLabels } from './labels.js';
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
const table = buildTable(campus.outline, campus.radius);
scene.add(table);
const ground = buildGround(campus);
for (const m of Object.values(ground)) scene.add(m);
const buildings = buildBuildings(campus);
const buildingMesh = buildings.userData.merged; // the one mesh that actually draws all buildings
const edges = buildEdges(buildings); // kept outside `buildings` so clicking and search only see buildings
const trees = buildTrees(treeData);
scene.add(buildings, buildingMesh, edges, trees);

// Realistic view (Google Photorealistic 3D Tiles), off until switched on.
const realistic = createRealistic({ loaderEl: $('loading'), renderer, camera, lat: LAT, lon: LON, radius: campus.radius, outline: campus.outline, creditsEl: $('google-credits'),
  trees: treeData, footprints: campus.buildings.map((b) => b.r[0]) });
scene.add(realistic.group);

// Street names: HTML labels over the 3D view, so the Storybook filter can't smear them.
const streets = createStreetLabels(campus.roads, camera, $('labels'), {
  groundAt: (x, z) => realistic.groundAt(x, z), // pin names onto the real ground in Realistic view
  realOn: () => $('realistic').checked,
});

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

function select(mesh) {
  if (selected) selected.visible = false; // stand-ins are only drawn while selected
  selected = mesh;
  const panel = $('info');
  if (!mesh) { panel.hidden = true; return; }
  mesh.material = highlight;
  mesh.visible = !$('realistic').checked; // no highlight in Realistic view: the photo stays untouched
  const d = mesh.userData;
  $('info-name').textContent = d.name || 'Unnamed building';
  $('info-type').textContent = `${CATEGORY_STYLE[d.category].label} · ${d.kind.replaceAll('_', ' ')}`;
  $('info-height').textContent = `${d.height.toFixed(1)} m (${(d.height * 3.281).toFixed(0)} ft), about ${Math.max(1, Math.round(d.height / 3.5))} floors`;
  $('info-area').textContent = `${Math.round(d.area).toLocaleString()} m² footprint`;
  panel.hidden = false;
}

// Fly the camera to a building (used by search).
function flyTo(mesh) {
  const box = new THREE.Box3().setFromObject(mesh);
  const c = box.getCenter(new THREE.Vector3());
  const offset = camera.position.clone().sub(controls.target).setLength(Math.max(250, box.getSize(new THREE.Vector3()).length() * 3));
  const from = { t: controls.target.clone(), p: camera.position.clone() };
  const to = { t: c, p: c.clone().add(offset) };
  const start = performance.now();
  (function step(now) {
    const k = Math.min(1, (now - start) / 900), e = k * k * (3 - 2 * k); // smoothstep easing
    controls.target.lerpVectors(from.t, to.t, e);
    camera.position.lerpVectors(from.p, to.p, e);
    if (k < 1) requestAnimationFrame(step);
  })(start);
  select(mesh);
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
      o.visible = box.checked && (o === buildings || o === buildingMesh || o === trees || !$('realistic').checked);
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

// ---------- Minimize the side panel ----------
// The choice is remembered between visits.
function setCollapsed(on) {
  $('tools').classList.toggle('collapsed', on);
  $('collapse').textContent = on ? '+' : '–';
  $('collapse').title = on ? 'Show panel' : 'Minimize panel';
  $('collapse').setAttribute('aria-expanded', String(!on));
  try { localStorage.setItem('tools-collapsed', on ? '1' : '0'); } catch {}
}
$('collapse').addEventListener('click', () => setCollapsed(!$('tools').classList.contains('collapsed')));
try { setCollapsed(localStorage.getItem('tools-collapsed') === '1'); } catch {}

// ---------- Look toggles ----------
// Building style depends on two switches: Realistic view wins, otherwise white or type colors.
function applyStyle() {
  const real = $('realistic').checked, byType = $('color-by-type').checked;
  setColorMode(buildings, real ? 'hidden' : byType ? 'type' : 'white');
  if (selected) selected.visible = !real; // highlight box only in our own model, never over the photo
  legend.hidden = real || !byType;
  $('color-by-type').disabled = real;
  realistic.setVisible(real);
  // The photo mesh replaces our own ground, edges and trees; it also has its own baked-in lighting and shadows.
  // Our stylized trees stay in both views: in Realistic they replace the scan's flattened winter trees.
  for (const o of [edges, ...Object.values(ground)]) o.visible = !real && (o.userData.layerOn ?? true);
  look.setAO(!real && $('ao').checked);
  look.setPhotoSeason(real); // seasonal recoloring is for the photo tiles only
  $('sun-note').hidden = !real;
  table.position.y = real ? -12 : 0; // real ground isn't flat: drop the table so low spots aren't hidden
  refreshShadows();
}
$('color-by-type').addEventListener('change', applyStyle);
$('realistic').addEventListener('change', applyStyle);
if (!realistic.available) { $('realistic').disabled = true; $('realistic').parentElement.title = 'Add Cesium_Token to .env and rebuild'; }
legend.hidden = true;
$('street-names').addEventListener('change', (e) => streets.setVisible(e.target.checked));
$('storybook').addEventListener('change', (e) => { look.setStorybook(e.target.checked); sky.userData.setClouds(e.target.checked); });
$('season').addEventListener('change', () => applySeason());
$('windows').addEventListener('change', (e) => setWindows(buildings, e.target.checked));
$('ao').addEventListener('change', (e) => look.setAO(e.target.checked && !$('realistic').checked));

// ---------- Sun controls ----------
// Opens on a spring day: April 25 this year (UTC so the date picker doesn't slip a day).
$('date').valueAsDate = new Date(Date.UTC(new Date().getFullYear(), 3, 25));
$('time').addEventListener('input', updateSun);
$('date').addEventListener('input', updateSun);
$('solstice').addEventListener('click', () => {
  $('date').valueAsDate = new Date(new Date().getFullYear(), 5, 21);
  updateSun();
});
updateSun();

$('stats').textContent = `${buildings.children.length.toLocaleString()} buildings in Tall Grass, Naperville`;

// ---------- Render loop ----------
// Ambient occlusion only needs to cover the model itself, not the sky dome.
const modelBox = new THREE.Box3().setFromObject(buildings).union(new THREE.Box3().setFromObject(trees)).expandByScalar(20);
modelBox.min.y = -1;
const look = setupLook(renderer, scene, camera, modelBox);
seasonState.ready = true;
applySeason();
// Opening look: Realistic photo mesh with the Storybook filter. Set explicitly, because browsers may
// restore old checkbox states on reload.
$('storybook').checked = true;
look.setStorybook(true);
sky.userData.setClouds(true);
$('realistic').checked = realistic.available;
if (realistic.available) applyStyle();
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
  sky.position.copy(camera.position); // keep the sky centred on the viewer
  controls.update();
  realistic.update();
  streets.update();
  look.render();
  snow.render(renderer, camera, controls.target, dt); // on top of the painted frame, so flakes stay crisp
  adaptResolution(performance.now());
});
window.__campus = { scene, camera, controls, buildings, flyTo, select, renderer, realistic, getRatio: () => ratio }; // handy for debugging in the console
