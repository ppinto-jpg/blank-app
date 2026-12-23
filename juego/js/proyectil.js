// Cohetes, virotes explosivos y rayos de blaster.
import { THREE, V, G, C, por, norm, menos, mas, frenteDe } from './base.js';
import { matArma, matBrillo } from './materiales.js';
import { pintarPieza, pm } from './soldado.js';
import { explosion, luces, part } from './efectos.js';
import { Sonido } from './sonido.js';
const X = V(-Math.PI / 2, 0, 0);
export const puntaRoja = (z) => { const n = new THREE.Mesh(pintarPieza(new THREE.CylinderGeometry(0.004, 0.018, 0.09, 10), pm(C(0.9, 0.12, 0.08), 0, 0.4, 2.5), V(), X), matArma()); n.position.z = z; return n; };
export function mallaVirote() { const g = new THREE.Group(); g.add(new THREE.Mesh(pintarPieza(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 8), pm(C(0.5, 0.35, 0.2), 0, 0.6), V(), X), matArma()), puntaRoja(-0.24)); for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3, h = new THREE.Mesh(pintarPieza(new THREE.BoxGeometry(0.002, 0.03, 0.07), pm(C(0.8, 0.8, 0.75), 0, 0.8), V(0, 0.018, 0)), matArma()); h.position.z = 0.2; h.rotation.z = a; g.add(h); } return g; }
export class Proyectil extends THREE.Group {
  constructor(o) {
    super(); this.tipo = o.tipo || 'cohete'; this.atacante = o.atacante ?? -1; this.arma = o.arma || ''; this.autoritativa = o.autoritativa !== false; this.partida = o.partida; this._v = por(o.dir, o.vel ?? 34); this._t = 0; this._ex = []; this.position.copy(o.pos); G.escena.add(this);
    if (this.tipo === 'cohete') {
      this.add(new THREE.Mesh(pintarPieza(new THREE.CylinderGeometry(0, 0.055, 0.5, 16), pm(C(0.35, 0.37, 0.3), 0.5, 0.5), V(), X), matArma())); const q = new THREE.Object3D(); q.position.z = 0.35; this.add(q); this.luz = luces.fija(q, { color: C(1, 0.6, 0.25), alcance: 5, energia: 3 }); this.zumbido = Sonido.bucle('fuego', this, 2); this.zumbido.tono = 1.8;
      this.est = [part.emisor(q, { ritmo: 70, vida: 1.6, v: [0.5, 1.5], g: 0.4, abre: 12, esc: [0.3, 0.7], tam: 0.8, crece: [0.3, 1.6], col: [[0.9, 0.75, 0.55, 0.9], [0.7, 0.7, 0.7, 0.55], [0.65, 0.65, 0.65, 0.3], [0.6, 0.6, 0.6, 0]] }), part.emisor(q, { ritmo: 60, vida: 0.14, v: [2, 5], g: 0, abre: 10, esc: [0.12, 0.3], crece: [1, 0.3], col: [[1, 0.9, 0.6, 1], [1, 0.4, 0.1, 0]], suma: 1, dib: 3, hdr: 8 })];
    } else if (this.tipo === 'virote') this.add(mallaVirote());
    else { const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.55, 4, 8).rotateX(Math.PI / 2), matBrillo(C(1, 0.25, 0.15), 6)); this.add(b); this.luz = luces.fija(this, { color: C(1, 0.2, 0.1), alcance: 3, energia: 2 }); }
    this._mirar(); const p = this.partida && this.partida.p.get(this.atacante); if (p && p.nodo && p.nodo.cuerpo) this._ex.push(p.nodo.cuerpo); G.entes.add(this);
  }
  _mirar() { if (this._v.length() > 0.01) { const d = norm(this._v); this.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), d, Math.abs(d.y) < 0.98 ? V(0, 1, 0) : V(1, 0, 0))); if (this.est) for (const e of this.est) e.dir = por(d, -1); } }
  fisica(dt) {
    this._t += dt; if (this._t > 6) return this.fuera(); if (this.tipo === 'virote') this._v.y -= 4.9 * dt;
    const a = this.position.clone(), b = mas(a, por(this._v, dt)), h = G.mundo.rayo(a, b, 3, this._ex); if (h) return this._impacto(h); this.position.copy(b); this._mirar();
  }
  _impacto(h) {
    const pos = h.position.clone(), P = this.partida, c = h.ent && h.ent.cid !== undefined ? h.ent.cid : -1, D = G.dano;
    if (c !== -1 && P && P.p.has(c) && P.bloqueo_sable(c, menos(this.position, norm(this._v)))) {
      Sonido.reproducir('sable_choque', pos, 0, 1.2); this._ex = [h.cuerpo]; const [o, f] = P.mirada_de(c), m = G.mundo.rayo(o, mas(o, por(f, 200)), 3, [h.cuerpo]), t = menos(m ? m.position : mas(o, por(f, 200)), pos), ha = t.length() > 1 && t.dot(f) > 0 ? norm(t) : f.clone(); /* sale hacia donde mira el que lo frenó */ this._v = por(ha, this._v.length()); this.atacante = c; this.position.copy(mas(pos, por(ha, 0.3))); this._mirar(); return;
    }
    if (this.tipo === 'cohete') { pos.addScaledVector(h.normal, 0.2); explosion(pos, 'cohete'); if (D) D.explosion(pos, 8, 260, this.autoritativa, this.atacante, 3.4); if (P) P.explosion_cohete(pos, this.atacante, this.autoritativa); }
    else if (this.tipo === 'virote') { // punta explosiva: se clava, pita y explota
      if (c !== -1) { if (this.autoritativa && P) P.danar(c, 45, this.atacante, pos, false); Sonido.reproducir('impacto_cuerpo', pos, -2); } else Sonido.reproducir('impacto_chapa', pos, -6, 1.4);
      if (D) D.clavar_virote(pos, this.quaternion.clone(), norm(this._v), h.normal, c, this.atacante, this.autoritativa);
    } else if (c !== -1) { const alto = pos.y - h.ent.position.y; if (this.autoritativa && P) P.danar(c, alto > 1.47 ? 55 : 34, this.atacante, pos, alto > 1.47); Sonido.reproducir('impacto_cuerpo', pos, -4); }
    else { Sonido.reproducir('impacto_chapa', pos, -8, 1.6); part.chorro(pos, { n: 12, vida: 0.35, v: [2, 7], g: -8, dir: h.normal, abre: 60, esc: [0.02, 0.05], crece: [1, 0.2], col: [[1, 0.6, 0.4, 1], [1, 0.1, 0.05, 1]], suma: 1, dib: 3, estira: 0.02, hdr: 6 }); }
    this.fuera();
  }
  fuera() { if (this.luz) this.luz.quitar(); if (this.zumbido) this.zumbido.parar(); if (this.est) for (const e of this.est) e.quitar(); G.entes.delete(this); this.removeFromParent(); }
}
