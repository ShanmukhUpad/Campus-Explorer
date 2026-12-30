// The painted-model look of the buildings, drawn by the GPU instead of with textures, so it stays sharp at any zoom.
//
// Shapes, heights and roof colours are measured (lidar and aerial photo). Wall materials are published for some
// buildings and typical for their type otherwise. The WINDOW PATTERN (off unless switched on) is only typical: evenly
// spaced per wall and sized by building type, not each building's real windows. Without it, walls show a thin line per
// real floor. Hand-modelled buildings (landmarks.js) bring their own real windows as separate glass faces.
//
// Per vertex the shader gets:
//   aBuild = (local wall height, kind, storey height or 0 if unknown, material)   kind: 0 house, 1 larger building, 2 no windows
//   aWall  = (meters along the wall, wall length, random seed per building)
//   aPane  = a row of real windows on a flat strip (facadekit.js): (position along the row counted in windows, meters above
//            the sill, packed sizes, packed style); all 0 elsewhere
// Every pattern fades to its average tone when it gets smaller than a few pixels, so nothing shimmers far away.
//
// Close up (from about 60 m) the flat windows get depth without extra triangles: the shader follows the line of sight into the
// opening and draws the side of the hole, or the glass some 13 cm behind the wall, wherever that line ends up. How deep a
// window sits, blinds, dim rooms and the row of trees and houses mirrored in the glass are typical, not measured.
// aPane's style code + 65536 means the opening is really cut into the wall: then none of that depth is faked.

export const MAT = { brick: 0, terra: 0, russet: 0, buff: 1, orange: 2, limestone: 3, sandstone: 4, concrete: 5, wood: 6, stucco: 7, whitepanel: 5, greypanel: 5, navypanel: 5, bronzepanel: 7, taupe: 7, glass: 8, lamp: 9, flat: 20, sloped: 21 };

const VARYINGS = /* glsl */`
  varying vec3 vPosM; varying vec4 vBuild; varying vec3 vWallM; varying float vUp;
  varying vec2 vPane; flat varying vec2 vPaneCode;`;

const HELPERS = /* glsl */`
  uniform float uNight, uWindows, uSnow, uPaint;
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  // Soft noise. Its random numbers come from whole-number maths: with fractions, rounding can give neighbouring cells different values
  // for the corner they share, which shows as straight seams in mirroring glass.
  float vnoise(vec2 p) {
    const uvec2 K = uvec2(1597334673u, 3812015801u);
    vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
    uvec2 a = uvec2(ivec2(i)) * K, b = a + K;
    vec4 v = vec4((uvec4(a.x ^ a.y, b.x ^ a.y, a.x ^ b.y, b.x ^ b.y) * K.x) >> 8u) * (1.0 / 16777216.0);
    return mix(mix(v.x, v.y, f.x), mix(v.z, v.w, f.x), f.y);
  }
  // Soft-edged "inside [a, b]" with antialiasing width w.
  float box1(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }
  // Distance to the edge of a window opening w wide and h high (negative inside). top: 0 flat, 1 round, 2 slightly curved, 3 pointed.
  float opening(float x, float v, float w, float h, float top) {
    float a = abs(x), r = w * 0.5, side = max(a - r, -v);
    if (top < 0.5) return max(side, v - h);
    if (top < 1.5 && abs(h - w) < 0.03) return length(vec2(x, v - r)) - r;   // as high as wide: a full circle
    if (top < 1.5) return v > h - r ? length(vec2(x, v - h + r)) - r : side;
    if (top < 2.5) { float k = 0.15 * w, R = (r * r + k * k) / (2.0 * k); return max(side, length(vec2(x, v - h + R)) - R); }
    float s = h - 0.866 * w; return v > s ? length(vec2(a + r, v - s)) - w : side;
  }
  const vec3 FRAMES[8] = vec3[8](vec3(0.78, 0.76, 0.70), vec3(0.56, 0.51, 0.41), vec3(0.035, 0.032, 0.03), vec3(0.055, 0.10, 0.075),
    vec3(0.27, 0.12, 0.05), vec3(0.50, 0.38, 0.24), vec3(0.32, 0.34, 0.35), vec3(0.22, 0.03, 0.025));`;

