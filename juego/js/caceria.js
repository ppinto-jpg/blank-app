// Cacería: un saboteador solo contra la tripulación. Se entra en silencio, se vuelan los cuatro compartimentos y el buque se hunde.
// Cada marinero sospecha de a poco, avisa si lo dejan, y con la alarma dada todos buscan el último lugar donde te vieron.
import { V, G, C, luego, azar, azarI, clamp, lerp, dist, distH, mas, menos, por, norm, punto, cruz, frenteDe } from './base.js';
import { Juego } from './ajustes.js';
import * as Armas from './armas.js';
import { Sonido } from './sonido.js';
import { luces, part, Etiqueta } from './efectos.js';

const LLENO = 7.17, PIDE = 0.6, MECHA = 20, ALARMA = 60, VOZ = 24, RELEVO = { facil: 26, normal: 18, dificil: 13 }; // metros de agua a tope, parte que hay que inundar, segundos de mecha, de alarma, y metros a los que se oye un grito; cada cuántos segundos vuelve uno de los caídos
const INICIO = V(64.9, 11.83, -7.15), TRIPULANTES = ['pistola', 'subfusil', 'pistola', 'escopeta', 'fusil', 'pistola', 'semi'], ROPA = ['tripulante', 'obrero', 'tripulante', 'buzo'];
// [identificador, nombre, tipo, compartimento, lugar]
const PUNTOS = [
  ['1', 'Sala de máquinas', 'casco', 0, V(-59.2, 1.33, -7.6)], ['2', 'Bodega 2', 'casco', 1, V(-15.1, 1.33, -7.6)], ['3', 'Cofferdam', 'casco', 2, V(2.4, 1.33, -7.6)], ['4', 'Bodega 1', 'casco', 3, V(38.8, 1.33, -7.6)],
  ['R', 'Radio del puente', 'radio', -1, V(-62.15, 27.33, -2.75)], ['T', 'Tablero de bombas', 'bombas', -1, V(-57.2, 6.7, -5.5)],
];
export class Caceria {
  constructor(P) {
    this.P = P; this.alarma = 0; this.pista = INICIO.clone(); this.cuerpos = []; this.sin_radio = this.sin_bombas = false; this.prog = 0; this.en = null; this.hundiendo = 0; this.sospecha = 0; this.fin = ''; this.alarmas = 0; this.caidos = 0; this.foco = null; this.relevo = 0; this.en_curso = false;
    this.puntos = PUNTOS.map(([id, nombre, tipo, ic, p]) => { const pos = G.nav.puntoCercano(p) || p.clone(), s = { id, nombre, tipo, ic, pos, hecho: false, mecha: 0, carga: null }; if (tipo === 'casco') { const a = V(pos.x, 2.4, pos.z), h = G.mundo.rayo(a, mas(a, V(0, 0, -6)), 1); s.p = h ? h.position : mas(a, V(0, 0, -1.4)); s.n = V(0, 0, 1); } const l = (s.cartel = new Etiqueta(id, { tam: 96, borde: 18, encima: true, color: tipo === 'casco' ? '#ff8066' : '#8cd8ff' })); l.position.copy(pos).y += 2.2; G.escena.add(l); return s; });
    P.sitios = this.puntos.slice();
  }
  get yo() { return this.P.p.get(this.P.jugador.cid); }
  marineros() { return [...this.P.p.values()].filter((q) => q.tipo === 'bot'); }
  vivos() { return this.marineros().filter((q) => q.vivo).length; }
  empezar() {
    const P = this.P, dif = Juego.dificultad; this.vista = { facil: 0.75, normal: 1, dificil: 1.25 }[dif] || 1; P._agregar('jugador', Juego.nombre, 'saboteador', P.jugador); P.jugador.cid = 0; P.p.get(0).clase = Juego.clase;
    for (let i = 0; i < Juego.marineros; i++) P.sumarBot(P.nombre_bot(i), 'marineros', `asalto.${TRIPULANTES[i % TRIPULANTES.length]}.cuchillo.frag.flash.adrenalina.${ROPA[i % ROPA.length]}`);
    P._armar_cajas(14, { bajo: true }); for (const c of P.p.keys()) P._reaparecer(c); this.en_curso = true; P.jugador.mirar_y = Math.PI / 2; P.aviso.emitir('Cacería: volá los cuatro puntos del casco sin que te encuentren');
  }
  // lo que cambia al entrar en juego: sin granadas ni blindaje
  vestir(c) {
    const P = this.P, q = P.p.get(c), n = q.nodo; q.blindaje = 0; q.vida = q.vida_max = 100; if (n.es === 'jugador') { n.arma.granadas = {}; n.habilidad_espera = 0; return; }
    n.granadas = 0; n.granadas_t = {}; n._hab = 1e9; n.sosp = 0; n.alerta = 0; n.avisa = 0; n.inv = n.pista = n.donde = n.hallazgo = n.mira = null; n.pausa = azar(0, 3); n._ang = n.rotation.y = azar(0, 6.28);
  }
  donde_aparece(c) {
    if (c === 0) return INICIO.clone(); if (this.en_curso) return this._sale || this.P._punto_nav({ x0: -74, x1: -48 }); const s = this.puntos[(c - 1) % this.puntos.length]; const cerca = Math.min(6, Math.ceil(Juego.marineros * 0.4)); if (c <= cerca) return this.P._punto_nav({ cerca: s.pos, radio: 13, bajo: true });
    const n = Math.max(1, Juego.marineros - cerca), x0 = -70 + (c - cerca - 1) * 128 / n; for (let i = 0; i < 20; i++) { const q = this.P._punto_nav({ bajo: true, x0, x1: x0 + 128 / n }); if (dist(q, INICIO) > 22) return q; } return this.P._punto_nav({ bajo: true, x0: -70, x1: 40 }); // repartidos de popa a proa
  }
  // Los relevos salen de la casilla (o de proa, o de la cubierta del medio, si ahí no se puede): lejos de él, sin que los vea, y lejos del último lugar de alarma y de los sabotajes. De ahí van caminando.
  _lejos() {
    const j = this.P.jugador, o = j.ojo(), F = [...this.puntos.filter((s) => !s.hecho).map((s) => s.pos), ...(this.foco ? [this.foco.p] : [])];
    for (const [x0, x1] of [[-74, -48], [54, 78], [-40, 50]]) for (let i = 0; i < 25; i++) { const q = this.P._punto_nav({ x0, x1 }), d = dist(q, j.position); if (q.x < x0 || q.x > x1 || d < 30 || F.some((p, i) => dist(p, q) < (this.foco && i === F.length - 1 ? 28 : 14)) || (d < 80 && !G.mundo.rayo(o, mas(q, V(0, 1.4, 0)), 1))) continue; return q; } return null;
  }
  // los caídos vuelven de a uno, y nunca delante del jugador. Con la alarma sonando no entra nadie nuevo, pero la espera corre igual
  _relevar(dt) {
    const j = this.P.jugador, l = this.marineros().filter((q) => !q.vivo); if (!l.length || this.hundiendo || this.fin) { this.relevo = RELEVO[Juego.dificultad] || 18; return; } this.relevo -= dt; if (this.alarma > 0 || this.relevo > 0) return;
    const q = l.filter((v) => G.t - v.cayo > 10 && (dist(v.nodo.position, j.position) > 25 || (dist(v.nodo.position, j.position) > 8 && G.mundo.rayo(j.ojo(), mas(v.nodo.position, V(0, 0.4, 0)), 1)))).sort((a, b) => a.cayo - b.cayo)[0]; this._sale = q && this._lejos(); if (!this._sale) { this.relevo = 2; return; }
    this.relevo = RELEVO[Juego.dificultad] || 18; const c = this.cuerpos.find((v) => v.nodo === q.nodo); if (c) { this.cuerpos.splice(this.cuerpos.indexOf(c), 1); for (const v of this.marineros()) if (v.nodo.hallazgo === c) { v.nodo.hallazgo = null; v.nodo.avisa = 0; } } this.P._reaparecer(q.id);
  }
  // Lo que saben es un lugar, no dónde está el jugador: el foco queda fijo hasta que alguien vuelva a oír o a ver algo.
  _aprox(p, r) { return G.nav.puntoCercano(mas(p, V(azar(-r, r), 0, azar(-r, r)))) || p.clone(); }
  _foco(p) { this.pista = p.clone(); this.foco = { p: this.pista, t: G.t }; const l = this.marineros().filter((q) => q.vivo && q.nodo.alerta > 0).map((q) => q.nodo).sort((a, b) => dist(a.position, p) - dist(b.position, p)); l.forEach((b, i) => { b.pista = null; b.va = i < Math.max(3, l.length - 2); b._objetivo_t = Math.min(b._objetivo_t, azar(0, 1.2)); }); } // van todos menos los dos que están más lejos, que cuidan los otros lugares
  // ---- por dónde andan ----
  _en(p, r) { for (let i = 0; i < 8; i++) { const q = this.P._punto_nav({ cerca: p, radio: r, bajo: true }); if (Math.abs(q.y - p.y) < 2) return q; } return G.nav.puntoCercano(p) || p.clone(); } // en la misma cubierta
  destino(b) {
    const P = this.P; if (b.alerta > 0) { b._objetivo_t = azar(7, 12); const m = b.pista || (b.va && this.pista); if (m) { if (dist(b.position, m) < 6 && Math.abs(b.position.y - m.y) < 2) return this._en(m, 10); b._objetivo_t = 60; return this._en(m, 3); } /* primero llega, después revisa alrededor */ return P._punto_nav({ cerca: this.puntos[azarI(this.puntos.length)].pos, radio: 9, bajo: true }); }
    if (b.inv) { b._objetivo_t = 25; if (b.inv.fue) { b.inv = null; b.pausa = azar(3, 5); return b.position.clone(); } b.inv.fue = true; return G.nav.puntoCercano(b.inv.p) || b.position.clone(); }
    b._objetivo_t = 45; b.pausa = azar(1.5, 5); b._ang = b.rotation.y; if (Math.random() < 0.4) return P._punto_nav({ cerca: this.puntos[azarI(this.puntos.length)].pos, radio: 12, bajo: true }); return P._punto_nav({ cerca: b.position, radio: 30, bajo: true });
  }
  tranquilo(b) { return !(b.alerta > 0) && !b.tarea; }
  // parado mirando alrededor; devuelve hacia dónde mira, o null si tiene que caminar
  parado(b, dt) { if (b.tarea || !(b.pausa > 0) || b.alerta > 0) return null; b.pausa -= dt; if (b.mira) return b.mira; const a = b._ang + Math.sin(b.pausa * 1.1) * 1.1; return mas(b.ojos(), V(-Math.sin(a) * 5, 0, -Math.cos(a) * 5)); }
  revisar_ruido(b, p, k = 0.3) { if (b.alerta > 0) { if (!b._ve) { b.pista = p.clone(); b._objetivo_t = 0; } return; } b.sosp = Math.min(0.95, b.sosp + k); if (b.sosp < 0.3) return; if (b.inv && dist(b.inv.p, p) < 3) { b.inv.fue = b.inv.fue && dist(b.position, p) < 2; return; } b.inv = { p: p.clone(), fue: false }; b._objetivo_t = 0; b.pausa = 0.6; b.mira = mas(p, V(0, 1.2, 0)); luego(0.6, () => { b.mira = null; }); }
  // ---- los sentidos, cinco veces por segundo ----
  percibir(b) {
    const P = this.P, j = P.jugador, yo = this.yo, al = b.alerta > 0, o = b.ojos(), f = frenteDe(b), DT = 0.21; b._ve = false; if (b.tarea && b.enemigo === -1) b.inv = null;
    if (yo.vivo && !j.dios) {
      const t = P.pecho_de(0), d = dist(o, t), c = punto(f, menos(t, o)) / Math.max(d, 0.01), vel = Math.hypot(j.vel.x, j.vel.z), alc = (al ? 36 : 27) * (j.agachado ? 0.6 : 1) * (vel > 5.6 ? 1.2 : 1) * this.vista;
      if ((d < alc && c > (al ? 0.05 : 0.42)) || (d < 1.5 && c > -0.1)) if (!G.mundo.rayo(o, t, 1) || !G.mundo.rayo(o, mas(t, V(0, 0.35, 0)), 1)) {
        b.sosp = Math.min(1, b.sosp + DT * (al ? 5 : lerp(2.6, 0.4, clamp(d / alc, 0, 1)) * (0.55 + 0.6 * c) * (j.agachado ? 0.65 : 1) * this.vista)); if (b.sosp >= 1) return this.visto(b, t); if (b.sosp > 0.3) { b.mira = t.clone(); if (!al) { b.pausa = Math.max(b.pausa, 0.7); if (!b.inv || dist(b.inv.p, j.position) > 3) b.inv = { p: j.position.clone(), fue: false }; } } else b.mira = null; return;
      }
      // pasos: corriendo se oye de lejos, agachado no se oye
      if (!al && vel > 1 && !j.agachado && j.enPiso) { const r = (vel > 5.6 ? 11 : 4.5) * (Juego.tiene('pies') ? 0.4 : 1) * (j.carrera > 0 ? 0.3 : 1); if (d < r && Math.abs(o.y - t.y) < 2.4) return this.revisar_ruido(b, j.position, 0.14); }
    }
    b.mira = null; b.sosp = Math.max(0, b.sosp - DT * 0.09);
    if (!al) for (const q of this.cuerpos) { if (q.visto) continue; const t = mas(q.nodo.position, V(0, 0.35, 0)), d = dist(o, t); if (d > 15 || punto(f, menos(t, o)) / d < 0.25 || G.mundo.rayo(o, t, 1)) continue; if (!b.avisa) { b.avisa = 2.2; b.porque = `${b.nombre} encontró un cuerpo`; b.hallazgo = q; } break; }
  }
  visto(b, t) {
    const nuevo = b.enemigo === -1; b._ve = true; b.enemigo = 0; b._vio = t.clone(); b.inv = null; b.pausa = 0; b.mira = null; b.donde = this.P.jugador.position.clone(); if (this.alarma > 0) { if (!this.foco || G.t - this.foco.t > 5) this._foco(b.donde); if (nuevo) b._reac = azar(0.4, 0.8) * b.dif.reaccion; b.alerta = ALARMA; this._extender(); return; }
    if (nuevo) b._reac = azar(1, 1.5) * b.dif.reaccion; b.alerta = Math.max(b.alerta, 14); if (!b.avisa || b.hallazgo) { b.avisa = 2.4 * b.dif.reaccion; b.porque = `${b.nombre} te vio`; b.hallazgo = null; this.P.aviso.emitir('¡Te vieron! Bajalo antes de que avise'); Sonido.oido('bip', -8, 0.6); }
  }
  _extender() { for (const q of this.marineros()) if (q.vivo && q.nodo.alerta > 0) q.nodo.alerta = ALARMA; }
  // recibió un tiro, una explosión o un aviso
  // si no ve al que tira solo sabe más o menos de dónde vino, y cuanto más lejos peor
  alertar(b, de, donde) { if (de !== 0 || b._ve || !this.yo.vivo) return; const p = this._aprox(donde, clamp(dist(donde, b.position) * 0.3, 2, 9)); b.pista = b.donde = p; b.inv = null; b.pausa = 0; b._objetivo_t = 0; b.alerta = Math.max(b.alerta, 14); if (this.alarma <= 0 && !b.avisa) { b.avisa = 2.4 * b.dif.reaccion; b.porque = `Atacaron a ${b.nombre}`; b.hallazgo = null; } }
  ruido(c, pos, radio) {
    if (c === 0 && radio < 12) { for (const q of this.marineros()) if (q.vivo && dist(q.nodo.position, pos) < radio) this.revisar_ruido(q.nodo, pos, 0.4); return; }
    let oyo = false; for (const q of this.marineros()) if (q.vivo && q.id !== c && dist(q.nodo.position, pos) < radio) oyo = true; if (oyo && this.alarma <= 0) this.dar_alarma(this._aprox(pos, 4), 'Oyeron tiros', pos); else if (oyo && this.alarma > 0 && c === 0) { if (G.t - this.foco.t > 1.5) this._foco(this._aprox(pos, 4)); this._extender(); }
  }
  // con la radio rota solo se enteran los que están cerca
  dar_alarma(p, porque, desde = p, alcance = this.sin_radio ? VOZ : 1e9) {
    const nueva = this.alarma <= 0; let n = 0; for (const q of this.marineros()) { const b = q.nodo; if (!q.vivo || dist(b.position, desde) > alcance) continue; b.alerta = ALARMA; b.inv = null; b.avisa = 0; b.hallazgo = null; b.pausa = 0; b._objetivo_t = azar(0, 0.8); n++; } if (!n) return; this.alarma = ALARMA; this._foco(p); for (const q of this.cuerpos) if (dist(q.nodo.position, desde) < 20) q.visto = true;
    if (nueva) { this.alarmas++; this.P.aviso.emitir(this.sin_radio ? `${porque}. Sin radio, avisa a los gritos` : `🚨 ${porque}. Suena la alarma`); }
  }
  sorpresa(vi, cuanto, at) { const b = this.P.p.get(vi).nodo; if (vi === 0) return cuanto * 0.38; if (at !== 0 || b.es !== 'bot' || b.alerta > 0) return cuanto; return Armas.esMano(this.P.jugador.arma.tipo) ? 500 : cuanto * 2; }
  murio(vi) { const q = this.P.p.get(vi); if (q.tipo === 'bot') { q.cayo = G.t; this.caidos++; this.cuerpos.push({ nodo: q.nodo, visto: false }); q.nodo.alerta = 0; q.nodo.avisa = 0; q.nodo.mira = null; this.ruido(0, q.nodo.position, 5); } else if (!this.fin) { this.fin = 'perdio'; luego(2.6, () => this.P._fin('marineros')); } }
  // ---- sabotaje ----
  cerca() { const p = this.P.jugador.position; return this.puntos.find((s) => !s.hecho && distH(p, s.pos) < 2.3 && Math.abs(p.y - s.pos.y) < 2.4) || null; }
  _hacer(s) {
    const P = this.P; s.hecho = true; P.sitios = this.puntos.filter((q) => !q.hecho); this.yo.puntos += 250; Sonido.reproducir('recarga', s.pos, -2, 0.7);
    if (s.tipo === 'casco') { s.mecha = MECHA; s.carga = P.nodo_bomba(V(s.p.x, s.pos.y, s.p.z + 0.35)); s.cartel.visible = false; P.aviso.emitir(`Carga puesta en ${s.nombre}: tenés ${MECHA} segundos para alejarte`); return; }
    s.cartel.visible = false; part.chorro(mas(s.pos, V(0, 1.1, 0)), { n: 26, vida: 0.7, v: [1, 4], g: -7, abre: 80, esc: [0.03, 0.06], col: [[1, 0.95, 0.75, 1], [1, 0.5, 0.1, 0]], suma: 1, dib: 3, estira: 0.02, hdr: 8 }); luces.flash(mas(s.pos, V(0, 1.2, 0)), { color: C(0.7, 0.85, 1), alcance: 6, energia: 5, dura: 0.4 }); Sonido.reproducir('rayos', s.pos, -8, 1.2);
    if (s.tipo === 'radio') { this.sin_radio = true; P.aviso.emitir('Radio rota: ya no pueden avisar a todo el buque'); } else { this.sin_bombas = true; for (const c of G.dano.comp) c.achique = false; P.aviso.emitir('Tablero roto: las bombas de achique quedan sin corriente'); }
  }
  _volar(s) {
    const P = this.P, D = G.dano, c = D.comp[s.ic], p = V(s.p.x, s.p.y - 0.4, s.p.z + 0.5); s.carga.removeFromParent(); s.carga = null; P.efecto_bomba(p); D.explosion(p, 7, 90, false); P.explosion(p, 0, 9, 240, 1); D.calca('hollin', s.p, s.n, 2.6);
    c.vias.push({ id: `c${s.id}`, p: s.p.clone(), n: s.n.clone(), tam: 3, tablas: 0, fija: true }); Sonido.reproducir('casco', s.p, 6, 0.7); P.jugador.sacudir(0.35); s.rota = true; this.yo.puntos += 250; const f = this.faltan(); this.dar_alarma(s.pos, `Explotó ${s.nombre}`, s.pos, this.sin_radio ? 40 : 1e9); if (!f) luego(4, () => P.aviso.emitir('Está hecho: aguantá vivo hasta que se hunda, y salí de las bodegas'));
  }
  faltan() { return this.puntos.filter((s) => s.tipo === 'casco' && !s.rota).length; }
  // 0 a 1: cuánto falta para que se vaya a pique. Cada compartimento cuenta un cuarto
  hundimiento() { let k = 0; for (const c of G.dano.comp) k += clamp(c.nivel / (LLENO * PIDE), 0, 1) / G.dano.comp.length; return k; }
  municion(c) {
    const j = this.P.jugador, a = j.arma; let t = a.tipo; if (Armas.esMano(t)) t = a.armas.find((x) => !Armas.esMano(x)); const d = Armas.d(t), da = d.cargador * (d.auto ? 2 : 3), act = t === a.tipo, hay = act ? a.reserva : (a.municion[t] || [0, 0])[1]; if (hay >= d.reserva) return false;
    if (act) a.reserva = Math.min(d.reserva, hay + da); else a.municion[t] = [(a.municion[t] || [d.cargador])[0], Math.min(d.reserva, hay + da)]; Sonido.reproducir('recarga', c.pos, -6, 1.3); this.P.aviso.emitir(`+${Math.min(da, d.reserva - hay)} balas para ${d.nombre}`); return true;
  }
  // El arma de un marinero va en un tercer lugar: el revólver y el cuchillo no se pierden nunca.
  recoger(j, s) {
    const a = j.arma, t = s.tipo, m = s.mun, D = G.dano; a.municion[a.tipo] = [a.cargador, a.reserva]; if (a.armas.includes(t)) { const o = a.municion[t] || [0, 0]; a.municion[t] = [o[0], o[1] + m[0] + m[1]]; }
    else { const v = a.armas[2]; if (v) { D._crear_arma_suelo(`j${++D._sig_suelo}`, v, a.municion[v] || [0, 0], mas(j.position, por(frenteDe(j), 0.6))); delete a.municion[v]; } a.armas[2] = t; a.municion[t] = [...m]; a._cn = (a._cn || 0) + 1; a._cambio = 0; a.tipo = t; a.recargando = 0; a._rafaga = 0; a._aplicar(); } [a.cargador, a.reserva] = a.municion[a.tipo];
  }
  ayuda(n, tiene, otra) { return tiene ? `E: sacarle la munición (${n})` : otra ? `E: levantar ${n} (dejás ${otra})` : `E: levantar ${n}`; }
  // ---- paso ----
  paso(dt) {
    const P = this.P, j = P.jugador; let al = 0, so = 0; this._relevar(dt);
    for (const q of this.marineros()) {
      const b = q.nodo; if (!q.vivo) continue; if (b.alerta > 0) { b.alerta -= dt; if (b.alerta <= 0) { b.alerta = 0; b.sosp = 0.2; b.enemigo = -1; b._vio = null; b._objetivo_t = 0; } } if (b.avisa > 0) { b.avisa -= dt; if (b.avisa <= 0) { b.avisa = 0; const c = b.hallazgo; if (c) c.visto = true; this.dar_alarma(c ? c.nodo.position : b.donde || b.position, b.porque, b.position); } }
      if (b._ve) so = 1; al = Math.max(al, b.alerta); so = Math.max(so, b.alerta > 0 ? 0 : b.sosp);
    }
    this.sospecha = so; if (this.alarma > 0) { this.alarma = al; if (al <= 0) this.foco = null; if (al <= 0 && !this.hundiendo) P.aviso.emitir('Perdieron tu rastro: la tripulación vuelve a la ronda'); } const si = this.alarma > 0 && !this.sin_radio && !P.terminada; if (si !== this._si) { this._si = si; Sonido.sirena(si); }
    const s = this.yo.vivo && !this.hundiendo ? this.cerca() : null; if (s !== this.en) { this.en = s; this.prog = 0; } if (s && j.accion_presionada) { const a = this.prog; this.prog += dt / (s.tipo === 'casco' ? 3 : 2.2); if (Math.floor(a * 6) !== Math.floor(this.prog * 6)) Sonido.reproducir('martillo', s.pos, -16, 1.6); if (this.prog >= 1) { this.prog = 0; this._hacer(s); } } else this.prog = Math.max(0, this.prog - dt * 1.5);
    for (const q of this.puntos) if (q.mecha > 0) { q.mecha -= dt; q._bip = (q._bip || 0) - dt; if (q._bip <= 0) { q._bip = clamp(q.mecha / 16, 0.12, 1); Sonido.reproducir('bip', q.carga.position, -8, 0.9); luces.flash(mas(q.carga.position, V(0, 0.3, 0.2)), { color: C(1, 0.05, 0.02), alcance: 4, energia: 3, dura: 0.12 }); } if (q.mecha <= 0) this._volar(q); }
    if (!this.hundiendo && !this.fin && !this.faltan() && this.hundimiento() > 0.995) { this.fin = 'gano'; this.hundiendo = 0.001; j.siempre_dios = true; P.aviso.emitir('¡El buque se va a pique!'); Sonido.reproducir('casco', j.position, 8, 0.45); }
    if (this.hundiendo && this.hundiendo < 9) { const h0 = this.hundiendo; this.hundiendo += dt; const u = clamp(this.hundiendo / 9, 0, 1); G.dano.extra = 0.16 * u; G.mar.nivel(3.4 * u * u); j.sacudir(0.12); if (Math.floor(h0 / 2) !== Math.floor(this.hundiendo / 2)) Sonido.reproducir('casco', mas(j.position, V(azar(-9, 9), -2, azar(-9, 9))), 5, azar(0.4, 0.7)); if (this.hundiendo >= 9) { j.siempre_dios = false; P._fin('saboteador'); } }
  }
  // ---- lo que lee la pantalla ----
  marcador() { const n = this.vivos(); return `Hundimiento ${Math.floor(this.hundimiento() * 100)} % · ${this.caidos} ${this.caidos === 1 ? 'baja' : 'bajas'} · ${n} a bordo`; }
  barra(tactil) { const s = this.en; if (!s) return null; const q = s.tipo === 'casco' ? 'poner la carga' : 'romper ' + (s.tipo === 'radio' ? 'la radio' : 'el tablero'); return this.prog > 0 ? [this.prog, s.tipo === 'casco' ? 'Poniendo la carga…' : 'Saboteando…'] : [-1, `Mantené ${tactil ? 'el botón E' : 'E'} para ${q}`]; }
  // para el minimapa: el lugar de la alarma y los que alguien está yendo a revisar
  marcas() { const l = []; if (this.alarma > 0 && this.foco) l.push({ p: this.foco.p, r: 9, t: G.t - this.foco.t, alarma: true }); for (const q of this.marineros()) { const b = q.nodo, p = !q.vivo ? null : b.alerta > 0 ? !(this.alarma > 0) && b.pista : b.inv && b.inv.p; if (p && l.length < 6 && !l.some((m) => dist(m.p, p) < 4)) l.push({ p, r: 3, t: 0, alarma: false }); } return l; }
  estado() { if (this.alarma > 0) { const s = Math.ceil(this.alarma); return ['alarma', this.sin_radio ? 'TE BUSCAN' : 'ALARMA', this.marineros().some((q) => q.vivo && q.nodo._ve) ? 'te están viendo' : `movete o escondete · ${s} s`]; } if (this.marineros().some((q) => q.vivo && q.nodo.avisa > 0)) return ['visto', 'VAN A AVISAR', 'bajalo ya']; if (this.sospecha > 0.3) return ['sospecha', 'SOSPECHAN', 'salí de su vista']; return ['sigilo', 'EN SIGILO', '']; }
  lista(p) { return this.puntos.map((s) => { const dy = s.pos.y - p.y, r = s.ic >= 0 ? G.dano.comp[s.ic] : null; return { id: s.id, nombre: s.nombre, hecho: s.hecho && !s.mecha, extra: s.tipo !== 'casco', dato: s.mecha > 0 ? `explota en ${Math.ceil(s.mecha)}` : s.rota ? `${Math.min(100, Math.floor(r.nivel / (LLENO * PIDE) * 100))} %${r.achique ? ' · achicando' : ''}` : s.hecho ? 'listo' : `${Math.round(dist(s.pos, p))} m${dy > 2 ? ' ▲' : dy < -2 ? ' ▼' : ''}` }; }); }
  final() { const b = this.caidos; return { titulo: this.fin === 'gano' ? 'Hundiste el buque' : 'Te encontraron', texto: `${this.puntos.filter((s) => s.hecho).length} de ${this.puntos.length} sabotajes · ${b} ${b === 1 ? 'marinero' : 'marineros'} fuera de combate · ${this.alarmas === 0 ? 'nunca sonó la alarma' : this.alarmas === 1 ? 'una alarma' : this.alarmas + ' alarmas'}` }; }
}
