// Buildings that went up after the 2019 lidar scan and are missing from the map data, added by hand.
//
// Outline: traced on the newest public aerial photo (USDA NAIP 2025, 0.6 m per pixel), so good to about 1 m.
// Height: not measured yet, worked out from the published number of floors. The info card says so.

/** A hipped roof over a rectangle: eaves at y0, four equal slopes up to a ridge at y1. */
function hip([xa, za, xb, zb], y0, y1) {
  const long = xb - xa > zb - za, r = Math.min(xb - xa, zb - za) / 2, cx = (xa + xb) / 2, cz = (za + zb) / 2;
  const [p, q] = long ? [[xa + r, cz], [xb - r, cz]] : [[cx, za + r], [cx, zb - r]];
  const corners = [[xa, za], [xa, zb], [xb, zb], [xb, za]]; // NW, SW, SE, NE
  const tri = long ? [0, 1, 4, 1, 2, 5, 1, 5, 4, 2, 3, 5, 3, 0, 4, 3, 4, 5] : [0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 3, 3, 5, 4];
  return { rings: [4], xz: Float32Array.from([...corners, p, q].flat()), y: Float32Array.from([y0, y0, y0, y0, y1, y1]), tri: Uint16Array.from(tri) };
}

const box = ([xa, za, xb, zb]) => [xa, za, xa, zb, xb, zb, xb, za];
const HEALEY = [-592.4, -478.6, -558.9, -460.3];

const NEW = [
  { b: { r: [box(HEALEY)], n: '316 Healey', c: 'residential', k: 'apartments', h: 13.1, hs: 'floors', f: 3, fs: 'web', y: 2024, rc: [0, 0], rs: 'photo', wm: 'wood', ws: 'photo', added: 2025 }, roof: hip(HEALEY, 9.4, 13.1) },
];

/** Buildings the map draws without a name, by a corner of their outline. */
const NAMES = { '-843,951': 'Gies Memorial Stadium', '556,937': 'Florida Avenue Residence Halls (FAR)', '554,799': 'Pennsylvania Avenue Residence Halls (PAR)' };

/** Adds the new buildings to the end of the model's lists. Anything the map data has learned about by itself is left alone. */
export function addNew(campus, roofs) {
  for (const b of campus.buildings) b.n ||= NAMES[`${Math.round(b.r[0][0])},${Math.round(b.r[0][1])}`] ?? b.n;
  for (const { b, roof } of NEW) if (!campus.buildings.some((o) => o.n === b.n)) { campus.buildings.push(b); roofs[campus.buildings.length - 1] = roof; }
  return roofs;
}
/** Is this spot under a new building? Trees the 2019 scan saw there are gone. */
export const builtOver = (x, z) => NEW.some(({ b: { r: [o] } }) => x > o[0] - 1 && x < o[4] + 1 && z > o[1] - 1 && z < o[5] + 1);
