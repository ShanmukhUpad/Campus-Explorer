# Handoff: UIUC Campus Explorer (web prototype)

Where things stand as of 2026-12-31, and what to do next. Start here when picking this up in a new session.

## What it is

A three.js 3D map of the UIUC campus that runs in the browser. Building footprints come from Overture Maps
(which includes OpenStreetMap). It opens as a crafted tabletop model (real roofs, painted
materials, a walnut table). An optional Realistic view streams Google Photorealistic 3D Tiles through Cesium ion.

- Live demo: https://shanmukhupad.github.io/Campus-Explorer/ (the capitals matter; GitHub Pages URLs are case-sensitive)
- Repo: https://github.com/ShanmukhUpad/Campus-Explorer (local folder is still named `Campus-XR-Planning-Table`)
- Linked from the CV resume and the portfolio site's Projects section (image: `Personal_Website/public/projects/campus-explorer.webp`)

## Assistant (2026-12-31)

The sparkle button: type a request, Claude Sonnet 5.5 (`claude-sonnet-5-5`, the user's choice, no fallback model) carries it out on the page. Setup and limits: README, "Assistant: key and limits".
- **How**: the tool loop runs in the browser (SDK tool runner, `thread: false` so the relay sees the whole conversation) because the tools work the page. The relay sets model, instructions, tools and length.
  No vector search: tools query our data exactly (`src/assistant/lookup.js`).
- **Rules to keep**: history only grows (thinking blocks go back unchanged); page state travels in the user message, never in the instructions (prompt cache); all changes of one request share one undo tag;
  Claude's text is shown as text, never HTML. New controls on the page: `check_assistant.mjs` fails until they have a tool or a reason.
- **Instructions that came from trying it**: name candidates for demolition even if open ground is enough when asked; never remove a building nobody named just to clear an overlap.
- **The Worker** `campus-assistant` is deployed separately from the site (`wrangler deploy`, not GitHub). After changing `assistant/` deploy both. `digital-diary` in the same account is another project.
- **Known**: requests took 1 to 10 s when tried; Anthropic's SDK adds about 0.5 MB to the page; "find a site" on the whole campus takes about 6 s; not tried on a real phone.

## Newest work before that: walking, signs, window depth, stadium, buses (2026-12-30)

The aim: move a building, then stand on the sidewalk in front of it. Prompted by the game "Late for Class", but nothing is taken from it.
- **Speed**: the campus is drawn once per frame (it was twice), only when something changes (`wake()` in `main.js`; anything new that moves must call it), and
  buildings are cut into 134 pieces that are skipped when out of view (`pieces.js`). GPU time, old and new build back to back at 907x1222:
  opening 9.2 to 5.5 ms, Quad 7.8 to 4.5, stadium 7.8 to 6.1. At rest 0-1 frames are drawn in 4 s.
  The sun map (Impact) only appears once a building has changed; that is meant so.
  Undoing a move once or twice left 0.2-0.3% of pixels different, probably trees re-sorted by detail level (not proven).
- **CS 418 pages, second reading.** Applied: culling in clusters, shared corners, near-to-far drawing for early z, one pass less by day, snow over a kept frame.
  Already in place: shadow map only on change, instancing, detail levels, mipmaps, dither, multisampling only in the scene pass. Skipped: smaller vertex
  formats (the plan code edits those arrays), occlusion culling (little is hidden from above, no compute shaders in WebGL2), deferred shading and depth
  prepass (one light), building detail levels (already simple), BVH for picking (only on hover and click). The skipped ones were not measured.
- **Walk mode** (`walk.js`): button, click a spot, eyes at 1.7 m, 8 m/s (Shift: 2x). Mouse and touch turn the way you drag (the user's wish); an open hand pulls the view. Walls are whatever stands now, planned buildings included; tree trunks, signs and
  shelter posts of the bus layer don't block. The first walk after a page load freezes for up to about 1 s on the way down (a shader prepared late).
  Tested with made-up input only: never on a real phone, with a real hand or a real Wii Remote.
- **Grass** (`grass.js`): blades within about 40 m of a camera below about 25 m, only where the aerial photo shows lawn. Costs about 0.8-2.2 ms a frame down there
  (noisy, CPU and GPU together), nothing from table height. Right after a plan edit one frame takes 3.3-5.5 ms. Small flaws left: dark specks on the sloping
  creek bank, a thin strip without blades along path edges seen from straight above. Blade height, density and leaf litter are estimates.
  `trees.js` must keep `group.userData.list`, and `check_grass.mjs` fails if LAWN in `campus.js` changes.
- **Paths and kerbs** (`paving.js`): map pieces are joined into long lines with mitred corners, with slab joints every 1.5 m (estimate) and 11 cm kerbs
  (estimate) that drop where walks cross. Flat layers lie at: lawn 0.02 m, drives 0.055, walks 0.06-0.09, streets 0.10, paint 0.112, kerb top 0.21.
- **Trees near you** (`trees.js`): real leaves within 52 m, drawn from shapes made at start. The shadow pass draws only trees the sun camera sees (9 M triangles before, under 1 M now).
- **Tree places** (`tools/bake_lidar_trees.py`): the user saw wrong trees by the Union. Cause: felled trees whose place now lies in a neighbour's shadow
  counted as "still there". Now shadow is no crown, building shadows (from the sun's position that day) make a photo abstain, and a second pass
  adds crowns without a top of their own. About 600 trees went and 700 came; 9,836 in all. `GONE` lists 11 around the Union, checked by eye.
  The check is still right on only 88-89% of cells, so single wrong or missing trees remain: compare with the 2023 photo and add them to `GONE`.
- **Signs** (`signs.js`, `tools/bake_signs.py`): 181, copied from the user's photo of the Siebel sign. Size and places are estimates; 89 stand at the middle
  of the street front because no entrance is known. State Farm Center and others missing from the University's list have none.
- **Morrow Plots** (`morrow.js`): mapped hedge, crops as in 2025 (oats on plot 5 inferred from the rotation). The University announced that the old
  hedge would go in autumn 2025; it is kept as last photographed.
- **Windows:** 1,227 on 12 Main Quad buildings plus Foellinger's front are real openings (`carve()` in `facadekit.js`, switch: `DEEP` in `facades.js`). All other
  photo-based windows get depth, reveals and rooms from the shader (`facade.js`), only within about 100 m. Depths are typical, not measured. No windows were added.
- **Illini Union:** Quad front redrawn from the user's autumn photo (12 windows a floor, arched doors, three glazed bays) and confirmed by a Daily Illini photo of April 2026.
  Green Street front measured in the user's second photo: camera position solved from chimneys and corners in the scan, so window places are good to
  roughly 0.3 m (the east end was 0.9 m off and is mirrored from the west). Portico, pediment and bell-shaped cupola roofs are from the same photo. The third arched
  window of the east pavilion is hidden by a tree and assumed. Sides facing east, west and the courtyard have no photo.
- **Dormers and roof edges** (`bake_roofs.py`, `no_dormers` and `better`): level dormer tops used to become a flat deck 3 m above the roof edge. They are now taken off
  where the raw scan then fits better, on 22 buildings (Union, Evans, Lundgren, Madigan, Theta Chi, Delta Chi ...). Mumford, Gregory, Kinley, McKinley and Noyes keep
  their old roofs, because the new ones were worse in places. `eave` in `facades.js` sets one edge height all round (Union: 14.15 m).
- **Union roof:** warm grey (paint 8, `uniontile`), as the user asked, matched to the user's Green Street photo. University photos of the 2024-2026 roof works show
  redder clay tile being laid (0x985241); no photo of the finished roof turned up. Don't change the grey without asking.
- **Stadium** (`venues.js`): field, benches, decks, press box and the 2026 video board. The horseshoe is at the south. The real field lies 5.3 m below street
  level; our ground is flat, so the lower rows are squeezed to 72% of their height.
- **Bus routes** (`buses.js`, `plan/busgeo.js`, `tools/bake_buses.py`): 18 lines and 225 stops from OpenStreetMap, off at first. The transit agency's own file is not used:
  its terms allow only some uses and can be withdrawn. No evening or Sunday routes, because OpenStreetMap has none.
- **Bus shelters and open roofs** nobody measured stood as 9 m brick blocks (a default in the map data). Now open roofs of 2.7 and 4.5 m, marked as a usual height.

## Planning tool, hands and the larger campus (2026-12-30, live since commit 005c14d)

Read this first; older sections below describe the 1 km circle (1,072 buildings) that this replaced.
- **Rectangle instead of a circle.** Edges are in `web-prototype/tools/area.py` (x -1650..700, z -1000..2630 m). 1,814 mapped buildings plus 316 Healey.
  The user's east corners put the edge on Lincoln Avenue, so 331 buildings east of it dropped out, 4 of them with fronts (the `EAST` list in
  `check_facades.mjs`). Their fronts are kept in the code; moving `X1` and rebaking brings them back.
- **Fronts** for ARC, FAR, PAR, Six Pack, the stadium, State Farm Center, round barns, Research Park, downtown: `southfacades.js`, `venues.js`. 276 in all.
  A front can be filed under `@x,z` (rounded first corner of the outline) when a building has no name of its own.
  About 139 named buildings are still plain because no usable photo turned up (Vet Med Basic Sciences, Atkins Tennis Center, Oak Street Library, ...).
- **316 Healey** (`newbuildings.js`) is new. The user wanted it to replace two houses; 505 and 507 South Fourth still stand in the 2025 aerial photo, and the user agreed to keep them.
- **Selection** is an orange line around the building (`outline.js`), no longer an orange fill.
- **Planning tool** (`src/plan/`), **hands and Wii Remote** (`src/input/`): see the README table. Rules: a building that changes height or footprint becomes a
  plain "proposal" block; no traffic forecast; Urbana says "zoning not checked"; photo and point views always show today. No AR and no webcam picture.
  Hand control was tested with made-up movements and photos of hands, the Wii Remote with sample reports: neither with the real thing yet.
- **Hand pointer (reworked 2026-12-30).** It used to add up hand movements like a mouse, so it was never where the finger was. Now it is
  absolute: eyes, fingertip, screen (`fingeraim.js`), after a short setup stored per camera and screen (`campus-hands` in the browser). In
  `check_input.mjs` a made-up person is 9 to 15 px off (about 3 mm) while moving the head; without a visible face about 110 px. In the browser, a
  photo of a real hand moved to test spots was 0 to 10 px off. The user tried it: better, not perfect yet (no details given).
  "Pointing" is now the default and only a flat open hand pans, because a finger aimed at the camera used to be read as a fist.
- The point looked at can't leave the model any more (`stayOnTable` in `main.js`): pointing past the edge once flew the view off into the sky.
- Chrome, Edge and Firefox on iPhones: MediaPipe judges by the browser's name and asks for `document`, which a worker lacks. So `hands_worker.js` hands it a canvas. Needs iOS 17;
  tested with a faked browser name only, not on a real iPhone.
- MediaPipe's loader file works once per address, so every finder needs its own (`?1`, `?2` in `hands_worker.js`).
- **Floors** for University buildings in the new area: the list of the old area is used, because the Facilities & Services server gave no answer on
  2026-12-30. Rerun `fetch_uiuc_floors.py`, then `enrich_buildings.py`, when it is back.
- **Speed**: the frame draws about a third more triangles than the live version. Timings on that day were spoilt by other programs using the
  graphics chip; best cases were alike. Measure again on an idle machine.
- LOOK entries with a flat paint ('silver', 'copper', 'metal') can't show windows: put 'panel' or 'smooth' behind glass. On bent walls use `box`, not `patch`.
- All `tools/check_*.mjs` must report 0 problems.

## Layout

| Path | What it does |
|---|---|
| `web-prototype/src/main.js` | Scene setup and all UI wiring: select, search, sun slider, measure, layers, look toggles, opening view (end of file) |
| `web-prototype/src/campus.js` | Buildings, ground and table from `campus.json`; `mesh.userData` holds name, height, category, kind, area |
| `web-prototype/src/roofs.js`, `facade.js`, `trees.js` | Measured roofs, painted wall/roof shader, lidar trees with levels of detail |
| `web-prototype/src/realistic.js` | Google 3D Tiles via Cesium ion (`createRealistic`), ground alignment, credits, loader |
| `web-prototype/src/look.js` | Post-processing chain: AO, lens (model view) or paint/ink (photo view), bloom, OutputPass, sharpen; `setMode('model' / 'photo' / 'points')` |
| `web-prototype/src/style.js` | Shaders: LensShader (tilt-shift, grade), PaintShader (Kuwahara brush R=2, seasonal recolor, color grade), InkShader, SharpenShader (luma-only, plus final green-saturation cap) |
| `web-prototype/src/assistant/`, `web-prototype/assistant/` | The assistant: page side, and what the relay shares |
| `web-prototype/src/index.html` | Panel UI; default checkbox states live here |
| `web-prototype/tools/bake_campus.py` | Turns Overture parquet files into `web-prototype/data/campus.json` |
| `web-prototype/data/campus.json` | Baked data: `buildings[]` with `n` name, `h` height (m), `c` category, `k` kind, `r` rings |

## Build and deploy

1. `cd web-prototype && npm run build` writes `dist/index.html` (one file, gitignored).
   - Reads `Cesium_Token` from the repo-root `.env` (gitignored). `NO_TOKEN=1 npm run build` builds without it.
   - The token is site-restricted to the GitHub Pages domain, so Realistic view only loads on the live site, not locally.
   - Never commit `.env` or `dist/` to `main`.
2. Deploy = push to `main`. `.github/workflows/deploy.yml` builds `web-prototype` and publishes `dist/` to GitHub Pages
   (it can also be run by hand from the Actions tab). There is no `gh-pages` branch any more.
   - The Cesium token comes from the repository secret `CESIUM_TOKEN`. If it's missing, the run fails instead of
     publishing a site without Realistic view. If the token in `.env` changes, update the secret too.

## Current defaults

- Opens in the tabletop model view; Realistic, Point cloud and Color by type off; Trees and AO on, the typical window pattern off
- Date June 21, time 3:00 PM, season Auto (Summer)
- On load the camera glides in over the Main Quad (skipped when the system asks for reduced motion). The lidar points
  and the Google tiles load once behind the opening screen (25 s at most), so switching styles is instant.

## Tabletop model look (2026-12-29)

Idea: a museum-quality miniature of campus on its planning table. It was prompted by the look of another campus project
("Late for Class", a skating game), but takes nothing from it: no characters, game UI, lettering, code or assets.
- Roofs: 971 of 1,072 from the lidar scan, 101 flat (now built from planes, see Look below). The first, draped version was checked against the raw scan on 156 buildings: the typical height
  difference is 0.07 m, after removing each building's constant offset.
- Trees (numbers of the old 1 km circle; see the newest work above): 4,939. The first version had 8,761, many of them fake: stray echoes (one "38 m tree" stood on the bare Main Quad),
  wall edges classified as vegetation, and trees felled since 2019. Now every tree must show in the 2023 and 2025 photos.
  The classifier is right on 89-90% of cells it never trained on, so a few real trees are lost and a few wrong ones remain.
- Windows: the user asked for no invented windows. Only `landmarks.js` buildings have them (Foellinger so far); add more
  there from photos. Don't trace them from the Google tiles, whose terms forbid it.
- Photo view: the Cesium key only works on the live site. Locally the button shows a message and stays in the model.
- Walls: 33 sourced (`tools/materials_lookup.csv`, OSM tags), the rest typical for the type and labelled so on the card.
- Low-pitched roofs (about 8 to 18 degrees) get one paint, otherwise flat and sloped paints alternate in patches.
- Speed: glow runs only at night, the lens skips sharp pixels, tree shadows are drawn only when the light or view changes,
  and the auto-resolution recognises a 30 fps battery cap instead of lowering the resolution for nothing.
- Not done: more hand-modelled landmarks, roof colours from the newer 2023 photo (0.3 m), more sourced wall materials, roofs of buildings finished after April 2019.

## Building floors and heights (done 2026-12-20)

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
  Google's terms forbid measuring from the 3D Tiles; a newer public lidar scan would close that gap.
- UIUC counts a "Ground" floor where OSM usually doesn't (Union: UIUC ground + 4, OSM 4); the card shows "ground + N".
- Siebel Center for Design: UIUC lists only First + 2 basements; a 2016 announcement said "two-story". UIUC kept.
- Krannert, Memorial Stadium: UIUC levels are named (Stage, Concourse...), so floors are estimated.

## Lidar point cloud view (added 2026-12-20)

Look > "Lidar point cloud (USGS scan, 2019)". It follows the ArcGIS Pro point cloud tutorial
(michaelminn.net/tutorials/arcgis-pro-point-clouds) in Python + three.js: USGS 3DEP LAZ source, all points colored by
elevation (the user asked for elevation only and no filters: the Show and Color-by dropdowns were removed), bare-earth
DEM from the ground points, and LAS dataset statistics (`data/lidar_statistics.csv`).
- Bake: `python tools/bake_pointcloud.py data/campus_points.bin.gz data/lidar_statistics.csv` (~3 min; downloads ~45M
  points into `tools/.cache/` on first run via `tools/lidar_ept.py`). 31.1M points in the circle, 2.4M kept (1.83 m voxels).
- The Realistic and point cloud views are mutually exclusive; both hide our own model and drop the table 12 m.
- Point file (x, y, z + DEM only) is served next to index.html, unzipped in the browser with DecompressionStream.

## UI layout (changed 2026-12-20)

- The left side panel is gone. Everything lives in one icon toolbar at the top right (`#lookbar` in index.html);
  each icon's name shows only on hover (CSS `::after` from `data-label`).
- Left group: Find a building, Shadow study, Measure, Layers. Find/Shadow/Layers open a popover under the bar
  (one at a time, Esc closes); Measure is a toggle and its result box appears while measuring.
- Right group: Realistic, Lidar point cloud | Color by type, Season (icon follows the season), Windows, AO.
  The checkboxes still exist (hidden inside the icon buttons), so all the old `$('id')` wiring is unchanged.
- Colors: Illinois navy #19284A and orange #ED681A (sampled from the Block I), as `--navy` / `--orange` in index.html.
- Point cloud: elevation colouring only (filters and other colour modes removed at the user's request); the table top turns dark navy so gaps don't show brown wood.

## Rendering optimizations from UIUC CS 418 (2026-12-20)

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
- The painted (paint/ink) filter now runs in the photo view only; it would smear the model's detail.

## Other notes

- The portfolio site (`Documents/Projects/Personal_Website`, repo `ShanmukhUpad/portfolio`) deploys on every push to `main`.
- Storybook tuning history: the old per-channel sharpen at 0.8 created neon green/cyan specks; it is now luma-only at 0.7 and
  the final green cap lives in SharpenShader (after OutputPass), because a cap before tone mapping got re-boosted.

## Building fronts from photos (done)
- 243 buildings have hand-written fronts: 64 in `web-prototype/src/housefacades.js` (fraternity and sorority houses, small campus buildings, apartments, shops), 55 in `web-prototype/src/foundfacades.js`, 30 in `web-prototype/src/morefacades.js` (engineering campus, Davenport, Krannert Center, halls, churches), 79 in `web-prototype/src/facades.js` (format explained at the top) and 15 apartment blocks in
  `src/towers.js`. Drawing tools are in `facadekit.js`. Foellinger is separate, in `landmarks.js`.
- Every front is drawn by eye from a photo. Sides without a photo stay plain, or carry `same:` when they copy the opposite side; the info card
  says so. Never invent windows. Google's 3D tiles may not be used to measure or trace buildings, so apartment fronts come from photos by
  architects, builders, owners and Wikipedia.
- Photo credits: `web-prototype/data/facade_photos.json`, shown on the info card.
- To add a building: write its entry, add its credit, run `node tools/check_facades.mjs [name]`, and if it has `chimneys:` run
  `python tools/bake_chimneys.py data/campus.json src/facades.js,src/foundfacades.js,src/housefacades.js,src/morefacades.js data/chimneys.json`.
- All fronts were viewed in the browser. Night, snow, colour by type, point cloud and clicking were tested again afterwards.
- `web-prototype/src/terrace.js` is Foellinger's stone terrace. Left out: the diamond lines in its paving, seen only in Street View.
- Best source for more: https://uihistories.library.illinois.edu/virtualtour/ (several photos per building, but none newer than about 2006).
- `web-prototype/src/foundfacades.js` (55 entries) holds fronts from photos on university, architects', builders' and owners' pages, plus open
  canopies for everything mapped as a roof and the sunken court of the old Undergraduate Library. Check the photo page's title before
  using a photo: search results mix buildings up (a photo found for the North Campus deck was really deck E15).
- Estimated from photos, not measured (newer than the 2019 scan): heights of Wymer, Siebel Center for Design, the Lu MEB wing, Legacy202 and E15.
  Assumed: which side the Medical Sciences windows face, corner posts of small canopies.
- Archives and Special Collections Facility (old Undergraduate Library) is shown as in the 2019 scan; it is being rebuilt until spring 2028.
- `node tools/show_walls.mjs "Name"` prints a building's walls (side, length, roof edge): use it to match a photo to a side.
- Siebel Center's copper drum (`copperDrum` in `morefacades.js`): curve, width and height from the scan, seams, stains and slots from photos. Its bump is
  cut out of the scanned roof with `trimRoof` in the building's entry; use the same for any roof part that gets its own model.
- Civil and Environmental Engineering was half built in the 2019 scan (`HALF_BUILT` in `enrich_buildings.py`): its height now comes from its floors.
- About 120 named buildings are still plain because no clear photo of a known side turned up. Larger ones: Engineering Sciences,
  Food Service, Advanced Computation, Lincoln/Allen dining, Art Annexes, Meat Science, Turner greenhouse. User's rule: real photos only, invent nothing.
- `enrich_buildings.py` once took old buildings with a low main roof for "built after the scan" and drew them too tall (Lincoln/Allen dining 24 m
  instead of 8 m). A known building year up to 2017 now keeps the measured height.

## Look (changed 2026-12-29)
- Aim: the soft, sunny, hazy feel of the "Late for Class" video, but realistic and without its idea or assets.
- The model view uses AgX tone mapping (`look.js`); photo and point views keep Neutral. Contrast and colour are put back in the lens grade (`style.js`).
- Tree outlines are ragged because the leaf shader drops pixels where a clump turns away from the eye (`trees.js`). No extra triangles.
- Haze starts near the subject and fades to `sky.userData.mist()`. Clouds are heaped 3D noise in `sky.js`.
- Light (`main.js`, `skylight.js`): strong warm sun, shade lit by a panorama of our own sky (also mirrored in the glass) plus a soft neutral fill. Opens at 6 PM.
  The old indoor "RoomEnvironment", strong fill and near haze made everything flat and toy-like; so did bricks drawn 4x too big. Don't bring them back.
- Roofs (`tools/roof_planes.py`): planes instead of a draped mesh. 969 of 971 scanned roofs; two tiny sheds keep the draped one. Nearly flat buildings drop
  small stray slopes (smeared steps, solar panels). If a roof looks wrong, compare it with the 2023 aerial photo and add its decks to `tools/roof_hints.json`.
- CIF: its mapped outline is the roof edge, so its walls stand 2.6 m inside it (an estimate from the photos).
- Speed at 1.7 million pixels on this laptop: 15 to 17.5 ms per frame, about 57 to 68 fps.

## Creek, Engineering Hall and search (2026-12-29)
- The ground is flat except along Boneyard Creek (`creek.js`): 975 m of open creek, up to 4.9 m deep, measured. OpenStreetMap's line also covers
  the piped stretches; those are no longer drawn. The table top under the model is at -5 m, so nothing may go deeper.
- Engineering Hall's mapped outline lies 1.9 m west and 1.3 m north of the scan; `porch.js` and `bake_creek.py` move the terrace with it (same numbers in both).
- Estimated on the terrace: number of balusters, plaques and steps. Left out: the white tent in the 2023 aerial photo, the small kiosks by the bridge.
- Search: short names that aren't plain initials are listed in `search.js` (`SHORT`). The ARC and 16 others lie just outside the 1 km circle.
- The photo and point switches are always off at the start, even if the browser remembers them.
