// Navegación sobre las teselas de Recast del original: A* por triángulos, embudo para enderezar y enlaces para las escalas.
import { V, dist, azarI } from './base.js';
const CEL = 3;
export class Navegacion {
  constructor(teselas, escalas) {
    this.tri = []; this.grilla = new Map(); this.enlaces = []; const bordes = [];
    for (const t of teselas) {
      const vs = []; for (let i = 0; i < t.v.length; i += 3) vs.push(V(t.v[i], t.v[i + 1], t.v[i + 2])); const mapa = new Map();
      for (const p of t.p) {
        let [a, b, c] = p; const A = vs[a], B = vs[b], Cc = vs[c]; const area = (B.x - A.x) * (Cc.z - A.z) - (B.z - A.z) * (Cc.x - A.x); if (Math.abs(area) < 1e-7) continue;
        if (area < 0) [b, c] = [c, b]; // todos con el mismo giro visto desde arriba
        const id = this.tri.length, T = { id, v: [vs[a], vs[b], vs[c]], vec: [], c: V((vs[a].x + vs[b].x + vs[c].x) / 3, (vs[a].y + vs[b].y + vs[c].y) / 3, (vs[a].z + vs[b].z + vs[c].z) / 3), comp: -1, g: 0, sello: 0, de: -1, por: null, cerrado: 0 };
        this.tri.push(T);
        const I = [a, b, c];
        for (let e = 0; e < 3; e++) { const i = I[e], j = I[(e + 1) % 3], k = i < j ? i + '_' + j : j + '_' + i, o = mapa.get(k), yo = { id, a: vs[i], b: vs[j] }; if (o) { T.vec.push({ a: o.id, p: yo.a, q: yo.b }); this.tri[o.id].vec.push({ a: id, p: o.a, q: o.b }); o.usado = yo.usado = true; } else mapa.set(k, yo); }
        const x0 = Math.min(...T.v.map((q) => q.x)), x1 = Math.max(...T.v.map((q) => q.x)), z0 = Math.min(...T.v.map((q) => q.z)), z1 = Math.max(...T.v.map((q) => q.z));
        for (let i = Math.floor(x0 / CEL); i <= Math.floor(x1 / CEL); i++) for (let j = Math.floor(z0 / CEL); j <= Math.floor(z1 / CEL); j++) { const k = i * 1000 + j; if (!this.grilla.has(k)) this.grilla.set(k, []); this.grilla.get(k).push(T); }
      }
      for (const o of mapa.values()) if (!o.usado) bordes.push(o);
    }
    this._coser(bordes);
    for (const l of escalas) this.enlazar(V(...l.low), V(...l.high), 3);
    this._componentes();
  }
  // une teselas vecinas por bordes enfrentados (margen 0,3 como en el original)
  _coser(bordes) {
    const M = 0.3, g = new Map(), key = (x, z) => Math.floor(x) * 1000 + Math.floor(z);
    bordes.forEach((o, i) => { o.i = i; const n = Math.max(1, Math.ceil(Math.hypot(o.b.x - o.a.x, o.b.z - o.a.z))); const vis = new Set(); for (let s = 0; s <= n; s++) { const x = o.a.x + (o.b.x - o.a.x) * s / n, z = o.a.z + (o.b.z - o.a.z) * s / n; for (const dx of [-M, M]) for (const dz of [-M, M]) vis.add(key(x + dx, z + dz)); } o.celdas = vis; for (const k of vis) { if (!g.has(k)) g.set(k, []); g.get(k).push(o); } });
    const hechos = new Set();
    for (const o of bordes) for (const k of o.celdas) for (const q of g.get(k)) {
      if (q.i <= o.i || q.id === o.id) continue; const kk = o.i * 100000 + q.i; if (hechos.has(kk)) continue; hechos.add(kk);
      const dx = o.b.x - o.a.x, dz = o.b.z - o.a.z, L = Math.hypot(dx, dz); if (L < 0.02) continue; const ux = dx / L, uz = dz / L;
      const s1 = (q.a.x - o.a.x) * ux + (q.a.z - o.a.z) * uz, s2 = (q.b.x - o.a.x) * ux + (q.b.z - o.a.z) * uz; if (s1 <= s2) continue; // deben ir en sentido contrario
      const a = Math.max(0, s2), b = Math.min(L, s1); if (b - a < 0.05) continue;
      const p = V(o.a.x + ux * a, o.a.y + (o.b.y - o.a.y) * a / L, o.a.z + uz * a), r = V(o.a.x + ux * b, o.a.y + (o.b.y - o.a.y) * b / L, o.a.z + uz * b);
      const pq = this._enSeg(p, q), rq = this._enSeg(r, q); if (dist(p, pq) > M || dist(r, rq) > M) continue;
      this.tri[o.id].vec.push({ a: q.id, p, q: r }); this.tri[q.id].vec.push({ a: o.id, p: rq, q: pq });
    }
  }
  _enSeg(p, s) { const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z, L = dx * dx + dz * dz || 1e-9, t = Math.min(1, Math.max(0, ((p.x - s.a.x) * dx + (p.z - s.a.z) * dz) / L)); return V(s.a.x + dx * t, s.a.y + (s.b.y - s.a.y) * t, s.a.z + dz * t); }
  enlazar(p, q, costo) {
    const A = this.cercano(p), B = this.cercano(q); if (!A || !B || dist(A.p, p) > 1.2 || dist(B.p, q) > 1.2) return false;
    const c = dist(p, q) * costo; A.t.vec.push({ a: B.t.id, salto: [A.p, B.p], c }); B.t.vec.push({ a: A.t.id, salto: [B.p, A.p], c });
    this.enlaces.push([A.p, B.p]); if (this._listo) this._componentes(); return true;
  }
  _componentes() { for (const t of this.tri) t.comp = -1; let n = 0; for (const t of this.tri) { if (t.comp >= 0) continue; const pila = [t]; t.comp = n; while (pila.length) for (const v of pila.pop().vec) { const o = this.tri[v.a]; if (o.comp < 0) { o.comp = n; pila.push(o); } } n++; } this._listo = true; }
  _enTri(p, T) { // punto más cercano del triángulo (3D)
    const [a, b, c] = T.v, abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, acx = c.x - a.x, acy = c.y - a.y, acz = c.z - a.z, apx = p.x - a.x, apy = p.y - a.y, apz = p.z - a.z;
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; if (d1 <= 0 && d2 <= 0) return a.clone();
    const bpx = p.x - b.x, bpy = p.y - b.y, bpz = p.z - b.z, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) return b.clone();
    const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return V(a.x + abx * v, a.y + aby * v, a.z + abz * v); }
    const cpx = p.x - c.x, cpy = p.y - c.y, cpz = p.z - c.z, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) return c.clone();
    const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return V(a.x + acx * w, a.y + acy * w, a.z + acz * w); }
    const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return V(b.x + (c.x - b.x) * w, b.y + (c.y - b.y) * w, b.z + (c.z - b.z) * w); }
    const de = 1 / (va + vb + vc), v = vb * de, w = vc * de; return V(a.x + abx * v + acx * w, a.y + aby * v + acy * w, a.z + abz * v + acz * w);
  }
  cercano(p) {
    let mejor = null, md = Infinity; const ci = Math.floor(p.x / CEL), cj = Math.floor(p.z / CEL);
    for (let r = 0; r < 60; r++) {
      if (mejor && md <= (r - 1) * CEL) break;
      for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) { if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue; const l = this.grilla.get(i * 1000 + j); if (l) for (const T of l) { const q = this._enTri(p, T), d = dist(p, q); if (d < md) { md = d; mejor = { p: q, t: T }; } } }
    }
    return mejor;
  }
  puntoCercano(p) { const c = this.cercano(p); return c ? c.p : null; }
  puntoAzar() { const T = this.tri[azarI(this.tri.length)]; let u = Math.random(), v = Math.random(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const [a, b, c] = T.v; return V(a.x + (b.x - a.x) * u + (c.x - a.x) * v, a.y + (b.y - a.y) * u + (c.y - a.y) * v, a.z + (b.z - a.z) * u + (c.z - a.z) * v); }
  conectado(p, q) { const A = this.cercano(p), B = this.cercano(q); return !!A && !!B && A.t.comp === B.t.comp && dist(A.p, p) < 1 && dist(B.p, q) < 2.5; }
  camino(p, q) {
    const A = this.cercano(p), B = this.cercano(q); if (!A || !B) return []; if (A.t === B.t) return [A.p, B.p];
    let meta = B; const s = (this._s = (this._s || 0) + 1), monton = [], F = (t) => t.g + dist(t.en, meta.p);
    const subir = (x) => { monton.push(x); let i = monton.length - 1; while (i > 0) { const k = (i - 1) >> 1; if (monton[k].f <= x.f) break; monton[i] = monton[k]; i = k; } monton[i] = x; };
    const sacar = () => { const r = monton[0], x = monton.pop(); if (monton.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= monton.length) break; if (k + 1 < monton.length && monton[k + 1].f < monton[k].f) k++; if (monton[k].f >= x.f) break; monton[i] = monton[k]; i = k; } monton[i] = x; } return r; };
    const a = A.t; a.sello = s; a.g = 0; a.en = A.p; a.de = -1; a.por = null; a.cerrado = 0; subir({ f: F(a), t: a, g: 0 }); let cerca = a, cd = dist(A.p, meta.p), fin = null;
    while (monton.length) {
      const o = sacar(), t = o.t; if (t.cerrado === s || o.g > t.g) continue; t.cerrado = s; if (t === meta.t) { fin = t; break; }
      const dm = dist(t.en, meta.p); if (dm < cd) { cd = dm; cerca = t; }
      for (const v of t.vec) {
        const n = this.tri[v.a]; if (n.cerrado === s) continue;
        const en = v.salto ? v.salto[1] : this._medio(t.en, v, meta.p), g = t.g + (v.salto ? dist(t.en, v.salto[0]) + v.c : dist(t.en, en));
        if (n.sello !== s || g < n.g) { n.sello = s; n.g = g; n.en = en; n.de = t.id; n.por = v; subir({ f: F(n), t: n, g }); }
      }
    }
    if (!fin) { fin = cerca; meta = { p: this._enTri(meta.p, cerca), t: cerca }; }
    const tramo = []; for (let t = fin; t.por; t = this.tri[t.de]) tramo.push(t.por); tramo.reverse();
    const sal = []; let ini = A.p, port = [];
    for (const v of tramo) { if (v.salto) { sal.push(...this._embudo(ini, v.salto[0], port)); port = []; ini = v.salto[1]; } else port.push([v.p, v.q]); }
    sal.push(...this._embudo(ini, meta.p, port)); return sal;
  }
  _medio(e, v, meta) { // punto del portal más cercano a la línea hacia la meta
    const p = v.p, q = v.q, m = V((e.x + meta.x) / 2, 0, (e.z + meta.z) / 2), dx = q.x - p.x, dz = q.z - p.z, L = dx * dx + dz * dz || 1e-9; let t = ((m.x - p.x) * dx + (m.z - p.z) * dz) / L; t = Math.min(0.9, Math.max(0.1, t)); return V(p.x + dx * t, p.y + (q.y - p.y) * t, p.z + dz * t);
  }
  // Los portales de centímetros (costuras entre teselas) se saltan: dados vuelta dejaban el embudo trabado y el camino cruzaba pisos.
  _embudo(a, b, portales) {
    const pts = [a.clone()], P = [[a, a], ...portales.filter(([p, q]) => Math.abs(p.x - q.x) + Math.abs(p.z - q.z) > 0.12), [b, b]], ar = (o, p, q) => (p.x - o.x) * (q.z - o.z) - (p.z - o.z) * (q.x - o.x), ig = (p, q) => Math.abs(p.x - q.x) + Math.abs(p.z - q.z) < 0.02;
    // con triángulos antihorarios en (x,z), al cruzar un borde p->q: p queda a un lado fijo y q al otro
    let ap = a, iz = a, de = a, ii = 0, id = 0;
    for (let i = 1; i < P.length && pts.length < 400; i++) {
      const L = P[i][1], R = P[i][0];
      if (ar(ap, de, R) >= 0) { if (ig(ap, de) || ar(ap, iz, R) < 0) { de = R; id = i; } else { if (!ig(pts[pts.length - 1], iz)) pts.push(iz.clone()); ap = iz; i = id = ii; de = iz; continue; } }
      if (ar(ap, iz, L) <= 0) { if (ig(ap, iz) || ar(ap, de, L) > 0) { iz = L; ii = i; } else { if (!ig(pts[pts.length - 1], de)) pts.push(de.clone()); ap = de; i = ii = id; iz = de; continue; } }
    }
    pts.push(b.clone()); for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i], v = Math.abs(p.y - q.y); if (v > 1 && v > Math.hypot(p.x - q.x, p.z - q.z) * 1.05) return [a.clone(), ...portales.map(([m, n]) => m.clone().lerp(n, 0.5)), b.clone()]; } return pts;
  }
}
// Equivalente a NavigationAgent3D: sigue el camino y avanza de punto en punto.
export class Agente {
  constructor(nav) { this.nav = nav; this.meta = V(1e9, 0, 0); this.pts = []; this.i = 0; this.fin = true; this.t = 0; this.nado = false; } // nado: va flotando sobre el camino, la altura no cuenta
  ir(meta) { this.meta = meta.clone(); this.pts = []; this.fin = false; }
  // flotando, lo más cercano puede ser el techo de un contenedor, que no lleva a ningún lado: ahí el camino sale desde el fondo
  _camino(pos) {
    const c = this.nav.camino(pos, this.meta), falta = (l) => (l.length ? dist(l[l.length - 1], this.meta) : 1e9); if (!this.nado || falta(c) < 2.5) return c;
    const f = this.nav.camino(V(pos.x, 1.4, pos.z), this.meta); return falta(f) < falta(c) ? f : c;
  }
  siguiente(pos) {
    if (this.fin) return pos.clone();
    if (!this.pts.length) { this.pts = this._camino(pos); this.i = 0; if (!this.pts.length) { this.fin = true; return pos.clone(); } }
    while (this.i < this.pts.length - 1 && Math.hypot(this.pts[this.i].x - pos.x, this.pts[this.i].z - pos.z) < 0.35 && (this.nado || Math.abs(this.pts[this.i].y - pos.y) < 1.1)) this.i++;
    const q = this.pts[this.i]; // si se fue lejos del camino, lo recalcula
    if (this.i > 0) { const a = this.pts[this.i - 1], dx = q.x - a.x, dy = this.nado ? 0 : q.y - a.y, dz = q.z - a.z, L = dx * dx + dy * dy + dz * dz || 1e-9, t = Math.min(1, Math.max(0, ((pos.x - a.x) * dx + (pos.y - a.y) * dy + (pos.z - a.z) * dz) / L)); if (Math.hypot(a.x + dx * t - pos.x, this.nado ? 0 : a.y + dy * t - pos.y, a.z + dz * t - pos.z) > 3) { this.pts = this._camino(pos); this.i = 0; return this.siguiente2(pos); } }
    if (this.i === this.pts.length - 1 && (this.nado ? Math.hypot(q.x - pos.x, q.z - pos.z) : dist(q, pos)) < 1) this.fin = true;
    return q.clone();
  }
  siguiente2(pos) { if (!this.pts.length) { this.fin = true; return pos.clone(); } this.i = Math.min(1, this.pts.length - 1); return this.pts[this.i].clone(); }
}
