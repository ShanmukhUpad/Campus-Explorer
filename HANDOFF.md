# Handoff: UIUC Campus Explorer (web prototype)

Where things stand as of 2026-12-20, and what to do next. Start here when picking this up in a new session.

## What it is

A three.js 3D map of the UIUC campus that runs in the browser. Building footprints come from Overture Maps
(which includes OpenStreetMap). An optional Realistic view streams Google Photorealistic 3D Tiles through Cesium ion.
A painted "Storybook" filter styles both views.

- Live demo: https://shanmukhupad.github.io/Campus-Explorer/ (the capitals matter; GitHub Pages URLs are case-sensitive)
- Repo: https://github.com/ShanmukhUpad/Campus-Explorer (local folder is still named `Campus-XR-Planning-Table`)
- Linked from the CV resume and the portfolio site's Projects section (image: `Personal_Website/public/projects/campus-explorer.webp`)

## Layout

| Path | What it does |
|---|---|
| `web-prototype/src/main.js` | Scene setup and all UI wiring: select, search, sun slider, measure, layers, look toggles, opening view (end of file) |
| `web-prototype/src/campus.js` | Builds building meshes from `campus.json`; facade/window shader; `mesh.userData` holds name, height, category, kind, area |
| `web-prototype/src/realistic.js` | Google 3D Tiles via Cesium ion (`createRealistic`), ground alignment, credits, loader |
| `web-prototype/src/look.js` | Post-processing chain: AO, Storybook passes (paint, ink, bloom), OutputPass, sharpen |
| `web-prototype/src/style.js` | Shaders: PaintShader (Kuwahara brush R=2, seasonal recolor, color grade), InkShader, SharpenShader (luma-only, plus final green-saturation cap) |
| `web-prototype/src/index.html` | Panel UI; default checkbox states live here |
| `web-prototype/tools/bake_campus.py` | Turns Overture parquet files into `web-prototype/data/campus.json` |
| `web-prototype/data/campus.json` | Baked data: `buildings[]` with `n` name, `h` height (m), `c` category, `k` kind, `r` rings |

## Build and deploy

1. `cd web-prototype && npm run build` writes `dist/index.html` (one file, gitignored).
   - Reads `Cesium_Token` from the repo-root `.env` (gitignored). `NO_TOKEN=1 npm run build` builds without it.
   - The token is site-restricted to the GitHub Pages domain, so Realistic view only loads on the live site, not locally.
   - Never commit `.env` or `dist/` to `main`.
2. Deploy = copy `dist/index.html` **and `dist/campus_points.bin.gz`** (the lidar point cloud, loaded on demand) to the root of
   the orphan **`gh-pages`** branch (until now it held only `index.html` and `.nojekyll`) and push.
   Example with a worktree:
   ```
   git worktree add ../campus-pages gh-pages
   cp web-prototype/dist/index.html web-prototype/dist/campus_points.bin.gz ../campus-pages/
   cd ../campus-pages && git add index.html campus_points.bin.gz && git commit -m "Deploy" && git push origin gh-pages
   ```
   Pages rebuilds in about a minute (`gh api repos/ShanmukhUpad/Campus-Explorer/pages/builds/latest --jq .status`).

## Current defaults

- Realistic on, Color by type off, Windows and AO on; Storybook (painted look) always on, off only in the point cloud view
- Date June 21, time 3:00 PM, season Auto (Summer)
- On load the camera flies to the Illini Union (search box filled and a `change` event dispatched; runs at the end of `main.js`, after `look` exists)
- Stylized trees removed from both views (no Trees checkbox)

## Building floors and heights (done 2026-12-20, not committed yet)

The info card now shows sourced numbers, e.g. "5 floors (ground + 4), 1 below ground · 23.2 m tall ·
Floors: UIUC Facilities & Services · Height: measured (USGS lidar, 2019)". Estimates say "About N floors".
Pipeline (details in `web-prototype/README.md`, Data and credits):
- `tools/fetch_uiuc_floors.py`: official floor lists from UIUC F&S Archibus (via the public facilityaccessmaps site)
  for 261 University buildings; leased spaces skipped. Floors = Ground/First..Nth; penthouse/attic/mezzanine excluded.
- `tools/fetch_osm_levels.py`: current OSM `building:levels` (ICON = 6 is there).
- `tools/floors_lookup.csv`: 16 hand-checked figures with source URLs (Campustown towers from Wikipedia/Emporis, etc.).
- `tools/measure_lidar.py`: heights from USGS 3DEP lidar (April 2019, ~45M points) for 969 of 1,072 footprints.
- `tools/enrich_buildings.py`: merges it all into `data/campus.json` (new fields `f fs fb fg hs y id`) and prints a
  disagreement report. Facade floor lines now use each building's own storey height.

