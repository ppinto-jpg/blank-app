// Rehornea datos/navegacion.json con Recast usando la MISMA geometría de colisión del juego:
// cajas/rampas de colisiones.json + paredes reales de paredes.bin.gz.
import fs from 'fs'; import zlib from 'zlib';
import { init, getNavMeshPositionsAndIndices } from '@recast-navigation/core';
import { generateTiledNavMesh } from '@recast-navigation/generators';
import { Mundo } from './src/mundo.js';
await init();
const mundo = new Mundo(JSON.parse(fs.readFileSync('datos/colisiones.json')));
const b = zlib.gunzipSync(fs.readFileSync('datos/paredes.bin.gz')); mundo.cargarParedes(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
const pos = [], idx = [];
const vert = p => { pos.push(p[0], p[1], p[2]); return pos.length / 3 - 1; };
const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);
for (const c of mundo.cajas) {
  let P;
  if (!c.obb) { const [x0, y0, z0] = c.mn, [x1, y1, z1] = c.mx; P = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]; }
  else { const o = c.obb; P = []; for (const sy of [-1, 1]) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.push([0, 1, 2].map(k => o.c[k] + o.ax[k] * o.h[0] * sx + o.ay[k] * o.h[1] * sy + o.az[k] * o.h[2] * sz)); }
  const v = P.map(vert);
  // arriba (CCW visto desde arriba), abajo y costados
  quad(v[4], v[7], v[6], v[5]); quad(v[0], v[1], v[2], v[3]);
  quad(v[0], v[4], v[5], v[1]); quad(v[1], v[5], v[6], v[2]); quad(v[2], v[6], v[7], v[3]); quad(v[3], v[7], v[4], v[0]);
}
const T = mundo.tri;
for (let t = 0; t < mundo.nTri; t++) { const o = t * 9; const a = vert([T[o], T[o + 1], T[o + 2]]), bb = vert([T[o + 3], T[o + 4], T[o + 5]]), c = vert([T[o + 6], T[o + 7], T[o + 8]]); idx.push(a, bb, c, a, c, bb); }
console.log('entrada tris', idx.length / 3);
const cs = 0.12, ch = 0.06;
const t0 = Date.now();
const { success, navMesh, error } = generateTiledNavMesh(new Float32Array(pos), new Uint32Array(idx), {
  cs, ch, tileSize: 96, walkableSlopeAngle: 46, walkableHeight: Math.ceil(1.75 / ch), walkableClimb: Math.floor(0.34 / ch), walkableRadius: Math.ceil(0.32 / cs),
  maxEdgeLen: 12 / cs, maxSimplificationError: 1.1, minRegionArea: 6, mergeRegionArea: 20, maxVertsPerPoly: 6, detailSampleDist: 6, detailSampleMaxError: 1,
});
if (!success) { console.log('falló', error); process.exit(1); }
const [P, I] = getNavMeshPositionsAndIndices(navMesh);
console.log('navmesh tris', I.length / 3, 'verts', P.length / 3, 's', ((Date.now() - t0) / 1000).toFixed(1));
const v = Array.from(P, x => Math.round(x * 1000) / 1000);
const p = []; for (let i = 0; i < I.length; i += 3) p.push([I[i], I[i + 1], I[i + 2]]);
fs.writeFileSync('datos/navegacion.json', JSON.stringify({ v, p }));
console.log('json', fs.statSync('datos/navegacion.json').size);
