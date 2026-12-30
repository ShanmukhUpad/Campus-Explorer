// "Storybook" filter: turns the frame into a hand-painted, bright fantasy-RPG look.
// It works on the finished image, so it styles the Google photo mesh and our own model the same way.
//
//   1. Paint:  a Kuwahara filter. For each pixel it looks at 4 small squares around it and keeps the
//              average colour of the calmest square. Photo noise disappears, edges stay sharp, and
//              surfaces turn into flat brush-like patches.
//   2. Grade:  more saturated colours, a warm sunny tint, cool soft shadows.
//   3. Ink:    finds where colour changes sharply (Sobel edge detection) and draws a soft dark outline,
//              using a darker version of the local colour instead of pure black, like illustrated art.
//   (Bloom, a soft glow around bright areas, is added in look.js.)

import * as THREE from 'three';

const quad = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export const PaintShader = {
  name: 'PaintShader',
  // season: one-hot weights (spring, summer, autumn, winter). photoSeason: 1 only in Realistic view, where the
  // photo tiles need recoloring; our own model already has seasonal colors, so it is left alone.
  uniforms: {
    tDiffuse: { value: null }, resolution: { value: new THREE.Vector2(1, 1) },
    season: { value: new THREE.Vector4(1, 0, 0, 0) }, photoSeason: { value: 0 },
  },
  vertexShader: quad,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec2 resolution;
    uniform vec4 season;
    uniform float photoSeason;
    varying vec2 vUv;
    const int R = 2; // brush size: 2 keeps building edges and windows readable

    vec3 rgb2hsv(vec3 c) {
      vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
      vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
      vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
      float d = q.x - min(q.w, q.y);
      return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x);
    }
    vec3 hsv2rgb(vec3 c) {
      vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
      return c.z * clamp(p - 1.0, 0.0, 1.0);
    }

    void main() {
      vec2 px = 1.0 / resolution;
      vec3 mean[4]; vec3 sq[4];
      for (int k = 0; k < 4; k++) { mean[k] = vec3(0.0); sq[k] = vec3(0.0); }
      // The 4 overlapping squares: up-left, up-right, down-left, down-right.
      for (int j = 0; j <= R; j++) {
        for (int i = 0; i <= R; i++) {
          vec3 a = texture2D(tDiffuse, vUv + vec2(-i, -j) * px).rgb;
          vec3 b = texture2D(tDiffuse, vUv + vec2( i, -j) * px).rgb;
          vec3 c = texture2D(tDiffuse, vUv + vec2(-i,  j) * px).rgb;
          vec3 d = texture2D(tDiffuse, vUv + vec2( i,  j) * px).rgb;
          mean[0] += a; sq[0] += a * a;  mean[1] += b; sq[1] += b * b;
          mean[2] += c; sq[2] += c * c;  mean[3] += d; sq[3] += d * d;
        }
      }
      float n = float((R + 1) * (R + 1));
      vec3 col = mean[0] / n; float best = 1e9;
      for (int k = 0; k < 4; k++) {
        vec3 m = mean[k] / n;
        vec3 v = abs(sq[k] / n - m * m);
        float s = v.r + v.g + v.b;
        if (s < best) { best = s; col = m; }
      }

      // Seasons for the photo tiles. Only vegetation is touched: yellow-greens and olives (hue ~45-160 degrees).
      // Tan roofs, roads and brick (hue below ~40 degrees) are left alone. Darker vegetation is mostly tree
      // canopy, brighter is mostly lawn, so autumn and winter treat the two differently.
      vec3 hsv = rgb2hsv(col);
      float veg = smoothstep(0.15, 0.20, hsv.x) * (1.0 - smoothstep(0.42, 0.48, hsv.x)) * smoothstep(0.12, 0.25, hsv.y); // skips pale tan paths
      float leafy = 1.0 - smoothstep(0.06, 0.20, hsv.z);
      float speck = fract(sin(dot(floor(vUv * resolution / 14.0), vec2(12.9898, 78.233))) * 43758.5453); // per-tree-ish variation
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 spring = hsv2rgb(vec3(mix(hsv.x, 0.28, 0.3), min(0.55, hsv.y * 1.15), hsv.z));
      vec3 summer = hsv2rgb(vec3(mix(hsv.x, 0.27, 0.3), min(0.50, hsv.y * 1.1), hsv.z * 0.9)); // gentle, so lawns and green roofs don't go neon
      vec3 autumnLeaf = hsv2rgb(vec3(mix(0.0, 0.11, speck), min(0.8, hsv.y * 1.6 + 0.2), hsv.z * 1.15));
      vec3 autumnLawn = hsv2rgb(vec3(mix(hsv.x, 0.21, 0.6), hsv.y * 0.85, hsv.z * 0.97)); // lawns: tired, slightly golden green
      vec3 autumn = mix(autumnLawn, autumnLeaf, leafy * step(0.25, speck));          // some trees stay green
      vec3 snow = mix(vec3(0.80, 0.83, 0.88), vec3(0.95, 0.97, 1.0), smoothstep(0.1, 0.4, lum));
      vec3 bare = vec3(lum) * vec3(1.05, 0.98, 0.92);                         // leafless grey-brown
      vec3 winter = mix(snow, bare, leafy);
      vec3 seasonal = spring * season.x + summer * season.y + autumn * season.z + winter * season.w;
      col = mix(col, seasonal, veg * photoSeason);
      col = mix(col, mix(vec3(lum), col, 0.75) * vec3(0.96, 0.99, 1.05), season.w * photoSeason); // winter: colder, greyer

      // Colour grade (the image is still in linear light here; tone mapping comes later).
      col = pow(max(col, 0.0), vec3(0.8));                                      // open up the mid-tones
      col = 1.0 - (1.0 - col) * 0.93;                                           // lift the photo's deep shadows
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, 1.25);                                         // vivid colours
      col *= vec3(1.05, 1.02, 0.95);                                            // warm sunlight
      col += vec3(0.0, 0.01, 0.035) * (1.0 - smoothstep(0.05, 0.35, luma));     // soft cool shadows
      col = min(col, vec3(0.92));                                               // keep bright roofs from blowing out
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

