// Multijugador directo entre navegadores (WebRTC). El servidor público de PeerJS solo presenta a los jugadores; después hablan entre ellos.
// El anfitrión manda: simula bots y partida y envía una foto 15 veces por segundo; los invitados mandan su estado 20 veces por segundo.
import { THREE, V, G, clamp, norm, luego, senal } from './base.js';
import { Juego, MODOS } from './ajustes.js';
import * as Armas from './armas.js';
import * as Clases from './clases.js';
import { usarPoder, verPoder, buscarPoder } from './hojas.js';
import { Remoto } from './remoto.js';
import { empujeVisual } from './efectos.js';
const PREFIJO = 'obt12g-', SENAL = 'wss://0.peerjs.com/peerjs?key=peerjs', TAM = 17, Q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const HIELO = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:global.stun.twilio.com:3478'] }] };
const num = (x) => (Number.isFinite(x) ? x : 0), r3 = (x) => Math.round(num(x) * 1000) / 1000;
const revivir = (k, v) => (v && typeof v === 'object' && Object.keys(v).length === 3 && typeof v.x === 'number' && typeof v.y === 'number' && typeof v.z === 'number' ? V(num(v.x), num(v.y), num(v.z)) : v);
const esV = (v) => v && v.isVector3;
export class Red {
  constructor() { this.estado_cambio = senal(); this.pares = new Map(); this.cid_de = new Map(); this.remotos = new Map(); this.mi_cid = -1; this.marcador_txt = this.tiempo_txt = this.texto_estado = ''; this._lat = this._ft = this._et = 0; this._sq = 0; this._visto = 0; this.unido = false; }
  iniciar(partida, jugador) {
    this.partida = partida; this.jugador = jugador; this.anfitrion = Juego.red === 'anfitrion';
    if (this.anfitrion) { this.gid = 1; this._nuevo(); } else { this.codigo = String(Juego.sala).trim().toLowerCase(); this.gid = 2 + Math.floor(Math.random() * 2 ** 30); this.mi_id = PREFIJO + 'c' + this.gid; } this._estado('Conectando al servidor de salas…'); this._abrir();
  }
  _nuevo() { const l = 'abcdefghjkmnpqrstuvwxyz23456789'; this.codigo = Q.get('codigo') || Array.from({ length: 5 }, () => l[Math.floor(Math.random() * l.length)]).join(''); this.mi_id = PREFIJO + this.codigo; }
  _abrir() {
    const ws = (this.ws = new WebSocket(`${Q.get('senal') || SENAL}&id=${this.mi_id}&token=${Math.floor(Math.random() * 1e9)}&version=1.5.4`)); ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } this._senal(m).catch((x) => console.warn('[red]', x)); };
    ws.onerror = () => { if (!this._ab) this._estado('No pude llegar al servidor de salas. Revisá la conexión.'); }; ws.onclose = () => { if (this._fin || this.ws !== ws) return; const ab = this._ab; this._ab = false; if (this.anfitrion && ab) { this._estado('Se cortó el servidor de salas: los que ya entraron siguen. Reintentando…'); setTimeout(() => { if (!this._fin) this._abrir(); }, 5000); } };
  }
  _estado(t) { this.texto_estado = t; this.estado_cambio.emitir(t); console.log('[red]', t); }
  link() { return `${location.origin}${location.pathname}?sala=${this.codigo}`; }
  _env(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  async _senal(m) {
    const s = m.src, p = m.payload || {}, par = this.pares.get(s);
    switch (m.type) {
      case 'OPEN': this._ab = true; if (this.anfitrion) this._estado(`Sala «${this.codigo}» abierta. Compartí el código o el link.`); else if (!this.unido) { this._estado(`Buscando la sala «${this.codigo}»…`); const q = this._par(PREFIJO + this.codigo, 1); this._canal(q, q.c.createDataChannel('r')); this._canal(q, q.c.createDataChannel('u', { ordered: false, maxRetransmits: 0 })); await q.c.setLocalDescription(await q.c.createOffer()); this._sdp(q, 'OFFER'); } break;
      case 'ID-TAKEN': if (this.anfitrion && !this.pares.size && !Q.get('codigo')) { this._nuevo(); this.ws = null; this._abrir(); } else this._estado('Ese código de sala ya existe. Volvé al menú y probá de nuevo.'); break;
      case 'ERROR': case 'INVALID-KEY': this._estado('Error del servidor de salas: ' + (p.msg || '')); break; case 'EXPIRE': if (!this.anfitrion && !this.unido) this._estado(`No encuentro la sala «${this.codigo}». ¿Está abierta la partida del anfitrión?`); break;
      case 'OFFER': if (this.anfitrion && p.sdp) { const id = Number(p.gid); if (!(id > 1) || [...this.pares.values()].some((q) => q.id === id)) break; const q = this._par(s, id); q.c.ondatachannel = (e) => this._canal(q, e.channel); await q.c.setRemoteDescription(p.sdp); await this._cola(q); await q.c.setLocalDescription(await q.c.createAnswer()); this._sdp(q, 'ANSWER'); } break;
      case 'ANSWER': if (par && p.sdp) { await par.c.setRemoteDescription(p.sdp); await this._cola(par); } break; case 'CANDIDATE': if (par && p.candidate) { if (par.c.remoteDescription) await par.c.addIceCandidate(p.candidate); else par.cola.push(p.candidate); } break;
    }
  }
  async _cola(q) { for (const c of q.cola.splice(0)) await q.c.addIceCandidate(c); }
  _sdp(q, type) { this._env({ type, dst: q.dst, payload: { sdp: { type: q.c.localDescription.type, sdp: q.c.localDescription.sdp }, gid: this.gid, type: 'data', connectionId: 'dc_' + this.mi_id } }); }
  _par(dst, id) {
    const c = new RTCPeerConnection(HIELO), q = { c, dst, id, cola: [], r: null, u: null, vivo: false, sq: -1 }; this.pares.set(dst, q); c.onicecandidate = (e) => { if (e.candidate) this._env({ type: 'CANDIDATE', dst, payload: { candidate: e.candidate.toJSON(), type: 'data', connectionId: 'dc_' + this.mi_id } }); };
    c.onconnectionstatechange = () => { if (['failed', 'closed'].includes(c.connectionState)) this._baja(q); else if (c.connectionState === 'disconnected') setTimeout(() => { if (c.connectionState !== 'connected') this._baja(q); }, 6000); }; return q;
  }
  _canal(q, ch) {
    if (ch.label === 'u') q.u = ch; else q.r = ch; ch.onclose = () => this._baja(q); ch.onopen = () => { if (q.r && q.u && q.r.readyState === 'open' && q.u.readyState === 'open' && !q.vivo) { q.vivo = true; if (!this.anfitrion) { this.unido = true; this._estado(`Conectado a la sala «${this.codigo}».`); this.a(1, 'hola', Juego.nombre, Juego.clase); setTimeout(() => this.a(1, 'pedir_estado'), 500); } } };
    ch.onmessage = (e) => { let m; try { m = JSON.parse(e.data, revivir); } catch { return; } if (!Array.isArray(m) || this._fin) return; if (ch.label === 'u') { const n = m.shift(); if (n <= q.sq && m[0] !== 'poder') return; q.sq = Math.max(q.sq, n); } const f = (this.anfitrion ? DE_INVITADO : DE_ANFITRION)[m[0]]; if (!f) return; try { f.call(this, q, ...m.slice(1)); } catch (x) { console.warn('[red]', m[0], x); } };
  }
  _baja(q) {
    if (q.ido || this._fin) return; q.ido = true; this.pares.delete(q.dst); try { q.c.close(); } catch { /* ya cerrada */ } const P = this.partida;
    if (this.anfitrion) { const c = this.cid_de.get(q.id); if (c === undefined) return; this.cid_de.delete(q.id); const e = P.p.get(c); if (e) { P.aviso.emitir(`${e.nombre} se fue de la sala`); P.p.delete(c); e.nodo.liberar(); } this.todos('chau', c); }
    else { this._estado(this.unido ? 'Se cortó la conexión con el anfitrión.' : `No pude conectarme con la sala «${this.codigo}». Puede ser el wifi o el firewall de alguno de los dos.`); if (this.unido) P.aviso.emitir('Se cortó la conexión con el anfitrión de la sala.'); }
  }
  _mandar(q, m, rap) { const ch = rap ? q.u : q.r; if (q.vivo && ch.readyState === 'open' && (!rap || ch.bufferedAmount < 60000)) ch.send(JSON.stringify(rap ? [++this._sq, ...m] : m)); }
  a(id, ...m) { for (const q of this.pares.values()) if (q.id === id) this._mandar(q, m); }
  todos(...m) { for (const q of this.pares.values()) if (!this.anfitrion || this.cid_de.has(q.id)) this._mandar(q, m); }
  rapido(...m) { for (const q of this.pares.values()) if (!this.anfitrion || this.cid_de.has(q.id)) this._mandar(q, m, true); }
  _al(c, ...m) { const e = this.partida.p.get(c); if (e && e.nodo.peer) this.a(e.nodo.peer, ...m); }
  _host(...m) { if (this.anfitrion) this.todos(...m); }
  _alta(cid, nombre, equipo, clase) {
    const P = this.partida, yo = cid === this.mi_cid, e = { id: cid, nombre: String(nombre), equipo, nodo: this.jugador, vivo: true, vida: 100, bajas: 0, muertes: 0, puntos: 0, reaparece: 1e9, ultimo_dano: 0, tipo: yo ? 'jugador' : 'remoto', clase: yo ? Juego.clase : Clases.normal(clase), vida_max: 100, blindaje: 0, disparo: 0, ventajas: yo ? [...Juego.ventajas] : [] };
    P.p.set(cid, e); if (yo) return; const r = new Remoto(cid, e.nombre, P.color_de(cid)); e.nodo = r; this.remotos.set(cid, r);
  }
  proceso(dt) {
    this._lat += dt; if (this._lat > 5) { this._lat = 0; this._env({ type: 'HEARTBEAT' }); } if (!this.partida) return; if (this.anfitrion) { this._ft += dt; if (this._ft >= 1 / 15 && this.cid_de.size) { this._ft = 0; this.rapido('foto', this._foto(), this.partida.texto_marcador(), this.partida.texto_tiempo()); } }
    else if (this.mi_cid >= 0) { this._et += dt; if (this._et >= 0.05) { this._et = 0; const j = this.jugador, p = j.position; let ya = j.rotation.y, pi = j.mirar_x; if (j.arma.bloqueando && j.tercera) { const f = j.frente(); ya = Math.atan2(-f.x, -f.z); pi = Math.asin(Math.max(-1, Math.min(1, f.y))); } /* con la cámara al hombro, los tiros devueltos van a donde marca la mira */ this.rapido('mi_estado', V(r3(p.x), r3(p.y), r3(p.z)), r3(ya), r3(pi), r3(Math.hypot(j.vel.x, j.vel.z)), j.agachado, j.arma.disparos_hechos, j.arma.tipo, j.arma.bloqueando); } }
  }
  _foto() {
    const f = []; for (const [c, v] of this.partida.p) { const n = v.nodo; let pi = 0, di = 0, ar = 'fusil'; if (n.es === 'bot') { pi = n.soldado ? n.soldado.inclinacion : 0; di = n.disparos; ar = n.arma; } else if (n.es === 'jugador') { pi = n.mirar_x; di = n.arma.disparos_hechos; ar = n.arma.tipo; } else { pi = n._pitch; di = n.disparos; ar = n.arma; } f.push(c, r3(n.position.x), r3(n.position.y), r3(n.position.z), r3(n.rotation.y), r3(pi), r3(this.partida.velocidad_de(c)), +!!n.agachado + 2 * +!!(n.es === 'bot' ? n.en_guardia : n.es === 'jugador' ? n.arma.bloqueando : n.bloqueando), +!!v.vivo, r3(v.vida), v.bajas, v.muertes, v.puntos, di, r3(v.blindaje || 0), r3(n.aguante.v), Armas.indice(ar)); } return f;
  }
  // ---- lo que usan la partida, el daño y el jugador ----
  disparo_de() { /* los tiros viajan contados en la foto */ }
  pedir_dano(v, x, cab) { this.a(1, 'pedir_dano', v, x, !!cab); } enviar_baja(a, v, cab, ca, cv, at, vi) { this._host('baja', a, v, !!cab, ca.getHex(), cv.getHex(), at, vi); } enviar_aviso(t) { this._host('aviso', t); }
  avisar_dano(c, x, d) { this._al(c, 'te_pegaron', x, d); } avisar_muerte(c) { this._al(c, 'moriste'); } avisar_reaparicion(c, p) { this._al(c, 'reaparece', p); } avisar_fin(g) { this._host('fin', g); } avisar_reponer(c) { this._al(c, 'reponer'); } avisar_efecto(c, t, s, v) { this._al(c, 'efecto', t, s, v || V()); }
  pedir_clase(c) { this.a(1, 'pedir_clase', c); } enviar_clase(c, k) { this._host('clase', c, k); } pedir_granada(o, v, t) { this.a(1, 'pedir_granada', o, v, t); } enviar_granada(o, v, a, t) { this._host('granada', o, v, a, t); } pedir_paquete(t, p) { this.a(1, 'pedir_paquete', t, p); } enviar_paquete(i, t, p) { this._host('paquete', i, t, p); } enviar_fin_paquete(i) { this._host('fin_paquete', i); }
  pedir_proyectil(t, o, d, a) { this.a(1, 'pedir_proyectil', t, o, d, a); } enviar_proyectil(t, o, d, c, a) { this._host('proyectil', t, o, d, c, a); } pedir_poder(t, o, d) { this.a(1, 'pedir_poder', t, o, d); } enviar_poder(c, t, o, d) { if (this.anfitrion) this.rapido('poder', c, t, o, d); }
  enviar_dano(e) { this.todos('dano', e); } enviar_accion(m) { this.a(1, 'accion', m); }
  _vivo(q) { const c = this.cid_de.get(q.id), e = c === undefined ? null : this.partida.p.get(c); return e && e.vivo ? c : -1; }
  cerrar() { this._fin = true; for (const q of this.pares.values()) q.c.close(); this.pares.clear(); if (this.ws) this.ws.close(); }
}
// mensajes que un invitado le manda al anfitrión: se revisan, porque vienen de afuera
const DE_INVITADO = {
  hola(q, nombre, clase) {
    if (this.cid_de.has(q.id)) return; const P = this.partida; let eq = ''; if (Juego.conEquipos()) { const n = { puente: 0, proa: 0 }; for (const v of P.p.values()) if (v.tipo !== 'bot') n[v.equipo]++; eq = n.proa < n.puente ? 'proa' : 'puente'; } const nom = String(nombre || 'Invitado').slice(0, 16), r = new Remoto(-1, nom, new THREE.Color(1, 1, 1)), c = P._agregar('remoto', nom, eq, r);
    r.cid = c; r.color = P.color_de(c); r._vestir(); r.cartel.poner(nom, '#' + r.color.getHexString()); r.peer = q.id; P.elegir_clase(c, clase); P.p.get(c).vivo = true; this.todos('alta', c, nom, eq, P.clase_de(c)); this.cid_de.set(q.id, c); this.a(q.id, 'bienvenida', c, Juego.modo, [...P.p].map(([k, v]) => [k, v.nombre, v.equipo, v.clase])); P.aviso.emitir(`${nom} entró a la sala`); P._reaparecer(c);
  },
  pedir_estado(q) { if (G.dano) this.a(q.id, 'estado', G.dano.foto()); },
  mi_estado(q, p, yaw, pi, vel, ag, di, ar, bl) { const c = this._vivo(q); if (c < 0 || !esV(p)) return; const r = this.partida.p.get(c).nodo; r.recibir_estado(p, num(yaw), num(pi), num(vel), !!ag); if (Armas.D[ar]) r.poner_arma(ar); r.bloqueando = !!bl; if (di > r.disparos) { r.disparo(); r.disparos = num(di); if (!Armas.esMano(r.arma)) this.partida.ruido_disparo(c, r.pecho()); } },
  pedir_dano(q, v, x, cab) { const c = this.cid_de.get(q.id); if (c !== undefined && this.partida.p.has(v)) this.partida.danar(v, clamp(num(x), 0, 220), c, this.partida.pecho_de(v), !!cab); }, pedir_clase(q, k) { const c = this.cid_de.get(q.id); if (c !== undefined ) this.partida.elegir_clase(c, k); },
  pedir_granada(q, o, v, t) { const c = this._vivo(q); if (c < 0 || !esV(o) || !esV(v)) return; if (v.length() > 25) v.setLength(25); this.partida.lanzar_granada(o, v, c, true, Clases.GRANADAS.includes(t) ? t : 'frag'); }, pedir_paquete(q, t, p) { const c = this._vivo(q); if (c >= 0 && esV(p) && ['botiquin', 'caja'].includes(t)) this.partida.crear_paquete(t, p, c); },
  pedir_proyectil(q, t, o, d, a) { const c = this._vivo(q); if (c < 0 || !esV(o) || !esV(d) || !['cohete', 'virote', 'plasma'].includes(t) || !Armas.D[a]) return; this.partida._crear_proyectil(t, o, d, c, a, true); this.enviar_proyectil(t, o, d, c, a); },
  pedir_poder(q, t, o, d) { const c = this._vivo(q); if (c < 0 || !esV(o) || !esV(d)) return; const r = this.partida.p.get(c).nodo, p = buscarPoder(r.arma, t); if (!p || o.distanceTo(r.position) > 5) return; const h = r._pe[t] ?? -99; if (t === 'rayos' ? G.t - h > 1.9 && G.t - h < p.espera * 0.8 : G.t - h < p.espera * 0.8) return; if (t !== 'rayos' || G.t - h > 1.9) r._pe[t] = G.t; usarPoder(this.partida, c, t, o, norm(d)); },
  dano(q, e) { if (!this.cid_de.has(q.id) || !e || !G.dano) return; G.dano.evento(e); for (const o of this.pares.values()) if (o !== q && this.cid_de.has(o.id)) this._mandar(o, ['dano', e]); }, accion(q, m) { if (this._vivo(q) >= 0 && m && G.dano) G.dano._aplicar(m); },
};
const DE_ANFITRION = {
  bienvenida(q, cid, modo, lista) { const P = this.partida; this.mi_cid = cid; if (MODOS[modo]) Juego.modo = P.modo = modo; for (const e of P.p.values()) if (e.nodo !== this.jugador) e.nodo.liberar(); P.p.clear(); this.remotos.clear(); for (const e of lista) this._alta(e[0], e[1], e[2], e[3]); this.jugador.cid = cid; P.aviso.emitir(`Entraste a la sala «${this.codigo}» · ${MODOS[Juego.modo].nombre}`); if (this.al_entrar) this.al_entrar(); if (G.dano) luego(0.3, () => G.dano.anunciar_ventajas()); },
  clase(q, c, k) { const v = this.partida.p.get(c); if (!v || c === this.mi_cid) return; k = Clases.normal(k); if (v.clase === k) return; v.clase = k; const r = this.remotos.get(c); if (r && r.vivo) r._vestir(); },
  alta(q, c, n, e, k) { if (!this.partida.p.has(c)) this._alta(c, n, e, k); }, chau(q, c) { const e = this.partida.p.get(c); if (!e) return; this.partida.p.delete(c); if (e.nodo.es === 'remoto') e.nodo.liberar(); this.remotos.delete(c); },
  foto(q, f, m, t) {
    this.marcador_txt = String(m); this.tiempo_txt = String(t); this._visto++; for (let i = 0; i + TAM <= f.length; i += TAM) { const c = f[i], v = this.partida.p.get(c); if (!v) continue; v.vida = f[i + 9]; v.bajas = f[i + 10]; v.muertes = f[i + 11]; v.puntos = f[i + 12]; v.blindaje = f[i + 14]; v.aguante = f[i + 15]; const vi = f[i + 8] > 0.5, r = this.remotos.get(c);
      if (c !== this.mi_cid && r) { const p = V(f[i + 1], f[i + 2], f[i + 3]); if (vi && !r.vivo) r.reaparecer(p); else if (!vi && r.vivo) r.morir(); r.recibir_estado(p, f[i + 4], f[i + 5], f[i + 6], (f[i + 7] & 1) > 0); r.bloqueando = (f[i + 7] & 2) > 0; r.poner_arma(Armas.LISTA[clamp(f[i + 16], 0, Armas.LISTA.length - 1)]); if (f[i + 13] > r.disparos) { if (r.disparos > 0) r.disparo(); r.disparos = f[i + 13]; } } v.vivo = vi; }
  },
  baja(q, a, v, cab, ca, cv, at, vi) { this.partida.baja.emitir(String(a), String(v), cab, new THREE.Color(ca), new THREE.Color(cv), at, vi); }, aviso(q, t) { this.partida.aviso.emitir(String(t)); }, te_pegaron(q, x, d) { this.jugador.herido(x, d); const e = this.partida.p.get(this.mi_cid); if (e) e.ultimo_dano = G.t; },
  moriste() { const e = this.partida.p.get(this.mi_cid); if (e) e.vivo = false; this.jugador.morir(); }, reaparece(q, p) { const e = this.partida.p.get(this.mi_cid); if (e) e.vivo = true; this.jugador.reaparecer(p); }, fin(q, g) { this.partida.terminada = true; this.partida.ganador = String(g); }, reponer() { this.jugador.reponer(); },
  granada(q, o, v, a, t) { if (a !== this.mi_cid) this.partida.lanzar_granada(o, v, a, false, t); }, paquete(q, id, tipo, pos) { const P = this.partida; if (!P.paquetes.has(id)) P.paquetes.set(id, { tipo, pos, nodo: P.nodo_paquete(tipo, pos) }); }, fin_paquete(q, id) { this.partida.quitar_paquete(id); },
  proyectil(q, t, o, d, a, ar) { if (a !== this.mi_cid) this.partida._crear_proyectil(t, o, d, a, ar, false); }, efecto(q, t, s, v) { if (t === 'aturdir') this.jugador.aturdir(s); else if (t === 'empujar') this.jugador.empujar(v); else if (t === 'gasto') this.jugador.gastar(s); else if (t === 'elevar') this.jugador.elevar(s); else if (t === 'justa') this.partida.aviso.emitir('¡Parada justa!'); }, poder(q, c, t, o, d) { if (c === this.mi_cid && !['ahogo', 'choque', 'rebote'].includes(t)) return; if (t === 'rayos') this.partida.rayos(c, o, d); else verPoder(this.partida, c, t, o, d); },
  dano(q, e) { if (G.dano) G.dano.evento(e); }, estado(q, e) { if (G.dano) G.dano.estado(e); },
};
