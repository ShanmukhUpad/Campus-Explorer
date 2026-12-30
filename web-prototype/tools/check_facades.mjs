// Checks src/facades.js without a browser: every name exists, every wall key finds a wall, every photo is credited, and
// lists what each building adds. Usage: node tools/check_facades.mjs [part of a name]
import * as esbuild from 'esbuild';
import { writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const entry = `export { FACADES, frontKey } from './src/facades.js'; export { dress } from './src/facadekit.js'; export { MAT } from './src/facade.js';
  export { readRoofs, buildingGeometry } from './src/roofs.js'; export { addNew } from './src/newbuildings.js'; export { default as data } from './data/campus.json'; export { default as roofs } from './data/roofs.bin.gz'; export { default as chimneys } from './data/chimneys.json';`;
await esbuild.build({ stdin: { contents: entry, resolveDir: '.' }, bundle: true, format: 'esm', outfile: '.check.mjs', loader: { '.gz': 'binary' }, logLevel: 'error' });
const m = await import(pathToFileURL('.check.mjs')); rmSync('.check.mjs');
const roofs = m.addNew(m.data, m.readRoofs(m.roofs, m.data.buildings)), photos = existsSync('data/facade_photos.json') ? JSON.parse(readFileSync('data/facade_photos.json', 'utf8')) : {};
// East of Lincoln Avenue, so outside the model since it became a rectangle (tools/area.py). Kept in case the edge moves back.
const EAST = new Set(['Alpha Chi Omega', 'Alpha Gamma Delta Fraternity House', 'Beta Sigma Psi Fraternity House', 'Kappa Kappa Gamma Sorority House']);
let total = 0, bad = 0, east = 0, deep = 0, flat = 0;
for (const [name, spec] of Object.entries(m.FACADES)) {
  if (process.argv[2] && !name.includes(process.argv[2])) continue;
  const found = m.data.buildings.flatMap((b, i) => (m.frontKey(b) === name ? [i] : []));
  const say = (t) => { bad++; console.log(`! ${name}: ${t}`); };
  if (!found.length) { if (EAST.has(name)) east++; else say('no building with this name'); continue; }
  if (!photos[name]) say('no photo credit in data/facade_photos.json');
  for (const i of found) {
    const b = m.data.buildings[i], base = m.buildingGeometry(b.r, roofs[i], spec.height ?? b.h);
    try {
      const d = m.dress(spec, base, m.MAT[spec.wall ?? b.wm] ?? 7, m.chimneys[name], (key) => say(`"${key}" fits no wall`));
      if (d.pos.some((v) => !Number.isFinite(v)) || d.pane.some((v) => !Number.isFinite(v))) say('a part has no valid position');
      total += d.top.length; if (spec.deep) { deep += d.deep; flat += d.kept; } if (process.argv[2]) console.log(name, d.top.length, 'corners', d.seen.size, 'walls dressed');
    } catch (e) { say(e.message); if (process.argv[2]) console.log(e.stack.split('\n').slice(1, 6).join('\n')); }
  }
}
console.log(`${Object.keys(m.FACADES).length} buildings, ${total.toLocaleString()} extra corners, ${deep} windows set back (${flat} left flat on the same buildings), ${bad} problems${east ? `, ${east} outside the model` : ''}`);
