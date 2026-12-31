// Campus planning table, mouse-and-screen prototype.
// Sets up the 3D scene, then wires the UI: select a building, search, sun/shadow slider, measure, layers.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import campus from '../data/campus.json';
import PHOTOS from '../data/facade_photos.json';
import roofData from '../data/roofs.bin.gz';
import treeData from '../data/trees_lidar.bin.gz';
import groundData from '../data/ground.bin.gz';
import OUTSIDE from '../data/outside.json';
import creekData from '../data/creek.bin.gz';
import hollowData from '../data/hollows.bin.gz';
import streetData from '../data/streets.json';
import zoning from '../data/zoning.json';
import { buildBuildings, buildGround, buildTable, setColorMode, setFacadeNight, setWindows, setSnow, CATEGORY_STYLE } from './campus.js';
import { SEASON_NAMES, seasonFromDate, GRASS, BASE } from './seasons.js';
import { createSnow } from './snow.js';
import { drawInPieces } from './pieces.js';
import { readRoofs } from './roofs.js';
import { addNew } from './newbuildings.js';
import { buildTrees } from './trees.js';
import { buildTerrace } from './terrace.js';
import { buildPorch, underPorch } from './porch.js';
import { buildCourtyard } from './courtyard.js';
import { readCreek } from './creek.js';
import { createSearch } from './search.js';
import { setupLook } from './look.js';
import { createOutline } from './outline.js';
import { createRealistic } from './realistic.js';
import { createPointCloud, RAMP } from './pointcloud.js';
import { sunPosition, moonPosition } from './sun.js';
import { createKeyControls } from './keys.js';
import { createPointer } from './input/pointer.js';
import { createEditor } from './plan/editor.js';
import { createStreets } from './plan/streets.js';
import { createStreetCard } from './plan/streetcard.js';
import { createImpact } from './plan/impactcard.js';
import { createShare } from './plan/share.js';
import { createRemotes } from './input/remotes.js';
import { createSky } from './sky.js';
import { createSkyLight } from './skylight.js';
import { createWalk } from './walk.js';
import { createGrass } from './grass.js';
import { createSigns } from './signs.js';
import { createMorrow } from './morrow.js';
import { createBuses } from './buses.js';
import OFFICIAL from '../data/uiuc_floors.json';
import HERITAGE from '../data/heritage.json';
import BUSES from '../data/buses.json';
import { createLookup } from './assistant/lookup.js';
import { createActions } from './assistant/actions.js';
import { createAssistant } from './assistant/panel.js';

const snow = createSnow(); // falling snow, shown in winter
const [LAT, LON] = campus.center;
const $ = (id) => document.getElementById(id);

// ---------- Drawing only when needed ----------
// The picture is drawn while something moves or changes and then left alone, so a still campus costs almost nothing.
// Any input wakes it; code that changes the scene by itself (a finished calculation, a loaded file) calls wake().
let awake = 3, sinceDrawn = 0; // seconds
const wake = (seconds = 0.8) => { awake = Math.max(awake, seconds); };
for (const e of ['pointerdown', 'pointerup', 'wheel', 'keydown', 'keyup', 'input', 'change', 'click', 'resize', 'focus']) window.addEventListener(e, () => wake(), { capture: true, passive: true });
window.addEventListener('pointermove', (e) => { if (e.buttons || e.target === renderer.domElement) wake(0.3); }, { capture: true, passive: true }); // over the toolbar nothing in the scene changes
document.addEventListener('visibilitychange', () => wake());

// ---------- Renderer, scene, camera ----------
const renderer = new THREE.WebGLRenderer(); // no antialiasing here: only finished sheets reach the canvas, edges are smoothed in look.js
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// The sun's shadow map covers the whole site and stays put in the world, so it only needs redrawing when the
// sun, the layers or the view mode change, not every frame. refreshShadows() asks for one redraw.
renderer.shadowMap.autoUpdate = false;
const refreshShadows = () => { renderer.shadowMap.needsUpdate = true; trees?.userData.castShadows(); };
let trees = null;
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
controls.maxDistance = 7500;
controls.target.set(0, 0, 0);
const updateKeys = createKeyControls(camera, controls); // WASD / arrows, Q/E turn, R/F zoom

// ---------- The model ----------
const table = buildTable(campus.box);
const tableParts = ['wood', 'edge', 'legWood'].map((k) => { const m = table.userData[k].material ?? table.userData[k]; return { m, hex: m.color.getHex() }; });
scene.add(table);
const creek = readCreek(creekData, hollowData);
const ground = { ...buildGround(campus, groundData, creek, underPorch, new Set(streetData.drop)), terrace: buildTerrace(), porch: buildPorch(), courtyard: buildCourtyard(creek.dip) };
for (const m of Object.values(ground)) scene.add(m);
const buildings = buildBuildings(campus, addNew(campus, readRoofs(roofData, campus.buildings)));
const buildingMesh = buildings.userData.merged; // the one mesh that actually draws all buildings
trees = buildTrees(treeData, creek.dip); // every treetop in the lidar scan
scene.add(buildings, buildingMesh, trees);
// What is likely to hide other things is drawn first, and what lies below everything last, so hidden ground is never painted
// (CS 418 gpu.html, early z): buildings, trees, streets and paths, lawns, the ground, the table, the sky.
drawInPieces(buildingMesh).renderOrder = -2; trees.renderOrder = -1;
ground.grass.renderOrder = 1; ground.base.renderOrder = 2; for (const m of table.children) m.renderOrder = 3;

