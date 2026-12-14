# M0 hello world: the Main Quad on your desk

**Goal:** put on the Quest, see your real room (passthrough), see your own hands, and see a small 3D model of the
Main Quad floating about 60 cm in front of you. There's no interaction yet. That's M1 and M2.

There's no code in this step. Everything is done with editor settings, so you'll understand every part.
Steps marked **(verify)** are ones where menu names may differ slightly in your version. Tell me what you see if they don't match.

---

## 0. One-time setup (accounts and headset)
1. **Meta developer account:** sign up at the Meta Horizon developer site and create an "organization" (free). This is required
   to turn on Developer Mode.
2. In the **Meta Horizon phone app**: Devices > your Quest > Developer Mode > On. Restart the headset.
3. Connect the Quest to your PC with a USB-C cable and accept "Allow USB debugging" inside the headset.
4. In the headset, run **Space Setup** (Settings > Physical Space) and mark your desk as a **Table**. We'll use this in M1.
5. **Cesium ion** account (free Community plan). See ACCOUNTS.md.

## 1. Create the project
1. Unity Hub > Installs: add **Unity 6.3 LTS** with **Android Build Support** (with OpenJDK, Android SDK & NDK).
2. New project > **Universal 3D** (URP) template, name it `CampusTable`, location
   `C:\Users\shanm\Documents\Projects\Campus-XR-Planning-Table`.
3. File > Build Profiles (Build Settings in older versions) > **Android** > Switch Platform.

## 2. Add the packages
1. **Meta XR SDK:** from the Unity Asset Store, add **Meta XR All-in-One SDK** (or just Core SDK, Interaction SDK and
   MR Utility Kit) and import it with Package Manager > My Assets. **(verify)**
2. **Cesium for Unity:** Edit > Project Settings > Package Manager > add a scoped registry
   (Name `Cesium`, URL `https://unity.pkg.cesium.com`, Scope `com.cesium.unity`). Then Package Manager > My Registries > Cesium for Unity > Install. (from the official Cesium quickstart)
3. Restart Unity if it asks.

**What these do:** the Meta SDK knows how to talk to the headset (cameras, hands, passthrough). Cesium knows how to download
map tiles and turn them into Unity meshes.

## 3. Fix the Quest settings automatically
1. Meta > Tools > **Project Setup Tool** > Android tab > **Fix All**, then **Apply All**. This sets OpenXR, Vulkan,
   ARM64, IL2CPP and the other headset settings.
2. Edit > Project Settings > Player > Android > Other Settings: check that **Internet Access = Require**.
   **Without this, Cesium shows a black screen on the headset.**

## 4. Passthrough and hands (Building Blocks)
1. Delete the default Main Camera from the scene.
2. Meta > Tools > **Building Blocks**. Add **Camera Rig**, then **Passthrough**, then **Hand Tracking**.
   - **Camera Rig** is your head and hands in the scene. It moves the virtual camera when your head moves.
   - **Passthrough** shows the real room through the Quest's cameras behind everything you render.
   - **Hand Tracking** draws your tracked hands.
3. Sanity check: Build and Run (step 7) now. You should see your room and your hands. If yes, the XR half works.

## 5. Add the campus
1. Window > Cesium. Click **Connect to Cesium ion** and log in, then click **Token** > create a project default token.
2. Quick Add > **Cesium OSM Buildings**. This creates a `CesiumGeoreference` with a buildings tileset inside it.
   (Start with OSM Buildings. It's lighter and has no Google billing or credits rules. We'll try Google's
   photorealistic tiles right after.)
3. Select **CesiumGeoreference** and set:
   - Latitude `40.1074`, Longitude `-88.2272` (the Main Quad)
   - Height `190` (meters above the ellipsoid, roughly ground level in Champaign. We'll fine-tune this.)
   - **Scale** `0.0005` (1 m of campus = 0.5 mm, so 1 km of campus = 50 cm on your desk)
4. Move the CesiumGeoreference GameObject to position **(0, 1.0, 0.6)**. That's about 1 m up and 60 cm in front of where
   you start, which is roughly desk height if the rig tracks from the floor.
5. If you add Google Photorealistic 3D Tiles later: on that tileset, turn on **Show Credits On Screen**.

**What this does:** the Georeference says "the point 40.1074, -88.2272 on Earth is at the center of this GameObject",
and Scale shrinks the whole Earth around that point. The tileset streams only the tiles your camera can see,
at a detail level that fits how big they look.

## 6. Make passthrough show through
URP projects sometimes render a solid background that hides passthrough:
- On the camera rig's center eye camera, set **Background Type** to Solid Color with alpha **0** (transparent black). **(verify)**
- If the room still isn't visible, turn off **HDR** and **Post Processing** in the URP asset used for Android.

## 7. Build and run
1. Quest connected by USB. File > Build Profiles > Android > Run Device = your Quest > **Build And Run**.
2. Put on the headset. The app starts by itself.

## Done when
- [ ] You see your real room
- [ ] You see your hands
- [ ] A small campus floats in front of you, and you can lean in and walk around it
- [ ] It doesn't flicker or go black

## Things to report back
- Did the model appear, or was it black or invisible? (Black usually means Internet Access is off, or the scale problem.)
- Roughly how fast did tiles load on your Wi-Fi?
- With Google tiles: are the credits visible in the headset?

## Interview lines (M0)
"I picked Unity with Meta's XR SDK because the project lives or dies on hand interaction, and Meta's Interaction SDK gives
tuned two-hand manipulation and room understanding out of the box. Instead of modeling the campus, I stream it with
Cesium's 3D Tiles: a Georeference pins the Main Quad's coordinates to a point on my desk and scales the planet down by
2,000 times, and tiles stream in at the detail level the headset can see."