// Contrast-adaptive sharpening: sharpens soft edges, but less where contrast is already high (no halos).
export const SharpenShader = {
  name: 'SharpenShader',
  uniforms: { tDiffuse: { value: null }, resolution: { value: new THREE.Vector2(1, 1) }, sharpness: { value: 0.7 }, guard: { value: 1 } },
  vertexShader: quad,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec2 resolution;
    uniform float sharpness, guard;
    varying vec2 vUv;
    float Y(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
    void main() {
      vec2 px = 1.0 / resolution;
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float yc = Y(c);
      float n = Y(texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb), s = Y(texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb);
      float e = Y(texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb), w = Y(texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb);
      // Sharpen brightness only (one weight for all channels), so it never adds coloured specks.
      float mn = min(yc, min(min(n, s), min(e, w))), mx = max(yc, max(max(n, s), max(e, w)));
      float amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-4), 0.0, 1.0));
      float wt = amp * (-1.0 / mix(8.0, 5.0, sharpness));
      float ys = clamp((yc + (n + s + e + w) * wt) / (1.0 + 4.0 * wt), 0.0, 1.0);
      vec3 col = clamp(c + (ys - yc), 0.0, 1.0);
      // Final guard on the displayed colours: no neon greens or cyans (green roofs, lawns, lit leaves).
      float hi = max(col.r, max(col.g, col.b)), lo = min(col.r, min(col.g, col.b));
      float sat = (hi - lo) / max(hi, 1e-4);
      float greenish = guard * smoothstep(0.02, 0.10, col.g - max(col.r, col.b * 0.9));
      float limit = 0.38;
      float k = greenish * clamp((sat - limit) / max(sat, 1e-4), 0.0, 1.0);
      col = mix(col, vec3(Y(col)), k);
      col = mix(col, col * 0.88, greenish * smoothstep(0.75, 0.95, hi)); // and not glowing
      // Dither before the frame is cut to 8 bits per channel (CS 418 gpu.html / dither.html): +-1 level of
      // triangular noise turns visible bands in the sky and in soft gradients into invisible grain.
      vec2 p = gl_FragCoord.xy;
      float n1 = fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
      float n2 = fract(sin(dot(p, vec2(39.3468, 11.135))) * 24634.6345);
      col += (n1 + n2 - 1.0) / 255.0;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