const PAINT = /* glsl */`
  float winMask = 0.0, winLit = 0.0, wash = 0.0, sunIn = 1.0, street = 0.0; // sunIn: how much direct sun gets into the opening; street: how clearly glass shows what stands across the road
  vec3 bend = vec3(0.0);                                                                   // added to the direction the surface faces
  {
    float mat = floor(vBuild.w + 0.5), kind = floor(vBuild.y + 0.5), y = vPosM.y, u = vWallM.x, len = vWallM.y, seed = vWallM.z;
    // Slopes are taken here, outside the branches: Direct3D would otherwise run every branch for every pixel.
    vec3 px = dFdx(vPosM), py = dFdy(vPosM); vec2 du = vec2(dFdx(u), dFdy(u));
    float sx = length(du), sy = length(vec2(px.y, py.y)), mpp = max(sx, sy);             // meters per pixel on this wall: along it, up it, the larger one
    vec3 N = normalize(vNormal), E = normalize(vViewPosition), U = viewMatrix[1].xyz, T = cross(U, N); // out of the wall, to the eye, up, and to the right (all as the camera sees them)
    vec3 trim = vec3(0.72, 0.66, 0.54);                                                 // limestone trim (linear light)
    if (mat > 7.5 && mat < 9.5) {
      // ---- Real glass and lamp globes of hand-modelled buildings ----
      winMask = 1.0; winLit = mat > 8.5 ? 1.5 : 0.55 + 0.45 * vnoise(vec2(u, y) * 0.9 + seed);
      if (mat < 8.5) {
        diffuseColor.rgb *= 0.8 + 0.6 * smoothstep(0.0, 11.0, y);
        street = (1.0 - smoothstep(0.035, 0.085, mpp * max(dot(N, E), 0.35))) * (1.0 - smoothstep(0.3, 0.7, abs(N.y)));
        if (street > 0.0 && abs(dot(N, U)) < 0.5) { vec2 s = vec2(u, y) * vec2(0.9, 0.7) + seed * 40.0; float k = vnoise(s); bend = street * 0.03 * (T * (k - vnoise(s + vec2(0.5, 0.0))) + U * (k - vnoise(s + vec2(0.0, 0.5)))); }
      }
    } else if (mat < 10.0) {
      // ---- Walls ----
      float fine = (1.0 - smoothstep(0.06, 0.2, mpp)) * uPaint, relief = (1.0 - smoothstep(0.003, 0.009, mpp)) * uPaint, hand = 1.0;
      vec3 plain = diffuseColor.rgb;                                                       // the wall without bricks, for the sides of the windows
      vec2 tilt = vec2(0.0); float lean = relief;                                          // small unevenness: which way the surface leans, right and up, and how much of it to show
      if (mat < 2.5) {                                                                     // bricks, life size: 20.3 x 6.8 cm with 1 cm of mortar
        float rows = (1.0 - smoothstep(0.012, 0.026, sy)) * uPaint, each = rows * (1.0 - smoothstep(0.035, 0.08, sx));
        if (rows > 0.0) {
          vec2 b = vec2(u / 0.203, y / 0.0677); float row = floor(b.y); b.x += 0.5 * mod(row, 2.0);
          vec2 f = fract(b), m = min(f, 1.0 - f) * vec2(0.203, 0.0677), a = 0.7 * vec2(sx, sy);   // m: meters to the edge of this brick's cell
          vec2 j = (1.0 - smoothstep(0.005 - a, 0.005 + a, m)) * min(vec2(1.0), 0.007 / a);
          float joint = max(j.y * rows, j.x * each), tone = h21(vec2(floor(b.x), row) + seed), burnt = fract(tone * 57.3);
          vec3 mortar = plain * 0.55 + 0.13, gap = 0.19 * rows * (mortar - plain);                // the bricks make up for the paler joints, so the wall keeps its colour
          vec3 clay = plain * (1.0 + each * (0.22 * (tone - 0.47) - 0.15 * step(0.93, burnt))) - gap;
          clay.r *= 1.0 + each * 0.08 * (burnt - 0.5);
          diffuseColor.rgb = mix(clay, mortar, joint);
          if (relief > 0.0) {                                                                    // rounded edges, and no two bricks set quite alike
            vec2 edge = smoothstep(vec2(0.001), vec2(0.005), m) * (1.0 - smoothstep(vec2(0.006), vec2(0.013), m));
            tilt = sign(f - 0.5) * edge * 0.55 + (1.0 - joint) * 0.09 * (vec2(tone, burnt) - 0.5);
          }
        }
        diffuseColor.rgb *= 1.0 + uPaint * 0.16 * (1.0 - smoothstep(0.1, 0.5, mpp)) * (mpp < 0.5 ? vnoise(vec2(u * 0.9, y * 3.3) + seed * 7.0) - 0.5 : 0.0); // batches of brick
        float mottle = smoothstep(0.010, 0.024, mpp) * (1.0 - smoothstep(0.05, 0.12, mpp)) * uPaint;   // where single bricks are too small to draw, their mixed tones still show
        if (mottle > 0.0) diffuseColor.rgb *= 1.0 + mottle * 0.26 * (vnoise(vec2(u * 2.4, y * 7.4) + seed * 11.0) - 0.5);
      } else if (mat < 4.5) {                                                              // bigger stone blocks
        if (fine > 0.0) {
          vec2 b = vec2(u / 0.95, y / 0.42); float row = floor(b.y); b.x += 0.5 * mod(row, 2.0);
          vec2 f = fract(b); float tone = h21(vec2(floor(b.x), row) + seed);
          float joint = max(1.0 - box1(f.y, 0.08, 0.95, mpp / 0.42), 1.0 - box1(f.x, 0.03, 0.97, mpp / 0.95));
          diffuseColor.rgb *= 1.0 + fine * (tone - 0.5) * 0.20;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.72, joint * fine * 0.55);
          float carve = 1.0 - smoothstep(0.004, 0.022, mpp);
          if (carve > 0.0) {
            vec2 m = min(f, 1.0 - f) * vec2(0.95, 0.42), q = vec2(u, y) * vec2(8.0, 11.0) + tone * 40.0;
            float rough = mat > 3.5 ? 0.7 : 0.10, k = vnoise(q);                                  // sandstone is left rough from the quarry, limestone is sawn smooth
            lean = carve * uPaint; tilt = sign(f - 0.5) * (1.0 - smoothstep(vec2(0.010), vec2(0.045), m)) * 0.35 + rough * vec2(k - vnoise(q + vec2(0.35, 0.0)), k - vnoise(q + vec2(0.0, 0.35)));
          }
        }
      } else if (mat > 5.5 && mat < 6.5) {                                               // clapboard: boards show 11 cm; from further off only every third line
        float third = smoothstep(0.72, 1.0, fract(y / 0.34)), board = fract(y / 0.1133), near = 1.0 - smoothstep(0.012, 0.035, sy);
        diffuseColor.rgb *= 1.0 - fine * mix(0.22 * third, 0.42 * smoothstep(0.86, 0.99, board) + 0.05 * (1.0 - board), near);
        tilt.y = -0.12 * near;                                                              // each board leans out at its foot
      } else if (mat > 4.5 && mat < 5.5) {                                               // concrete panels
        float j = max(1.0 - box1(fract(y / 3.2), 0.015, 0.985, mpp / 3.2), 1.0 - box1(fract(u / 4.0), 0.012, 0.988, mpp / 4.0));
        diffuseColor.rgb *= 1.0 - 0.22 * j * uPaint * (1.0 - smoothstep(0.2, 0.7, mpp));
      }
      if (relief > 0.0) {                                                                  // the grain of the material, for the last few meters
        float g = vnoise(vec2(u, y) * 85.0), c = vnoise(vec2(u, y) * 19.0 + 7.0), amount = mat < 4.5 ? 0.16 : mat < 5.5 ? 0.12 : 0.06;
        diffuseColor.rgb *= 1.0 + relief * amount * ((g - 0.5) * (1.0 - smoothstep(0.002, 0.005, mpp)) + c - 0.5);
      }
      if (lean > 0.0) {
        vec3 right = T * mat3(viewMatrix);
        bend = lean * (T * tilt.x * sign(dot(px, right) * du.x + dot(py, right) * du.y) + U * tilt.y); // some walls count their meters from right to left
      }
      // Hand-painted unevenness: broad, soft brush variation.
      hand *= 1.0 + uPaint * 0.20 * (vnoise(vec2(u * 0.13, y * 0.22) + seed * 17.0) - 0.5);
      hand *= 1.0 - uPaint * (mat < 2.5 ? 0.12 : 0.06) * smoothstep(0.45, 0.95, vnoise(vec2(u * 0.75, y * 0.09) + seed * 5.0)); // rain streaks
      diffuseColor.rgb *= hand;
      if (kind < 1.5) {
        float top = vBuild.x, floorH = abs(vBuild.z), storey = floorH < 0.5 ? 3.5 : floorH, mid = 1.0 - smoothstep(0.35, 1.1, mpp);
        // Stone base and cornice.
        float band = uPaint * (mat < 2.5 ? 1.0 : 0.45) * (kind < 0.5 ? 0.0 : 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, trim * 0.82, band * 0.85 * (1.0 - smoothstep(0.9 - mpp, 0.9 + mpp, y)));
        diffuseColor.rgb = mix(diffuseColor.rgb, trim, band * 0.9 * smoothstep(top - 0.6 - mpp, top - 0.6 + mpp, y) * (1.0 - smoothstep(top + 0.5, top + 0.5 + mpp, y))); // not the gable above it
        diffuseColor.rgb *= 1.0 - 0.35 * band * box1(y, top - 0.95, top - 0.6, mpp + 0.05);   // shadow under the cornice
        bend *= 1.0 - band * max(step(y, 0.9), step(top - 0.6, y) * step(y, top + 0.5));      // both are smooth stone
        if (uWindows < 0.5 && floorH > 0.5) {                                             // a thin line at every real floor
          float fl = y / storey, at = abs(fract(fl + 0.5) - 0.5) * storey;
          diffuseColor.rgb *= 1.0 - 0.26 * uPaint * (1.0 - smoothstep(0.07, 0.07 + mpp * 1.2 + 0.02, at)) * step(0.5, fl) * step(y, top - 1.2) * (1.0 - smoothstep(0.25, 0.9, mpp));
        }
        if (uWindows > 0.5) {
          bool house = kind < 0.5, tower = top > 28.0;
          float spacing = house ? 3.7 : tower ? 2.9 : 3.3, w = house ? 0.95 : tower ? 1.85 : 1.5;
          float sill = house ? 0.85 : 0.95, wh = min(storey - sill - 0.45, house ? 1.5 : 2.2);
          float n = floor((len - 0.9) / spacing), uu = (u - (len - n * spacing) * 0.5) / spacing;
          float fl = floor(y / storey), x = (fract(uu) - 0.5) * spacing, v = y - fl * storey - sill;
          float on = step(1.0, n) * step(0.0, uu) * step(uu, n) * step((fl + 1.0) * storey, top + 0.1 - (house ? 0.0 : 0.5)) * step(0.0, fl);
          float aa = mpp * 0.7;
          float frame = box1(x, -w * 0.5 - 0.16, w * 0.5 + 0.16, aa) * box1(v, -0.16, wh + 0.2, aa);
          float glass = box1(x, -w * 0.5, w * 0.5, aa) * box1(v, 0.0, wh, aa);
          float bar = max(box1(x, -0.045, 0.045, aa), box1(v, wh * 0.52 - 0.04, wh * 0.52 + 0.05, aa)) * (1.0 - smoothstep(0.05, 0.16, mpp));
          float ledge = box1(x, -w * 0.5 - 0.3, w * 0.5 + 0.3, aa) * box1(v, -0.36, -0.14, aa);
          diffuseColor.rgb = mix(diffuseColor.rgb, trim * 1.12, max(frame, ledge) * on * mid * 0.9); bend *= 1.0 - max(frame, ledge) * on * mid;
          diffuseColor.rgb *= 1.0 - 0.45 * on * mid * box1(x, -w * 0.5 - 0.3, w * 0.5 + 0.3, aa) * box1(v, -0.62, -0.36, aa + 0.08); // ledge shadow
          float avg = w * wh / (spacing * storey);
          winMask = on * mix(avg * 0.85, glass * (1.0 - bar), mid);
          float pane = h21(vec2(floor(uu), fl) + seed * 31.0);
          vec3 g = mix(vec3(0.045, 0.065, 0.09), vec3(0.16, 0.22, 0.29), clamp(v / wh, 0.0, 1.0) * 0.7 + pane * 0.3);
          g *= 1.0 - 0.55 * smoothstep(wh - 0.4, wh - 0.1, v) * mid;                      // the window sits back in the wall
          diffuseColor.rgb = mix(diffuseColor.rgb, g, winMask * 0.94);
          winLit = step(pane, 0.36);
        }
      }
      float foot = mix(1.0, 0.80 + 0.20 * smoothstep(0.0, 5.0, y), uPaint);               // grounded: a little darker at the foot
      diffuseColor.rgb *= foot;
      // Evening: soft light at the foot of the walls. On walls seen edge-on, a pixel's height can come out far below ground
      // (antialiasing extrapolates it), and without max() the glow explodes there into flashing lights.
      wash = exp(-max(y, 0.0) / 4.5);
      if (vPaneCode.x > 0.5) {
        // ---- A row of real windows (facadekit.js) ----
        float sz = floor(vPaneCode.x + 0.5), st = floor(vPaneCode.y + 0.5), deep = step(65535.5, st); // deep: the opening is really cut into the wall
        st = mod(st, 65536.0);
        float w = mod(sz, 256.0) / 20.0, h = mod(floor(sz / 256.0), 256.0) / 20.0, pitch = floor(sz / 65536.0) / 20.0;
        float lx = mod(st, 8.0), ly = mod(floor(st / 8.0), 8.0), top = mod(floor(st / 64.0), 4.0), tr = mod(floor(st / 2048.0), 8.0), gl = floor(st / 16384.0);
        vec3 fr = FRAMES[int(mod(floor(st / 256.0), 8.0))];
        float id = floor(vPane.x), x = (vPane.x - id - 0.5) * pitch, v = vPane.y, aa = mpp * 0.7;
        float d = opening(x, v, w, h, top), pane = h21(vec2(id, floor((y - v) * 10.0 + 0.25)) + seed * 31.0);
        float near = 1.0 - smoothstep(0.35, 1.0, mpp / min(w, h)), half_ = w * 0.5;
        float facing = max(dot(N, E), 0.12), close = 1.0 - smoothstep(0.035, 0.085, mpp * max(facing, 0.35));   // close: 1 up to some 45 m, 0 from about 110 m
        vec3 wallTone = diffuseColor.rgb, stone = trim * 1.12;
        // What surrounds the opening.
        float ring = 1.0 - smoothstep(0.24 - aa, 0.24 + aa, d), arch = ring * smoothstep(-aa, aa, v - (top < 0.5 ? h - 0.02 : top < 1.5 ? h - half_ : h - 0.4 * w));
        float sill = box1(x, -half_ - 0.18, half_ + 0.18, aa) * box1(v, -0.24, 0.0, aa), shade = box1(x, -half_ - 0.18, half_ + 0.18, aa) * box1(v, -0.4, -0.24, aa + 0.05);
        float deco = tr < 0.5 ? 0.0 : sill;
        if (tr > 1.5 && tr < 2.5) deco = max(deco, top < 0.5 ? box1(x, -half_ - 0.2, half_ + 0.2, aa) * box1(v, h, h + 0.32, aa) : arch);
        if (tr > 2.5 && tr < 4.5) deco = max(deco, tr < 3.5 ? ring : arch);
        if (tr > 3.5 && tr < 4.5) deco = max(deco, box1(x, -0.14, 0.14, aa) * box1(v, h, h + 0.42, aa));
        diffuseColor.rgb = mix(diffuseColor.rgb, stone, deco * near); bend *= 1.0 - deco * near;      // stone laid over the bricks is smooth
        diffuseColor.rgb *= 1.0 - 0.4 * near * shade * step(0.5, tr);
        if (tr > 4.5 && tr < 5.5) {                                                          // shutters
          float s = box1(abs(x), half_ + 0.03, half_ + 0.42, aa) * box1(v, 0.0, h, aa);
          diffuseColor.rgb = mix(diffuseColor.rgb, FRAMES[3] * (0.8 + 0.4 * step(0.5, fract(v / 0.12)) * near), s * near); bend *= 1.0 - s * near;
        } else if (tr > 5.5 && tr < 6.5) diffuseColor.rgb = mix(diffuseColor.rgb, wallTone * 0.72, arch * near); // brick hood
        else if (tr > 6.5) diffuseColor.rgb = mix(diffuseColor.rgb, fr * 0.9, box1(x, -half_, half_, aa) * box1(v, -0.46, 0.0, aa) * near);
        // Close up, look into the opening: q is the point of the window that is seen here, some way behind the face of the wall.
        vec2 p = vec2(x, v), q = p, look = -vec2(dot(E, T), dot(E, U)) / facing;             // look: how far the line of sight moves sideways and up per meter inwards
        bool door = gl > 1.5 && gl < 2.5;
        float inside = 1.0 - smoothstep(-aa, aa, d), dq = d, side = 0.0, glow = 1.0;         // side: this pixel shows the side of the hole
        if (close > 0.0 && d < aa) {
          float sink = close * (1.0 - deep) * (door || mat > 5.5 && mat < 6.5 ? 0.07 : tr < 0.5 && gl > 0.5 && gl < 1.5 ? 0.06 : 0.13);   // wooden walls are thin, doors stand in a case, curtain walls are nearly flush
          vec3 sun = vec3(0.0, 0.0, 1.0);
          #if NUM_DIR_LIGHTS > 0
            sun = vec3(dot(directionalLights[0].direction, T), dot(directionalLights[0].direction, U), dot(directionalLights[0].direction, N));
          #endif
          vec2 beam = sun.xy / max(sun.z, 0.05);                                             // the same for sunlight on its way in
          // A real recess is too shallow for the shadow map to show, so the edge of the opening casts its shadow here (glass about 16 cm behind the face, see RECESS in facadekit.js).
          if (deep > 0.5) sunIn = mix(1.0, 1.0 - smoothstep(-0.012 - aa, 0.012 + aa, opening(x + beam.x * 0.16, v + beam.y * 0.16, w, h, top)), close * inside * step(0.0, sun.z));
          if (sink > 0.0) {
            q = p + look * sink; dq = opening(q.x, q.y, w, h, top); side = smoothstep(-aa, aa, dq);
            sunIn = 1.0 - smoothstep(-0.012 - aa, 0.012 + aa, opening(q.x + beam.x * sink, q.y + beam.y * sink, w, h, top));
            if (side > 0.0) {
              float t = clamp(d / min(d - dq, -1e-4), 0.0, 1.0); vec2 hit = p + look * sink * t;
              float dh = opening(hit.x, hit.y, w, h, top); if (dh < 0.0) { t += (1.0 - t) * dh / min(dh - dq, -1e-4); hit = p + look * sink * t; dh = opening(hit.x, hit.y, w, h, top); }
              vec2 n = -normalize(vec2(opening(hit.x + 0.004, hit.y, w, h, top), opening(hit.x, hit.y + 0.004, w, h, top)) - dh + 1e-6);   // that side faces the middle of the hole
              bool dressed = tr > 2.5 && tr < 4.5 || n.y > 0.5 && tr > 0.5 || n.y < -0.5 && tr > 1.5 && tr < 2.5;                       // stone sill, lintel or surround
              vec3 jamb = dressed ? stone : door ? fr * 0.9 : plain * hand * foot;
              if (mat < 2.5 && !dressed && !door) jamb *= 1.0 + 0.22 * uPaint * (1.0 - smoothstep(0.012, 0.026, sy)) * (1.0 - smoothstep(0.003, 0.003 + sy, abs(fract(hit.y / 0.0677 + 0.5) - 0.5) * 0.0677) - 0.15);
              vec2 out_ = hit + n * 0.015 + beam * sink * t;
              float lit = step(0.0, sun.z) * (1.0 - smoothstep(-0.01, 0.01 + aa, opening(out_.x, out_.y, w, h, top)));
              diffuseColor.rgb = mix(diffuseColor.rgb, jamb * mix(0.95, 0.62, t), inside * near);
              sunIn = mix(sunIn, lit, side); bend = mix(bend, T * n.x + U * n.y - N, side * inside);
              wash += 0.5 * side * inside * step(pane, 0.4) * t;                             // at night a lit room warms the sides of its window
            }
            sunIn = mix(1.0, sunIn, inside);
          }
        }
        // Frame, bars and glass.
        float fw = min(0.11, w * 0.09), glass = 1.0 - smoothstep(-fw - aa, -fw + aa, dq);
        vec2 c = vec2((q.x / w + 0.5) * lx, q.y / h * ly), e = abs(fract(c + 0.5) - 0.5) * vec2(w / lx, h / ly);
        float fine2 = 1.0 - smoothstep(0.06, 0.2, mpp), bars = (1.0 - smoothstep(0.028, 0.028 + aa + 0.01, min(e.x, e.y))) * mix(0.35, 1.0, fine2);
        float up = clamp(q.y / h, 0.0, 1.0);
        vec3 g = mix(vec3(0.045, 0.065, 0.09), vec3(0.16, 0.22, 0.29), up * 0.6 + pane * 0.35);
        if (gl > 0.5 && gl < 1.5) g = mix(vec3(0.05, 0.10, 0.15), vec3(0.17, 0.30, 0.40), up * 0.7 + pane * 0.2);
        if (gl > 2.5) g = mix(vec3(0.10, 0.05, 0.09), vec3(0.05, 0.10, 0.16), h21(floor(q / 0.35)));
        g *= 1.0 - 0.5 * near * (1.0 - close) * (1.0 - deep) * smoothstep(-0.45, -0.1, d) * step(h * 0.5, v);   // the window sits back in the wall
        if (close > 0.0 && inside > 0.0) {
          float edge = min(min(e.x, e.y) - 0.028, -dq - fw);                                 // meters to the nearest bar or frame
          if (gl < 2.5) {
            // Behind the glass: a dim room whose ceiling catches some daylight, or a blind pulled down part of the way.
            float drop = fract(pane * 17.31), rise = max(look.y, 0.02), back = max(h + 0.45 - q.y, 0.05) / rise;
            vec3 room = vec3(0.022, 0.026, 0.030) + vec3(0.10, 0.095, 0.085) * exp(-back * 0.35) * step(0.02, look.y);
            vec2 r = q + look * 0.06; float hem = h * (1.0 - (drop < 0.42 ? 0.18 + drop * 1.3 : 0.0));
            float blind = h < 3.4 && !door ? smoothstep(hem - aa, hem + aa, r.y) : 0.0;
            float slat = fract(r.y / 0.05), show = 1.0 - smoothstep(0.008, 0.02, sy);
            vec3 cloth = vec3(0.34, 0.32, 0.27) * (0.85 + 0.15 * fract(pane * 91.7)) * (1.0 - show * (0.30 * smoothstep(0.65, 1.0, slat) + 0.08 * slat));
            g = mix(g, g * mix(0.6, 0.35, blind) + mix(room, cloth, blind), close);
            glow = mix(1.0, mix(0.62 + 0.75 * exp(-back * 0.25) * step(0.02, look.y), 0.95 - 0.2 * show * slat, blind), close);
          }
          g *= 1.0 - 0.45 * close * exp(-max(edge, 0.0) / 0.022);                            // the bars shade the glass beside them
          // Old panes are a little wavy and each sits at its own angle; big modern ones only bulge slightly.
          vec2 cell = floor(c), own = vec2(h21(cell + id * 3.7 + seed), h21(cell + id * 5.1 + 9.0)) - 0.5, wave = own * 0.022;
          if (gl < 0.5) { vec2 s = q * vec2(4.0, 2.6) + own * 30.0; float k = vnoise(s); wave += 0.03 * vec2(k - vnoise(s + vec2(0.4, 0.0)), k - vnoise(s + vec2(0.0, 0.4))); }
          else wave = own * 0.012 + (fract(c) - 0.5) * 0.02;
          street = close * (1.0 - side) * step(gl, 2.5);
          bend = mix(bend, (T * wave.x + U * wave.y) * close, inside * (1.0 - side));
        }
        float pane1 = glass * (1.0 - bars) * (1.0 - side);
        if (door) {                                                                         // a door: glass only in its top part
          float t = top > 0.5 && top < 1.5 ? h - half_ : h * 0.8;
          pane1 *= smoothstep(t - aa, t + aa, q.y); fr *= 0.85 + 0.3 * step(0.18, min(e.x, e.y)) * fine2;
        }
        winMask = mix(0.62 * w * h / (pitch * (h + 0.95)), pane1, near);
        street *= pane1;
        diffuseColor.rgb = mix(mix(wallTone, fr, 0.25 * w * h / (pitch * (h + 0.95))), mix(diffuseColor.rgb, fr, inside * (1.0 - side)), near);
        diffuseColor.rgb = mix(diffuseColor.rgb, g, winMask * 0.96);
        winLit = step(pane, 0.4) * (gl > 2.5 ? 0.6 : 1.0) * glow;
      }
    } else {
      // ---- Roofs ----
      float mr = max(length(vec2(px.x, py.x)), length(vec2(px.z, py.z)));
      vec3 face = normalize(cross(px, py));                                                // the flat face itself, so slate rows run straight
      float slope = sqrt(max(0.0, 1.0 - face.y * face.y)), pitched = smoothstep(0.12, 0.3, slope) * step(20.5, mat);
      float s = y / max(slope, 0.25) / 0.34, detail = (1.0 - smoothstep(0.12, 0.4, mr)) * pitched * uPaint;
      if (detail > 0.0) diffuseColor.rgb *= 1.0 + detail * (0.24 * (h21(vec2(floor(s), floor((vPosM.x + vPosM.z) / 0.5 + 0.5 * mod(floor(s), 2.0)))) - 0.5)
                              - 0.32 * smoothstep(0.75, 1.0, fract(s)));                    // rows of slates
      diffuseColor.rgb *= 1.0 + uPaint * 0.20 * (vnoise(vPosM.xz * 0.16 + seed * 9.0) - 0.5 + 0.5 * (vnoise(vPosM.xz * 0.7) - 0.5));
      if (uSnow > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.94), 0.96 * uSnow * smoothstep(0.35, 0.75, vUp + 0.25 * (vnoise(vPosM.xz * 0.35) - 0.5)));
    }
  }`;

