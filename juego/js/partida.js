// Reglas del juego: modos, participantes, daño, bases, bomba, municiones, paquetes y poderes.
import { THREE, V, G, C, TAU, senal, luego, animar, salida, azar, azarI, clamp, lerp, dist, distH, mas, menos, por, norm, punto, frenteDe } from './base.js';
import { Juego, MODOS, EQUIPOS, DIFICULTAD } from './ajustes.js';
import * as Clases from './clases.js';
import * as Armas from './armas.js';
import { Sonido } from './sonido.js';
import { Bot } from './bot.js';
import { Caceria } from './caceria.js';
import { Granada } from './granada.js';
import { Proyectil } from './proyectil.js';
import { esHoja, usarPoder, verPoder, blanco } from './hojas.js';
import { luces, part, rayos, empujeVisual, Etiqueta } from './efectos.js';
import { pintarPieza, pm } from './soldado.js';
import { matArma, matBase, matBrillo } from './materiales.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Datos } from './carga.js';

const NOMBRES_BOT = ['Contramaestre', 'Timonel', 'Gaviero', 'Fogonero', 'Cocinero', 'Marconi', 'Calderero', 'Tercer oficial', 'Pañolero', 'Aceitero', 'Grumete', 'Electricista', 'Mecánico', 'Vigía', 'Práctico', 'Botero', 'Bodeguero', 'Soldador', 'Primer oficial', 'Engrasador'];
const CENTRO = V(-8, 11.83, 0);
export class Partida {
  constructor() {
    this.baja = senal(); this.aviso = senal(); this.impacto = senal(); this.modo = Juego.modo; this.jugador = null; this.p = new Map(); this._sig = 0; this.tiempo = 360; this.terminada = false; this.ganador = ''; this.marcador = { puente: 0, proa: 0 }; this.meta = 30;
    this.bases = []; this.sitios = []; this.bomba = {}; this.ronda = 0; this.rondas = { puente: 0, proa: 0 }; this.atacantes = 'proa'; this.cajas = []; this.red = null; this.espejo = false; this._puntos_t = 0; this.paquetes = new Map(); this._paquete_sig = 0; this._aura_t = 0; this.lista = false; this._devuelto = false; this._enfriando = new Map(); this.caza = null; Juego.en_caza = false; this.corte = { tipo: 'bajas', valor: 30 }; this.desempate = false;
  }
  empezar() { this.lista = true; if (!this.espejo) this._empezar(); }
  nombre_bot(i) { return NOMBRES_BOT[i % NOMBRES_BOT.length]; }
  _empezar() {
    if (this.modo === 'caceria') { if (!this.red) { Juego.en_caza = true; this.tiempo = 0; this.caza = new Caceria(this); return this.caza.empezar(); } Juego.modo = this.modo = 'todos'; } // la cacería es de a uno
    const eq = Juego.conEquipos() ? 'puente' : ''; this._agregar('jugador', Juego.nombre, eq, this.jugador); this.jugador.cid = 0; this.p.get(0).clase = Juego.clase; const n = Juego.bots;
    for (let i = 0; i < n; i++) { const e = Juego.conEquipos() ? (i < Math.floor(n / 2) ? 'puente' : 'proa') : ''; this.sumarBot(NOMBRES_BOT[i % NOMBRES_BOT.length], e, Clases.paraBot(i + azarI(3))); }
    const m = this.modo, k = (this.corte = Juego.corte(m)); this.meta = k.tipo === 'tiempo' ? Infinity : k.valor; this.tiempo = k.tipo === 'tiempo' ? k.valor * 60 : 0; if (m === 'conquista') this._armar_bases(); else if (m === 'bomba') { this._armar_sitios(); this._ronda_bomba(true); return; }
    this._armar_cajas(); for (const c of this.p.keys()) this._reaparecer(c); this.aviso.emitir(MODOS[m].nombre + (eq === '' ? '' : ' · jugás en el equipo Puente'));
  }
  sumarBot(nombre, equipo, clase) { const b = new Bot(this, { dif: DIFICULTAD[Juego.dificultad], equipo, nombre, clase }); b.cid = this._agregar('bot', nombre, equipo, b); this.p.get(b.cid).clase = clase; return b; }
  _agregar(tipo, nombre, equipo, nodo) { const c = this._sig++; this.p.set(c, { id: c, nombre, equipo, nodo, vivo: false, vida: 100, bajas: 0, muertes: 0, puntos: 0, reaparece: 0, ultimo_dano: 0, tipo, clase: 'asalto', vida_max: 100, blindaje: 0, disparo: -100, ventajas: [] }); return c; }
  clase_de(c) { return this.p.has(c) ? this.p.get(c).clase || 'asalto' : 'asalto'; }
  elegir_clase(c, k) { if (this.p.has(c) ) this.p.get(c).clase = Clases.normal(k); }
  color_de(c) { const q = this.p.get(c); if (!q) return C(0.8, 0.8, 0.8); if (q.equipo !== '') return EQUIPOS[q.equipo].color; const h = (c * 0.137) % 1, s = 0.6, v = 0.85, f = (n) => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return C(f(5), f(3), f(1)); }
  es_enemigo(a, b) { if (a === b || !this.p.has(a) || !this.p.has(b)) return false; const e = this.p.get(a).equipo; return e === '' || e !== this.p.get(b).equipo; }
  enemigos_de(c) { const r = []; for (const [k, q] of this.p) if (q.vivo && !q.nodo.dios && this.es_enemigo(c, k)) r.push(k); return r; }
  pecho_de(c) { const n = this.p.get(c).nodo; return n.pecho ? n.pecho() : mas(n.position, V(0, 1.3, 0)); }
  velocidad_de(c) { const q = this.p.get(c); return q && q.nodo.vel ? Math.hypot(q.nodo.vel.x, q.nodo.vel.z) : 0; }
  danar(vi, cuanto, at, donde, cabeza, tipo = '') {
    const v = this.p.get(vi);
    if (this.espejo) { if (at === this.jugador.cid && v && v.vivo) { this.red.pedir_dano(vi, cuanto, cabeza); this.impacto.emitir(cabeza, false); } return; }
    if (this.terminada || !v || !v.vivo || v.nodo.dios) return; const a = at !== -1 ? this.p.get(at) : null; if (a && !this.es_enemigo(at, vi)) return;
    if (a && !this._devuelto && tipo !== 'poder' && this._parar(vi, cuanto, at, donde, tipo)) return;
    if (a && !this._devuelto && this._especial_de(vi) !== 'sable') {
      const desde = this.pecho_de(at), f = this.factor_bloqueo(vi, desde);
      if (f < 1) { cuanto *= f; Sonido.reproducir('escudo', donde, -4, azar(0.9, 1.2)); }
    }
    if (this.caza) cuanto = this.caza.sorpresa(vi, cuanto, at); if (v.blindaje > 0 && !cabeza) { const q = Math.min(v.blindaje, cuanto * 0.6); v.blindaje -= q; cuanto -= q; }
    v.vida -= cuanto; v.ultimo_dano = G.t; const n = v.nodo; if (n.es === 'bot' && at !== -1 && a) n.alertar(at, this.pecho_de(at)); if (n.es === 'jugador' && a) n.herido(cuanto, this.pecho_de(at));
    const mato = v.vida <= 0; if (at === this.jugador.cid) this.impacto.emitir(cabeza, mato); if (v.tipo === 'remoto' && this.red && a) this.red.avisar_dano(vi, cuanto, this.pecho_de(at)); if (mato) this._matar(vi, at, cabeza);
  }
  // guardia con la hoja: no pasa nada de frente, pero cada golpe gasta aguante. Devuelve true si paró.
  _parar(vi, cuanto, at, donde, tipo) {
    if (tipo === 'explosion' || !this.bloqueo_sable(vi, this.pecho_de(at))) return false; const v = this.p.get(vi), n = v.nodo, g = n.aguante, justa = g.justa, cerca = Armas.esMano(this._arma_de(at)) && dist(this.pecho_de(at), this.pecho_de(vi)) < 4.2;
    this._mostrar(vi, 'choque', donde, V(+justa, 0, 0)); if (n.es === 'bot') n.alertar(at, this.pecho_de(at));
    const gasto = tipo === 'rayo' ? 5 : cerca ? 20 : Math.min(45, cuanto * 0.24); if (!justa || tipo === 'rayo') this.gastar(vi, gasto); if (justa && cerca) { this.aturdir(at, 1.1); this.gastar(at, 25); if (n.es === 'jugador') this.aviso.emitir('¡Parada justa!'); else if (n.es === 'remoto' && this.red) this.red.avisar_efecto(vi, 'justa', 0, V()); }
    if (!cerca && tipo !== 'rayo') luego(0, () => this._rebotar(vi, cuanto * (justa ? 1.3 : 0.9), donde)); return true;
  }
  // Hacia dónde manda un tiro el que lo frena con la hoja: siempre hacia donde está mirando, no hacia el que tiró.
  // Los bots miran a su enemigo, y a veces les sale torcido. Devuelve [punto de salida, dirección].
  mirada_de(c) {
    const n = this.p.get(c).nodo; if (n.es === 'jugador') return [n.ojo(), n.frente()]; if (n.es === 'remoto') return [mas(n.position, V(0, n.agachado ? 1.05 : 1.6, 0)), n.apunte()];
    const o = this.pecho_de(c), e = n._ve && this.p.get(n.enemigo), f = e && e.vivo ? norm(menos(this.pecho_de(n.enemigo), o)) : frenteDe(n); return [o, Math.random() < 0.45 ? f : norm(mas(f, V(azar(-0.2, 0.2), azar(-0.05, 0.2), azar(-0.2, 0.2))))];
  }
  _rebotar(vi, cuanto, donde) {
    const v = this.p.get(vi); if (!v || !v.vivo) return; const [o, f] = this.mirada_de(vi), lejos = mas(o, por(f, 200)), ex = [v.nodo.cuerpo]; let h; for (let i = 0; i < 12; i++) { h = G.mundo.rayo(o, lejos, 3, ex); if (!h || !h.ent || this.es_enemigo(vi, h.ent.cid)) break; ex.push(h.cuerpo); } // a los compañeros no los toca
    const fin = h ? h.position : lejos; this._mostrar(vi, 'rebote', donde, fin); if (!h) return;
    if (h.ent) { const c = h.ent.cid; if (G.dano) G.dano.sangre(fin, f, false, 40); this._devolver(c, Math.min(cuanto, 90), vi, fin); } else if (G.dano) G.dano.golpe_bot(h, Math.min(cuanto, 90), f);
  }
  gastar(c, n) { const q = this.p.get(c); if (!q || !esHoja(this._arma_de(c))) return; if (q.nodo.es === 'remoto') { if (this.red) this.red.avisar_efecto(c, 'gasto', n, V()); } else q.nodo.gastar(n); }
  elevar(c, s) { const q = this.p.get(c); if (!q) return; if (q.nodo.es === 'remoto') { if (this.red) this.red.avisar_efecto(c, 'elevar', s, V()); } else q.nodo.elevar(s); }
  _arma_de(c) { const n = this.p.get(c).nodo; return n.es === 'jugador' ? n.arma.tipo : n.arma || 'fusil'; }
  _mostrar(c, id, o, d) { if (this.red) this.red.enviar_poder(c, id, o, d); verPoder(this, c, id, o, d); }
  poder(c, id, o, d) { if (this.espejo) { if (id === 'empuje') this.empuje(c, o, d); else if (id === 'ahogo' && blanco(this, c, o, d) === -1) return false; else { this.red.pedir_poder(id, o, d); if (id !== 'ahogo') verPoder(this, c, id, o, d); } return true; } return usarPoder(this, c, id, o, d); }
  _matar(vi, at, cabeza) {
    const v = this.p.get(vi); v.vivo = false; v.vida = 0; v.muertes++; v.reaparece = this.modo !== 'bomba' && !this.caza ? 4 : 1e9; const n = v.nodo; n.morir(); if (n.es === 'remoto' && this.red) this.red.avisar_muerte(vi);
    let na = 'el mar', ca = C(0.7, 0.8, 0.9); const a = at !== -1 ? this.p.get(at) : null; if (a) { a.bajas++; a.puntos += 100 + (cabeza ? 25 : 0); na = a.nombre; ca = this.color_de(at); if (a.equipo !== '' && this.modo === 'equipos') this.marcador[a.equipo]++; }
    const cv = this.color_de(vi); this.baja.emitir(na, v.nombre, cabeza, ca, cv, at, vi); if (this.red) this.red.enviar_baja(na, v.nombre, cabeza, ca, cv, at, vi);
    if (n.es === 'bot' && this.bomba.cargador === vi) { this.bomba.cargador = -1; this.bomba.suelta = n.position.clone(); } if (this.caza) this.caza.murio(vi); this._revisar_fin();
  }
  ruido_disparo(c, pos, fuerza = 1) {
    if (this.caza) { const q = this.p.get(c); if (fuerza > 0) q.disparo = G.t; return this.caza.ruido(c, pos, fuerza > 0 ? (Juego.tiene('sombra') && c === 0 ? 30 : 45) : Juego.tiene('sombra') ? 4 : 7); }
    let oye = 40; const q = this.p.get(c); if (q) { q.disparo = G.t; if ((q.ventajas || []).includes('sombra')) { q.disparo = -100; oye = 14; } } // con sombra no sale en el minimapa y lo oyen de más cerca
    for (const [k, o] of this.p) if (o.nodo.es === 'bot' && o.vivo && this.es_enemigo(k, c) && dist(o.nodo.position, pos) < oye && o.nodo.enemigo === -1) o.nodo.alertar(c, pos);
  }
  _punto_nav(z = {}) { for (let i = 0; i < 60; i++) { const q = G.nav.puntoAzar(); if (q.y < 11 && !z.bajo) continue; if (z.x0 !== undefined && (q.x < z.x0 || q.x > z.x1)) continue; if (z.cerca && dist(q, z.cerca) > (z.radio ?? 10)) continue; if (q.y > (z.spawn ? 18.6 : 26)) continue; if (!this._conectado(q)) continue; return q; } if (z.cerca) { const q = G.nav.puntoCercano(mas(z.cerca, V(azar(-2, 2), 0, azar(-2, 2)))); if (q) return q; } for (let i = 0; i < 60; i++) { const q = G.nav.puntoAzar(); if (q.y > 11 && this._conectado(q)) return q; } return CENTRO.clone(); }
  _conectado(q) { return G.nav.conectado(q, CENTRO); }
  _lado(eq) { if (this.modo === 'bomba') return eq === this.atacantes ? { x0: 22, x1: 55 } : { x0: -45, x1: -10 }; return eq === 'puente' ? { x0: -75, x1: -25 } : { x0: 20, x1: 66 }; }
  punto_aparicion(c) {
    if (this.caza) return this.caza.donde_aparece(c); const eq = this.p.get(c).equipo; if (this.modo === 'conquista') { const m = this.bases.filter((b) => b.dueno === eq); if (m.length) return this._punto_nav({ cerca: m[azarI(m.length)].pos, radio: 9 }); }
    if (eq !== '') return this._punto_nav({ ...this._lado(eq), spawn: true }); let mejor = CENTRO.clone(), md = -1; for (let i = 0; i < 10; i++) { const q = this._punto_nav({ spawn: true }); let d = 1e9; for (const k of this.enemigos_de(c)) d = Math.min(d, dist(q, this.pecho_de(k))); if (d > md) { md = d; mejor = q; } } return mejor;
  }
  _reaparecer(c) {
    const v = this.p.get(c), d = Clases.dato(v.clase || 'asalto'); v.vivo = true; v.vida_max = v.vida = d.vida; v.blindaje = d.blindaje; const q = this.punto_aparicion(c), pos = mas(q, V(0, 0.1, 0));
    if (this.red) this.red.enviar_clase(c, v.clase); v.nodo.reaparecer(pos); if (this.caza) this.caza.vestir(c); if (v.nodo.es === 'remoto' && this.red) this.red.avisar_reaparicion(c, pos);
  }
  objetivo_de(b) {
    if (this.caza) return this.caza.destino(b); const m = this.modo;
    if (m === 'conquista') { let mejor = null, md = 1e9; for (const s of this.bases) { if (s.dueno === b.equipo && s.quien !== 'disputa') continue; const d = dist(b.position, s.pos) + Math.random() * 25; if (d < md) { md = d; mejor = s.pos; } } if (mejor) return this._punto_nav({ cerca: mejor, radio: 4 }); }
    else if (m === 'bomba') { const B = this.bomba; if (B.activa) { if (b.equipo === this.atacantes) return B.plantada ? this._punto_nav({ cerca: B.pos, radio: 6, bajo: true }) : this.sitios[B.sitio_ataque].pos.clone(); return B.plantada ? B.pos.clone() : this._punto_nav({ cerca: this.sitios[b.cid % this.sitios.length].pos, radio: 7, bajo: true }); } }
    else if (m === 'equipos') { const r = Math.random(); if (r < 0.35) return this._punto_nav({ x0: -35, x1: 25 }); if (r < 0.6) return this._punto_nav(this._lado(b.equipo === 'puente' ? 'proa' : 'puente')); const t = this._tiro_reciente(b); if (t) return this._punto_nav({ cerca: t, radio: 8 }); }
    else if (m === 'todos') { const t = this._tiro_reciente(b); if (t && Math.random() < 0.7) return this._punto_nav({ cerca: t, radio: 8 }); }
    return this._punto_nav();
  }
  _tiro_reciente(b) { let mejor = null, md = 1e9; for (const [c, q] of this.p) { if (!q.vivo || !this.es_enemigo(b.cid, c) || G.t - q.disparo > 10) continue; const d = dist(b.position, this.pecho_de(c)); if (d < md) { md = d; mejor = this.pecho_de(c); } } return mejor; }
  // ---- paso ----
  proceso(dt) {
    for (const s of this.bases) if (s.tela) s.tela.rotation.y = Math.sin(G.t * 1.3 + s.pos.x) * 0.25;
    if (!this.lista || this.terminada || this.espejo) return;
    if (this.modo !== 'bomba') { if (this.corte.tipo === 'tiempo' && !this.caza) { this.tiempo = Math.max(0, this.tiempo - dt); if (this.tiempo <= 0 && this._terminar_por_tiempo()) return; } else { this.tiempo += dt; if (this.corte.tipo === 'puntos' && !this.caza) this._revisar_fin(); } }
    for (const [c, v] of this.p) if (!v.vivo && v.reaparece < 1e8) { v.reaparece -= dt; if (v.reaparece <= 0) this._reaparecer(c); }
    if (this.modo === 'conquista') this._paso_bases(dt); else if (this.modo === 'bomba') this._paso_bomba(dt); else if (this.caza) this.caza.paso(dt); this._paso_cajas(dt); this._paso_salud(dt); this._paso_paquetes(dt);
  }
  // lo que cuenta para ganar, según el corte elegido: bajas o puntos (en conquista, los de las bases)
  _cuenta(q) { return this.corte.tipo === 'puntos' ? q.puntos : q.bajas; }
  _del_equipo(e) { if (this.modo !== 'equipos' || this.corte.tipo !== 'puntos') return this.marcador[e]; let n = 0; for (const q of this.p.values()) if (q.equipo === e) n += q.puntos; return n; }
  // [quién, cuánto] de mayor a menor
  _orden() { return (this.modo === 'todos' ? [...this.p.values()].map((q) => [q.nombre, this._cuenta(q), q.id]) : ['puente', 'proa'].map((e) => [e, this._del_equipo(e)])).sort((a, b) => b[1] - a[1]); }
  _revisar_fin() { if (this.caza) return; if (this.modo === 'bomba') return this._revisar_ronda(); const l = this._orden()[0]; if (l && l[1] >= this.meta) this._fin(l[0], l[2]); }
  // devuelve true si terminó; con empate se sigue hasta que alguien se adelante
  _terminar_por_tiempo() { const [a, b] = this._orden(); if (a && (!b || a[1] > b[1])) { this._fin(a[0], a[2]); return true; } if (!this.desempate) { this.desempate = true; this.aviso.emitir(`Empate: define ${this.modo === 'conquista' ? 'el próximo punto' : 'la próxima baja'}`); } return false; }
  _fin(q, id = -1) { if (this.terminada) return; this.terminada = true; this.ganador = EQUIPOS[q] ? EQUIPOS[q].nombre : q; const yo = this.p.get(this.jugador.cid), mio = yo ? yo.equipo : '', gane = mio !== '' ? q === mio : !!yo && (id === -1 ? q === yo.nombre : id === yo.id); this.gane = gane; if (this.red) this.red.avisar_fin(this.ganador); this.aviso.emitir(this.caza ? this.caza.final().titulo : (gane ? '¡Ganaste! ' : 'Perdiste. ') + 'Gana ' + this.ganador); }
  tabla() { return [...this.p.values()].sort((a, b) => b.puntos - a.puntos || b.bajas - a.bajas); }
  texto_marcador() {
    if (this.espejo) { const t = this.red ? this.red.marcador_txt : '', yo = this.p.get(this.jugador.cid); return yo ? t.replace(/^Vos [\d.]+/, `Vos ${(/puntos$/.test(t) ? yo.puntos : yo.bajas).toLocaleString('es-AR')}`) : t; } // el texto viene con las cuentas del anfitrión const m = this.marcador;
    if (this.caza) return this.caza.marcador(); const N = (n) => n.toLocaleString('es-AR'), a = this.corte.tipo === 'tiempo' ? '' : N(this.meta), pt = this.corte.tipo === 'puntos' ? ' puntos' : '';
    if (this.modo === 'todos') { if (!this.p.size) return ''; const l = this._orden()[0], yo = this.p.get(this.jugador.cid); return `Vos ${yo ? N(this._cuenta(yo)) : 0} · Líder ${l[0]} ${N(l[1])}${a && ' / ' + a}${pt}`; }
    if (this.modo === 'bomba') return `Ronda ${this.ronda} · Puente ${this.rondas.puente} · Proa ${this.rondas.proa}  (a ${this.meta})`; return `Puente ${N(this._del_equipo('puente'))} · Proa ${N(this._del_equipo('proa'))}${a && `  (a ${a}${pt})`}`;
  }
  texto_tiempo() { if (this.espejo) return this.red ? this.red.tiempo_txt : ''; if (this.desempate) return 'DESEMPATE'; const t = this.modo !== 'bomba' ? this.tiempo : this.bomba.tiempo || 0; return Math.floor(t / 60) + ':' + String(Math.floor(t) % 60).padStart(2, '0'); }
  // ---- conquista ----
  _armar_bases() { for (const b of Datos.colisiones.bases || []) { const pos = G.nav.puntoCercano(V(...b.p)), dueno = pos.x < -30 ? 'puente' : pos.x > 40 ? 'proa' : '', n = this._bandera(pos, b.id); this.bases.push({ id: b.id, nombre: b.name, pos, dueno, prog: dueno !== '' ? 1 : 0, quien: '', ...n }); } }
  _bandera(pos, letra) {
    const n = new THREE.Group(); n.position.copy(pos); G.escena.add(n); const metal = pm(C(0.7, 0.7, 0.7), 0.7, 0.4), ma = new THREE.Mesh(mergeGeometries([pintarPieza(new THREE.CylinderGeometry(0.03, 0.03, 3, 14), metal, V(0, 1.5, 0)), pintarPieza(new THREE.SphereGeometry(0.05, 14, 10), pm(C(0.8, 0.65, 0.25), 0.9, 0.3), V(0, 3.02, 0)), pintarPieza(new THREE.CylinderGeometry(0.16, 0.22, 0.08, 20), metal, V(0, 0.04, 0))]), matArma()); ma.castShadow = true;
    const g = new THREE.PlaneGeometry(0.9, 0.55, 18, 6); g.translate(0.45, 0, 0); const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i); q.setZ(i, Math.sin(x * 7) * 0.05 * x); } g.computeVertexNormals(); const tela = new THREE.Mesh(g, matBase({ color: 0xd8d8d8, roughness: 0.9, side: THREE.DoubleSide })); tela.position.set(0.02, 2.65, 0); tela.castShadow = true;
    const aro = new THREE.Mesh(new THREE.RingGeometry(5.8, 6, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicNodeMaterial({ transparent: true, opacity: 0.5, depthWrite: false })); aro.position.y = 0.05; const l = new Etiqueta(letra, { tam: 96, borde: 18, encima: true }); l.position.y = 3.4; n.add(ma, tela, aro, l); return { nodo: n, tela, aro, letra: l };
  }
  pintar_base(b) { const c = b.dueno ? EQUIPOS[b.dueno].color : C(0.85, 0.85, 0.85); b.tela.material.color.copy(c); b.aro.material.color.copy(c); b.letra.poner(b.id, '#' + c.getHexString()); }
  _paso_bases(dt) {
    for (const b of this.bases) {
      const n = { puente: 0, proa: 0 }; for (const [c, q] of this.p) { if (!q.vivo) continue; const pos = this.pecho_de(c); if (distH(pos, b.pos) < 6 && Math.abs(pos.y - b.pos.y) < 3) n[q.equipo]++; }
      const at = n.puente > n.proa ? 'puente' : n.proa > n.puente ? 'proa' : ''; b.quien = n.puente > 0 && n.proa > 0 ? 'disputa' : at;
      if (at !== '' && at !== b.dueno) { b.prog -= dt / 6 * Math.min(3, Math.abs(n.puente - n.proa)); if (b.prog <= 0) { b.prog = 0; b.dueno = b.dueno === '' ? at : ''; if (b.dueno !== '') this.aviso.emitir(`🚩 ${EQUIPOS[at].nombre} tomó la base ${b.id} (${b.nombre})`); } } else if (at !== '' && at === b.dueno) b.prog = Math.min(1, b.prog + dt / 6);
      this.pintar_base(b);
    }
    this._puntos_t += dt; if (this._puntos_t >= 4) { this._puntos_t = 0; for (const b of this.bases) if (b.dueno !== '') this.marcador[b.dueno]++; for (const e in this.marcador) if (this.marcador[e] >= this.meta) this._fin(e); }
  }
  // ---- bomba ----
  _armar_sitios() {
    for (const [id, nombre, q0] of [['A', 'Sala de máquinas', V(-57, 6.7, 0)], ['B', 'Bodega 2', V(5, 1.5, 0)]]) {
      let pos = G.nav.puntoCercano(q0); if (!this._conectado(pos)) { let md = 1e9, m = pos; for (let i = 0; i < 400; i++) { const q = G.nav.puntoAzar(); if (Math.abs(q.y - pos.y) > 1.5) continue; const d = dist(q, q0); if (d < md && this._conectado(q)) { md = d; m = q; } } pos = m; }
      const n = new THREE.Group(); n.position.copy(pos); G.escena.add(n); const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.04, 40), matBase({ color: C(0.5, 0.1, 0.08), roughness: 0.7 })); pad.position.y = 0.03; pad.receiveShadow = true; const l = new Etiqueta(id, { tam: 110, borde: 20, encima: true, color: '#ff8066' }); l.position.y = 2.4; n.add(pad, l); this.sitios.push({ id, nombre, pos, nodo: n });
    }
  }
  _ronda_bomba(primera) {
    if (!primera) this.atacantes = this.atacantes === 'proa' ? 'puente' : 'proa'; this.ronda++; this.bomba = { activa: true, plantada: false, pos: V(), mecha: 40, tiempo: 150, sitio_ataque: azarI(2), prog: 0, desact: 0, fin: false, nodo: null };
    for (const [c, q] of this.p) { q.reaparece = 1e9; this._reaparecer(c); } this.aviso.emitir(`💣 Ronda ${this.ronda}: ${this.p.get(this.jugador.cid).equipo === this.atacantes ? 'atacás. Plantá la carga en A o B (mantené E).' : 'defendés A y B.'}`);
  }
  _paso_bomba(dt) {
    const B = this.bomba; if (!B.activa) return; B.tiempo = Math.max(0, B.tiempo - dt); const otro = this.atacantes === 'proa' ? 'puente' : 'proa';
    if (!B.plantada) {
      if (B.tiempo <= 0) return this._fin_ronda(otro, 'se acabó el tiempo');
      for (const [c, v] of this.p) { if (!v.vivo || v.equipo !== this.atacantes) continue; const en = this._sitio_en(this.pecho_de(c)), n = v.nodo, bot = n.es === 'bot', q = bot ? en !== -1 && !n._ve : !!n.accion_presionada; if (en !== -1 && q) { if (bot) n.accion = 'plantar'; B.prog += dt / 4; B.quien = c; if (B.prog >= 1) this._plantar(en, c); return; } if (bot) n.accion = ''; }
      B.prog = Math.max(0, B.prog - dt);
    } else {
      B.mecha -= dt; B._bip = (B._bip || 0) - dt; if (B._bip <= 0) { B._bip = clamp(B.mecha / 30, 0.12, 1); Sonido.reproducir('bip', B.pos, -4, 0.9); if (B.nodo) luces.flash(mas(B.pos, V(0, 0.4, 0)), { color: C(1, 0.05, 0.02), alcance: 4, energia: 3, dura: 0.12 }); } if (B.mecha <= 0) return this._explotar();
      for (const [c, v] of this.p) { if (!v.vivo || v.equipo === this.atacantes || dist(this.pecho_de(c), mas(B.pos, V(0, 1, 0))) > 2.2) continue; const n = v.nodo, bot = n.es === 'bot', q = bot ? !n._ve : !!n.accion_presionada; if (q) { if (bot) n.accion = 'desactivar'; B.quien = c; B.desact += dt / 6; if (B.desact >= 1) { this.aviso.emitir('✅ Carga desactivada'); this._fin_ronda(otro, 'desactivaron la carga'); } return; } if (bot) n.accion = ''; }
      B.desact = Math.max(0, B.desact - dt * 0.5);
    }
  }
  _sitio_en(p) { return this.sitios.findIndex((s) => distH(p, s.pos) < 2.2 && Math.abs(p.y - s.pos.y) < 2.2); }
  _plantar(i, c) {
    const B = this.bomba; B.plantada = true; B.pos = this.sitios[i].pos.clone(); B.sitio_ataque = i; for (const q of this.p.values()) if (q.nodo.es === 'bot') { q.nodo.accion = ''; q.nodo._objetivo_t = 0; }
    B.nodo = this.nodo_bomba(B.pos); Sonido.reproducir('recarga', B.pos, -2, 0.7); this.aviso.emitir(`💣 ${this.p.get(c).nombre} plantó la carga en ${this.sitios[i].id} · 40 s`);
  }
  nodo_bomba(pos) { const l = [pintarPieza(new THREE.BoxGeometry(0.35, 0.16, 0.25), pm(C(0.25, 0.22, 0.15), 0.1, 0.8))]; for (let i = 0; i < 4; i++) l.push(pintarPieza(new THREE.CylinderGeometry(0.025, 0.025, 0.33, 12), pm(C(0.6, 0.15, 0.1), 0, 0.6), V(0, 0.09, -0.08 + i * 0.053), V(0, 0, Math.PI / 2))); l.push(pintarPieza(new THREE.BoxGeometry(0.12, 0.03, 0.08), pm(C(0.05, 0.05, 0.05), 0.2, 0.4), V(0, 0.13, 0))); l.push(pintarPieza(new THREE.BoxGeometry(0.08, 0.005, 0.03), pm(C(1, 0.05, 0.02), 0, 0.4, 5), V(0, 0.147, 0))); const n = new THREE.Mesh(mergeGeometries(l), matArma()); n.castShadow = true; n.position.copy(pos).add(V(0, 0.08, 0)); G.escena.add(n); return n; }
  _explotar() { const pos = this.bomba.pos; for (const [c, q] of this.p) if (q.vivo && dist(this.pecho_de(c), pos) < 14) this.danar(c, 300, -1, pos, false); this.efecto_bomba(pos); if (this.red) this.red.enviar_poder(-1, 'bomba', pos, V(0, 1, 0)); this._fin_ronda(this.atacantes, 'explotó la carga'); }
  efecto_bomba(pos) { import('./efectos.js').then((m) => m.explosion(mas(pos, V(0, 0.6, 0)), 'tambor')); luces.flash(mas(pos, V(0, 1.5, 0)), { color: C(1, 0.6, 0.3), alcance: 25, energia: 12, dura: 1.2 }); Sonido.reproducir('fusil_disparo', pos, 10, 0.35); }
  _revisar_ronda() { const B = this.bomba; if (!B.activa) return; const n = { puente: 0, proa: 0 }; for (const q of this.p.values()) if (q.vivo) n[q.equipo]++; const d = this.atacantes === 'proa' ? 'puente' : 'proa'; if (n[this.atacantes] === 0 && !B.plantada) this._fin_ronda(d, 'eliminaron a los atacantes'); else if (n[d] === 0) this._fin_ronda(this.atacantes, 'eliminaron a los defensores'); }
  _fin_ronda(eq, porque) { const B = this.bomba; if (!B.activa) return; B.activa = false; this.rondas[eq]++; this.marcador = { ...this.rondas }; if (B.nodo) B.nodo.removeFromParent(); this.aviso.emitir(`Ronda para ${EQUIPOS[eq].nombre}: ${porque}`); if (this.rondas[eq] >= this.meta) return this._fin(eq); luego(4, () => { if (!this.terminada) this._ronda_bomba(false); }); }
  // ---- munición y salud ----
  _armar_cajas(n0 = 10, z = {}) { for (let i = 0; i < n0; i++) { const pos = this._punto_nav(z), n = this._caja_municion(V(0.6, 0.32, 0.36), C(0.22, 0.26, 0.16), 'MUNICIÓN', 26); n.position.copy(pos).add(V(0, 0.16, 0)); n.rotation.y = Math.random() * TAU; this.cajas.push({ nodo: n, pos, espera: 0 }); } }
  _caja_municion(t, color, texto, tam) {
    const k = pm(color, 0.25, 0.65), osc = pm(color.clone().multiplyScalar(0.55), 0.4, 0.6), l = [pintarPieza(new THREE.BoxGeometry(t.x, t.y * 0.72, t.z), k, V(0, -t.y * 0.14, 0)), pintarPieza(new THREE.BoxGeometry(t.x * 1.02, t.y * 0.26, t.z * 1.03), osc, V(0, t.y * 0.37, 0))];
    for (const s of [-1, 1]) { l.push(pintarPieza(new THREE.BoxGeometry(0.02, t.y * 0.3, 0.05), pm(C(0.5, 0.5, 0.48), 0.8, 0.4), V(s * t.x * 0.51, t.y * 0.15, 0))); l.push(pintarPieza(new THREE.BoxGeometry(0.05, t.y * 0.3, 0.015), pm(C(0.5, 0.5, 0.48), 0.8, 0.4), V(s * t.x * 0.3, t.y * 0.2, t.z * 0.52))); }
    const n = new THREE.Mesh(mergeGeometries(l), matArma()); n.castShadow = n.receiveShadow = true; G.escena.add(n); n.add(this._rotulo(texto, tam, '#f2d94d', V(0, -0.02, t.z * 0.5 + 0.004), V())); return n;
  }
  _rotulo(texto, tam, color, pos, rot) { const e = new Etiqueta(texto, { tam, color, borde: 4 }), m = new THREE.Mesh(new THREE.PlaneGeometry(e.scale.x, e.scale.y), new THREE.MeshBasicNodeMaterial({ map: e.tx, transparent: true, depthWrite: false })); m.position.copy(pos); m.rotation.set(rot.x, rot.y, rot.z); return m; }
  _paso_cajas(dt) {
    const j = this.jugador, yo = j && this.p.get(j.cid); if (!yo || !yo.vivo) return;
    for (const c of this.cajas) { if (c.espera > 0) { c.espera -= dt; c.nodo.visible = c.espera <= 0; continue; } if (dist(j.position, c.pos) >= 1.3) continue; if (this.caza) { if (this.caza.municion(c)) { c.espera = 60; c.nodo.visible = false; } } else if (j.arma.reserva < 240) { j.arma.reserva = Math.min(240, j.arma.reserva + 90); c.espera = 25; c.nodo.visible = false; Sonido.reproducir('recarga', c.pos, -6, 1.3); this.aviso.emitir('+90 balas'); } }
  }
  _paso_salud(dt) {
    for (const v of this.p.values()) { if (!v.vivo) continue; if (v.vida < v.vida_max && G.t - v.ultimo_dano > 6) v.vida = Math.min(v.vida_max, v.vida + 15 * dt); const r = Clases.dato(v.clase || 'asalto').regen; if (r > 0) v.vida = Math.min(v.vida_max, v.vida + r * dt); }
    this._aura_t -= dt; if (this._aura_t > 0) return; this._aura_t = 0.5;
    for (const [m, q] of this.p) { if (!q.vivo || !Clases.dato(q.clase).aura) continue; const pp = this.pecho_de(m); for (const [c, v] of this.p) { if (c === m || !v.vivo || this.es_enemigo(m, c)) continue; if (v.vida < v.vida_max && dist(this.pecho_de(c), pp) < 5) { v.vida = Math.min(v.vida_max, v.vida + 3); if (!v.curado_aviso && c === this.jugador.cid) { v.curado_aviso = true; this.aviso.emitir(`El médico ${q.nombre} te está curando`); } } } }
  }
  // ---- explosiones y poderes ----
  _tapado(a, b) { return !!G.mundo.rayo(a, b, 1); }
  explosion(pos, at, radio, dano, propio = 0.5) {
    if (this.espejo) return;
    for (const c of [...this.p.keys()]) {
      const v = this.p.get(c); if (!v || !v.vivo) continue; if (c !== at && at !== -1 && this.p.has(at) && !this.es_enemigo(at, c)) continue; const t = this.pecho_de(c), d = dist(t, pos); if (d > radio) continue; if (this._tapado(pos, t) && this._tapado(mas(pos, V(0, 0.6, 0)), mas(t, V(0, 0.45, 0)))) continue;
      let q = dano * (1 - d / radio) ** 1.3; if (c === at) q *= propio; if ((v.ventajas || []).includes('chaleco')) q *= 0.45; if (q < 3) continue; const n = v.nodo;
      if (c === at) { v.vida -= q; v.ultimo_dano = G.t; if (n.es === 'jugador') n.herido(q, pos); if (v.tipo === 'remoto' && this.red) this.red.avisar_dano(c, q, pos); if (v.vida <= 0) this._matar(c, -1, false); } else this.danar(c, q, at, t, false, 'explosion');
      if (n.es === 'bot' && v.vivo) n.alertar(at !== -1 ? at : c, pos);
    }
  }
  lanzar_granada(pos, vel, atacante, autoritativa, tipo = 'frag') { const g = new Granada({ tipo, atacante, autoritativa: autoritativa && !this.espejo, partida: this, pos, vel }); Sonido.reproducir('recarga', pos, -14, 2.2); if (autoritativa && this.red && !this.espejo) this.red.enviar_granada(pos, vel, atacante, tipo); return g; }
  crear_paquete(tipo, pos, dueno) {
    if (this.espejo) { if (this.red) this.red.pedir_paquete(tipo, pos); return; } if (!this.p.has(dueno)) return; for (const [id, k] of [...this.paquetes]) if (k.dueno === dueno && k.tipo === tipo) this.quitar_paquete(id);
    const id = this._paquete_sig++; this.paquetes.set(id, { tipo, pos: pos.clone(), dueno, equipo: this.p.get(dueno).equipo, vence: Clases.HABILIDADES[tipo].dura, usos: tipo === 'botiquin' ? 4 : 99, usado: {}, nodo: this.nodo_paquete(tipo, pos) }); if (this.red) this.red.enviar_paquete(id, tipo, pos);
  }
  quitar_paquete(id) { const k = this.paquetes.get(id); if (!k) return; if (k.nodo.luz) k.nodo.luz.quitar(); k.nodo.removeFromParent(); this.paquetes.delete(id); if (this.red && !this.espejo) this.red.enviar_fin_paquete(id); }
  nodo_paquete(tipo, pos) {
    const b = tipo === 'botiquin', t = b ? V(0.42, 0.22, 0.3) : V(0.6, 0.34, 0.38), n = this._caja_municion(t, b ? C(0.92, 0.92, 0.9) : C(0.3, 0.34, 0.18), b ? 'BOTIQUÍN' : 'MUNICIÓN', b ? 16 : 28); n.position.copy(pos).add(V(0, t.y * 0.5, 0));
    if (b) { const r = pm(C(0.85, 0.08, 0.08), 0, 0.5), cr = new THREE.Mesh(mergeGeometries([pintarPieza(new THREE.BoxGeometry(0.16, 0.012, 0.05), r), pintarPieza(new THREE.BoxGeometry(0.05, 0.012, 0.16), r)]), matArma()); cr.position.y = t.y * 0.5 + 0.004; n.add(cr); } const q = new THREE.Object3D(); q.position.y = 0.4; n.add(q); n.luz = luces.fija(q, { color: b ? C(1, 0.3, 0.3) : C(1, 0.85, 0.4), alcance: 2, energia: 0.8 }); return n;
  }
  _paso_paquetes(dt) {
    for (const [id, k] of [...this.paquetes]) {
      k.vence -= dt; if (k.vence <= 0 || k.usos <= 0 || !this.p.has(k.dueno)) { this.quitar_paquete(id); continue; }
      for (const [c, v] of this.p) {
        if (!v.vivo || (c !== k.dueno && this.es_enemigo(k.dueno, c)) || dist(v.nodo.position, k.pos) > 1.4 || G.t - (k.usado[c] ?? -100) < 12) continue;
        if (k.tipo === 'botiquin') { if (v.vida >= v.vida_max - 1) continue; v.vida = v.vida_max; v.blindaje = Math.max(v.blindaje, Clases.dato(v.clase || 'asalto').blindaje * 0.5); Sonido.reproducir('recarga', k.pos, -6, 0.7); if (c === this.jugador.cid) this.aviso.emitir('Botiquín: vida al máximo'); } else { this._reponer(c); Sonido.reproducir('recarga', k.pos, -6, 1.3); }
        k.usado[c] = G.t; k.usos--; if (c !== k.dueno) this.p.get(k.dueno).puntos += 25;
      }
    }
  }
  _reponer(c) { const n = this.p.get(c).nodo; if (n.es === 'remoto') { if (this.red) this.red.avisar_reponer(c); } else n.reponer(); }
  _devolver(c, cuanto, de, donde) { this._devuelto = true; this.danar(c, cuanto, de, donde, false); this._devuelto = false; }
  _especial_de(c) { const n = this.p.get(c).nodo; return n.es === 'jugador' ? n.arma.dw().especial : n.arma ? Armas.d(n.arma).especial : ''; }
  factor_bloqueo(c, desde) { const q = this.p.get(c); if (!q) return 1; const n = q.nodo; return n.es === 'jugador' ? n.arma.factor_bloqueo(desde) : n.factor_bloqueo ? n.factor_bloqueo(desde) : 1; }
  bloqueo_sable(c, desde) { return this._especial_de(c) === 'sable' && this.factor_bloqueo(c, desde) < 0.5; }
  aturdir(c, s) { const q = this.p.get(c); if (!q) return; if (q.nodo.es === 'remoto') { if (this.red && !this.espejo) this.red.avisar_efecto(c, 'aturdir', s, V()); } else q.nodo.aturdir(s); }
  empujar(c, v) { const q = this.p.get(c); if (!q) return; if (q.nodo.es === 'remoto') { if (this.red && !this.espejo) this.red.avisar_efecto(c, 'empujar', 0, v); } else q.nodo.empujar(v); }
  estampido(pos, c) { const j = this.jugador, d = dist(j.position, pos); if (j.cid !== c && j.vivo && d < 14) { const k = 1 - d / 14; Sonido.ensordecer(1.2 * k + 0.4); Sonido.oido('pitido', -22 + 8 * k); } else if (j.cid === c) Sonido.ensordecer(0.5); }
  flash(pos, at, aut) {
    const j = this.jugador; if (j.vivo) { const o = j.ojo(), d = dist(o, pos); if (d < 30 && !this._tapado(pos, o)) { const m = punto(j.frente(), norm(menos(pos, o))); let k = clamp(1 - d / 30, 0, 1) * (0.35 + 0.65 * clamp((m + 0.3) / 1.3, 0, 1)); if (d < 5) k = Math.max(k, 0.85); j.cegar(k); } }
    if (!aut || this.espejo) return; for (const q of this.p.values()) { const n = q.nodo; if (n.es !== 'bot' || !q.vivo) continue; const o = n.ojos(), d = dist(o, pos); if (d < 25 && !this._tapado(pos, o)) n.cegar(lerp(5, 1.5, d / 25)); }
  }
  concusion(pos, at, aut) {
    const j = this.jugador, dj = dist(j.position, pos); if (j.vivo && dj < 9) { const k = (1 - dj / 9) * j.arma.factor_bloqueo(pos); if (k > 0.05) { j.aturdir(3.5 * k + 0.8); Sonido.ensordecer(2.5 * k); Sonido.oido('pitido', -18); } }
    if (!aut || this.espejo) return;
    for (const c of [...this.p.keys()]) { const q = this.p.get(c); if (!q || !q.vivo) continue; const t = this.pecho_de(c), d = dist(t, pos); if (d > 9) continue; const n = q.nodo; if (n.es === 'bot') { n.aturdir(3.5 * (1 - d / 9) + 0.8); n.empujar(mas(por(norm(menos(t, pos)), 6), V(0, 2, 0))); } if (c !== at && (at === -1 || !this.p.has(at) || this.es_enemigo(at, c))) this.danar(c, 12 * (1 - d / 9), at, t, false, 'explosion'); if (n.es === 'remoto' && this.red) this.red.avisar_efecto(c, 'aturdir', 3.5 * (1 - d / 9) + 0.8, V()); }
  }
  explosion_cohete(pos, at, aut) {
    const R = 8, j = this.jugador; if (j.vivo) { const d = dist(j.position, pos); if (d < R) j.empujar(mas(por(norm(menos(mas(j.position, V(0, 0.9, 0)), pos)), 14 * (1 - d / R)), V(0, 4, 0))); } if (!aut || this.espejo) return;
    this.explosion(pos, at, R, 260, 0.18); // propio al 18 %: se puede seguir saltando con el cohete
    for (const q of this.p.values()) { const n = q.nodo; if (n.es === 'bot' && q.vivo) { const d = dist(n.position, pos); if (d < R) n.empujar(mas(por(norm(menos(n.position, pos)), 10 * (1 - d / R)), V(0, 3, 0))); } }
  }
  disparar_proyectil(tipo, o, dir, at, arma) { this._crear_proyectil(tipo, o, dir, at, arma, !this.espejo); if (this.espejo) { if (this.red && at === this.jugador.cid) this.red.pedir_proyectil(tipo, o, dir, arma); } else if (this.red) this.red.enviar_proyectil(tipo, o, dir, at, arma); }
  _crear_proyectil(tipo, o, dir, at, arma, aut) { return new Proyectil({ tipo, dir: norm(dir), vel: Armas.d(arma).vel_proy ?? 40, atacante: at, arma, autoritativa: aut, partida: this, pos: o }); }
  empuje(c, o, dir) {
    empujeVisual(o, dir); if (this.espejo) { if (c === this.jugador.cid && this.red) this.red.pedir_poder('empuje', o, dir); return; } if (this.red) this.red.enviar_poder(c, 'empuje', o, dir);
    for (const e of this.enemigos_de(c)) { const t = this.pecho_de(e), a = menos(t, o), L = a.length(), n = norm(a); if (L > 10 || punto(dir, n) < 0.45) continue; const k = 1 - L / 10; this.danar(e, 20 + 25 * k, c, t, false, 'poder'); this.empujar(e, mas(por(norm(V(n.x, 0, n.z)), 10 + 14 * k), V(0, 4 + 3 * k, 0))); this.aturdir(e, 1.2); }
    for (const g of G.entes) { const gr = g instanceof Granada, pr = g instanceof Proyectil; if (!gr && !pr) continue; const a = menos(g.position, o); if (a.length() > 10 || punto(dir, norm(a)) < 0.3) continue; if (gr) { g.b.vel.copy(mas(por(norm(a), 18), V(0, 3, 0))); g.b.quieta = false; } else g._v = por(norm(a), g._v.length()); }
  }
  rayos(c, o, dir) { const l = []; for (const e of this.enemigos_de(c)) { const t = this.pecho_de(e), a = menos(t, o); if (a.length() > 13 || punto(dir, norm(a)) < 0.55 || this._tapado(o, t)) continue; l.push(t); if (!this.espejo) { const pa = this.bloqueo_sable(e, o); this.danar(e, 11, c, t, false, 'rayo'); if (!pa) this.aturdir(e, 0.35); } } rayos(o, l, dir); if (this.espejo) { if (c === this.jugador.cid && this.red) this.red.pedir_poder('rayos', o, dir); } else if (this.red) this.red.enviar_poder(c, 'rayos', o, dir); }
}