// The lens for the tabletop model: shallow focus, like photographing a miniature up close, plus a gentle grade.
// Each pixel is blurred by how far it is from the focus distance (the point you orbit around). Blurry pixels don't
// smear over sharp ones in front of them: a neighbour only counts if its own blur is wide enough to reach here.
export const LensShader = {
  name: 'LensShader',
  uniforms: {
    tDiffuse: { value: null }, tDepth: { value: null }, resolution: { value: new THREE.Vector2(1, 1) },
    near: { value: 1 }, far: { value: 1000 }, focus: { value: 500 }, blur: { value: 5 }, useDepth: { value: 1 }, day: { value: 1 },
    tAO: { value: null }, useAO: { value: 0 }, finish: { value: 0 }, toneMappingExposure: { value: 1 }, // finish: 1 when no glow follows, then the colours are made ready for the screen right here
  },
  vertexShader: quad,
  fragmentShader: /* glsl */`
    #include <tonemapping_pars_fragment>
    uniform sampler2D tDiffuse, tDepth, tAO;
    uniform vec2 resolution;
    uniform float near, far, focus, blur, useDepth, day, useAO, finish;
    varying vec2 vUv;
    vec3 scene(vec2 uv) { vec3 c = texture2D(tDiffuse, uv).rgb; return useAO > 0.5 ? c * texture2D(tAO, uv).r : c; } // the scene with its dark creases
    float coc(vec2 uv) { // blur radius in pixels
      if (useDepth < 0.5) return 0.0;
      float z = texture2D(tDepth, uv).x;
      if (z >= 0.99999) return 0.0; // the backdrop is already soft
      float d = near * far / (far - z * (far - near));
      return blur * resolution.y / 1080.0 * smoothstep(0.16, 0.95, abs(1.0 - focus / d));
    }
    void main() {
      vec3 col = scene(vUv);
      float r0 = coc(vUv), sum = 1.0;
      if (r0 > 0.45) { // sharp pixels need no work at all
        float turn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
        for (int i = 1; i <= 14; i++) { // golden-angle spiral
          float k = sqrt(float(i) / 14.0), a = float(i) * 2.39996 + turn, r = k * (r0 + 0.5);
          vec2 uv = vUv + vec2(cos(a), sin(a)) * r / resolution;
          float w = smoothstep(r - 0.8, r + 0.8, coc(uv) + 0.35 * r0);
          if (w > 0.0) col += min(scene(uv), vec3(4.0)) * w;
          sum += w;
        }
        col /= sum;
      }
      // Grade (still linear light): a touch of contrast, warm lights, cool shadows, and a soft vignette.
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, mix(0.80, 1.0, smoothstep(0.01, 0.12, l))); // the eye sees less colour in the dark
      // AgX is low in contrast and colour; put some of both back, with warm lights and faintly blue shade.
      bool sky = useDepth > 0.5 && texture2D(tDepth, vUv).x >= 0.99999;
      col = max(mix(vec3(l), col, sky ? 1.0 + 0.6 * day * smoothstep(0.02, 0.2, l) : 1.0 + 0.20 * day), 0.0); col *= pow(max(l, 1e-4) / 0.24, mix(0.10, sky ? 0.22 : 0.27, day));
      if (sky) col = mix(vec3(dot(col, vec3(0.2, 0.3, 0.5))) * vec3(0.42, 0.72, 1.55), col, mix(0.35, 1.0, day)); // AgX would tint a night sky purple
      col *= mix(vec3(0.99, 1.0, 1.01), vec3(1.06, 1.0, 0.91), smoothstep(0.04, 0.55, l));
      vec2 q = (vUv - 0.5) * vec2(1.05, 1.0);
      col *= 1.0 - 0.18 * smoothstep(0.18, 0.75, dot(q, q) * 1.6);
      gl_FragColor = vec4(max(col, 0.0), 1.0);
      if (finish > 0.5) gl_FragColor = sRGBTransferOETF(vec4(AgXToneMapping(gl_FragColor.rgb), 1.0));
    }`,
};

