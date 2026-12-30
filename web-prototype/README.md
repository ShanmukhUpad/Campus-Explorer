# Web prototype (three.js)

A mouse-and-screen version of the campus planning table you can use without a headset. It's also the
"mouse" baseline for the M5 comparison test.

**To use it:** double-click `dist/index.html`. It's one self-contained file (three.js, the code and the campus data are all
inside it), so it works offline with no server. The one exception is the lidar point cloud (~13 MB), which is the file
`dist/campus_points.bin.gz` next to it and needs the page opened over http (`npm run dev`, or the live site).

## What it does
- The campus as a **crafted tabletop model**: a painted miniature on a walnut planning table, with soft gallery
  light and a shallow focus. 1,072 buildings within 1 km of the Main Quad stand on their real footprints; 971 have their real roof shape.
- **Color by type** repaints the model (brick = academic, cream = residential, sand = civic and sport, blue-grey = commercial, grey = parking).
- **Click a building** to see its name, use, height, footprint, and where its roof and wall colors come from. Hover to see names.
- **Find a building:** type a name and the camera flies there.
- **Shadow study:** a time slider and date picker move the sun to the correct position for Champaign. "June 21" jumps to the longest day.
- **Measure:** click two points to get the straight-line distance, distance along the ground and height difference.
- **Layers:** toggle buildings, trees, roads, paths, grass and water.
- **Toolbar:** all controls sit in one icon bar at the top right; hover an icon to see its name.
- **Lidar point cloud:** the whole campus as the USGS laser scan (April 2019, 2.4 million of its 31 million points),
  every point colored by elevation, with the ArcGIS Pro point cloud techniques done in Python: a bare-earth DEM
  built from the ground points, and LAS dataset statistics.

