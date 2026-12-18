// Partida contra bots: equipos, aparición, daño, bajas, marcador (port de partida.gd, modos sin red).
import { Bot } from './bots.js';
import { add, sub, scale, dist, dot, norm } from './mundo.js';

export const MODOS = {
  todos: { nombre: 'Todos contra todos', desc: 'Cada uno por su cuenta contra los bots. Gana el primero en 30 bajas o el que más tiene a los 6 minutos.', equipos: false },
  equipos: { nombre: 'Equipos', desc: 'Puente contra Proa. Gana el primero en 30 bajas.', equipos: true },
};
export const EQUIPOS = { puente: { nombre: 'Puente', color: [0.36, 0.78, 1.0] }, proa: { nombre: 'Proa', color: [1.0, 0.35, 0.29] } };
export const DIFICULTAD = {
  facil: { nombre: 'Fácil', punteria: 0.6, reaccion: 1.4, dano: 0.7 },
  normal: { nombre: 'Normal', punteria: 1.0, reaccion: 1.0, dano: 1.0 },
  dificil: { nombre: 'Difícil', punteria: 1.35, reaccion: 0.7, dano: 1.2 },
};
const NOMBRES = ['Contramaestre', 'Timonel', 'Gaviero', 'Fogonero', 'Cocinero', 'Marconi', 'Calderero', 'Tercer oficial', 'Engrasador', 'Pañolero', 'Electricista', 'Bombero', 'Mozo', 'Práctico', 'Primer oficial'];

export class Partida {
  constructor(juego, opciones) {
    this.j = juego;
    this.modo = opciones.modo;
    this.dif = DIFICULTAD[opciones.dificultad] || DIFICULTAD.normal;
    this.p = new Map();
    this.sig = 0;
    this.tiempo = 360;
    this.terminada = false; this.ganador = '';
    this.marcador = { puente: 0, proa: 0 };
    this.meta = 30;
    this.ruidos = [];
    this.onBaja = null; this.onImpacto = null; this.onFin = null;
    const conEq = MODOS[this.modo].equipos;
    const j = juego.jugador;
    j.cid = this._agregar('jugador', opciones.nombre || 'Marinero', conEq ? 'puente' : '', j);
    const n = opciones.bots;
    for (let i = 0; i < n; i++) {
      let eq = '';
      if (conEq) eq = i % 2 === 0 ? 'proa' : 'puente';
      const c = this.sig;
      const b = new Bot(juego, c, NOMBRES[i % NOMBRES.length], eq);
      this._agregar('bot', b.nombre, eq, b);
    }
    for (const [c, v] of this.p) if (v.tipo === 'bot') { v.nodo.vestir(this); this._reaparecer(c); }
    this._reaparecer(j.cid);
  }

  _agregar(tipo, nombre, equipo, nodo) {
    const c = this.sig++;
    this.p.set(c, { tipo, nombre, equipo, nodo, vida: 100, vivo: true, bajas: 0, muertes: 0, puntos: 0, ultimoDano: 0, reaparecerT: 0 });
    return c;
  }
  colorDe(c) { const eq = this.p.get(c)?.equipo; return eq ? EQUIPOS[eq].color : [0.85, 0.85, 0.85]; }
  esEnemigo(a, b) {
    if (a === b) return false;
    const ea = this.p.get(a)?.equipo, eb = this.p.get(b)?.equipo;
    return !ea || ea !== eb;
  }
  enemigosDe(c) { const r = []; for (const [k, v] of this.p) if (v.vivo && this.esEnemigo(c, k)) r.push(k); return r; }
  pechoDe(c) { return this.p.get(c).nodo.pecho(); }
  velocidadDe(c) { const n = this.p.get(c)?.nodo; return n ? Math.hypot(n.vel[0], n.vel[2]) : 0; }

  _lado(eq) {
    if (eq === 'puente') return p => p[0] < -15;
    if (eq === 'proa') return p => p[0] > 0;
    return null;
  }

  puntoAparicion(c) {
    const v = this.p.get(c), nav = this.j.nav;
    const filtroEq = this._lado(v.equipo);
    let mejor = null, mejorD = -1;
    for (let k = 0; k < 10; k++) {
      const q = nav.aleatorio(p => p[1] > 10 && (!filtroEq || filtroEq(p)));
      let dmin = 1e9;
      for (const e of this.enemigosDe(c)) dmin = Math.min(dmin, dist(q, this.p.get(e).nodo.pos));
      if (dmin > mejorD) { mejorD = dmin; mejor = q; }
    }
    return mejor;
  }

