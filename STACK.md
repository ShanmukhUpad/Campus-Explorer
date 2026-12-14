# M0: Stack recommendation

Checked 13 Dec 2026 against current docs (sources at the bottom).

## The short version
| Piece | Pick | Why |
|---|---|---|
| Engine | **Unity 6.3 LTS** (latest 6000.3.x patch) | Supported until Dec 2027. Long-term-support versions are what plugins like Cesium are most tested on |
| Render pipeline | **URP** (Universal Render Pipeline) | The standard for Quest. Passthrough needs a transparent camera background, which URP handles well |
| XR stack | **Meta XR SDK**: Core SDK + Interaction SDK + MR Utility Kit | Best hands and table detection on Quest with the least code (details below) |
| 3D city | **Cesium for Unity** (1.27) | Officially supports Meta Quest (Android ARM64) |
| Build target | Android, IL2CPP, ARM64, Internet Access = Require | Cesium's stated Quest requirements. Forgetting Internet Access gives a black screen on device |

**About the Unity you already have:** your PC has Unity **6000.4.0f1** (Unity 6.4) with Android support. 6.4 was a short-lived
"update" release that's been replaced, so I'd install 6.3 LTS next to it in Unity Hub, with **Android Build Support
(OpenJDK + Android SDK & NDK)** ticked. 6.4 would probably work, but if something breaks you'd be on a version
nobody tests against anymore.

## The main decision: Meta XR SDK vs OpenXR + XR Interaction Toolkit

Both talk to the Quest through **OpenXR**, the industry standard API between apps and headsets. The difference is the
layer on top.

**Option A: Meta XR SDK (recommended)**
- **Building Blocks:** drag-and-drop pieces for camera rig, passthrough and hand tracking. The hello world needs almost no code.
- **Interaction SDK:** Meta's hand interaction library. Grabbing with one hand, two-hand move/rotate/scale and poke/pinch
  are built in and tuned for Quest hand tracking. That's M2, the core of the project.
- **MR Utility Kit (MRUK):** reads the room you scanned in the Quest's Space Setup, including surfaces labeled **TABLE**.
  For M1 we can ask "where is the desk?" instead of guessing from raw detected planes.
- **Cost:** it only runs on Meta headsets. Fine for this project, since it's Quest-only by design.

**Option B: Unity's OpenXR + AR Foundation + XR Interaction Toolkit (XRI)**
- Unity's cross-platform route (Quest, Android XR, others). The Unity docs recommend the "Unity OpenXR: Meta" package for Quest.
- Plane detection and passthrough work through AR Foundation, and XRI has grab interactions including two-handed.
- **Cost:** more assembly. Hand interactions take more tuning to feel good, and room labels are less direct.

**Why A:** the project is judged on whether hands feel better than a mouse, and Meta's Interaction SDK is the fastest way to
get there. Cross-platform isn't a goal. If you later want Android XR, the Cesium and GIS parts carry over unchanged. Only the
interaction layer would change.

## Does Cesium work with this setup? Yes, with three things to check
1. **Official support:** Cesium for Unity lists Meta Quest as a supported platform. A Quest 3 app (WorldLens) streams Google
   Photorealistic 3D Tiles through Cesium for Unity at over 70 FPS.
2. **Cesium doesn't care which XR SDK you use.** It just puts 3D tiles in the Unity scene, and the XR rig is a camera that looks at them.
3. **Things to check in the hello world:**
   - **Tiny scale.** We shrink the world with the Georeference **Scale** setting (for example, 0.0005 means 1 km becomes
     50 cm). Some Unreal users saw black tiles at low scale on Quest. That's Unreal, not Unity, but we test it first.
   - **Credits in the headset.** Cesium draws Google's required credits as a flat screen overlay, which may not appear in
     XR. If it doesn't, we add a small world-space credits label next to the model.
   - **Clipping to a circle (M1).** Unity has no built-in "tabletop mode" yet (Unreal does). The community approach is a
     `CesiumTileExcluder` script plus a simple clipping material. That's the one place we'll touch a shader. It's small, and
     I'll flag it if it grows.

## What "hands as input" means here
Quest 3 tracks your hands with its cameras and reports 26 joints per hand. The Interaction SDK turns those joints into
events like "pinch started" or "grabbed with two hands", and we hook those events up to the model. Controllers aren't needed.

## Sources
- Unity XR packages (Unity 6.7 docs; Oculus plug-in deprecated, Unity OpenXR: Meta recommended): https://docs.unity.com/en-us/engine/current/manual/xr/support/support-packages
- Unity version support (6.3 LTS until Dec 2027): https://lightning-studio.org/blog/unity-6-0-lts-end-of-support-upgrade-path/
- Cesium for Unity supported platforms (Quest, IL2CPP, ARM64, Internet Access): https://cesium.com/learn/cesium-unity/ref-doc/supported-platforms.html
- CesiumGeoreference scale property: https://cesium.com/learn/cesium-unity/ref-doc/classCesiumForUnity_1_1CesiumGeoreference.html
- Quest build black screen = Internet Access: https://community.cesium.com/t/build-on-quest3-cesium-is-not-working/37272
- Black tiles at low scale (Unreal): https://community.cesium.com/t/cesium-tile-sets-render-black-inside-meta-quest-headsets/30238
- Tabletop clipping in Unity (community): https://community.cesium.com/t/tabletop-version/43875 and https://community.cesium.com/t/realtime-clipping-of-tileset-for-map-table-visualization/42849
- WorldLens on Quest 3 with Cesium for Unity: https://cesium.com/blog/2026/01/06/worldlens-delivers-high-performance-vr-exploration/
- Meta Building Blocks: https://developers.meta.com/horizon/documentation/unity/unity-building-blocks-overview/
- Meta MR Utility Kit: https://developers.meta.com/horizon/documentation/unity/unity-mr-utility-kit-gs/
- Unity Quest 3 mixed reality guide: https://unity.com/blog/engine-platform/get-started-developing-for-quest-3-with-unity
