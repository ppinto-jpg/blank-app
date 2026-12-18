// Bots: port de bot.gd (percepción, reacción, ráfagas, costados, escalas, atascos).
import { add, sub, scale, norm, dist, len } from './mundo.js';

const VEL_TROTE = 4.4, VEL_CAMINA = 1.8, GRAVEDAD = 18, CARGADOR = 30, RADIO = 0.32, ALTO = 1.78;

export class Bot {
  constructor(juego, cid, nombre, equipo) {
    this.j = juego; this.cid = cid; this.nombre = nombre; this.equipo = equipo;
    this.pos = [0, 12, 0]; this.vel = [0, 0, 0]; this.yaw = 0;
    this.vivo = false; this.enSuelo = false;
    this.objetivo = [0, 12, 0]; this.objetivoT = 0;
    this.enemigo = -1; this.vioEn = null; this.ve = false;
    this.percibirT = Math.random() * 0.2; this.reaccion = 0; this.cadencia = 0; this.rafaga = 0;
    this.balas = CARGADOR; this.recarga = 0; this.costado = 0; this.costadoT = 0;
    this.atascadoT = 0; this.ultimaPos = [0, 0, 0]; this.trabado = 0; this.trepa = null;
    this.camino = null; this.caminoI = 0; this.caminoDestino = null; this.paso = 0;
    this.agachado = false; this.inclinacion = 0; this.accion = '';
    this.soldado = null;
  }

  vestir(P = this.j.partida) {
    if (this.soldado) this.soldado.dispose();
    this.soldado = this.j.fabrica.soldado(P.colorDe(this.cid), this.j.sombras);
  }

  ojos() { return [this.pos[0], this.pos[1] + (this.agachado ? 0.95 : 1.55), this.pos[2]]; }
  frente() { return [-Math.sin(this.yaw), 0, -Math.cos(this.yaw)]; }
  pecho() { return [this.pos[0], this.pos[1] + (this.agachado ? 0.75 : 1.25), this.pos[2]]; }
  get alto() { return this.agachado ? 1.15 : ALTO; }

  reaparecer(p) {
    this.pos = [p[0], p[1] + 0.1, p[2]]; this.vel = [0, 0, 0];
    this.vivo = true; this.balas = CARGADOR; this.recarga = 0; this.enemigo = -1; this.ve = false; this.vioEn = null;
    this.objetivoT = 0; this.camino = null; this.trepa = null;
    if (!this.soldado) this.vestir(); else { this.soldado.revivir(); this.soldado.visible = true; }
  }

  morir() { this.vivo = false; this.vel = [0, 0, 0]; this.soldado?.morir(); }

  alertar(deCid, donde) {
    if (!this.vivo || deCid === this.cid) return;
    if (this.enemigo === -1 || !this.ve) { this.enemigo = deCid; this.vioEn = donde; this.reaccion = Math.min(this.reaccion, 0.3); }
  }

  _irA(destino) {
    if (!this.caminoDestino || dist(this.caminoDestino, destino) > 1.0) {
      this.camino = this.j.nav.camino(this.pos, destino);
      this.caminoI = 0; this.caminoDestino = destino;
      if (!this.camino) {
        // Fuera de la malla o sin camino: volver al punto navegable más cercano.
        const nav = this.j.nav;
        const c = nav.cercano(this.pos, 10);
        if (c && dist(c.p, this.pos) > 0.3) this.camino = [c.p];
        this.sinCamino = (this.sinCamino || 0) + 1;
        if (this.sinCamino > 3) {
          const q = c && nav.comp[c.poly] === nav.principal ? c.p : nav.cercanoPrincipal(this.pos);
          if (q) { this.pos = add(q, [0, 0.1, 0]); this.vel = [0, 0, 0]; }
          this.sinCamino = 0;
        }
        this.caminoDestino = null;
      } else this.sinCamino = 0;
    }
  }
  _siguiente() {
    if (!this.camino) return null;
    while (this.caminoI < this.camino.length) {
      const p = this.camino[this.caminoI];
      const dh = Math.hypot(p[0] - this.pos[0], p[2] - this.pos[2]);
      if (dh < 0.7 && Math.abs(p[1] - this.pos[1]) < 1.2) this.caminoI++;
      else return p;
    }
    return null;
  }
  _terminado() { return !this.camino || this.caminoI >= this.camino.length; }

