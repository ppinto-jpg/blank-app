// El jugador: movimiento, cámara, escalas, barandas, nado, habilidades y muerte.
import { THREE, V, G, TAU, senal, luego, azar, clamp, lerp, suave, acercar, lerpAng, dist, distH, mas, menos, por, norm, punto, grados, frenteDe, ejes } from './base.js';
import { Juego } from './ajustes.js';
import * as Clases from './clases.js';
import * as Armas from './armas.js';
import { Arma } from './arma.js';
import { Soldado } from './soldado.js';
import { Aguante, esHoja, ESQUIVE, cortarAlPasar } from './hojas.js';
import { Sonido } from './sonido.js';
import { tecla, teclas, raton, pulsada } from './entrada.js';
const CAMINAR = 5.2, CORRER = 7.8, AGACHADO = 2.6, SALTO = 5.4, GRAV = 18, ALTURA = 1.75, OJOS = 1.62, CAIDAS = [0.6, 0.5, 0.8, 1, 1.2, 1.45].flatMap((t) => [0, 0.35, -0.35, 0.7, -0.7].map((o) => [t, o])).sort((a, b) => a[0] + Math.abs(a[1]) - b[0] - Math.abs(b[1]));
export class Jugador extends THREE.Group {
  constructor(camara) {
    super(); this.es = 'jugador'; this.cid = 0; this.partida = null; this.vel = V(); this.cuerpo = { pos: this.position, vel: this.vel, r: 0.34, alto: ALTURA, activo: true, dueno: this, mask: 9, cosPiso: Math.cos(grados(52)), pegar: 0.45, enPiso: false, enPared: false, nPared: V(), nPiso: V(0, 1, 0) }; G.mundo.cuerpos.push(this.cuerpo);
    this.cabeza = new THREE.Group(); this.cabeza.position.y = OJOS; this.cabeza.rotation.order = 'YXZ'; this.add(this.cabeza); this.camara = camara; camara.position.set(0, 0, 0); camara.rotation.set(0, 0, 0); camara.fov = 78; camara.near = 0.04; camara.far = 2400; camara.updateProjectionMatrix(); this.cabeza.add(camara);
    this.sensibilidad = 0.0024; this.mirar_y = 0; this.mirar_x = 0; this.entrada_mover = { x: 0, y: 0 }; this.tactil_saltar = this.tactil_agachar = this.tactil_correr = this.tactil_accion = false; this.agua = NaN; this.agachado = false; this.en_escala = null; this.paso_t = 0; this.vida = 100; this.rebote = { x: 0, y: 0 }; this.clase = 'asalto';
    this.adrenalina = 0; this.carrera = 0; this.habilidad_espera = 0; this.marcados = new Map(); this._sac = 0; this._aturdido = 0; this._empuje = V(); this._salto_pared = 0; this._rayos_t = 0; this._rayos_tick = 0; this._salto_antes = false; this._sin_control = 0; this.cegado = senal(); this.vivo = true; this.dolor = 0; this.accion_presionada = false; this._muerto_t = 0; this.matador = null; this.golpes = []; this._pasa = null; this._traba_t = 0; this._traba_p = V(1e9, 0, 0); this.destrabes = 0; this.dios = false; this.quieto = false;
    this.aguante = new Aguante(); this.esperas = {}; this.vista = { hoja: true, otras: false }; this.tercera = false; this.persona = null; this._cam = 1; this._lanza = null; this._gira = null; this._elev = 0; this._doble = false; this.sin_hoja = false; this.arma = new Arma(this); camara.add(this.arma);
    raton.con((x, y) => { const k = this.sensibilidad * Juego.sensibilidad * (this.arma.apuntando ? Juego.sens_mira : 1); this.mirar(x * k, y * k); }); pulsada.con((c) => { if (this.paseo) return; const hj = esHoja(this.arma.tipo); if (c === 'KeyT') this.cambiar_vista(); else if (c === 'KeyF') hj ? this.usar_poder(0) : this.usar_habilidad(); else if (hj && c === 'KeyX') this.usar_poder(1); else if (hj && c === 'KeyZ') this.usar_poder(2); else if (hj && c === 'KeyC') this.esquivar(); });
  }
  get enPiso() { return this.cuerpo.enPiso; }
  ojo() { return V().setFromMatrixPosition((this.tercera ? this.cabeza : this.camara).matrixWorld); }
  // en tercera persona se apunta a lo que marca la mira, pero el tiro sale del personaje
  frente() { const f = frenteDe(this.camara); if (!this.tercera) return f; const o = this.ojo(), c = V().setFromMatrixPosition(this.camara.matrixWorld), a = mas(c, por(f, dist(c, o) + 0.3)), b = mas(a, por(f, 120)), h = G.mundo.rayo(a, b, 3, [this.cuerpo]), t = h ? h.position : b; return dist(t, o) < 1.2 ? f : norm(menos(t, o)); }
  cambiar_vista() { const k = esHoja(this.arma.tipo) ? 'hoja' : 'otras'; this.vista[k] = !this.vista[k]; }
  _persona() { if (this.persona) return this.persona; const s = (this.persona = new Soldado({ color: this.partida.color_de(this.cid) })); this.add(s); s.aspecto(Clases.dato(this.clase).skin); s.variante(this.arma.tipo); return s; }
  // cámara al hombro: se acerca si hay una pared atrás
  proceso(dt) {
    const a = this.arma, hj = esHoja(a.tipo), d = a.dw(), ve = !this.paseo && this.partida && this.partida.p.has(this.cid) && (this.vivo ? this.vista[hj ? 'hoja' : 'otras'] && !(a.apuntando && (d.telescopica || d.visor)) : this.tercera); this.tercera = !!ve;
    if (ve) { const q = V(0.72, 0.16, hj ? 2.9 : 2.3); if (a.apuntando) q.set(0.55, 0.06, 1.25); this._cq = (this._cq || q.clone()).lerp(q, Math.min(1, dt * 9)); this.updateMatrixWorld(true); const o = V().setFromMatrixPosition(this.cabeza.matrixWorld), t = this.cabeza.localToWorld(this._cq.clone()), l = dist(o, t), h = G.mundo.rayo(o, mas(o, por(menos(t, o), (l + 0.25) / l)), 1), k = h ? clamp((dist(o, h.position) - 0.25) / l, 0.05, 1) : 1; this._cam = k < this._cam ? k : acercar(this._cam, k, dt * 2.5); this.camara.position.copy(this._cq).multiplyScalar(this._cam); }
    else { this.camara.position.set(0, 0, 0); this._cam = 1; }
    if (!ve) { if (this.persona) this.persona.visible = false; return; } const s = this._persona(); s.visible = this._cam > 0.28; if (!this.vivo) { if (!s.muerto) s.morir(); } else { if (s.variante_actual !== a.tipo) s.variante(a.tipo); s.velocidad = Math.hypot(this.vel.x, this.vel.z); s.agachado = this.agachado; s.inclinacion = this.mirar_x; s.en_el_aire = !this.enPiso && Math.abs(this.vel.y) > 1; s.guardia = a.bloqueando; s.sin_hoja = this.sin_hoja; } s.proceso(dt);
  }
  // ---- duelo ----
  gastar(n) { if (!this.aguante.gastar(n)) return; this.aturdir(1.2); Sonido.reproducir('sable_choque', this.pecho(), 4, 0.6); if (this.partida) this.partida.aviso.emitir('Te quebraron la guardia'); }
  elevar(s) { this._elev = s; this._ely = this.position.y; this.aturdir(s); }
  esquivar() { if (!this.vivo || this._lanza || this._aturdido > 0 || this.aguante.roto || this.aguante.v < 8 || !isNaN(this.agua)) return; this.aguante.gastar(ESQUIVE); const d = this._dir && this._dir.length() > 0.2 ? norm(this._dir) : por(frenteDe(this), -1); d.y = 0; this._lanza = { v: por(d, 15), t: 0.2 }; Sonido.reproducir('sable_golpe', this.pecho(), -10, 1.6); }
  usar_poder(i) {
    const P = this.partida, p = (Clases.PODERES[this.arma.tipo] || [])[i]; if (!p || !P || !this.vivo || this._aturdido > 0 || this.sin_hoja || (this.esperas[p.id] || 0) > 0) return; const f = this.frente(), o = this.ojo(); let d = f; if (p.id === 'embestida') { d = V(f.x, 0, f.z); d.normalize(); }
    if (p.id === 'rayos') { this._rayos_t = 1.6; this._rayos_tick = 0; } else if (P.poder(this.cid, p.id, p.id === 'onda' ? this.pecho() : p.id === 'lanzar' ? mas(o, V(0, -0.3, 0)) : o, d) === false) { P.aviso.emitir('No hay nadie en la mira'); return; }
    if (p.id === 'embestida') { this._lanza = { v: por(d, 21), t: 0.38, ya: new Set() }; if (this.enPiso) { this.vel.y = 4; this.position.y += 0.05; this.cuerpo.enPiso = false; } if (this.persona) this.persona.golpe_visual(1); } else if (this.persona && p.id !== 'lanzar') this.persona.golpe_visual(3); this.desproteger(); this.esperas[p.id] = p.espera; if (p.id === 'onda' || p.id === 'empuje') this.sacudir(0.25);
  }
  pecho() { return mas(this.position, V(0, this.agachado ? 0.8 : 1.3, 0)); }
  aturdir(s) { this._aturdido = Math.max(this._aturdido, s); this.sacudir(Math.min(1, s * 0.3)); }
  aturdido() { return this._aturdido > 0; }
  empujar(v) { this._empuje.add(v); }
  cegar(k) { if (k <= 0.02) return; this.cegado.emitir(k); Sonido.ensordecer(2 + 5 * k); Sonido.oido('pitido', -14 + 8 * k); }
  herido(cuanto, desde) { this.dolor = clamp(this.dolor + cuanto / 40, 0, 1); this.golpes.push([desde.clone(), G.t, cuanto]); if (this.golpes.length > 6) this.golpes.shift(); this.mirar_y += Math.sign(punto(menos(desde, this.position), ejes(this).x)) * 0.012; this.mirar_x += 0.008; }
  morir() { this._lanza = this._gira = null; this._elev = 0; this.vivo = false; this.cuerpo.activo = false; this._muerto_t = 0; const a = this.arma; a.visible = false; a.disparo_tactil = a.apuntar_tactil = false; a.preparando = ''; a._rafaga = 0; this.vel.set(0, 0, 0); }
  desproteger() { if (this.prot) { this.prot = false; this.dios = false; } }
  reaparecer(pos) {
    this.matador = null; if (G.dano && this.partida) pos = G.dano.punto_seguro(this.cid, pos); this.position.copy(pos); this.vel.set(0, 0, 0); this.vivo = true; this.cuerpo.activo = true; this._pasa = null; this.dios = this.prot = true; const s = (this._protN = (this._protN || 0) + 1); luego(2.5, () => { if (s === this._protN) this.desproteger(); });
    this.arma.visible = true; this.clase = Juego.clase; this.aguante.lleno(); this.esperas = {}; this.sin_hoja = false; this._lanza = this._gira = null; this._elev = 0; if (this.persona) { this.persona.liberar(); this.persona = null; } Juego.fijarVentajas(); this.arma.equipar(this.clase); if (G.dano) G.dano.anunciar_ventajas(); this.adrenalina = this.carrera = this.habilidad_espera = 0; this._aturdido = 0; this._empuje.set(0, 0, 0); this._rayos_t = 0; this.marcados.clear(); this.cabeza.rotation.z = 0; if (Math.abs(pos.x) > 5) this.mirar_y = Math.atan2(pos.x, 0); this.mirar_x = 0; this.dolor = 0;
  }
  reponer() { this.arma.reponer(); if (this.partida) this.partida.aviso.emitir('Munición repuesta'); }
  sacudir(k) { this._sac = Math.max(this._sac, k); this.dolor = Math.max(this.dolor, k * 0.3); }
  usar_habilidad() {
    const P = this.partida; if (!this.vivo || this.habilidad_espera > 0 || !P) return; const d = Clases.dato(this.clase); const c = d.hab, o = this.ojo(), f = this.frente();
    if (c === 'adrenalina') this.adrenalina = d.dura; else if (c === 'carrera') this.carrera = d.dura; else if (c === 'botiquin' || c === 'caja') { if (!this.enPiso) return; P.crear_paquete(c, mas(this.position, por(frenteDe(this), 0.8)), this.cid); }
    else if (c === 'marcar') { let n = 0; for (const e of P.enemigos_de(this.cid)) { const t = P.pecho_de(e), a = menos(t, o); if (a.length() > 90 || punto(f, norm(a)) < 0.5) continue; if (!G.mundo.rayo(o, t, 1)) { this.marcados.set(e, d.dura); n++; } } P.aviso.emitir(`${n} enemigo${n === 1 ? '' : 's'} marcado${n === 1 ? '' : 's'}`); }
    this.habilidad_espera = d.espera; Sonido.reproducir('recarga', this.position, -8, 0.6);
  }
  mirar(x, y) { if (!this.vivo) return; if (Juego.invertir) y = -y; this.mirar_y -= x; this.mirar_x = clamp(this.mirar_x - y, grados(-88), grados(88)); }
  // si queda calzado en el aire entre dos cosas, vuelve al lugar caminable más cercano
  _destrabar(dt) { if (!this.vivo || this.enPiso || this.en_escala || !isNaN(this.agua) || dist(this.position, this._traba_p) > 0.04) { this._traba_t = 0; this._traba_p.copy(this.position); return; } this._traba_t += dt; if (this._traba_t < 0.7) return; this._traba_t = 0; const q = G.nav.puntoCercano(this.position); if (q && dist(q, this.position) < 4) { this.position.copy(q).y += 0.1; this.vel.set(0, 0, 0); this.destrabes++; } }
  // saltar por encima de una baranda (la del borde de afuera no se puede)
  _pasar_baranda(dir) {
    let h = V(dir.x, 0, dir.z); if (h.length() < 0.2) { h = frenteDe(this); h.y = 0; } h.normalize(); const M = G.mundo, p = this.position; let r = null; for (const y of [0.35, 0.65, 0.92]) { const a = mas(p, V(0, y, 0)); r = M.rayo(a, mas(a, h), 8); if (r) break; } if (!r) return false;
    const n = V(-r.normal.x, 0, -r.normal.z); if (n.length() < 0.5) return false; n.normalize(); if (punto(n, h) < 0.35) return false; const b0 = r.position, t = M.rayo(V(b0.x + n.x * 0.06, p.y + 2.1, b0.z + n.z * 0.06), V(b0.x + n.x * 0.06, p.y + 0.1, b0.z + n.z * 0.06), 8); if (!t || t.position.y - p.y > 1.45) return false;
    const b = V(b0.x + n.x * 0.62, 0, b0.z + n.z * 0.62), py = t.position.y + 0.12; if (M.rayo(V(p.x, py + 0.35, p.z), V(b.x, py + 0.35, b.z), 9)) return false; const s = M.rayo(V(b.x, py + 0.3, b.z), V(b.x, 0.3, b.z), 1); if (!s || s.position.y < 1 || s.normal.y < 0.6) return false;
    b.y = Math.max(s.position.y + 0.04, p.y - 0.25); if (!M.capsulaLibre(mas(b, V(0, 0.06, 0)), 0.34, this.cuerpo.alto, 9, -0.03)) return false; this._pasa = { a: p.clone(), b, y: Math.max(py - 0.55, Math.max(p.y, b.y) + 0.15), t: 0, n }; this.vel.set(0, 0, 0); this.tactil_saltar = false; this._pisada(p, -6, 0.8); return true;
  }
  // ventana rota que hay enfrente: por dónde cruzarla y dónde se cae del otro lado
  _ventana(dir) {
    if (!G.dano) return null; const h = V(dir.x, 0, dir.z), p = this.position, M = G.mundo; if (h.length() < 0.2) { h.copy(frenteDe(this)); h.y = 0; } h.normalize();
    for (const [i, v] of G.dano.vidrios) {
      const f = v.roto && G.dano.formas['v' + i]; if (!f || Math.abs(f.c.x - p.x) > 2.5 || Math.abs(f.c.z - p.z) > 2.5) continue; const x = f.h.x < f.h.z, e = x ? 'x' : 'z', l = x ? 'z' : 'x', d = f.c[e] - p[e], s = Math.sign(d) || 1;
      const alfeizar = f.mn.y, dintel = f.mx.y; if (Math.abs(d) > 1.1 || h[e] * s < 0.5 || f.h[l] < 0.4 || dintel - alfeizar < 0.7 || alfeizar - p.y > 1.65 || dintel - p.y < 1.2 || p[l] < f.mn[l] - 0.15 || p[l] > f.mx[l] + 0.15) continue;
      const q = clamp(p[l], f.mn[l] + 0.38, f.mx[l] - 0.38), en = (t, y, o = 0) => { const r = V(0, y, 0); r[e] = f.c[e] + s * t; r[l] = q + o; return r; }, y = (alfeizar + dintel) / 2; if (M.rayo(V(p.x, y, p.z), en(-0.3, y), 1) || M.rayo(en(-0.3, y), en(0.4, y), 1)) continue; // marco, puerta o mueble en el medio
      let b = null; // primer lugar libre para caer: derecho, después más lejos (pasando un murete o una baranda) o a un costado de un mueble
      for (const [t, o] of CAIDAS) { const c = en(t, y, o); if (M.rayo(en(0.3, y), c, 1)) continue; const a = M.rayo(c, en(t, 0.3, o), 1); if (!a || a.position.y < 1 || a.normal.y < 0.6) continue; c.y = a.position.y + 0.04; if (M.capsulaLibre(mas(c, V(0, 0.06, 0)), 0.32, ALTURA * 0.62, 9, -0.03)) { b = c; break; } }
      if (!b) continue; const n = V(0, 0, 0); n[e] = s; return { b, n, y: alfeizar, dintel };
    }
    return null;
  }
  _pasar_ventana(dir) {
    const w = this._ventana(dir); if (!w) return false; const p = this.position; this._agachar(true); // agachado y con los ojos en el medio del hueco
    this._pasa = { a: p.clone(), b: w.b, n: w.n, t: 0, dura: 0.55, y: Math.min(w.y - 0.3, w.dintel - 1.35), agachado: true }; this.vel.set(0, 0, 0); this.tactil_saltar = false; this._pisada(p, -6, 0.8); return true;
  }
  fisica(dt) {
    const p = this.position, v = this.vel, k = this.cuerpo, P = this.partida;
    if (this._pasa) { const s = this._pasa; s.t += dt / (s.dura || 0.36); const u = clamp(s.t, 0, 1), w = suave(0, 1, u), y = lerp(s.a.y, s.b.y, u); p.set(lerp(s.a.x, s.b.x, w), y + (s.y - (s.a.y + s.b.y) * 0.5) * Math.sin(u * Math.PI), lerp(s.a.z, s.b.z, w)); if (s.agachado) { if (s.b.y < s.a.y - 0.6) p.y = u < 0.5 ? lerp(s.a.y, s.y, suave(0, 0.5, u)) : lerp(s.y, Math.max(s.b.y, s.y - 0.5), suave(0.5, 1, u)); this.cabeza.position.y = lerp(this.cabeza.position.y, OJOS - 0.55, Math.min(1, dt * 14)); } this.rotation.y = this.mirar_y; this.cabeza.rotation.x = this.mirar_x; v.set(0, 0, 0); this._salto_antes = true; if (u >= 1 || !this.vivo) { v.copy(s.n).multiplyScalar(3); this._pasa = null; } return; }
    this._destrabar(dt); this.en_escala = G.mundo.escalaEn(p, this.en_escala, this.enPiso);
    if (p.y < 0.4) { const q = G.nav.puntoCercano(V(p.x, Math.max(p.y, 1.4), p.z)); if (q) { p.copy(q).y += 0.15; v.set(0, 0, 0); } } // red de seguridad
    const yo = P && P.p.get(this.cid); if (yo) this.vida = yo.vida; this.adrenalina = Math.max(0, this.adrenalina - dt); this.carrera = Math.max(0, this.carrera - dt); this.habilidad_espera = Math.max(0, this.habilidad_espera - dt); for (const [c, t] of this.marcados) if (t - dt <= 0) this.marcados.delete(c); else this.marcados.set(c, t - dt);
    if (this._sac > 0) { this._sac = Math.max(0, this._sac - dt * 1.8); const q = Math.min(2, dt * 60); this.rebote.x += azar(-1, 1) * this._sac * 0.02 * q; this.rebote.y += azar(-1, 1) * this._sac * 0.02 * q; }
    this._aturdido = Math.max(0, this._aturdido - dt); this._salto_pared = Math.max(0, this._salto_pared - dt); if (this._aturdido > 0) { const q = 0.004 * Math.min(1, this._aturdido) * dt * 60; this.rebote.x += Math.sin(G.t * 2.3) * q; this.rebote.y += Math.sin(G.t * 1.7) * q; }
    if (this._rayos_t > 0 && this.vivo) { this._rayos_t -= dt; this._rayos_tick -= dt; if (this._rayos_tick <= 0) { this._rayos_tick = 0.2; const e = ejes(this.camara), o = this.ojo(); P.rayos(this.cid, mas(mas(o, por(e.y, -0.25)), mas(por(e.x, 0.2), por(e.z, -0.4))), por(e.z, -1)); } }
    if (!this.vivo) {
      this._muerto_t += dt; const c = this.cabeza; c.position.y = lerp(c.position.y, 0.35, Math.min(1, dt * 4)); c.rotation.z = lerp(c.rotation.z, 0.6, Math.min(1, dt * 3)); const m = this.matador;
      if (m && m.parent && this._muerto_t > 0.4) { const d = menos(mas(m.position, V(0, 1.3, 0)), this.ojo()), q = Math.min(1, dt * 3); this.mirar_y = lerpAng(this.mirar_y, Math.atan2(-d.x, -d.z), q); this.mirar_x = lerp(this.mirar_x, Math.atan2(d.y, Math.hypot(d.x, d.z)), q); this.rotation.y = this.mirar_y; c.rotation.x = this.mirar_x; c.rotation.z = lerp(c.rotation.z, 0, Math.min(1, dt * 2)); }
      if (!k.enPiso) v.y -= GRAV * dt; v.x = v.z = 0; G.mundo.mover(k, dt); return;
    }
    this.aguante.proceso(dt, this.arma.bloqueando && esHoja(this.arma.tipo)); for (const c in this.esperas) this.esperas[c] = Math.max(0, this.esperas[c] - dt);
    if (this._elev > 0) { this._elev -= dt; v.set(0, (this._ely + 1.1 - p.y) * 3, 0); k.enPiso = false; this.rotation.y = this.mirar_y; this.cabeza.rotation.x = this.mirar_x; G.mundo.mover(k, dt); return; }
    if (this._gira) { const g = this._gira; g.t -= dt; if (g.t <= 0 || !P.p.get(g.c)?.vivo) this._gira = null; else { const q = menos(P.pecho_de(g.c), p); this.mirar_y = lerpAng(this.mirar_y, Math.atan2(-q.x, -q.z), Math.min(1, dt * 9)); } }
    this.accion_presionada = tecla('KeyE') || this.tactil_accion; let mx = this.entrada_mover.x, my = this.entrada_mover.y; if (!mx && !my && !this.quieto) { mx = tecla('KeyD', 'ArrowRight') - tecla('KeyA', 'ArrowLeft'); my = tecla('KeyS', 'ArrowDown') - tecla('KeyW', 'ArrowUp'); } const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
    const ctrl = tecla('ControlLeft', 'ControlRight'), corre = ((tecla('ShiftLeft', 'ShiftRight') && !ctrl) || this.tactil_correr) && my < -0.5, qa = ctrl || (tecla('KeyC') && !esHoja(this.arma.tipo)) || this.tactil_agachar, a = this.arma, dc = Clases.dato(this.clase); this._agachar(qa);
    let vel = this.agachado ? AGACHADO * (Juego.tiene('pies') ? 1.5 : 1) : corre && !a.apuntando ? CORRER : CAMINAR; if (a.apuntando) vel *= a.dw().telescopica ? 0.5 : 0.75; vel *= dc.vel * (this.adrenalina > 0 ? 1.15 : 1) * (this.carrera > 0 ? 1.45 : 1); if (Juego.tiene('maratonista')) vel *= 1.09; if (this._aturdido > 0) vel *= 0.45;
    const nada = !isNaN(this.agua) && p.y + 0.9 < this.agua; if (nada) vel *= 0.55; if (a.bloqueando) vel *= a.dw().especial === 'escudo' ? 0.6 : esHoja(a.tipo) ? 0.65 : 1; this.corriendo = corre && this.enPiso && Math.hypot(v.x, v.z) > CAMINAR + 0.4;
    this.rotation.y = this.mirar_y + this.rebote.x; this.cabeza.rotation.x = this.mirar_x + this.rebote.y; const rq = Math.max(0, 1 - dt * 9); this.rebote.x *= rq; this.rebote.y *= rq;
    const c = Math.cos(this.rotation.y), s = Math.sin(this.rotation.y), dir = V(mx * c + my * s, 0, -mx * s + my * c), E = this.en_escala, alto = !!E && this.enPiso && p.y > E.arriba.y - 0.3; let frente = true;
    if (E && this.enPiso && !alto) { const ca = V(E.abajo.x - E.c.x, 0, E.abajo.z - E.c.z); if (ca.length() > 0.05) { ca.normalize(); const lat = Math.abs((p.x - E.c.x) * -ca.z + (p.z - E.c.z) * ca.x); frente = s * ca.x + c * ca.z > 0.6 && lat < 0.4; } } // al pie solo se trepa mirándola
    if (E && alto) { const q = V(E.abajo.x - p.x, 0, E.abajo.z - p.z); frente = q.length() < 0.15 || punto(q.normalize(), dir) > 0.5 * dir.length(); } // desde arriba solo baja el que va hacia la boca
    if (E && frente && Math.abs(my) > 0.3 && !(alto && (this.mirar_x > -0.6 ? my < 0 : my > 0))) {
      const sube = this.mirar_x > -0.6 ? my < 0 : my > 0; v.set(dir.x * 0.6, sube ? 3.2 : -3.2, dir.z * 0.6); if (alto && !sube) { const q = V(E.abajo.x - E.c.x, 0, E.abajo.z - E.c.z); if (q.length() > 0.05) q.normalize(); const y = E.arriba.y - 0.4, l = []; const u = [0.28, 0, -0.28, -0.5].find((u) => { const x = E.abajo.x + q.x * u, z = E.abajo.z + q.z * u; G.mundo.cerca(V(x - 0.3, y + 0.05, z - 0.3), V(x + 0.3, y + 1.6, z + 0.3), 1, l); return !l.length; }) ?? 0; p.set(E.abajo.x + q.x * u, y, E.abajo.z + q.z * u); v.set(0, -3.2, 0); } /* desde arriba se agarra de la boca, igual que al llegar se apoya en el piso */ if ((this._separa = Math.max(0, (this._separa || 0) - dt)) > 0) { const q = V(E.abajo.x - E.c.x, 0, E.abajo.z - E.c.z); if (q.length() > 0.05) { q.normalize().multiplyScalar(0.28).add(V(E.abajo.x - p.x, 0, E.abajo.z - p.z)); q.multiplyScalar(Math.min(8, 1.5 / Math.max(q.length(), 0.01))); v.x = q.x; v.z = q.z; } } if (sube && p.y > E.arriba.y - 0.05) { p.copy(E.arriba).y += 0.05; v.set(0, 0, 0); } k.enPiso = false; this.paso_t += dt * 5; const n0 = Math.floor((this.paso_t - dt * 5) / Math.PI); if (Math.floor(this.paso_t / Math.PI) !== n0) this._pisada(p, -12, 1.2); const y0 = p.y; G.mundo.mover(k, dt); if (sube && p.y - y0 < dt * 1.5) this._separa = 0.35; /* la cabeza pega abajo de algo: se separa del mamparo para seguir subiendo */ return;
    }
    this._dir = dir; let ac = this.enPiso ? 12 : 3; this._sin_control = Math.max(0, this._sin_control - dt); if (this._sin_control > 0) ac = 0.8; v.x = acercar(v.x, dir.x * vel, ac * vel * dt); v.z = acercar(v.z, dir.z * vel, ac * vel * dt); const salta = tecla('Space') || this.tactil_saltar, nuevo = salta && !this._salto_antes; if (this.enPiso) this._doble = false;
    if (nada) { const y = qa ? -2 : clamp((this.agua - 1.42 - p.y) * 1.8, -1.4, 1.4); v.y = lerp(v.y, y, Math.min(1, dt * 3)); if (nuevo) v.y = 3.4; k.enPiso = false; }
    else if (nuevo && this._aturdido <= 0 && (this._pasar_ventana(dir) || this._pasar_baranda(dir))) { this._salto_antes = salta; return; }
    else if (!this.enPiso) { v.y -= GRAV * dt; if (nuevo && (dc.pared || Juego.tiene('trepador')) && k.enPared && this._salto_pared <= 0) { const n = k.nPared; v.set(n.x * 6.5 + v.x * 0.4, SALTO * 1.05, n.z * 6.5 + v.z * 0.4); this._salto_pared = 0.35; this.tactil_saltar = false; this._pisada(p, -4, 0.8); } else if (nuevo && !this._doble && esHoja(a.tipo) && this._aturdido <= 0) { this._doble = true; v.y = SALTO * 1.15; this.tactil_saltar = false; Sonido.reproducir('empuje', p, -16, 1.8); } }
    else if (salta && this._aturdido <= 0) { v.y = SALTO; this.tactil_saltar = false; k.enPiso = false; }
    this._salto_antes = salta; if (this._empuje.lengthSq() > 0) { v.add(this._empuje); if (Math.hypot(this._empuje.x, this._empuje.z) > 3) this._sin_control = 0.45; this._empuje.set(0, 0, 0); if (v.y > 0.5) { p.y += 0.05; k.enPiso = false; } }
    if (this._lanza) { const L = this._lanza; L.t -= dt; v.x = L.v.x; v.z = L.v.z; if (L.ya) { v.y = Math.max(v.y, -1); cortarAlPasar(P, this.cid, this.pecho(), L.ya); } if (L.t <= 0) { this._lanza = null; v.x *= 0.3; v.z *= 0.3; } }
    const vy = v.y, aire = !this.enPiso; G.mundo.mover(k, dt); if (aire && this.enPiso && vy < -4) { this._pisada(p, Math.min(-3, -14 - vy), 0.75); this._caida = clamp(-vy / 14, 0, 1); }
    const h = Math.hypot(v.x, v.z); if (this.enPiso && h > 0.5) { const n = Math.floor(this.paso_t / Math.PI); this.paso_t += dt * h * 1.6; if (Math.floor(this.paso_t / Math.PI) !== n && this.carrera <= 0) this._pisada(p, this.agachado ? -14 : h > CAMINAR + 0.5 ? -6 : -10, 0.95); }
    this._caida = Math.max(0, (this._caida || 0) - dt * 4); const w = clamp(h / CAMINAR, 0, 1.4), bob = Math.sin(this.paso_t * 2) * 0.025 * w * (a.apuntando ? 0.25 : 1); this.cabeza.position.y = lerp(this.cabeza.position.y, (this.agachado ? OJOS - 0.55 : OJOS) + bob - this._caida * 0.12, Math.min(1, dt * 14)); a.balanceo.x = Math.cos(this.paso_t) * 0.012 * w; a.balanceo.y = Math.abs(Math.sin(this.paso_t)) * 0.01 * w;
    if (p.y < 0.5 && P) P.danar(this.cid, 1000, -1, p, false);
  }
  _agachar(q) { if (q === this.agachado) return; if (!q && !G.mundo.capsulaLibre(mas(this.position, V(0, 0.05, 0)), 0.3, ALTURA, 1)) return; this.agachado = q; this.cuerpo.alto = ALTURA * (q ? 0.62 : 1); }
  _pisada(p, vol, tono) { if (Juego.tiene('pies')) vol -= 16; if (G.dano) G.dano.paso(p, vol, tono); else Sonido.reproducir('paso', p, vol, tono); }
}
