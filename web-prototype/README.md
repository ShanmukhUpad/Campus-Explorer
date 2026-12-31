# Web prototype (three.js)

A mouse-and-screen version of the campus planning table you can use without a headset. It's also the
"mouse" baseline for the M5 comparison test.

**To use it:** double-click `dist/index.html`. It's one self-contained file (three.js, the code and the campus data are all
inside it), so it works offline with no server. The one exception is the lidar point cloud (~14 MB), which is the file
`dist/campus_points.bin.gz` next to it and needs the page opened over http (`npm run dev`, or the live site).

## What it does
- The campus as a **crafted tabletop model**: a painted miniature on a walnut planning table, with soft gallery
  light and a shallow focus. 1,815 buildings stand on their real footprints; 1,581 have their real roof shape. The model is a rectangle
  of 2.4 x 3.6 km: from the railway to Lincoln Avenue, and from University Avenue to Windsor Road.
- **Color by type** repaints the model (brick = academic, cream = residential, sand = civic and sport, blue-grey = commercial, grey = parking).
- **Click a building** to see its name, use, height, footprint, and where its roof and wall colors come from. An orange line goes around it; the building itself stays as it is. Hover to see names.
- **Plan:** hold a building for a moment and drag it. Handles turn it, stretch it and change its height; the card duplicates or removes it. Streets and
  intersections work the same way, with lanes to drag on the card. "Today / Plan" switches back and forth, "Impact" compares them: floor space,
  street space, sun on the ground, city limits. A plan is saved in the browser and shared as a link, a file, GeoJSON or a picture.
- **Assistant:** the sparkle button. Type what you want ("Create a gym on the north side of campus and find out what could make room for it") and Claude Sonnet 5.5
  does it on the page: buildings, streets, view, date, layers, measuring, looking things up. All changes of one request are one step to undo. Facts come from our own data; it says what is unknown.
- **Hands and Wii Remote:** the hand button turns on hand control (webcam; the picture is never shown and never leaves the browser) or connects a Wii
  Remote (Chrome or Edge; a sensor bar makes it a true pointer). Both move a pointer that does what the mouse does. With hands, the pointer sits where your fingertip covers the screen; a 20-second setup
  (point at nine dots, pinch twice) makes that exact for your camera, screen and hand. Keep the hand about a forearm from the screen: closer, the camera can't see it. "Practice" measures how well it works.
- **Walk:** press the walking figure, then click a spot (or a building). You stand there at eye height: WASD or arrows walk, Shift runs, dragging looks around, Esc goes back.
  Walls stop you, also those of buildings you moved or added, and Today / Plan works while you stand there. On a phone there is a stick to walk with.
- **Bus routes:** 18 lines and 225 stops from OpenStreetMap. A street's card lists its routes, and removing the street says which need a detour.
- **Find a building:** type a name and the camera flies there.
- **Shadow study:** a time slider and date picker move the sun to the correct position for Champaign. "June 21" jumps to the longest day.
- **Measure:** click two points to get the straight-line distance, distance along the ground and height difference.
- **Layers:** toggle buildings, trees, roads, paths, grass and water.
- **Toolbar:** all controls sit in one icon bar at the top right; hover an icon to see its name.
- **Lidar point cloud:** the whole campus as the USGS laser scan (April 2019, 3.1 million of its 79 million points),
  every point colored by elevation, with the ArcGIS Pro point cloud techniques done in Python: a bare-earth DEM
  built from the ground points, and LAS dataset statistics.

