# Tall Grass prototype (three.js)

A separate copy of the UIUC web prototype (`../web-prototype`) for **Tall Grass, Naperville, Illinois**.
Same features; the site is the 4-corner box in `tools/sitebox.py` (about 1.6 x 1.6 km) instead of a 1 km circle,
and it sits on a square table. Changes made to the UIUC copy are **not** shared: copy them over by hand.

**To rebuild the data:** download Overture Maps data for the box into a folder (buildings, segments, land_use, water
as parquet), then `python tools/bake_campus.py <that folder> data/campus.json` and
`python tools/bake_trees.py data/trees.json`.

**To use it:** double-click `dist/index.html`. It's one self-contained file (three.js, the code and the campus data are all
inside it), so it works offline with no server.

## What it does
- 1,072 buildings within 1 km of the Main Quad, extruded from real footprints and colored by type
  (brick = academic, cream = residential, sand = civic and sport, blue-grey = commercial, grey = parking).
- **Click a building** to see its name, use, height and footprint. Hover to see names.
- **Find a building:** type a name and the camera flies there.
- **Shadow study:** a time slider and date picker move the sun to the correct position for Champaign. "June 21" jumps to the longest day.
- **Measure:** click two points to get the straight-line distance, distance along the ground and height difference.
- **Layers:** toggle buildings, roads, paths, grass and water.

## How it works (the parts you'll explain)
| File | What it does |
|---|---|
| `tools/bake_campus.py` | Run once. Converts Overture Maps data (which includes OpenStreetMap) from latitude/longitude into meters around the Main Quad, clips it to a 1 km circle, and saves `data/campus.json` (~480 KB). |
| `src/campus.js` | Turns the JSON into 3D (white model by default, type colors on a toggle, faint floor lines every 3.5 m, thin edge outlines): each footprint is a 2D shape that gets **extruded** (pulled straight up) to its height. Roads become flat ribbons. Small ground pieces are **merged** into one mesh per layer so the GPU draws them in one go. |
| `src/sun.js` | NOAA's solar position formula: date + time + location gives the sun's compass direction and height. |
| `src/main.js` | The scene: camera, mouse controls (OrbitControls), lights, shadows, and the UI. Clicking uses a **raycaster**, which fires a ray from the camera through the mouse position and returns the first building it hits. |
| `src/keys.js` | Keyboard flying: WASD / arrows move, Q/E turn, R/F zoom, Shift faster. Moves the camera *and* the orbit point together, so mouse and keys mix. Keys are ignored while typing in search. |
| `src/sky.js` | Daytime sky: an inside-out sphere with a gradient shader (blue overhead, pale at the horizon, glow at the sun). Follows the sun slider: blue by day, warm at sunset, dark at night. |
| `src/look.js` | How the frame looks. The image goes through a chain of passes: draw the scene, then **ambient occlusion** (GTAO: darkens corners and contact areas so boxes feel solid), then tone mapping and screen colors. Also a soft "room" environment light for gentle bounce light. |
| `src/trees.js` | Trees as simple low-poly "lollipops". One trunk and one canopy shape are copied ~1,600 times with **InstancedMesh**, so the GPU draws all trees in two calls. Seeded random sizes and greens. |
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
data (© OpenStreetMap contributors, ODbL). Heights come from the data when tagged, otherwise from floor count × 3.5 m,
otherwise a default. So some heights are estimates.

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