## How it works (the parts you'll explain)
| File | What it does |
|---|---|
| `tools/bake_campus.py` | Run once (then the enrichment steps below). Converts Overture Maps data (which includes OpenStreetMap) from latitude/longitude into meters around the Main Quad, clips it to a 1 km circle, and saves `data/campus.json` (~480 KB). |
| `src/campus.js` | Turns the JSON into 3D: walls rise from each footprint to the measured roof, all buildings are **merged** into one mesh so the GPU draws them in one go. Also the lawns, paths, roads, water and the walnut table. |
| `src/roofs.js` | Unpacks `data/roofs.bin.gz` and builds one building's walls and roof. Normals are averaged only across gentle bends, so domes look smooth and ridges stay sharp. |
| `src/facade.js` | The painted wall and roof shader: bricks, stone, clapboard, concrete, slates, cornices, snow, and a thin line at every floor whose count is real. An evenly spaced window pattern can be switched on; it is typical, not the real windows. |
| `src/landmarks.js` | Buildings modelled by hand, with their real openings. Foellinger Auditorium: shape from the lidar scan, north front from a photo. |
| `src/terrace.js` | The curved stone terrace in front of Foellinger: railing, paving, hedges, flower beds, grasses. Position and heights from the lidar scan and aerial photos. |
| `src/facades.js`, `src/towers.js`, `src/morefacades.js`, `src/foundfacades.js`, `src/housefacades.js` | Fronts of 243 more buildings, each drawn by eye from a photo. Sides no photo shows stay plain or are marked as assumed. |
| `src/facadekit.js` | The drawing tools those files use: windows, doors, columns, gables, balconies, panels. |
| `src/sun.js` | NOAA's solar position formula: date + time + location gives the sun's compass direction and height. Also a short version of the lunar formulas for the moon (good to about a degree). |
| `src/main.js` | The scene: camera, mouse controls (OrbitControls), lights, shadows, and the UI. Clicking uses a **raycaster**, which fires a ray from the camera through the mouse position and returns the first building it hits. |
| `src/porch.js` | Engineering Hall's half-round terrace above the creek: railing, brick floor, stair, retaining wall. Curve and heights from the lidar scan, details from photos. |
| `src/creek.js` | Boneyard Creek's valley: carves the measured depth into the flat ground, adds water, stone banks and reeds, and lets paths follow it or bridge it. |
| `src/search.js` | Find a building by name or acronym, with suggestions while typing. Knows campus buildings just past the edge of the model and says so. |
| `src/keys.js` | Keyboard flying: WASD / arrows move, Q/E turn, R/F zoom, Shift faster. Moves the camera *and* the orbit point together, so mouse and keys mix. Keys are ignored while typing in search. |
| `src/sky.js` | The sky, a shader on a big sphere: blue by day, orange toward the sun at sunset, stars and a moon with its real phase at night. Follows the date and time sliders. Clouds and stars are decoration. |
| `src/skylight.js` | Light from the sky: the sky dome is photographed into a small panorama whenever the sun moves; it lights the shade and is mirrored in the windows. |
| `src/look.js` | How the frame looks. The image goes through a chain of passes: draw the scene, **ambient occlusion** (GTAO: darkens corners so things feel solid), then the lens (model) or paint and ink (photo view), glow, tone mapping and sharpening. |
| `src/trees.js` | 4,939 trees in four crown shapes (round, oval, spreading, conifer), bare in winter. **InstancedMesh** draws thousands of copies of one shape in one call, and far trees use simpler shapes (level of detail). |
| `tools/fetch_uiuc_floors.py` | Run once. Downloads the official floor list of every University building near the Quad from UIUC Facilities & Services (the Archibus data behind facilityaccessmaps.fs.illinois.edu), plus ownership from the F&S building list. Saves `data/uiuc_floors.json`. |
| `tools/fetch_osm_levels.py` | Run once. Downloads current OpenStreetMap building footprints with their `building:levels` / `height` tags (Overpass API). Saves `data/osm_buildings.json`. |
| `tools/measure_lidar.py` | Run once. Measures every building's height from the USGS 3DEP lidar scan of Champaign-Urbana (April 2019): roof points inside the footprint minus the ground around it. Notices buildings that were not finished yet in 2019. Saves `data/lidar_heights.json` (downloaded points are cached in `tools/.cache/`). |
| `tools/lidar_ept.py` | Shared by the two lidar scripts. Downloads the campus part of the USGS 3DEP lidar (Entwine Point Tiles of the LAZ data on AWS), keeps classification, intensity and return numbers, and caches it in `tools/.cache/`. |
| `tools/bake_pointcloud.py` | Run once. Follows the ArcGIS Pro point cloud workflow ([tutorial](https://michaelminn.net/tutorials/arcgis-pro-point-clouds/)) in Python: clip to the 1 km circle, LAS dataset statistics (`data/lidar_statistics.csv`), a 2.5 m DEM from the ground points (binning, average, voids filled from the nearest ground), then one point per 1.8 m cube and a compact binary `data/campus_points.bin.gz` (~13 MB). |
| `src/pointcloud.js` | The point cloud view: downloads that file once behind the opening screen, unzips it in the browser, and draws it in 125 m tiles colored by elevation, with frustum culling, distance level of detail and smooth (alpha-to-coverage) dots, following UIUC CS 418. Also draws the DEM as a shaded surface. |
| `tools/floors_lookup.csv` | Hand-checked floor counts for named buildings the sources above miss (Campustown towers, newer buildings), each with its source URL. |
| `tools/enrich_buildings.py` | Run after the four above. Picks the best floor count and height for each building in `data/campus.json`, records where each came from, and prints a report of disagreements between sources. |
| `tools/bake_roofs.py` | Run once. Finds each building's roof points in the lidar scan, turns them into a height grid, and builds the roof from the flat and sloped planes it finds there (`tools/roof_planes.py`): level decks, straight ridges, real steps. Saves `data/roofs.bin.gz`. `tools/roof_hints.json` lists decks read off the aerial photo where ducts clutter the scan (Natural History Building). |
| `tools/bake_colors.py` | Run after the roofs. Matches each roof to one of eight paints using a USGS/USDA aerial photo, and sets the wall material: published source or OpenStreetMap tag, otherwise a typical one for the building type (labelled as such). |
| `tools/materials_lookup.csv` | Hand-checked wall materials of notable buildings, each with its source URL. |
| `tools/fetch_naip.py` | Run once per year needed (2023 and 2025). Downloads the campus part of a USGS/USDA aerial photo. |
| `tools/bake_lidar_trees.py` | Run after `fetch_naip.py`. Finds treetops in the lidar scan (position, height, crown width), then keeps only those whose crown is visible in both the 2023 and 2025 photos, judged by a small classifier. Adds the species from OpenStreetMap where a mapped tree matches. Saves `data/trees_lidar.bin.gz`. |
| `tools/bake_ground.py` | Run once. Marks lawn versus paving from the aerial photo (plants reflect a lot of near-infrared light). Saves `data/ground.bin.gz`. |
| `tools/bake_chimneys.py` | Run when a front lists chimneys. Finds their real height in the lidar scan. Saves `data/chimneys.json`. |
| `tools/bake_creek.py` | Run after `bake_ground.py`. Measures the creek's valley in the lidar scan and saves `data/creek.bin.gz`. Only open stretches: elsewhere the creek runs in a pipe and is not drawn. |
| `tools/bake_outside.py` | Lists university buildings just outside the model for the search (`data/outside.json`). |
| `tools/check_search.mjs` | Checks the search: acronyms, partial names, every building found by its own name. |
| `tools/check_facades.mjs` | Checks every front: right building, right side, nothing sticking out. |
| `tools/show_walls.mjs` | Prints a building's walls (side, length, roof edge), to work out which side a photo shows. |
| `src/realistic.js` | Optional **Realistic** view: Google Photorealistic 3D Tiles (a 3D mesh made from aerial photos) streamed through Cesium ion with NASA's 3DTilesRenderer, cut to the 1 km circle. Loads once behind the opening screen and stays in memory, so every visit uses some of the free monthly quota. The invisible building footprints stay on top so clicking still works. Google credits must stay visible. |
| `src/style.js` | The image filters: the **tilt-shift lens** and color grade of the model view, and for the photo view a Kuwahara "paint" filter with soft ink outlines. |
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

Building fronts: drawn by eye from photos on Wikimedia Commons, in the University Library's Virtual Campus Tour and on owners', architects' and builders' pages. The photos are not copied;
each is credited in `data/facade_photos.json` and on the building's info card.

Roof shapes and trees: USGS 3DEP lidar (April 2019, public domain). Roof colors and lawns: USGS/USDA NAIP aerial photo
(September 2019, public domain). Trees are checked against NAIP photos of 11 August 2023 and 14 September 2025.
Tree species: OpenStreetMap. Things to know:
- Trees planted after 2019 are missing unless the scan already saw them.
- Windows: only hand-modelled buildings show windows, because no public data has them for the rest.
- Buildings finished after the 2019 scan keep a flat roof and a typical color, and the info card says so.
- Walls: 33 buildings have a sourced material. The rest show a typical one for their type ("not checked" on the card).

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
Then rebuild the look, in this order (each script's header shows its arguments): `bake_roofs.py` → `bake_colors.py` →
`bake_lidar_trees.py` → `bake_ground.py`.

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
