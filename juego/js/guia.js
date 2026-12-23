// Guía de la primera partida: un consejo por vez, que se va cuando lo hacés. No frena el juego y se puede cerrar.
import { G, dist } from './base.js';
import { Juego } from './ajustes.js';
import { Entrada, pulsada } from './entrada.js';
import { esHoja } from './hojas.js';
const t = (pc, tac, man) => () => (Entrada.tactil ? tac : Entrada.mando ? man : pc), K = (k) => `<kbd>${k}</kbd>`;
const PASOS = [
  { d: t(`Movete con ${K('W')}${K('A')}${K('S')}${K('D')} y mirá con el mouse`, 'Movete con el pulgar izquierdo y mirá arrastrando a la derecha', 'Movete con la palanca izquierda y mirá con la derecha'), ok: (g) => dist(g.p0, G.jugador.position) > 5 },
  { d: t(`Corré con ${K('Shift')} y saltá con ${K('Espacio')}`, 'Empujá la palanca bien arriba para correr sin soltar', `Corré apretando ${K('L3')} y saltá con ${K('A')}`), ok: () => G.jugador.corriendo },
  { d: () => (esHoja(G.jugador.arma.tipo) ? t(`Encadená tajos con el clic izquierdo y parate en guardia con el derecho`, 'Encadená tajos con GOLPE y parate en guardia con BLOQ', `Encadená tajos con ${K('RT')} y parate en guardia con ${K('LT')}`) : t('Apuntá con el clic derecho y dispará con el izquierdo', 'Tocá la mira para apuntar y el botón rojo para disparar', `Apuntá con ${K('LT')} y dispará con ${K('RT')}`))(), ok: (g) => G.jugador.arma.disparos_hechos > g.d0 },
  { d: t(`Mantené ${K('G')} para apuntar la granada y soltala para tirar`, 'Mantené el botón de la granada para apuntar y soltalo para tirar', `Mantené ${K('LB')} para apuntar la granada y soltala para tirar`), ok: (g) => g.gr() < g.g0, max: 14 },
  { d: () => (esHoja(G.jugador.arma.tipo) ? t(`Tus poderes están en ${K('F')} ${K('X')} ${K('Z')}`, 'Tus tres poderes están alrededor del botón de golpe', `Tus poderes están en ${K('RB')} y la cruceta`) : t(`Usá tu habilidad con ${K('F')}`, 'Usá tu habilidad con el botón de la estrella', `Usá tu habilidad con ${K('RB')}`))(), ok: () => G.jugador.habilidad_espera > 0 || Object.values(G.jugador.esperas).some((v) => v > 0), max: 12 },
  { d: t(`Con ${K('B')} cambiás de clase y con ${K('M')} ves el plano de la cubierta`, 'Con CLASE cambiás de clase y tocando el mapa lo agrandás', `Con ${K('Select')} cambiás de clase y con la cruceta abajo ves el mapa`), ok: () => G.hud._clases || G.hud.mapa_grande, max: 8 },
];
export class Guia {
  constructor() { const n = (this.n = document.createElement('div')); n.className = 'guia'; n.innerHTML = '<p></p><small></small>'; G.hud.raiz.append(n); this.i = -1; this.t = 1.2; this._f = (c) => { if (c === 'KeyN') this.fin(); }; pulsada.con(this._f); n.onclick = () => this.fin(); }
  gr() { return Object.values(G.jugador.arma.granadas).reduce((a, b) => a + b, 0); }
  _sigue() { this.i++; const q = PASOS[this.i]; if (!q) return this.fin(); const j = G.jugador; this.p0 = j.position.clone(); this.d0 = j.arma.disparos_hechos; this.g0 = this.gr(); this.t = 0; this.hecho = 0; this.n.classList.remove('hecho'); this.n.firstChild.innerHTML = q.d(); this.n.lastChild.textContent = `${this.i + 1} de ${PASOS.length} · ${Entrada.tactil ? 'tocá acá para cerrar' : Entrada.mando ? '' : 'N para cerrar'}`; this.n.classList.add('on'); }
  proceso(dt) {
    if (!this.n) return; const j = G.jugador; if (G.partida.terminada) return this.fin(); if (this.i < 0) { this.t -= dt; if (this.t <= 0 && j.vivo) this._sigue(); return; } this.n.classList.toggle('on', j.vivo); if (!j.vivo) return; this.t += dt; const q = PASOS[this.i];
    if (this.hecho) { this.hecho -= dt; if (this.hecho <= 0) this._sigue(); } else if (q.ok(this)) { this.hecho = 0.9; this.n.classList.add('hecho'); } else if (this.t > (q.max || 25)) this._sigue();
  }
  fin() { Juego.guia = true; Juego.guardar(); this.cerrar(); }
  cerrar() { if (!this.n) return; this.n.remove(); this.n = null; pulsada.sin?.(this._f); if (G.guia === this) G.guia = null; }
}
