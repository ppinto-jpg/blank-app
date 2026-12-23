// Daño en el buque: marcas por material, vidrios y muebles que se rompen, puertas, boquetes, fuego, vías de agua,
// inundación por compartimento con bomba y tablones, nado y aire, sangre y desmembramiento, armas en el piso.
// Las roturas las avisa el que las causa; la inundación la calcula el anfitrión (o la partida sola).
import { THREE, V, G, C, TAU, luego, animar, azar, azarI, clamp, lerp, acercar, dist, distH, mas, menos, por, norm, punto, cruz, grados, ejes, frenteDe, posMundo } from './base.js';
import { Juego } from './ajustes.js';
import * as Armas from './armas.js';
import * as Clases from './clases.js';
import { Datos } from './carga.js';
import { Caja } from './fisica.js';
import { Sonido } from './sonido.js';
import { calcos, part, luces, explosion as efectoExplosion, Etiqueta, CAL } from './efectos.js';
import { pintarPieza, pm, armaSuelta, hueso } from './soldado.js';
import { mallaVirote } from './proyectil.js';
import { matArma, matAguaInterior, matBase, matBrillo, luzEn } from './materiales.js';
import { tecla } from './entrada.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const CALADO = 8.6; const MAX_VIAS = 5, AR = V(0, 1, 0);
const PART = {
  chispa: (n, v, t, d) => ({ n: n * 1.4, vida: d * 0.8, v: [v * 0.5, v * 1.8], g: -7, abre: 65, esc: [0.03, 0.06], crece: [1, 0.2], col: [[1, 0.95, 0.75, 1], [1, 0.6, 0.2, 1], [0.6, 0.15, 0.02, 1]], suma: 1, dib: 3, estira: 0.02, hdr: 8 }),
  escombro: (n, v, t, d) => ({ n, vida: d * 1.6, v: [v * 0.4, v * 1.3], g: -9.8, abre: 60, esc: [0.6, 1.4], col: [[0.45, 0.45, 0.42, 1]], caja: [t, t * 0.6, t * 0.9] }),
  astilla: (n, v, t, d) => ({ n, vida: d * 2.4, v: [v * 0.4, v * 1.4], g: -9.8, abre: 60, esc: [0.6, 1.4], col: [[0.66, 0.48, 0.3, 1]], caja: [t * 0.5, t * 0.35, t * 2.4] }),
  vidrio: (n, v, t, d) => ({ n, vida: d * 1.8, v: [v * 0.3, v * 1.3], g: -9.8, abre: 80, esc: [0.5, 1.4], col: [[0.75, 0.9, 1, 1]], caja: [t, 0.004, t * 0.8] }),
  sangre: (n, v, t, d) => ({ n: n * 1.3, vida: d, v: [v * 0.3, v * 1.3], g: -9.8, abre: 38, esc: [t * 0.8, t * 2], crece: [1, 0.6], col: [[0.42, 0.02, 0.02, 0.95], [0.32, 0.01, 0.01, 0.9]], dib: 3, estira: 0.018 }),
  polvo: (n, v, t, d) => ({ n: n * 0.7, vida: d * 1.8, v: [v * 0.2, v], g: 0.1, freno: v, abre: 60, esc: [0.18, 0.4], crece: [0.5, 1.9], col: [[0.75, 0.7, 0.62, 0.5], [0.72, 0.68, 0.62, 0]] }),
  gota: (n, v, t, d) => ({ n: n * 1.3, vida: d, v: [v * 0.4, v * 1.3], g: -9.8, abre: 50, esc: [t, t * 2.2], crece: [1, 0.7], col: [[0.8, 0.9, 0.95, 0.7], [0.75, 0.88, 0.93, 0.3]], dib: 3, estira: 0.02 }),
  llama: (n, v, t, d) => ({ n, vida: d, v: [v * 0.3, v], g: 2.5, abre: 25, esc: [0.3, 0.7], crece: [0.6, 1.1, 0.3], col: [[1, 0.85, 0.4, 0.9], [1, 0.45, 0.08, 0.8], [0.4, 0.06, 0.01, 0]], suma: 1, hdr: 4 }),
  humo: (n, v, t, d) => ({ n, vida: d * 2.4, v: [v * 0.3, v], g: 1.2, abre: 25, esc: [0.4, 0.9], crece: [0.4, 2.6], col: [[0.16, 0.15, 0.15, 0], [0.2, 0.19, 0.19, 0.55], [0.35, 0.35, 0.35, 0]] }),
};
export class Dano {
  constructor(mundo, formas, buque) {
    this.datos = Datos.colisiones; this.mundo = mundo; this.formas = formas; this.buque = buque; this.nodos = new THREE.Group(); this.nodos.name = 'Dano'; G.escena.add(this.nodos); this.vidrios = new Map(); this.rompibles = new Map(); this.comp = []; this.chorros = []; this.tablones = 0; this.aire = 14; this.bajo_agua = false; this.ayuda = ''; this._martillo = 0; this._golpes = 0; this._e = false; this._env_t = 0; this._ahogo_t = 0; this._escora = 0; this._asiento = 0; this._sig_via = 0; this._ult_at = -1; this._eco_t = 0;
    this._luz_p = new THREE.Object3D(); this.nodos.add(this._luz_p); this._luz = luces.fija(this._luz_p, { color: C(1, 0.95, 0.86), alcance: 9, energia: 0 }); this._luz_meta = 0; this.armas_suelo = []; this._sig_suelo = 0; this.puertas = []; this._puertas_t = 0; this._golpes_pared = []; this.fuegos = []; this._sig_fuego = 0; this._explos = []; this._cabeza = []; this._chorros_s = []; this._trozos = []; this._temporales = []; this._lim = { baja: 200, media: 400 }[Juego.calidad] || 650;
    this.datos.compartimentos.forEach((c, i) => {
      const mn = V(...c.mn), mx = V(...c.mx), a = new THREE.Mesh(new THREE.PlaneGeometry(mx.x - mn.x, mx.z - mn.z, 60, 24).rotateX(-Math.PI / 2), matAguaInterior()); a.visible = false; a.position.set((mn.x + mx.x) / 2, mn.y, (mn.z + mx.z) / 2); a.renderOrder = 4; this.nodos.add(a); const bomba = V(...c.bomba), tabla = V(...c.tablones); this._bomba(bomba); this._tablas(tabla); this.comp.push({ n: c.n, mn, mx, bomba, tablones: tabla, nivel: 0, vias: [], achique: false, agua: a, son: null });
    });
    for (const [i, n] of buque.vidrios) this.vidrios.set(i, { nodo: n, golpes: 0, roto: false }); for (const [i, n] of buque.rompibles) { const q = (this.datos.rompibles || [])[i] || {}; this.rompibles.set(i, { nodo: n, resto: q.vida ?? 60, vida: q.vida ?? 60, tipo: q.tipo || 'madera', roto: false }); }
    this._crear_puertas(); Juego.fijarVentajas();
  }
  _rotulo(p, t) { const e = new Etiqueta(t, { tam: 30, px: 0.004, borde: 8 }); e.position.copy(p); this.nodos.add(e); return e; }
  _bomba(p) {
    const az = pm(C(0.2, 0.42, 0.62), 0.35, 0.45), ne = pm(C(0.12, 0.12, 0.13), 0.5, 0.5), ac = pm(C(0.6, 0.6, 0.6), 0.9, 0.3), X = V(0, 0, Math.PI / 2), l = [pintarPieza(new THREE.BoxGeometry(0.62, 0.08, 0.5), ne, V(0, 0.04, 0)), pintarPieza(new THREE.CylinderGeometry(0.17, 0.17, 0.34, 24), az, V(-0.1, 0.3, 0), X), pintarPieza(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 24), ne, V(0.13, 0.3, 0), X), pintarPieza(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 16), az, V(0.13, 0.6, 0)), pintarPieza(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 16), ac, V(0.13, 0.9, 0)), pintarPieza(new THREE.TorusGeometry(0.09, 0.012, 8, 20), pm(C(0.75, 0.1, 0.08), 0.2, 0.5), V(0.13, 0.78, 0.09)), pintarPieza(new THREE.BoxGeometry(0.16, 0.2, 0.1), ne, V(-0.12, 0.56, 0)), pintarPieza(new THREE.BoxGeometry(0.03, 0.03, 0.02), pm(C(0.2, 1, 0.3), 0, 0.4, 3), V(-0.12, 0.6, 0.055))]; for (let i = 0; i < 6; i++) l.push(pintarPieza(new THREE.TorusGeometry(0.175, 0.008, 6, 28), az, V(-0.24 + i * 0.05, 0.3, 0), V(0, Math.PI / 2, 0)));
    const n = new THREE.Mesh(mergeGeometries(l), matArma()); n.castShadow = n.receiveShadow = true; n.position.copy(p); this.nodos.add(n); this._rotulo(mas(p, V(0, 1.3, 0)), 'BOMBA DE ACHIQUE');
  }
  _tablas(p) { const l = []; for (let i = 0; i < 7; i++) l.push(pintarPieza(new THREE.BoxGeometry(1.1, 0.05, 0.2), pm(C(0.55 + azar(-0.06, 0.06), 0.38, 0.2), 0, 0.8), V(azar(-0.05, 0.05), 0.03 + (i >> 1) * 0.055, (i % 2 ? 0.12 : -0.12) + azar(-0.02, 0.02)), V(0, azar(-0.08, 0.08), 0))); const n = new THREE.Mesh(mergeGeometries(l), matArma()); n.castShadow = n.receiveShadow = true; n.position.copy(p); this.nodos.add(n); this._rotulo(mas(p, V(0, 0.9, 0)), 'TABLONES'); }
  // ---- marcas y partículas ----
  calca(tipo, p, n, tam, dura = 0) { const h = calcos.poner(tipo, p, n, tam * azar(0.85, 1.15)); if (h) h.t = dura; if (h && dura > 0) this._temporales.push(h); while (calcos.orden.length > this._lim) calcos.quitar(calcos.orden[0]); return h; }
  _parts(tipo, p, n, cuantas, vel, tam = 0.025, vida = 0.5) { part.chorro(mas(p, por(n, 0.03)), { dir: n, ...PART[tipo](Math.max(1, cuantas * CAL()), vel, tam, vida) }); }
  marca_visual(p, n, k) {
    if (k === 'contenedor') { this.calca('abolladura', p, n, 0.22); this._parts('chispa', p, n, 4, 3); } else if (k === 'madera' || k === 'mueble') { this.calca('astilla', p, n, 0.13); this._parts('astilla', p, n, 7, 2.5); this._parts('polvo', p, n, 2, 0.8); } else if (k === 'saco') this._parts('polvo', p, n, 9, 1.5); else if (k === 'vidrio') { /* la grieta va aparte */ } else if (k === 'puerta_madera') { this.calca('astilla', p, n, 0.14); this._parts('astilla', p, n, 8, 2.8); this._parts('polvo', p, n, 2, 0.8); }
    else if (k === '') { this.calca('chapa', p, n, 0.1); this._parts('polvo', p, n, 6, 1.6, 0.05, 0.9); this._parts('escombro', p, n, 4, 2.5, 0.02, 1.2); } else { this.calca('chapa', p, n, 0.11); this._parts('chispa', p, n, 7, 4.5); this._parts('escombro', p, n, 2, 2, 0.015, 1); if (Math.random() < 0.3) luces.flash(mas(p, por(n, 0.2)), { color: C(1, 0.7, 0.3), alcance: 2.5, energia: 1, dura: 0.08 }); }
  }
  // ---- impactos (disparos del jugador local) ----
  impacto(h, dano, dir, con_marca = true, arma = '') {
    const p = h.position, n = h.normal, f = h.caja, k = f ? f.k || '' : ''; if (con_marca) { if (arma === 'sable') { this.calca('tizne', p, n, 0.3); this._parts('chispa', p, n, 14, 4); } else this.marca_visual(p, n, k); }
    if (f) { if (f.v !== undefined) this._golpe_vidrio(f.v, p, n, true); else if (f.r !== undefined) this._golpe_rompible(f.r, dano, true); else if (f.puerta !== undefined) this.golpe_puerta(f.puerta, dano, true); else { if (con_marca) this._acumular(p, n, k); this._gastar_pared(f, p, n, dano); } }
    if (k === 'casco' && p.y < CALADO - 0.15) { const i = this.comp_en(mas(p, por(n, 0.5))); if (i >= 0) this._nueva_via(i, p, n, true); }
  }
  _golpe_vidrio(i, p, n, avisar) { const v = this.vidrios.get(i); if (!v || v.roto) return; v.golpes++; if (v.golpes === 1) { this.calca('grieta', p, n, 0.9); Sonido.reproducir('grieta', p, -6); if (avisar) this._difundir({ e: 'vg', i, p, n }); } else this.romper_vidrio(i, avisar); }
  centro(n) { const b = new THREE.Box3().setFromObject(n); return b.getCenter(V()); }
  romper_vidrio(i, avisar) {
    const v = this.vidrios.get(i); if (!v || v.roto) return; v.roto = true; const b = new THREE.Box3().setFromObject(v.nodo), c = b.getCenter(V()), t = b.getSize(V()); v.nodo.visible = false; const f = this.formas['v' + i]; if (f) f.apagada = true; for (const h of calcos.orden.slice()) if (h.tipo === 'grieta' && dist(h.pos, c) < 1) calcos.quitar(h);
    part.chorro(c, { n: 42 * CAL(), vida: 1.8, v: [0.4, 2.6], g: -9.8, dir: AR, abre: 180, esc: [0.5, 1.5], col: [[0.75, 0.9, 1, 1]], caja: [0.06, 0.004, 0.045], radio: Math.max(t.x, t.z) * 0.4, radioY: t.y * 0.4 }); Sonido.reproducir('vidrio', c, 0); if (avisar) this._difundir({ e: 'vr', i });
  }
  _golpe_rompible(i, d, avisar) { const r = this.rompibles.get(i); if (!r || r.roto) return; r.resto -= d; if (r.resto <= 0) this.romper_rompible(i, avisar); }
  _c(r) { return r.c || (r.c = this.centro(r.nodo)); }
  _id(p) { this._sig_fuego++; return `${p}${this._auto() ? '' : G.red.gid + '-'}${this._sig_fuego}`; }
  _incendio(p, t, at, pre) { const id = this._id(pre); this.encender(p, t, at, id); this._difundir({ e: 'fuego', p, t, id }); }
  romper_rompible(i, avisar) {
    const r = this.rompibles.get(i); if (!r || r.roto) return; r.roto = true; const c = this._c(r); r.nodo.visible = false; const f = this.formas['r' + i]; if (f) f.apagada = true;
    if (r.tipo === 'tambor') {
      this._parts('chispa', c, AR, 20, 6); const A = this._auto(); if (avisar || A) { efectoExplosion(c, 'tambor'); this.explosion(c, 6, 110, A, this._ult_at); if (A) { if (G.partida) G.partida.explosion(c, this._ult_at >= 0 ? this._ult_at : 0, 6, 110); this._incendio(mas(c, V(0, -0.4, 0)), 30, this._ult_at, 't'); } } if (avisar) this._difundir({ e: 'rr', i }); return;
    }
    const s = r.tipo === 'saco'; this._parts(s ? 'polvo' : 'astilla', c, AR, 30, 3, s ? 0.08 : 0.07, 1.4); if (!s) this._parts('polvo', c, AR, 6, 1, 0.1, 1); Sonido.reproducir(s ? 'impacto_chapa' : 'madera', c, s ? -6 : -1, s ? 0.45 : 1); if (avisar) this._difundir({ e: 'rr', i });
  }
  // ---- explosiones (granadas, semtex y cohetes) ----
  _se_ve(a, b, forma) { const h = G.mundo.rayo(a, b, 1); return !h || (forma && h.caja === forma) || dist(h.position, b) < 0.45; }
  explosion(pos, radio, dano, aut, atacante = -1, rompe = 2.6) {
    const R = (a, b) => G.mundo.rayo(a, b, 1); this._explos.push({ p: pos.clone(), r: radio, t: G.t }); if (this._explos.length > 8) this._explos.shift();
    // hollín en lo que tenga más cerca (piso, mamparo o techo) y una corona de esquirlas en el resto
    const ce = []; for (const d of [V(0, -1, 0), V(0, 1, 0), V(-1, 0, 0), V(1, 0, 0), V(0, 0, -1), V(0, 0, 1)]) { const h = R(pos, mas(pos, por(d, 2.2))); if (h) ce.push(h); } ce.sort((a, b) => dist(a.position, pos) - dist(b.position, pos));
    ce.forEach((h, j) => { const d = dist(h.position, pos), t = clamp(radio * 0.42 - d * 0.6, 0.6, 3); if (j === 0 || d < 1) this.calca('hollin', h.position, h.normal, t); for (let k = 0; k < 5; k++) { const r = por(V(azar(-1, 1), azar(-1, 1), azar(-1, 1)), t * 0.6); this.calca('chapa', mas(h.position, menos(r, por(h.normal, punto(r, h.normal)))), h.normal, 0.06); } });
    const yo = G.jugador; if (yo && yo.vivo) { const d = dist(yo.position, pos); if (d < radio * 1.4) { const k = 1 - d / (radio * 1.4); Sonido.ensordecer(0.5 + 2.5 * k); if (k > 0.35) Sonido.oido('pitido', -22 + 12 * k, 1); yo.sacudir(clamp(k * 1.2, 0, 1)); } }
    this._parts('chispa', pos, AR, 18, 7, 0.03, 0.6); this._parts('polvo', pos, AR, 14, 3, 0.12, 1.3); if (!aut) return; this._boquetes_explosion(pos, rompe);
    for (const [i, v] of this.vidrios) { if (v.roto) continue; const c = this._c(v); if (dist(c, pos) < radio * 1.1 && this._se_ve(pos, c, this.formas['v' + i])) this.romper_vidrio(i, true); } this._ult_at = atacante;
    this.puertas.forEach((q, i) => { if (q.rota) return; const d = dist(q.c, pos); if (d < radio && this._se_ve(pos, q.c, q.forma)) this.golpe_puerta(i, dano * 2.2 * (1 - d / radio) + 20, true); });
    for (const [i, r] of this.rompibles) { if (r.roto) continue; const c = this._c(r), d = dist(c, pos); if (d < radio && this._se_ve(pos, c, this.formas['r' + i])) this._golpe_rompible(i, dano * 1.6 * (1 - d / radio) + 15, true); }
    // incendio: en máquinas casi siempre, en bodegas a veces
    const ic = this.comp_en(pos); let pr = 0.12; if (ic >= 0) pr = this.comp[ic].n.includes('máquinas') ? 0.7 : 0.3; else if (this._madera_cerca(pos, 3.5)) pr = 0.6; if (Math.random() < pr) { const h = R(mas(pos, V(0, 0.3, 0)), mas(pos, V(0, -3, 0))); if (h) this._incendio(h.position, 25, atacante, 'e'); }
    // casco: bajo la flotación, una explosión pegada al forro abre una vía grande
    if (pos.y < CALADO + 0.5) { let m = null; for (let k = 0; k < 16; k++) for (const y of [0, -0.45]) { const a = TAU * k / 16, h = R(pos, mas(pos, por(norm(V(Math.cos(a), y, Math.sin(a))), 2))); if (!h || h.position.y > CALADO - 0.15 || h.caja.k !== 'casco') continue; if (!m || dist(h.position, pos) < dist(m.position, pos)) m = h; } if (m) { const i = this.comp_en(mas(m.position, por(m.normal, 0.5))); if (i >= 0) { const n = dist(m.position, pos) > 1 ? 2 : 3; for (let k = 0; k < n; k++) this._nueva_via(i, m.position, m.normal, true); this.calca('hollin', m.position, m.normal, 1.6); } } }
  }
  // ---- pasos según el piso y eco en espacios cerrados ----
  paso(p, vol, tono) {
    const s = this.superficie(p); if (s > p.y + 0.05) { Sonido.reproducir('paso_agua', p, vol + 2, tono); this._parts('gota', V(p.x, s, p.z), AR, 5, 1.6, 0.03, 0.4); return 'agua'; } const h = G.mundo.rayo(mas(p, V(0, 0.3, 0)), mas(p, V(0, -0.6, 0)), 1), k = h ? h.caja.k : '';
    if (['contenedor', 'casco', 'maquina', 'tapa'].includes(k) || this.comp_en(p) >= 0 || (h && !h.caja.pared && ![1.33, 6.7, 11.83, 14.93, 18.03, 21.13, 24.23, 27.33, 14.73].some((y) => Math.abs(p.y - y) < 0.12))) { Sonido.reproducir('paso_metal', p, vol - 1, tono * azar(0.95, 1.05)); return 'metal'; } Sonido.reproducir('paso', p, vol, tono); return 'cubierta';
  }
  _eco(dt) {
    this._eco_t -= dt; if (this._eco_t <= 0) {
      this._eco_t = 0.5; let eco = 0; this._luz_meta = 0; const yo = G.jugador; this.adentro = false;
      if (yo) { const p = mas(yo.position, V(0, 1.5, 0)); if (G.mundo.rayo(p, mas(p, V(0, 12, 0)), 1)) { let n = 0, L = 0; for (const d of [V(-1, 0, 0), V(1, 0, 0), V(0, 0, -1), V(0, 0, 1)]) { const h = G.mundo.rayo(p, mas(p, por(d, 25)), 1); if (h) { n++; L = Math.max(L, dist(h.position, p)); } } const b = this.comp_en(yo.position) >= 0; if (n >= 3 || (n >= 2 && b)) { eco = b || L > 9 ? 0.32 : 0.14; this._luz_meta = b ? 0.9 : 0.25; this._luz.alcance = b ? 18 : 9; this.adentro = true; } } } Sonido.ambiente(eco); if (yo) { const q = yo.position, m = q.y < 11 ? clamp(1 - Math.max(0, Math.abs(q.x + 57) - 11) / 22, 0, 1) : clamp(0.3 - Math.abs(q.x + 57) / 60, 0, 0.3); Sonido.entorno(luzEn(mas(q, V(0, 1.5, 0)))[2], m); }
    }
    if (G.camara) { this._luz_p.position.copy(posMundo(G.camara)).y += 0.3; this._luz.energia = acercar(this._luz.energia, this._luz_meta, dt * 1.5); const cz = G.partida && G.partida.caza, r = cz && cz._si ? 0.5 + 0.5 * Math.sin(G.t * 4.2) : 0; this._luz.color = (this._cl ||= C(1, 0.95, 0.86)).setRGB(1, lerp(0.9, 0.08, r), lerp(0.72, 0.05, r)); if (r) this._luz.energia = Math.max(this._luz.energia, r * 0.9); }
  }
  // ---- reaparición segura: no aparecer a la vista de un enemigo cercano ----
  _valor(P, c, q) { let m = 1e9, k = 0; const o = mas(q, V(0, 1.5, 0)); for (const e of P.enemigos_de(c)) { if (!P.p.get(e).vivo) continue; const t = P.pecho_de(e), d = dist(t, o); m = Math.min(m, d); if (d < 45 && !G.mundo.rayo(o, t, 1)) k += 200 - d * 2; } const i = this.comp_en(q); if (i >= 0 && this.comp[i].nivel > 1) k += 300; return Math.min(m, 60) - k; }
  punto_seguro(c, pos) { const P = G.partida; if (!P || !P.p.has(c)) return pos; let m = pos, mv = this._valor(P, c, pos); for (let i = 0; i < 8 && mv < 25; i++) { const q = mas(P.punto_aparicion(c), V(0, 0.1, 0)), v = this._valor(P, c, q); if (v > mv) { mv = v; m = q; } } return m; }
  // ---- incendios ----
  encender(p, dura, atacante, id) {
    for (const f of this.fuegos) if (f.id === id || dist(f.p, p) < 1.2) { f.t = Math.max(f.t, dura); return; } const n = new THREE.Object3D(); n.position.copy(p); this.nodos.add(n);
    const l = new THREE.Object3D(); l.position.y = 0.9; n.add(l); const k = CAL(), f = { p: p.clone(), t: dura, atacante, id, tick: 0, prop: 3, n, luz: luces.fija(l, { color: C(1, 0.5, 0.18), alcance: 9, energia: 2 }), son: Sonido.bucle('fuego', n, -4) };
    f.em = [part.emisor(n, { ritmo: 42 * k, n: 1, vida: 0.75, v: [0.7, 1.9], g: 2.2, abre: 14, radio: 0.55, radioY: 0.05, esc: [0.35, 0.75], crece: [0.5, 1.1, 0.25], col: [[1, 0.9, 0.5, 0.8], [1, 0.45, 0.08, 0.75], [0.5, 0.07, 0.01, 0]], suma: 1, hdr: 4 }), part.emisor(l, { ritmo: 9 * k, n: 1, vida: 3, v: [0.7, 1.4], g: 0.5, abre: 14, radio: 0.4, esc: [0.5, 0.9], crece: [0.5, 1.6, 2.8], col: [[0.12, 0.11, 0.11, 0], [0.14, 0.13, 0.13, 0.55], [0.3, 0.3, 0.3, 0]] }), part.emisor(n, { ritmo: 6 * k, n: 1, vida: 1.4, v: [1, 3], g: 1.5, abre: 35, radio: 0.4, radioY: 0.1, esc: [0.02, 0.035], col: [[1, 0.7, 0.3, 1], [1, 0.3, 0.05, 0]], suma: 1, dib: 3, estira: 0.02, hdr: 8 })];
    this.calca('hollin', p, AR, 2.2); this.fuegos.push(f); this._aviso('Incendio a bordo');
  }
  _apagar(f) { f.n.removeFromParent(); f.luz.quitar(); if (f.son) f.son.parar(); for (const e of f.em) e.quitar(); }
  _fuegos(dt) {
    const P = G.partida, A = this._auto();
    for (let i = this.fuegos.length - 1; i >= 0; i--) {
      const f = this.fuegos[i], p = f.p; f.t -= dt; const s = this.superficie(p), ah = s > p.y + 0.3; if (f.t <= 0 || ah) { if (ah) this._parts('polvo', mas(p, V(0, 0.3, 0)), AR, 20, 2, 0.14, 1.6); this._apagar(f); this.fuegos.splice(i, 1); continue; }
      const k = clamp(f.t / 6, 0.25, 1); f.luz.energia = (1.6 + Math.random() * 0.5 + 0.5 * Math.sin(G.t * 13 + i)) * k; f.em.forEach((e, j) => { e.ritmo = [42, 9, 6][j] * CAL() * k; });
      if (!A) continue; f.prop -= dt; // se propaga: quema muebles y puertas de madera cercanos y, a veces, salta a ellos
      if (f.prop <= 0) { f.prop = 3; for (const [j, r] of this.rompibles) { if (r.roto || !['madera', 'tambor'].includes(r.tipo)) continue; const c = this._c(r); if (dist(c, p) >= 2.6) continue; this._golpe_rompible(j, 30, true); if (r.roto && r.tipo === 'madera' && this.fuegos.length < 14 && Math.random() < 0.5) this._incendio(V(c.x, new THREE.Box3().setFromObject(r.nodo).min.y, c.z), 18, f.atacante, 'p'); } this.puertas.forEach((q, j) => { if (!q.rota && q.madera && dist(q.c, p) < 2.4) this.golpe_puerta(j, 25, true); }); }
      if (P) { f.tick -= dt; if (f.tick <= 0) { f.tick = 0.5; for (const [c, q] of P.p) { if (!q.vivo || distH(q.nodo.position, p) >= 1.6 || Math.abs(q.nodo.position.y - p.y) >= 1.5) continue; let a = f.atacante; if (a === c || !P.p.has(a) || !P.es_enemigo(a, c)) a = -1; if (a === -1) { q.vida -= 5; if (q.nodo.es === 'jugador') q.nodo.herido(5, p); if (q.vida <= 0) P._matar(c, -1, false); } else P.danar(c, 5, a, q.nodo.position, false); } } }
    }
  }
  _madera_cerca(p, r) { for (const q of this.rompibles.values()) if (!q.roto && q.tipo === 'madera' && dist(this._c(q), p) < r) return true; return false; }
  // ---- daño acumulado en paredes ----
  _acumular(p, n, k) {
    const c = this._golpes_pared.filter((q) => dist(q, p) < 0.35).length; this._golpes_pared.push(p); if (this._golpes_pared.length > 240) this._golpes_pared.shift(); if (c !== 5) return;
    if (k === '') { this.calca('hollin', p, n, 0.55); this.calca('chapa', p, n, 0.32); this._parts('escombro', p, n, 14, 3, 0.05, 1.4); this._parts('polvo', p, n, 12, 1.5, 0.12, 1.4); } else if (k === 'contenedor') this.calca('abolladura', p, n, 0.6); else { this.calca('abolladura', p, n, 0.45); this.calca('chapa', p, n, 0.22); this._parts('chispa', p, n, 12, 5); }
  }
  // ¿la bala sigue de largo? tabiques finos, puertas de madera y muebles
  atraviesa(h, g = 0.15) { const f = h.caja; if (!f) return false; if (f.puerta !== undefined) return this.puertas[f.puerta].madera; if (f.r !== undefined) return f.k === 'madera'; if (f.ejes || !(f.k === '' || (f.k === 'mamparo' && g > 0.2))) return false; return Math.min(f.h.x, f.h.y, f.h.z) * 2 <= g; }
  golpe_bot(h, d, dir) { const f = h.caja; if (!f) return; const p = h.position, n = h.normal; this.marca_visual(p, n, f.k || ''); if (!this._auto()) return; if (f.v !== undefined) this._golpe_vidrio(f.v, p, n, true); else if (f.r !== undefined) this._golpe_rompible(f.r, d, true); else if (f.puerta !== undefined) this.golpe_puerta(f.puerta, d, true); else this._gastar_pared(f, p, n, d); }
  // ---- virote explosivo de la ballesta ----
  clavar_virote(pos, q, dir, n, c, atacante, aut) { const v = mallaVirote(); this.nodos.add(v); v.quaternion.copy(q); v.position.copy(menos(pos, por(dir, 0.18))); const e = G.partida && G.partida.p.get(c); (this._virotes ||= []).push({ n: v, luz: luces.fija(v, { color: C(1, 0.15, 0.05), alcance: 2.5, energia: 0 }), t: 0.9, bip: 0, c, rel: e ? menos(v.position, e.nodo.position) : null, nor: n, at: atacante, aut }); }
  _virotes_t(dt) {
    const l = this._virotes || []; for (let i = l.length - 1; i >= 0; i--) { const q = l[i], v = q.n, e = q.rel && G.partida.p.get(q.c); q.t -= dt; q.bip -= dt; if (e && e.vivo) v.position.copy(mas(e.nodo.position, q.rel)); if (q.bip <= 0) { q.bip = Math.max(0.09, q.t * 0.3); Sonido.reproducir('bip', v.position, -6, 1.5); } q.luz.energia = q.bip % 0.16 > 0.08 ? 3 : 0.3; if (q.t > 0) continue; const p = mas(v.position, por(q.nor, 0.25)); l.splice(i, 1); q.luz.quitar(); v.removeFromParent(); efectoExplosion(p, 'virote'); this.explosion(p, 4.5, 150, q.aut, q.at, 2); if (q.aut && G.partida) G.partida.explosion(p, q.at, 4.5, 170); }
  }
  // ---- ventajas: el anfitrión tiene que saber cuáles lleva cada uno ----
  anunciar_ventajas() { const P = G.partida, q = P && P.p.get(P.jugador.cid); if (q) { q.ventajas = [...Juego.ventajas]; this._difundir({ e: 'vent', n: q.nombre, v: [...Juego.ventajas] }); } }
  pedir_cura(x) { const P = G.partida, q = P && P.p.get(P.jugador.cid); if (!q) return; if (this._auto()) this._curar(q.nombre, x); else this._difundir({ e: 'cura', n: q.nombre, x }); }
  _curar(n, x) { if (!G.partida || !this._auto()) return; for (const q of G.partida.p.values()) if (q.nombre === n && q.vivo) q.vida = Math.min(q.vida + Math.min(x, 35), q.vida_max); }
  // ---- boquetes: la pared se abre de verdad (se ve, pasan las balas y, si es grande, se pasa caminando) ----
  _eje(f) { if (!f || !f.pared || f.ejes || f.r !== undefined || f.v !== undefined || !['', 'mamparo'].includes(f.k)) return -1; const x = f.h.x * 2, z = f.h.z * 2; return x <= 0.335 && x < z ? 1 : z <= 0.335 ? 0 : -1; }
  _piso(p) { const h = G.mundo.rayo(p, mas(p, V(0, -3.5, 0)), 1); return h ? h.position.y : p.y - 1; }
  _gastar_pared(f, p, n, d) {
    const e = this._eje(f); if (e < 0) return; const G_ = (this._gasto ||= []); let z = G_.find((q) => q.x === e && dist(q.p, p) < 0.42); if (!z) { z = { p: p.clone(), x: e, d: 0 }; G_.push(z); if (G_.length > 60) G_.shift(); } z.d += Math.min(d, 90); if (z.d < (f.k === '' ? 150 : 420)) return; G_.splice(G_.indexOf(z), 1);
    const c = z.p, u = e ? 'x' : 'z', w = e ? 'z' : 'x'; for (const b of this.boquetes) if (b.x === e && Math.abs(b.c[u] - c[u]) < 0.3 && Math.abs(b.c[w] - c[w]) < 0.4 && Math.abs(b.c.y - c.y) < 1.8) c[w] = b.c[w]; // en línea con el vecino: varios juntos forman un paso
    const pi = this._piso(mas(c, por(n, 0.4))); let y0 = c.y - 0.36; const y1 = c.y + 0.36; if (y0 - pi < 0.35) y0 = pi + 0.01; const y = (y0 + y1) / 2, h = (y1 - y0) / 2; this.abrir_boquete(e ? V(f.c.x, y, c.z) : V(c.x, y, f.c.z), e ? V(0.22, h, 0.36) : V(0.36, h, 0.22), e, true);
  }
  boquetes = [];
  _boquetes_explosion(pos, al) {
    const ca = [], cl = (a, b, x) => clamp(x, a, b), A = V(al, al, al); for (const f of G.mundo.cerca(menos(pos, A), mas(pos, A), 1, [])) { const e = this._eje(f); if (e < 0) continue; const q = V(cl(f.mn.x, f.mx.x, pos.x), cl(f.mn.y, f.mx.y, pos.y), cl(f.mn.z, f.mx.z, pos.z)), d = dist(q, pos); if (d <= al && this._se_ve(pos, q, f)) ca.push([d, f, q, e]); } ca.sort((a, b) => a[0] - b[0]); let n = 0;
    for (const [d, f, q, e] of ca) { if (n >= 3) break; if (f.apagada || this.boquetes.some((b) => b.x === e && b.s.y > 0.8 && distH(b.c, q) < 0.5 && Math.abs(b.c.y - q.y) < 1.4)) continue; const k = 1 - d / al, w = lerp(0.42, 1.05, k) * (f.k === 'mamparo' ? 0.8 : 1), pi = this._piso(mas(pos, V(0, 0.05, 0))); let y0 = q.y - w, y1 = q.y + w; if (y0 - pi < 0.6) { y0 = pi + 0.01; y1 = Math.max(y1, pi + lerp(1.3, 2.15, clamp(k * 1.8, 0, 1))); } const y = (y0 + y1) / 2, h = (y1 - y0) / 2; this.abrir_boquete(e ? V(f.c.x, y, q.z) : V(q.x, y, f.c.z), e ? V(0.22, h, w) : V(w, h, 0.22), e, true); n++; }
  }
  abrir_boquete(c, s, eje, avisar) {
    if (this.boquetes.length >= 40) return; const M = G.mundo, mn = menos(c, s), mx = mas(c, s), w = eje ? 'z' : 'x';
    for (const f of M.cerca(mn, mx, 1, [])) { if (this._eje(f) !== eje) continue; const a = f.mn, b = f.mx, p = [], cp = (v, k, x) => { const q = v.clone(); q[k] = x; return q; }; if (mn[w] - a[w] > 0.05) p.push([a.clone(), cp(b, w, mn[w])]); if (b[w] - mx[w] > 0.05) p.push([cp(a, w, mx[w]), b.clone()]); const la = cp(a, w, Math.max(a[w], mn[w])), lb = cp(b, w, Math.min(b[w], mx[w])); if (mn.y - a.y > 0.05) p.push([la, cp(lb, 'y', mn.y)]); if (b.y - mx.y > 0.05) p.push([cp(la, 'y', mx.y), lb]); M.sacar(f); for (const [q, r] of p) M.poner(new Caja(q, r, 1, { k: f.k, pared: true })); }
    this.boquetes.push({ c, s, x: eje }); this.buque.boquete(c, s, this.boquetes.length - 1); const N = eje ? V(1, 0, 0) : V(0, 0, 1), ar = s.y * (eje ? s.z : s.x); for (const h of calcos.orden.slice()) if (Math.abs(h.pos.x - c.x) < s.x && Math.abs(h.pos.y - c.y) < s.y && Math.abs(h.pos.z - c.z) < s.z) calcos.quitar(h);
    for (const l of [-1, 1]) { this._parts('escombro', c, por(N, l), 10 + 16 * ar, 3.5, 0.06, 1.6); this._parts('polvo', c, por(N, l), 8 + 8 * ar, 1.6, 0.16, 1.8); }
    for (let k = 0; k < Math.min(5, 1 + Math.floor(ar * 5)); k++) this._volar(new THREE.Mesh(this._plancha(), this._mPl ||= matBase({ color: C(0.42, 0.42, 0.4), roughness: 0.65, metalness: 0.4, side: 2 })), mas(c, V(azar(-s.x, s.x) * 0.7, azar(-s.y, s.y) * 0.7, azar(-s.z, s.z) * 0.7)), mas(por(N, azar(-5, 5)), V(0, azar(1, 3.5), 0)), 8, { t: 14, fino: 'z', r: 0.07 }); // planchas arrancadas
    Sonido.reproducir('casco', c, -2, 1.3); const B = new THREE.Box3(mn, mx).expandByScalar(0.05); for (const [i, v] of this.vidrios) if (!v.roto && B.intersectsBox(new THREE.Box3().setFromObject(v.nodo))) this.romper_vidrio(i, false); this.puertas.forEach((q, i) => { if (!q.rota && B.containsPoint(q.c)) this.romper_puerta(i, false); });
    if ((eje ? s.z : s.x) * 2 >= 0.8 && s.y * 2 >= 1.7) { const pie = V(c.x, c.y - s.y + 0.05, c.z), a = mas(pie, por(N, 0.8)), b = mas(pie, por(N, -0.8)), p1 = G.nav.puntoCercano(a), p2 = G.nav.puntoCercano(b); if (p1 && p2 && dist(p1, a) < 0.6 && dist(p2, b) < 0.6) G.nav.enlazar(p1, p2, 1); } // los bots también lo usan
    if (avisar) this._difundir({ e: 'bq', c, s, x: eje });
  }
  _plancha() { const g = new THREE.PlaneGeometry(azar(0.15, 0.4), azar(0.15, 0.45), 3, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + azar(-0.025, 0.025), p.getY(i) + azar(-0.025, 0.025), azar(-0.02, 0.02)); g.computeVertexNormals(); return g; }
  // cuerpo suelto: vuela, rebota y queda apoyado de plano
  _volar(m, pos, vel, g, o) { m.position.copy(pos); m.castShadow = m.receiveShadow = true; this.nodos.add(m); const b = G.mundo.bola({ pos: pos.clone(), vel: vel.clone(), giro: V(azar(-g, g), azar(-g, g), azar(-g, g)), r: o.r || 0.07, rebote: 0.25, roce: 0.7 }); this._trozos.push({ m, b, q: 0, ...o }); while (this._trozos.length > (Juego.calidad === 'baja' ? 8 : 20)) this._tirar(this._trozos[0]); return b; }
  _tirar(q) { G.mundo.quitarBola(q.b); q.m.removeFromParent(); if (q.propia) q.m.geometry.dispose(); this._trozos.splice(this._trozos.indexOf(q), 1); }
  // ---- puertas: se abren al acercarse, se rompen a tiros, explosiones y fuego ----
  _crear_puertas() {
    for (const d of this.datos.puertas || []) {
      const w = d.b - d.a - 0.04, ex = d.eje === 'x', h = d.h; if (w < 0.5 || h < 1.5) continue; const e = d.acero ? 0.06 : 0.045, ma = !d.acero, pv = new THREE.Group(); pv.position.copy(ex ? V(d.a + 0.02, d.y, d.f) : V(d.f, d.y, d.a + 0.02)); this.nodos.add(pv); const l = [], P = (g, m, p, r) => l.push(pintarPieza(g, m, p, r));
      const cu = ma ? pm(C(0.5, 0.35, 0.22), 0, 0.55) : pm(C(0.42, 0.5, 0.47), 0.25, 0.5), cr = pm(C(0.75, 0.73, 0.68), 0.95, 0.25), go = pm(C(0.06, 0.06, 0.06), 0, 0.8); P(new THREE.BoxGeometry(w, h, e), cu, V(w / 2, h / 2, 0));
      for (const s of [-1, 1]) {
        const z = s * e / 2; if (ma) { for (const [y, t] of [[0.27, 0.36], [0.72, 0.42]]) for (const [a, b, x, yy] of [[w * 0.72, 0.025, 0, t / 2], [w * 0.72, 0.025, 0, -t / 2], [0.025, h * t, -w * 0.36, 0], [0.025, h * t, w * 0.36, 0]]) P(new THREE.BoxGeometry(a, b, 0.012), cu, V(w / 2 + x, h * (y + yy), z)); P(new THREE.CylinderGeometry(0.011, 0.011, 0.05, 10), cr, V(w - 0.08, 1, z + s * 0.025), V(Math.PI / 2, 0, 0)); P(new THREE.BoxGeometry(0.12, 0.02, 0.014), cr, V(w - 0.13, 1, z + s * 0.05)); P(new THREE.BoxGeometry(0.045, 0.2, 0.006), cr, V(w - 0.08, 0.98, z + s * 0.003)); }
        else { for (const y of [0.18, 0.5, 0.82]) P(new THREE.BoxGeometry(w * 0.84, 0.05, 0.022), cu, V(w / 2, h * y, z + s * 0.008)); for (const x of [0.14, 0.86]) P(new THREE.BoxGeometry(0.05, h * 0.86, 0.022), cu, V(w * x, h / 2, z + s * 0.008)); for (const y of [0.16, 0.5, 0.84]) for (const x of [0.05, w - 0.05]) { P(new THREE.BoxGeometry(0.03, 0.17, 0.02), cr, V(x, h * y, z + s * 0.02), V(0, 0, 0.35)); P(new THREE.CylinderGeometry(0.016, 0.016, 0.04, 10), cr, V(x, h * y, z + s * 0.015), V(Math.PI / 2, 0, 0)); } P(new THREE.TorusGeometry(0.11, 0.012, 8, 24), cr, V(w * 0.72, h * 0.5, z + s * 0.06)); P(new THREE.CylinderGeometry(0.014, 0.014, 0.07, 8), cr, V(w * 0.72, h * 0.5, z + s * 0.03), V(Math.PI / 2, 0, 0)); for (const a of [0, 1]) P(new THREE.BoxGeometry(0.21, 0.014, 0.012), cr, V(w * 0.72, h * 0.5, z + s * 0.06), V(0, 0, a * Math.PI / 2)); P(new THREE.BoxGeometry(w * 0.97, 0.02, 0.008), go, V(w / 2, h - 0.03, z)); P(new THREE.BoxGeometry(w * 0.97, 0.02, 0.008), go, V(w / 2, 0.03, z)); }
      }
      const g = mergeGeometries(l); if (!ex) g.rotateY(-Math.PI / 2); const ho = new THREE.Mesh(g, matArma()); ho.castShadow = ho.receiveShadow = true; pv.add(ho); const c = ex ? V(d.a + 0.02 + w / 2, d.y + h / 2, d.f) : V(d.f, d.y + h / 2, d.a + 0.02 + w / 2), H = ex ? V(w / 2, h / 2, e / 2) : V(e / 2, h / 2, w / 2);
      const f = G.mundo.poner(new Caja(menos(c, H), mas(c, H), 1, { k: ma ? 'puerta_madera' : 'puerta_acero', puerta: this.puertas.length })); this.puertas.push({ piv: pv, hoja: ho, forma: f, eje: d.eje, c, n: ex ? V(0, 0, 1) : V(1, 0, 0), ang: 0, meta: 0, vida: ma ? 70 : 260, rota: false, madera: ma });
    }
  }
  _mover_puertas(dt) {
    this._puertas_t -= dt; if (this._puertas_t <= 0) { this._puertas_t = 0.1; const ge = G.partida ? [...G.partida.p.values()].filter((q) => q.vivo).map((q) => q.nodo.position) : G.jugador ? [G.jugador.position] : []; for (const q of this.puertas) { if (q.rota) continue; let m = 0; for (const g of ge) if (Math.abs(g.y - q.c.y + 1) < 1.6 && distH(g, q.c) < 1.9) { m = punto(menos(g, q.c), q.n) > 0 ? -1.75 : 1.75; if (q.eje === 'z') m = -m; m *= -1; if (q.eje === 'x') m *= -1; break; } if (m && !q.meta) Sonido.reproducir(q.madera ? 'paso' : 'impacto_chapa', q.c, -16, 0.55); if (m && q.meta) m = q.meta; q.meta = m; q.forma.apagada = m !== 0 || Math.abs(q.ang) > 0.12; } }
    for (const q of this.puertas) if (!q.rota && q.ang !== q.meta) { q.ang = acercar(q.ang, q.meta, dt * 4.5); q.piv.rotation.y = q.ang; }
  }
  golpe_puerta(i, d, avisar) { const q = this.puertas[i]; if (!q || q.rota) return; q.vida -= d; if (q.madera) this._parts('astilla', q.c, q.n, 4, 2); if (q.vida <= 0) this.romper_puerta(i, avisar); }
  romper_puerta(i, avisar) {
    const q = this.puertas[i]; if (!q || q.rota) return; q.rota = true; q.piv.visible = false; q.forma.apagada = true; const c = q.c;
    if (q.madera) { this._parts('astilla', c, q.n, 40, 4, 0.09, 1.6); this._parts('polvo', c, q.n, 8, 1.4, 0.1, 1.2); Sonido.reproducir('madera', c, 0); }
    else { this._parts('chispa', c, q.n, 24, 6); this._parts('escombro', c, q.n, 16, 4, 0.05, 1.6); Sonido.reproducir('casco', c, -4, 1.4); const g = q.hoja.geometry.clone(), o = menos(c, q.piv.position); g.translate(-o.x, -o.y, -o.z); this._volar(new THREE.Mesh(g, q.hoja.material), c, mas(por(q.n, Math.random() < 0.5 ? 4 : -4), V(0, 2, 0)), 3, { t: 20, fino: q.eje === 'x' ? 'z' : 'x', r: 0.09, propia: true }); }
    if (avisar) this._difundir({ e: 'pr', i });
  }
  // ---- armas en el piso ----
  _soltar_arma_de(c) { const q = G.partida && G.partida.p.get(c); if (!q || !this._auto()) return; const n = q.nodo; let t, m; if (n.es === 'jugador') { t = n.arma.tipo; m = [n.arma.cargador, n.arma.reserva]; } else t = n.arma; if (!t || !Armas.D[t] || Armas.esMano(t) || t === 'escudo') return; if (!m) { const d = Armas.d(t); m = [d.cargador, Math.floor(d.reserva * 0.5)]; } const id = `s${++this._sig_suelo}`; this._crear_arma_suelo(id, t, m, n.position); this._difundir({ e: "suelta", id, tipo: t, mun: m, p: n.position }); }
  _nombre(t) { return Armas.d(t).nombre || t; }
  _crear_arma_suelo(id, tipo, mun, p) { const h = G.mundo.rayo(mas(p, V(0, 0.8, 0)), mas(p, V(0, -3, 0)), 1), b = h ? h.position : p, n = new THREE.Group(), a = armaSuelta(tipo); n.position.copy(b); a.rotation.set(0, 0, Math.PI / 2 - 0.06, 'YXZ'); a.position.y = 0.05; a.traverse((o) => { if (o.isMesh) o.castShadow = true; }); n.rotation.y = Math.random() * TAU; n.add(a); const e = new Etiqueta(this._nombre(tipo), { tam: 40, px: 0.004, borde: 8, color: '#ffdb66' }); e.position.y = 0.55; n.add(e); this.nodos.add(n); this.armas_suelo.push({ id, tipo, mun, nodo: n, et: e, t: G.partida && G.partida.caza ? 1e9 : 45 }); while (this.armas_suelo.length > 14) this._quitar_suelo(0); }
  _quitar_suelo(k) { const s = this.armas_suelo[k]; s.et.liberar(); s.nodo.removeFromParent(); this.armas_suelo.splice(k, 1); }
  _armas_suelo(dt) { const yo = G.jugador; for (let k = this.armas_suelo.length - 1; k >= 0; k--) { const s = this.armas_suelo[k]; s.t -= dt; if (s.t <= 0) this._quitar_suelo(k); else s.et.visible = !!yo && dist(yo.position, s.nodo.position) < 9; } }
  _recoger(j, k) {
    const s = this.armas_suelo[k], a = j.arma, t = s.tipo, m = s.mun;
    if (G.partida.caza) G.partida.caza.recoger(j, s); else if (a.armas.includes(t)) { if (a.tipo === t) a.reserva += m[0] + m[1]; else { const o = a.municion[t] || [0, 0]; a.municion[t] = [o[0], o[1] + m[0] + m[1]]; } }
    else { const v = a.tipo, i = Math.max(0, a.armas.indexOf(v)); if (!Armas.esMano(v)) { const id = `${j.cid}-${++this._sig_suelo}`, mv = [a.cargador, a.reserva], p = mas(j.position, por(frenteDe(j), 0.6)); this._crear_arma_suelo(id, v, mv, p); this._difundir({ e: 'suelta', id, tipo: v, mun: mv, p }); } delete a.municion[v]; a.armas[i] = t; a.municion[t] = [...m]; a.tipo = t; [a.cargador, a.reserva] = m; a.recargando = 0; a._rafaga = 0; a._aplicar(); }
    Sonido.reproducir('recarga', j.position, -6, 1.2); this._difundir({ e: 'recogida', id: s.id }); this._quitar_suelo(k);
  }
  // ---- inundación ----
  comp_en(p) { return this.comp.findIndex((c) => p.x > c.mn.x && p.x < c.mx.x && p.y > c.mn.y - 0.5 && p.y < c.mx.y + 0.3 && p.z > c.mn.z && p.z < c.mx.z); }
  superficie(p) { const c = this.comp[this.comp_en(p)]; return c && c.nivel > 0.02 ? c.mn.y + c.nivel : NaN; }
  _dic(v) { return { id: v.id, p: v.p, n: v.n, tam: v.tam, tablas: v.tablas }; }
  _nueva_via(ic, p, n, avisar) {
    const c = this.comp[ic]; for (const v of c.vias) if (dist(v.p, p) < 1.3) { v.tam = Math.min(3, v.tam + 1); v.tablas = Math.max(0, v.tablas - 1); if (avisar) this._difundir({ e: 'via', ic, v: this._dic(v) }); return; } if (c.vias.length >= MAX_VIAS) return;
    const v = { id: `${G.red ? G.red.gid : 1}-${++this._sig_via}`, p: p.clone(), n: n.clone(), tam: 1, tablas: 0 }; c.vias.push(v); this.calca('chapa', p, n, 0.35); Sonido.reproducir('casco', p, 2); this._aviso('Vía de agua en ' + c.n); if (avisar) this._difundir({ e: 'via', ic, v: this._dic(v) });
  }
  _caudal(c) { let q = 0; for (const v of c.vias) q += 0.05 * v.tam * (1 - v.tablas / 3) * Math.sqrt(Math.max(0, CALADO - Math.max(v.p.y, c.mn.y + c.nivel))); return q; }
  _auto() { return !G.red || G.red.anfitrion; }
  _niveles() { return this.comp.map((c) => [c.nivel, c.achique, c.vias.map((v) => [v.id, v.tam, v.tablas])]); }
  proceso(dt) {
    this._sangre_trozos(dt); this._eco(dt); this._fuegos(dt); this._mover_puertas(dt); this._virotes_t(dt); this._armas_suelo(dt);
    if (this._auto()) { for (const c of this.comp) { c.nivel = clamp(c.nivel + (this._caudal(c) - (c.achique ? (G.partida && G.partida.caza ? 0.18 : 0.11) : 0.012)) * dt * 0.2, 0, Math.min(CALADO - c.mn.y - 0.1, c.mx.y - c.mn.y - 0.2)); c.vias = c.vias.filter((v) => v.tablas < 3); } this._env_t += dt; if (this._env_t > 0.5 && G.red) { this._env_t = 0; if (this.comp.some((c) => c.nivel > 0 || c.vias.length || c.achique)) this._difundir({ e: 'niv', l: this._niveles() }); } }
    this._visual(dt); this._jugador(dt); if (this._auto() && G.partida) this._bots(dt); this._escorar(dt);
  }
  _visual(dt) {
    this._temporales = this._temporales.filter((h) => { h.t -= dt; if (h.i < 0) return false; if (h.crece && h.tam < h.crece) { h.tam = Math.min(h.crece, h.tam + dt * h.crece * 0.25); const m = new THREE.Matrix4(); calcos.m.getMatrixAt(h.i, m); const k = h.tam / (h._ta || h.tam0), e = m.elements; for (let i = 0; i < 8; i++) e[i] *= k; h._ta = h.tam; calcos.m.setMatrixAt(h.i, m); calcos.m.instanceMatrix.needsUpdate = true; } if (h.t < 4) calcos.alfa(h, Math.max(0, h.t / 4)); if (h.t <= 0) { calcos.quitar(h); return false; } return true; });
    const vi = []; for (const c of this.comp) { if (c.achique && !c.son) { const o = new THREE.Object3D(); o.position.copy(c.bomba); this.nodos.add(o); c.son = Sonido.bucle('bomba', o, -10); } else if (!c.achique && c.son) { c.son.parar(); c.son = null; } c.agua.visible = c.nivel > 0.02; c.agua.position.y = c.mn.y + c.nivel + Math.sin(G.t * 1.4) * 0.015; for (const v of c.vias) if (v.tablas < 3) vi.push([v, c]); for (const v of c.vias) this._tablones_de(v); }
    for (const v of [...(this._tabs || new Map()).keys()]) if (v.tablas < 3 && !this.comp.some((c) => c.vias.includes(v))) { v.tablas = 3; this._tablones_de(v); }
    while (this.chorros.length < vi.length) { const o = new THREE.Object3D(); this.nodos.add(o); this.chorros.push({ o, em: part.emisor(o, { ritmo: 0, n: 1, vida: 0.75, v: [3.5, 5.5], g: -9.8, dir: AR, abre: 7, radio: 0.04, esc: [0.05, 0.13], crece: [0.6, 2.4], col: [[0.85, 0.93, 0.97, 0.75], [0.8, 0.9, 0.95, 0.25]], dib: 3, estira: 0.045 }), eb: part.emisor(o, { ritmo: 0, n: 1, vida: 0.9, v: [1, 2.5], g: -3, freno: 1.5, dir: AR, abre: 30, esc: [0.2, 0.4], crece: [0.6, 2], col: [[0.9, 0.95, 1, 0.22], [0.9, 0.95, 1, 0]] }), son: null }); }
    this.chorros.forEach((q, k) => { if (k >= vi.length) { q.em.ritmo = q.eb.ritmo = 0; if (q.son) { q.son.parar(); q.son = null; } return; } const [v, c] = vi[k], f = (1 - v.tablas / 3) * v.tam, su = c.mn.y + c.nivel > v.p.y; q.o.position.copy(v.p); const d = norm(mas(v.n, V(0, 0.05, 0))); q.em.dir = q.eb.dir = d; q.em.ritmo = (su ? 6 : 40 + f * 45) * CAL(); q.eb.ritmo = su ? 0 : (4 + f * 4) * CAL(); if (!q.son) q.son = Sonido.bucle('chorro', q.o, -6); if (q.son) q.son.vol = su ? -16 : -9 + f * 2.5; });
  }
  _tablones_de(v) { const M = (this._tabs ||= new Map()); let l = M.get(v); if (!l) M.set(v, (l = [])); while (l.length < v.tablas) { const i = l.length, m = new THREE.Mesh(pintarPieza(new THREE.BoxGeometry(1.1, 0.2, 0.05), pm(C(0.55 + azar(-0.05, 0.05), 0.38, 0.2), 0, 0.8)), matArma()); m.castShadow = m.receiveShadow = true; m.position.copy(mas(v.p, mas(por(v.n, 0.04 + i * 0.012), V(0, (i - 1) * 0.17, 0)))); m.lookAt(mas(m.position, v.n)); m.rotateZ(azar(-0.12, 0.12)); this.nodos.add(m); l.push(m); } while (l.length > v.tablas) l.pop().removeFromParent(); }
  _escorar(dt) { let e = 0, a = 0; for (const c of this.comp) { if (c.nivel <= 0) continue; const f = c.nivel / 7; let l = 0; for (const v of c.vias) l += Math.sign(v.p.z) * v.tam; e += f * (l >= 0 ? 1 : -1) * 0.07 * (c.vias.length ? 1 : 0.4); a += f * ((c.mn.x + c.mx.x) / 2) / 70 * 0.035; } e += this.extra || 0; const k = Math.min(1, dt * 0.4); this._escora = lerp(this._escora, e, k); this._asiento = lerp(this._asiento, a, k); if (G.mar) G.mar.inclinar(this._escora, -this._asiento); }
  _jugador(dt) {
    const j = G.jugador; if (!j) return; const s = j.vivo ? this.superficie(j.position) : NaN; j.agua = s; this.bajo_agua = j.position.y + 1.6 < s;
    if (this.bajo_agua) { this.aire -= dt; if (this.aire < 0) { this._ahogo_t += dt; if (this._ahogo_t > 1) { this._ahogo_t = 0; const P = G.partida; if (P && !P.espejo) P.danar(j.cid, 10, -1, j.position, false); } } } else this.aire = Math.min(14, this.aire + dt * 3);
    this.ayuda = ''; if (!j.vivo) return; const e = j.accion_presionada, su = e && !this._e; this._e = e; const p = j.position; let k = -1, kd = 1.6; this.armas_suelo.forEach((q, i) => { const d = dist(q.nodo.position, mas(p, V(0, 0.1, 0))); if (d < kd) { kd = d; k = i; } });
    if (k >= 0) { const q = this.armas_suelo[k], n = this._nombre(q.tipo); const cz = G.partida && G.partida.caza; this.ayuda = cz ? cz.ayuda(n, j.arma.armas.includes(q.tipo), j.arma.armas[2] && this._nombre(j.arma.armas[2])) : j.arma.armas.includes(q.tipo) ? `E: levantar ${n} (te llevás su munición)` : `E: levantar ${n} (dejás ${this._nombre(j.arma.tipo)})`; if (su) this._recoger(j, k); return; }
    if (!j._pasa && j._ventana(frenteDe(j))) this.ayuda = 'Espacio: pasar por la ventana';
    if (G.partida && G.partida.caza && G.partida.caza.cerca()) return; // la E es para el sabotaje
    for (let ic = 0; ic < this.comp.length; ic++) {
      const c = this.comp[ic]; if (dist(p, c.bomba) < 1.8) { this.ayuda = `E: ${c.achique ? 'apagar' : 'prender'} la bomba de achique (${c.n})`; if (su) this.accion({ a: 'bomba', ic }); return; } if (dist(p, c.tablones) < 1.8) { this.ayuda = this.tablones >= 3 ? 'Ya llevás 3 tablones' : `E: agarrar tablón (${this.tablones}/3)`; if (su && this.tablones < 3) { this.tablones++; Sonido.reproducir('impacto_chapa', c.tablones, -12, 0.5); } return; }
      for (const v of c.vias) { if (v.fija || dist(mas(p, V(0, 1, 0)), v.p) > 2) continue; if (this.tablones <= 0) { this.ayuda = 'Traé tablones para tapar la vía'; return; } this.ayuda = `Mantené E para clavar el tablón (${v.tablas}/3)`; if (e) { this._martillo += dt; if (this._martillo > 0.6) { this._martillo = 0; this._golpes++; Sonido.reproducir('martillo', v.p, -4); } if (this._golpes >= 3) { this._golpes = 0; this.tablones--; this.accion({ a: 'tabla', ic, id: v.id }); } } else this._martillo = 0; return; }
    }
  }
  _bots(dt) { const P = G.partida; for (const q of P.p.values()) { if (q.tipo !== 'bot' || !q.vivo) continue; const n = q.nodo, s = this.superficie(n.position); n.aire ??= 14; if (n.position.y + 1.45 < s) { n.aire = Math.max(0, n.aire - dt); n._sumerg = (n._sumerg || 0) + dt; } else { if (n._sumerg > 1) { Sonido.reproducir('paso_agua', n.position, -4, 0.8); this._parts('gota', V(n.position.x, s || n.position.y + 1.5, n.position.z), AR, 10, 1.8, 0.03, 0.5); } n._sumerg = 0; n.aire = Math.min(14, n.aire + dt * 3); } /* nadan (bot.js): no se ahogan */ } this._averias(dt, P); }
  // Los bots del anfitrión atienden las averías: prenden la bomba, buscan tablones y tapan las vías.
  _averias(dt, P) {
    this._tar_t = (this._tar_t || 0) - dt; const bs = [...P.p.values()].filter((q) => q.tipo === 'bot' && q.vivo).map((q) => q.nodo);
    for (const b of bs) { const o = this.comp_en(b.objetivo); if (!b.tarea && o >= 0 && this.comp[o].nivel > 1 && !(P.caza && b.alerta > 0)) { const seco = () => { const r = this.comp_en(b.objetivo); return r < 0 || this.comp[r].nivel < 1; }; for (let k = 0; k < 3 && !seco(); k++) b.objetivo = P.objetivo_de(b); if (!seco()) { b.objetivo = P._punto_nav(); b._objetivo_t = 25; } b.pausa = 0; } /* se inunda: a cubierta. Si está la alarma, igual va a mirar, nadando */ if (b.tarea) this._tarea(b, dt); } if (this._tar_t > 0) return; this._tar_t = 1.5;
    this.comp.forEach((c, ic) => { const ab = c.vias.filter((v) => v.tablas < 3 && !v.fija), cz = P.caza; if (cz && (cz.sin_bombas || !c.vias.length)) return; if ((!ab.length && c.nivel < 0.25) || c.nivel > 2.5 || bs.some((b) => b.tarea && b.tarea.ic === ic)) return; let t; if (!c.achique) t = { ic, a: 'bomba', p: c.bomba }; else if (ab.length) t = { ic, a: 'tablones', p: c.tablones, via: ab[0].id }; else return; let m = null, md = 70; for (const b of bs) { if (b.tarea || b._ve) continue; const d = dist(b.position, t.p); if (d < md) { md = d; m = b; } } if (m) m.tarea = { ...t, t: 70, h: 0 }; });
  }
  _tarea(b, dt) {
    const t = b.tarea, c = this.comp[t.ic]; t.t -= dt; let fin = t.t <= 0; if (t.a !== 'bomba') { const v = c.vias.find((q) => q.id === t.via); if (!v || v.tablas >= 3) fin = true; else if (t.a === 'tapar') t.p = mas(v.p, por(v.n, 0.7)); } else if (c.achique) fin = true; if (fin) { b.tarea = null; b._objetivo_t = 0; return; } if (b._ve) return; b.enemigo = -1; b._vio = null; b.objetivo = t.p.clone(); b._objetivo_t = 5; if (distH(b.position, t.p) >= 1.8 || Math.abs(b.position.y - t.p.y) >= 2.5) return;
    t.h += dt; if (t.a === 'bomba') { if (t.h > 0.8) { this._aplicar({ a: 'bomba', ic: t.ic }); b.tarea = null; } } else if (t.a === 'tablones') { if (t.h > 1) { t.a = 'tapar'; t.h = 0; } } else if (t.h > 1.5) { t.h = 0; Sonido.reproducir('martillo', t.p, -6); this._aplicar({ a: 'tabla', ic: t.ic, id: t.via }); }
  }
  accion(m) { if (this._auto()) this._aplicar(m); else G.red.enviar_accion(m); }
  _aplicar(m) { const c = this.comp[m.ic], cz = G.partida && G.partida.caza; if (!c) return; if (m.a === 'bomba' && cz && cz.sin_bombas) return this._aviso('La bomba no tiene corriente'); if (m.a === 'bomba') { c.achique = !c.achique; this._aviso(`Bomba de achique ${c.achique ? 'prendida' : 'apagada'} · ${c.n}`); } else if (m.a === 'tabla') { const v = c.vias.find((q) => q.id === m.id); if (v && ++v.tablas >= 3) this._aviso('Vía sellada en ' + c.n); } this._difundir({ e: 'niv', l: this._niveles() }); }
  _aviso(t) { if (G.partida) G.partida.aviso.emitir(t); }
  _difundir(e) { if (G.red) G.red.enviar_dano(e); }
  // ---- estado completo para quien entra a una partida empezada ----
  foto() { const e = { vg: [], vr: [], rr: [], rv: {}, c: [], pr: [], bq: this.boquetes }; this.puertas.forEach((q, i) => { if (q.rota) e.pr.push(i); }); for (const [i, v] of this.vidrios) if (v.roto) e.vr.push(i); else if (v.golpes) e.vg.push(i); for (const [i, r] of this.rompibles) if (r.roto) e.rr.push(i); else if (r.resto < r.vida) e.rv[i] = r.resto; e.c = this.comp.map((c) => ({ nivel: c.nivel, achique: c.achique, vias: c.vias.map((v) => this._dic(v)) })); return e; }
  estado(e) {
    for (const i of e.vr) this.romper_vidrio(i, false); for (const i of e.vg) { const v = this.vidrios.get(i); if (v && !v.roto) { v.golpes = 1; const b = new THREE.Box3().setFromObject(v.nodo); this.calca('grieta', b.getCenter(V()), b.max.x - b.min.x < 0.1 ? V(1, 0, 0) : V(0, 0, 1), 0.9); } } for (const i of e.rr) this.romper_rompible(i, false); for (const i of e.pr || []) this.romper_puerta(i, false); for (const q of e.bq || []) this.abrir_boquete(q.c, q.s, q.x, false); for (const i in e.rv) { const r = this.rompibles.get(+i); if (r) r.resto = e.rv[i]; }
    e.c.forEach((q, k) => { const c = this.comp[k]; if (!c) return; c.nivel = q.nivel; c.achique = q.achique; for (const v of q.vias) if (!c.vias.some((w) => w.id === v.id)) { this.calca('chapa', v.p, v.n, 0.35); c.vias.push(v); } });
  }
  evento(e) {
    switch (e.e) {
      case 'vg': { const v = this.vidrios.get(e.i); if (v && !v.roto) { v.golpes = 1; this.calca('grieta', e.p, e.n, 0.9); } break; } case 'vent': if (G.partida) for (const [c, q] of G.partida.p) if (q.nombre === e.n && c !== G.partida.jugador.cid) q.ventajas = e.v; break; case 'cura': this._curar(e.n, e.x); break;
      case 'bq': this.abrir_boquete(e.c, e.s, e.x, false); break; case 'vr': this.romper_vidrio(e.i, false); break; case 'rr': this.romper_rompible(e.i, false); break; case 'pr': this.romper_puerta(e.i, false); break; case 'fuego': this.encender(e.p, e.t, -1, e.id); break; case 'suelta': this._crear_arma_suelo(e.id, e.tipo, e.mun, e.p); break; case 'recogida': { const k = this.armas_suelo.findIndex((s) => s.id === e.id); if (k >= 0) this._quitar_suelo(k); break; }
      case 'via': { const c = this.comp[e.ic], v = c && c.vias.find((q) => q.id === e.v.id); if (v) { v.tam = e.v.tam; v.tablas = e.v.tablas; } else if (c) { this.calca('chapa', e.v.p, e.v.n, 0.35); Sonido.reproducir('casco', e.v.p, 2); c.vias.push(e.v); } break; }
      case 'niv': if (this._auto()) break; e.l.forEach((l, i) => { const c = this.comp[i]; if (!c) return; c.nivel = l[0]; c.achique = l[1]; c.vias = c.vias.filter((v) => l[2].some((q) => q[0] === v.id)); for (const q of l[2]) { const v = c.vias.find((w) => w.id === q[0]); if (v) { v.tam = q[1]; v.tablas = q[2]; } } }); break;
      case 'sangre': this._sangre(e.p, e.d, e.f); if (e.f && (e.x || 0) >= 60) this._cabeza.push({ p: e.p, d: e.d, t: G.t }); break;
    }
  }
  // ---- sangre ----
  sangre(p, dir, fuerte, dano = 0) { this._sangre(p, dir, fuerte); if (fuerte && dano >= 60) { this._cabeza.push({ p: p.clone(), d: dir.clone(), t: G.t }); if (this._cabeza.length > 6) this._cabeza.shift(); } this._difundir({ e: 'sangre', p, d: dir, f: fuerte, x: dano }); }
  _sangre(p, d, f) { this._parts('sangre', p, por(d, -0.3), f ? 16 : 8, f ? 3.5 : 2.2, 0.035, 0.6); part.chorro(p, { n: f ? 4 : 2, vida: 0.5, v: [0.3, 1.2], g: -0.6, freno: 2, dir: d, abre: 50, esc: [0.12, 0.25], crece: [0.5, 1.8], col: [[0.4, 0.02, 0.02, 0.4], [0.35, 0.02, 0.02, 0]] }); const h = G.mundo.rayo(p, mas(p, por(d, 2.2)), 1); if (h) this.calca('sangre', h.position, h.normal, f ? 0.7 : 0.4, 25); }
  al_baja(c, cabeza) { const q = G.partida && G.partida.p.get(c); if (!q) return; const n = q.nodo; this._desmembrar(n, cabeza); this._soltar_arma_de(c); const h = G.mundo.rayo(mas(n.position, V(0, 0.5, 0)), mas(n.position, V(0, -3, 0)), 1); if (h) { const m = this.calca('sangre', h.position, h.normal, 0.4, 30); if (m) { m.tam0 = m.tam; m.crece = cabeza ? 1.9 : 1.5; } } this._parts('sangre', mas(n.position, V(0, cabeza ? 1.6 : 1, 0)), AR, cabeza ? 22 : 12, 3, 0.04, 0.9); }
  // ---- miembros que vuelan ----
  _desmembrar(nodo, cabeza) {
    const s = nodo.soldado; if (!s) return; const ce = mas(nodo.position, V(0, 1, 0)); let ar = [], de = null; for (const x of this._explos) { const d = dist(x.p, ce); if (G.t - x.t < 0.7 && d < x.r) { const o = ['DEF-forearm.L', 'DEF-forearm.R', 'DEF-shin.L', 'DEF-shin.R', 'DEF-upper_arm.L', 'DEF-thigh.R', 'DEF-upper_arm.R', 'DEF-thigh.L'].sort(() => Math.random() - 0.5); ar = o.slice(0, d < x.r * 0.3 ? 3 : d < x.r * 0.6 ? 2 : 1); if (d < x.r * 0.25 && Math.random() < 0.5) ar.push('DEF-head'); de = x.p; break; } }
    if (!ar.length && cabeza) for (const x of this._cabeza) if (G.t - x.t < 0.5 && dist(x.p, ce) < 1.6) { ar = ['DEF-head']; de = menos(x.p, por(x.d, 2)); break; } if (!ar.length) return; s.updateMatrixWorld(true);
    for (const n of ar) { const b = s.hueso(n); if (!b) continue; const p = V().setFromMatrixPosition(b.matrixWorld), g = this._miembro(s, b, p); if (g) { const m = new THREE.Mesh(g, s.mallas.LOD1.material), t = new THREE.Mesh(this._gBola ||= new THREE.SphereGeometry(1, 10, 8), this._mSan ||= matBase({ color: C(0.3, 0.015, 0.015), roughness: 0.25 })); t.scale.setScalar(n === 'DEF-head' ? 0.06 : 0.05); m.add(t); this._volar(m, p, por(norm(mas(norm(menos(p, de)), V(0, 0.8, 0))), azar(5, 8)), 10, { t: 12, r: 0.09, sangra: true, propia: true, g: 0 }); } this._chorros_s.push({ b: b.parent, t: 1.6 }); }
    for (const n of ar) s.huesosFuera.push(s.hueso(n)); this._parts('sangre', ce, AR, 30, 4.5, 0.04, 0.8);
  }
  // recorta de la malla del soldado la parte que cuelga de un hueso, en la pose que tiene
  _miembro(s, b, o) {
    const mesh = s.mallas.LOD1, g = mesh.geometry, sk = s.esqueleto, ids = new Set(); b.traverse((x) => { const i = sk.bones.indexOf(x); if (i >= 0) ids.add(i); }); mesh.updateMatrixWorld(true); const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, p = g.attributes.position, uv = g.attributes.uv, ix = g.index, d = new Uint8Array(p.count);
    for (let i = 0; i < p.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (ids.has(si.getComponent(i, k))) w += sw.getComponent(i, k); d[i] = w > 0.5 ? 1 : 0; } const P = [], U = [], q = V(); for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i), e = ix.getX(i + 1), c = ix.getX(i + 2); if (!(d[a] && d[e] && d[c])) continue; for (const v of [a, e, c]) { q.fromBufferAttribute(p, v); mesh.applyBoneTransform(v, q); q.applyMatrix4(mesh.matrixWorld).sub(o); P.push(q.x, q.y, q.z); U.push(uv.getX(v), uv.getY(v)); } } if (!P.length) return null;
    const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); r.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); r.computeVertexNormals(); return r;
  }
  _sangre_trozos(dt) {
    this._chorros_s = this._chorros_s.filter((c) => { c.t -= dt; if (c.t <= 0) return false; if (Math.random() < dt * 30) this._parts('sangre', posMundo(c.b), AR, 2, 2.5, 0.03, 0.5); return true; });
    for (const q of this._trozos.slice()) {
      q.t -= dt; if (q.t <= 0) { this._tirar(q); continue; } const b = q.b, m = q.m, v = b.vel.length(); m.position.copy(b.pos); if (q.t < 0.6) m.position.y -= (0.6 - q.t) * 0.3; const w = b.giro.length(); if (w > 0.05 && v > 0.25) m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(por(b.giro, 1 / w), w * dt));
      if (v < 1.2 && q.fino) { const a = V(+(q.fino === 'x'), 0, +(q.fino === 'z')).applyQuaternion(m.quaternion), y = V(0, a.y >= 0 ? 1 : -1, 0); m.quaternion.premultiply(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(a, y), Math.min(1, dt * 9))); if (q.r) m.position.y -= Math.min(q.r * 0.8, (q.b2 = (q.b2 || 0) + dt * 0.3)); }
      if (q.sangra) { q.g -= dt; if (q.g <= 0 && v > 1) { q.g = 0.08; this._parts('sangre', b.pos, AR, 1, 0.5, 0.025, 0.4); } if (v < 0.3 && !q.ch) { q.ch = true; const h = G.mundo.rayo(mas(b.pos, V(0, 0.2, 0)), mas(b.pos, V(0, -0.8, 0)), 1); if (h) this.calca('sangre', h.position, h.normal, 0.5, 25); } }
    }
  }
  limpiar() { for (const f of this.fuegos) this._apagar(f); for (const c of this.comp) if (c.son) c.son.parar(); for (const q of this.chorros) { if (q.son) q.son.parar(); q.em.quitar(); q.eb.quitar(); } this._luz.quitar(); for (const q of this._trozos.slice()) this._tirar(q); this.nodos.removeFromParent(); }
}
