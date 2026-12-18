// Mundo físico propio: cajas del buque (las mismas de colisiones.json que usaba Godot),
// rampas orientadas, escalas, raycast y movimiento de cápsula con deslizamiento.
// Coordenadas de Godot (Y arriba, mano derecha): la escena de Babylon usa useRightHandedSystem.

const CELDA = 4.0;

export class Mundo {
  constructor(datos) {
    this.datos = datos;
    this.cajas = [];      // {mn:[3], mx:[3], obb:null|{c,ax,ay,az,h}}
    this.grandes = [];    // índices de cajas enormes (pisos de cubierta), se revisan siempre
    this.grilla = new Map();
    this.escalas = [];
    for (const w of datos.walls || []) {
      const b = w.b;
      this._caja([b[0], b[2], b[4]], [b[1], b[3], b[5]]);
    }
    for (const f of datos.floors || []) {
      const b = f.b, y = f.y, t = Math.max(0.08, f.t ?? 0.12);
      this._caja([b[0], y - t, b[2]], [b[1], y, b[3]]);
    }
    for (const r of datos.ramps || []) this._rampa(r.a, r.b, r.w);
    for (const l of datos.ladders || []) {
      const c = l.c || l.low, y0 = Math.min(l.low[1], l.high[1]), y1 = Math.max(l.low[1], l.high[1]);
      this.escalas.push({
        mn: [c[0] - 0.5, y0 - 0.2, c[2] - 0.5], mx: [c[0] + 0.5, y1 + 1.4, c[2] + 0.5],
        arriba: l.high, abajo: l.low, titulo: l.t || '',
      });
    }
    this._marca = 0;
    this._marcas = new Uint32Array(this.cajas.length);
  }

  _caja(mn, mx, obb = null) {
    if (mx[0] - mn[0] <= 5e-4 || mx[1] - mn[1] <= 5e-4 || mx[2] - mn[2] <= 5e-4) return;
    const i = this.cajas.length;
    this.cajas.push({ mn, mx, obb });
    const nx = (mx[0] - mn[0]) / CELDA, nz = (mx[2] - mn[2]) / CELDA;
    if (nx * nz > 60) { this.grandes.push(i); return; }
    for (let x = Math.floor(mn[0] / CELDA); x <= Math.floor(mx[0] / CELDA); x++)
      for (let z = Math.floor(mn[2] / CELDA); z <= Math.floor(mx[2] / CELDA); z++) {
        const k = x * 100003 + z;
        let l = this.grilla.get(k);
        if (!l) this.grilla.set(k, (l = []));
        l.push(i);
      }
  }

  _rampa(a, b, mediaAncho) {
    const d = sub(b, a), largo = len(d);
    if (largo < 0.1) return;
    const f = scale(d, 1 / largo);
    const lado = norm(cross(f, [0, 1, 0]));
    const arriba = norm(cross(lado, f));
    const c = sub(scale(add(a, b), 0.5), scale(arriba, 0.06));
    const h = [mediaAncho, 0.06, largo / 2];
    // ejes locales: x=lado, y=arriba, z=-f (como Godot)
    const az = scale(f, -1);
    const ext = [0, 1, 2].map(k => Math.abs(lado[k]) * h[0] + Math.abs(arriba[k]) * h[1] + Math.abs(az[k]) * h[2]);
    this._caja(sub(c, ext), add(c, ext), { c, ax: lado, ay: arriba, az, h });
  }

  // Índices de cajas cerca de un AABB dado.
  cerca(mn, mx, out) {
    out.length = 0;
    const m = ++this._marca;
    for (const i of this.grandes) { this._marcas[i] = m; out.push(i); }
    for (let x = Math.floor(mn[0] / CELDA); x <= Math.floor(mx[0] / CELDA); x++)
      for (let z = Math.floor(mn[2] / CELDA); z <= Math.floor(mx[2] / CELDA); z++) {
        const l = this.grilla.get(x * 100003 + z);
        if (!l) continue;
        for (const i of l) if (this._marcas[i] !== m) { this._marcas[i] = m; out.push(i); }
      }
    return out;
  }

  // Punto de la caja más cercano a p (en mundo). Devuelve [qx,qy,qz].
  _cercano(c, p) {
    if (!c.obb) return [clamp(p[0], c.mn[0], c.mx[0]), clamp(p[1], c.mn[1], c.mx[1]), clamp(p[2], c.mn[2], c.mx[2])];
    const o = c.obb, d = sub(p, o.c);
    const lx = clamp(dot(d, o.ax), -o.h[0], o.h[0]);
    const ly = clamp(dot(d, o.ay), -o.h[1], o.h[1]);
    const lz = clamp(dot(d, o.az), -o.h[2], o.h[2]);
    return add(o.c, add(scale(o.ax, lx), add(scale(o.ay, ly), scale(o.az, lz))));
  }

