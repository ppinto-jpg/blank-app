// Física propia: el buque son cajas (derechas o giradas); cuerpos = cápsulas verticales; granadas y trozos = esferas.
// Capas del original: 1 sólido, 2 cuerpos, 4 zonas de escala, 8 barandas (frenan al cuerpo, no a las balas).
import { V, mas, menos, por, norm, punto, clamp, TAU } from './base.js';
const CEL = 4, NX = 48, NZ = 14, X0 = -96, Z0 = -28;
const _l = [0, 0, 0];

export class Caja {
  constructor(mn, mx, capa, meta = {}) {
    this.capa = capa; this.apagada = false; this.k = ''; Object.assign(this, meta);
    this.mn = mn; this.mx = mx; this.c = por(mas(mn, mx), 0.5); this.h = por(menos(mx, mn), 0.5); this.ejes = null; this._m = 0;
  }
  static girada(c, h, ejes, capa, meta) {
    const e = V(0, 0, 0); ejes.forEach((a, i) => { const k = [h.x, h.y, h.z][i]; e.x += Math.abs(a.x) * k; e.y += Math.abs(a.y) * k; e.z += Math.abs(a.z) * k; });
    const b = new Caja(menos(c, e), mas(c, e), capa, meta); b.h = h; b.ejes = ejes; return b;
  }
}

