// Arma el buque OBT 12000 desde las medidas del plano AG-V04 (arreglo general, P. Pinto).
// Coordenadas del plano: x = 0,7·Fr (m, hacia proa), z = transversal (+ estribor), y = altura sobre LB.
// En el juego x se corre X0 para centrar el buque. Todo es geometría de cajas: lo que se ve es lo que choca.
// Salidas: assets/buque.glb (mallas Buque, Vidrios, Rompibles), datos/colisiones.json, datos/paredes.bin.gz (vacío).
import fs from 'fs'; import zlib from 'zlib';

const X0 = 65;
const D = { lb: 0, df: 1.33, plat: 6.70, ppal: 11.83, A: 14.93, B: 18.03, C: 21.13, botes: 24.23, naveg: 27.33, techo: 30.43, castillo: 14.73 };
const CALADO = 8.60;
const LOSA = 0.25;          // espesor de cubiertas
const T = 0.14;             // espesor de mamparos livianos
const TC = 0.3;             // espesor de mamparos de acero / costados

// ---------------- colores (sRGB → lineal) ----------------
const hex = h => [0, 2, 4].map(i => Math.pow(parseInt(h.slice(1 + i, 3 + i), 16) / 255, 2.2));
const C = {
  tambor: hex('#b3261e'), silla: hex('#5a4634'), almohada: hex('#e8e4d8'), manta: hex('#3f5d7a'), alfombra: hex('#7a4b3a'),
  lavabo: hex('#f2f2ee'), extintor: hex('#c8201a'), cocina: hex('#55585c'), sillon: hex('#6b2f2f'), lamparaMesa: hex('#f0d27a'),
  casco: hex('#2e4257'), fondo: hex('#8f2f25'), franja: hex('#1d2127'), cubierta: hex('#6f8068'), cubSup: hex('#9aa19c'),
  casa: hex('#ebebe6'), casaInt: hex('#d6ccb6'), piso: hex('#b39b72'), pisoSM: hex('#858a8e'), pisoBod: hex('#6d6052'),
  smPared: hex('#b8c3b6'), bodPared: hex('#9da3a6'), brazola: hex('#4f6a55'), tapa: hex('#3e5d47'), baranda: hex('#e2b93b'),
  escalon: hex('#7d8288'), escaleraAm: hex('#e0b23a'), madera: hex('#9a6b3e'), cama: hex('#5a7fa6'), mueble: hex('#8b7355'),
  maquina: hex('#4b7a8c'), maquinaOsc: hex('#38535e'), grua: hex('#d9ac2e'), chimenea: hex('#3b3f45'), banda: hex('#4aa3d8'),
  oscuro: hex('#2a2d31'), pasilloPiso: hex('#7f8f88'), consola: hex('#3d4650'), techoInt: hex('#efece4'), lampara: hex('#fff6d8'), saco: hex('#b8a47a'),
  bote: hex('#f07a22'), tubo: hex('#c7562e'), rojo: hex('#b83b2e'), verde: hex('#3f7a4f'), vidrio: hex('#9fd3e8'),
};
const CONT = ['#a8392c', '#2f5e8c', '#3c7a4d', '#c76b2a', '#d9d9d0', '#7c8288', '#c9a23a', '#5b4a8a', '#2f7f86'].map(hex);

// ---------------- geometría ----------------
class Geo {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.uv = []; this.uv2 = []; this.idx = []; }
  get nv() { return this.pos.length / 3; }
  quadAuto(P, n, col, ao, luz, id = 0) {
    const a = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], b = [P[3][0] - P[0][0], P[3][1] - P[0][1], P[3][2] - P[0][2]];
    const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    if (c[0] * n[0] + c[1] * n[1] + c[2] * n[2] < 0) { P = [...P].reverse(); ao = [...ao].reverse(); }
    this.quad(P, n, col, ao, luz, id);
  }
  quad(P, n, col, ao, luz, id = 0) {
    const b = this.nv;
    for (let i = 0; i < 4; i++) {
      this.pos.push(...P[i]); this.nor.push(...n); this.col.push(col[0], col[1], col[2]);
      this.uv.push(ao[i], luz); this.uv2.push(id, 0);
    }
    this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
}
const GODOT = !!process.env.GODOT;   // variante para Godot: cada vidrio y cada rompible es un nodo aparte
const GEO = { Buque: new Geo(), Vidrios: new Geo(), Rompibles: new Geo() };
const geo = k => GEO[k] || (GEO[k] = new Geo());

// Zonas interiores (para la luz propia) y compartimentos inundables
const INTERIOR = [];
const interior = (mn, mx, luz = 1) => INTERIOR.push({ mn, mx, luz });
function luzEn(p) {
  let l = 0;
  for (const z of INTERIOR) if (p[0] > z.mn[0] && p[0] < z.mx[0] && p[1] > z.mn[1] && p[1] < z.mx[1] && p[2] > z.mn[2] && p[2] < z.mx[2]) l = Math.max(l, z.luz);
  return l;
}

const COL = { walls: [], ramps: [], ladders: [] };
const R2 = v => Math.round(v * 1000) / 1000;
const SX = x => R2(x - X0);

// Caja eje-alineada: visual + colisión.
function caja(mn, mx, col, o = {}) {
  if (mx[0] - mn[0] < 1e-3 || mx[1] - mn[1] < 1e-3 || mx[2] - mn[2] < 1e-3) return -1;
  let idx = -1;
  if (o.col !== false) {
    idx = COL.walls.length;
    COL.walls.push({ b: [SX(mn[0]), SX(mx[0]), R2(mn[1]), R2(mx[1]), R2(mn[2]), R2(mx[2])], k: o.k || '' });
  }
  if (o.vis !== false) cajaVis(mn, mx, col, o);
  return idx;
}
function cajaVis(mn, mx, col, o = {}) {
  const g = geo(o.geo || 'Buque');
  const [x0, y0, z0] = mn, [x1, y1, z1] = mx;
  const caras = o.caras || 'xXyYzZ';
  const aoPared = o.ao ?? 0.45;
  const F = (P, n, esPared) => {
    if (o.sinCaraAbajo && n[1] < 0) return;
    const c = [(P[0][0] + P[2][0]) / 2, (P[0][1] + P[2][1]) / 2, (P[0][2] + P[2][2]) / 2];
    let luz = o.luz ?? luzEn([c[0] + n[0] * 0.08, c[1] + n[1] * 0.08, c[2] + n[2] * 0.08]);
    if (luz > 0 && luz <= 1.01) luz *= n[1] > 0.5 ? 1.0 : n[1] < -0.5 ? 0.6 : Math.abs(n[0]) > 0.5 ? 0.84 : 0.7;
    const ao = P.map(p => esPared ? (p[1] <= y0 + 1e-6 ? 0.3 : 1) : (n[1] < 0 ? 0.75 : 1));
    g.quad(P.map(p => [SX(p[0]), R2(p[1]), R2(p[2])]), n, col, ao, luz, o.id || 0);
  };
  if (caras.includes('Y')) F([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], [0, 1, 0]);
  if (caras.includes('y')) F([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
  const alta = y1 - y0 > 0.5;
  if (caras.includes('X')) F([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0], alta);
  if (caras.includes('x')) F([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], alta);
  if (caras.includes('Z')) F([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], alta);
  if (caras.includes('z')) F([[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]], [0, 0, -1], alta);
}
// Caja orientada en planta (rotada alrededor de Y): de (xa,za) a (xb,zb), con medio espesor e.
function cajaRot(xa, za, xb, zb, e, y0, y1, col, o = {}) {
  const dx = xb - xa, dz = zb - za, L = Math.hypot(dx, dz);
  if (L < 1e-3) return;
  const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
  const P = [[xa + nx * e, za + nz * e], [xb + nx * e, zb + nz * e], [xb - nx * e, zb - nz * e], [xa - nx * e, za - nz * e]];
  const g = geo(o.geo || 'Buque');
  const q = (pts, n, pared) => {
    const c = pts.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4, s[2] + p[2] / 4], [0, 0, 0]);
    let luz = o.luz ?? luzEn([c[0] + n[0] * 0.08, c[1] + n[1] * 0.08, c[2] + n[2] * 0.08]);
    if (luz > 0 && luz <= 1.01) luz *= n[1] > 0.5 ? 1.0 : n[1] < -0.5 ? 0.6 : 0.78;
    g.quadAuto(pts.map(p => [SX(p[0]), R2(p[1]), R2(p[2])]), n.map(R2), col, pts.map(p => pared ? (p[1] <= y0 + 1e-6 ? 0.45 : 1) : 1), luz, o.id || 0);
  };
  const v = (p, y) => [p[0], y, p[1]];
  q([v(P[0], y1), v(P[1], y1), v(P[2], y1), v(P[3], y1)], [0, 1, 0]);
  q([v(P[0], y0), v(P[1], y0), v(P[2], y0), v(P[3], y0)], [0, -1, 0]);
  q([v(P[0], y0), v(P[0], y1), v(P[1], y1), v(P[1], y0)].reverse(), [nx, 0, nz], true);
  q([v(P[2], y0), v(P[2], y1), v(P[3], y1), v(P[3], y0)].reverse(), [-nx, 0, -nz], true);
  q([v(P[1], y0), v(P[1], y1), v(P[2], y1), v(P[2], y0)].reverse(), [ux, 0, uz], true);
  q([v(P[3], y0), v(P[3], y1), v(P[0], y1), v(P[0], y0)].reverse(), [-ux, 0, -uz], true);
  if (o.col !== false) {
    // colisión como rampa "parada": OBB con eje lado = normal, arriba = Y, largo = u
    const cx = (xa + xb) / 2, cz = (za + zb) / 2, cy = (y0 + y1) / 2;
    COL.walls.push({ obb: { c: [SX(cx), R2(cy), R2(cz)], ax: [R2(nx), 0, R2(nz)], ay: [0, 1, 0], az: [R2(-ux), 0, R2(-uz)], h: [R2(e), R2((y1 - y0) / 2), R2(L / 2)] }, k: o.k || '' });
  }
}

// Sólido de dos tapas de cuatro puntos (A y B en el mismo orden): vigas inclinadas, troncos de pirámide, piezas ahusadas.
function solido(A, B, col, o = {}) {
  const g = geo(o.geo || 'Buque'), cen = [...A, ...B].reduce((q, p) => q.map((v, i) => v + p[i] / 8), [0, 0, 0]);
  const cara = P => {
    const u = [0, 1, 2].map(i => P[2][i] - P[0][i]), v = [0, 1, 2].map(i => P[3][i] - P[1][i]), c = [0, 1, 2].map(i => (P[0][i] + P[1][i] + P[2][i] + P[3][i]) / 4);
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const L = Math.hypot(...n); if (L < 1e-7) return;
    n = n.map(q => q / L); if (n.reduce((q, w, i) => q + w * (c[i] - cen[i]), 0) < 0) n = n.map(q => -q);
    let luz = o.luz ?? luzEn(c.map((q, i) => q + n[i] * 0.08)); if (luz > 0 && luz <= 1.01) luz *= n[1] > 0.5 ? 1 : n[1] < -0.5 ? 0.6 : 0.78;
    g.quadAuto(P.map(p => [SX(p[0]), R2(p[1]), R2(p[2])]), n, col, [1, 1, 1, 1], luz, 0);
  };
  cara(A); cara(B); for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; cara([A[i], A[k], B[k], B[i]]); }
}
// Barra recta entre dos puntos cualesquiera, de ancho w (horizontal) y alto h; w2 y h2 en la otra punta.
function barra(a, b, w, h, col, w2 = w, h2 = h) {
  const d = [0, 1, 2].map(i => b[i] - a[i]), L = Math.hypot(...d), u = d.map(q => q / L), H = Math.hypot(u[0], u[2]);
  const l = H > 1e-4 ? [-u[2] / H, 0, u[0] / H] : [1, 0, 0], v = [u[1] * l[2] - u[2] * l[1], u[2] * l[0] - u[0] * l[2], u[0] * l[1] - u[1] * l[0]];
  const T4 = (p, ww, hh) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => p.map((q, e) => q + l[e] * i * ww / 2 + v[e] * k * hh / 2));
  solido(T4(a, w, h), T4(b, w2, h2), col);
}
// tronco de pirámide parado: rectángulos [x0,x1,z0,z1] abajo y arriba
const tronco = (r0, y0, r1, y1, col) => { const q = (r, y) => [[r[0], y, r[2]], [r[1], y, r[2]], [r[1], y, r[3]], [r[0], y, r[3]]]; solido(q(r0, y0), q(r1, y1), col); };