// Smooths the picture of dark creases without blurring it across edges. Takes the place of the smoothing shader in three's GTAOPass and
// does the same, but reads each neighbour's direction from the picture (gba, next to the darkness in r) instead of working it out from
// nine depths every time.
// A direction of zero marks a pixel that steadyCreases (below) didn't trust: it counts for nobody and takes the mean of what lies around it.
export const CreaseBlur = /* glsl */`
  uniform sampler2D tDiffuse, tDepth, tNoise;
  uniform vec2 resolution;
  uniform mat4 cameraProjectionMatrixInverse;
  uniform float lumaPhi, depthPhi, normalPhi, radius;
  varying vec2 vUv;
  const vec3 disk[SAMPLES] = SAMPLE_VECTORS;
  float depthAt(vec2 uv) { return textureLod(tDepth, uv, 0.0).r; }
  vec3 place(vec2 uv, float z) { vec4 p = cameraProjectionMatrixInverse * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
  void main() {
    float z = depthAt(vUv);
    if (z == 1.0) discard;
    vec4 here = textureLod(tDiffuse, vUv, 0.0);
    vec3 n = here.gba * 2.0 - 1.0, at = place(vUv, z);
    float turn = textureLod(tNoise, vUv * resolution / vec2(textureSize(tNoise, 0)), 0.0).r * 6.2831853, c = cos(turn), s = sin(turn);
    bool lone = dot(n, n) < 0.25;
    float sum = lone ? 0.0 : here.r, total = lone ? 0.0 : 1.0;
    vec2 around = vec2(0.0); // everything trusted nearby, whichever way it faces
    mat2 spin = mat2(s, -c, s, c);
    for (int i = 0; i < SAMPLES; i++) {
      vec2 uv = vUv + spin * (disk[i].xy * (1.0 + disk[i].z * (radius - 1.0)) / resolution);
      vec4 there = textureLod(tDiffuse, uv, 0.0);
      vec3 m = there.gba * 2.0 - 1.0, d = at - place(uv, depthAt(uv));
      float v = step(0.25, dot(m, m)) * max(1.0 - length(d) / depthPhi, 0.0);
      float w = lone ? v : pow(max(dot(n, m), 0.0), normalPhi) * max(1.0 - abs(there.r - here.r) / lumaPhi, 0.0) * max(1.0 - abs(dot(d, n)) / depthPhi, 0.0);
      around += vec2(there.r, 1.0) * v; sum += w * there.r; total += w;
    }
    float dark = total > 0.0 ? sum / total : 1.0, near = 1.0 - smoothstep(60.0, 120.0, -at.z);
    // Near the camera, a pixel that no neighbour agrees with is not trusted either.
    if (around.y > 0.0) dark = mix(dark, around.x / around.y, near * (1.0 - smoothstep(0.2, 1.0, total - 1.0)));
    gl_FragColor = vec4(vec3(dark), 1.0);
  }`;

/**
 * three's shader for dark creases reads from the depths next to a pixel which way its surface faces. A blade of grass or the ragged
 * edge of a path can be a single pixel wide: then the depth jumps on both sides, the answer is nonsense and the pixel came out black.
 * On a flat surface depth changes evenly from pixel to pixel, so a pixel that continues evenly to neither side has no surface to read.
 * Only near the camera: from table distance everything stays as it was.
 */
export const steadyCreases = (shader) => [
  ['vec3 computeNormalFromDepth(', 'bool lone = false;\nvec3 computeNormalFromDepth('],
  ['return normalize(cross(dpdx, dpdy));', `
    float z = -getViewZ(c0), meters = z * z * (cameraFar - cameraNear) / (cameraNear * cameraFar), pixel = 2.0 * z * cameraProjectionMatrixInverse[1][1] / size.y;
    vec2 jump = vec2(min(dl, dr), min(db, dt)) * meters, slope = 0.5 * abs(vec2(r1 - l1, t1 - b1)) * meters + pixel;
    lone = max(jump.x / slope.x, jump.y / slope.y) > 1.0 + 1e6 * smoothstep(60.0, 120.0, z);
    return normalize(cross(dpdx, dpdy));`],
  ['vec3 viewNormal = getViewNormal(vUv);', 'vec3 viewNormal = getViewNormal(vUv);\nif (lone) { gl_FragColor = vec4(1.0, 0.5, 0.5, 0.5); return; }'],
].reduce((s, [a, b]) => { if (!s.includes(a)) throw new Error('GTAOShader changed: ' + a); return s.replace(a, b); }, shader);

export const InkShader = {
  name: 'InkShader',
  uniforms: { tDiffuse: { value: null }, resolution: { value: new THREE.Vector2(1, 1) } },
  vertexShader: quad,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec2 resolution;
    varying vec2 vUv;

    // Perceived brightness (square root of linear light), so edges in dark areas count as much as bright ones.
    float L(vec2 o) { return sqrt(dot(texture2D(tDiffuse, vUv + o / resolution).rgb, vec3(0.2126, 0.7152, 0.0722))); }

    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      float tl = L(vec2(-1, 1)), t = L(vec2(0, 1)), tr = L(vec2(1, 1));
      float l  = L(vec2(-1, 0)),                     r  = L(vec2(1, 0));
      float bl = L(vec2(-1,-1)), b = L(vec2(0,-1)), br = L(vec2(1,-1));
      float gx = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);
      float gy = (tl + 2.0 * t + tr) - (bl + 2.0 * b + br);
      float edge = smoothstep(0.2, 0.45, length(vec2(gx, gy))); // only strong edges, not photo noise
      col = mix(col, col * vec3(0.4, 0.38, 0.44), edge * 0.6); // soft, slightly cool ink
      gl_FragColor = vec4(col, 1.0);
    }`,
};
