// Bundles src/ (our code + three.js + the campus data) into ONE file: dist/index.html.
// One file means you can double-click it, email it, or host it anywhere with no server or install.
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { relay } from './assistant/relay.mjs';
import { ADDRESS } from './assistant/address.mjs';

// Cesium ion token for the Realistic view: the CESIUM_TOKEN environment variable (GitHub Actions), else .env
// (this folder or the project folder).
// It ends up inside dist/index.html, so it MUST be a read-only token limited to the Google 3D Tiles asset.
function readToken() {
  if (process.env.CESIUM_TOKEN) return process.env.CESIUM_TOKEN.trim();
  for (const f of ['.env', '../.env']) {
    try {
      const m = readFileSync(f, 'utf8').match(/^\s*cesium_token\s*=\s*["']?([^"'\r\n]+)/im);
      if (m) return m[1].trim();
    } catch {}
  }
  return '';
}
const token = process.env.NO_TOKEN ? '' : readToken(); // NO_TOKEN=1 builds without it
if (!token) console.log('No CESIUM_TOKEN variable and no Cesium_Token in .env: Realistic view will be disabled.');

// The assistant's Claude key is only ever used by the dev server below. It must never get into the page.
function readClaudeKey() { for (const f of ['.env', '../.env']) try { const m = readFileSync(f, 'utf8').match(/^\s*claude_token\s*=\s*["']?([^"'\r\n]+)/im); if (m) return m[1].trim(); } catch {} return ''; }

const watch = process.argv.includes('--watch');
// Files that sit next to index.html and are only fetched when needed: { name in dist: where it comes from }.
const WASM = 'node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_module_internal';
const SIDE_FILES = { 'campus_points.bin.gz': 'data/campus_points.bin.gz', 'hands/hand_landmarker.task': 'data/hand_landmarker.task', 'hands/face_finder.tflite': 'data/face_finder.tflite', 'hands/vision_wasm_module_internal.js': `${WASM}.js`, 'hands/vision_wasm_module_internal.wasm': `${WASM}.wasm`, 'hands/worker.js': null };
const TYPES = { js: 'text/javascript', wasm: 'application/wasm' };

const inline = {
  name: 'inline-html',
  setup(build) {
    // Also rebuild when only the page itself changes (esbuild watches just the files it bundles).
    build.onLoad({ filter: /src[\\/]main\.js$/ }, () => ({ contents: readFileSync('src/main.js', 'utf8'), loader: 'js', resolveDir: 'src', watchFiles: ['src/index.html', 'src/main.js'].map((f) => `${process.cwd()}/${f}`) }));
    build.onEnd((result) => {
      if (result.errors.length) return;
      const js = result.outputFiles[0].text.replaceAll('</script', '<\\/script');
      const html = readFileSync('src/index.html', 'utf8').replace('<!--APP-->', () => `<script>${js}</script>`);
      if (/sk-ant-[\w-]{8}/.test(html)) throw new Error('A Claude key is in the page. Nothing was written.');
      mkdirSync('dist', { recursive: true });
      writeFileSync('dist/index.html', html);
      console.log(`dist/index.html written (${(html.length / 1024).toFixed(0)} KB)`);
      // The lidar point cloud is too big to inline (~15 MB), so it sits next to index.html and loads on demand.
      for (const [f, from] of Object.entries(SIDE_FILES)) if (from && existsSync(from)) { mkdirSync(dirname(`dist/${f}`), { recursive: true }); copyFileSync(from, `dist/${f}`); }
    });
  },
};

// Hand finding runs in its own worker file (src/input/hands_worker.js).
await esbuild.build({ entryPoints: ['src/input/hands_worker.js'], bundle: true, minify: true, format: 'esm', outfile: 'dist/hands/worker.js' });

const ctx = await esbuild.context({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  write: false,
  loader: { '.json': 'json', '.gz': 'binary', '.woff2': 'binary' }, // baked data (roofs, trees, ground map) is inlined as bytes
  define: {
    __CESIUM_TOKEN__: JSON.stringify(token),
    __ASSISTANT__: JSON.stringify(watch ? '/api/assistant' : ADDRESS),
    // three's DRACOLoader builds default file paths from import.meta.url, which a one-file bundle doesn't have.
    // Any valid URL works: realistic.js points the loader at Google's hosted Draco decoder instead.
    'import.meta.url': JSON.stringify('https://www.gstatic.com/draco/versioned/decoders/1.5.7/'),
  },
  plugins: [inline],
});
/** The assistant on this computer: no limits, but only for a page of this server, opened on this computer. Other sites and other devices are refused. */
async function assistant(req, res) {
  const here = /^(localhost|127\.0\.0\.1|\[::1\]|[\w-]+\.localhost):5173$/, from = req.headers.origin;
  if (!/^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress ?? '') || !here.test(req.headers.host ?? '') || !from || !here.test(from.replace(/^http:\/\//, ''))) { res.statusCode = 403; return res.end('Only on this computer.'); }
  const stop = new AbortController(); res.on('close', () => stop.abort());
  try {
    const parts = []; for await (const c of req) parts.push(c);
    const r = await relay(new Request(`http://localhost${req.url}`, { method: req.method, headers: { 'content-type': 'application/json' }, body: req.method === 'POST' ? Buffer.concat(parts) : undefined, signal: stop.signal }), { key: readClaudeKey(), owner: true });
    res.writeHead(r.status, Object.fromEntries(r.headers)); if (r.body) for await (const c of r.body) res.write(c);
  } catch (e) { if (!stop.signal.aborted) { console.log('Assistant:', e.message); if (!res.headersSent) res.statusCode = 500; } }
  res.end();
}
if (watch) {
  // Dev mode: rebuild on every save and serve dist/ at http://localhost:5173 (refresh the page to see changes).
  await ctx.watch();
  const { createServer } = await import('node:http');
  createServer((req, res) => {
    if (req.url.split('?')[0] === '/api/assistant/v1/messages') return void assistant(req, res);
    const file = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
    if (file in SIDE_FILES && existsSync(`dist/${file}`)) {
      const data = readFileSync(`dist/${file}`);
      res.setHeader('Content-Type', TYPES[file.split('.').pop()] ?? 'application/octet-stream');
      res.setHeader('Content-Length', data.length);
      return res.end(data);
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(readFileSync('dist/index.html'));
  }).listen(5173, () => console.log('Open http://localhost:5173  (Ctrl+C to stop)'));
}
else { await ctx.rebuild(); await ctx.dispose(); }