export class Mundo {
  constructor() { this.celdas = Array.from({ length: NX * NZ }, () => []); this.cajas = []; this.cuerpos = []; this.escalas = []; this.bolas = []; this._sello = 0; }
  _rango(mn, mx) {
    return [clamp(Math.floor((mn.x - X0) / CEL), 0, NX - 1), clamp(Math.floor((mx.x - X0) / CEL), 0, NX - 1), clamp(Math.floor((mn.z - Z0) / CEL), 0, NZ - 1), clamp(Math.floor((mx.z - Z0) / CEL), 0, NZ - 1)];
  }
  poner(b) { const [a, c, d, e] = this._rango(b.mn, b.mx); for (let i = a; i <= c; i++) for (let j = d; j <= e; j++) this.celdas[i * NZ + j].push(b); this.cajas.push(b); return b; }
  sacar(b) {
    const [a, c, d, e] = this._rango(b.mn, b.mx);
    for (let i = a; i <= c; i++) for (let j = d; j <= e; j++) { const l = this.celdas[i * NZ + j], k = l.indexOf(b); if (k >= 0) l.splice(k, 1); }
    this.cajas.splice(this.cajas.indexOf(b), 1); b.apagada = true;
  }
  cerca(mn, mx, mask, sal) {
    sal.length = 0; const s = ++this._sello, [a, c, d, e] = this._rango(mn, mx);
    for (let i = a; i <= c; i++) for (let j = d; j <= e; j++) for (const b of this.celdas[i * NZ + j]) {
      if (b._m === s || b.apagada || !(b.capa & mask)) continue; b._m = s;
      if (b.mn.x < mx.x && b.mx.x > mn.x && b.mn.y < mx.y && b.mx.y > mn.y && b.mn.z < mx.z && b.mx.z > mn.z) sal.push(b);
    }
    return sal;
  }
  // Rayo de a hasta b. Devuelve {position, normal, caja, ent} o null. Si arranca adentro de una caja, esa no cuenta (como en Godot).
  rayo(a, b, mask = 1, excluir = null) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; let t = 1, nx = 0, ny = 0, nz = 0, caja = null, ent = null;
    if (mask & 9) {
      const s = ++this._sello;
      let i = Math.floor((a.x - X0) / CEL), j = Math.floor((a.z - Z0) / CEL);
      const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
      const tdx = dx ? Math.abs(CEL / dx) : Infinity, tdz = dz ? Math.abs(CEL / dz) : Infinity;
      let tx = dx ? ((i + (dx > 0 ? 1 : 0)) * CEL + X0 - a.x) / dx : Infinity, tz = dz ? ((j + (dz > 0 ? 1 : 0)) * CEL + Z0 - a.z) / dz : Infinity;
      for (let paso = 0; paso < 200; paso++) {
        if (i >= 0 && i < NX && j >= 0 && j < NZ) for (const q of this.celdas[i * NZ + j]) {
          if (q._m === s || q.apagada || !(q.capa & mask)) continue; q._m = s;
          let ox = a.x - q.c.x, oy = a.y - q.c.y, oz = a.z - q.c.z, ux = dx, uy = dy, uz = dz;
          const e = q.ejes;
          if (e) { const px = ox, py = oy, pz = oz; ox = px * e[0].x + py * e[0].y + pz * e[0].z; oy = px * e[1].x + py * e[1].y + pz * e[1].z; oz = px * e[2].x + py * e[2].y + pz * e[2].z; ux = dx * e[0].x + dy * e[0].y + dz * e[0].z; uy = dx * e[1].x + dy * e[1].y + dz * e[1].z; uz = dx * e[2].x + dy * e[2].y + dz * e[2].z; }
          let t0 = -Infinity, t1 = Infinity, eje = 0;
          if (ux === 0) { if (Math.abs(ox) > q.h.x) continue; } else { const k = 1 / ux, m = Math.abs(k) * q.h.x, c = -ox * k; if (c - m > t0) { t0 = c - m; eje = 0; } if (c + m < t1) t1 = c + m; }
          if (uy === 0) { if (Math.abs(oy) > q.h.y) continue; } else { const k = 1 / uy, m = Math.abs(k) * q.h.y, c = -oy * k; if (c - m > t0) { t0 = c - m; eje = 1; } if (c + m < t1) t1 = c + m; }
          if (uz === 0) { if (Math.abs(oz) > q.h.z) continue; } else { const k = 1 / uz, m = Math.abs(k) * q.h.z, c = -oz * k; if (c - m > t0) { t0 = c - m; eje = 2; } if (c + m < t1) t1 = c + m; }
          if (t0 > t1 || t0 < 0 || t0 >= t) continue;
          t = t0; caja = q; const sg = (eje === 0 ? ux : eje === 1 ? uy : uz) > 0 ? -1 : 1;
          if (e) { nx = e[eje].x * sg; ny = e[eje].y * sg; nz = e[eje].z * sg; } else { nx = eje === 0 ? sg : 0; ny = eje === 1 ? sg : 0; nz = eje === 2 ? sg : 0; }
        }
        const sig = Math.min(tx, tz); if (sig > t || sig > 1) break;
        if (tx < tz) { i += si; tx += tdx; } else { j += sj; tz += tdz; }
        if ((i < 0 && si < 0) || (i >= NX && si > 0) || (j < 0 && sj < 0) || (j >= NZ && sj > 0)) break;
      }
    }
    if (mask & 2) for (const q of this.cuerpos) {
      if (!q.activo || (excluir && excluir.includes(q))) continue;
      const r = this._rayoCapsula(a, dx, dy, dz, q); if (r && r.t < t) { t = r.t; nx = r.n.x; ny = r.n.y; nz = r.n.z; caja = null; ent = q; }
    }
    if (!caja && !ent) return null;
    return { position: V(a.x + dx * t, a.y + dy * t, a.z + dz * t), normal: V(nx, ny, nz), caja, cuerpo: ent, ent: ent ? ent.dueno : null, t };
  }
  _rayoCapsula(a, dx, dy, dz, q) {
    const p = q.pos, r = q.r, y0 = p.y + r, y1 = p.y + q.alto - r, ox = a.x - p.x, oz = a.z - p.z; let mejor = null;
    const A = dx * dx + dz * dz, B = ox * dx + oz * dz, C = ox * ox + oz * oz - r * r;
    if (A > 1e-12) { const D = B * B - A * C; if (D >= 0) { const t = (-B - Math.sqrt(D)) / A, y = a.y + dy * t; if (t >= 0 && t <= 1 && y >= y0 && y <= y1) mejor = { t, n: V((ox + dx * t) / r, 0, (oz + dz * t) / r) }; } else return null; }
    const L = A + dy * dy;
    for (const yc of [y0, y1]) { const oy = a.y - yc, b = B + oy * dy, c = ox * ox + oz * oz + oy * oy - r * r, D = b * b - L * c; if (D < 0) continue; const t = (-b - Math.sqrt(D)) / L; if (t >= 0 && t <= 1 && (!mejor || t < mejor.t)) mejor = { t, n: V((ox + dx * t) / r, (oy + dy * t) / r, (oz + dz * t) / r) }; }
    return mejor;
  }
  // Punto más cercano entre el segmento vertical (x, y0..y1, z) y la caja. Devuelve en _l la normal hacia afuera y retorna la distancia (negativa = adentro).
  _segCaja(x, y0, y1, z, b) {
    if (!b.ejes) {
      const cx = clamp(x, b.mn.x, b.mx.x), cz = clamp(z, b.mn.z, b.mx.z), dx = x - cx, dz = z - cz;
      const dy = y0 > b.mx.y ? y0 - b.mx.y : y1 < b.mn.y ? y1 - b.mn.y : 0, d = Math.hypot(dx, dy, dz);
      if (d > 1e-7) { _l[0] = dx / d; _l[1] = dy / d; _l[2] = dz / d; return d; }
      const sal = [x - b.mn.x, b.mx.x - x, y1 - b.mn.y, b.mx.y - y0, z - b.mn.z, b.mx.z - z]; let k = 0; for (let i = 1; i < 6; i++) if (sal[i] < sal[k]) k = i;
      _l[0] = _l[1] = _l[2] = 0; _l[k >> 1] = k & 1 ? 1 : -1; return -sal[k];
    }
    const e = b.ejes, loc = (py) => { const ox = x - b.c.x, oy = py - b.c.y, oz = z - b.c.z; return [ox * e[0].x + oy * e[0].y + oz * e[0].z, ox * e[1].x + oy * e[1].y + oz * e[1].z, ox * e[2].x + oy * e[2].y + oz * e[2].z]; };
    const A = loc(y0), Bq = loc(y1), u = [Bq[0] - A[0], Bq[1] - A[1], Bq[2] - A[2]], uu = u[0] * u[0] + u[1] * u[1] + u[2] * u[2] || 1e-9, H = [b.h.x, b.h.y, b.h.z];
    let mejor = Infinity, mp = null, mq = null;
    for (const t0 of [0, 0.5, 1]) {
      let t = t0, p, q;
      for (let i = 0; i < 10; i++) { p = [A[0] + u[0] * t, A[1] + u[1] * t, A[2] + u[2] * t]; q = [clamp(p[0], -H[0], H[0]), clamp(p[1], -H[1], H[1]), clamp(p[2], -H[2], H[2])]; const nt = clamp(((q[0] - A[0]) * u[0] + (q[1] - A[1]) * u[1] + (q[2] - A[2]) * u[2]) / uu, 0, 1); if (Math.abs(nt - t) < 1e-5) break; t = nt; }
      p = [A[0] + u[0] * t, A[1] + u[1] * t, A[2] + u[2] * t]; q = [clamp(p[0], -H[0], H[0]), clamp(p[1], -H[1], H[1]), clamp(p[2], -H[2], H[2])];
      const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (d < mejor) { mejor = d; mp = p; mq = q; }
    }
    let n; let d = mejor;
    if (d > 1e-7) n = [(mp[0] - mq[0]) / d, (mp[1] - mq[1]) / d, (mp[2] - mq[2]) / d];
    else { // el segmento la cruza: salir por la cara con menos recorrido
      let k = 0, m = Infinity; for (let i = 0; i < 3; i++) for (const s of [0, 1]) { const lo = Math.min(A[i], Bq[i]), hi = Math.max(A[i], Bq[i]), w = s ? H[i] - lo : hi + H[i]; if (w < m) { m = w; k = i * 2 + s; } }
      n = [0, 0, 0]; n[k >> 1] = k & 1 ? 1 : -1; d = -m;
    }
    for (let i = 0; i < 3; i++) { const c = ['x', 'y', 'z'][i]; _l[i] = e[0][c] * n[0] + e[1][c] * n[1] + e[2][c] * n[2]; }
    return d;
  }
  capsulaLibre(p, r, alto, mask, margen = 0) {
    const rr = r + margen, l = this.cerca(V(p.x - rr, p.y - margen, p.z - rr), V(p.x + rr, p.y + alto + margen, p.z + rr), mask, []);
    for (const b of l) if (this._segCaja(p.x, p.y + r, p.y + alto - r, p.z, b) < rr) return false;
    return true;
  }
  // Mover y deslizar un personaje. o = {pos, vel, r, alto, enPiso, enPared, nPared, nPiso, mask, cosPiso, pegar}
  mover(o, dt) {
    const p = o.pos, v = o.vel, venia = o.enPiso; let sube = 0;
    if (venia && v.y <= 0.01 && o.nPiso) sube = clamp(-(o.nPiso.x * v.x + o.nPiso.z * v.z) / o.nPiso.y, -12, 12);
    const mx = v.x * dt, my = (v.y + sube) * dt, mz = v.z * dt, n = Math.max(1, Math.ceil(Math.hypot(mx, my, mz) / (o.r * 0.45)));
    o.enPiso = false; o.enPared = false; o.enTecho = false; let nPiso = null; const l = this._tmp || (this._tmp = []);
    for (let s = 0; s < n; s++) {
      p.x += mx / n; p.y += my / n; p.z += mz / n;
      this.cerca(V(p.x - o.r - 0.1, p.y - 0.1, p.z - o.r - 0.1), V(p.x + o.r + 0.1, p.y + o.alto + 0.1, p.z + o.r + 0.1), o.mask, l);
      for (let it = 0; it < 4; it++) {
        let toco = false;
        for (const b of l) {
          const d = this._segCaja(p.x, p.y + o.r, p.y + o.alto - o.r, p.z, b); if (d >= o.r) continue;
          const nx = _l[0], ny = _l[1], nz = _l[2], f = o.r - d; if (f > 0.0005) toco = true;
          if (ny > o.cosPiso) { p.y += Math.min(f / ny, 0.3); if (!nPiso || ny > nPiso.y) nPiso = V(nx, ny, nz); if (v.y < 0) v.y = 0; }
          else if (ny < -0.6) { p.x += nx * f; p.y += ny * f; p.z += nz * f; o.enTecho = true; if (v.y > 0) v.y = 0; }
          else {
            // pared: se sale en horizontal para no trepar por los bordes
            const h = Math.hypot(nx, nz); if (h < 0.05) { p.y += ny * f; continue; }
            const ux = nx / h, uz = nz / h, k = Math.min(f / h, 0.4); p.x += ux * k; p.z += uz * k; o.enPared = true; o.nPared = V(ux, 0, uz);
            const vn = v.x * ux + v.z * uz; if (vn < 0) { v.x -= ux * vn; v.z -= uz * vn; }
          }
        }
        if (!toco) break;
      }
    }
    if (nPiso) { o.enPiso = true; o.nPiso = nPiso; } else if (v.y <= 0.01) this._pegar(o, venia ? o.pegar : 0.02);
    return o;
  }
  _pegar(o, largo) {
    const p = o.pos, l = this.cerca(V(p.x - o.r, p.y - largo - 0.05, p.z - o.r), V(p.x + o.r, p.y + o.r * 2, p.z + o.r), o.mask, this._tmp2 || (this._tmp2 = [])); let y = p.y, n = null;
    for (let i = 0; i < 24; i++) {
      let d = Infinity; for (const b of l) { const e = this._segCaja(p.x, y + o.r, y + o.r + 0.01, p.z, b); if (e < d) { d = e; n = V(_l[0], _l[1], _l[2]); } }
      const libre = d - o.r; if (libre < 0.002) { if (n && n.y > o.cosPiso) { p.y = y; o.enPiso = true; o.nPiso = n; if (o.vel.y < 0) o.vel.y = 0; } return; }
      y -= Math.max(libre, 0.001); if (p.y - y > largo) return;
    }
  }
  escalaEn(p, actual, enPiso = false) {
    const toca = (e) => (enPiso && Math.abs(p.y - e.arriba.y) < 0.4 && Math.hypot(p.x - e.arriba.x, p.z - e.arriba.z) < 0.8) || p.x + 0.4 > e.mn.x && p.x - 0.4 < e.mx.x && p.z + 0.4 > e.mn.z && p.z - 0.4 < e.mx.z && p.y + 1.7 > e.mn.y && p.y + 0.1 < e.mx.y;
    if (actual && !enPiso && toca(actual)) return actual; let m = null, md = 1e9; for (const e of this.escalas) { if (!toca(e)) continue; const d = Math.min(Math.hypot(p.x - e.c.x, p.z - e.c.z), Math.abs(p.y - e.arriba.y) < 0.4 ? Math.hypot(p.x - e.arriba.x, p.z - e.arriba.z) : 9); if (d < md) { md = d; m = e; } } return m; // si hay dos juntas, la más cercana
  }
  // ---- esferas con rebote ----
  bola(o) { const b = { pos: V(), vel: V(), giro: V(), r: 0.06, rebote: 0.35, roce: 0.8, freno: 0.15, g: 9.8, mask: 1, quieta: false, ...o }; this.bolas.push(b); return b; }
  quitarBola(b) { const i = this.bolas.indexOf(b); if (i >= 0) this.bolas.splice(i, 1); }
  pasoBolas(dt) {
    const l = [];
    for (const b of this.bolas.slice()) {
      if (b.quieta) continue;
      b.vel.y -= b.g * dt; const k = Math.max(0, 1 - b.freno * dt); b.vel.multiplyScalar(k);
      const n = Math.max(1, Math.ceil(b.vel.length() * dt / (b.r * 0.9)));
      for (let s = 0; s < n && !b.quieta; s++) {
        const p = b.pos; p.addScaledVector(b.vel, dt / n);
        this.cerca(V(p.x - b.r, p.y - b.r, p.z - b.r), V(p.x + b.r, p.y + b.r, p.z + b.r), b.mask, l);
        for (const q of l) {
          const d = this._segCaja(p.x, p.y, p.y, p.z, q); if (d >= b.r) continue;
          const N = V(_l[0], _l[1], _l[2]); p.addScaledVector(N, b.r - d); const vn = punto(b.vel, N);
          if (vn < 0) {
            const golpe = b.vel.length(), t = V(b.vel.x - N.x * vn, b.vel.y - N.y * vn, b.vel.z - N.z * vn), reb = -vn < 0.6 ? 0 : b.rebote, f = Math.max(0, 1 - b.roce * (-vn > 1 ? 0.25 : dt * 6));
            b.vel.copy(t.multiplyScalar(f)).addScaledVector(N, -vn * reb); b.giro.multiplyScalar(-vn > 1 ? 0.7 : 0.9);
            if (b.alChocar) b.alChocar(golpe, N, q);
          }
        }
      }
      if (b.pos.y < -20) this.quitarBola(b);
    }
  }
}

