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
  uniforms: { tDiffuse: { value: null }, resolution: { value: new THREE.Vector2(1, 1) }, sharpness: { value: 0.7 } },
  vertexShader: quad,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec2 resolution;
    uniform float sharpness;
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
      float greenish = smoothstep(0.02, 0.10, col.g - max(col.r, col.b * 0.9));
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