// ---------------- losas con huecos ----------------
const LOSAS = [];   // {y, r:[x0,x1,z0,z1], col, t, k, abajo(color de cielorraso)}
const HUECOS = [];  // {y0,y1 (rango de alturas afectadas), r}
function losa(y, r, col, o = {}) { LOSAS.push({ y, r, col, t: o.t ?? LOSA, k: o.k || 'piso', abajo: o.abajo, sinVis: o.sinVis, solida: o.solida !== false }); }
function hueco(r, y0, y1) { HUECOS.push({ r, y0, y1 }); }
function restar(r, h) {
  if (h[0] >= r[1] || h[1] <= r[0] || h[2] >= r[3] || h[3] <= r[2]) return [r];
  const out = [];
  if (h[0] > r[0]) out.push([r[0], h[0], r[2], r[3]]);
  if (h[1] < r[1]) out.push([h[1], r[1], r[2], r[3]]);
  const xa = Math.max(r[0], h[0]), xb = Math.min(r[1], h[1]);
  if (h[2] > r[2]) out.push([xa, xb, r[2], h[2]]);
  if (h[3] < r[3]) out.push([xa, xb, h[3], r[3]]);
  return out;
}
function cerrarLosas() {
  for (const L of LOSAS) {
    let partes = [L.r];
    for (const h of HUECOS) if (L.y > h.y0 + 0.01 && L.y <= h.y1 + 0.01) partes = partes.flatMap(p => restar(p, h.r));
    for (const p of partes) {
      if (p[1] - p[0] < 0.02 || p[3] - p[2] < 0.02) continue;
      const mn = [p[0], L.y - L.t, p[2]], mx = [p[1], L.y, p[3]];
      if (L.solida) caja(mn, mx, L.col, { k: L.k, vis: false });
      cajaVis(mn, mx, L.col, { caras: 'YxXzZ' });
      cajaVis(mn, mx, L.abajo || C.techoInt, { caras: 'y' });
    }
  }
}

// ---------------- mamparos con aberturas ----------------
// eje 'x': muro a lo largo de x en z=fijo; eje 'z': a lo largo de z en x=fijo.
const VIDRIOS = [];
function muro(eje, fijo, a, b, y0, y1, col, o = {}) {
  const e = (o.t ?? T) / 2;
  const ab = (o.aberturas || []).map(q => ({ ...q, a: Math.max(a, q.a), b: Math.min(b, q.b) })).filter(q => q.b > q.a + 0.05);
  const cortes = [...new Set([a, b, ...ab.flatMap(q => [q.a, q.b])])].sort((p, q) => p - q);
  const mk = (u0, u1, v0, v1) => {
    if (u1 - u0 < 1e-3 || v1 - v0 < 1e-3) return;
    const mn = eje === 'x' ? [u0, v0, fijo - e] : [fijo - e, v0, u0];
    const mx = eje === 'x' ? [u1, v1, fijo + e] : [fijo + e, v1, u1];
    caja(mn, mx, col, { k: o.k, luz: o.luz });
  };
  for (let i = 0; i + 1 < cortes.length; i++) {
    const u0 = cortes[i], u1 = cortes[i + 1], um = (u0 + u1) / 2;
    const aqui = ab.filter(q => q.a < um && q.b > um).sort((p, q) => p.y0 - q.y0);
    let v = y0;
    for (const q of aqui) {
      mk(u0, u1, v, Math.max(v, y0 + q.y0));
      if (q.tipo === 'puerta' && !q.__reg) {
        q.__reg = true;
        const ancho = q.b - q.a;
        if (ancho > 0.7 && ancho < 1.6) PUERTAS.push({ eje, f: R2(eje === 'x' ? fijo : SX(fijo)), a: R2(eje === 'x' ? SX(q.a) : q.a), b: R2(eje === 'x' ? SX(q.b) : q.b), y: R2(y0 + q.y0), h: R2(Math.min(q.y1, y1 - y0) - q.y0 - 0.02), t: R2(o.t ?? T), acero: o.k === 'mamparo' });
      }
      if (q.tipo === 'ventana') {
        const mn = eje === 'x' ? [u0, y0 + q.y0, fijo - 0.03] : [fijo - 0.03, y0 + q.y0, u0];
        const mx = eje === 'x' ? [u1, y0 + q.y1, fijo + 0.03] : [fijo + 0.03, y0 + q.y1, u1];
        const nombre = GODOT ? 'Vidrio_' + VIDRIOS.length : 'Vidrios';
        const iv = geo(nombre).nv;
        cajaVis(mn, mx, C.vidrio, { geo: nombre, luz: 0.2 });
        const ic = caja(mn, mx, C.vidrio, { k: 'vidrio', vis: false });
        COL.walls[ic].v = VIDRIOS.length;
        VIDRIOS.push({ c: ic, v: [iv, geo(nombre).nv - iv] });
      }
      v = Math.max(v, y0 + q.y1);
    }
    mk(u0, u1, v, y1);
  }
}
const PUERTAS = [];
const puerta = (a, ancho = 1.1, alto = 2.1) => ({ a, b: a + ancho, y0: 0, y1: alto, tipo: 'puerta' });
const ventana = (a, ancho = 1.1, y0 = 1.0, y1 = 2.0) => ({ a, b: a + ancho, y0, y1, tipo: 'ventana' });

// ---------------- barandas ----------------
function baranda(eje, fijo, a, b, y, o = {}) {
  if (b - a < 0.05) return;
  const e = 0.03, h = o.alto ?? 1.05;
  const mn = eje === 'x' ? [a, y, fijo - 0.08] : [fijo - 0.08, y, a];
  const mx = eje === 'x' ? [b, y + h, fijo + 0.08] : [fijo + 0.08, y + h, b];
  caja(mn, mx, C.baranda, { vis: false, k: 'baranda' });
  const col = o.col || C.baranda;
  const bar = yy => cajaVis(eje === 'x' ? [a - e, yy - 0.025, fijo - e] : [fijo - e, yy - 0.025, a - e], eje === 'x' ? [b + e, yy + 0.025, fijo + e] : [fijo + e, yy + 0.025, b + e], col);
  bar(y + h); bar(y + h * 0.55); bar(y + 0.12);
  const n = Math.max(1, Math.round((b - a) / 1.4));
  for (let i = 0; i <= n; i++) {
    const u = a + (b - a) * i / n;
    cajaVis(eje === 'x' ? [u - e, y, fijo - e] : [fijo - e, y, u - e], eje === 'x' ? [u + e, y + h - 0.02, fijo + e] : [fijo + e, y + h - 0.02, u + e], col);
  }
}

// ---------------- escaleras (tramos en zigzag) ----------------
// eje: dirección de los tramos ('x' o 'z'); u0: inicio (descanso de abajo), dir ±1; v0: borde de los carriles.
// subidas: altura de cada tramo (los pares suben hacia +u, los impares vuelven).
function escalera(p) {
  const { eje, u0, v0, y0, subidas } = p;
  const dir = p.dir ?? 1, w = p.w ?? 1.15, L = p.L ?? 1.2, div = 0.12;
  const run = p.run;
  const largo = L + run + L, ancho = subidas.length > 1 ? 2 * w + div : w;
  const U = u => u0 + dir * u;               // local → mundo
  const XZ = (u, v) => eje === 'x' ? [U(u), v] : [v, U(u)];
  const rect = (ua, ub, va, vb) => { const [xa, za] = XZ(ua, va), [xb, zb] = XZ(ub, vb); return [Math.min(xa, xb), Math.max(xa, xb), Math.min(za, zb), Math.max(za, zb)]; };
  const ytop = y0 + subidas.reduce((s, v) => s + v, 0);
  let y = y0;
  const carril = k => (k % 2 === 0 ? [v0, v0 + w] : [v0 + w + div, v0 + ancho]);
  const col = p.col || C.escalon;
  subidas.forEach((r, k) => {
    const [va, vb] = carril(k), vm = (va + vb) / 2;
    const ua = k % 2 === 0 ? L : L + run, ub = k % 2 === 0 ? L + run : L;
    const [xa, za] = XZ(ua, vm), [xb, zb] = XZ(ub, vm);
    COL.ramps.push({ a: [SX(xa), R2(y), R2(za)], b: [SX(xb), R2(y + r), R2(zb)], w: R2(w / 2) });
    // escalones visibles
    const n = Math.max(2, Math.round(r / 0.19)), paso = run / n, alto = r / n;
    for (let i = 0; i < n; i++) {
      const s0 = k % 2 === 0 ? L + i * paso : L + run - (i + 1) * paso;
      const rr = rect(s0, s0 + paso, va, vb);
      cajaVis([rr[0], y + alto * i - 0.02, rr[2]], [rr[1], y + alto * (i + 1), rr[3]], col, { sinCaraAbajo: false });
    }
    // descanso de llegada (salvo el último, que es el piso de arriba)
    if (k < subidas.length - 1) {
      const rr = k % 2 === 0 ? rect(L + run, largo, v0, v0 + ancho) : rect(0, L, v0, v0 + ancho);
      caja([rr[0], y + r - 0.12, rr[2]], [rr[1], y + r, rr[3]], col, { k: 'piso' });
    }
    // pasamanos en el lado abierto si no hay paredes
    y += r;
  });
  // hueco en las losas de los pisos que atraviesa
  hueco(rect(L, largo, v0 - 0.05, v0 + ancho + 0.05), y0 + 0.05, ytop + 0.05);
  // tabique central
  const rc = rect(L, L + run, v0 + w, v0 + w + div);
  if (subidas.length > 1 && !p.abierto) caja([rc[0], y0, rc[2]], [rc[1], ytop + (p.extra ?? 0), rc[3]], p.colPared || C.smPared, { k: 'mamparo' });
  if (p.abierto) {   // ojo de escalera abierto: se ve el tramo siguiente; el pasamanos frena al cuerpo (no a las balas)
    let yy = y0;
    subidas.forEach((r, k) => {
      const N = 12;
      for (let i = 0; i < N; i++) {
        const f = k % 2 === 0 ? i / N : 1 - (i + 1) / N, rr = rect(L + run * i / N, L + run * (i + 1) / N, v0 + w + 0.03, v0 + w + 0.09);
        const yb = yy + r * (f + 0.5 / N);
        const gx = eje === 'x' ? 0.005 : 0.03, gz = eje === 'x' ? 0.03 : 0.005;
        caja([rr[0] - gx, yb - 0.25, rr[2] - gz], [rr[1] + gx, yb + 0.95, rr[3] + gz], C.baranda, { k: 'baranda', vis: false });
      }
      // lo que se ve: zanca, listón y pasamanos enteros, que se encuentran con los del tramo siguiente en el descanso
      const vm = v0 + w + 0.06, en = (f, h) => { const [px, pz] = XZ(L + run * f, vm); return [px, yy + r * (k % 2 === 0 ? f : 1 - f) + h, pz]; };
      barra(en(0, -0.02), en(1, -0.02), 0.06, 0.24, col); barra(en(0, 0.5), en(1, 0.5), 0.04, 0.045, C.baranda); barra(en(0, 0.93), en(1, 0.93), 0.06, 0.06, C.baranda);
      for (const f of [0.02, 0.26, 0.5, 0.74, 0.98]) { const [px, py, pz] = en(f, 0); cajaVis([px - 0.022, py - 0.05, pz - 0.022], [px + 0.022, py + 0.92, pz + 0.022], C.baranda); }
      yy += r;
    });
  }
  // paredes del tronco
  if (p.paredes !== false) {
    const alto = ytop + (p.extra ?? 0);
    const puertas = p.puertas || [];   // {cara:'v0'|'v1'|'u0'|'u1', y, a,b (en local)}
    const ab = cara => puertas.filter(q => q.cara === cara);
    const colP = p.colPared || C.smPared;
    // caras a lo largo de u (v=v0 y v=v1)
    for (const [cara, v] of [['v0', v0 - T / 2], ['v1', v0 + ancho + T / 2]]) {
      const ops = ab(cara).map(q => { const [ua, ub] = [U(q.a), U(q.b)]; return { a: Math.min(ua, ub), b: Math.max(ua, ub), y0: q.y - y0, y1: q.y - y0 + 2.1, tipo: 'puerta' }; });
      const [ua, ub] = [U(0), U(largo)];
      if (!p.abierta || cara === 'v1') muro(eje === 'x' ? 'x' : 'z', v, Math.min(ua, ub), Math.max(ua, ub), y0, alto, colP, { aberturas: ops, t: T, k: 'mamparo' });
    }
    for (const [cara, u] of [['u0', 0], ['u1', largo]]) {
      const ops = ab(cara).map(q => ({ a: q.a, b: q.b, y0: q.y - y0, y1: q.y - y0 + 2.1, tipo: 'puerta' }));
      if (p.abierta && cara === 'u0') continue;
      const f = U(u) + (cara === 'u0' ? -dir : dir) * T / 2;
      muro(eje === 'x' ? 'z' : 'x', f, v0 - T, v0 + ancho + T, y0, alto, colP, { aberturas: ops, t: T, k: 'mamparo' });
    }
  }
  return { rect: rect(0, largo, v0, v0 + ancho), ytop, largo, ancho, U, XZ, rectL: rect };
}