/** Give a MeshStandardMaterial (with vertex colours) the painted-model look. Uniforms land in material.userData.facade. */
export function addFacade(material) {
  const uniforms = { uNight: { value: 0 }, uWindows: { value: 0 }, uSnow: { value: 0 }, uPaint: { value: 1 } };
  material.userData.facade = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aBuild, aPane; attribute vec3 aWall;${VARYINGS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPosM = (modelMatrix * vec4(transformed, 1.0)).xyz; vBuild = aBuild; vWallM = aWall; vPane = aPane.xy; vPaneCode = aPane.zw; vUp = abs(objectNormal.y);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${VARYINGS}${HELPERS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${PAINT}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.07, winMask);`)
      // Panes mirror the sky and the street, more the flatter you look at them; plain glass maths alone looks like dark card.
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.specularColor = mix(material.specularColor, vec3(0.30, 0.32, 0.34), winMask * (1.0 - uNight)); material.specularColorBlended = material.specularColor;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(normal + bend);`)
      // Direct light is the sun alone: it reaches the sides and the glass of a window only where the wall lets it in.
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        reflectedLight.directDiffuse *= sunIn; reflectedLight.directSpecular *= sunIn;`)
      // The mirrored panorama holds only sky and ground. Across any street stand trees and houses: a soft dark band about 5 to 14 m
      // tall, 45 m away, so ground floors mirror it and high windows look over it. Its outline is noise, not a copy of what is there.
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        if (street > 0.0) {
          vec3 R = reflect(-geometryViewDir, normal) * mat3(viewMatrix); vec2 far = R.xz / max(length(R.xz), 1e-3), at = far * 5.0 + vPosM.xz * 0.05;
          float tall = 5.0 + 9.0 * vnoise(at), high = vPosM.y + 45.0 * R.y / max(length(R.xz), 1e-3);
          float band = (1.0 - smoothstep(tall - 2.0, tall + 2.0, high)) * smoothstep(-2.0, 0.5, high);
          radiance *= mix(vec3(1.0), vec3(0.46, 0.50, 0.43) + 0.18 * vnoise(at * 3.0 + high * 0.3), street * band);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.0, 0.66, 0.33) * uNight * (0.95 * winMask * winLit + 0.55 * wash * diffuseColor.rgb);`);
  };
  return material;
}