## How it works (the parts you'll explain)
| File | What it does |
|---|---|
| `tools/bake_campus.py` | Run once (then the enrichment steps below). Converts Overture Maps data (which includes OpenStreetMap) from latitude/longitude into meters around the Main Quad, clips it to the model's rectangle, and saves `data/campus.json` (~960 KB). |
| `tools/area.py` | The edges of the model, shared by every data script. To move an edge, change it here and rerun the scripts in the order below. |
| `src/campus.js` | Turns the JSON into 3D: walls rise from each footprint to the measured roof, all buildings are **merged** into one mesh so the GPU draws them in one go. Also the lawns, paths, roads, water and the walnut table. |
| `src/roofs.js` | Unpacks `data/roofs.bin.gz` and builds one building's walls and roof. Normals are averaged only across gentle bends, so domes look smooth and ridges stay sharp. |
| `src/facade.js` | The painted wall and roof shader: bricks, stone, clapboard, concrete, slates, cornices, snow, and a thin line at every floor whose count is real. An evenly spaced window pattern can be switched on; it is typical, not the real windows. |
| `src/landmarks.js` | Buildings modelled by hand, with their real openings. Foellinger Auditorium: shape from the lidar scan, north front from a photo. |
| `src/terrace.js` | The curved stone terrace in front of Foellinger: railing, paving, hedges, flower beds, grasses. Position and heights from the lidar scan and aerial photos. |
| `src/facades.js`, `src/towers.js`, `src/morefacades.js`, `src/foundfacades.js`, `src/housefacades.js`, `src/southfacades.js`, `src/venues.js` | Fronts of 276 more buildings, each drawn by eye from a photo. `southfacades.js` holds the southern halls and the ARC, `venues.js` the stadium, State Farm Center, round barns, Research Park and downtown. Sides no photo shows stay plain or are marked as assumed. |
| `src/facadekit.js` | The drawing tools those files use: windows, doors, columns, gables, balconies, panels. |
| `src/newbuildings.js` | Buildings finished after the scan and missing from the map data (316 Healey), and names for buildings the map leaves unnamed. |
| `src/outline.js` | The orange line around the selected building, drawn on top of the finished frame. |
| `src/courtyard.js` | The sunken patio behind the Siebel Center. |
| `src/plan/model.js`, `editor.js`, `handles.js`, `buildings.js` | The plan: a list of changes with undo, what can be grabbed, the handles, and how a changed building is lifted out of the big mesh. A building whose height or footprint changed becomes a plain block, because its photo front is no longer true. |
| `src/plan/streets.js`, `streetgeo.js`, `streetcard.js`, `geom.js` | Streets and intersections: their shapes, dragging them, and the card with the lanes. |
| `src/plan/impact.js`, `impactcard.js`, `share.js` | Today against the plan (numbers, checks, hours of sun), and passing a plan on. |
| `src/input/pointer.js`, `cursor.js`, `remotes.js` | One pointer for mouse, touch, hands and the Wii Remote, so all of them can do the same things. |
| `src/input/hands.js`, `hands_worker.js`, `gestures.js`, `filter.js` | Hand control: MediaPipe finds the hands and the eyes in two background workers, `gestures.js` turns 21 points per hand into a pointer and gestures, a One Euro filter keeps it steady. |
| `src/input/fingeraim.js`, `handsetup.js` | Where a fingertip points: the line from the eyes through the fingertip to the screen. The setup works out what can't be known beforehand (lens, camera tilt, screen and hand size) by least squares. |
| `src/input/wiimote.js`, `practice.js` | The Wii Remote over WebHID (infrared, motion or tilt), and the one-minute practice. |
| `src/sun.js` | NOAA's solar position formula: date + time + location gives the sun's compass direction and height. Also a short version of the lunar formulas for the moon (good to about a degree). |
| `src/main.js` | The scene: camera, mouse controls (OrbitControls), lights, shadows, and the UI. Clicking uses a **raycaster**, which fires a ray from the camera through the mouse position and returns the first building it hits. |
| `src/porch.js` | Engineering Hall's half-round terrace above the creek: railing, brick floor, stair, retaining wall. Curve and heights from the lidar scan, details from photos. |
| `src/creek.js` | Boneyard Creek's valley: carves the measured depth into the flat ground, adds water, stone banks and reeds, and lets paths follow it or bridge it. |
| `src/search.js` | Find a building by name or acronym, with suggestions while typing. Knows campus buildings just past the edge of the model and says so. |
| `src/keys.js` | Keyboard flying: WASD / arrows move, Q/E turn, R/F zoom, Shift faster. Moves the camera *and* the orbit point together, so mouse and keys mix. Keys are ignored while typing in search. |
| `src/sky.js` | The sky, a shader on a big sphere: blue by day, orange toward the sun at sunset, stars and a moon with its real phase at night. Follows the date and time sliders. Clouds and stars are decoration. |
| `src/skylight.js` | Light from the sky: the sky dome is photographed into a small panorama whenever the sun moves; it lights the shade and is mirrored in the windows. |
| `src/look.js` | How the frame looks. The image goes through a chain of passes: draw the scene, **ambient occlusion** (GTAO: darkens corners so things feel solid), then the lens (model) or paint and ink (photo view), glow, tone mapping and sharpening. |
| `src/walk.js`, `src/keys.js` | Walk mode: what is solid, how high the ground is, the way down and back. |
| `src/grass.js` | Blades of grass around the viewer, only where the aerial photo shows lawn. |
| `src/paving.js` | Paths, drives and kerbs: joins map pieces into long lines and cuts them into slabs. |
| `src/signs.js`, `src/morrow.js` | Building signs, and the Morrow Plots with their hedge, crops and signs. |
| `src/buses.js`, `src/plan/busgeo.js` | The bus routes layer. |
| `src/pieces.js` | Cuts the merged buildings into pieces, so those out of view are not drawn. |
| `tools/bake_signs.py`, `tools/bake_buses.py` | Run last, after the streets. Save `data/signs.json` and `data/buses.json`; bus routes, stops and entrances come from OpenStreetMap. |
| `tools/check_walk.mjs`, `check_grass.mjs`, `check_paving.mjs`, `check_signs.mjs`, `check_buses.mjs` | Check walking (never inside a building), grass (never on paving), slabs and kerbs, signs and bus lines. |
| `src/trees.js` | 9,836 trees in four crown shapes (round, oval, spreading, conifer), bare in winter. **InstancedMesh** draws thousands of copies of one shape in one call, and far trees use simpler shapes (level of detail). |
| `tools/fetch_uiuc_floors.py` | Run once. Downloads the official floor list of every University building near the Quad from UIUC Facilities & Services (the Archibus data behind facilityaccessmaps.fs.illinois.edu), plus ownership from the F&S building list. Saves `data/uiuc_floors.json`. |
| `tools/fetch_osm_levels.py` | Run once. Downloads current OpenStreetMap building footprints with their `building:levels` / `height` tags (Overpass API). Saves `data/osm_buildings.json`. |
| `tools/measure_lidar.py` | Run once. Measures every building's height from the USGS 3DEP lidar scan of Champaign-Urbana (April 2019): roof points inside the footprint minus the ground around it. Notices buildings that were not finished yet in 2019. Saves `data/lidar_heights.json` (downloaded points are cached in `tools/.cache/`). |
| `tools/lidar_ept.py` | Shared by the two lidar scripts. Downloads the campus part of the USGS 3DEP lidar (Entwine Point Tiles of the LAZ data on AWS), keeps classification, intensity and return numbers, and caches it in `tools/.cache/`. |
| `tools/bake_pointcloud.py` | Run once. Follows the ArcGIS Pro point cloud workflow ([tutorial](https://michaelminn.net/tutorials/arcgis-pro-point-clouds/)) in Python: clip to the model's rectangle, LAS dataset statistics (`data/lidar_statistics.csv`), a 2.5 m DEM from the ground points (binning, average, voids filled from the nearest ground), then one point per 1.8 m cube and a compact binary `data/campus_points.bin.gz` (~14 MB). |
| `src/pointcloud.js` | The point cloud view: downloads that file once behind the opening screen, unzips it in the browser, and draws it in 125 m tiles colored by elevation, with frustum culling, distance level of detail and smooth (alpha-to-coverage) dots, following UIUC CS 418. Also draws the DEM as a shaded surface. |
| `tools/floors_lookup.csv` | Hand-checked floor counts for named buildings the sources above miss (Campustown towers, newer buildings), each with its source URL. |
| `tools/enrich_buildings.py` | Run after the four above. Picks the best floor count and height for each building in `data/campus.json`, records where each came from, and prints a report of disagreements between sources. |
| `tools/bake_roofs.py` | Run once. Finds each building's roof points in the lidar scan, turns them into a height grid, and builds the roof from the flat and sloped planes it finds there (`tools/roof_planes.py`): level decks, straight ridges, real steps. Saves `data/roofs.bin.gz`. `tools/roof_hints.json` lists decks read off the aerial photo where ducts clutter the scan (Natural History Building). |
| `tools/bake_colors.py` | Run after the roofs. Matches each roof to one of eight paints using a USGS/USDA aerial photo, and sets the wall material: published source or OpenStreetMap tag, otherwise a typical one for the building type (labelled as such). |
| `tools/materials_lookup.csv` | Hand-checked wall materials of notable buildings, each with its source URL. |
| `tools/fetch_naip.py` | Run once per year needed (2019, 2023 and 2025). Downloads the campus part of a USGS/USDA aerial photo. |
| `tools/bake_lidar_trees.py` | Run after `fetch_naip.py`. Finds treetops in the lidar scan (position, height, crown width), then keeps only those whose crown is visible in both the 2023 and 2025 photos, judged by a small classifier. Shadow is not a crown: where a building's shadow falls (from the sun's position on that day) the photo has no say. Crowns without a top of their own are added, and `GONE` lists felled trees checked by eye. Adds the species from OpenStreetMap where a mapped tree matches. Saves `data/trees_lidar.bin.gz`. |
| `tools/bake_ground.py` | Run once. Marks lawn versus paving from the aerial photo (plants reflect a lot of near-infrared light). Saves `data/ground.bin.gz`. |
| `tools/bake_chimneys.py` | Run when a front lists chimneys. Finds their real height in the lidar scan. Saves `data/chimneys.json`. |
| `tools/bake_creek.py` | Run after `bake_ground.py`. Measures the creek's valley in the lidar scan and saves `data/creek.bin.gz`. Only open stretches: elsewhere the creek runs in a pipe and is not drawn. |
| `tools/bake_hollows.py` | Run after `bake_ground.py`. Measures sunken places in the lidar scan (the Siebel Center's sloping lawn and patio) and saves `data/hollows.bin.gz`. |
| `tools/bake_outside.py` | Lists university buildings just outside the model for the search (`data/outside.json`). |
| `tools/fetch_streets.py` | Run once. Downloads streets (OpenStreetMap), the measured street outlines and zoning areas (City of Champaign) and traffic counts (Illinois DOT). |
| `tools/bake_streets.py`, `tools/bake_zoning.py` | Turn those into `data/streets.json` (385 intersections, 574 streets) and `data/zoning.json` (Champaign only: Urbana has no open layer we could use). |
| `tools/check_plan.mjs`, `tools/check_streets.mjs`, `tools/check_input.mjs` | Check the plan (undo, saving, links), the street shapes, and hands and Wii Remote with made-up movements. |
| `tools/check_search.mjs` | Checks the search: acronyms, partial names, every building found by its own name. |
| `tools/check_facades.mjs` | Checks every front: right building, right side, nothing sticking out. |
| `tools/show_walls.mjs` | Prints a building's walls (side, length, roof edge), to work out which side a photo shows. |
| `src/realistic.js` | Optional **Realistic** view: Google Photorealistic 3D Tiles (a 3D mesh made from aerial photos) streamed through Cesium ion with NASA's 3DTilesRenderer, cut to the model's rectangle. Loads once behind the opening screen and stays in memory, so every visit uses some of the free monthly quota. The invisible building footprints stay on top so clicking still works. Google credits must stay visible. |
| `src/style.js` | The image filters: the **tilt-shift lens** and color grade of the model view, and for the photo view a Kuwahara "paint" filter with soft ink outlines. |
| `src/assistant/` | The assistant in the page: `panel.js` (button and box), `talk.js` (the conversation, with Anthropic's SDK), `lookup.js` (exact answers from the data, room for a building), `actions.js` (edits, view, switches). |
| `assistant/` | What page and relay share: `tools.mjs` (what Claude can do), `prompt.mjs` (its instructions), `relay.mjs` (key, limits, checks), `worker.mjs` (the relay on Cloudflare). |
| `data/heritage.json` | National Register buildings, decided demolitions, master plan notes and ground nobody may build on, each with its source. |
| `tools/check_assistant.mjs` | Checks lookups, sites, undo, refused inputs, the relay's limits, and that no key is in the page. A new control on the page needs a tool or a reason here. |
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

Bus routes and stops: OpenStreetMap. Building signs: names and addresses from the University's building list; places and sizes are
estimates; font Source Sans 3 (SIL Open Font License). The Block I is a trademark of the University of Illinois. This is not an official University site.
Streets: OpenStreetMap; street outlines and zoning: City of Champaign GIS open data; traffic counts: Illinois Department of Transportation.
Hand and eye finding: MediaPipe Hand Landmarker and BlazeFace short-range face detector (`@mediapipe/tasks-vision`, Apache 2.0), served from our own site.
316 Healey: outline from the 2025 aerial photo, height worked out from its floors.

Roof shapes and trees: USGS 3DEP lidar (April 2019, public domain). Roof colors and lawns: USGS/USDA NAIP aerial photo
(September 2019, public domain). Trees are checked against NAIP photos of 11 August 2023 and 14 September 2025.
Tree species: OpenStreetMap. Things to know:
- Trees planted after 2019 are missing unless the scan already saw them.
- Windows: only buildings with a photo-based front show windows, because no public data has them for the rest.
- Buildings finished after the 2019 scan keep a flat roof and a typical color, and the info card says so.
- Walls: 34 buildings have a sourced material, and photo-based fronts use the one in the photo. The rest show a typical one for their type ("not checked" on the card).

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
`bake_lidar_trees.py` → `bake_ground.py` → `bake_creek.py`, `bake_hollows.py`, `bake_chimneys.py`, `bake_pointcloud.py`.
Streets: `fetch_streets.py` → `bake_streets.py`, `bake_zoning.py`. Last: `bake_signs.py`, `bake_buses.py`, `bake_outside.py`.
After moving the edges in `tools/area.py`, start at the very beginning: download the Overture files for the new box (command in `bake_campus.py`),
then all of the above, then the ten `tools/check_*.mjs`.

## Assistant: key and limits
The browser never gets the Claude key. It talks to a relay that adds the key, the instructions and the tools, and accepts nothing but a conversation.
- **On your computer:** put `Claude_Token=...` in the project's `.env`. `npm run dev` is the relay; no limits, only for this computer.
- **On the live site:** the Cloudflare Worker `campus-assistant`. Its two secrets are set on Cloudflare's website (the Worker, Settings, Variables and secrets, type Secret): `CLAUDE_KEY`, and `OWNER_CODE`,
  a long random code. Whoever saves that code in the panel has no daily limit.
- **Limits** (`LIMITS` in `assistant/relay.mjs`): 20 requests a day per visitor, 100 per internet address, 200 for all visitors together. Set a monthly limit in the Claude Console as well.
- **After changing anything in `assistant/`**, put the Worker online again, from that folder: `npx wrangler@4.177.0 deploy`. The secrets stay.
- Conversations are not stored. The Worker keeps counters under scrambled names and deletes them after a day.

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
