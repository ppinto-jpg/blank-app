// Taller de aspectos: cada uno se arma como una malla pegada al esqueleto del soldado (telas, placas, sombreros), más cabeza y pelaje.
// Medidas en metros sobre la pose en T: el personaje mira a +Z, la izquierda es +X.
import { THREE, V, C, G, clamp, lerp, suave } from './base.js';
import { Modelos } from './carga.js';
import { matTraje, matCabeza, matPelo } from './materiales.js';
const { sin, cos, abs, max, min, PI, hypot, atan2, floor, sign, sqrt } = Math, NC = ['pos', 'nor', 'col', 'mrb', 'extra', 'si', 'sw'];
// tipo: 0 duro, 1 tela, 2 cuero, 3 paño liso, 4 tweed, 9 tela del color del equipo, 10 duro del color del equipo
export const mt = (hex, r = 0.85, t = 1, m = 0, b = 0) => { const c = new THREE.Color(hex); return { c: [c.r, c.g, c.b], r, t, m, b }; };
const EQ = { c: [1, 1, 1], r: 0.8, t: 9, m: 0, b: 0 }, EQD = { c: [1, 1, 1], r: 0.35, t: 10, m: 0, b: 0 };
const lado = (x) => (x >= 0 ? '_L' : '_R'), H = {};
const ES = [['hips', 0.93], ['spine_001', 1.05], ['spine_002', 1.18], ['spine_003', 1.33], ['neck', 1.52], ['head', 1.6]];
export const pTorso = (p) => { let i = 0; while (i < ES.length - 1 && p.y > ES[i + 1][1]) i++; if (p.y <= ES[0][1] || i === ES.length - 1) return [[ES[i][0], 1]]; const t = suave(ES[i][1], ES[i + 1][1], p.y); return [[ES[i][0], 1 - t], [ES[i + 1][0], t]]; };
// polleras y capas: arriba siguen a la cadera y abajo se reparten entre las dos piernas
export const pFalda = (p) => { if (p.y > 0.95) return pTorso(p); const t = suave(0.95, 0.62, p.y) * 0.8, l = suave(-0.13, 0.13, p.x), k = suave(0.62, 0.3, p.y) * 0.45; return [['hips', 1 - t], ['thigh_L', t * l * (1 - k)], ['thigh_R', t * (1 - l) * (1 - k)], [l > 0.5 ? 'shin_L' : 'shin_R', t * k]]; };
export const pManga = (p) => { const x = abs(p.x), s = lado(p.x); if (x < 0.15) return pTorso(p); if (x < 0.24) { const t = suave(0.15, 0.24, x); return [['shoulder' + s, 1 - t], ['upper_arm' + s, t]]; } if (x < 0.42) return [['upper_arm' + s, 1]]; if (x < 0.51) { const t = suave(0.42, 0.51, x); return [['upper_arm' + s, 1 - t], ['forearm' + s, t]]; } if (x < 0.71) return [['forearm' + s, 1]]; const t = suave(0.71, 0.77, x); return [['forearm' + s, 1 - t], ['hand' + s, t]]; };
export const pPierna = (p) => { const s = lado(p.x), y = p.y; if (y > 0.93) return [['hips', 1]]; if (y > 0.8) { const t = suave(0.93, 0.8, y); return [['hips', 1 - t], ['thigh' + s, t]]; } if (y > 0.58) return [['thigh' + s, 1]]; if (y > 0.48) { const t = suave(0.58, 0.48, y); return [['thigh' + s, 1 - t], ['shin' + s, t]]; } if (y > 0.16) return [['shin' + s, 1]]; const t = suave(0.16, 0.08, y); return [['shin' + s, 1 - t], ['foot' + s, t]]; };
const ruidoA = (a, b) => { const s = sin(a * 127.1 + b * 311.7) * 43758.5453; return s - floor(s); };