  actualizar(dt) {
    const s = this.soldado, P = this.j.partida, mundo = this.j.mundo;
    if (!this.vivo || P.terminada) {
      if (!this.enSuelo) { this.vel[1] -= GRAVEDAD * dt; const r = mundo.moverCapsula(this.pos, this.vel, dt, RADIO, 0.6); this.enSuelo = r.suelo; }
      this._visual(dt); return;
    }
    this.percibirT -= dt;
    if (this.percibirT <= 0) { this.percibirT = 0.18 + Math.random() * 0.06; this._percibir(); }
    let deseo = [0, 0, 0], rapido = true, mirarA = null;
    if (this.recarga > 0) { this.recarga -= dt; if (this.recarga <= 0) this.balas = CARGADOR; }
    if (this.enemigo !== -1 && this.ve) {
      const t = P.pechoDe(this.enemigo);
      mirarA = t; this.vioEn = t;
      this._combatir(dt, t);
      this.costadoT -= dt;
      if (this.costadoT <= 0) {
        this.costadoT = 0.6 + Math.random();
        this.costado = [-1, 0, 1][Math.floor(Math.random() * 3)];
        this.agachado = Math.random() < 0.25 && dist(this.pos, t) > 12;
      }
      const hacia = norm([t[0] - this.pos[0], 0, t[2] - this.pos[2]]);
      const lado = [-hacia[2], 0, hacia[0]];
      const c = this.j.nav.cercano(add(this.pos, scale(lado, this.costado * 2)), 2);
      if (this.costado !== 0 && c && dist(c.p, this.pos) > 0.4 && !this.agachado) { deseo = sub(c.p, this.pos); rapido = false; }
    } else {
      this.agachado = false;
      let destino = this.objetivo;
      if (this.enemigo !== -1 && this.vioEn) {
        destino = this.vioEn;
        if (dist(this.pos, this.vioEn) < 2) { this.enemigo = -1; this.vioEn = null; }
      } else {
        this.objetivoT -= dt;
        if (this.objetivoT <= 0 || dist(this.pos, this.objetivo) < 1.5) {
          this.objetivoT = 6 + Math.random() * 6; this.objetivo = P.objetivoDe(this); destino = this.objetivo;
        }
      }
      this._irA(destino);
      if (this.accion) { /* plantando o desactivando: quieto */ }
      else if (this._terminado() && dist(this.pos, destino) > 3) {
        this.objetivoT = 0;
        if (destino === this.vioEn) { this.enemigo = -1; this.vioEn = null; }
      } else {
        const sig = this._siguiente();
        if (sig) { deseo = sub(sig, this.pos); deseo[1] = 0; mirarA = add(add(this.pos, scale(norm(deseo), 5)), [0, 1.5, 0]); }
      }
    }
    // Escalas: subir/bajar en línea recta
    if (!this.trepa && !this._terminado()) {
      const sig = this._siguiente();
      if (sig && (sig.escala ? Math.hypot(sig.desde[0] - this.pos[0], sig.desde[2] - this.pos[2]) < 1.2 && Math.abs(sig.desde[1] - this.pos[1]) < 1.5
        : Math.abs(sig[1] - this.pos[1]) > 1.2 && Math.hypot(sig[0] - this.pos[0], sig[2] - this.pos[2]) < 2)) this.trepa = sig;
    }
    if (this.trepa) {
      const a = sub(add(this.trepa, [0, 0.05, 0]), this.pos);
      if (len(a) < 0.2 || this.ve) { if (len(a) < 0.2) this.caminoI++; this.trepa = null; }
      else {
        this.vel = scale(norm(a), 2.6); this.pos = add(this.pos, scale(this.vel, dt));
        if (s) s.velocidad = 0;
        this._visual(dt); return;
      }
    }
    deseo[1] = 0;
    let vel = rapido ? VEL_TROTE : VEL_CAMINA;
    if (this.agachado) vel = 1.2;
    const obj = len(deseo) > 0.15 ? scale(norm(deseo), vel) : [0, 0, 0];
    this.vel[0] = hacia(this.vel[0], obj[0], 18 * dt);
    this.vel[2] = hacia(this.vel[2], obj[2], 18 * dt);
    if (!this.enSuelo) this.vel[1] -= GRAVEDAD * dt; else this.vel[1] = Math.min(this.vel[1], 0) - 0.5;
    const r = mundo.moverCapsula(this.pos, this.vel, dt, RADIO, this.alto);
    let suelo = r.suelo;
    if (!suelo && this.enSuelo && this.vel[1] <= 0) {
      const d = mundo.sondaSuelo(this.pos, RADIO, 0.4);
      if (d !== null && d > 0) { this.pos[1] -= d; suelo = true; this.vel[1] = 0; }
    }
    this.enSuelo = suelo;
    this.atascadoT += dt;
    if (this.atascadoT > 2) {
      if (len(obj) > 0.5 && dist(this.pos, this.ultimaPos) < 0.6) {
        this.trabado++;
        const sig = this._siguiente();
        if (this.trabado >= 2 && sig) { this.pos = add(sig, [0, 0.15, 0]); this.vel = [0, 0, 0]; if (globalThis.__TELE) globalThis.__TELE.push(this.pos.map(x => x.toFixed(0)).join(',')); }
        this.objetivo = P.objetivoDe(this); this.caminoDestino = null; this.costado = -this.costado;
      } else this.trabado = 0;
      this.ultimaPos = this.pos.slice(); this.atascadoT = 0;
    }
    if (this.pos[1] < 0.5) P.danar(this.cid, 1000, -1, this.pos, false);
    if (mirarA) {
      const a = sub(mirarA, this.ojos());
      const ang = Math.atan2(-a[0], -a[2]);
      this.yaw = lerpAng(this.yaw, ang, Math.min(1, dt * (this.ve ? 10 : 6)));
      const L = Math.hypot(a[0], a[1], a[2]) || 1;
      this.inclinacion += ((this.ve ? Math.asin(Math.max(-0.9, Math.min(0.9, a[1] / L))) : 0) - this.inclinacion) * Math.min(1, dt * 8);
    }
    const h = Math.hypot(this.vel[0], this.vel[2]);
    if (h > 0.6 && this.enSuelo) {
      this.paso += dt * (h * 0.55 + 0.9);
      if (this.paso >= 1) { this.paso = 0; this.j.sonido.reproducir('paso', this.pos, h > 3 ? -10 : -14, 0.92); }
    }
    this._visual(dt);
  }