// Realistic view (Google Photorealistic 3D Tiles). Loaded once behind the opening screen, shown when switched on.
const realistic = createRealistic({ renderer, camera, lat: LAT, lon: LON, box: campus.box, creditsEl: $('google-credits'),
  trees: [], footprints: campus.buildings.map((b) => b.r[0]) });
scene.add(realistic.group);

// Lidar point cloud view (USGS 3DEP scan, April 2019). Also loaded once behind the opening screen (10 MB).
let pcProgress = 0;
const pointcloud = createPointCloud({ url: 'campus_points.bin.gz', onProgress: (p, text) => { pcProgress = p; $('pc-status').textContent = text; } });
scene.add(pointcloud.group);

// ---------- Lights ----------
// Gallery light: a cool, soft fill from above with warm bounce from the table, plus one warm key light, the "sun",
// which casts shadows from the real sun direction for the chosen date and time.
const fill = new THREE.HemisphereLight(0xb9cdf2, 0x7d6a55, 0.8);
scene.add(fill);
const sun = new THREE.DirectionalLight(0xfff0dc, 3.1);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { near: 10, far: 7500 });
sun.shadow.bias = -0.0004;
sun.shadow.radius = 3; // blur shadow edges a little, like real sunlight
scene.add(sun, sun.target);
const skyLight = createSkyLight(renderer, scene, sky);
const sunDir = new THREE.Vector3(0, 1, 0);
// The shadow map follows the view: zoomed in, all its pixels cover the part you look at, so shadows stay crisp.
// It is only redrawn when the view has moved or zoomed enough, or when something in the scene changes.
const shadowView = { size: 0, at: new THREE.Vector3() };
function fitShadows(force) {
  const [x0, z0, x1, z1] = campus.box, R = Math.hypot(x1 - x0, z1 - z0) / 2 * 1.04, want = overlayOn() ? R : THREE.MathUtils.clamp(camera.position.distanceTo(controls.target) * 1.15, 260, R);
  const size = Math.abs(want - shadowView.size) > shadowView.size * 0.2 ? want : shadowView.size;
  const at = size >= R * 0.95 ? new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2) : new THREE.Vector3(controls.target.x, 0, controls.target.z);
  if (!force && size === shadowView.size && at.distanceTo(shadowView.at) < size * 0.18) return;
  shadowView.size = size; shadowView.at.copy(at);
  Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.25 + size / 1100;
  sun.target.position.copy(at); sun.target.updateMatrixWorld();
  sun.position.copy(sunDir).multiplyScalar(3600).add(at);
  refreshShadows();
}