// Arma todas las colisiones del buque a partir de colisiones.json. Devuelve {mundo, formas}.
export function construirMundo(d) {
  const m = new Mundo(), formas = {};
  const caja = (b, capa, meta) => { const t = [b[1] - b[0], b[3] - b[2], b[5] - b[4]]; if (Math.min(...t) <= 0.0005) return null; return m.poner(new Caja(V(b[0], b[2], b[4]), V(b[1], b[3], b[5]), capa, meta)); };
  for (const f of d.floors) { const b = f.b, t = Math.max(0.08, f.t ?? 0.12); caja([b[0], b[1], f.y - t, f.y, b[2], b[3]], 1, { piso: true }); }
  for (const r of d.ramps) {
    const a = V(...r.a), b = V(...r.b), dir = menos(b, a), largo = dir.length(); if (largo < 0.1) continue;
    const f = norm(dir), lado = norm(V(f.y * 0 - f.z * 1, 0, f.x)), arr = norm(V().crossVectors(lado, f));
    m.poner(Caja.girada(menos(por(mas(a, b), 0.5), por(arr, 0.06)), V(r.w, 0.06, largo / 2), [lado, arr, por(f, -1)], 1, { piso: true, rampa: true }));
  }
  // borda: pared invisible alrededor del casco para que nadie se caiga al agua
  const hb = d.halfBeam || [], y0 = (d.decks?.cub_ppal ?? 11.83) - 0.3, y1 = y0 + 22; let popa = 1e9;
  for (const f of d.floors) if (Math.abs(f.y - (y0 + 0.3)) < 0.05) popa = Math.min(popa, f.b[0]);
  if (popa > 1e8 && hb.length) popa = hb[0][0];
  for (const lado of [-1, 1]) for (let i = 0; i < hb.length - 1; i++) {
    const a = hb[i], b = hb[i + 1], xa = Math.max(a[0], popa), xb = b[0]; if (xb <= popa) continue; let za = a[1]; const zb = b[1]; if (za <= 0.01 && zb <= 0.01) continue;
    if (xa > a[0]) za = a[1] + (zb - a[1]) * (xa - a[0]) / (xb - a[0]);
    const p0 = V(xa, 0, (za + 0.15) * lado), p1 = V(xb, 0, (zb + 0.15) * lado), dir = norm(menos(p1, p0)), c = por(mas(p0, p1), 0.5); c.y = (y0 + y1) / 2;
    m.poner(Caja.girada(c, V((p0.distanceTo(p1) + 0.4) / 2, (y1 - y0) / 2, 0.15), [dir, V(0, 1, 0), norm(V().crossVectors(dir, V(0, 1, 0)))], 1, { borda: true }));
  }
  if (hb.length > 1) { let z = 14; for (const e of hb) if (e[0] <= popa + 6) z = Math.max(z, e[1]); caja([popa - 0.35, popa - 0.05, y0, y1, -z - 0.5, z + 0.5], 1, { borda: true }); }
  for (const w of d.walls) { const c = caja(w.b, 1, { k: w.k || '', v: w.v, r: w.r, pared: true }); if (!c) continue; if (w.v !== undefined) formas['v' + w.v] = c; if (w.r !== undefined) formas['r' + w.r] = c; }
  for (const w of d.walls_rot || []) { const o = w.obb; m.poner(Caja.girada(V(...o.c), V(...o.h), [V(...o.ax), V(...o.ay), V(...o.az)], 1, { k: w.k || '' })); }
  for (const w of d.railings || []) caja(w.b, 8, { k: 'baranda' });
  for (const l of d.ladders) {
    const c = l.c || l.low, a = Math.min(l.low[1], l.high[1]), b = Math.max(l.low[1], l.high[1]), h = (b - a + 1.6) / 2, cy = (a + b) / 2 + 0.6, ex = l.ext ? l.ext[0] : 0.5, ez = l.ext ? l.ext[1] : 0.5;
    m.escalas.push({ mn: V(c[0] - ex, cy - h, c[2] - ez), mx: V(c[0] + ex, cy + h, c[2] + ez), c: V(c[0], cy, c[2]), arriba: V(...l.high), abajo: V(...l.low), titulo: l.t || '' });
  }
  return { mundo: m, formas };
}
