// Arma datos/paredes.bin.gz: triángulos casi verticales del modelo del buque que hacen de pared.
// Descarta los bajos (escalones, brazolas, zócalos: < 45 cm sobre el piso o la rampa de abajo).
import fs from 'fs'; import zlib from 'zlib';
import { Mundo } from './src/mundo.js';
const mundo = new Mundo(JSON.parse(fs.readFileSync('datos/colisiones.json')));
const T = new Float32Array(fs.readFileSync('/home/claude/paredes.f32').buffer.slice(0));
const n = T.length / 9; let guardo = [], bajos = 0;
for (let i = 0; i < n; i++) {
  const o = i * 9;
  const ys = [T[o + 1], T[o + 4], T[o + 7]], top = Math.max(...ys), bot = Math.min(...ys);
  const cx = (T[o] + T[o + 3] + T[o + 6]) / 3, cz = (T[o + 2] + T[o + 5] + T[o + 8]) / 3;
  // punto más alto del triángulo (para medir la altura sobre el piso)
  const k = ys.indexOf(top); const px = T[o + k * 3] * 0.8 + cx * 0.2, pz = T[o + k * 3 + 2] * 0.8 + cz * 0.2;
  const r = mundo.rayo([px, top + 0.02, pz], [0, -1, 0], 3);
  const piso = r && r.n[1] > 0.5 ? top + 0.02 - r.t : null;
  if (piso !== null && top - piso < 0.45 && bot >= piso - 0.6) { bajos++; continue; }
  guardo.push(i);
}
// Agrupar por pieza (triángulos que comparten vértices) y descartar postes finos y objetos chicos.
{
  const clave = (i, v) => [0, 1, 2].map(a => Math.round(T[i * 9 + v * 3 + a] * 200)).join(',');
  const idv = new Map(); const padre = [];
  const raiz = a => { while (padre[a] !== a) { padre[a] = padre[padre[a]]; a = padre[a]; } return a; };
  const tv = guardo.map(i => [0, 1, 2].map(v => { const k = clave(i, v); let id = idv.get(k); if (id === undefined) { id = padre.length; padre.push(id); idv.set(k, id); } return id; }));
  for (const [a, b, c] of tv) { const ra = raiz(a); padre[raiz(b)] = ra; padre[raiz(c)] = ra; }
  const caja = new Map();
  guardo.forEach((i, j) => { const r = raiz(tv[j][0]); let bx = caja.get(r); if (!bx) caja.set(r, bx = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    for (let v = 0; v < 3; v++) for (let a = 0; a < 3; a++) { const x = T[i * 9 + v * 3 + a]; bx[a] = Math.min(bx[a], x); bx[a + 3] = Math.max(bx[a + 3], x); } });
  let finos = 0, chicos = 0;
  guardo = guardo.filter((i, j) => {
    const b = caja.get(raiz(tv[j][0])), dx = b[3] - b[0], dy = b[4] - b[1], dz = b[5] - b[2];
    if (dx < 0.12 && dz < 0.12) { finos++; return false; }
    if (Math.max(dx, dy, dz) < 0.35) { chicos++; return false; }
    return true;
  });
  console.log('piezas', caja.size, 'tris de postes finos', finos, 'de objetos chicos', chicos);
}
// Cuantizar a cm relativo al mínimo y soldar vértices
let mn = [Infinity, Infinity, Infinity];
for (const i of guardo) for (let v = 0; v < 3; v++) for (let a = 0; a < 3; a++) mn[a] = Math.min(mn[a], T[i * 9 + v * 3 + a]);
const mapa = new Map(), verts = [], idx = new Uint32Array(guardo.length * 3);
guardo.forEach((i, j) => { for (let v = 0; v < 3; v++) {
  const q = [0, 1, 2].map(a => Math.round((T[i * 9 + v * 3 + a] - mn[a]) * 100));
  const key = q.join(','); let id = mapa.get(key); if (id === undefined) { id = verts.length; mapa.set(key, id); verts.push(q); }
  idx[j * 3 + v] = id; } });
const cab = new Float32Array([mn[0], mn[1], mn[2], verts.length, guardo.length]);
const V = new Int16Array(verts.length * 3); verts.forEach((q, i) => V.set(q, i * 3));
// índices como deltas zigzag de 32 bits (comprimen mejor)
const D = new Int32Array(idx.length); let prev = 0; for (let i = 0; i < idx.length; i++) { D[i] = idx[i] - prev; prev = idx[i]; }
const buf = Buffer.concat([Buffer.from(cab.buffer), Buffer.from(V.buffer), Buffer.alloc((4 - V.byteLength % 4) % 4), Buffer.from(D.buffer)]);
fs.writeFileSync('datos/paredes.bin.gz', zlib.gzipSync(buf, { level: 9 }));
console.log('paredes', guardo.length, 'descartados bajos', bajos, 'verts', verts.length, 'gz', fs.statSync('datos/paredes.bin.gz').size);
