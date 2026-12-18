// Jugador en primera persona (port de jugador.gd con el control nuevo).
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { add, scale, dot } from './mundo.js';

const VEL_CAMINAR = 5.2, VEL_CORRER = 7.8, VEL_AGACHADO = 2.6, SALTO = 5.4, GRAVEDAD = 18;
const ALTURA = 1.75, OJOS = 1.62, RADIO = 0.34;

export class Jugador {
  constructor(juego) {
    this.j = juego;
    this.pos = [0, 12, 0];
    this.vel = [0, 0, 0];
    this.yaw = 0; this.pitch = 0;
    this.rebote = [0, 0];
    this.alturaCabeza = OJOS;
    this.agachado = false;
    this.enSuelo = false;
    this.vivo = true;
    this.paso = 0;
    this.dolor = 0;
    this.cid = -1;
    this.muertoT = 0;
    this.balanceo = [0, 0];
    this._suavMira = [0, 0];
  }

  get alto() { return this.agachado ? ALTURA * 0.62 : ALTURA; }
  ojos() { return [this.pos[0], this.pos[1] + this.alturaCabeza, this.pos[2]]; }
  pecho() { return [this.pos[0], this.pos[1] + (this.agachado ? 0.75 : 1.25), this.pos[2]]; }
  frente() {
    const y = this.yaw + this.rebote[0], p = this.pitch + this.rebote[1];
    return [-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)];
  }
  derecha() { const y = this.yaw; return [Math.cos(y), 0, -Math.sin(y)]; }
  arriba() { const f = this.frente(), r = this.derecha(); return [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]; }

  mirar(dyaw, dpitch) {
    this.yaw += dyaw;
    this.pitch = Math.max(-88 * Math.PI / 180, Math.min(88 * Math.PI / 180, this.pitch + dpitch));
  }

  herido(cuanto, desde) {
    this.dolor = Math.min(1, this.dolor + cuanto / 40);
    const d = [desde[0] - this.pos[0], 0, desde[2] - this.pos[2]];
    const lado = Math.sign(dot(d, this.derecha()));
    // Sacudida de cámara que vuelve sola (no corre la mira del jugador, a diferencia de Godot).
    this.rebote[0] += -lado * 0.012; this.rebote[1] += 0.008;
  }

  aparecer(p, yaw) {
    this.pos = [p[0], p[1] + 0.1, p[2]]; this.vel = [0, 0, 0];
    if (yaw !== undefined) this.yaw = yaw;
    this.pitch = 0; this.vivo = true; this.dolor = 0; this.alturaCabeza = OJOS; this.agachado = false;
  }

  morir() { this.vivo = false; this.muertoT = 0; this.vel = [0, 0, 0]; }

  actualizar(dt, e) {
    const mundo = this.j.mundo;
    // Mirar: se aplica una sola vez por cuadro, antes de mover.
    let [dy, dp] = e.mirar;
    const arma = this.j.arma;
    if (arma.apuntando) {
      // Misma velocidad angular aparente con zoom: escala por la relación de tangentes del FOV.
      const r = Math.tan(this.j.fovActual / 2) / Math.tan(this.j.ajustes.fov * Math.PI / 360);
      const ads = this.j.ajustes.sensApuntar;
      dy *= r * ads; dp *= r * ads;
    }
    const asist = this.j.asistencia?.(dt, e, dy, dp);
    if (asist) { dy = asist[0]; dp = asist[1]; }
    if (this.vivo) this.mirar(dy, dp);
    this.rebote[0] -= this.rebote[0] * Math.min(1, dt * 9);
    this.rebote[1] -= this.rebote[1] * Math.min(1, dt * 9);

    if (!this.vivo) {
      this.muertoT += dt;
      this.alturaCabeza += (0.35 - this.alturaCabeza) * Math.min(1, dt * 4);
      this.vel[0] = 0; this.vel[2] = 0; this.vel[1] -= GRAVEDAD * dt;
      const r = mundo.moverCapsula(this.pos, this.vel, dt, RADIO, 0.6);
      this.enSuelo = r.suelo;
      return;
    }

    // Agacharse (no se para si hay techo encima)
    if (e.agacha !== this.agachado) {
      if (e.agacha || mundo.capsulaLibre([this.pos[0], this.pos[1] + 0.05, this.pos[2]], 0.3, ALTURA)) this.agachado = e.agacha;
    }
    let mv = e.mover;
    let vel = this.agachado ? VEL_AGACHADO : (e.corre && !arma.apuntando ? VEL_CORRER : VEL_CAMINAR);
    if (arma.apuntando) vel *= 0.65;
    const f = [-Math.sin(this.yaw), 0, -Math.cos(this.yaw)], r = this.derecha();
    const dir = add(scale(r, mv[0]), scale(f, mv[1]));

    // Escalas
    const esc = mundo.escalaEn(this.pos);
    if (esc && Math.abs(mv[1]) > 0.3) {
      const sube = this.pitch > -0.6 ? mv[1] > 0 : mv[1] < 0;
      this.vel = [dir[0] * 0.6, sube ? 3.2 : -3.2, dir[2] * 0.6];
      this.pos = add(this.pos, scale(this.vel, dt));
      if (sube && this.pos[1] > esc.arriba[1] - 0.05) {
        this.pos = [esc.arriba[0], esc.arriba[1] + 0.05, esc.arriba[2]]; this.vel = [0, 0, 0];
      }
      if (!sube && this.pos[1] < esc.abajo[1]) { this.pos[1] = esc.abajo[1] + 0.02; }
      this.enSuelo = false;
      this._camara(dt, 0);
      return;
    }

    const objetivo = scale(dir, vel);
    const acel = (this.enSuelo ? 12 : 3) * vel * dt;
    this.vel[0] = haciaValor(this.vel[0], objetivo[0], acel);
    this.vel[2] = haciaValor(this.vel[2], objetivo[2], acel);
    let salto = false;
    if (!this.enSuelo) this.vel[1] -= GRAVEDAD * dt;
    else if (e.saltar) { this.vel[1] = SALTO; salto = true; }
    else this.vel[1] = Math.min(this.vel[1], 0) - 0.5;
    const res = mundo.moverCapsula(this.pos, this.vel, dt, RADIO, this.alto);
    let suelo = res.suelo;
    // Pegarse al piso al bajar rampas (como floor_snap de Godot)
    if (!suelo && this.enSuelo && !salto && this.vel[1] <= 0) {
      const d = mundo.sondaSuelo(this.pos, RADIO, 0.45);
      if (d !== null && d > 0) { this.pos[1] -= d; suelo = true; this.vel[1] = 0; }
    }
    if (res.techo && this.vel[1] > 0) this.vel[1] = 0;
    this.enSuelo = suelo;

    const h = Math.hypot(this.vel[0], this.vel[2]);
    let bob = 0;
    if (this.enSuelo && h > 0.5) {
      const antes = Math.floor(this.paso / Math.PI);
      this.paso += dt * h * 1.6;
      if (Math.floor(this.paso / Math.PI) !== antes)
        this.j.sonido.reproducir('paso', null, this.agachado ? -14 : (h > VEL_CAMINAR + 0.5 ? -6 : -10), 0.95);
      bob = Math.sin(this.paso * 2) * 0.025 * Math.min(1.4, h / VEL_CAMINAR);
    }
    this._camara(dt, bob);
    const k = Math.min(1.4, h / VEL_CAMINAR);
    arma.balanceo = [Math.cos(this.paso) * 0.012 * k, Math.abs(Math.sin(this.paso)) * 0.01 * k];
    if (this.pos[1] < 0.5) this.j.partida.danar(this.cid, 1000, -1, this.pos, false);
  }

  _camara(dt, bob) {
    const objetivo = (this.agachado ? OJOS - 0.55 : OJOS) + bob;
    this.alturaCabeza += (objetivo - this.alturaCabeza) * Math.min(1, dt * 14);
  }

  aplicarCamara(cam) {
    const o = this.ojos(), f = this.frente();
    cam.position.set(o[0], o[1], o[2]);
    cam.setTarget(new Vector3(o[0] + f[0], o[1] + f[1], o[2] + f[2]));
    if (!this.vivo) cam.rotation.z += 0; // inclinación de muerte la maneja el HUD
  }
}

function haciaValor(a, b, d) { return a < b ? Math.min(a + d, b) : Math.max(a - d, b); }
