# Web prototype (three.js)

A mouse-and-screen version of the campus planning table you can use without a headset. It's also the
"mouse" baseline for the M5 comparison test.

**To use it:** double-click `dist/index.html`. It's one self-contained file (three.js, the code and the campus data are all
inside it), so it works offline with no server. The one exception is the lidar point cloud (~13 MB), which is the file
`dist/campus_points.bin.gz` next to it and needs the page opened over http (`npm run dev`, or the live site).

## What it does
- 1,072 buildings within 1 km of the Main Quad, extruded from real footprints and colored by type
  (brick = academic, cream = residential, sand = civic and sport, blue-grey = commercial, grey = parking).
- **Click a building** to see its name, use, height and footprint. Hover to see names.
- **Find a building:** type a name and the camera flies there.
- **Shadow study:** a time slider and date picker move the sun to the correct position for Champaign. "June 21" jumps to the longest day.
- **Measure:** click two points to get the straight-line distance, distance along the ground and height difference.
- **Layers:** toggle buildings, roads, paths, grass and water.
- **Toolbar:** all controls sit in one icon bar at the top right; hover an icon to see its name.
- **Lidar point cloud:** the whole campus as the USGS laser scan (April 2019, 2.4 million of its 31 million points),
  every point colored by elevation, with the ArcGIS Pro point cloud techniques done in Python: a bare-earth DEM
  built from the ground points, and LAS dataset statistics.