// ---------------- escalas verticales ----------------
function escala(x, z, y0, y1, nx, nz, titulo, o = {}) {
  // nx,nz: hacia donde se para el que sube (frente de la escala); salida arriba = 0,7 m hacia adentro del borde
  const sal = o.salida || [x - nx * 0.7, y1, z - nz * 0.7];
  const pie = o.pie || [x + nx * 0.45, y0, z + nz * 0.45];
  COL.ladders.push({ low: [SX(pie[0]), R2(pie[1]), R2(pie[2])], high: [SX(sal[0]), R2(sal[1]), R2(sal[2])], c: [SX(x), R2(y0), R2(z)], t: titulo, ...(o.ext ? { ext: o.ext } : {}) });
  const col = C.baranda, lx = Math.abs(nx) > 0.5;
  for (const s of [-0.22, 0.22]) {
    const px = lx ? x : x + s, pz = lx ? z + s : z;
    cajaVis([px - 0.025, y0, pz - 0.025], [px + 0.025, y1 + 1.0, pz + 0.025], col);
  }
  for (let yy = y0 + 0.3; yy < y1 + 0.05; yy += 0.3) cajaVis(lx ? [x - 0.02, yy - 0.02, z - 0.22] : [x - 0.22, yy - 0.02, z - 0.02], lx ? [x + 0.02, yy + 0.02, z + 0.22] : [x + 0.22, yy + 0.02, z + 0.02], col);
}

// ---------------- casco ----------------
const XPOPA = -2.0, XPROA = 137.3;
function mangaCub(x) {         // semimanga en cubierta principal
  if (x < XPOPA) return 0;
  if (x < 6) return 9.0 + (10 - 9.0) * Math.sin(Math.min(1, (x - XPOPA) / 8) * Math.PI / 2);
  if (x <= 104) return 10;
  const t = Math.min(1, (x - 104) / (XPROA - 104));
  return 10 * Math.sqrt(Math.max(0, 1 - Math.pow(t, 1.8)));
}
function manga(x, y) {         // semimanga a la altura y (formas simplificadas)
  const b = mangaCub(x);
  if (b <= 0) return 0;
  // fineza: popa (x<22) y proa (x>100) más finas bajo la flotación
  let f = 1;
  if (x < 22) f = 0.35 + 0.65 * Math.max(0, (x - XPOPA) / 24);
  else if (x > 100) f = Math.max(0.12, 1 - (x - 100) / 40);
  const yy = Math.min(1, y / 7.5);
  const pantoque = 1 - Math.pow(1 - yy, 6) ;      // pantoque redondeado
  const s = f + (1 - f) * Math.pow(yy, 0.7);
  return b * Math.max(0.05, Math.min(1, s * (0.25 + 0.75 * pantoque)));
}
function casco() {
  const g = GEO.Buque;
  const xs = []; for (let x = XPOPA; x < XPROA - 1e-6; x += (x < 8 || x > 100 ? 1 : 4)) xs.push(x); xs.push(XPROA);
  const ys = []; for (let i = 0; i <= 16; i++) ys.push(D.ppal * i / 16);
  const yBorda = D.ppal + 1.1;
  ys.push(yBorda);
  const colEn = y => y < CALADO - 0.3 ? C.fondo : (y < CALADO + 0.35 ? C.franja : C.casco);
  for (const sgn of [-1, 1]) {
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
      const P = [[xs[i], ys[j]], [xs[i + 1], ys[j]], [xs[i + 1], ys[j + 1]], [xs[i], ys[j + 1]]]
        .map(([x, y]) => [x, y, sgn * (y > D.ppal ? mangaCub(x) : manga(x, y))]);
      const a = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], b = [P[3][0] - P[0][0], P[3][1] - P[0][1], P[3][2] - P[0][2]];
      let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const ln = Math.hypot(...n) || 1; n = n.map(v => v / ln);
      if (n[2] * sgn < 0) { n = n.map(v => -v); P.reverse(); }
      const ym = (ys[j] + ys[j + 1]) / 2;
      g.quadAuto(P.map(p => [SX(p[0]), R2(p[1]), R2(p[2])]), n.map(R2), colEn(ym), [1, 1, 1, 1], 0);
    }
  }
  // espejo de popa y fondo
  const yEsp = 6.5;
  for (let j = 0; j + 1 < ys.length; j++) {
    if (ys[j + 1] <= yEsp) continue;
    const ya = Math.max(ys[j], yEsp), yb = ys[j + 1];
    const ba = ya > D.ppal ? mangaCub(XPOPA + 0.01) : manga(XPOPA + 0.01, ya), bb = yb > D.ppal ? mangaCub(XPOPA + 0.01) : manga(XPOPA + 0.01, yb);
    g.quadAuto([[XPOPA, ya, ba], [XPOPA, ya, -ba], [XPOPA, yb, -bb], [XPOPA, yb, bb]].map(p => [SX(p[0]), R2(p[1]), R2(p[2])]), [-1, 0, 0], colEn((ya + yb) / 2), [1, 1, 1, 1], 0);
  }
  for (let i = 0; i + 1 < xs.length; i++) {
    const b0 = manga(xs[i], 0.0), b1 = manga(xs[i + 1], 0.0);
    g.quadAuto([[xs[i], 0, -b0], [xs[i + 1], 0, -b1], [xs[i + 1], 0, b1], [xs[i], 0, b0]].map(p => [SX(p[0]), 0, R2(p[2])]), [0, -1, 0], C.fondo, [1, 1, 1, 1], 0);
  }
  // tapa interior de la borda (cara de adentro) y pasamanos
  for (let i = 0; i + 1 < xs.length; i++) {
    for (const sgn of [-1, 1]) {
      const za = sgn * (mangaCub(xs[i]) - 0.12), zb = sgn * (mangaCub(xs[i + 1]) - 0.12);
      if (Math.abs(za) < 0.2 && Math.abs(zb) < 0.2) continue;
      cajaRot(xs[i], za, xs[i + 1], zb, 0.08, xs[i] > 120.9 ? D.castillo : D.ppal, (xs[i] > 120.9 ? D.castillo : D.ppal) + 1.1, C.casaInt, { k: 'casco' });
    }
  }
  // timón, hélice y bulbo (sólo vista)
  cajaVis([-1.0, 0.8, -0.25], [1.4, 7.0, 0.25], C.fondo, { col: false });
  cajaVis([1.6, 1.6, -2.4], [2.0, 5.6, 2.4], hex('#b08d3a'));
  cajaVis([1.6, 3.0, -0.5], [6.0, 4.2, 0.5], hex('#b08d3a'));
  // castillo: costado sobre cubierta principal hasta 14.73 (cara exterior)
  const xc0 = 121.1;
  for (let i = 0; i + 1 < xs.length; i++) {
    if (xs[i + 1] <= xc0) continue;
    for (const sgn of [-1, 1]) {
      const xa = Math.max(xs[i], xc0), xb = xs[i + 1];
      const P = [[xa, yBorda], [xb, yBorda], [xb, D.castillo + 1.1], [xa, D.castillo + 1.1]].map(([x, y]) => [x, y, sgn * mangaCub(x)]);
      g.quadAuto(P.map(p => [SX(p[0]), R2(p[1]), R2(p[2])]), [0, 0, sgn], C.casco, [1, 1, 1, 1], 0);
    }
  }
}

// ================== ARMADO ==================
// --- espacios interiores (luz) ---
const HZ = 8.0;     // semimanga de bodegas y escotillas (simplificada)
const ER = { x0: 3.5, x1: 22.4, hw: 8.3 };
const B2 = { x0: 22.4, x1: 63.7 }, COF = { x0: 63.7, x1: 67.9 }, B1 = { x0: 67.9, x1: 121.1, xa: 108, hwa: 6.4 };
interior([ER.x0, D.df - 0.5, -ER.hw], [ER.x1, D.ppal - LOSA, ER.hw], 1.0);
interior([B2.x0, D.df - 0.5, -HZ], [B2.x1, D.ppal + 1.6, HZ], 0.85);
interior([COF.x0, D.df - 0.5, -HZ], [COF.x1, D.ppal - LOSA, HZ], 1.0);
interior([B1.x0, D.df - 0.5, -HZ], [B1.xa, D.ppal + 1.6, HZ], 0.85);
interior([B1.xa, D.df - 0.5, -B1.hwa], [B1.x1, D.ppal + 1.6, B1.hwa], 0.85);
interior([B1.x1, D.df - 0.5, -2.9], [124.3, D.castillo, 2.9], 1.0);       // tronco de proa
interior([121.1, D.ppal, -9], [134, D.castillo - LOSA, 9], 0.95);         // pañol bajo castillo

// --- casas (camarotes) ---
const CASAS = [   // casilla agrandada (x hasta +20 %, 3,10 m entre cubiertas); la escalera ocupa siempre x 7,6–12,4
  { n: 'Cub. principal', y: D.ppal, x0: 1.0, x1: 20.4, hw: 8.6, babor: [1, 7.7, 12.2, 16.2, 20.4], est: 'ppal' },
  { n: 'Cub. A', y: D.A, x0: 1.0, x1: 17.2, hw: 7.9, babor: [1, 7.7, 12.4, 17.2] },
  { n: 'Cub. B', y: D.B, x0: 1.0, x1: 16.0, hw: 7.9, babor: [1, 7.7, 11.8, 16.0] },
  { n: 'Cub. C', y: D.C, x0: 1.0, x1: 15.7, hw: 7.9, babor: [1, 7.7, 11.6, 15.7] },
  { n: 'Cub. botes', y: D.botes, x0: 2.0, x1: 14.0, hw: 7.2, babor: [2, 7.7, 10.9, 14.0] },
];
const ESC = { x0: 7.6, x1: 12.4, w: 1.45, L: 1.2, run: 2.4, zf: 0.8 + 0.07 + 2 * 1.45 + 0.12 + 0.07 };   // escalera principal
for (const c of CASAS) interior([c.x0, c.y, -c.hw], [c.x1, c.y + 3.1 - LOSA, c.hw], 1.0);
interior([3.5, D.naveg, -7.2], [15.5, D.naveg + 2.9, 7.2], 0.9);
// tronco de la escalera de máquinas y escalera principal (adentro)
interior([12.4, D.df, 4.5], [19.5, D.ppal + 3.1, 7.6], 1.0);

