// Malla de navegación (la misma que horneó Godot) con A* sobre polígonos, embudo y enlaces de escala.
import { dist } from './mundo.js';

const CELDA = 4;

export class Nav {
  constructor(datos, escalas) {
    const v = datos.v;
    this.verts = [];
    for (let i = 0; i < v.length; i += 3) this.verts.push([v[i], v[i + 1], v[i + 2]]);
    // Unir vértices repetidos entre teselas por posición.
    const clave = p => `${Math.round(p[0] * 20)},${Math.round(p[1] * 10)},${Math.round(p[2] * 20)}`;
    const canon = new Map(), mapa = [];
    this.verts.forEach((p, i) => { const k = clave(p); if (!canon.has(k)) canon.set(k, i); mapa[i] = canon.get(k); });
    this.polys = datos.p.map(q => q.map(i => mapa[i]));
    this.centros = []; this.areas = []; this.vecinos = []; this.aabb = [];
    const aristas = new Map();
    this.polys.forEach((q, pi) => {
      let c = [0, 0, 0];
      for (const i of q) { const p = this.verts[i]; c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
      c = c.map(x => x / q.length);
      this.centros.push(c);
      let a = 0;
      for (let k = 1; k + 1 < q.length; k++) a += areaTri(this.verts[q[0]], this.verts[q[k]], this.verts[q[k + 1]]);
      this.areas.push(a);
      this.vecinos.push([]);
      const xs = q.map(i => this.verts[i]);
      this.aabb.push([Math.min(...xs.map(p => p[0])), Math.min(...xs.map(p => p[1])), Math.min(...xs.map(p => p[2])),
        Math.max(...xs.map(p => p[0])), Math.max(...xs.map(p => p[1])), Math.max(...xs.map(p => p[2]))]);
      for (let k = 0; k < q.length; k++) {
        const a1 = q[k], b1 = q[(k + 1) % q.length];
        const key = a1 < b1 ? `${a1}_${b1}` : `${b1}_${a1}`;
        if (aristas.has(key)) {
          const [otro] = aristas.get(key);
          this.vecinos[pi].push({ p: otro, a: a1, b: b1 });
          const q2 = this.polys[otro];
          this.vecinos[otro].push({ p: pi, a: b1, b: a1 });
        } else aristas.set(key, [pi]);
      }
    });
    this.grilla = new Map();
    this.aabb.forEach((b, i) => {
      for (let x = Math.floor(b[0] / CELDA); x <= Math.floor(b[3] / CELDA); x++)
        for (let z = Math.floor(b[2] / CELDA); z <= Math.floor(b[5] / CELDA); z++) {
          const k = x * 100003 + z;
          if (!this.grilla.has(k)) this.grilla.set(k, []);
          this.grilla.get(k).push(i);
        }
    });
    this.areaTotal = this.areas.reduce((a, b) => a + b, 0);
    // Enlaces de escala (como los NavigationLink3D de Godot).
    this.enlaces = [];
    for (const e of escalas || []) {
      const ca = this.cercano(e.abajo, 2.5), cb = this.cercano(e.arriba, 2.5);
      if (!ca || !cb || dist(ca.p, e.abajo) > 2.5 || dist(cb.p, e.arriba) > 2.5) continue;
      const pa = ca.poly, pb = cb.poly;
      const l = { a: pa, b: pb, pa: ca.p, pb: cb.p };
      this.enlaces.push(l);
      this.vecinos[pa].push({ p: pb, enlace: l, desde: ca.p, hasta: cb.p, escala: e });
      this.vecinos[pb].push({ p: pa, enlace: l, desde: cb.p, hasta: ca.p, escala: e });
    }
    this._componentes();
  }

  _componentes() {
    this.comp = new Int32Array(this.polys.length).fill(-1);
    let nc = 0;
    for (let i = 0; i < this.polys.length; i++) if (this.comp[i] < 0) {
      const st = [i]; this.comp[i] = nc;
      while (st.length) { const u = st.pop(); for (const e of this.vecinos[u]) if (this.comp[e.p] < 0) { this.comp[e.p] = nc; st.push(e.p); } }
      nc++;
    }
    const c0 = this.cercano([-8, 11.83, 0]);
    this.principal = c0 ? this.comp[c0.poly] : 0;
    this.areaPrincipal = 0;
    for (let i = 0; i < this.polys.length; i++) if (this.comp[i] === this.principal) this.areaPrincipal += this.areas[i];
  }

  // Punto más cercano de la malla principal (para rescatar bots que quedaron en islas sin salida).
  cercanoPrincipal(p) {
    let mejor = null, md = Infinity;
    for (let r = 4; r <= 40 && !mejor; r *= 2)
      for (let x = Math.floor((p[0] - r) / CELDA); x <= Math.floor((p[0] + r) / CELDA); x++)
        for (let z = Math.floor((p[2] - r) / CELDA); z <= Math.floor((p[2] + r) / CELDA); z++)
          for (const i of this.grilla.get(x * 100003 + z) || []) {
            if (this.comp[i] !== this.principal) continue;
            const c = this.centros[i], d = dist(c, p) + Math.abs(c[1] - p[1]);
            if (d < md) { md = d; mejor = c; }
          }
    return mejor;
  }

  conectado(p) { const c = this.cercano(p, 3); return !!c && this.comp[c.poly] === this.principal; }

  dentro(pi, p) {
    const q = this.polys[pi];
    // Prueba XZ por signo de productos cruz (polígonos convexos)
    let s = 0;
    for (let k = 0; k < q.length; k++) {
      const a = this.verts[q[k]], b = this.verts[q[(k + 1) % q.length]];
      const c = (b[0] - a[0]) * (p[2] - a[2]) - (b[2] - a[2]) * (p[0] - a[0]);
      if (Math.abs(c) < 1e-9) continue;
      const sg = c > 0 ? 1 : -1;
      if (s === 0) s = sg; else if (sg !== s) return false;
    }
    return true;
  }

  alturaEn(pi, p) {
    const q = this.polys[pi];
    for (let k = 1; k + 1 < q.length; k++) {
      const a = this.verts[q[0]], b = this.verts[q[k]], c = this.verts[q[k + 1]];
      const w = bary(a, b, c, p);
      if (w) return a[1] * w[0] + b[1] * w[1] + c[1] * w[2];
    }
    return this.centros[pi][1];
  }

  // Polígono que contiene p (en XZ, el de altura más parecida dentro de 'tolY').
  poligono(p, tolY = 1.6) {
    const l = this.grilla.get(Math.floor(p[0] / CELDA) * 100003 + Math.floor(p[2] / CELDA)) || [];
    let mejor = -1, md = Infinity;
    for (const i of l) {
      const b = this.aabb[i];
      if (p[0] < b[0] - 0.01 || p[0] > b[3] + 0.01 || p[2] < b[2] - 0.01 || p[2] > b[5] + 0.01) continue;
      if (!this.dentro(i, p)) continue;
      const dy = Math.abs(this.alturaEn(i, p) - p[1]);
      if (dy < tolY && dy < md) { md = dy; mejor = i; }
    }
    return mejor;
  }

  // Punto de la malla más cercano a p.
  cercano(p, radio = 6) {
    const pi = this.poligono(p);
    if (pi >= 0) return { p: [p[0], this.alturaEn(pi, p), p[2]], poly: pi };
    let mejor = null, md = Infinity;
    for (let x = Math.floor((p[0] - radio) / CELDA); x <= Math.floor((p[0] + radio) / CELDA); x++)
      for (let z = Math.floor((p[2] - radio) / CELDA); z <= Math.floor((p[2] + radio) / CELDA); z++)
        for (const i of this.grilla.get(x * 100003 + z) || []) {
          const q = this.polys[i];
          for (let k = 0; k < q.length; k++) {
            const c = puntoSegmento(p, this.verts[q[k]], this.verts[q[(k + 1) % q.length]]);
            const d = dist(c, p) + Math.abs(c[1] - p[1]) * 0.5;
            if (d < md) { md = d; mejor = { p: c, poly: i }; }
          }
        }
    return mejor;
  }

  aleatorio(filtro) {
    for (let intento = 0; intento < 60; intento++) {
      let r = Math.random() * this.areaPrincipal, i = 0;
      while (i < this.areas.length - 1 && (this.comp[i] !== this.principal || r > this.areas[i])) { if (this.comp[i] === this.principal) r -= this.areas[i]; i++; }
      const q = this.polys[i];
      const k = 1 + Math.floor(Math.random() * (q.length - 2));
      let u = Math.random(), v = Math.random();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const a = this.verts[q[0]], b = this.verts[q[k]], c = this.verts[q[k + 1]];
      const p = [a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v, a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v];
      if (!filtro || filtro(p)) return p;
    }
    return this.centros[Math.floor(Math.random() * this.centros.length)];
  }

  // Punto aleatorio de la malla principal a menos de r de p.
  cercaDe(p, r) {
    const cand = [];
    for (let x = Math.floor((p[0] - r) / CELDA); x <= Math.floor((p[0] + r) / CELDA); x++)
      for (let z = Math.floor((p[2] - r) / CELDA); z <= Math.floor((p[2] + r) / CELDA); z++)
        for (const i of this.grilla.get(x * 100003 + z) || [])
          if (this.comp[i] === this.principal && Math.abs(this.centros[i][1] - p[1]) < Math.max(3, r) && dist(this.centros[i], p) < r + 4) cand.push(i);
    for (let k = 0; k < 40 && cand.length; k++) {
      const i = cand[Math.floor(Math.random() * cand.length)], q = this.polys[i];
      const t = 1 + Math.floor(Math.random() * (q.length - 2));
      let u = Math.random(), v = Math.random(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const a = this.verts[q[0]], b = this.verts[q[t]], c = this.verts[q[t + 1]];
      const pt = [a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v, a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v];
      if (dist(pt, p) < r) return pt;
    }
    return this.cercano(p, r + 6)?.p || p;
  }

  // Camino de a hasta b: lista de puntos (esquinas) tras el embudo.
  camino(a, b) {
    const ca = this.cercano(a), cb = this.cercano(b);
    if (!ca || !cb) return null;
    const ini = ca.poly, fin = cb.poly;
    if (ini === fin) return [cb.p];
    const g = new Map([[ini, 0]]), prev = new Map();
    const heap = [[dist(this.centros[ini], cb.p), ini]];
    const push = it => { heap.push(it); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const cerrado = new Set();
    let n = 0;
    while (heap.length && n++ < 60000) {
      const [, u] = pop();
      if (u === fin) break;
      if (cerrado.has(u)) continue;
      cerrado.add(u);
      for (const e of this.vecinos[u]) {
        if (cerrado.has(e.p)) continue;
        const costo = e.enlace ? dist(e.desde, e.hasta) * 3 : dist(this.centros[u], this.centros[e.p]);
        const ng = g.get(u) + costo;
        if (ng < (g.get(e.p) ?? Infinity)) {
          g.set(e.p, ng); prev.set(e.p, [u, e]);
          push([ng + dist(this.centros[e.p], cb.p), e.p]);
        }
      }
    }
    if (!prev.has(fin)) return null;
    const cadena = [];
    for (let u = fin; u !== ini;) { const [pu, e] = prev.get(u); cadena.unshift({ ...e, _c: this.centros[pu] }); u = pu; }
    // Embudo por tramos separados por enlaces de escala.
    const puntos = [];
    let desde = ca.p, portales = [];
    for (const e of cadena) {
      if (e.enlace) {
        puntos.push(...this._embudo(desde, e.desde, portales));
        const h = e.hasta.slice(); h.escala = true; h.desde = e.desde;
        puntos.push(h);
        desde = e.hasta; portales = [];
      } else portales.push(orientar(this.verts[e.a], this.verts[e.b], desdeCentro(this, cadena, e)));
    }
    puntos.push(...this._embudo(desde, cb.p, portales));
    return puntos;
  }

  _embudo(a, b, portales) {
    // "Simple stupid funnel" en XZ. Portales: [izq, der] vistos desde el polígono actual.
    const pts = [[a, a], ...portales, [b, b]];
    const out = [];
    let apex = a, li = 0, ri = 0, izq = pts[0][0], der = pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const [L, R] = pts[i];
      if (area2(apex, der, R) <= 0) {
        if (igual(apex, der) || area2(apex, izq, R) > 0) { der = R; ri = i; }
        else { out.push(izq); apex = izq; li = ri = li; izq = der = apex; i = li; continue; }
      }
      if (area2(apex, izq, L) >= 0) {
        if (igual(apex, izq) || area2(apex, der, L) < 0) { izq = L; li = i; }
        else { out.push(der); apex = der; li = ri = ri; izq = der = apex; i = ri; continue; }
      }
    }
    out.push(b);
    return out;
  }
}

export let SIGNO = 1; export function __setSigno(s) { SIGNO = s; }
function desdeCentro(nav, cadena, e) { return e._c; }
function orientar(p, q, c) { return area2(c, p, q) * SIGNO > 0 ? [p, q] : [q, p]; }
function area2(a, b, c) { return (c[0] - a[0]) * (b[2] - a[2]) - (b[0] - a[0]) * (c[2] - a[2]); }
function igual(a, b) { return Math.abs(a[0] - b[0]) < 1e-4 && Math.abs(a[2] - b[2]) < 1e-4; }
function areaTri(a, b, c) { return Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2; }
function bary(a, b, c, p) {
  const v0x = b[0] - a[0], v0z = b[2] - a[2], v1x = c[0] - a[0], v1z = c[2] - a[2], v2x = p[0] - a[0], v2z = p[2] - a[2];
  const den = v0x * v1z - v1x * v0z;
  if (Math.abs(den) < 1e-12) return null;
  const v = (v2x * v1z - v1x * v2z) / den, w = (v0x * v2z - v2x * v0z) / den, u = 1 - v - w;
  if (u < -1e-3 || v < -1e-3 || w < -1e-3) return null;
  return [u, v, w];
}
function puntoSegmento(p, a, b) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const L = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / L));
  return [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t];
}