## How it works (the parts you'll explain)
| File | What it does |
|---|---|
| `tools/bake_campus.py` | Run once (then the enrichment steps below). Converts Overture Maps data (which includes OpenStreetMap) from latitude/longitude into meters around the Main Quad, clips it to a 1 km circle, and saves `data/campus.json` (~480 KB). |
| `src/campus.js` | Turns the JSON into 3D (white model by default, type colors on a toggle, faint floor lines at each building's storey height, thin edge outlines): each footprint is a 2D shape that gets **extruded** (pulled straight up) to its height. Roads become flat ribbons. Small ground pieces are **merged** into one mesh per layer so the GPU draws them in one go. |
| `src/sun.js` | NOAA's solar position formula: date + time + location gives the sun's compass direction and height. |
| `src/main.js` | The scene: camera, mouse controls (OrbitControls), lights, shadows, and the UI. Clicking uses a **raycaster**, which fires a ray from the camera through the mouse position and returns the first building it hits. |
| `src/keys.js` | Keyboard flying: WASD / arrows move, Q/E turn, R/F zoom, Shift faster. Moves the camera *and* the orbit point together, so mouse and keys mix. Keys are ignored while typing in search. |
| `src/sky.js` | Daytime sky: an inside-out sphere with a gradient shader (blue overhead, pale at the horizon, glow at the sun). Follows the sun slider: blue by day, warm at sunset, dark at night. |
| `src/look.js` | How the frame looks. The image goes through a chain of passes: draw the scene, then **ambient occlusion** (GTAO: darkens corners and contact areas so boxes feel solid), then tone mapping and screen colors. Also a soft "room" environment light for gentle bounce light. |
| `src/trees.js` | Trees as simple low-poly "lollipops". One trunk and one canopy shape are copied ~1,600 times with **InstancedMesh**, so the GPU draws all trees in two calls. Seeded random sizes and greens. |
| `tools/fetch_uiuc_floors.py` | Run once. Downloads the official floor list of every University building near the Quad from UIUC Facilities & Services (the Archibus data behind facilityaccessmaps.fs.illinois.edu), plus ownership from the F&S building list. Saves `data/uiuc_floors.json`. |
| `tools/fetch_osm_levels.py` | Run once. Downloads current OpenStreetMap building footprints with their `building:levels` / `height` tags (Overpass API). Saves `data/osm_buildings.json`. |
| `tools/measure_lidar.py` | Run once. Measures every building's height from the USGS 3DEP lidar scan of Champaign-Urbana (April 2019): roof points inside the footprint minus the ground around it. Notices buildings that were not finished yet in 2019. Saves `data/lidar_heights.json` (downloaded points are cached in `tools/.cache/`). |
| `tools/lidar_ept.py` | Shared by the two lidar scripts. Downloads the campus part of the USGS 3DEP lidar (Entwine Point Tiles of the LAZ data on AWS), keeps classification, intensity and return numbers, and caches it in `tools/.cache/`. |
| `tools/bake_pointcloud.py` | Run once. Follows the ArcGIS Pro point cloud workflow ([tutorial](https://michaelminn.net/tutorials/arcgis-pro-point-clouds/)) in Python: clip to the 1 km circle, LAS dataset statistics (`data/lidar_statistics.csv`), a 2.5 m DEM from the ground points (binning, average, voids filled from the nearest ground), then one point per 1.8 m cube and a compact binary `data/campus_points.bin.gz` (~13 MB). |
| `src/pointcloud.js` | The point cloud view: downloads that file only when switched on, unzips it in the browser, and draws it in 125 m tiles colored by elevation, with frustum culling, distance level of detail and smooth (alpha-to-coverage) dots, following UIUC CS 418. Also draws the DEM as a shaded surface. |
| `tools/floors_lookup.csv` | Hand-checked floor counts for named buildings the sources above miss (Campustown towers, newer buildings), each with its source URL. |
| `tools/enrich_buildings.py` | Run after the four above. Picks the best floor count and height for each building in `data/campus.json`, records where each came from, and prints a report of disagreements between sources. |
| `tools/bake_trees.py` | Run once. Downloads the individually mapped trees (natural=tree) within 1 km from OpenStreetMap (Overpass API); nothing invented and saves `data/trees.json`. |
| `src/realistic.js` | Optional **Realistic** view: Google Photorealistic 3D Tiles (a 3D mesh made from aerial photos) streamed through Cesium ion with NASA's 3DTilesRenderer, cut to the 1 km circle. Loads only when switched on (saves the free monthly quota). The invisible building footprints stay on top so clicking still works. Around each mapped OSM tree the scan's winter tree is pressed flat (10 m radius, never inside building footprints) and our stylized tree stands there instead. Google credits must stay visible. |
| `src/style.js` | **Storybook** filter on the finished image: a Kuwahara "paint" filter (removes photo noise, makes brush-like patches), bright warm color grade, soft ink outlines from edge detection; plus glow and painted clouds. Works on both views. |
| `build.mjs` | Uses esbuild to bundle everything into the single `dist/index.html`. |

## Rebuilding after you change code
Needs Node.js 20+.
```
npm install
npm run dev        # serves it at http://localhost:5173 and rebuilds every time you save
npm run build      # just rebuilds dist/index.html
```

## Data and credits
Buildings, roads, land use and water: Overture Maps Foundation release 2026-11-18.0, which includes OpenStreetMap
data (© OpenStreetMap contributors, ODbL).

Floor counts and heights (`tools/enrich_buildings.py`); the info card always says which source a number came from:
- **Floors**, first source that has one: UIUC Facilities & Services floor lists (University buildings; "ground + N" when
  the list has a ground floor below the first; penthouses, attics and mezzanines don't count; leased space is skipped)
  → hand-checked published figures (`tools/floors_lookup.csv`) → OpenStreetMap `building:levels` → otherwise an
  estimate, "about N floors", from the lidar roof height ÷ the typical storey height for that building type
  (calibrated from the buildings that have both a real floor count and a lidar height).
- **Heights**: measured from the USGS 3DEP lidar (dataset IL_8County_PlusChampaign_B3_QL1_2019, flown 16 April 2019,
  public domain) → for buildings finished after that: OpenStreetMap / published height → floors × typical floor height
  → Overture's value.

To refresh: `python tools/fetch_uiuc_floors.py data/uiuc_floors.json`, `python tools/fetch_osm_levels.py data/osm_buildings.json`,
`python tools/measure_lidar.py data/campus.json data/lidar_heights.json` (needs `pip install "laspy[lazrs]"`), then
`python tools/enrich_buildings.py data/campus.json`. After re-running `bake_campus.py`, run all of them again.

## How this maps to the headset version
The same ideas carry over to Unity: the info panel becomes a floating panel, mouse clicks become a pinch, OrbitControls
becomes two-hand grab, and the sun slider moves a Unity directional light. In the headset, Cesium streams the
buildings, so the bake step won't be needed.

## Cesium token (Realistic view)
Put `Cesium_Token=...` in the project's `.env` (git-ignored). `npm run build` bakes it into `dist/index.html`, so:
- use a token with **only `assets:read`** (never one with write or token scopes), ideally limited to asset 2275207;
- don't share or publish `dist/index.html` without thinking about who gets the token (`dist/` is git-ignored).
- `NO_TOKEN=1 npm run build` builds without it (the Realistic switch is then disabled).
- The preview must be opened over http (`npm run dev`, http://localhost:5173): double-clicking the file works, but some browsers block the tile downloads from `file://`.