// ---------------- casco y cubierta principal ----------------
casco();
const BORDA = x => mangaCub(x) - 0.2;
// cubierta principal en franjas
{
  const franjas = [];
  for (let x = XPOPA; x < 121.1; x += (x < 6 || x > 100 ? 1 : 6)) franjas.push([x, Math.min(121.1, x + (x < 6 || x > 100 ? 1 : 6))]);
  for (const [a, b] of franjas) {
    const hw = Math.min(BORDA(a), BORDA(b));
    losa(D.ppal, [a, b, -hw, hw], C.cubierta, { abajo: C.techoInt });
  }
  // castillo y piso del pañol debajo
  for (let x = 121.1; x < XPROA - 1; x += 1) {
    const hw = Math.min(BORDA(x), BORDA(x + 1)); if (hw < 0.5) break;
    losa(D.castillo, [x, x + 1, -hw, hw], C.cubierta, { abajo: C.techoInt });
    if (x < 133) losa(D.ppal, [x, x + 1, -hw, hw], C.pisoSM, { abajo: C.techoInt });
  }
}
// ---------------- sala de máquinas ----------------
{
  const { x0, x1, hw } = ER;
  losa(D.df, [x0, x1, -hw, hw], C.pisoSM, { t: 0.3, k: 'piso' });
  losa(D.plat, [x0, x1, -hw, hw], C.pisoSM, { t: 0.12, abajo: C.smPared });
  hueco([7.6, 18.0, -2.9, 2.9], D.plat - 0.5, D.plat + 0.5);            // abertura del motor
  // costados y mamparos
  for (const s of [-1, 1]) muro('x', s * (hw + TC / 2), x0, x1, D.df - 0.3, D.ppal - LOSA, C.smPared, { t: TC, k: 'casco' });
  muro('z', x0 - TC / 2, -hw - TC, hw + TC, D.df - 0.3, D.ppal - LOSA, C.smPared, { t: TC, k: 'mamparo', aberturas: [{ a: -0.6, b: 0.6, y0: D.plat - D.df + 0.3, y1: D.plat - D.df + 2.3, tipo: 'puerta' }] });
  // mamparo SM / bodega 2 con puerta estanca al eje
  muro('z', x1 + TC / 2, -HZ - TC, HZ + TC, D.df - 0.3, D.ppal - LOSA, C.smPared, { t: TC, k: 'mamparo', aberturas: [{ a: -0.6, b: 0.6, y0: 0.3, y1: 2.3, tipo: 'puerta' }] });
  // baranda alrededor de la abertura del motor
  baranda('x', -2.95, 7.6, 18.0, D.plat); baranda('x', 2.95, 7.6, 18.0, D.plat);
  baranda('z', 7.55, -2.9, 2.9, D.plat); baranda('z', 18.05, -2.9, 2.9, D.plat);
  // motor principal (escalonado) y auxiliares
  caja([8.4, D.df, -2.3], [17.2, 4.2, 2.3], C.maquinaOsc, { k: 'maquina' });
  caja([8.8, 4.2, -1.7], [16.8, 8.7, 1.7], C.maquina, { k: 'maquina' });
  caja([9.2, 8.7, -1.2], [16.4, 9.6, 1.2], C.maquinaOsc, { k: 'maquina' });
  for (let i = 0; i < 6; i++) cajaVis([9.6 + i * 1.15, 9.6, -0.5], [10.4 + i * 1.15, 9.9, 0.5], C.oscuro);
  caja([4.6, D.df, -1.0], [8.4, 2.6, 1.0], C.maquinaOsc, { k: 'maquina' });          // reductor / eje
  caja([0.2, 2.2, -0.35], [4.6, 2.9, 0.35], C.oscuro, { col: false });
  // generadores en la plataforma
  for (const zc of [-4.6, 0.0]) { caja([19.15, D.plat, zc - 1.0], [22.38, D.plat + 2.0, zc + 1.0], C.maquina, { k: 'maquina' }); caja([19.45, D.plat + 2.0, zc - 0.6], [21.15, D.plat + 2.5, zc + 0.6], C.maquinaOsc, { k: 'maquina' }); }
  // tanques y bombas abajo
  caja([18.8, D.df, -7.6], [21.8, 4.6, -4.8], C.tubo, { k: 'tanque' });
  caja([19.6, D.df, 3.0], [22.38, 4.6, 5.6], C.tubo, { k: 'tanque' });
  for (const [xx, zz] of [[5.2, -5.8], [5.2, 5.8], [19.6, -1.2]]) caja([xx - 0.6, D.df, zz - 0.6], [xx + 0.6, D.df + 1.3, zz + 0.6], C.verde, { k: 'maquina' });
  // cuartos de la plataforma: control (CCM), separadoras y taller
  const cuarto = (x0c, x1c, z0c, z1c, puertaZ, nombre, mueble, alPasillo) => {   // alPasillo: la ventana de proa va al lado de la puerta
    const y = D.plat, h = 2.6;
    interior([x0c, y, z0c], [x1c, y + h, z1c], 1.0);
    muro('z', x0c, z0c, z1c, y, y + h, C.casaInt, { aberturas: [ventana(z0c + 0.6, Math.min(1.6, z1c - z0c - 1.2), 0.9, 1.9)] });
    muro('z', x1c, z0c, z1c, y, y + h, C.casaInt, alPasillo ? {} : { aberturas: [ventana(z0c + 0.6, Math.min(1.6, z1c - z0c - 1.2), 0.9, 1.9)] });
    muro('x', puertaZ < 0 ? z0c : z1c, x0c, x1c, y, y + h, C.casaInt, { aberturas: [puerta(x0c + 0.5), ...(alPasillo ? [ventana(x0c + 1.9, 1.4, 0.9, 1.9)] : [])] });
    caja([x0c - 0.1, y + h, z0c - 0.1], [x1c + 0.1, y + h + 0.12, z1c + 0.1], C.casaInt, { k: 'techo' });
    interior([x0c, y, z0c], [x1c, y + h, z1c], 1.0);
    if (mueble) mueble(x0c, x1c, z0c, z1c, y);
  };
  cuarto(3.7, 7.4, -8.25, -4.6, 1, 'Control', (a, b, za, zb, y) => { caja([a + 0.08, y, za - 0.04], [b - 0.08, y + 1.0, za + 0.7], C.consola, { k: 'mueble' }); });
  cuarto(3.7, 7.4, 4.6, 8.25, -1, 'Separadoras', (a, b, za, zb, y) => { caja([a + 0.08, y, zb - 1.2], [a + 1.2, y + 1.5, zb + 0.04], C.verde, { k: 'maquina' }); caja([a + 2.5, y, zb - 1.2], [b - 0.08, y + 1.5, zb + 0.04], C.verde, { k: 'maquina' }); }, true);
  cuarto(19.55, 22.36, 5.8, 8.25, -1, 'Taller', (a, b, za, zb, y) => { caja([a + 0.08, y, zb - 0.7], [b - 0.08, y + 0.95, zb + 0.04], C.mueble, { k: 'mueble' }); });
  // escalera abierta plataforma ↔ fondo (babor)
  escalera({ eje: 'x', u0: 18.4, dir: -1, v0: -7.9, w: 1.1, L: 1.0, run: 6.0, y0: D.df, subidas: [D.plat - D.df], paredes: false });
  baranda('x', -6.73, 11.4, 17.4, D.plat);
  // tronco de escalera SM: fondo → plataforma → cub. principal (adentro de la casa)
  escalera({ eje: 'x', u0: 12.55, v0: 4.6, w: 1.35, L: 1.3, run: 4.2, y0: D.df, subidas: [2.685, 2.685, 2.565, 2.565], extra: 3.1 - LOSA, abierto: true,
    puertas: [{ cara: 'v0', y: D.df, a: 0.08, b: 1.15 }, { cara: 'v0', y: D.plat, a: 0.08, b: 1.15 }, { cara: 'v0', y: D.ppal, a: 0.08, b: 1.15 }] });
  // La escalera principal sigue hasta abajo: mismo descanso, un tramo doble al lado, encerrado, con puertas a la plataforma y al fondo.
  {
    const v0 = 4.1, w = 1.45, z1 = v0 + 2 * w + 0.12, xh = ESC.x0 + ESC.L;
    escalera({ eje: 'x', u0: ESC.x0, v0, w, L: ESC.L, run: ESC.run, y0: D.df, subidas: [...Array(4).fill((D.plat - D.df) / 4), ...Array(4).fill((D.ppal - D.plat) / 4)], extra: -LOSA, abierto: true,
      puertas: [{ cara: 'v0', y: D.df, a: 0.05, b: 1.15 }, { cara: 'v0', y: D.plat, a: 0.05, b: 1.15 }] });
    const lam = (a, b) => cajaVis(a, b, C.lampara, { luz: 2.0 }), yt = D.A - LOSA;   // apliques en los descansos y plafones arriba, para que se vea el paso desde el pasillo
    for (const y of [D.df, (D.df + D.plat) / 2, D.plat, (D.plat + D.ppal) / 2, D.ppal]) lam([ESC.x0, y + 2.12, v0 + 1.1], [ESC.x0 + 0.06, y + 2.27, v0 + 1.9]);
    lam([ESC.x0, D.ppal + 2.12, 2.5], [ESC.x0 + 0.06, D.ppal + 2.27, 3.3]); lam([9.6, yt - 0.05, z1 + 0.45], [10.4, yt, z1 + 0.85]); lam([7.9, yt - 0.05, v0 + 1.2], [8.5, yt, v0 + 1.6]);
    baranda('x', z1 + 0.1, xh, ESC.x1 - 0.08, D.ppal); baranda('z', xh - 0.03, v0 - 0.05, v0 + w, D.ppal);
  }
  // Local del servomotor, a popa de máquinas: ahí llegan las escaleras de afuera, y una puerta estanca da a la plataforma.
  {
    const xa = -1.8, xb = x0 - TC, hw = 8.4, y = D.plat;
    interior([xa, y, -hw], [xb, D.ppal - LOSA, hw], 1.0);
    losa(y, [xa, xb, -hw, hw], C.pisoSM, { t: 0.12 });
    for (const s of [-1, 1]) muro('x', s * (hw + 0.04), xa - 0.08, xb, y - 0.12, D.ppal - LOSA, C.smPared, { t: 0.08, k: 'casco' });
    muro('z', xa - 0.04, -hw, hw, y - 0.12, D.ppal - LOSA, C.smPared, { t: 0.08, k: 'casco' });
    // mecha del timón con sus dos cilindros, bomba hidráulica y tablero
    caja([-0.6, y, -0.75], [0.9, y + 0.9, 0.75], C.maquinaOsc, { k: 'maquina' }); caja([-0.25, y + 0.9, -0.4], [0.55, y + 1.35, 0.4], C.maquina, { k: 'maquina' });
    for (const s of [-1, 1]) caja([-0.05, y + 0.3, s > 0 ? 0.75 : -2.3], [0.4, y + 0.75, s > 0 ? 2.3 : -0.75], C.verde, { k: 'maquina' });
    caja([2.55, y, 2.0], [xb - 0.02, y + 1.9, 3.4], C.consola, { k: 'mueble' }); caja([2.4, y, -3.5], [xb - 0.02, y + 1.1, -2.1], C.verde, { k: 'maquina' });
    for (const z of [-6.2, 0, 6.2]) cajaVis([1.9, D.ppal - LOSA - 0.06, z - 0.6], [2.2, D.ppal - LOSA, z + 0.6], C.lampara, { luz: 2.0, caras: 'y' });
  }
  // escala de escape del guardacalor (popa babor) hasta la cubierta A
}

