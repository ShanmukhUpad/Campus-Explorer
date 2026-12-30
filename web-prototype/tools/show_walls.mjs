// Prints the walls of a building as the front files name them: key, length, middle, roof edge height, distance to the street in front.
// Usage: node tools/show_walls.mjs "Building name" ["Another name" …]
import * as esbuild from 'esbuild';
import { pathToFileURL } from 'node:url';
import { rmSync } from 'node:fs';
const entry = `export { readRoofs, buildingGeometry } from './src/roofs.js'; export { addNew } from './src/newbuildings.js'; export { default as data } from './data/campus.json'; export { default as roofs } from './data/roofs.bin.gz';`;
await esbuild.build({ stdin: { contents: entry, resolveDir: '.' }, bundle: true, format: 'esm', outfile: '.walls.mjs', loader: { '.gz': 'binary' }, logLevel: 'error' });
const m = await import(pathToFileURL('.walls.mjs')); rmSync('.walls.mjs');
const roofs = m.addNew(m.data, m.readRoofs(m.roofs, m.data.buildings)), DIR = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const street = (x, z, [dx, dz]) => { // first road hit by a line straight out from the wall, up to 60 m
  let best = Infinity;
  for (const r of m.data.roads) if (r.t !== 'path') for (let i = 0; i + 3 < r.p.length; i += 2) {
    const [ax, az, bx, bz] = r.p.slice(i, i + 4), ex = bx - ax, ez = bz - az, c = dx * ez - dz * ex; if (Math.abs(c) < 1e-6) continue;
    const t = ((ax - x) * ez - (az - z) * ex) / c, s = ((ax - x) * dz - (az - z) * dx) / c; if (t > 0 && t < best && s >= 0 && s <= 1) best = t;
  }
  return best < 60 ? ` st${best.toFixed(0)}` : '';
};
for (const name of process.argv.slice(2)) m.data.buildings.forEach((b, i) => {
  if (b.n !== name && `@${Math.round(b.r[0][0])},${Math.round(b.r[0][1])}` !== name) return; // or @x,z of its first corner, for buildings without a name
  const x = b.r[0].filter((_, k) => !(k % 2)), z = b.r[0].filter((_, k) => k % 2), walls = m.buildingGeometry(b.r, roofs[i], b.h).walls.filter((w) => w.ring === 0);
  console.log(`## ${name} h${b.h}(${b.hs}) f${b.f} ${b.wm} rc${b.rc} x[${Math.min(...x)},${Math.max(...x)}] z[${Math.min(...z)},${Math.max(...z)}]`);
  for (const [d, [cx, cz]] of Object.entries(DIR)) console.log(d, walls.filter((w) => w.nx * cx + w.nz * cz > 0.8 && w.L > 1.5).sort((p, q) => q.L - p.L).slice(0, 7).map((w, k) => {
    const mx = w.x + (w.rx * w.L) / 2, mz = w.z + (w.rz * w.L) / 2, y = w.segs.flatMap((s) => [s[2], s[3]]);
    return `#${k}:${w.L.toFixed(1)}@${mx.toFixed(0)},${mz.toFixed(0)} y${Math.min(...y).toFixed(1)}-${Math.max(...y).toFixed(1)}${street(mx, mz, [cx, cz])}`;
  }).join(' | '));
});
