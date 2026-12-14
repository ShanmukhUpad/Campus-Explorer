# Accounts, keys and free-tier limits

Checked 12 Dec 2026 against official pages (links at the bottom). Prices and limits change, so recheck
before you rely on a number. Items marked **(unverified)** are ones I could not confirm on an official page.

You create every account and enter every key yourself. Never commit keys to git.

---

## Summary

| Account | Needed for | Needed in M0? | Card needed? | Free amount that matters |
|---|---|---|---|---|
| **Cesium ion** | Streaming 3D tiles into Unity, OSM Buildings, terrain, and (easiest route) Google 3D tiles | **Yes** | No for the free Community plan **(page doesn't say, but sign-up is just an account)** | 15 GB streaming/month, 10 GB storage, 1,000 Google root tiles/month |
| **Google Maps Platform** (Map Tiles API) | Only if you load Google 3D tiles with your *own* Google key instead of through ion | **No** (optional) | **Yes**, a billing account | 1,000 root tileset requests/month free |
| **Meta Horizon developer account** | Developer Mode on the Quest, so you can install your own builds | **Yes** | No | Free |
| **ArcGIS Location Platform** | Hosting your own GIS layers, basemaps, geocoding (M3) | No, M3 | No for free tier | 250 MB feature storage, 2M basemap tiles, 125 MB query bandwidth |

**Recommendation:** for M0 you only need a **Cesium ion Community account**. Load Google tiles through ion's
"Google Photorealistic 3D Tiles" asset, which needs no Google account or credit card. Add Google and ArcGIS
accounts later only if you hit a limit or need them.

---

## 1. Cesium ion (needed now)

**What it is:** Cesium's cloud service. It hosts and streams 3D map data (3D Tiles) to the Cesium for Unity
plugin. Think of it as the "server" your headset app pulls the campus from.

**Free plan (Community):**
- 10 GB storage, 15 GB streaming per month.
- 1,000 Google Photorealistic 3D Tiles "root tiles" per month (see "What is a root tile?" below).
- Licensed for **personal and non-commercial use**. A student portfolio project fits; selling the app would not.
- Paid plans start at $149/month (Commercial, individual). You should not need one.

**Sign-up steps:**
1. Create a free account at ion.cesium.com.
2. In Unity, open the Cesium panel, click **Connect to Cesium ion**, and allow access in the browser.
3. Click **Token** and create a project default access token. The plugin stores it in the project.
4. Use **Quick Add** to add "Google Photorealistic 3D Tiles" or "Cesium OSM Buildings".

**What is a root tile?** When the app starts streaming Google tiles, it first asks for the tileset's "root"
(the entry file). Google bills that one request, and it opens a session that covers up to about 3 hours of
tile streaming. So 1,000 root tiles/month means roughly 1,000 app launches or reloads per month, not 1,000
tiles. Avoid scripts that reload the tileset in a loop during testing.

---

## 2. Google Maps Platform, Map Tiles API (optional)

**When you'd need it:** only if you want to point Cesium at Google's tiles directly with your own key (for
example if you exceed ion's 1,000 root tiles). Through ion, you don't need this account.

**Limits and pricing:**
- Photorealistic 3D Tiles is an **Enterprise** SKU. Since March 2025 Google gives **1,000 free calls per
  Enterprise SKU per month** (this replaced the old $200 monthly credit).
- Only **root tileset requests** are billed. The tiles the renderer then loads are free.
- Hard quota: 10,000 root tileset requests per day per project; renderer rate limit 12,000 queries/minute.
- Paid rate after the free 1,000: about **$6 per 1,000 root requests** **(unverified: from a Cesium forum post,
  Google's price list blocked automated reading)**.
- A **billing account with a card is required** to enable the Map Tiles API. Google's no-card "Maps Demo Key"
  does **not** list the Map Tiles API, so it won't work here.

**Sign-up steps (only if needed):**
1. Google Cloud Console, create a project, attach a billing account.
2. Enable **Map Tiles API**.
3. Create an API key and **restrict it** to Map Tiles API only.
4. Set a budget alert (for example $1) so a bug can't run up a bill.

---

## 3. Google's attribution and usage terms for 3D tiles

These apply whether you use the tiles through ion or with your own key.

**Attribution (must show):**
- The **Google Maps logo** (or the text "Google Maps" where space is tight). Don't stretch or alter it.
- All **data attributions** for the visible tiles, combined into one line (they come from each tile's
  copyright field). Nothing may cover the logo or the attribution.
- In Cesium for Unity: turn on **Show Credits On Screen** on the tileset component.
- **XR caveat (my inference, not from Google):** "on screen" credits are drawn as a screen overlay, which may
  not show correctly in a headset. Plan to check this in M0 and, if needed, show the credits on a small
  world-space panel next to the model.

**Not allowed:**
- Caching, pre-fetching or storing the tiles beyond what the cache headers allow, and **offline use**.
- Using the tiles for image analysis, object detection, or extracting geodata. So you can't trace buildings
  from Google's mesh into your own data.
- Adding 3D objects that were traced or derived from Google's tiles. Your own proposed-building boxes are fine.
- In a mixed scene (Google tiles + OSM buildings + ArcGIS layers), you must make clear which parts are
  Google's, and keep other data attributions visually separate from Google's.

**Videos (matters for M5):** promotional videos must be **30 seconds or less** and labeled "for promotional
purposes only". Your planned 60 to 90 second headset capture would break this if it shows Google tiles the
whole time. Options: keep the Google part under 30 s, or record the long video with **Cesium OSM Buildings**
instead.

---

## 4. ArcGIS Location Platform (needed in M3)

**What it is:** Esri's developer account for hosting GIS layers and using its services (basemaps, geocoding,
routing) with an API key. You'd use it to publish your own campus layers if public ones aren't enough.

**Free tier (per billing cycle, monthly):**
- Feature storage: 250 MB. Tiles/files/attachments storage: 250 MB.
- Feature queries: 125 MB bandwidth. Feature edits: 125 MB.
- Basemap tiles: 2,000,000. Basemap sessions: 1,000.
- Geocodes (not stored): 20,000. Routes: 20,000. Elevation: 50,000 points.
- Vector and map tile bandwidth: 25 GB each.

**Card:** not required for the free tier. A card is only needed to turn on pay-as-you-go. Without it, when
you exceed the free tier, bandwidth-type services stop until the next billing cycle, and over-storage
disables hosted data until you shrink it. So you can't be charged by accident.

**Sign-up steps:**
1. Create an ArcGIS Location Platform account (free) at location.arcgis.com.
2. Create a developer credential (API key) and give it only the privileges you need.

**Note:** reading **public** ArcGIS Online layers (for example a city's published bus routes) usually needs no
key at all. Your own account is for publishing layers. As a UIUC student you may also have an ArcGIS Online
organizational login through the university **(unverified, worth checking with UIUC GIS / library)**, which
is a different account type from Location Platform.

---

## Sources
- Cesium ion pricing: https://cesium.com/platform/cesium-ion/pricing/
- Cesium for Unity, Photorealistic 3D Tiles tutorial: https://cesium.com/learn/unity/unity-photorealistic-3d-tiles
- Cesium content usage and attribution guide: https://cesium.com/learn/ion/content-usage-and-attribution-guide/
- Google Map Tiles API usage and billing: https://developers.google.com/maps/documentation/tile/usage-and-billing
- Google pricing categories (Essentials/Pro/Enterprise caps): https://developers.google.com/maps/billing-and-pricing/pricing-categories
- Google free-usage change (March 2025): https://mapsplatform.google.com/resources/blog/build-more-for-free-and-access-more-discounts-online-with-google-maps-platform-updates/
- Google Maps Demo Key: https://developers.google.com/maps/demo-key
- Google Map Tiles API policies (attribution, prohibited uses, video): https://developers.google.com/maps/documentation/tile/policies
- Price estimate $6/1,000 (forum, unverified): https://community.cesium.com/t/google-3d-tiles-cost/27625
- ArcGIS Location Platform pricing: https://location.arcgis.com/pricing/
- ArcGIS Location Platform billing help: https://location.arcgis.com/help/billing/
