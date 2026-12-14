# Campus XR Planning Table

A tabletop **mixed reality (AR)** model of the UIUC campus for Meta Quest 3. Passthrough stays on, so the
miniature campus sits on your real desk and you work with it using your hands. It is not a VR app: there is
no virtual room around you.

- **3D data:** streamed with Cesium for Unity (Google Photorealistic 3D Tiles and/or Cesium OSM Buildings),
  so nothing is modeled by hand.
- **Input:** hand tracking. Pinch to select, two hands to move, rotate and scale.
- **Purpose:** a planning table. Toggle ArcGIS data layers, measure, place a proposed building, study shadows.

## Status
M0 (setup and feasibility): [ACCOUNTS.md](ACCOUNTS.md) lists accounts and limits, [STACK.md](STACK.md) explains the tech choices, and [HELLO_WORLD.md](HELLO_WORLD.md) is the first build.

## Milestones
- M0 Setup, accounts, hello world (passthrough + hands + Main Quad tileset)
- M1 Tabletop placement on a detected desk, clipped and scaled
- M2 Hand interactions (grab, select, info panel, hand menu)
- M3 ArcGIS data layers
- M4 Planning tools (measure, proposed building, shadow study)
- M5 User test and portfolio

## Keys
API keys are never committed. You enter them yourself in the Unity editor (Cesium panel) or a local,
git-ignored config file.