// rejilla de (nu+1)×(nv+1) puntos; con grosor se vuelve una cáscara cerrada
export function rejilla(nu, nv, f, { grosor = 0, junta = false } = {}) {
  const P = [], N = [], I = [], w = nu + 1, id = (i, j) => j * w + i; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv));
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = P[id(junta && !i ? nu - 1 : max(0, i - 1), j)], b = P[id(junta && i === nu ? 1 : min(nu, i + 1), j)], c = P[id(i, max(0, j - 1))], d = P[id(i, min(nv, j + 1))], n = b.clone().sub(a).cross(d.clone().sub(c)); if (n.lengthSq() < 1e-14) n.copy(P[id(i, j)]).sub(P[id(floor(nu / 2), floor(nv / 2))]); N.push(n.normalize()); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = id(i, j), b = a + 1, c = a + w, d = c + 1; I.push(a, b, c, b, d, c); }
  if (grosor) { const k = P.length; for (let i = 0; i < k; i++) { P.push(P[i].clone().addScaledVector(N[i], -grosor)); N.push(N[i].clone().negate()); } const m = I.length; for (let i = 0; i < m; i += 3) I.push(I[i] + k, I[i + 2] + k, I[i + 1] + k); const bor = (l, inv) => { const o = P.length; for (const q of l) { const a = P[q], b = P[q + k], n = N[q].clone(); P.push(a.clone(), b.clone()); N.push(n, n.clone().negate()); } for (let i = 0; i < l.length - 1; i++) { const a = o + i * 2; if (inv) I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); else I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }; const F = (n, g) => Array.from({ length: n + 1 }, (_, i) => g(i)); bor(F(nu, (i) => id(i, 0)), true); bor(F(nu, (i) => id(i, nv)), false); if (!junta) { bor(F(nv, (j) => id(0, j)), false); bor(F(nv, (j) => id(nu, j)), true); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap((p) => [p.x, p.y, p.z]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N.flatMap((p) => [p.x, p.y, p.z]), 3)); g.setIndex(I); return g;
}
export const elip = (rx, ry, rz, q = 1) => new THREE.SphereGeometry(1, max(8, Math.round(28 * q)), max(6, Math.round(20 * q))).scale(rx, ry, rz);

// contorno medido del cuerpo: radio por altura y ángulo, para que la ropa calce sin atravesarse
function contorno(filtro, eje) {
  const m = fuente('LOD0'), p = m.geometry.attributes.position, u = m.geometry.attributes.uv, nt = 48, na = 32, T = eje.t1 - eje.t0, R = Array.from({ length: nt + 1 }, () => new Float32Array(na));
  // se recorre toda la superficie de cada triángulo, no solo sus vértices
  const I = m.geometry.index, A = V(), B = V(), D = V(), q = V(), N = 6; for (let i = 0; i < I.count; i += 3) {
    const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2), k = Math.round(u.getX(a)); A.fromBufferAttribute(p, a); if (!filtro(A, k)) continue; B.fromBufferAttribute(p, b); D.fromBufferAttribute(p, c);
    for (let x = 0; x <= N; x++) for (let y = 0; y <= N - x; y++) { q.set(0, 0, 0).addScaledVector(A, x / N).addScaledVector(B, y / N).addScaledVector(D, 1 - (x + y) / N); const [t, an, r] = eje.a(q), j = Math.round((t - eje.t0) / T * nt); if (j < 0 || j > nt) continue; const w = ((Math.round(an / (2 * PI) * na) % na) + na) % na; R[j][w] = max(R[j][w], r); }
  }
  for (let v = 0; v < 6; v++) for (let j = 0; j <= nt; j++) for (let k = 0; k < na; k++) if (!R[j][k]) { let s = 0, n = 0; for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const x = R[j + a]?.[(k + b + na) % na]; if (x) { s += x; n++; } } if (n) R[j][k] = s / n; }
  { const Q = R.map((f) => f.slice()); for (let j = 0; j <= nt; j++) for (let k = 0; k < na; k++) R[j][k] = max(Q[j][k], Q[j][(k + 1) % na] * 0.985, Q[j][(k + na - 1) % na] * 0.985, Q[max(0, j - 1)][k] * 0.985, Q[min(nt, j + 1)][k] * 0.985); }
  for (let v = 0; v < 2; v++) { const Q = R.map((f) => f.slice()); for (let j = 0; j <= nt; j++) for (let k = 0; k < na; k++) R[j][k] = max(Q[j][k] * 0.98, (Q[j][k] * 2 + Q[j][(k + 1) % na] + Q[j][(k + na - 1) % na] + Q[max(0, j - 1)][k] + Q[min(nt, j + 1)][k]) / 6); }
  const rd = (t, a) => { const y = clamp((t - eje.t0) / T * nt, 0, nt - 0.001), j = floor(y), x = ((a / (2 * PI) * na) % na + na) % na, k = floor(x), fy = y - j, fx = x - k, k2 = (k + 1) % na; return lerp(lerp(R[j][k], R[j][k2], fx), lerp(R[j + 1][k], R[j + 1][k2], fx), fy); };
  return { r: rd, en: (t, a, o = 0) => eje.p(t, a, rd(t, a) + o) };
}
function fuente(n) { let r; Modelos.soldado.scene.traverse((o) => { if (o.isSkinnedMesh && o.name === n) r = o; }); return r; }
const hull = (k) => H[k] || (H[k] = k === 'torso' ? contorno((q, t) => (t === 1 || t === 0) && abs(q.x) < (q.y > 1.32 ? 0.158 : 0.19) && q.y > 0.8, { t0: 0.86, t1: 1.52, a: (q) => [q.y, atan2(q.x, q.z + 0.012), hypot(q.x, q.z + 0.012)], p: (t, a, r) => V(sin(a) * r, t, cos(a) * r - 0.012) })
  : k[0] === 'b' ? ((s) => contorno((q, t) => t === 1 && q.x * s > 0.19, { t0: 0.19, t1: 0.75, a: (q) => [q.x * s, atan2(q.z + 0.068, q.y - 1.441), hypot(q.z + 0.068, q.y - 1.441)], p: (t, a, r) => V(t * s, 1.441 + cos(a) * r, -0.068 + sin(a) * r) }))(k === 'bL' ? 1 : -1)
    : ((s) => contorno((q, t) => (t === 0 || t === 9) && q.x * s > 0.005 && q.y < 0.92 && (t === 0 || q.y > 0.13), { t0: 0.02, t1: 0.9, a: (q) => [q.y, atan2(q.x - 0.089 * s, q.z), hypot(q.x - 0.089 * s, q.z)], p: (t, a, r) => V(0.089 * s + sin(a) * r, t, cos(a) * r) }))(k === 'pL' ? 1 : -1));