// ---------------- bodegas ----------------
const contenedores = [];  // para colores
function contenedor(x0, x1, z0, z1, y0, ci) {
  const h = 2.59, col = CONT[ci % CONT.length];
  caja([x0, y0, z0], [x1, y0 + h, z1], col, { k: 'contenedor' });
  // nervaduras (sólo vista)
  for (let x = x0 + 0.6; x < x1 - 0.3; x += 0.6) for (const zz of [z0 - 0.015, z1 + 0.015]) cajaVis([x - 0.04, y0 + 0.08, zz - 0.012], [x + 0.04, y0 + h - 0.08, zz + 0.012], col.map(v => v * 0.75), { col: false });
  cajaVis([x0 - 0.02, y0 + h - 0.12, z0 - 0.02], [x1 + 0.02, y0 + h, z1 + 0.02], col.map(v => v * 0.6), { caras: 'xXzZ' });
}
function pila(x0, largo, zc, y0, n, ci, conEscala) {
  for (let t = 0; t < n; t++) contenedor(x0, x0 + largo, zc - 1.2, zc + 1.2, y0 + t * 2.62, ci + t * 3);
  if (conEscala && n >= 1) escala(x0 - 0.06, zc, y0, y0 + n * 2.62, -1, 0, 'Contenedor', { salida: [x0 + 0.6, y0 + n * 2.62, zc] });
}
{
  // bodega 2
  for (const s of [-1, 1]) muro('x', s * (HZ + TC / 2), B2.x0, B2.x1, D.df - 0.3, D.ppal - LOSA, C.bodPared, { t: TC, k: 'casco' });
  losa(D.df, [B2.x0, B2.x1, -HZ, HZ], C.pisoBod, { t: 0.3 });
  // cofferdam
  losa(D.df, [COF.x0, COF.x1, -HZ, HZ], C.pisoSM, { t: 0.3 });
  for (const s of [-1, 1]) muro('x', s * (HZ + TC / 2), COF.x0, COF.x1, D.df - 0.3, D.ppal - LOSA, C.smPared, { t: TC, k: 'casco' });
  for (const x of [COF.x0, COF.x1]) muro('z', x + (x === COF.x0 ? -TC / 2 : TC / 2), -HZ - TC, HZ + TC, D.df - 0.3, D.ppal - LOSA, C.bodPared, { t: TC, k: 'mamparo', aberturas: [{ a: -0.6, b: 0.6, y0: 0.3, y1: 2.3, tipo: 'puerta' }] });
  // bodega 1 (con angostamiento a proa)
  losa(D.df, [B1.x0, B1.xa, -HZ, HZ], C.pisoBod, { t: 0.3 });
  losa(D.df, [B1.xa, B1.x1, -B1.hwa, B1.hwa], C.pisoBod, { t: 0.3 });
  for (const s of [-1, 1]) {
    muro('x', s * (HZ + TC / 2), B1.x0, B1.xa, D.df - 0.3, D.ppal - LOSA, C.bodPared, { t: TC, k: 'casco' });
    muro('x', s * (B1.hwa + TC / 2), B1.xa, B1.x1, D.df - 0.3, D.ppal - LOSA, C.bodPared, { t: TC, k: 'casco' });
    muro('z', B1.xa, s > 0 ? B1.hwa : -HZ, s > 0 ? HZ : -B1.hwa, D.df - 0.3, D.ppal - LOSA, C.bodPared, { t: TC, k: 'casco' });
  }
  muro('z', B1.x1 + TC / 2, -B1.hwa - TC, B1.hwa + TC, D.df - 0.3, D.ppal - LOSA, C.bodPared, { t: TC, k: 'mamparo', aberturas: [{ a: -2.72, b: -1.6, y0: 0.3, y1: 2.3, tipo: 'puerta' }] });
  // contenedores en bodega (dejando calles): filas a z = ±(0, 2.44·k)
  const filas = [-6.15, -3.7, -1.25, 1.25, 3.7, 6.15];
  const patrones = [[2, 0, 3, 1, 0, 2], [1, 3, 0, 2, 1, 0], [3, 1, 0, 0, 3, 2], [0, 2, 3, 0, 1, 2], [2, 0, 1, 3, 0, 1]];
  let pi = 0;
  const bahias = (xa, xb) => { const out = []; for (let x = xa; x + 12.19 <= xb; x += 12.19 + 1.4) out.push(x); return out; };
  for (const [xa, xb] of [[B2.x0 + 2.2, B2.x1 - 2.0], [B1.x0 + 2.0, B1.xa]]) {
    for (const x of bahias(xa, xb)) {
      const pat = patrones[pi++ % patrones.length];
      filas.forEach((zc, i) => { if (pat[i] > 0) pila(x, 12.19, zc, D.df, pat[i], i + pi, pat[i] >= 2 && (i === 1 || i === 4)); });
    }
  }
}
const ROMPIBLES = [];
{
  const cajon = (x, z, y, l, tipo = 'madera', col = C.madera) => {
    const nombre = GODOT ? 'Rompible_' + ROMPIBLES.length : 'Rompibles';
    const iv = geo(nombre).nv;
    const mn = [x, y, z], mx = [x + l, y + (tipo === 'saco' ? 0.45 : l * 0.8), z + (tipo === 'saco' ? l * 0.45 : l)];
    cajaVis(mn, mx, col, { geo: nombre });
    const ic = caja(mn, mx, col, { k: tipo, vis: false });
    COL.walls[ic].r = ROMPIBLES.length;
    ROMPIBLES.push({ c: ic, v: [iv, geo(nombre).nv - iv], tipo, vida: tipo === 'saco' ? 120 : 60 });
  };
  for (let i = 0; i < 9; i++) cajon(109 + (i % 3) * 3.6, -5.6 + Math.floor(i / 3) * 4.0, D.df, 1.6);
  for (let i = 0; i < 4; i++) cajon(110.2 + i * 2.5, 3.4, D.df + 1.28, 1.2);
  // cajones en la cubierta y la plataforma de máquinas
  cajon(21.2, -7.8, D.ppal, 1.3); cajon(21.3, 6.6, D.ppal, 1.2);
  cajon(13.0, -8.2, D.plat, 1.0); cajon(2.5, 2.5, D.df, 1.2);
  globalThis.__cajonR = cajon;
  // rompible con caja libre (muebles, tambores)
  globalThis.ROMP = (mn, mx, col, tipo = 'madera', vida = 50) => {
    const nombre = GODOT ? 'Rompible_' + ROMPIBLES.length : 'Rompibles';
    const iv = geo(nombre).nv;
    cajaVis(mn, mx, col, { geo: nombre });
    const ic = caja(mn, mx, col, { k: tipo, vis: false });
    COL.walls[ic].r = ROMPIBLES.length;
    ROMPIBLES.push({ c: ic, v: [iv, geo(nombre).nv - iv], tipo, vida });
  };
  // tambores de combustible (explotan): sala de máquinas y cubierta
  const tambor = (x, z, y) => globalThis.ROMP([x, y, z], [x + 0.58, y + 0.88, z + 0.58], C.tambor, 'tambor', 30);
  for (const [x, z] of [[14.2, -5.6], [14.79, -5.6], [14.2, -5.01], [21.0, 5.13], [21.6, 5.13]]) tambor(x, z, D.plat);
  for (const [x, z] of [[8.6, 3.2], [9.3, 3.2]]) tambor(x, z, D.df);
  for (const [x, z] of [[37.2, -7.9], [37.9, -7.9], [64.0, 7.9], [93.4, -7.9]]) tambor(x, z, D.ppal);
}

// ---------------- escotillas, tapas y contenedores en cubierta ----------------
const ESCOTILLAS = [
  { n: 5, x0: 22.9, x1: 35.8, hw: 7.6, abierta: [] },
  { n: 4, x0: 39.0, x1: 62.6, hw: 7.6, abierta: [[39.0, 51.0]] },
  { n: 3, x0: 69.0, x1: 92.6, hw: 7.6, abierta: [[80.6, 92.6]] },
  { n: 2, x0: 95.6, x1: 107.6, hw: 7.6, abierta: [] },
  { n: 1, x0: 108.6, x1: 116.0, hw: 6.0, abierta: [] },
];
const YBRAZ = D.ppal + 1.5, YTAPA = YBRAZ + 0.35;
for (const e of ESCOTILLAS) {
  hueco([e.x0, e.x1, -e.hw, e.hw], D.ppal - 0.1, D.ppal + 0.1);
  const b = 0.3;
  for (const s of [-1, 1]) caja([e.x0 - b, D.ppal - LOSA, s > 0 ? e.hw : -e.hw - b], [e.x1 + b, YBRAZ, s > 0 ? e.hw + b : -e.hw], C.brazola, { k: 'brazola' });
  for (const x of [e.x0 - b, e.x1]) caja([x, D.ppal - LOSA, -e.hw], [x + b, YBRAZ, e.hw], C.brazola, { k: 'brazola' });
  // tapas (paneles de 6 m), salvo las abiertas
  for (let x = e.x0; x < e.x1 - 0.1; x += 6) {
    const xb = Math.min(e.x1, x + 6);
    const abierta = e.abierta.some(([a, bb]) => x >= a - 0.01 && xb <= bb + 0.01);
    if (abierta) continue;
    caja([x, YBRAZ, -e.hw - b], [xb, YTAPA, e.hw + b], C.tapa, { k: 'tapa' });
    cajaVis([x - 0.01, YTAPA - 0.12, -e.hw - b - 0.01], [x + 0.06, YTAPA + 0.01, e.hw + b + 0.01], C.oscuro, { col: false });
  }
  // escalas de la brazola a la tapa (popa y proa, en las calles)
  const popaAbierta = e.abierta.some(([a]) => a <= e.x0 + 0.01);
  for (const zz of [-3.7, 3.7]) {
    if (!popaAbierta) escala(e.x0 - b - 0.06, zz, D.ppal, YTAPA, -1, 0, 'Escotilla ' + e.n, { salida: [e.x0 + 0.6, YTAPA, zz] });
    else escala(e.x1 + b + 0.06, zz, D.ppal, YTAPA, 1, 0, 'Escotilla ' + e.n, { salida: [e.x1 - 0.6, YTAPA, zz] });
  }
  if (e.abierta.length) {
    // escotilla abierta: barandas en el borde de las tapas que quedan y escala adentro hasta el plan
    for (const [a, bb] of e.abierta) {
      const borde = a > e.x0 + 0.1 ? a : bb;
      if (borde > e.x0 + 0.1 && borde < e.x1 - 0.1) baranda('z', borde + (a > e.x0 + 0.1 ? 0.08 : -0.08), -e.hw, e.hw, YTAPA);
      const xe = e.n === 4 ? 50.9 : 82.8;
      escala(xe, e.hw - 0.45, D.df, YBRAZ, 0, -1, 'Bodega', { salida: [xe, D.ppal, e.hw + 1.25], pie: [xe, D.df, e.hw - 1.0], ext: [0.45, 0.75] });
    }
  }
}
// contenedores sobre las tapas: filas de 2,44 m dejando calles (hueco de 1,4 m donde llega la escala)
{
  const patronesCub = [[1, 0, 2, 0, 1, 2], [0, 2, 1, 0, 3, 0], [2, 1, 0, 1, 0, 2], [1, 0, 3, 0, 2, 1], [0, 1, 2, 0, 1, 0], [3, 0, 1, 2, 0, 1]];
  let k = 0;
  for (const e of ESCOTILLAS) {
    const popaAbierta = e.abierta.some(([a]) => a <= e.x0 + 0.01);
    let x = popaAbierta ? e.x0 + 0.25 : e.x0 + 1.4;
    const fin = popaAbierta ? e.x1 - 1.4 : e.x1 - 0.25;
    let primera = true;
    while (fin - x >= 6.06) {
      const largo = fin - x >= 12.19 ? 12.19 : 6.06;
      const abierta = e.abierta.some(([a, bb]) => x < bb && x + largo > a);
      if (!abierta) {
        const pat = patronesCub[k++ % patronesCub.length];
        [-6.15, -3.7, -1.25, 1.25, 3.7, 6.15].forEach((zc, i) => {
          if (Math.abs(zc) + 1.22 > e.hw + 0.3) return;
          if (pat[i] > 0) pila(x, largo, zc, YTAPA, pat[i], i + k * 2, primera && !popaAbierta && pat[i] >= 2 && i % 2 === 1);
        });
        primera = false;
      }
      x += largo + 0.4;
    }
  }
}

// ---------------- grúas ----------------
function grua(x, z) {
  interior([x - 1.3, D.ppal + 6.0, z - 1.6], [x + 0.6, D.ppal + 8.4, z - 0.2], 0.6);
  caja([x - 1.2, D.ppal, z - 1.2], [x + 1.2, D.ppal + 4.2, z + 1.2], C.grua, { k: 'grua' });
  caja([x - 1.6, D.ppal + 4.2, z - 1.6], [x + 1.6, D.ppal + 6.0, z + 1.6], C.grua, { k: 'grua' });
  caja([x - 1.3, D.ppal + 6.0, z - 1.6], [x + 0.6, D.ppal + 8.4, z - 0.2], C.grua, { k: 'grua', });
  const y0 = D.ppal, yP = y0 + 6.0, yC = y0 + 8.4, zp = z - 0.9, am = C.grua, osc = C.oscuro;
  // columna: brida al pie, cartelas hasta la plataforma y corona de giro
  cajaVis([x - 1.36, y0, z - 1.36], [x + 1.36, y0 + 0.16, z + 1.36], osc); tronco([x - 1.2, x + 1.2, z - 1.2, z + 1.2], y0 + 3.3, [x - 1.6, x + 1.6, z - 1.6, z + 1.6], y0 + 4.2, am);
  cajaVis([x - 1.63, y0 + 4.2, z - 1.63], [x + 1.63, y0 + 4.4, z + 1.63], osc); cajaVis([x - 1.33, yP, z - 1.63], [x + 0.63, yP + 0.14, z - 0.17], osc);
  // cabina: ventanas al frente y a los costados, techo con reborde
  cajaVis([x + 0.59, yP + 1.0, z - 1.45], [x + 0.62, yP + 2.0, z - 0.35], C.vidrio); for (const zz of [z - 1.62, z - 0.21]) cajaVis([x - 0.6, yP + 1.0, zz], [x + 0.45, yP + 2.0, zz + 0.03], C.vidrio);
  cajaVis([x - 1.36, yC - 0.1, z - 1.66], [x + 0.66, yC + 0.05, z - 0.14], osc);
  // torre, apoyada en la cabina, y contrapeso
  const yT = yC + 2.6; caja([x - 1.2, yC, z - 1.5], [x + 0.5, yT, z - 0.3], am, { k: 'grua', vis: false }); tronco([x - 1.2, x + 0.5, z - 1.5, z - 0.3], yC, [x - 0.75, x + 0.1, z - 1.25, z - 0.55], yT, am);
  cajaVis([x - 1.85, yC - 1.1, z - 1.45], [x - 1.2, yC + 0.7, z - 0.35], osc); cajaVis([x - 0.8, yT - 0.05, z - 1.3], [x + 0.2, yT + 0.2, z - 0.5], osc);
  // pluma: viga cajón entera, articulada en la torre y apenas levantada, con su cilindro
  const L = 24, a = [x - 0.3, yC + 0.85, zp], sube = 2.6, en = (f, h = 0) => [a[0] + L * f, a[1] + sube * f + h, zp];
  barra(a, en(1), 0.72, 0.95, am, 0.42, 0.5); for (const zz of [zp - 0.42, zp + 0.36]) cajaVis([x + 0.1, yC + 0.45, zz], [x + 0.75, yC + 1.35, zz + 0.06], osc);
  barra([x + 0.62, yC - 0.02, zp], en(0.12, -0.3), 0.26, 0.26, osc); barra(en(0.12, -0.3).map((q, i) => q * 0.55 + [x + 0.62, yC - 0.02, zp][i] * 0.45), en(0.21, -0.3), 0.15, 0.15, C.tuboGris || am);
  // cabeza de la pluma, cables y gancho
  const [px, py] = en(1); cajaVis([px - 0.25, py - 0.42, zp - 0.3], [px + 0.4, py + 0.3, zp + 0.3], osc);
  for (const q of [-0.16, 0.16]) { barra([x - 0.1, yT + 0.12, zp + q], [px, py + 0.25, zp + q], 0.035, 0.035, osc); cajaVis([px + 0.1, py - 3.6, zp + q - 0.015], [px + 0.13, py - 0.4, zp + q + 0.015], osc); }
  cajaVis([px - 0.12, py - 4.2, zp - 0.24], [px + 0.35, py - 3.55, zp + 0.24], am); cajaVis([px + 0.06, py - 4.55, zp - 0.05], [px + 0.17, py - 4.2, zp + 0.05], osc); cajaVis([px - 0.12, py - 4.65, zp - 0.05], [px + 0.17, py - 4.53, zp + 0.05], osc);
  // escala del lado de crujía y plataforma con sacos (puesto de tirador)
  const s = z < 0 ? 1 : -1;
  escala(x + 0.6, z + s * 1.26, D.ppal, D.ppal + 6.0, 0, s, 'Grúa', { salida: [x + 0.9, D.ppal + 6.0, z + s * 0.4] });
  baranda('x', z + 1.55, x - 1.6, x + 1.6, D.ppal + 6.0); baranda('z', x + 1.55, z - 0.2, z + 1.6, D.ppal + 6.0);
  for (let i = 0; i < 3; i++) globalThis.__cajonR(x + 0.3 + i * 0.42, z + 1.05, D.ppal + 6.0, 0.9, 'saco', C.saco);
  return { x, z };
}
const G1 = grua(37.4, -5.4), G2 = grua(94.1, 5.4);

