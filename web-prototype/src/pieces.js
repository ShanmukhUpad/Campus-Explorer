// Draws one big merged mesh in pieces of a few hundred meters (the clusters of CS 418 nanite.html, without the levels of detail).
//
// Pieces outside the view, or outside the sun's shadow map, are skipped whole, and three.js draws the near ones first, so what they
// hide costs no shading. A piece is only a list of corner numbers into the mesh's own buffers on the graphics chip. So code that
// repaints the mesh or takes a building out of it (plan/buildings.js) needs to know nothing about pieces.
// Corners that neighbouring triangles share are listed as one, and the chip then works them out once: about a third fewer.

import * as THREE from 'three';

const CELL = 300;   // meters
const ALONE = 9000; // a building with more corners than this gets a piece of its own (the stadium, towers)
const BACK = 12;    // how many corners back to look for the same one: enough for the two triangles of a wall and its neighbour

/** mesh.userData.start: where each building's corners begin. The mesh stays the parent: hiding it hides the pieces. */
export function drawInPieces(mesh) {
  const { start, part } = mesh.userData, A = mesh.geometry.attributes, P = A.position.array, lists = Object.values(A).map((a) => [a.array, a.itemSize]);
  if (part) lists.push([part, 1]); // decides the colour when the paint changes
  const same = (i, j) => { for (const [a, n] of lists) for (let k = 0; k < n; k++) if (a[i * n + k] !== a[j * n + k]) return false; return true; };
  const first = new Uint32Array(A.position.count), order = new Uint32Array(A.position.count), cells = new Map();
  let n = 0;
  for (let b = 0; b + 1 < start.length; b++) {
    const s = start[b], e = start[b + 1], from = n, box = new THREE.Box3(), at = new THREE.Vector3();
    for (let i = s; i < e; i++) {
      let k = i; for (let j = i - 1; j >= s && j >= i - BACK; j--) if (first[j] === j && same(i, j)) { k = j; break; }
      first[i] = k; if (k === i) box.expandByPoint(at.fromArray(P, i * 3));
      if (i % 3 === 2 && first[i] !== first[i - 1] && first[i] !== first[i - 2] && first[i - 1] !== first[i - 2]) { order[n++] = first[i - 2]; order[n++] = first[i - 1]; order[n++] = first[i]; }
    }
    if (n === from) continue;
    box.getCenter(at); const key = e - s > ALONE ? `b${b}` : `${Math.floor(at.x / CELL)},${Math.floor(at.z / CELL)}`;
    let c = cells.get(key); if (!c) cells.set(key, c = { box: new THREE.Box3(), runs: [], n: 0 });
    c.box.union(box); c.runs.push([from, n]); c.n += n - from;
  }
  const pieces = new THREE.Group(); pieces.name = `${mesh.name}-pieces`; pieces.matrixAutoUpdate = false;
  for (const { box, runs, n } of cells.values()) {
    const g = new THREE.BufferGeometry(), index = new Uint32Array(n); let o = 0;
    for (const [from, to] of runs) { index.set(order.subarray(from, to), o); o += to - from; }
    for (const [name, a] of Object.entries(A)) g.setAttribute(name, a);
    g.setIndex(new THREE.BufferAttribute(index, 1)); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, mesh.material); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; pieces.add(m);
  }
  mesh.layers.disableAll(); // not drawn itself any more
  mesh.add(pieces);
  return pieces;
}