  _reaparecer(c) {
    const v = this.p.get(c);
    const pos = this.puntoAparicion(c);
    v.vida = 100; v.vivo = true;
    if (v.tipo === 'jugador') {
      const centro = [-8 - pos[0], 0, -pos[2]];
      v.nodo.aparecer(pos, Math.atan2(-centro[0], -centro[2]));
      this.j.arma.reiniciar();
    } else v.nodo.reaparecer(pos);
  }

  objetivoDe(b) {
    const nav = this.j.nav;
    if (this.modo === 'equipos') {
      const otro = b.equipo === 'puente' ? 'proa' : 'puente';
      const r = Math.random();
      if (r < 0.35) return nav.aleatorio(p => p[0] > -35 && p[0] < 25);
      if (r < 0.6) return nav.aleatorio(this._lado(otro));
    }
    const tiro = this._tiroReciente(b);
    if (tiro && Math.random() < 0.7) return nav.aleatorio(p => dist(p, tiro) < 8);
    return nav.aleatorio();
  }

  _tiroReciente(b) {
    const ahora = performance.now() / 1000;
    let mejor = null, md = 1e9;
    for (const r of this.ruidos) {
      if (ahora - r.t > 8 || r.c === b.cid || !this.esEnemigo(b.cid, r.c)) continue;
      const d = dist(r.p, b.pos);
      if (d < 70 && d < md) { md = d; mejor = r.p; }
    }
    return mejor;
  }

  ruidoDisparo(c, pos) {
    this.ruidos.push({ c, p: pos, t: performance.now() / 1000 });
    if (this.ruidos.length > 40) this.ruidos.shift();
    for (const [k, v] of this.p) if (v.tipo === 'bot' && v.vivo && this.esEnemigo(k, c) && dist(v.nodo.pos, pos) < 35) {
      if (Math.random() < 0.6) v.nodo.alertar(c, pos);
    }
  }

  danar(victima, cuanto, atacante, donde, cabeza) {
    if (this.terminada || !this.p.has(victima)) return;
    const v = this.p.get(victima);
    if (!v.vivo) return;
    if (atacante !== -1 && this.p.has(atacante) && !this.esEnemigo(atacante, victima)) return;
    v.vida -= cuanto;
    v.ultimoDano = performance.now() / 1000;
    if (v.tipo === 'bot' && atacante !== -1) v.nodo.alertar(atacante, this.pechoDe(atacante));
    if (v.tipo === 'jugador' && atacante !== -1) { v.nodo.herido(cuanto, this.pechoDe(atacante)); this.j.hud?.danio(this.pechoDe(atacante)); }
    const mato = v.vida <= 0;
    if (atacante === this.j.jugador.cid) this.onImpacto?.(cabeza, mato);
    if (mato) this._matar(victima, atacante, cabeza);
  }

  _matar(victima, atacante, cabeza) {
    const v = this.p.get(victima);
    v.vivo = false; v.muertes++; v.reaparecerT = 4;
    v.nodo.morir();
    let nomA = 'el mar', colA = [0.7, 0.8, 0.9];
    if (atacante !== -1 && this.p.has(atacante)) {
      const a = this.p.get(atacante);
      a.bajas++; a.puntos += 100 + (cabeza ? 25 : 0);
      nomA = a.nombre; colA = this.colorDe(atacante);
      if (a.equipo) this.marcador[a.equipo]++;
    }
    this.onBaja?.({ asesino: nomA, colA, victima: v.nombre, colV: this.colorDe(victima), cabeza, mia: atacante === this.j.jugador.cid, yo: victima === this.j.jugador.cid });
    this._revisarFin();
  }

  _revisarFin() {
    if (MODOS[this.modo].equipos) {
      for (const eq of ['puente', 'proa']) if (this.marcador[eq] >= this.meta) return this._fin(EQUIPOS[eq].nombre);
    } else {
      for (const v of this.p.values()) if (v.bajas >= this.meta) return this._fin(v.nombre);
    }
  }

  _fin(quien) { this.terminada = true; this.ganador = quien; this.onFin?.(quien); }

  actualizar(dt) {
    if (!this.terminada) {
      this.tiempo -= dt;
      if (this.tiempo <= 0) {
        this.tiempo = 0;
        if (MODOS[this.modo].equipos) this._fin(this.marcador.puente === this.marcador.proa ? 'Empate' : (this.marcador.puente > this.marcador.proa ? 'Puente' : 'Proa'));
        else this._fin([...this.p.values()].sort((a, b) => b.bajas - a.bajas)[0].nombre);
      }
    }
    const ahora = performance.now() / 1000;
    for (const [c, v] of this.p) {
      if (v.vivo && v.vida < 100 && ahora - v.ultimoDano > 5) v.vida = Math.min(100, v.vida + 22 * dt);
      if (!v.vivo && !this.terminada) {
        v.reaparecerT -= dt;
        const ya = v.tipo === 'jugador' && this.j.quiereReaparecer && v.reaparecerT < 2.8;
        if (v.reaparecerT <= 0 || ya) { if (v.tipo === 'jugador') this.j.quiereReaparecer = false; this._reaparecer(c); }
      }
      if (v.tipo === 'bot') v.nodo.actualizar(dt);
    }
  }