Result: named buildings' floors come from UIUC 163, published 16, OSM 54, estimated 127, unknown 9.
Known gaps / judgment calls:
- Buildings finished after April 2019 have no lidar height (CIF, Wymer, The Dean, Hub, Legacy202, VUE, Siebel Design...):
  height = published/OSM height or floors x typical floor height. Legacy202 has neither (Overture 7.4 m, floors unknown).
  Measuring these from the Google 3D Tiles (old option A) would close that gap.
- UIUC counts a "Ground" floor where OSM usually doesn't (Union: UIUC ground + 4, OSM 4); the card shows "ground + N".
- Siebel Center for Design: UIUC lists only First + 2 basements; a 2016 announcement said "two-story". UIUC kept.
- Krannert, Memorial Stadium: UIUC levels are named (Stage, Concourse...), so floors are estimated.

## Lidar point cloud view (added 2026-12-20, not committed yet)

Look > "Lidar point cloud (USGS scan, 2019)". It follows the ArcGIS Pro point cloud tutorial
(michaelminn.net/tutorials/arcgis-pro-point-clouds) in Python + three.js: USGS 3DEP LAZ source, all points colored by
elevation (the user asked for elevation only and no filters: the Show and Color-by dropdowns were removed), bare-earth
DEM from the ground points, and LAS dataset statistics (`data/lidar_statistics.csv`).
- Bake: `python tools/bake_pointcloud.py data/campus_points.bin.gz data/lidar_statistics.csv` (~3 min; downloads ~45M
  points into `tools/.cache/` on first run via `tools/lidar_ept.py`). 31.1M points in the circle, 2.4M kept (1.83 m voxels).
- The Realistic and point cloud views are mutually exclusive; both hide our own model and drop the table 12 m.
- Point file (x, y, z + DEM only) is served next to index.html, unzipped in the browser with DecompressionStream.

## UI layout (changed 2026-12-20, not committed yet)

- The left side panel is gone. Everything lives in one icon toolbar at the top right (`#lookbar` in index.html);
  each icon's name shows only on hover (CSS `::after` from `data-label`).
- Left group: Find a building, Shadow study, Measure, Layers. Find/Shadow/Layers open a popover under the bar
  (one at a time, Esc closes); Measure is a toggle and its result box appears while measuring.
- Right group: Realistic, Lidar point cloud | Color by type, Storybook, Season (icon follows the season), Windows, AO.
  The checkboxes still exist (hidden inside the icon buttons), so all the old `$('id')` wiring is unchanged.
- Colors: Illinois navy #19284A and orange #ED681A (sampled from the Block I), as `--navy` / `--orange` in index.html.
- Point cloud: elevation colouring only (filters and other colour modes removed at the user's request); Storybook
  switches off while it's on and comes back after; the table top turns dark navy so gaps don't show brown wood.

## Rendering optimizations from UIUC CS 418 (2026-12-20, not committed yet)

Source: cs418.cs.illinois.edu/website/text/ (nanite, aliasing, clipping, gpu, lerp, shadowmap, textures pages).
- Point cloud split into 125 m tiles (224 draws sharing one GPU buffer) -> per-tile frustum culling; each tile
  shuffled once so a prefix is a random subset -> distance level of detail with bigger dots, no popping
  (`pointcloud.update(camera)` each frame). Round dots use alpha-to-coverage on the 4x MSAA target (smooth edges,
  no discard, early-z kept). Measured: overview 83 ms -> 16.7 ms (vsync cap) while auto-resolution went 0.75x -> 2x;
  close-up vertex work 2.39M -> 0.47M points.
- Near plane follows the camera distance (3%, 2-120 m) for better depth precision; far stays 20 km.
- Search flights run in the main loop: lerp of the look-at point, slerp of the view direction, smootherstep easing.
- Final pass dithers +-1/255 before 8-bit output (no banding in the sky and soft gradients).
- Photo tiles: anisotropic filtering (x8) on top of trilinear mipmaps. Not visible locally (Cesium 403): check on the live site.
- Already in place and left as is: shadow map redrawn only on change, front faces culled in the shadow pass (three's
  default), half-resolution AO, adaptive internal resolution, delta-time key movement.
- Storybook no longer has its own button: the painted look is always on, except in the point cloud view.

## Other notes

- The portfolio site (`Documents/Projects/Personal_Website`, repo `ShanmukhUpad/portfolio`) deploys on every push to `main`.
- Storybook tuning history: the old per-channel sharpen at 0.8 created neon green/cyan specks; it is now luma-only at 0.7 and
  the final green cap lives in SharpenShader (after OutputPass), because a cap before tone mapping got re-boosted.
