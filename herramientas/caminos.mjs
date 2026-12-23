// Malla de caminos de los bots (datos/navegacion_teselas.json) con Recast, sobre las mismas cajas y rampas que chocan en el juego.
// uso: node caminos.mjs colisiones.json navegacion_teselas.json   (necesita @recast-navigation/core y /generators)
import fs from 'fs';
import { init, getNavMeshPositionsAndIndices } from '@recast-navigation/core';
import { generateTiledNavMesh } from '@recast-navigation/generators';
await init();
const [, , ent, sal] = process.argv, datos = JSON.parse(fs.readFileSync(ent)), cajas = [];
for (const w of [...datos.walls, ...datos.railings]) cajas.push({ mn: [w.b[0], w.b[2], w.b[4]], mx: [w.b[1], w.b[3], w.b[5]] });
for (const f of datos.floors) cajas.push({ mn: [f.b[0], f.y - Math.max(0.08, f.t), f.b[2]], mx: [f.b[1], f.y, f.b[3]] });
for (const w of datos.walls_rot) cajas.push({ obb: w.obb });
for (const r of datos.ramps) cajas.push({ obb: rampa(r.a, r.b, r.w) });
function rampa(a, b, w) {
  const d = [0, 1, 2].map(i => b[i] - a[i]), L = Math.hypot(...d), f = d.map(q => q / L), n = v => { const l = Math.hypot(...v); return v.map(q => q / l); }, x = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const ax = n(x(f, [0, 1, 0])), ay = n(x(ax, f)); return { c: a.map((q, i) => (q + b[i]) / 2 - ay[i] * 0.06), ax, ay, az: f.map(q => -q), h: [w, 0.06, L / 2] };
}
const pos = [], idx = [];
const vert = p => { pos.push(p[0], p[1], p[2]); return pos.length / 3 - 1; };
const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);
for (const c of cajas) {
  let P;
  if (!c.obb) { const [x0, y0, z0] = c.mn, [x1, y1, z1] = c.mx; P = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]; }
  else { const o = c.obb; P = []; for (const sy of [-1, 1]) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.push([0, 1, 2].map(k => o.c[k] + o.ax[k] * o.h[0] * sx + o.ay[k] * o.h[1] * sy + o.az[k] * o.h[2] * sz)); }
  const v = P.map(vert);
  // arriba (CCW visto desde arriba), abajo y costados
  quad(v[4], v[7], v[6], v[5]); quad(v[0], v[1], v[2], v[3]);
  quad(v[0], v[4], v[5], v[1]); quad(v[1], v[5], v[6], v[2]); quad(v[2], v[6], v[7], v[3]); quad(v[3], v[7], v[4], v[0]);
}
console.log('entrada tris', idx.length / 3);
const cs = 0.12, ch = 0.06;
const t0 = Date.now();
// Cada tramo de escalera tiene que quedar con polígonos encima (Recast a veces los pierde según cómo caen las teselas).
const rampas = (datos.ramps || []).map(r => ({ a: r.a, b: r.b, w: r.w }));
function cobertura(P, I) {
  let falta = [];
  for (const r of rampas) {
    const u = [r.b[0] - r.a[0], r.b[2] - r.a[2]], L = Math.hypot(u[0], u[1]); u[0] /= L; u[1] /= L;
    let n = 0;
    for (let i = 0; i < I.length; i += 3) {
      const c = [0, 1, 2].map(k => (P[I[i] * 3 + k] + P[I[i + 1] * 3 + k] + P[I[i + 2] * 3 + k]) / 3);
      const dx = c[0] - r.a[0], dz = c[2] - r.a[2], t = dx * u[0] + dz * u[1], lat = Math.abs(-dx * u[1] + dz * u[0]);
      if (t > L * 0.2 && t < L * 0.8 && lat < r.w && c[1] > Math.min(r.a[1], r.b[1]) && c[1] < Math.max(r.a[1], r.b[1])) n++;
    }
    if (!n) falta.push(r);
  }
  return falta;
}
let mejor = null;
for (const tileSize of [96, 64, 48, 80, 56, 112, 72, 40, 128, 88, 44, 52, 60, 68, 76, 84, 36, 104, 120]) {
  const r = generateTiledNavMesh(new Float32Array(pos), new Uint32Array(idx), {
    cs, ch, tileSize, walkableSlopeAngle: 46, walkableHeight: Math.ceil(1.75 / ch), walkableClimb: Math.floor(0.34 / ch), walkableRadius: Math.ceil(0.32 / cs),
    maxEdgeLen: 12 / cs, maxSimplificationError: 1.1, minRegionArea: 6, mergeRegionArea: 20, maxVertsPerPoly: 6, detailSampleDist: 6, detailSampleMaxError: 1,
  });
  if (!r.success) continue;
  const [P, I] = getNavMeshPositionsAndIndices(r.navMesh);
  const falta = cobertura(P, I);
  console.log('tesela', tileSize, 'tramos sin malla', falta.length);
  if (!mejor || falta.length < mejor.falta.length) mejor = { P, I, falta, tileSize };
  if (!falta.length) break;
}
const { P, I } = mejor;
console.log('elegida tesela', mejor.tileSize, 'faltan', mejor.falta.map(r => r.a.map(v => v.toFixed(1)).join(',')).join(' | ') || 'ninguno');
console.log('navmesh tris', I.length / 3, 'verts', P.length / 3, 's', ((Date.now() - t0) / 1000).toFixed(1));
const v = Array.from(P, x => Math.round(x * 1000) / 1000);
const p = []; for (let i = 0; i < I.length; i += 3) p.push([I[i], I[i + 1], I[i + 2]]);
// Por tesela (Godot une las teselas por el borde con edge_connection_margin; adentro de cada una las aristas son compartidas)
{
  let mnx = Infinity, mnz = Infinity; for (let i = 0; i < pos.length; i += 3) { mnx = Math.min(mnx, pos[i]); mnz = Math.min(mnz, pos[i + 2]); }
  const lado = mejor.tileSize * cs, teselas = new Map(); let cruzan = 0;
  for (const t of p) {
    const ks = t.map(i => [Math.floor((v[i * 3] - mnx + 1e-4) / lado), Math.floor((v[i * 3 + 2] - mnz + 1e-4) / lado)]);
    const cx = (v[t[0] * 3] + v[t[1] * 3] + v[t[2] * 3]) / 3, cz = (v[t[0] * 3 + 2] + v[t[1] * 3 + 2] + v[t[2] * 3 + 2]) / 3;
    const k = Math.floor((cx - mnx) / lado) + ',' + Math.floor((cz - mnz) / lado);
    if (ks.some(q => Math.abs(q[0] - ks[0][0]) > 1 || Math.abs(q[1] - ks[0][1]) > 1)) cruzan++;
    if (!teselas.has(k)) teselas.set(k, { mapa: new Map(), v: [], p: [] });
    const T = teselas.get(k);
    T.p.push(t.map(i => { if (!T.mapa.has(i)) { T.mapa.set(i, T.v.length / 3); T.v.push(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]); } return T.mapa.get(i); }));
  }
  const out = [...teselas.values()].map(T => ({ v: T.v, p: T.p }));
  fs.writeFileSync(sal, JSON.stringify(out));
  console.log('teselas', out.length, 'triángulos raros', cruzan);
}