  _visual(dt) {
    const s = this.soldado; if (!s) return;
    s.raiz.position.set(this.pos[0], this.pos[1], this.pos[2]);
    s.raiz.rotation.y = this.yaw;
    s.velocidad = Math.hypot(this.vel[0], this.vel[2]);
    s.agachado = this.agachado;
    s.inclinacion = this.inclinacion;
    s.enElAire = !this.enSuelo && this.vel[1] > 1;
    s.actualizar(dt);
  }

  _percibir() {
    const P = this.j.partida, mundo = this.j.mundo;
    let mejor = -1, mejorD = 1e9;
    const frente = [-Math.sin(this.yaw), 0, -Math.cos(this.yaw)];
    const o = this.ojos();
    for (const c of P.enemigosDe(this.cid)) {
      const t = P.pechoDe(c), d = dist(o, t);
      if (d > 60) continue;
      const dir = scale(sub(t, o), 1 / d);
      const actual = c === this.enemigo;
      if (!actual && frente[0] * dir[0] + frente[2] * dir[2] < -0.15 && d > 5) continue;
      if (!mundo.visible(o, t)) continue;
      const peso = d * (actual ? 0.6 : 1);
      if (peso < mejorD) { mejorD = peso; mejor = c; }
    }
    const veia = this.ve;
    this.ve = mejor !== -1;
    if (this.ve) {
      if (mejor !== this.enemigo || !veia) this.reaccion = (0.35 + Math.random() * 0.4) * P.dif.reaccion;
      this.enemigo = mejor;
    }
  }

  _combatir(dt, t) {
    const P = this.j.partida;
    if (this.reaccion > 0) { this.reaccion -= dt; return; }
    if (this.recarga > 0) return;
    if (this.balas <= 0) { this.recarga = 2.3; return; }
    this.cadencia -= dt;
    if (this.cadencia > 0) return;
    if (this.rafaga <= 0) { this.rafaga = 3 + Math.floor(Math.random() * 5); this.cadencia = 0.25 + Math.random() * 0.45; return; }
    this.rafaga--; this.balas--; this.cadencia = 0.11;
    this.soldado?.disparoVisual();
    const o = this.ojos();
    this.j.sonido.reproducir('fusil_disparo', o, -3, 0.98);
    P.ruidoDisparo(this.cid, o);
    this.j.efectos?.trazadora(add(o, [0, -0.15, 0]), t);
    const d = dist(o, t);
    const velE = P.velocidadDe(this.enemigo);
    const mov = Math.hypot(this.vel[0], this.vel[2]);
    let p = (0.5 - d * 0.009 - velE * 0.025 - mov * 0.03) * P.dif.punteria;
    p = Math.max(0.05, Math.min(0.7, p));
    if (Math.random() < p) {
      const cabeza = Math.random() < 0.1 * P.dif.punteria;
      let dano = (cabeza ? 95 : 20 + Math.random() * 10) * P.dif.dano;
      if (d > 40) dano *= 0.8;
      P.danar(this.enemigo, dano, this.cid, t, cabeza);
    } else {
      const err = add(t, [Math.random() * 2 - 1, Math.random() * 1.4 - 0.5, Math.random() * 2 - 1]);
      const dir = norm(sub(err, o));
      const h = this.j.mundo.rayo(o, dir, 70);
      if (h) { this.j.efectos?.marca(h.p, h.n); if (dist(h.p, t) < 4) this.j.sonido.reproducir('impacto_chapa', h.p, -7); }
    }
  }
}

function hacia(a, b, d) { return a < b ? Math.min(a + d, b) : Math.max(a - d, b); }
function lerpAng(a, b, t) { let d = ((b - a + Math.PI) % (2 * Math.PI)) - Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return a + d * t; }