// ---------------- troncos de bodega (cofferdam y proa) ----------------
{
  // cofferdam: dos troncos (babor/estribor) que bajan de cubierta a 1,33
  for (const s of [1, -1]) interior([64.4, D.df, s > 0 ? 1.3 : -7.8], [67.2, D.ppal + 2.5, s > 0 ? 7.8 : -1.3], 1.0);
  for (const s of [1, -1]) {
    const e = escalera({ eje: 'z', u0: s * 1.4, dir: s, v0: 64.49, w: 1.3, L: 1.2, run: 3.9, y0: D.df, subidas: [2.625, 2.625, 2.625, 2.625], extra: 2.5, abierto: true,
      colPared: C.casa, puertas: [{ cara: 'u0', y: D.df, a: 64.55, b: 65.72 }, { cara: 'u0', y: D.ppal, a: 64.55, b: 65.72 }] });
    // techo de la casilla de acceso
    const r = e.rect; caja([r[0] - 0.1, D.ppal + 2.5, r[2] - 0.1], [r[1] + 0.1, D.ppal + 2.7, r[3] + 0.1], C.casa, { k: 'techo' });
  }
  // tronco de proa: baja desde el pañol del castillo a la bodega 1 (puerta en el mamparo de proa)
  losa(D.df, [B1.x1, 123.95, -2.75, 2.75], C.pisoSM, { t: 0.3 });   // piso del pie del tronco de proa: faltaba y se caía del mapa
  const e = escalera({ eje: 'z', u0: -2.77, dir: 1, v0: 121.25, w: 1.3, L: 1.2, run: 3.13, y0: D.df, subidas: [2.625, 2.625, 2.625, 2.625], extra: 0, abierto: true,
    puertas: [{ cara: 'u0', y: D.ppal, a: 121.3, b: 122.45 }, { cara: 'v0', y: D.df, a: 0.08, b: 1.15 }] });
}
// ---------------- pañol bajo el castillo y escaleras de subida ----------------
{
  const x0 = 121.1;
  // mamparo de popa del castillo con puertas
  const hw = BORDA(x0);
  muro('z', x0 - T / 2, -hw, hw, D.ppal, D.castillo - LOSA, C.casa, { t: 0.2, k: 'mamparo', aberturas: [puerta(5.1, 1.2), puerta(-6.3, 1.2)] });
  // escaleras a la cubierta del castillo
  for (const zc of [3.6, -4.8]) {
    COL.ramps.push({ a: [SX(117.6), D.ppal, zc + 0.6], b: [SX(121.0), D.castillo, zc + 0.6], w: 0.6 });
    const n = 15, paso = 3.4 / n, alto = (D.castillo - D.ppal) / n;
    for (let i = 0; i < n; i++) cajaVis([117.6 + i * paso, D.ppal + alto * i - 0.02, zc], [117.6 + (i + 1) * paso, D.ppal + alto * (i + 1), zc + 1.2], C.escalon);
    for (const zz of [zc - 0.05, zc + 1.25]) {
      const en = (f, h) => [117.6 + 3.4 * f, D.ppal + (D.castillo - D.ppal) * f + h, zz];
      barra(en(0.03, 0), en(1, 0), 0.06, 0.26, C.escalon); barra(en(0.03, 0.55), en(1.05, 0.55), 0.045, 0.05, C.baranda); barra(en(0.03, 1.02), en(1.05, 1.02), 0.06, 0.06, C.baranda);
      for (const f of [0.045, 0.28, 0.52, 0.76, 0.985]) { const [px, py, pz] = en(f, 0); cajaVis([px - 0.025, py - 0.05, pz - 0.025], [px + 0.025, py + 1.01, pz + 0.025], C.baranda); }
    }
  }
  // baranda del frente del castillo (salvo las llegadas de escalera)
  const hwc = BORDA(x0 + 0.2);
  for (const [a, b] of [[-hwc, -4.8], [-3.6, 3.6], [4.8, hwc]]) baranda('z', x0 + 0.08, a, b, D.castillo);
  // equipos de proa: molinetes, bitas, mástil con cofa
  for (const s of [-1, 1]) { caja([127.0, D.castillo, s * 2.0 - 1.0], [129.4, D.castillo + 1.4, s * 2.0 + 1.0], C.verde, { k: 'maquina' }); caja([124.5, D.castillo, s * 4.6 - 0.4], [125.3, D.castillo + 0.7, s * 4.6 + 0.4], C.oscuro, { k: 'maquina' }); }
  caja([125.6, D.castillo, -0.35], [126.3, D.castillo + 8.0, 0.35], C.casa, { k: 'mastil' });
  // cofa: plataforma con boca de lobo (agujero) por donde pasa el que sube la escala
  const yc = D.castillo + 8.0;
  caja([124.3, yc, 0.5], [127.0, yc + 0.15, 1.1], C.casa, { k: 'piso' });
  caja([124.3, yc, -1.1], [127.0, yc + 0.15, -0.5], C.casa, { k: 'piso' });
  caja([125.6, yc, -0.5], [127.0, yc + 0.15, 0.5], C.casa, { k: 'piso' });
  caja([124.3, yc, -0.5], [124.6, yc + 0.15, 0.5], C.casa, { k: 'piso' });
  baranda('x', -1.1, 124.3, 127.0, yc + 0.15); baranda('x', 1.1, 124.3, 127.0, yc + 0.15); baranda('z', 124.3, -1.1, 1.1, yc + 0.15); baranda('z', 127.0, -1.1, 1.1, yc + 0.15);
  escala(125.5, 0, D.castillo, yc + 0.15, -1, 0, 'Cofa', { salida: [125.1, yc + 0.15, 0.85] });
  // estantes del pañol
  for (const s of [-1, 1]) caja([125.0, D.ppal, s * 5.0 - 0.4], [128.5, D.ppal + 2.0, s * 5.0 + 0.4], C.mueble, { k: 'mueble' });
}

