// Duelo con hojas de luz: aguante, guardia, parada justa, combos con embestida corta, esquive y poderes.
// Lo usan igual el jugador, los bots y (para lo que se ve) los demás jugadores de la red.
import { THREE, V, G, C, clamp, azar, dist, mas, menos, por, norm, punto, luego, frenteDe } from './base.js';
import * as Armas from './armas.js';
import { PODERES } from './clases.js';
import { part, rayos, empujeVisual, onda, luces } from './efectos.js';
import { Sonido } from './sonido.js';
import { armaSuelta } from './soldado.js';
import { trazadora } from './arma.js';
export const esHoja = (a) => Armas.d(a).especial === 'sable';
// cuatro tajos encadenados: el último es lento y fuerte
export const COMBO = [{ dano: 60, dura: 0.38, gasto: 8 }, { dano: 60, dura: 0.38, gasto: 8 }, { dano: 70, dura: 0.42, gasto: 9 }, { dano: 110, dura: 0.62, gasto: 13 }];
export const JUSTA = 0.22, ESQUIVE = 20, ALCANCE = 2.9;
export class Aguante {
  constructor() { this.lleno(); }
  lleno() { this.v = 100; this.t = 0; this.roto = false; this.desde = -10; this._g = false; }
  // devuelve true si con este gasto se quebró la guardia
  gastar(n) { this.v = Math.max(0, this.v - n); this.t = 1; if (this.v <= 0 && !this.roto) { this.roto = true; return true; } return false; }
  proceso(dt, guardia) { if (guardia && !this._g) this.desde = G.t; this._g = guardia; if (this.t > 0) { this.t -= dt; return; } this.v = Math.min(100, this.v + (guardia ? 8 : 24) * dt); if (this.roto && this.v >= 25) this.roto = false; }
  get justa() { return G.t - this.desde < JUSTA; }
}
export const chispas = (p, n = 16) => { part.chorro(p, { n, vida: 0.3, v: [2, 7], g: -9, esc: [0.03, 0.07], crece: [1, 0.2], col: [[1, 1, 0.9, 1], [1, 0.6, 0.2, 1]], suma: 1, dib: 3, estira: 0.02, hdr: 8 }); luces.flash(p, { color: C(1, 0.85, 0.6), alcance: 5, energia: 3, dura: 0.12, curva: (u) => 1 - u }); };
// a quién se le tira el tajo: el más centrado y cercano que se pueda alcanzar con un paso largo
export function presa(P, cid, o, f, al = 5.5) { let m = -1, md = 1e9; for (const c of P.enemigos_de(cid)) { const t = P.pecho_de(c), a = menos(t, o), L = a.length(); if (L > al || Math.abs(a.y) > 2) continue; const k = punto(norm(V(f.x, 0, f.z)), norm(V(a.x, 0, a.z))); if (k < 0.45 && L > 1.2) continue; const w = L * (2 - k); if (w >= md || G.mundo.rayo(o, t, 1)) continue; md = w; m = c; } return m; }
// velocidad del paso largo hacia la presa; se frena a distancia de tajo
export function avance(P, c, pos, dura) { if (c === -1) return null; const a = menos(P.pecho_de(c), pos); a.y = 0; const L = a.length() - 1.5; return L < 0.3 ? null : { v: por(norm(a), Math.min(13, L / (dura * 0.42))), t: dura * 0.42 }; }
// el filo: corta a todos los que están enfrente; por la espalda duele más y no se puede parar
export function tajo(P, cid, o, f, i, k = 1) {
  let n = 0; for (const c of P.enemigos_de(cid)) { const t = P.pecho_de(c), a = menos(t, o), L = a.length(), h = norm(V(a.x, 0, a.z)); if (L > ALCANCE || (punto(norm(V(f.x, 0, f.z)), h) < 0.25 && L > 0.9) || G.mundo.rayo(o, t, 1)) continue; const at = punto(frenteDe(P.p.get(c).nodo), h) > 0.35; P.danar(c, COMBO[i].dano * k * (at ? 1.5 : 1), cid, t, false); n++; const v = P.p.get(c); if (G.dano && !P.bloqueo_sable(c, o)) G.dano.sangre(t, f, false, 60); Sonido.reproducir('sable_choque', t, -2, 0.8); if (i === 3 && v && v.vivo && !P.bloqueo_sable(c, o)) P.empujar(c, mas(por(h, 6), V(0, 2, 0))); }
  if (!n) { const h = G.mundo.rayo(o, mas(o, por(f, 2.4)), 1); if (h) { Sonido.reproducir('sable_choque', h.position, -9, 1.3); chispas(h.position, 8); if (G.dano) G.dano.impacto(h, 30, f, true, 'sable'); } } return n;
}
// embestida: corta una vez a cada uno que cruza
export function cortarAlPasar(P, cid, o, ya) { if (!P) return; for (const c of P.enemigos_de(cid)) { if (ya.has(c)) continue; const t = P.pecho_de(c); if (dist(t, o) > 1.7) continue; ya.add(c); P.danar(c, 80, cid, t, false); Sonido.reproducir('sable_choque', t, 0, 0.85); if (G.dano) G.dano.sangre(t, norm(menos(t, o)), false, 70); } }
// la hoja lanzada: va hasta 13 m y vuelve a la mano. Solo lastima la copia del que la tiró.
export class HojaLanzada {
  constructor(P, cid, arma, o, dir, propia) { this.P = P; this.cid = cid; this.propia = propia; this.t = 0; this.p = o.clone(); const h = G.mundo.rayo(o, mas(o, por(dir, 13)), 1); this.fin = h ? mas(h.position, por(dir, -0.4)) : mas(o, por(dir, 13)); this.ya = new Set(); this.vuelta = false; this.n = new THREE.Group(); const a = armaSuelta(arma); a.rotation.x = 0; this.n.add(a); this.n.position.copy(o); G.escena.add(this.n); G.entes.add(this); this.position = this.n.position; this.son = Sonido.bucle('sable_zumbido', this.n, -4); }
  fisica(dt) {
    this.t += dt; const q = this.P.p.get(this.cid); if (this.t > 3 || !q || !q.vivo) return this.fuera(); const des = this.vuelta ? this.P.pecho_de(this.cid) : this.fin, a = menos(des, this.p), L = a.length(), s = 22 * dt; if (L <= s) { if (this.vuelta) return this.fuera(); this.vuelta = true; this.ya.clear(); } else this.p.addScaledVector(a, s / L); this.n.position.copy(this.p); this.n.rotation.y += dt * 26;
    if (this.propia) for (const c of this.P.enemigos_de(this.cid)) { if (this.ya.has(c)) continue; const t = this.P.pecho_de(c); if (dist(t, this.p) > 1.15) continue; this.ya.add(c); this.P.danar(c, 65, this.cid, t, false); Sonido.reproducir('sable_choque', t, 0, 0.9); }
  }
  fuera() { if (this.son) this.son.parar(); this.n.removeFromParent(); G.entes.delete(this); const n = this.P.p.get(this.cid)?.nodo; if (n) n.sin_hoja = false; }
}
export const buscarPoder = (arma, id) => (PODERES[arma] || []).find((p) => p.id === id);
// parte visible de cada poder, para los que lo miran desde otra computadora
export function verPoder(P, c, id, o, d) {
  const q = P.p.get(c); if (id === 'empuje') empujeVisual(o, d); else if (id === 'onda') { onda(o); for (let i = 0; i < 4; i++) luego(i * 0.03, () => part.chorro(o, { n: 14, vida: 0.4, v: [5, 11], g: 0, freno: 3, abre: 180, esc: [0.05, 0.12], crece: [1, 0.2], col: [[1, 0.85, 0.5, 0.9], [1, 0.6, 0.2, 0]], suma: 1, dib: 3, hdr: 4 })); }
  else if (id === 'embestida') { Sonido.reproducir('empuje', o, 0, 1.5); part.chorro(o, { n: 22, vida: 0.5, v: [1, 4], g: 0, freno: 2, dir: por(d, -1), abre: 30, esc: [0.05, 0.14], crece: [1, 0.3], col: [[1, 0.85, 0.5, 0.8], [1, 0.7, 0.3, 0]], suma: 1, dib: 3, hdr: 3 }); }
  else if (id === 'ahogo') { Sonido.reproducir('empuje', o, -2, 0.55); for (let i = 0; i < 8; i++) luego(i * 0.2, () => { if (P.p.has(d.x | 0)) part.chorro(mas(P.pecho_de(d.x | 0), V(0, 0.3, 0)), { n: 7, vida: 0.4, v: [0.3, 1], g: 0, abre: 180, esc: [0.05, 0.1], crece: [1, 0.2], col: [[0.75, 0.4, 1, 0.9], [0.4, 0.1, 0.8, 0]], suma: 1, dib: 3, hdr: 4 }); }); }
  else if (id === 'choque') { Sonido.reproducir('sable_choque', o, d.x ? 3 : -4, d.x ? 1.5 : azar(0.9, 1.2)); chispas(o, d.x ? 34 : 14); } else if (id === 'rebote') trazadora(o, d);
  else if (id === 'lanzar' && q) { q.nodo.sin_hoja = true; new HojaLanzada(P, c, q.nodo.es === 'jugador' ? q.nodo.arma.tipo : q.nodo.arma, o, d, q.nodo.es !== 'remoto' && !(P.espejo && c !== P.jugador.cid)); }
}
// a quién agarra el ahogo
export function blanco(P, c, o, d) { let m = -1, md = 0.8; for (const e of P.enemigos_de(c)) { const t = P.pecho_de(e), a = menos(t, o), k = punto(d, norm(a)); if (a.length() > 14 || k < md || G.mundo.rayo(o, t, 1)) continue; md = k; m = e; } return m; }
// parte de reglas: solo corre en el anfitrión
export function usarPoder(P, c, id, o, d) {
  if (id === 'ahogo') { const m = blanco(P, c, o, d); if (m === -1) return false; d = V(m, 0, 0); P.elevar(m, 1.6); for (let i = 0; i < 8; i++) luego(i * 0.2, () => { if (P.p.get(m)?.vivo && P.p.get(c)?.vivo) P.danar(m, 9, c, P.pecho_de(m), false, 'poder'); }); }
  if (id === 'empuje') { P.empuje(c, o, d); return true; } if (id === 'rayos') { P.rayos(c, o, d); return true; }
  if (P.red) P.red.enviar_poder(c, id, o, d); verPoder(P, c, id, o, d);
  if (id === 'onda') for (const e of P.enemigos_de(c)) { const t = P.pecho_de(e), a = menos(t, o), L = a.length(); if (L > 7) continue; const k = 1 - L / 7; P.danar(e, 25 + 30 * k, c, t, false, 'poder'); P.empujar(e, mas(por(norm(V(a.x, 0, a.z)), 8 + 8 * k), V(0, 4, 0))); P.aturdir(e, 1.5); } return true;
}
