# Notes: Living DC and what to borrow for UIUC

Repo: https://github.com/asbadatala/living-dc (MIT, a port of Living Boston). Live demo: https://living-dc.fly.dev
Watched the 95 s README tour on 13 Dec 2026.

## What it is
A miniature Washington DC in the browser that moves with real, live data.
- **Look:** a clean, soft-shaded miniature. Cream buildings, green parks with lots of round trees, teal water,
  thin road lines, a few hand-picked landmark meshes (Monument, Pentagon, Capitol). Same family as the
  campuscrusher look, but calmer and more "architectural model".
- **Tour:** a scripted camera flight with a caption card per stop (White House, Monument, Pentagon, a real plane
  landing at DCA, a Metro train over the Potomac, boats, sunset to night, summer to winter).
- **Live layers:** planes (ADS-B), trains and buses, bikeshare, traffic, weather that drives the sky
  (clouds, rain, snow, wet roads), computed sun and moon, events pinned to buildings. Clicking a plane opens an
  info card.

## How it's built
- Web app: three.js renderer, Vite, TypeScript, a small Node server.
- **Baked once:** a "tile pack" made offline from OpenStreetMap, Overture buildings, DC's surveyed 3D buildings
  and USGS LiDAR. The city geometry never changes at runtime.
- **Live at runtime:** the server polls ~60 free feeds ("adapters") and pushes positions to the browser.
- Has a `npm run new-city` script and a `cities/<name>/city.json` (centre, bounds, tour stops).

## The one idea to steal
**A static miniature + live data moving on top of it.** That's what makes it feel alive, and it fits our
M3 "real GIS data layers" milestone directly.

## UIUC equivalents (all checked or easy to check)
| Living DC layer | UIUC version | Key? |
|---|---|---|
| Metrorail / Metrobus | **CUMTD buses** (developer.cumtd.com, vehicles + routes + shapes) | Free key, 1,000 req/hour. API v3 docs at mtd.dev; v2.2 retires 5 Apr 2027, so use v3 |
| Planes at DCA | Planes near **Willard Airport (CMI)** via adsb.lol | No key (ODbL) |
| Weather drives the sky | Open-Meteo at the Main Quad | No key |
| Computed sun/moon | Sun position, which is exactly our **M4 shadow study** | None |
| Events pinned to venues | Illini events at State Farm Center, Krannert, Memorial Stadium | Check feeds |
| Building permits | Campus construction zones (UIUC Facilities / ArcGIS layer) | Check |
| Scripted tour | A 30 s tour of the Quad, Altgeld, Grainger, Union. Doubles as the M5 video, and stays inside Google's 30 s video rule | None |

## Stack note
Living DC is three.js on the web, not Unity. Quest Browser supports WebXR passthrough (`immersive-ar`),
plane detection and anchors (Meta docs), so a three.js app *could* run as tabletop AR on the Quest too.
We're staying with Unity + Cesium as planned, but this is a real alternative and also a path to the
"recruiters can open it in a browser" demo in M5.
