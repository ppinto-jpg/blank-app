// Granadas de mano: frag, flash, concusión y semtex (pegajosa).
import { THREE, V, G, C } from './base.js';
import { matArma } from './materiales.js';
import { pintarPieza, pm } from './soldado.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { explosion, destello, onda } from './efectos.js';
import { Sonido } from './sonido.js';
export const MECHA = 2.6, RADIO = 7, DANO = 125;
const _g = {};
export function mallaGranada(tipo) {
  if (!_g[tipo]) {
    const c = { frag: C(0.22, 0.27, 0.16), flash: C(0.55, 0.57, 0.6), concusion: C(0.2, 0.3, 0.45), semtex: C(0.75, 0.68, 0.45) }[tipo] || C(0.22, 0.27, 0.16), k = pm(c, 0.3, 0.7), metal = pm(C(0.55, 0.55, 0.5), 0.8, 0.4), l = [], lata = tipo === 'flash' || tipo === 'concusion';
    if (lata) { l.push(pintarPieza(new THREE.CylinderGeometry(0.035, 0.035, 0.13, 20), k)); for (const y of [-0.05, 0.05]) l.push(pintarPieza(new THREE.CylinderGeometry(0.037, 0.037, 0.012, 20), metal, V(0, y, 0))); }
    else { const s = new THREE.SphereGeometry(0.055, 20, 14); s.scale(1, 1.09, 1); l.push(pintarPieza(s, k)); for (let i = 0; i < 8; i++) l.push(pintarPieza(new THREE.BoxGeometry(0.004, 0.09, 0.116), pm(c.clone().multiplyScalar(0.6), 0.3, 0.8), V(), V(0, i * Math.PI / 8, 0))); }
    l.push(pintarPieza(new THREE.CylinderGeometry(0.015, 0.018, 0.05, 12), metal, V(0, 0.075, 0))); l.push(pintarPieza(new THREE.BoxGeometry(0.012, 0.075, 0.006), metal, V(0.025, 0.05, 0), V(0, 0, 0.35))); l.push(pintarPieza(new THREE.TorusGeometry(0.014, 0.0022, 6, 16), metal, V(-0.03, 0.085, 0))); _g[tipo] = mergeGeometries(l);
  }
  const m = new THREE.Mesh(_g[tipo], matArma()); m.castShadow = true; return m;
}
export class Granada extends THREE.Group {
  constructor(o) { super(); this.tipo = o.tipo || 'frag'; this.atacante = o.atacante ?? -1; this.autoritativa = o.autoritativa !== false; this.partida = o.partida; this._t = 0; this._reb = 0; this._bip = 0; this._pegada = false; this.add(mallaGranada(this.tipo)); this.position.copy(o.pos); G.escena.add(this);
    this.b = G.mundo.bola({ pos: o.pos.clone(), vel: o.vel.clone(), giro: V(Math.random() * 12 - 6, Math.random() * 12 - 6, 0), r: 0.055, rebote: 0.35, roce: 0.8, freno: 0.15, mask: 9, alChocar: (v) => this._choco(v) }); G.entes.add(this); }
  _choco(v) { if (this.tipo === 'semtex') { if (!this._pegada) { this._pegada = true; this.b.quieta = true; Sonido.reproducir('bip', this.position, -4); } return; } if (this._reb <= 0 && v > 1.5) { this._reb = 0.15; Sonido.reproducir('impacto_chapa', this.position, -10, 1.7); } }
  fisica(dt) {
    this._t += dt; this._reb -= dt; this.position.copy(this.b.pos); const g = this.b.giro; if (!this._pegada) { this.rotation.x += g.x * dt; this.rotation.z += g.y * dt; g.multiplyScalar(Math.max(0, 1 - 1.5 * dt)); }
    if (this.tipo === 'semtex') { this._bip -= dt; if (this._bip <= 0) { this._bip = Math.max(0.12, 0.5 - this._t * 0.15); Sonido.reproducir('bip', this.position, -10, 1 + this._t * 0.1); } }
    if (this._t >= ({ frag: MECHA, flash: 1.6, concusion: 1.6, semtex: 2.4 }[this.tipo] ?? MECHA)) this.explotar(); else if (this.position.y < -5) this.fuera();
  }
  explotar() {
    const p = this.position.clone().add(V(0, 0.1, 0)), P = this.partida, sem = this.tipo === 'semtex'; this.fuera();
    if (this.tipo === 'flash') { destello(p); if (P) P.flash(p, this.atacante, this.autoritativa); } else if (this.tipo === 'concusion') { onda(p); if (P) P.concusion(p, this.atacante, this.autoritativa); }
    else { explosion(p, this.tipo); const r = sem ? 6 : RADIO, d = sem ? 140 : DANO; if (G.dano) G.dano.explosion(p, r, d, this.autoritativa, this.atacante, sem ? 2.9 : 2.4); if (this.autoritativa && P) P.explosion(p, this.atacante, r, d); }
  }
  fuera() { G.mundo.quitarBola(this.b); G.entes.delete(this); this.removeFromParent(); }
}
