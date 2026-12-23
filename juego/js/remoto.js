// Otro jugador (o un bot del anfitrión) visto por la red.
import { THREE, V, G, C, clamp, lerp, lerpAng, dist, mas, menos, por, grados, posMundo } from './base.js';
import * as Armas from './armas.js';
import * as Clases from './clases.js';
import { Soldado } from './soldado.js';
import { bloqueoDe } from './bot.js';
import { Sonido } from './sonido.js';
import { nube, Etiqueta } from './efectos.js';
import { Aguante, esHoja } from './hojas.js';
export class Remoto extends THREE.Group {
  constructor(cid, nombre, color) {
    super(); this.es = 'remoto'; this.cid = cid; this.nombre = nombre; this.color = color; this.vivo = true; this.vel = V(); this.arma = 'fusil'; this.bloqueando = false; this._pos = V(); this._yaw = this._pitch = this._vel = 0; this._agachado = false; this._primera = true; this.disparos = 0; this.aguante = new Aguante(); this.sin_hoja = false; this._pe = {}; this.cuerpo = { pos: this.position, vel: this.vel, r: 0.32, alto: 1.78, activo: true, dueno: this }; G.mundo.cuerpos.push(this.cuerpo); G.escena.add(this);
    this._vestir(); this.cartel = new Etiqueta(nombre, { tam: 40, borde: 8, color: '#' + color.getHexString() }); this.cartel.position.y = 2.15; this.add(this.cartel);
  }
  get agachado() { return this._agachado; }
  _vestir() { if (this.soldado) this.soldado.liberar(); this.soldado = new Soldado({ color: this.color }); this.add(this.soldado); this.soldado.variante(this.arma); const q = G.partida && G.partida.p.get(this.cid); if (q) this.soldado.aspecto(Clases.dato(q.clase).skin); }
  poner_arma(a) { if (a === this.arma) return; this.arma = a; if (this.soldado && !this.soldado.muerto) this.soldado.variante(a); }
  frente() { return V(-Math.sin(this.rotation.y), 0, -Math.cos(this.rotation.y)); }
  apunte() { const c = Math.cos(this._pitch); return V(-Math.sin(this.rotation.y) * c, Math.sin(this._pitch), -Math.cos(this.rotation.y) * c); }
  factor_bloqueo(d) { return bloqueoDe(this.arma, this.bloqueando, this.position, this.frente(), d); }
  pecho() { return mas(this.position, V(0, this._agachado ? 0.75 : 1.25, 0)); }
  recibir_estado(pos, yaw, pitch, vel, ag) { if (this._primera || dist(pos, this.position) > 6) { this.position.copy(pos); this._primera = false; } this._pos.copy(pos); this._yaw = yaw; this._pitch = pitch; this._vel = vel; this._agachado = ag; }
  proceso(dt) { this.soldado.guardia = this.bloqueando; this.soldado.sin_hoja = this.sin_hoja; this.aguante.proceso(dt, this.bloqueando); if (this.vivo) { const a = this.position.clone(); this.position.lerp(this._pos, Math.min(1, dt * 12)); this.rotation.y = lerpAng(this.rotation.y, this._yaw, Math.min(1, dt * 14)); this.vel.copy(menos(this.position, a)).divideScalar(Math.max(dt, 0.001)); this.soldado.velocidad = this._vel; this.soldado.agachado = this._agachado; this.soldado.inclinacion = this._pitch; this.soldado.en_el_aire = this.vel.y > 2.2 && this._vel > 0.3; } this.soldado.proceso(dt); }
  disparo() { if (!this.vivo) return; const d = Armas.d(this.arma); if (Armas.esMano(this.arma)) { this.soldado.golpe_visual(); Sonido.reproducir(d.especial === 'sable' ? 'sable_golpe' : 'punetazo', this.pecho(), -4); return; } if (this.arma === 'uzis') this.soldado.uzi_izq = !this.soldado.uzi_izq; this.soldado.disparo_visual(); if (!d.proyectil) Sonido.reproducir(d.sonido, this.pecho(), d.vol - 1, d.tono); if (d.ruido >= 3 && G.partida) G.partida.estampido(this.pecho(), this.cid); if (d.especial === 'bayoneta') nube(posMundo(this.soldado.boca()), this.frente(), 0.8); }
  morir() { this.vivo = false; this.cuerpo.activo = false; this.cartel.visible = false; this.soldado.morir(); }
  reaparecer(pos) { this.vivo = true; this.cuerpo.activo = true; this.cartel.visible = true; this._vestir(); this._primera = true; this.recibir_estado(pos, this._yaw, 0, 0, false); }
  liberar() { this.soldado.liberar(); this.cartel.liberar(); const i = G.mundo.cuerpos.indexOf(this.cuerpo); if (i >= 0) G.mundo.cuerpos.splice(i, 1); this.removeFromParent(); }
}