export class Traje {
  constructor(nivel) { this.nivel = nivel; this.q = nivel === 0 ? 1 : nivel === 'brazos' ? 0.9 : 0.5; this.hs = fuente('LOD0').skeleton.bones.map((b) => b.name); this.a = {}; this.p = {}; for (const o of [this.a, this.p]) { for (const k of NC) o[k] = []; o.idx = []; o.n = 0; } }
  hueso(n) { return this.hs.indexOf('DEF-' + n); }
  _pon(o, geo, mat, w) {
    const P = geo.attributes.position, N = geo.attributes.normal, I = geo.index, b = o.n, q = V(), fn = typeof mat === 'function', fw = typeof w === 'function', wf = fw ? null : [[w, 1]];
    for (let i = 0; i < P.count; i++) { q.set(P.getX(i), P.getY(i), P.getZ(i)); const m = fn ? mat(q, i) : mat; o.pos.push(q.x, q.y, q.z); o.nor.push(N.getX(i), N.getY(i), N.getZ(i)); o.col.push(...m.c); o.mrb.push(m.m, m.r, m.b); o.extra.push(m.t, m.l || 0, m.d || 0); const l = fw ? w(q) : wf; for (let k = 0; k < 4; k++) { o.si.push(l[k] ? max(0, this.hueso(l[k][0])) : 0); o.sw.push(l[k] ? l[k][1] : 0); } }
    if (I) for (let i = 0; i < I.count; i++) o.idx.push(I.getX(i) + b); else for (let i = 0; i < P.count; i++) o.idx.push(i + b); o.n += P.count; return this;
  }
  // pieza suelta: rígida a un hueso o repartida con una función de pesos
  pieza(geo, mat, w, p = null, r = null, pelo = false) { if (p || r) { geo = geo.clone().applyMatrix4(new THREE.Matrix4().compose(p || V(), new THREE.Quaternion().setFromEuler(new THREE.Euler(r?.x || 0, r?.y || 0, r?.z || 0, 'YXZ')), V(1, 1, 1))); } return this._pon(pelo ? this.p : this.a, geo, mat, w); }
  // el mismo elemento a los dos lados
  par(f) { f(1); f(-1); return this; }
  // partes del cuerpo original: 0 pantalón, 1 chaqueta, 7 cara, 8 guantes, 9 botas, 12 cinto, 13 radio…
  base(partes, mat, { inflar = 0, si = null, pelo = false, nor = 0 } = {}) {
    const m = fuente(this.nivel === 0 ? 'LOD0' : this.nivel === 'brazos' ? 'Brazos' : 'LOD1'), g = m.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, S = g.attributes.skinIndex, W = g.attributes.skinWeight, I = g.index, o = pelo ? this.p : this.a, mapa = new Map(), fn = typeof mat === 'function', q = V(), ve = (i) => {
      let r = mapa.get(i); if (r !== undefined) return r; r = o.n++; mapa.set(i, r); q.set(P.getX(i), P.getY(i), P.getZ(i)); const M = fn ? mat(q) : mat; o.pos.push(q.x + N.getX(i) * inflar, q.y + N.getY(i) * inflar, q.z + N.getZ(i) * inflar); o.nor.push(N.getX(i), N.getY(i), N.getZ(i)); o.col.push(...M.c); o.mrb.push(M.m, M.r, M.b); o.extra.push(M.t, M.l || 0, M.d || 0); for (const e of ['X', 'Y', 'Z', 'W']) { o.si.push(S['get' + e](i)); o.sw.push(W['get' + e](i)); } return r; };
    for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2); if (!partes.includes(Math.round(U.getX(a)))) continue; if (si && !si(q.set(P.getX(a), P.getY(a), P.getZ(a)))) continue; const x = ve(a), y = ve(b), z = ve(c); o.idx.push(x, y, z); } return this;
  }
  // banda de tela o placa que calza sobre el torso, un brazo o una pierna
  banda(h, t0, t1, mat, { off = 0.02, a0 = 0, a1 = 2 * PI, grosor = 0.006, nu = 40, nv = 0, w = null, def = null, pelo = false } = {}) {
    const B = hull(h), cerrada = a1 - a0 > 6.28, o = typeof off === 'function' ? off : () => off, W = w || (h === 'torso' ? pTorso : h[0] === 'b' ? pManga : pPierna), inv = h !== 'bR'; nu = max(6, Math.round(nu * this.q * min(1, (a1 - a0) / 4 + 0.25))); nv = max(2, Math.round((nv || abs(t1 - t0) / 0.025) * this.q));
    const f = (u, v) => { const a = lerp(a0, a1, inv ? u : 1 - u), t = lerp(t0, t1, v), p = B.en(t, a, o(t, a)); return def ? def(p, t, a) : p; }; return this.pieza(rejilla(nu, nv, f, { grosor, junta: cerrada }), mat, W, null, null, pelo);
  }
  // correa cruzada: corta el torso con un plano inclinado
  cincha(k, y0, ancho, off, mat) { const B = hull('torso'), n = Math.round(56 * this.q); return this.pieza(rejilla(n, 2, (u, v) => { const a = u * 2 * PI; let r = 0.15, y = y0; for (let i = 0; i < 6; i++) { y = clamp(y0 + k * sin(a) * r, 0.9, 1.515); r = lerp(r, B.r(y, a) + off, 0.8); } const l = hypot(1, k), d = (v - 0.5) * ancho; return V(sin(a) * r - d * k / l, y + d / l, cos(a) * r - 0.012); }, { grosor: 0.004, junta: true }), mat, pTorso); }
  // pollera o capa: baja desde el torso abriéndose, con pliegues
  falda(y0, y1, r0, r1, mat, { a0 = 0, a1 = 2 * PI, plie = 0.012, np = 9, grosor = 0.006, nu = 72, aplana = 0.8, dz = 0, w = pFalda, nv = 0 } = {}) { const B = hull('torso'), Y = min(y0, 1.5); return this.pieza(rejilla(Math.round(nu * this.q), max(4, Math.round((nv || (y0 - y1) / 0.035) * this.q)), (u, v) => { const a = lerp(a0, a1, u), y = lerp(y1, y0, v), t = 1 - v, m = y > 0.9 ? B.r(clamp(y, 0.9, 1.5), a) : B.r(0.9, a), c = lerp(r0, r1, t ** 0.85) / hypot(sin(a), cos(a) / aplana), r = max(m + 0.012 + r0 * 0.12, c) + sin(a * np + sin(a * 3) * 1.3) * plie * suave(0, 0.5, t) + sin(a * np * 2.3 + 1) * plie * 0.35 * t; return V(sin(a) * r, y, cos(a) * r - 0.012 + dz * t); }, { grosor, junta: a1 - a0 > 6.28 }), mat, w); }
  // manga ancha: cae por debajo del brazo
  manga(x0, x1, o0, o1, cae, mat, plie = 0.006) { return this.par((s) => this.banda(s > 0 ? 'bL' : 'bR', x0, x1, mat, { off: (t, a) => { const u = clamp((t - x0) / (x1 - x0), 0, 1); return lerp(o0, o1, u) + cae * u * u * max(0, -cos(a)) + sin(a * 5 + t * 30) * plie * u; }, grosor: 0.006, nu: 44 })); }
  brazal(mat = EQ, x0 = 0.27, x1 = 0.335, off = 0.014) { return this.par((s) => this.banda(s > 0 ? 'bL' : 'bR', x0, x1, mat, { off, grosor: 0.004, nv: 3 })); }
  // galera de sombreros: anillos [y, rx, rz adelante, rz atrás, dz]
  copa(an, mat, nv = 24, pelo = false, w = 'head', nu = 48) { return this.pieza(rejilla(Math.round(nu * this.q), max(3, Math.round(nv * this.q)), (u, v) => { const x = v * (an.length - 1), i = min(an.length - 2, floor(x)), t = x - i, A = an[i], B = an[i + 1], a = u * 2 * PI, k = (n) => lerp(A[n], B[n], t); return V(sin(a) * k(1), k(0), cos(a) * (cos(a) > 0 ? k(2) : k(3)) + (k(4) || 0)); }, { junta: true }), mat, w, null, null, pelo); }
  visera(y, r0x, r0z, sale, cae, mat, ang = 1.15, dz = 0) { return this.pieza(rejilla(Math.round(24 * this.q), 4, (u, v) => { const a = lerp(-ang, ang, u), k = cos(a / ang * PI / 2) ** 0.6, s = (1 - v) * sale * k; return V(sin(a) * (r0x + s * 0.7), y - (1 - v) * cae * k, cos(a) * (r0z + s) + dz); }, { grosor: 0.004 }), mat, 'head'); }
  boton(p, mat, w = pTorso, r = 0.009) { return this.pieza(elip(r, r, r * 0.6, 0.3), mat, w, p); }
  en(h, t, a, o) { return hull(h).en(t, a, o); }
  _geo(o, brazos) {
    if (!o.n) return null; let I = o.idx; if (brazos) { const ok = new Uint8Array(o.n), ar = new Set(this.hs.map((n, i) => (/upper_arm|forearm|hand|f_|thumb/.test(n) ? i : -1))); for (let i = 0; i < o.n; i++) { let m = 0, h = 0; for (let k = 0; k < 4; k++) if (o.sw[i * 4 + k] > m) { m = o.sw[i * 4 + k]; h = o.si[i * 4 + k]; } ok[i] = ar.has(h) && abs(o.pos[i * 3]) > 0.3 ? 1 : 0; } I = []; for (let i = 0; i < o.idx.length; i += 3) if (ok[o.idx[i]] && ok[o.idx[i + 1]] && ok[o.idx[i + 2]]) I.push(o.idx[i], o.idx[i + 1], o.idx[i + 2]); if (!I.length) return null; }
    const g = new THREE.BufferGeometry(), at = (n, l, k, T = Float32Array) => g.setAttribute(n, new THREE.BufferAttribute(new T(l), k)); at('position', o.pos, 3); at('normal', o.nor, 3); at('color', o.col, 3); at('mrb', o.mrb, 3); at('extra', o.extra, 3); at('skinIndex', o.si, 4, Uint16Array); at('skinWeight', o.sw, 4); g.setIndex(new THREE.BufferAttribute(o.n > 65535 ? new Uint32Array(I) : new Uint16Array(I), 1)); g.computeBoundingSphere(); return g;
  }
}
// cabeza humana lista para el esqueleto; tapa: altura del sombrero, para que el pelo no lo atraviese
const _cab = {};
export function cabezaDe(nombre, tapa = 9, sinPelo = false) {
  const cl = nombre + tapa + sinPelo; if (_cab[cl]) return _cab[cl]; const m = Modelos.cabezas.scene.getObjectByName(nombre), g = m.geometry.clone(), P = g.attributes.position, T = g.attributes._tipo, hs = fuente('LOD0').skeleton.bones.map((b) => b.name), n = P.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), I = [], J = g.index;
  for (let i = 0; i < n; i++) pTorso({ y: P.getY(i) + 0.015 }).forEach(([h, w], k) => { si[i * 4 + k] = hs.indexOf('DEF-' + h); sw[i * 4 + k] = w; }); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  for (let i = 0; i < J.count; i += 3) { const a = J.getX(i), b = J.getX(i + 1), c = J.getX(i + 2), pe = T.getX(a) > 1.5 && T.getX(a) < 2.5; if (pe && (sinPelo || max(P.getY(a), P.getY(b), P.getY(c)) > tapa)) continue; I.push(a, b, c); } g.setIndex(I); return (_cab[cl] = { geo: g, mapa: m.material.map });
}
export { EQ, EQD, G, V, C };