// ---------------- superestructura ----------------
const CASING = [3.0, 6.0, -7.9, -4.9];
function casa(c, i) {
  const { y, x0, x1, hw } = c, alto = (i < CASAS.length - 1 ? CASAS[i + 1].y : D.naveg) - y, h = alto - LOSA;
  const yv = (a, b) => ventana(a, b - a);
  // paredes exteriores con ventanas por cuarto
  const babor = c.babor;
  const vent = [];
  for (let k = 0; k + 1 < babor.length; k++) { const m = (babor[k] + babor[k + 1]) / 2; vent.push(ventana(m - 0.6, 1.2)); }
  muro('x', -hw, x0, x1, y, y + h, C.casa, { aberturas: vent.filter(v => !(v.a < CASING[1] && v.b > CASING[0])), k: 'mamparo', t: 0.2 });
  const ventE = [ventana(2.8, 1.2), ventana(13.8, 1.2), { ...puerta(9.4, 1.2), }];
  if (x1 < 15.4) ventE.splice(1, 1);
  muro('x', hw, x0, x1, y, y + h, C.casa, { aberturas: ventE, k: 'mamparo', t: 0.2 });
  muro('z', x0, -hw, hw, y, y + h, C.casa, { aberturas: [puerta(-0.6, 1.2), ventana(-hw + 1.2, 1.2), ventana(hw - 2.4, 1.2)], k: 'mamparo', t: 0.2 });
  muro('z', x1, -hw, hw, y, y + h, C.casa, { aberturas: [puerta(-0.6, 1.2), ventana(-hw + 1.2, 1.2), ventana(hw - 2.4, 1.2)], k: 'mamparo', t: 0.2 });
  // pasillo central (muros a z = ±0.8) con puertas a cada cuarto
  const pb = []; for (let k = 0; k + 1 < babor.length; k++) pb.push(puerta(babor[k + 1] - 1.45, 1.05));
  muro('x', -0.8, x0, x1, y, y + h, C.casaInt, { aberturas: pb });
  cajaVis([x0 + 0.1, y + (i === 0 ? 0.006 : 0.002), -0.73], [x1 - 0.1, y + (i === 0 ? 0.008 : 0.004), 0.73], C.pasilloPiso, { col: false, caras: 'Y' });
  for (let k = 1; k + 1 < babor.length; k++) muro('z', babor[k], -hw, -0.8, y, y + h, C.casaInt);
  // estribor: [x0,7.6] cuarto, [7.6,12.4] escalera, detrás de la escalera cuarto con puerta afuera, [12.4,x1] cuarto(s)
  muro('x', 0.8, x0, ESC.x0, y, y + h, C.casaInt, { aberturas: [puerta(6.2, 1.1)] });
  muro('x', 0.8, ESC.x1, x1, y, y + h, C.casaInt, { aberturas: c.est === 'ppal' ? [puerta(12.55, 1.1), puerta(18.9, 1.1)] : [puerta(12.55, 1.1)] });
  muro('z', ESC.x0 - T / 2, 0.8, hw, y, y + h, C.casaInt);
  muro('z', ESC.x1 + T / 2, 0.8, hw, y, y + h, C.casaInt);
  muro('x', ESC.zf, ESC.x0, ESC.x1, y, y + h, C.casaInt, i === 0 ? { aberturas: [{ a: ESC.x0 + 0.05, b: ESC.x0 + ESC.L - 0.05, y0: 0, y1: 2.4, tipo: 'paso' }] } : {});   // en la principal, del descanso se sigue bajando a máquinas
  // guardacalor
  caja([CASING[0], y, Math.min(CASING[2], -hw)], [CASING[1], y + alto, CASING[3]], C.casaInt, { k: 'mamparo' });
  // muebles por cuarto
  for (let k = 0; k + 1 < babor.length; k++) {
    const a = babor[k], b = babor[k + 1];
    if (a < CASING[1] && b > CASING[0]) { if (i === 0) { caja([a + 0.06, y, -2.5], [a + 0.76, y + 1.9, -0.86], C.mueble, { k: 'mueble' }); } continue; }
    camarote(a, b, -hw, -0.8, y, -1, i, k);
  }
  camarote(x0, ESC.x0, 0.8, hw, y, 1, i, 9);
  if (c.est !== 'ppal') camarote(ESC.x1, x1, 0.8, hw, y, 1, i, 10, true);
  else {   // cocina, contra el tronco de máquinas: fogones, mesada, heladera y mesa de trabajo
    caja([14.3, y, 3.74], [17.7, y + 0.92, 4.45], C.cocina, { k: 'maquina' });
    for (let xx = 14.6; xx < 17; xx += 0.55) cajaVis([xx, y + 0.92, 3.9], [xx + 0.35, y + 0.95, 4.3], C.oscuro);
    cajaVis([14.3, y + 1.9, 3.85], [17.0, y + 2.3, 4.45], C.lavabo);
    caja([17.72, y, 3.66], [18.52, y + 1.9, 4.45], C.lavabo, { k: 'mueble' });
    globalThis.ROMP([15.0, y, 0.95], [17.4, y + 0.9, 1.65], C.mueble, 'madera', 80);
  }
  // luminarias en los techos
  for (let x = x0 + 1.5; x < x1 - 0.5; x += 3) cajaVis([x - 0.4, y + h - 0.05, -0.25], [x + 0.4, y + h, 0.25], C.lampara, { luz: 2.0, caras: 'y' });
  // extintores y cuadros en el pasillo
  for (const x of [x0 + 2.2, x1 - 2.6]) { cajaVis([x, y + 0.5, -0.78], [x + 0.18, y + 1.15, -0.62], C.extintor); cajaVis([x + 1.0, y + 1.3, 0.7], [x + 1.8, y + 1.85, 0.76], C.alfombra); }
}
function camarote(a, b, za, zb, y, lado, piso, k, puertaEnA = false) {
  if (b - a < 2.0) return;
  const ext = lado < 0 ? za : zb, adentro = lado < 0 ? zb : za;
  const s = lado < 0 ? 1 : -1;   // hacia el pasillo
  const tipo = (piso + k) % 3;
  if (piso === 0 && k === 9) {      // comedor: mesas que se rompen, sillas y mostrador
    for (const xx of [a + 0.06, a + 2.55]) {
      const [z0, z1] = [ext + s * 1.5, ext + s * 3.0].sort((p, q) => p - q);
      globalThis.ROMP([xx, y, z0], [xx + 1.4, y + 0.75, z1], C.mueble, 'madera', 80);
      for (const dx of [0.18, 0.8]) for (const [u, v] of [[1.09, 1.49], [3.01, 3.41]]) {
        const [c0, c1] = [ext + s * u, ext + s * v].sort((p, q) => p - q);
        globalThis.ROMP([xx + dx, y, c0], [xx + dx + 0.42, y + 0.85, c1], C.silla, 'madera', 25);
      }
    }
    const [m0, m1] = [adentro - s * 0.06, adentro - s * 0.66].sort((p, q) => p - q);
    caja([a + 0.06, y, m0], [b - 1.75, y + 0.95, m1], C.cocina, { k: 'mueble' });   // termina antes de la puerta
    return;
  }
  if (piso === 0 && k === 10) {     // cocina: fogones, mesada y heladera
    const [m0, m1] = [ext + s * 0.08, ext + s * 0.75].sort((p, q) => p - q);
    caja([a + 0.06, y, m0], [b - 0.08, y + 0.92, m1], C.cocina, { k: 'maquina' });
    for (let xx = a + 0.4; xx < b - 0.6; xx += 0.5) cajaVis([xx, y + 0.92, m0 + 0.15], [xx + 0.3, y + 0.95, m1 - 0.15], C.oscuro);
    const [h0, h1] = [adentro - s * 0.06, adentro - s * 0.76].sort((p, q) => p - q);
    caja([a + 0.06, y, h0], [a + 0.86, y + 1.9, h1], C.lavabo, { k: 'mueble' });
    return;
  }
  // cama contra el costado exterior (con colchón, almohada y manta), escritorio con silla y lámpara, armario, lavabo y alfombra
  const zz = (u, v) => [ext + s * u, ext + s * v].sort((p, q) => p - q);
  { const [z0, z1] = zz(0.08, 1.0); caja([a + 0.06, y, z0], [a + 2.06, y + 0.42, z1], C.cama, { k: 'mueble' });
    cajaVis([a + 0.1, y + 0.42, z0 + 0.04], [a + 2.02, y + 0.55, z1 - 0.04], C.manta);
    cajaVis([a + 0.15, y + 0.55, z0 + 0.12], [a + 0.6, y + 0.65, z1 - 0.12], C.almohada); }
  if (tipo !== 1) {
    const [z0, z1] = zz(0.08, 0.7);
    globalThis.ROMP([b - 1.3, y, z0], [b - 0.06, y + 0.75, z1], C.mueble, 'madera', 60);
    cajaVis([b - 0.55, y + 0.75, z0 + 0.12], [b - 0.4, y + 1.05, z0 + 0.27], C.lamparaMesa, { luz: 1.6 });
    const [c0, c1] = zz(0.71, 1.12);
    globalThis.ROMP([b - 1.05, y, c0], [b - 0.6, y + 0.85, c1], C.silla, 'madera', 25);
  } else {
    const [z0, z1] = zz(0.08, 1.0);
    globalThis.ROMP([b - 1.3, y, z0], [b - 0.06, y + 0.8, z1], C.sillon, 'madera', 40);
  }
  // cuartos largos: biblioteca contra el tabique
  if (b - a > 4.3) { const [z0, z1] = zz(2.0, 3.3); globalThis.ROMP([b - 0.42, y, z0], [b - 0.06, y + 1.8, z1], C.mueble, 'madera', 70); for (let q = 0; q < 3; q++) cajaVis([b - 0.45, y + 0.5 + q * 0.45, z0 + 0.1], [b - 0.42, y + 0.8 + q * 0.45, z1 - 0.1], [C.manta, C.alfombra, C.almohada][q]); }
  // mesa de luz: ocupa el hueco entre la cama y el escritorio, así no queda una ranura donde trabarse
  { const [z0, z1] = zz(0.08, 0.7), g = (b - 1.3) - (a + 2.06); if (g > 0.04 && g < 0.95) caja([a + 2.06, y, z0], [b - 1.3, y + 0.5, z1], C.mueble, { k: 'mueble' }); }
  // armario contra el tabique del pasillo, del lado opuesto a la puerta (que queda libre)
  const xa = puertaEnA ? b - 0.66 : a + 0.06, xl = puertaEnA ? b - 1.25 : a + 0.75;
  caja([xa, y, adentro - s * 0.06 - (s > 0 ? 0.6 : 0)], [xa + 0.6, y + 2.0, adentro - s * 0.06 + (s < 0 ? 0.6 : 0)], C.mueble, { k: 'mueble' });
  { const [z0, z1] = zz(1.5, 2.6); cajaVis([a + 0.4, y + 0.003, z0], [a + 1.9, y + 0.012, z1], C.alfombra, { caras: 'Y' }); }
  { const zl = adentro - s * 0.12; const [z0, z1] = [zl, zl - s * 0.4].sort((p, q) => p - q); cajaVis([xl, y + 0.8, z0], [xl + 0.5, y + 0.95, z1], C.lavabo); }
}
CASAS.forEach((c, i) => {
  // pisos interiores (linóleo) y losas de cubierta
  if (i === 0) losa(c.y + 0.004, [c.x0, c.x1, -c.hw, c.hw], C.piso, { t: 0.004, solida: false });
  else losa(c.y, [c.x0, c.x1, -c.hw, c.hw], C.piso, { abajo: C.techoInt });
  casa(c, i);
});
// losas exteriores de las cubiertas A..botes (alrededor de las casas) y techos
const LOSAS_SUP = [
  { y: D.A, r: [-1.6, 20.4, -9.0, 9.0] }, { y: D.B, r: [-1.6, 17.2, -9.0, 9.0] }, { y: D.C, r: [-1.6, 16.9, -9.0, 9.0] },
  { y: D.botes, r: [-1.6, 15.7, -9.0, 9.0] }, { y: D.naveg, r: [1.0, 16.0, -7.8, 7.8] }, { y: D.techo, r: [3.5, 15.5, -7.2, 7.2] },
];
for (const L of LOSAS_SUP) {
  const casaAqui = CASAS.find(c => Math.abs(c.y - L.y) < 0.01);
  const partes = casaAqui ? restar(L.r, [casaAqui.x0, casaAqui.x1, -casaAqui.hw, casaAqui.hw]) : [L.r];
  for (const p of partes) losa(L.y, p, C.cubSup, { abajo: C.casa });
  // barandas en el borde
  const [a, b, za, zb] = L.r;
  if (L.y !== D.naveg) {
    baranda('x', za + 0.08, a, b, L.y); baranda('x', zb - 0.08, a, b, L.y);
    baranda('z', b - 0.08, za, zb, L.y);
    baranda('z', a + 0.08, za, zb, L.y);
  }
}
// alerones del puente
losa(D.naveg, [11.0, 15.5, -9.2, -7.8], C.cubSup, { abajo: C.casa });
losa(D.naveg, [11.0, 15.5, 7.8, 9.2], C.cubSup, { abajo: C.casa });
for (const s of [-1, 1]) { baranda('x', s * 9.12, 11.0, 15.5, D.naveg); baranda('z', 11.08, s > 0 ? 7.8 : -9.2, s > 0 ? 9.2 : -7.8, D.naveg); baranda('z', 15.42, s > 0 ? 7.8 : -9.2, s > 0 ? 9.2 : -7.8, D.naveg); }
for (const s of [-1, 1]) baranda('x', s * 7.72, 1.0, 11.0, D.naveg);
baranda('z', 1.08, -7.8, 7.8, D.naveg); baranda('z', 15.92, -7.8, 7.8, D.naveg);
// puente de navegación
{
  const y = D.naveg, h = D.techo - y - LOSA, x0 = 3.5, x1 = 15.5, hw = 7.2;
  const vf = []; for (let z = -6.7; z < 6.0; z += 1.5) vf.push(ventana(z, 1.3, 0.95, 2.35));
  muro('z', x1, -hw, hw, y, y + h, C.casa, { aberturas: vf, k: 'mamparo', t: 0.2 });
  muro('z', x0, -hw, hw, y, y + h, C.casa, { aberturas: [puerta(2.1, 1.2), ventana(-2.0, 1.2)], k: 'mamparo', t: 0.2 });
  for (const s of [-1, 1]) muro('x', s * hw, x0, x1, y, y + h, C.casa, { aberturas: [ventana(6.8, 1.3, 0.95, 2.35), ventana(9.4, 1.3, 0.95, 2.35), puerta(12.6, 1.2)], k: 'mamparo', t: 0.2 });
  caja([13.65, y, -4.0], [15.38, y + 1.1, 4.0], C.consola, { k: 'mueble' });      // consola contra el frente: deja 1 m libre por delante de la escalera
  caja([13.8, y, -0.4], [14.4, y + 1.3, 0.4], C.oscuro, { k: 'mueble' });        // timón
  caja([5.0, y, 5.9], [7.4, y + 0.95, 7.08], C.mueble, { k: 'mueble' });          // mesa de cartas
  for (const zc of [-2.9, -1.4]) globalThis.ROMP([13.1, y, zc], [13.6, y + 1.05, zc + 0.5], C.sillon, 'madera', 30);   // sillas del puente (lejos de la llegada de la escalera)
  for (let x = 5; x < 15; x += 3) cajaVis([x - 0.4, y + h - 0.05, -0.25], [x + 0.4, y + h, 0.25], C.lampara, { luz: 2.0, caras: 'y' });
  // techo del puente con mástil y escala
  caja([8.6, D.techo, -0.4], [9.4, D.techo + 6.0, 0.4], C.casa, { k: 'mastil' });
  cajaRot(8.0, -3.2, 8.0, 3.2, 0.12, D.techo + 4.8, D.techo + 5.0, C.casa, { col: false });
  escala(3.38, 4.2, D.naveg, D.techo, -1, 0, 'Techo del puente', { salida: [4.2, D.techo, 4.2] });
}
// guardacalor y chimenea por encima de la cubierta de botes
caja([CASING[0], D.botes, CASING[2]], [CASING[1], D.naveg, CASING[3]], C.casa, { k: 'mamparo' });
caja([CASING[0] - 0.2, D.naveg, CASING[2] - 0.2], [CASING[1] + 0.2, 34.0, CASING[3] + 0.2], C.chimenea, { k: 'chimenea' });
cajaVis([CASING[0] - 0.22, 32.0, CASING[2] - 0.22], [CASING[1] + 0.22, 32.7, CASING[3] + 0.22], C.banda);
// escalera principal interior: cub. principal → puente (estribor del pasillo)
escalera({ eje: 'x', u0: ESC.x0, v0: 0.8 + T / 2, w: ESC.w, L: ESC.L, run: ESC.run, y0: D.ppal, subidas: Array(10).fill(1.55), paredes: false, abierto: true });
// barandas del hueco (del lado del pasillo, salvo la llegada) y en el puente
for (const c of CASAS) baranda('x', 0.86, ESC.x0 + ESC.L, ESC.x1, c.y);
baranda('x', 0.86, ESC.x0 + ESC.L, ESC.x1, D.naveg); baranda('x', ESC.zf, ESC.x0, ESC.x1, D.naveg); baranda('z', ESC.x1 - 0.04, 0.8, ESC.zf, D.naveg);
// escaleras exteriores a popa (babor y estribor): principal → A → B → C → botes
for (const s of [1, -1]) {
  escalera({ eje: 'z', u0: s * 3.9, dir: s, v0: -1.4, w: 1.1, L: 1.1, run: 2.6, y0: D.ppal, subidas: Array(8).fill(1.55), paredes: false, abierto: true, col: C.escaleraAm });
  // y siguen para abajo hasta el local del servomotor
  escalera({ eje: 'z', u0: s * 3.9, dir: s, v0: -1.4, w: 1.1, L: 1.1, run: 2.2, y0: D.plat, subidas: Array(4).fill((D.ppal - D.plat) / 4), paredes: false, abierto: true, col: C.escaleraAm });
  baranda('z', -1.52, s > 0 ? 5.0 : -8.42, s > 0 ? 8.42 : -5.0, D.ppal); baranda('x', s * 8.42, -1.52, 0.88, D.ppal);
}
// cubierta de popa (amarre)
for (const s of [-1, 1]) { caja([-1.6, D.ppal, s * 3.3 - 0.3], [-1.0, D.ppal + 0.7, s * 3.3 + 0.3], C.oscuro, { k: 'maquina' }); caja([-1.3, D.ppal, s > 0 ? 1.1 : -2.5], [0.1, D.ppal + 1.1, s > 0 ? 2.5 : -1.1], C.verde, { k: 'maquina' }); }
// botes: bote de rescate (estribor, cub. C) y balsas
cajaVis([6.0, D.C + 0.6, 9.2], [11.2, D.C + 2.0, 10.6], C.bote);
for (const xx of [6.6, 10.6]) cajaVis([xx - 0.1, D.C, 8.9], [xx + 0.1, D.C + 3.2, 9.1], C.grua);
for (const s of [-1, 1]) for (const xx of [3.0, 9.5]) caja([xx, D.botes, s * 8.55 - 0.35], [xx + 1.2, D.botes + 0.8, s * 8.55 + 0.35], C.casa, { k: 'balsa' });
// bote de caída libre en la popa (sobre la rampa)

