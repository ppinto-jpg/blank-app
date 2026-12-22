// Arma juego/datos/plano.json (fichas del recorrido) con el modelo CAD AG-01: node fichas.mjs cad.json ../juego/datos/plano.json
import fs from 'fs'; const [, , a, b] = process.argv, d = JSON.parse(fs.readFileSync(a)), r = (x) => Math.round(x * 100) / 100, F = [];
for (const p of d.prims) {
  const B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], pon = (x, y, z, m = 0) => { const q = [x - 65, z, -y]; for (let i = 0; i < 3; i++) { B[i] = Math.min(B[i], q[i] - m); B[i + 3] = Math.max(B[i + 3], q[i] + m); } };
  const caja = (x, y, z) => { for (const i of x) for (const j of y) for (const k of z) pon(i, j, k); };
  if (p.t === 'mesh') for (let i = 0; i < p.v.length; i += 3) pon(p.v[i], p.v[i + 1], p.v[i + 2]);
  else if (p.t === 'box') caja([p.c[0] - p.s[0] / 2, p.c[0] + p.s[0] / 2], [p.c[1] - p.s[1] / 2, p.c[1] + p.s[1] / 2], [p.c[2] - p.s[2] / 2, p.c[2] + p.s[2] / 2]);
  else if (p.t === 'cyl') { pon(...p.a, p.r); pon(...p.b, p.r); } else if (p.t === 'clip' || p.t === 'frustum') caja(p.x, p.y.map((y) => Math.max(-10, Math.min(10, y))), p.z);
  else if (p.t === 'hplate') caja(p.x, [-10, 10], [p.z - 0.05, p.z + 0.05]); else if (p.t === 'plate') for (const q of p.p) { const z = q[2] ?? p.z ?? 0; pon(q[0], q[1], z); if (q.length < 3) { pon(q[0], q[1], z - (p.e ?? 0.1)); } } else for (const q of p.p) pon(...q);
  if (p.t === 'plate' && p.sim !== false && p.p.every((q) => q[1] >= -0.01)) for (const q of p.p) pon(q[0], -q[1], q[2] ?? p.z ?? 0);
  F.push([d.sistemas.indexOf(p.L), p.n || '', p.i || '', B.map(r)]);
}
const L = d.locales.map((l) => ({ c: l.cubierta, n: l.nombre, t: l.tipo, k: l.categoria, o: l.ocupantes, a: l.area_m2, r: l.rect && [r(l.rect[0]), r(l.rect[1]), r(l.rect[2]), r(l.rect[3])] }));
fs.writeFileSync(b, JSON.stringify({ meta: d.meta, dim: d.dimensiones, cubiertas: d.cubiertas_z, sistemas: d.sistemas, piezas: F, locales: L, verificaciones: d.verificaciones.map((v) => [v.norma, v.regla, v.requisito, v.valor, v.estado, v.nota]) })); console.log(F.length, fs.statSync(b).size);