  _dentro(c, p) {
    if (!c.obb) return p[0] > c.mn[0] && p[0] < c.mx[0] && p[1] > c.mn[1] && p[1] < c.mx[1] && p[2] > c.mn[2] && p[2] < c.mx[2];
    const o = c.obb, d = sub(p, o.c);
    return Math.abs(dot(d, o.ax)) < o.h[0] && Math.abs(dot(d, o.ay)) < o.h[1] && Math.abs(dot(d, o.az)) < o.h[2];
  }

  // Empuje para sacar un punto de adentro de una caja (eje de menor penetración).
  _salida(c, p) {
    if (!c.obb) {
      let best = Infinity, n = null;
      for (let k = 0; k < 3; k++) {
        const a = p[k] - c.mn[k], b = c.mx[k] - p[k];
        if (a < best) { best = a; n = [0, 0, 0]; n[k] = -1; }
        if (b < best) { best = b; n = [0, 0, 0]; n[k] = 1; }
      }
      return [n, best];
    }
    const o = c.obb, d = sub(p, o.c);
    const ax = [o.ax, o.ay, o.az];
    let best = Infinity, n = null;
    for (let k = 0; k < 3; k++) {
      const v = dot(d, ax[k]), pen = o.h[k] - Math.abs(v);
      if (pen < best) { best = pen; n = scale(ax[k], v >= 0 ? 1 : -1); }
    }
    return [n, best];
  }

  // Mueve una cápsula vertical (pies en pos) con velocidad vel durante dt.
  // Devuelve {suelo, normalSuelo, techo}. Modifica pos y vel.
  moverCapsula(pos, vel, dt, radio, alto, opciones = {}) {
    const maxPaso = 0.12;
    const total = Math.hypot(vel[0] * dt, vel[1] * dt, vel[2] * dt);
    const n = Math.max(1, Math.min(12, Math.ceil(total / maxPaso)));
    const h = dt / n;
    let suelo = false, normalSuelo = [0, 1, 0], techo = false;
    const lista = this._lista || (this._lista = []);
    const cosSuelo = opciones.cosSuelo ?? 0.6;
    for (let s = 0; s < n; s++) {
      pos[0] += vel[0] * h; pos[1] += vel[1] * h; pos[2] += vel[2] * h;
      const mn = [pos[0] - radio - 0.2, pos[1] - 0.2, pos[2] - radio - 0.2];
      const mx = [pos[0] + radio + 0.2, pos[1] + alto + 0.2, pos[2] + radio + 0.2];
      this.cerca(mn, mx, lista);
      for (let it = 0; it < 3; it++) {
        let movio = false;
        for (const i of lista) {
          const c = this.cajas[i];
          if (c.mx[0] < mn[0] || c.mn[0] > mx[0] || c.mx[1] < mn[1] || c.mn[1] > mx[1] || c.mx[2] < mn[2] || c.mn[2] > mx[2]) continue;
          const a = [pos[0], pos[1] + radio, pos[2]];
          const largoSeg = Math.max(0, alto - 2 * radio);
          // Punto del segmento más cercano a la caja: proyecciones alternadas (converge rápido en cajas).
          let t = 0.5, p, q;
          for (let k = 0; k < 4; k++) {
            p = [a[0], a[1] + largoSeg * t, a[2]];
            q = this._cercano(c, p);
            t = largoSeg > 0 ? clamp((q[1] - a[1]) / largoSeg, 0, 1) : 0;
          }
          p = [a[0], a[1] + largoSeg * t, a[2]];
          q = this._cercano(c, p);
          let d = sub(p, q), dist = len(d), nrm, pen;
          if (dist < 1e-6 || this._dentro(c, p)) {
            const [nn, pp] = this._salida(c, p);
            nrm = nn; pen = pp + radio;
          } else {
            if (dist >= radio) continue;
            nrm = scale(d, 1 / dist); pen = radio - dist;
          }
          // Pisos casi horizontales: empujar sólo hacia arriba para no resbalar en rampas.
          if (nrm[1] > cosSuelo) {
            const up = pen / nrm[1];
            pos[1] += Math.min(up, pen * 2.5);
            suelo = true; normalSuelo = nrm;
            if (vel[1] < 0) vel[1] = 0;
          } else {
            pos[0] += nrm[0] * pen; pos[1] += nrm[1] * pen; pos[2] += nrm[2] * pen;
            const vn = dot(vel, nrm);
            if (vn < 0) { vel[0] -= nrm[0] * vn; vel[1] -= nrm[1] * vn; vel[2] -= nrm[2] * vn; }
            if (nrm[1] < -0.5) techo = true;
          }
          movio = true;
        }
        if (!movio) break;
      }
    }
    return { suelo, normalSuelo, techo };
  }