/** The picked day as a local date (the date field reports midnight UTC, which is still the day before in Illinois). */
function chosenDate() {
  const d = $('date').valueAsDate;
  return d ? new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) : new Date();
}
/** Compass angles in degrees -> direction (x = east, z = south, y = up). */
function toDirection({ azimuth, altitude }) {
  const az = THREE.MathUtils.degToRad(azimuth), alt = THREE.MathUtils.degToRad(altitude);
  return new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt));
}
function updateSun() {
  const date = chosenDate();
  const hour = parseFloat($('time').value);
  const { azimuth, altitude } = sunPosition(date, hour, LAT, LON);

  const dir = toDirection({ azimuth, altitude });
  sky.userData.setSun(dir, altitude, toDirection(moonPosition(date, hour, LAT, LON)));
  sunDir.copy(dir);

  // Below the horizon: no direct sun, just dim blue light.
  const up = Math.max(0, Math.min(1, altitude / 10));
  sun.intensity = 5.6 * up;
  sun.color.setHex(0xffa860).lerp(new THREE.Color(0xffe6c4), THREE.MathUtils.smoothstep(altitude, 3, 38)); // low sun is warmer
  fill.color.copy(sky.userData.zenith()).lerp(new THREE.Color(0xf3ece0), 0.4 + 0.5 * THREE.MathUtils.smoothstep(altitude, 0, 15)); // the sky's own colour lights the shadows
  const dayLight = THREE.MathUtils.smoothstep(altitude, -6, 12);
  fill.intensity = 0.42 + 0.33 * dayLight; // evens out the sky picture, which alone would turn shade navy blue
  scene.environmentIntensity = 0.5 - 0.02 * dayLight;
  skyLight(up * Math.max(0, dir.y) * 1.6, seasonState.current === 3);
  const night = THREE.MathUtils.clamp((3 - altitude) / 9, 0, 1);
  setFacadeNight(buildings, night); // windows light up around sunset
  if (seasonState.ready) look.setNight(night);
  scene.fog.color.copy(sky.userData.mist());

  const h = Math.floor(hour), m = Math.round((hour - h) * 60);
  const label = `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  $('time-label').textContent = label;
  $('sun-info').textContent = altitude > 0
    ? `Sun ${altitude.toFixed(0)}° up, from the ${compass(azimuth)}`
    : 'Sun is down';
  fitShadows(true);
  applySeason(date);
}

// ---------- Seasons ----------
// Trees, grass, ground, roof snow and the photo filter follow the date ("Auto") or the season picked by hand.
// look (the render pipeline) is created further down; until then, only remember the season.
const seasonState = { current: -1, ready: false };
function applySeason(date = chosenDate()) {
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
  ground.base.userData.lawn.setHex(GRASS[s]);
  ground.valley.material.color.setHex(BASE[s]);
  for (const part of [ground.terrace, ground.porch, ground.courtyard, ground.valley]) part.userData.setSeason(s);
  for (const m of [grass, signs, morrow]) m.setSeason(s);
  setSnow(buildings, s === 3 ? 1 : 0);
  look.setSeason(s);
  if (sunDir.y > 0) skyLight(Math.min(1, sunDir.y * 6) * sunDir.y * 1.6, s === 3); // snow throws more light back
  snow.setVisible(s === 3);
  refreshShadows(); // winter trees are smaller, so their shadows change
}
const compass = (a) => ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(a / 45) % 8];

// ---------- Selecting a building ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let selected = null, editor = null, streets = null;

function pick(event, objects) {
  const r = renderer.domElement.getBoundingClientRect();
  pointer.set(((event.clientX - r.left) / r.width) * 2 - 1, -((event.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  return raycaster.intersectObjects(objects, false)[0] || null;
}

// Where each number on the info card comes from (see tools/enrich_buildings.py). Estimates are labelled as such.
const FLOORS_SOURCE = { uiuc: 'UIUC Facilities & Services', web: 'published source', osm: 'OpenStreetMap', est: 'estimated from measured height' };
const HEIGHT_SOURCE = { lidar: 'measured (USGS lidar, 2019)', osm: 'OpenStreetMap', web: 'published source',
  floors: 'estimated from floor count', typ: 'usual height for its kind, not measured', overture: 'estimate (Overture Maps)' };
const WALL_NAME = { brick: 'red brick', buff: 'buff brick', orange: 'orange brick', terra: 'terracotta brick', russet: 'dark red terracotta', limestone: 'limestone', sandstone: 'sandstone', concrete: 'concrete', wood: 'painted wood', stucco: 'stucco', whitepanel: 'white panels', greypanel: 'grey panels', navypanel: 'navy metal panels', bronzepanel: 'bronze metal panels', taupe: 'taupe stucco' };
function lookText(d) {
  if (d.modelled) return 'Modelled by hand: shape from lidar (2019), front from a photo. Sides and back are left plain.' + (d.deep ? ' Depth of doors and windows typical, not measured.' : '');
  const roof = d.added ? `Built after the 2019 scan: outline from the ${d.added} aerial photo, roof height estimated` : d.roofMeasured ? 'Roof shape measured (lidar, 2019)' : 'Flat roof assumed (no 2019 scan of this building)';
  const wall = d.wallSource === 'typ' ? `walls shown as ${WALL_NAME[d.wall]}, typical for this type, not checked`
    : `walls: ${WALL_NAME[d.wall]} (${{ osm: 'OpenStreetMap', photo: 'from a photo' }[d.wallSource] ?? 'published source'})`;
  const p = PHOTOS[d.facade], front = p ? ` · windows and doors drawn by eye from a photo (${p.by || 'Wikimedia Commons'}, ${p.lic}); ${d.same ? `${d.same} side assumed to match the opposite one` : 'sides not in the photo are plain'}${d.deep ? '; window depth typical, not measured' : ''}` : '';
  return `${roof} · ${d.roofColor === 'photo' ? 'roof colour from aerial photo · ' : d.roofColor === 'seen' ? 'roof colour from a photo · ' : ''}${wall}${front}`;
}
function floorsText(d) {
  if (!d.floors) return 'Floors: unknown';
  const n = d.floors, word = n === 1 ? 'floor' : 'floors';
  let t = d.floorsSource === 'est' ? `About ${n} ${word}` : `${n} ${word}`;
  if (d.groundFloor && n > 1) t += ` (ground + ${n - 1})`;
  if (d.below) t += `, ${d.below} below ground`;
  return t;
}

function select(mesh) {
  selected = mesh;
  if (mesh) streets?.select(null);
  const panel = $('info');
  if (!mesh) { panel.hidden = true; editor?.refresh(); return; }
  const d = { ...mesh.userData, ...mesh.userData.now };
  $('info-name').textContent = d.name || 'Unnamed building';
  $('info-type').textContent = `${CATEGORY_STYLE[d.category].label} · ${(d.kind ?? 'proposal').replaceAll('_', ' ')}`;
  $('info-floors').textContent = floorsText(d);
  $('info-height').textContent = `${d.height.toFixed(1)} m (${(d.height * 3.281).toFixed(0)} ft) tall`;
  $('info-area').textContent = `${Math.round(d.area).toLocaleString()} m² footprint` + (d.year ? ` · built ${d.year}` : '') + (d.rebuilt ? `, rebuilt ${d.rebuilt}` : '');
  $('info-source').textContent = `Floors: ${FLOORS_SOURCE[d.floorsSource] ?? 'no data'} · Height: ${HEIGHT_SOURCE[d.heightSource]}`;
  $('info-look').textContent = d.block ? '' : lookText(d);
  $('info-source').hidden = !!d.block;
  panel.hidden = false;
  editor?.refresh();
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
  if (walk.on) { select(mesh); walk.visit(mesh); return; } // a search while walking takes you to its front
  const box = new THREE.Box3().setFromObject(mesh);
  const c = box.getCenter(new THREE.Vector3());
  _off.copy(camera.position).sub(controls.target);
  flight.fromT.copy(controls.target); flight.toT.copy(c);
  flight.d0 = _off.length(); flight.d1 = Math.max(250, box.getSize(new THREE.Vector3()).length() * 3);
  flight.dir.copy(_off).normalize();
  flight.q.identity(); flight.dur = 1.1; // same viewing direction at both ends
  flight.t = 0; flight.on = true;
  select(mesh);
}
/** Glide to a pose: look-at point and camera position. */
function flyPose(target, position, seconds) {
  _off.copy(camera.position).sub(controls.target);
  flight.fromT.copy(controls.target); flight.toT.copy(target);
  flight.d0 = _off.length(); flight.dir.copy(_off).normalize();
  _off.copy(position).sub(target); flight.d1 = _off.length();
  flight.q.setFromUnitVectors(flight.dir, _off.normalize());
  flight.dur = seconds; flight.t = 0; flight.on = true;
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
  const near = walk.on ? walk.near : THREE.MathUtils.clamp(camera.position.distanceTo(controls.target) * 0.03, 2, 120);
  if (Math.abs(near - camera.near) > camera.near * 0.1) { camera.near = near; camera.updateProjectionMatrix(); }
}

// ---------- Measure tool ----------
// Click two points anywhere on the model. Shows straight-line, ground and height difference.
let measuring = false, measurePts = [];
const measureGroup = new THREE.Group();
scene.add(measureGroup);
const dotGeom = new THREE.SphereGeometry(1, 24, 16);
const dotMat = new THREE.MeshBasicMaterial({ color: 0xff5f05, depthTest: false });
const lineMat = new THREE.LineBasicMaterial({ color: 0xff5f05, depthTest: false });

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

/** Measures between two spots on the ground, for the assistant. */
function measureBetween(...ends) { if (!measuring) $('measure').click(); measureGroup.clear(); measurePts = []; for (const [x, z] of ends) addMeasurePoint(new THREE.Vector3(x, creek.dip(x, z) + 0.5, z)); }

// ---------- Mouse handling ----------
// A "click" is a press and release without dragging, so rotating the view never selects by accident.
// Holding a building still for a moment lifts it instead, and a selected one can be dragged at once (src/plan/editor.js).
renderer.domElement.addEventListener('pointerdown', () => { flight.on = false; }, true); // your hand takes over
renderer.domElement.addEventListener('wheel', () => { flight.on = false; }, { passive: true });
const at = (x, y) => ({ clientX: x, clientY: y });
editor = createEditor({ scene, camera, dom: renderer.domElement, group: buildings, data: campus, trees, box: campus.box,
  select, selected: () => selected, pickAt: (x, y) => pick(at(x, y), editor.layer.pickable()), refreshShadows, notice: (t) => notice(t),
  canEdit: () => !measuring && !overlayOn() });
streets = createStreets({ data: { ...streetData, box: campus.box }, drives: campus.roads.filter((r, i) => r.t === 'road' && !streetData.drop.includes(i)), model: editor.model, layer: editor.layer, camera, dom: renderer.domElement, level: editor.level, say: editor.say, trees,
  unselectBuilding: () => { if (selected) select(null); }, canEdit: () => !measuring && !overlayOn(), notice: (t) => notice(t), changed: () => { streetCard?.refresh(); } });
let streetCard = null; streetCard = createStreetCard({ streets, model: editor.model });
ground.streets = streets.root; scene.add(streets.root); // shown and hidden with the rest of the ground
editor.others.push(streets); editor.setStreetLines(streets.lines); editor.layer.clearTrees();
const impact = createImpact({ scene, model: editor.model, layer: editor.layer, streets, zoning, dip: creek.dip, place: { lat: LAT, lon: LON, box: campus.box }, date: chosenDate,
  flyToId: (id) => { const m = editor.layer.standIn(id); if (m) flyTo(m); }, notice: (t) => notice(t) });
new MutationObserver(() => wake()).observe($('sun-out'), { childList: true }); // the sun map is worked out in the background; this line of text changes when it is done
const share = createShare({ model: editor.model, layer: editor.layer, streets, impact, lat: LAT, lon: LON, notice: (t) => notice(t),
  snapshot: () => { look.render(); const c = document.createElement('canvas'), d = renderer.domElement; c.width = d.width; c.height = d.height; c.getContext('2d').drawImage(d, 0, 0); return c; } }); // read at once: the browser clears the canvas after each frame
editor.model.on(() => { impact.refresh(); share.refresh(); wake(); });
$('date').addEventListener('change', () => impact.resun()); $('solstice').addEventListener('click', () => setTimeout(() => impact.resun()));
$('pb-impact').addEventListener('click', () => openPop('plan'));
ground.sunMap = impact.root; editor.onChange(() => impact.setPlanOn(editor.layer.planOn));
function click(x, y, src) {
  if (walk.click(x, y, src)) return; // choosing where to stand
  if (measuring) {
    const hit = pick(at(x, y), [...editor.layer.pickable(), ground.valley, ground.base]);
    if (hit) addMeasurePoint(hit.point);
    return;
  }
  const hit = pick(at(x, y), editor.layer.pickable());
  select(hit ? hit.object : null);
  if (hit || overlayOn()) { buses.close(); return; } // one card at a time
  if (buses.click(x, y, src)) return;
  const p = editor.level(x, y), about = p && morrow.about(p.x, p.z);
  if (about) notice(about); else streets.click(x, y, src);
}
/** Pulls the map along under the pointer, for hands and the Wii Remote. */
function pan(x0, y0, x1, y1) {
  const a = editor.level(x0, y0), b = editor.level(x1, y1);
  if (!a || !b) return;
  const d = a.sub(b).clampLength(0, camera.position.distanceTo(controls.target)); d.y = 0;
  camera.position.add(d); controls.target.add(d); flight.on = false; stayOnTable();
}
/** Keeps the point you look at on the model, so that no way of moving can lose the campus. */
function stayOnTable() {
  const [x0, z0, x1, z1] = campus.box, t = controls.target, dx = THREE.MathUtils.clamp(t.x, x0, x1) - t.x, dz = THREE.MathUtils.clamp(t.z, z0, z1) - t.z;
  if (dx || dz) { t.x += dx; t.z += dz; camera.position.x += dx; camera.position.z += dz; }
}
const mouse = createPointer({ dom: renderer.domElement, controls, grab: editor.grab, click, pan, onHold: (on) => { document.body.classList.toggle('holding', on); } });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') mouse.cancel(); });

// Hover: show the building name next to the cursor.
const HANDLE_TIP = { turn: 'Turn', height: 'Add or remove floors', 'w+': 'Stretch', 'w-': 'Stretch', 'd+': 'Stretch', 'd-': 'Stretch' };
const tip = $('tooltip');
let hoverQueued = false;
/** Shows what is under a pointer that is not pressed. Shared by the mouse, hands and the remote. */
function hoverAt(x, y, src) {
  const handle = editor.hover(x, y, src);
  document.body.classList.toggle('grabby', !!handle);
  const hit = !handle && pick(at(x, y), editor.layer.pickable()), d = hit && hit.object.userData;
  const name = handle ? HANDLE_TIP[handle] : d ? d.now?.name ?? d.name : overlayOn() || measuring ? null : buses.tip(x, y, src) ?? morrow.tip(x, y) ?? streets.tip(x, y, src);
  tip.hidden = !name;
  if (name) { tip.textContent = name; tip.style.left = `${x + 14}px`; tip.style.top = `${y + 10}px`; }
}
renderer.domElement.addEventListener('pointermove', (e) => {
  if (hoverQueued || e.buttons || mouse.busy) { tip.hidden = true; return; }
  hoverQueued = true;
  requestAnimationFrame(() => { hoverQueued = false; hoverAt(e.clientX, e.clientY, 'mouse'); });
});

// ---------- Hands and Wii Remote ----------
// They steer the view directly; everything else they do goes through the same pointer as the mouse (src/input/).
const _view = new THREE.Vector3(), _ball = new THREE.Spherical();
const view = {
  pan(dx, dy) { const x = window.innerWidth / 2, y = window.innerHeight * 0.6; pan(x, y, x + dx * window.innerWidth, y + dy * window.innerHeight); },
  push(px, py, dt) { view.pan(-px * 0.7 * dt, -py * 0.7 * dt); },
  zoom(k) { flight.on = false; _view.copy(camera.position).sub(controls.target); _view.setLength(THREE.MathUtils.clamp(_view.length() / k, controls.minDistance, controls.maxDistance)); camera.position.copy(controls.target).add(_view); },
  orbit(across, down) {
    flight.on = false; _ball.setFromVector3(_view.copy(camera.position).sub(controls.target));
    _ball.theta -= across; _ball.phi = THREE.MathUtils.clamp(_ball.phi - down, 0.05, controls.maxPolarAngle); camera.position.copy(controls.target).add(_view.setFromSpherical(_ball));
  },
  home() { flyPose(OPEN.target, OPEN.position, 1.6); },
};
const remotes = createRemotes({ pointer: mouse, canvas: renderer.domElement, hover: hoverAt, view, editor, unhover() { tip.hidden = true; editor.handles.setHot(null); } });

// ---------- Things to see up close: grass, signs, the Morrow Plots, bus routes, and walking among them ----------
// Each module gets the same `world` and brings a `root` that is shown and hidden with the rest of the ground.
const world = { scene, camera, renderer, dom: renderer.domElement, controls, data: campus, box: campus.box, buildings, trees, ground, editor, layer: editor.layer, streets,
  groundAt: creek.dip, level: editor.level, green: ground.base.userData.green, wake, notice: (t) => notice(t), refreshShadows, overlayOn: () => overlayOn(), pickAt: (x, y) => pick(at(x, y), editor.layer.pickable()) };
const grass = createGrass(world), signs = createSigns(world), morrow = createMorrow(world), buses = createBuses(world), walk = createWalk({ ...world, view, pointer: mouse, stopFlight: () => { flight.on = false; } });
Object.assign(ground, { blades: grass.root, signs: signs.root, morrow: morrow.root, buses: buses.root });
for (const m of [grass, signs, morrow, buses]) scene.add(m.root);
const planChanged = () => { grass.sync(); signs.sync(); morrow.sync(); buses.sync(); walk.sync(); wake(); };
editor.model.on(planChanged); editor.onChange(planChanged);
streetCard.setBuses(buses);
$('walk').addEventListener('click', () => (walk.on ? walk.stop() : walk.arm(!walk.armed)));
$('buses').addEventListener('change', (e) => { buses.setOn(e.target.checked); wake(); });

// ---------- Search ----------
const named = buildings.children.filter((m) => m.userData.name);
const byName = new Map(); // some names cover several outlines: fly to the largest
for (const m of named) {
  m.geometry.computeBoundingSphere();
  const had = byName.get(m.userData.name);
  if (!had || had.geometry.boundingSphere.radius < m.geometry.boundingSphere.radius) byName.set(m.userData.name, m);
}
createSearch({ input: $('search'), list: $('hits'), names: [...byName.keys()].sort(), outside: OUTSIDE,
  onPick: (name) => (byName.get(name)?.userData.gone ? notice(`${name} is removed in this plan. Switch to Today or undo to see it.`) : byName.has(name) ? (notice(''), flyTo(byName.get(name))) : notice(`${name} is not in the model: it stands ${OUTSIDE[name].toLocaleString()} m from the Main Quad, and the model covers ${campus.radius.toLocaleString()} m.`)) });

// ---------- Layers ----------
const layerTargets = {
  buildings: [buildings, buildingMesh, editor.layer.root, ground.signs], trees: [trees], roads: [ground.roads, ground.kerbs, ground.rail, ground.streets].filter(Boolean),
  paths: [ground.paths, ground.bridges, ground.terrace, ground.porch, ground.courtyard], grass: [ground.grass, ground.blades, ground.morrow], water: [ground.water],
};
for (const box of document.querySelectorAll('[data-layer]')) {
  box.addEventListener('change', () => {
    for (const o of layerTargets[box.dataset.layer]) {
      o.userData.layerOn = box.checked;
      o.visible = box.checked && (o === buildings || o === buildingMesh || !overlayOn());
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
// at a time), otherwise the painted model or type colors.
for (const id of ['realistic', 'pointcloud']) $(id).checked = false; // always open in the model, also when the browser remembers the switches from last time
window.addEventListener('pageshow', () => { if (opening.on && overlayOn()) { $('realistic').checked = $('pointcloud').checked = false; applyStyle(); } });
const overlayOn = () => $('realistic').checked || $('pointcloud').checked;
function applyStyle() {
  const real = $('realistic').checked, points = $('pointcloud').checked, overlay = real || points;
  const byType = $('color-by-type').checked;
  const paintMode = overlay ? 'hidden' : byType ? 'type' : 'painted';
  setColorMode(buildings, paintMode); editor.layer.setMode(paintMode);
  if (!(buildings.userData.layerOn ?? true)) editor.layer.root.visible = false;
  editor.refresh();
  legend.hidden = overlay || !byType;
  $('color-by-type').disabled = overlay;
  realistic.setVisible(real);
  if (overlay && !editor.model.empty) notice('This view shows campus as it is today, without your plan.');
  // The photo mesh and the scan replace our own ground and trees; the photos have their own baked-in lighting.
  for (const o of [trees, ...Object.values(ground)]) o.visible = !overlay && (o.userData.layerOn ?? true);
  look.setAO(!overlay && $('ao').checked);
  look.setPhotoSeason(real); // seasonal recoloring is for the photo tiles only
  look.setMode(real ? 'photo' : points ? 'points' : 'model');
  $('sun-note').hidden = !real;
  table.position.y = overlay ? -27 : 0; // real ground isn't flat: drop the table so low spots aren't hidden
  // Under the point cloud the table would show brown through the gaps between points: make it a dark backdrop.
  for (const p of tableParts) p.m.color.setHex(points ? 0x0b1428 : p.hex);
  $('pc-panel').hidden = !points;
  $('look-extra').hidden = legend.hidden && !points; // the box under the toolbar only appears when it has something
  pointcloud.setVisible(points && pointcloud.loaded); wake();
  if (points && !pointcloud.loaded) loadPoints(); // only if the first try failed
  fitShadows(true);
}

function loadPoints() {
  return pointcloud.load().then(() => { showPointCloudInfo(); if ($('pointcloud').checked) applyStyle(); })
    .catch((e) => { $('pc-status').textContent = `Could not load the point cloud (${e.message}).`; });
}
// The photo city can be refused (its key only works on the live site) or unreachable. Say so and stay in the model.
const PHOTO_ERROR = {
  refused: 'The photo city can\u2019t load at this address: its access key only works on the live website.',
  offline: 'The photo city couldn\u2019t be reached. Check the connection, then press the photo button again.',
  'no-token': 'This copy was built without the key for the photo city.',
};
let noticeTimer = 0;
function notice(text) {
  $('notice').textContent = text; $('notice').hidden = !text;
  clearTimeout(noticeTimer); if (text) noticeTimer = setTimeout(() => { $('notice').hidden = true; }, 7000);
}
$('realistic').addEventListener('change', (e) => {
  notice('');
  if (!e.target.checked || realistic.status.state === 'ready') return;
  if (realistic.status.state === 'failed') { e.target.checked = false; notice(PHOTO_ERROR[realistic.status.error]); if (realistic.status.error === 'offline') realistic.load(); }
  else notice('The photo city is still loading. It sharpens as the pieces arrive.');
});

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
    ['Points in the scan', M(st.points)], ['Density', `${st.density_per_m2} per m²`],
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
$('pointcloud').addEventListener('change', (e) => {
  if (e.target.checked) $('realistic').checked = false;
  applyStyle();
});
$('realistic').addEventListener('change', (e) => { if (e.target.checked) $('pointcloud').checked = false; });
$('color-by-type').addEventListener('change', applyStyle);
$('realistic').addEventListener('change', applyStyle);
legend.hidden = true;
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

$('stats').textContent = `${buildings.children.length.toLocaleString()} buildings, ${((campus.box[2] - campus.box[0]) / 1000).toFixed(1)} × ${((campus.box[3] - campus.box[1]) / 1000).toFixed(1)} km of campus`;

// ---------- Render loop ----------
// Ambient occlusion only needs to cover the model itself, not the sky dome.
const modelBox = new THREE.Box3().setFromObject(buildings).union(trees.userData.box).expandByScalar(20);
modelBox.min.y = -1;
const look = setupLook(renderer, scene, camera, modelBox);
const outline = createOutline(renderer);
seasonState.ready = true;
applySeason();
applyStyle();
// ---------- Resolution budget ----------
// Render at most ~1.7 million pixels (about 1740x980), whatever the screen's density, and step the internal
// resolution down when the frame rate drops, back up when there's headroom. The sharpening pass hides the difference.
// Laptops on battery cap pages at 30 frames per second whatever is drawn. If a lower resolution brings no more frames,
// the limit is such a cap and not our picture: go back to the sharper one and judge by the cap from then on.
const PIXEL_BUDGET = 1.7e6;
const budgetRatio = () => Math.min(window.devicePixelRatio, 2, Math.sqrt(PIXEL_BUDGET / (window.innerWidth * window.innerHeight)));
let maxRatio = budgetRatio(), ratio = maxRatio;
function applyRatio(r) {
  ratio = r;
  renderer.setPixelRatio(r);
  renderer.setSize(window.innerWidth, window.innerHeight);
  look.setSize(window.innerWidth, window.innerHeight);
  realistic.resize();
  pointcloud.setViewport(window.innerHeight * r, 40); // point sizes are in framebuffer pixels; 40 is the table view's lens, not the walker's
}
applyRatio(ratio);
let cap = 60, trial = null; // trial: { fps, ratio } from before the last step down
let fpsTime = 0, fpsFrames = 0, lastFrame = 0, warmUp = 0, goodSeconds = 0;
/** Nothing was drawn, so there is no frame rate to judge. A graphics chip that rested also needs a moment to get back up to speed. */
function resting() { lastFrame = 0; fpsTime = fpsFrames = 0; warmUp = 400; }
/** Call before drawing: changing the size empties the canvas. */
function adaptResolution(now) {
  const dt = now - (lastFrame || now); lastFrame = now;
  if (document.hidden || dt > 250) return; // background tab or a one-off stall: don't judge
  if (warmUp > 0) { warmUp -= dt; return; }
  fpsTime += dt; fpsFrames++;
  if (fpsTime < 1000) return;
  const fps = (fpsFrames * 1000) / fpsTime; fpsTime = 0; fpsFrames = 0;
  if (trial) {
    const before = trial; trial = null;
    if (fps < before.fps * 1.06) { cap = Math.max(24, fps); applyRatio(before.ratio); goodSeconds = 0; return; }
  }
  if (fps > cap * 1.15) cap = 60; // the cap is gone (plugged in again)
  if (fps < cap * 0.75 && ratio > 0.75) { trial = { fps, ratio }; applyRatio(Math.max(0.75, ratio - 0.3)); goodSeconds = 0; }
  else if (fps > cap * 0.95 && ratio < maxRatio) { if (++goodSeconds >= 3) { applyRatio(Math.min(maxRatio, ratio + 0.1)); goodSeconds = 0; } }
  else goodSeconds = 0;
}
// Google's credits sit just above our own credit line, however many lines that takes.
new ResizeObserver(() => document.documentElement.style.setProperty('--credits', `${$('credits').offsetHeight}px`)).observe($('credits'));
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  maxRatio = budgetRatio();
  applyRatio(Math.min(ratio, maxRatio));
});
const drawn = { p: new THREE.Vector3(1e9, 0, 0), target: new THREE.Vector3(), q: new THREE.Quaternion(), lens: new THREE.Matrix4() }; // the view in the picture on screen
/**
 * Has the view moved by more than about a twentieth of a pixel since then? It has to be asked like this: after a turn the camera
 * keeps gliding for many seconds by amounts nobody can see, and rounding alone can keep its last digits changing for ever.
 */
const viewMoved = () => Math.max(drawn.p.distanceTo(camera.position), drawn.target.distanceTo(controls.target)) > camera.position.distanceTo(controls.target) * 3e-5 || Math.abs(drawn.q.dot(camera.quaternion)) < 1 - 1e-10 || !drawn.lens.equals(camera.projectionMatrix);
/** Ends a glide once its steps are too small to see: the camera goes back to exactly the view on screen, so that grass, trees and signs, which compare exactly, see it stand still too. */
function settle() { if (!viewMoved()) { camera.position.copy(drawn.p); camera.quaternion.copy(drawn.q); controls.target.copy(drawn.target); } }
/** Has the picture changed since it was last drawn? */
function needsDrawing(dt) {
  awake -= dt; sinceDrawn += dt;
  if (flight.on || editor.held || remotes.cursor.src || renderer.shadowMap.needsUpdate) wake(0.1);
  if (realistic.group.visible && realistic.busy) wake(1); // the last piece still has to be put in place after it arrived
  return awake > 0 || viewMoved() || sinceDrawn > 2; // the last test is a safety net: whatever forgot to call wake() still shows up within two seconds
}
const timer = new THREE.Timer();
renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.1);
  if (walk.on) walk.tick(dt); else { updateKeys(dt); stepFlight(dt); controls.update(); stayOnTable(); settle(); }
  sky.position.copy(camera.position); // keep the sky centred on the viewer
  editor.tick(dt); streets.tick();
  remotes.tick(dt);
  fitNearPlane();
  fitShadows();
  for (const m of measureGroup.children) if (m.isMesh) m.scale.setScalar(m.position.distanceTo(camera.position) * 0.007); // same size on screen at any zoom
  const reach = camera.position.distanceTo(controls.target);
  look.setFocus(reach);
  // Haze starts behind what you look at, so the far rim melts into the backdrop but the subject stays clear.
  if (overlayOn()) { scene.fog.near = 6500; scene.fog.far = 13000; } else {
    const steep = THREE.MathUtils.smoothstep(camera.position.y / Math.max(1, reach), 0.45, 0.9); // looking down there is no distance to fade
    scene.fog.near = reach * (1.05 + 0.4 * steep) + 150; scene.fog.far = reach * 1.4 + 4600 + 3000 * steep;
  }
  realistic.update();
  boot();
  if (!needsDrawing(dt)) { resting(); snow.render(renderer, camera, controls.target, dt, false); return; } // in winter flakes keep falling over the picture as it is
  sinceDrawn = 0; drawn.p.copy(camera.position); drawn.target.copy(controls.target); drawn.q.copy(camera.quaternion); drawn.lens.copy(camera.projectionMatrix);
  adaptResolution(time); camera.updateMatrixWorld();
  pointcloud.update(camera);
  trees.userData.update(camera); grass.update(camera); signs.update(camera); morrow.update(camera); buses.update(camera);
  look.render();
  if (selected && !overlayOn() && !editor.holding() && buildings.visible) outline.render(camera, selected, look.depth()); // never over the photo or the points, nor while a building is being moved
  snow.render(renderer, camera, controls.target, dt, true); // on top of the painted frame, so flakes stay crisp
});
// ---------- The assistant ----------
// Its tools use what everything above uses: the plan, the page's own switches and the camera (src/assistant/, assistant/).
const lookup = createLookup({ data: campus, official: OFFICIAL, heritage: HERITAGE, zoning, buses: BUSES, layer: editor.layer, model: editor.model, streets, green: world.green, trees: trees.userData.list });
const actions = createActions({ $, lookup, model: editor.model, layer: editor.layer, streets, editor, impact, share, walk, view, camera, controls, buses, box: campus.box, V3: THREE.Vector3, overlayOn, flyPose, select, openPop, notice, wake,
  selected: () => selected, measuring: () => measuring, stopMeasuring: () => $('measure').click(), measureBetween });
const assistant = createAssistant({ address: __ASSISTANT__, actions, lookup, model: editor.model, editor, openPop, notice, wake });
window.__campus = { lookup, actions, assistant, wake, world, walk, grass, signs, morrow, buses, editor, streets, impact, share, mouse, remotes, view, scene, camera, controls, buildings, flyTo, flyPose, select, renderer, trees, look, sun, THREE, pointcloud, realistic, getRatio: () => ratio }; // handy for debugging in the console

// Opening view: glide in over the Main Quad, from the southwest where the afternoon sun is.
const OPEN = { target: new THREE.Vector3(-8, 0, -28), position: new THREE.Vector3(-265, 300, 470) };
const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
controls.target.copy(OPEN.target); camera.position.copy(OPEN.position); // load the photo city for the view it will be seen from

// ---------- Opening screen ----------
// Everything loads once, here: the model is already built, the lidar points and the photo city download side by side.
// Afterwards all styles sit in memory, so switching between them is instant. Slow or failed downloads don't hold the
// door shut: after 25 seconds the campus opens and the rest finishes in the background.
const opening = { on: true, since: performance.now(), shown: 0, points: false };
loadPoints().finally(() => { opening.points = true; });
realistic.load();
function boot() {
  if (!opening.on) return;
  const photo = realistic.status, elapsed = performance.now() - opening.since;
  const settled = opening.points && (photo.state === 'ready' || photo.state === 'failed');
  const goal = settled ? 1 : 0.1 + 0.35 * (opening.points ? 1 : pcProgress) + 0.55 * photo.progress;
  opening.shown = Math.max(opening.shown, opening.shown + (goal - opening.shown) * 0.12); // only ever forward
  const percent = `${Math.round(Math.min(1, opening.shown) * 100)}%`;
  document.querySelector('#loading .bar i').style.width = percent; document.querySelector('#loading .pct').textContent = percent;
  document.querySelector('#loading .loading-title').textContent = !opening.points ? 'Unpacking the laser scan' : photo.state === 'loading' ? 'Loading the photo city' : 'Building the campus';
  if (!(settled && opening.shown > 0.97) && elapsed < 25000) return;
  opening.on = false; wake(1);
  $('loading').classList.add('done'); setTimeout(() => { $('loading').hidden = true; }, 600);
  const mine = editor.model.restore(), told = share.fromAddress(); assistant?.ready();
  if (told) notice(mine ? `${told} Undo brings back your own.` : told);
  else if (mine) notice('Your plan from last time is open. Switch to Today to see campus as it is.');
  if (!calm) { controls.target.set(0, 0, 0); camera.position.set(-900, 1050, 1500); flyPose(OPEN.target, OPEN.position, 3.2); }
}