// ---------------- cubierta: bahía 8 y respiraderos ----------------
for (const zz of [-6.0, 6.0]) if (false) caja([19.0, D.ppal, zz - 0.6], [20.2, D.ppal + 1.8, zz + 0.6], C.casa, { k: 'respiradero' });
// sacos de arena (cobertura en cubierta)
for (const [x, z] of [[36.85, 3.0], [65.8, 0.0], [93.65, -3.0], [118.2, 0.3]]) for (let i = 0; i < (z ? 2 : 3); i++) globalThis.__cajonR(x - 0.7 + i * 0.47, z - 0.3, D.ppal, 0.9, 'saco', C.saco);

// ---------------- losas y huecos ----------------
cerrarLosas();

// ================== DATOS DE JUEGO ==================
const P = (x, y, z) => [SX(x), y, z];
const datos = {
  version: 'AG-V04',
  walls: COL.walls, floors: [], ramps: COL.ramps, ladders: COL.ladders,
  spots: [], ammo: [],
  bases: [
    { id: 'A', name: 'Puente', p: P(8.5, D.naveg, -2.5) },
    { id: 'B', name: 'Sala de máquinas', p: P(13.0, D.plat, -5.0) },
    { id: 'C', name: 'Cofferdam', p: P(65.8, D.df, 0) },
    { id: 'D', name: 'Bodega 1', p: P(100, D.df, 0) },
    { id: 'E', name: 'Castillo', p: P(127.5, D.castillo, 0) },
  ],
  sitios: [
    { id: 'A', name: 'Sala de máquinas', p: P(20.2, D.plat, -2.3) },
    { id: 'B', name: 'Bodega 2', p: P(45, D.df, 0) },
  ],
  lados: { puente: [SX(-3), SX(30)], proa: [SX(85), SX(138)], bombaAtaca: [SX(80), SX(138)], bombaDefiende: [SX(-3), SX(55)] },
  posts: [
    { n: 'Cofa del mástil', p: P(125.1, D.castillo + 8.15, 0.85) },
    { n: 'Grúa 1', p: P(37.4, D.ppal + 6.0, -5.0) }, { n: 'Grúa 2', p: P(94.1, D.ppal + 6.0, 5.8) },
    { n: 'Techo del puente', p: P(9.0, D.techo, 3.0) },
  ],
  decks: { df: D.df, plat: D.plat, cub_ppal: D.ppal, cub_A: D.A, cub_B: D.B, cub_C: D.C, cub_botes: D.botes, cub_naveg: D.naveg, techo_puente: D.techo, castillo: D.castillo },
  ship: { deckMain: D.ppal, holdFloor: D.df, eye: 1.7, calado: CALADO },
  vidrios: VIDRIOS,
  rompibles: ROMPIBLES,
  puertas: PUERTAS,
  compartimentos: [
    { n: 'Sala de máquinas', mn: P(ER.x0, D.df, -ER.hw), mx: P(ER.x1, D.ppal - LOSA, ER.hw), bomba: P(5.0, D.df, -3.5), tablones: P(6.6, D.df, 3.0) },
    { n: 'Bodega 2', mn: P(B2.x0, D.df, -HZ), mx: P(B2.x1, D.ppal - LOSA, HZ), bomba: P(23.4, D.df, -3.0), tablones: P(23.4, D.df, 3.0) },
    { n: 'Cofferdam', mn: P(COF.x0, D.df, -HZ), mx: P(COF.x1, D.ppal - LOSA, HZ), bomba: P(65.8, D.df, -7.3), tablones: P(65.8, D.df, 7.3) },
    { n: 'Bodega 1', mn: P(B1.x0, D.df, -HZ), mx: P(B1.x1, D.ppal - LOSA, HZ), bomba: P(69.0, D.df, -2.5), tablones: P(69.0, D.df, 2.5) },
  ],
  halfBeam: [],
};
for (let x = XPOPA; x <= XPROA; x += 2) datos.halfBeam.push([SX(x), R2(mangaCub(x))]);
// puntos de aparición repartidos (sobre la navmesh se reubican)
for (const [x, y, z] of [[0, D.ppal, 0], [9, D.A, -8.45], [9, D.B, 8.45], [-0.5, D.C, 0], [21.4, D.ppal, 0], [30, D.df, -3], [55, D.df, 3], [66, D.ppal, -0.2], [80, D.ppal, 9.0], [100, D.df, -3], [112, D.df, 0], [127, D.castillo, 0], [124, D.ppal, -6.5], [15, D.plat, -6.3], [10, D.df, -5.5], [45, YTAPA, 0], [100, YTAPA, 0]])
  datos.spots.push(P(x, y, z));

// ---------------- escala en planta ----------------
// Todo el buque se agranda en eslora y manga (las alturas no cambian): pasillos más anchos y escaleras más tendidas.
const KP = 1.10;
{
  const e = v => R2(v * KP), xz = p => [e(p[0]), p[1], e(p[2])];
  for (const w of datos.walls) {
    if (w.b) w.b = [e(w.b[0]), e(w.b[1]), w.b[2], w.b[3], e(w.b[4]), e(w.b[5])];
    if (w.obb) { w.obb.c = xz(w.obb.c); w.obb.h = xz(w.obb.h); }
  }
  for (const r of datos.ramps) { r.a = xz(r.a); r.b = xz(r.b); r.w = e(r.w); }
  for (const l of datos.ladders) { l.low = xz(l.low); l.high = xz(l.high); l.c = xz(l.c); if (l.ext) console.error('ladder ext', JSON.stringify(l.ext)); }
  for (const k of ['bases', 'sitios', 'posts']) for (const b of datos[k]) b.p = xz(b.p);
  datos.spots = datos.spots.map(xz);
  for (const k in datos.lados) datos.lados[k] = datos.lados[k].map(e);
  for (const d of datos.puertas) for (const k of ['f', 'a', 'b', 't']) if (typeof d[k] === 'number') d[k] = e(d[k]);
  for (const c of datos.compartimentos) for (const k of ['mn', 'mx', 'bomba', 'tablones']) c[k] = xz(c[k]);
  datos.halfBeam = datos.halfBeam.map(([x, b]) => [e(x), e(b)]);
  datos.escalaPlanta = KP;
}
process.chdir(process.argv[2] || '.'); // carpeta de trabajo
fs.mkdirSync('datos', { recursive: true }); fs.mkdirSync('assets_gen', { recursive: true });
fs.writeFileSync(GODOT ? 'assets_gen/colisiones_godot.json' : 'datos/colisiones.json', JSON.stringify(datos));
// paredes de triángulos: ya no hacen falta (todo son cajas); archivo vacío con cabecera
if (!GODOT) { const b = Buffer.alloc(20); b.writeFloatLE(0, 0); b.writeFloatLE(0, 4); b.writeFloatLE(0, 8); b.writeFloatLE(0, 12); b.writeFloatLE(0, 16); fs.writeFileSync('datos/paredes.bin.gz', zlib.gzipSync(b)); }

// ================== GLB ==================
function glb(geos, ruta) {
  const bufs = [], accessors = [], views = [], meshes = [], nodes = [];
  let off = 0;
  const push = (arr, tipo, comp, cuenta, target, minmax) => {
    const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    const pad = (4 - (b.length % 4)) % 4;
    views.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...(target ? { target } : {}) });
    bufs.push(b, Buffer.alloc(pad)); off += b.length + pad;
    const a = { bufferView: views.length - 1, componentType: comp, count: cuenta, type: tipo };
    if (minmax) Object.assign(a, minmax);
    accessors.push(a); return accessors.length - 1;
  };
  for (const [nombre, g] of Object.entries(geos)) {
    if (!g.nv) continue;
    const pos = new Float32Array(g.pos.length); for (let i = 0; i < pos.length; i++) pos[i] = i % 3 === 1 ? g.pos[i] : g.pos[i] * KP;
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pos[i + k]); mx[k] = Math.max(mx[k], pos[i + k]); }
    const aP = push(pos, 'VEC3', 5126, g.nv, 34962, { min: mn, max: mx });
    const aN = push(new Float32Array(g.nor), 'VEC3', 5126, g.nv, 34962);
    const aC = push(new Float32Array(g.col), 'VEC3', 5126, g.nv, 34962);
    const aU = push(new Float32Array(g.uv), 'VEC2', 5126, g.nv, 34962);
    const aU2 = push(new Float32Array(g.uv2), 'VEC2', 5126, g.nv, 34962);
    const aI = push(new Uint32Array(g.idx), 'SCALAR', 5125, g.idx.length, 34963);
    meshes.push({ name: nombre, primitives: [{ attributes: { POSITION: aP, NORMAL: aN, COLOR_0: aC, TEXCOORD_0: aU, TEXCOORD_1: aU2 }, indices: aI, material: 0 }] });
    nodes.push({ name: nombre, mesh: meshes.length - 1 });
  }
  const bin = Buffer.concat(bufs);
  const json = { asset: { version: '2.0', generator: 'build_mapa.mjs (AG-V04)' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes,
    materials: [{ name: 'buque', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.9 } }],
    accessors, bufferViews: views, buffers: [{ byteLength: bin.length }] };
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 0x20)]);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const cj = Buffer.alloc(8); cj.writeUInt32LE(js.length, 0); cj.writeUInt32LE(0x4e4f534a, 4);
  const cb = Buffer.alloc(8); cb.writeUInt32LE(bin.length, 0); cb.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(ruta, Buffer.concat([head, cj, js, cb, bin]));
}
fs.mkdirSync('assets_gen', { recursive: true });
if (GODOT) glb(GEO, 'assets_gen/buque_godot.glb');
else {
  glb({ Buque: GEO.Buque }, 'assets_gen/buque_crudo.glb');
  glb({ Vidrios: GEO.Vidrios, Rompibles: GEO.Rompibles }, 'assets_gen/piezas.glb');
}
console.log('cajas', COL.walls.length, 'rampas', COL.ramps.length, 'escalas', COL.ladders.length, 'vidrios', VIDRIOS.length, 'rompibles', ROMPIBLES.length, 'puertas', PUERTAS.length,
  'vértices', Object.entries(GEO).map(([k, g]) => k + ':' + g.nv).join(' '));