  // ¿Hay piso debajo, a menos de 'hasta' metros? (para pegarse a rampas al bajar)
  sondaSuelo(pos, radio, hasta) {
    const r = this.rayo([pos[0], pos[1] + 0.3, pos[2]], [0, -1, 0], hasta + 0.3);
    if (r && r.n[1] > 0.6) return r.t - 0.3;
    return null;
  }

  capsulaLibre(pos, radio, alto) {
    const lista = [];
    this.cerca([pos[0] - radio, pos[1], pos[2] - radio], [pos[0] + radio, pos[1] + alto, pos[2] + radio], lista);
    for (const i of lista) {
      const c = this.cajas[i];
      for (let y = radio; y <= alto - radio + 1e-3; y += Math.max(0.2, (alto - 2 * radio) / 4)) {
        const p = [pos[0], pos[1] + y, pos[2]];
        const q = this._cercano(c, p);
        if (len(sub(p, q)) < radio - 0.02) return false;
      }
    }
    return true;
  }

  // Raycast contra las cajas. dir normalizado. Devuelve {t, p, n} o null.
  rayo(o, dir, maxT) {
    let mejor = null;
    const m = ++this._marca;
    const prueba = i => {
      if (this._marcas[i] === m) return;
      this._marcas[i] = m;
      const c = this.cajas[i];
      const r = c.obb ? rayoOBB(o, dir, c.obb, maxT) : rayoAABB(o, dir, c.mn, c.mx, maxT);
      if (r && (!mejor || r.t < mejor.t)) mejor = r;
    };
    for (const i of this.grandes) prueba(i);
    // DDA por la grilla XZ
    let x = Math.floor(o[0] / CELDA), z = Math.floor(o[2] / CELDA);
    const sx = dir[0] > 0 ? 1 : -1, sz = dir[2] > 0 ? 1 : -1;
    const tdx = Math.abs(dir[0]) > 1e-9 ? CELDA / Math.abs(dir[0]) : Infinity;
    const tdz = Math.abs(dir[2]) > 1e-9 ? CELDA / Math.abs(dir[2]) : Infinity;
    let tx = Math.abs(dir[0]) > 1e-9 ? ((sx > 0 ? (x + 1) * CELDA - o[0] : o[0] - x * CELDA) / Math.abs(dir[0])) : Infinity;
    let tz = Math.abs(dir[2]) > 1e-9 ? ((sz > 0 ? (z + 1) * CELDA - o[2] : o[2] - z * CELDA) / Math.abs(dir[2])) : Infinity;
    let t = 0;
    for (let pasos = 0; pasos < 400; pasos++) {
      const l = this.grilla.get(x * 100003 + z);
      if (l) for (const i of l) prueba(i);
      if (mejor && mejor.t <= Math.min(tx, tz)) break;
      if (tx < tz) { t = tx; tx += tdx; x += sx; } else { t = tz; tz += tdz; z += sz; }
      if (t > maxT) break;
    }
    if (mejor) mejor.p = add(o, scale(dir, mejor.t));
    return mejor;
  }

  visible(a, b) {
    const d = sub(b, a), L = len(d);
    if (L < 1e-4) return true;
    return !this.rayo(a, scale(d, 1 / L), L - 0.05);
  }

  escalaEn(pos) {
    for (const e of this.escalas)
      if (pos[0] > e.mn[0] && pos[0] < e.mx[0] && pos[1] + 0.9 > e.mn[1] && pos[1] < e.mx[1] && pos[2] > e.mn[2] && pos[2] < e.mx[2]) return e;
    return null;
  }
}

function rayoAABB(o, d, mn, mx, maxT) {
  let t0 = 0, t1 = maxT, eje = -1, signo = 0;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-12) { if (o[k] < mn[k] || o[k] > mx[k]) return null; continue; }
    let a = (mn[k] - o[k]) / d[k], b = (mx[k] - o[k]) / d[k], s = -1;
    if (a > b) { const tmp = a; a = b; b = tmp; s = 1; }
    if (a > t0) { t0 = a; eje = k; signo = s * (d[k] > 0 ? 1 : -1) * -1; }
    if (b < t1) t1 = b;
    if (t0 > t1) return null;
  }
  if (eje < 0) return null; // origen adentro
  const n = [0, 0, 0];
  n[eje] = d[eje] > 0 ? -1 : 1;
  return { t: t0, n };
}

function rayoOBB(o, d, b, maxT) {
  const rel = sub(o, b.c);
  const ax = [b.ax, b.ay, b.az];
  const lo = [dot(rel, ax[0]), dot(rel, ax[1]), dot(rel, ax[2])];
  const ld = [dot(d, ax[0]), dot(d, ax[1]), dot(d, ax[2])];
  const r = rayoAABB(lo, ld, [-b.h[0], -b.h[1], -b.h[2]], b.h, maxT);
  if (!r) return null;
  const n = add(scale(ax[0], r.n[0]), add(scale(ax[1], r.n[1]), scale(ax[2], r.n[2])));
  return { t: r.t, n };
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
