// Mundo físico propio: cajas del buque (las mismas de colisiones.json que usaba Godot),
// rampas orientadas, escalas, raycast y movimiento de cápsula con deslizamiento.
// Coordenadas de Godot (Y arriba, mano derecha): la escena de Babylon usa useRightHandedSystem.

const CELDA = 4.0;
const CELDA_T = 2.0;
const ESCALON = 0.36;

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

  // Paredes y mamparos del modelo real (datos/paredes.bin.gz, ver build_colision.mjs).
  cargarParedes(buf) {
    const cab = new Float32Array(buf, 0, 5);
    const mn = [cab[0], cab[1], cab[2]], nv = cab[3], nt = cab[4];
    const V = new Int16Array(buf, 20, nv * 3);
    let off = 20 + nv * 6; off += (4 - off % 4) % 4;
    const D = new Int32Array(buf, off, nt * 3);
    const T = this.tri = new Float32Array(nt * 9);
    this.triN = new Float32Array(nt * 3);
    this.triY = new Float32Array(nt * 2);
    let id = 0;
    for (let i = 0; i < nt * 3; i++) {
      id += D[i];
      T[i * 3] = V[id * 3] / 100 + mn[0]; T[i * 3 + 1] = V[id * 3 + 1] / 100 + mn[1]; T[i * 3 + 2] = V[id * 3 + 2] / 100 + mn[2];
    }
    this.triGrilla = new Map();
    this.nTri = nt;
    this._marcasT = new Uint32Array(nt);
    for (let t = 0; t < nt; t++) {
      const o = t * 9;
      const ux = T[o + 3] - T[o], uy = T[o + 4] - T[o + 1], uz = T[o + 5] - T[o + 2];
      const vx = T[o + 6] - T[o], vy = T[o + 7] - T[o + 1], vz = T[o + 8] - T[o + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1;
      this.triN[t * 3] = nx / L; this.triN[t * 3 + 1] = ny / L; this.triN[t * 3 + 2] = nz / L;
      const x0 = Math.min(T[o], T[o + 3], T[o + 6]), x1 = Math.max(T[o], T[o + 3], T[o + 6]);
      const z0 = Math.min(T[o + 2], T[o + 5], T[o + 8]), z1 = Math.max(T[o + 2], T[o + 5], T[o + 8]);
      this.triY[t * 2] = Math.min(T[o + 1], T[o + 4], T[o + 7]); this.triY[t * 2 + 1] = Math.max(T[o + 1], T[o + 4], T[o + 7]);
      for (let x = Math.floor(x0 / CELDA_T); x <= Math.floor(x1 / CELDA_T); x++)
        for (let z = Math.floor(z0 / CELDA_T); z <= Math.floor(z1 / CELDA_T); z++) {
          const k = x * 100003 + z; let l = this.triGrilla.get(k);
          if (!l) this.triGrilla.set(k, (l = [])); l.push(t);
        }
    }
    for (const [k, l] of this.triGrilla) this.triGrilla.set(k, Uint32Array.from(l));
  }

  _trisCerca(mn, mx, out) {
    out.length = 0;
    if (!this.tri) return out;
    const m = ++this._marcaT || (this._marcaT = 1);
    for (let x = Math.floor(mn[0] / CELDA_T); x <= Math.floor(mx[0] / CELDA_T); x++)
      for (let z = Math.floor(mn[2] / CELDA_T); z <= Math.floor(mx[2] / CELDA_T); z++) {
        const l = this.triGrilla.get(x * 100003 + z); if (!l) continue;
        for (let i = 0; i < l.length; i++) {
          const t = l[i];
          if (this._marcasT[t] === m) continue; this._marcasT[t] = m;
          if (this.triY[t * 2] > mx[1] || this.triY[t * 2 + 1] < mn[1]) continue;
          out.push(t);
        }
      }
    return out;
  }

  // Punto del triángulo t más cercano a p (Ericson, Real-Time Collision Detection 5.1.5).
  _cercanoTri(t, p) {
    const T = this.tri, o = t * 9;
    const ax = T[o], ay = T[o + 1], az = T[o + 2];
    const abx = T[o + 3] - ax, aby = T[o + 4] - ay, abz = T[o + 5] - az;
    const acx = T[o + 6] - ax, acy = T[o + 7] - ay, acz = T[o + 8] - az;
    const apx = p[0] - ax, apy = p[1] - ay, apz = p[2] - az;
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
    if (d1 <= 0 && d2 <= 0) return [ax, ay, az];
    const bpx = p[0] - T[o + 3], bpy = p[1] - T[o + 4], bpz = p[2] - T[o + 5];
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) return [T[o + 3], T[o + 4], T[o + 5]];
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [ax + abx * v, ay + aby * v, az + abz * v]; }
    const cpx = p[0] - T[o + 6], cpy = p[1] - T[o + 7], cpz = p[2] - T[o + 8];
    const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
    if (d6 >= 0 && d5 <= d6) return [T[o + 6], T[o + 7], T[o + 8]];
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [ax + acx * w, ay + acy * w, az + acz * w]; }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
      const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
      return [T[o + 3] + (T[o + 6] - T[o + 3]) * w, T[o + 4] + (T[o + 7] - T[o + 4]) * w, T[o + 5] + (T[o + 8] - T[o + 5]) * w];
    }
    const den = 1 / (va + vb + vc), v = vb * den, w = vc * den;
    return [ax + abx * v + acx * w, ay + aby * v + acy * w, az + abz * v + acz * w];
  }

  _rayoTri(t, o, d, maxT) {
    const T = this.tri, k = t * 9;
    const e1x = T[k + 3] - T[k], e1y = T[k + 4] - T[k + 1], e1z = T[k + 5] - T[k + 2];
    const e2x = T[k + 6] - T[k], e2y = T[k + 7] - T[k + 1], e2z = T[k + 8] - T[k + 2];
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-10) return -1;
    const inv = 1 / det, sx = o[0] - T[k], sy = o[1] - T[k + 1], sz = o[2] - T[k + 2];
    const u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) return -1;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv; if (v < 0 || u + v > 1) return -1;
    const tt = (e2x * qx + e2y * qy + e2z * qz) * inv;
    return tt > 1e-4 && tt < maxT ? tt : -1;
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
        // Paredes del modelo real
        const tl = this._trisCerca(mn, mx, this._listaT || (this._listaT = []));
        for (const t of tl) {
          const a = [pos[0], pos[1] + radio, pos[2]];
          const largoSeg = Math.max(0, alto - 2 * radio);
          let tt = 0.5, p, q;
          for (let k = 0; k < 4; k++) {
            p = [a[0], a[1] + largoSeg * tt, a[2]];
            q = this._cercanoTri(t, p);
            tt = largoSeg > 0 ? clamp((q[1] - a[1]) / largoSeg, 0, 1) : 0;
          }
          p = [a[0], a[1] + largoSeg * tt, a[2]];
          q = this._cercanoTri(t, p);
          const dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2];
          const dd = Math.hypot(dx, dy, dz);
          if (dd >= radio) continue;
          // Escalón bajo: subir en vez de frenar
          if (q[1] - pos[1] < ESCALON && q[1] > pos[1] - 0.05 && vel[1] <= 0.5 && !opciones.sinEscalon) {
            pos[1] = q[1] + 0.005; suelo = true; if (vel[1] < 0) vel[1] = 0; movio = true; continue;
          }
          let nx, ny, nz, pen;
          if (dd < 1e-6) { nx = this.triN[t * 3]; ny = this.triN[t * 3 + 1]; nz = this.triN[t * 3 + 2]; pen = radio; }
          else { nx = dx / dd; ny = dy / dd; nz = dz / dd; pen = radio - dd; }
          // Paredes: empuje horizontal (no levantar al jugador por rozar una pared)
          if (Math.abs(ny) < 0.6) { const h = Math.hypot(nx, nz) || 1; nx /= h; nz /= h; ny = 0; }
          pos[0] += nx * pen; pos[1] += ny * pen; pos[2] += nz * pen;
          const vn = vel[0] * nx + vel[1] * ny + vel[2] * nz;
          if (vn < 0) { vel[0] -= nx * vn; vel[1] -= ny * vn; vel[2] -= nz * vn; }
          if (ny < -0.5) techo = true;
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
    for (const t of this._trisCerca([pos[0] - radio, pos[1] + ESCALON, pos[2] - radio], [pos[0] + radio, pos[1] + alto, pos[2] + radio], [])) {
      for (let y = radio; y <= alto - radio + 1e-3; y += Math.max(0.2, (alto - 2 * radio) / 4)) {
        const p = [pos[0], pos[1] + y, pos[2]];
        if (len(sub(p, this._cercanoTri(t, p))) < radio - 0.02) return false;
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
    if (this.tri) {
      const lim = mejor ? mejor.t : maxT;
      const rt = this._rayoTris(o, dir, lim);
      if (rt && (!mejor || rt.t < mejor.t)) mejor = rt;
    }
    if (mejor) mejor.p = add(o, scale(dir, mejor.t));
    return mejor;
  }

  _rayoTris(o, dir, maxT) {
    const m = ++this._marcaT || (this._marcaT = 1);
    let mejorT = maxT, mejorTri = -1;
    const C = CELDA_T;
    let x = Math.floor(o[0] / C), z = Math.floor(o[2] / C);
    const sx = dir[0] > 0 ? 1 : -1, sz = dir[2] > 0 ? 1 : -1;
    const ax = Math.abs(dir[0]), az = Math.abs(dir[2]);
    const tdx = ax > 1e-9 ? C / ax : Infinity, tdz = az > 1e-9 ? C / az : Infinity;
    let tx = ax > 1e-9 ? ((sx > 0 ? (x + 1) * C - o[0] : o[0] - x * C) / ax) : Infinity;
    let tz = az > 1e-9 ? ((sz > 0 ? (z + 1) * C - o[2] : o[2] - z * C) / az) : Infinity;
    let t0 = 0;
    for (let pasos = 0; pasos < 800; pasos++) {
      const t1 = Math.min(tx, tz, mejorT);
      const l = this.triGrilla.get(x * 100003 + z);
      if (l) {
        const y0 = o[1] + dir[1] * t0, y1 = o[1] + dir[1] * t1, ymn = Math.min(y0, y1) - 0.01, ymx = Math.max(y0, y1) + 0.01;
        for (let i = 0; i < l.length; i++) {
          const t = l[i];
          if (this._marcasT[t] === m) continue;
          if (this.triY[t * 2] > ymx || this.triY[t * 2 + 1] < ymn) continue;
          this._marcasT[t] = m;
          const h = this._rayoTri(t, o, dir, mejorT);
          if (h > 0) { mejorT = h; mejorTri = t; }
        }
      }
      if (mejorTri >= 0 && mejorT <= Math.min(tx, tz)) break;
      if (tx < tz) { t0 = tx; tx += tdx; x += sx; } else { t0 = tz; tz += tdz; z += sz; }
      if (t0 > mejorT) break;
    }
    if (mejorTri < 0) return null;
    let n = [this.triN[mejorTri * 3], this.triN[mejorTri * 3 + 1], this.triN[mejorTri * 3 + 2]];
    if (dot(n, dir) > 0) n = scale(n, -1);
    return { t: mejorT, n };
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