  // ---------- Disparos del jugador ----------
  impactoPersonaje(o, dir, maxT, excluir) {
    let mejor = null;
    for (const [c, v] of this.p) {
      if (c === excluir || !v.vivo) continue;
      const n = v.nodo;
      const t = rayoCapsula(o, dir, n.pos, 0.36, n.alto);
      if (t !== null && t < maxT && (!mejor || t < mejor.t)) mejor = { t, c };
    }
    return mejor;
  }

  disparoJugador(o, dir, datos) {
    const j = this.j.jugador;
    const muro = this.j.mundo.rayo(o, dir, 250);
    const maxT = muro ? muro.t : 250;
    const per = this.impactoPersonaje(o, dir, maxT, j.cid);
    const fin = per ? add(o, scale(dir, per.t)) : (muro ? muro.p : add(o, scale(dir, 250)));
    this.j.efectos?.trazadora(add(o, add(scale(j.derecha(), 0.12), [0, -0.1, 0])), fin, true);
    if (per) {
      const v = this.p.get(per.c), n = v.nodo;
      const alto = fin[1] - n.pos[1];
      const ag = n.agachado;
      const cabeza = alto > (ag ? 1.05 : 1.47), piernas = alto < (ag ? 0.45 : 0.85);
      let dano = cabeza ? datos.cabeza : (piernas ? datos.piernas : datos.dano);
      const d = per.t;
      if (d > 35) dano *= Math.max(0.7, Math.min(1, 1 - (d - 35) / 120));
      if (this.esEnemigo(j.cid, per.c)) this.danar(per.c, dano, j.cid, fin, cabeza);
      this.j.sonido.reproducir('impacto_cuerpo', fin, -2);
      this.j.efectos?.sangre(fin);
    } else if (muro) {
      this.j.efectos?.marca(muro.p, muro.n);
      this.j.sonido.reproducir('impacto_chapa', muro.p, -6);
    }
    this.ruidoDisparo(j.cid, o);
  }

  golpeJugador() {
    const j = this.j.jugador, o = j.ojos(), f = j.frente();
    for (const c of this.enemigosDe(j.cid)) {
      const t = this.pechoDe(c), a = sub(t, o), d = Math.hypot(...a);
      if (d > 2.3 || dot(f, norm(a)) < 0.55) continue;
      const n = this.p.get(c).nodo;
      const espalda = (-Math.sin(n.yaw) * a[0] - Math.cos(n.yaw) * a[2]) / d > 0.3;
      this.danar(c, espalda ? 150 : 55, j.cid, t, false);
      this.j.sonido.reproducir('impacto_cuerpo', t, 0, 0.8);
      return;
    }
    const h = this.j.mundo.rayo(o, f, 1.8);
    if (h) this.j.sonido.reproducir('impacto_chapa', h.p, -4, 0.7);
  }

  tabla() {
    return [...this.p.entries()].map(([c, v]) => ({ c, ...v })).sort((a, b) => b.puntos - a.puntos || b.bajas - a.bajas);
  }
}

// Rayo contra cápsula vertical (pies en base, radio r, alto h). Devuelve t o null.
export function rayoCapsula(o, d, base, r, h) {
  const a = [base[0], base[1] + r, base[2]], b = [base[0], base[1] + h - r, base[2]];
  // cilindro (en XZ)
  let mejor = null;
  const ox = o[0] - a[0], oz = o[2] - a[2];
  const A = d[0] * d[0] + d[2] * d[2], B = 2 * (ox * d[0] + oz * d[2]), C = ox * ox + oz * oz - r * r;
  if (A > 1e-9) {
    const disc = B * B - 4 * A * C;
    if (disc >= 0) {
      const t = (-B - Math.sqrt(disc)) / (2 * A);
      if (t > 0) { const y = o[1] + d[1] * t; if (y >= a[1] && y <= b[1]) mejor = t; }
    }
  }
  for (const c of [a, b]) {
    const oc = sub(o, c), bb = dot(oc, d), cc = dot(oc, oc) - r * r, disc = bb * bb - cc;
    if (disc >= 0) { const t = -bb - Math.sqrt(disc); if (t > 0 && (mejor === null || t < mejor)) mejor = t; }
  }
  return mejor;
}
