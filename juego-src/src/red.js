// Multijugador por salas (WebRTC con el servidor público de PeerJS, como la versión Godot).
// El anfitrión es la autoridad: simula bots, daño, bajas y modos. Los invitados mandan su estado
// y sus disparos; reciben instantáneas a 15 Hz y eventos (bajas, avisos, daño, reapariciones).
import { Peer } from 'peerjs';
import { ARMAS } from './arma.js';
import { add, sub, scale, dist } from './mundo.js';
import { EQUIPOS } from './partida.js';

const PREFIJO = 'obt12b-';
const LETRAS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const codigoNuevo = () => [...Array(5)].map(() => LETRAS[Math.floor(Math.random() * LETRAS.length)]).join('');
const r2 = x => Math.round(x * 100) / 100;

// ---------- Transportes ----------
class TransportePeer {
  constructor() { this.conns = new Map(); }
  abrir(id) {
    return new Promise((ok, mal) => {
      const opts = { debug: 1, config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:global.stun.twilio.com:3478'] }] } };
      const q = new URLSearchParams(location.search);
      if (q.get('senal')) { const u = new URL(q.get('senal')); Object.assign(opts, { host: u.hostname, port: +u.port || (u.protocol === 'https:' ? 443 : 80), path: u.pathname || '/', secure: u.protocol === 'https:' }); }
      this.peer = id ? new Peer(id, opts) : new Peer(opts);
      this.peer.on('open', i => { this.id = i; ok(i); });
      this.peer.on('error', e => { this.onError?.(e); mal(e); });
      this.peer.on('connection', c => this._enganchar(c));
      this.peer.on('disconnected', () => this.onCorte?.());
    });
  }
  conectar(dst) {
    const c = this.peer.connect(dst, { reliable: true, serialization: 'json' });
    this._enganchar(c);
  }
  _enganchar(c) {
    c.on('open', () => { this.conns.set(c.peer, c); this.onConexion?.(c.peer); });
    c.on('data', d => this.onMensaje?.(c.peer, d));
    c.on('close', () => { this.conns.delete(c.peer); this.onDesconexion?.(c.peer); });
    c.on('error', () => {});
  }
  enviar(dst, m) { const c = this.conns.get(dst); if (c?.open) c.send(m); }
  todos(m, salvo) { for (const [k, c] of this.conns) if (k !== salvo && c.open) c.send(m); }
  cerrar() { this.peer?.destroy(); }
}

// Para pruebas en una misma máquina sin internet: ?red=local (BroadcastChannel entre pestañas).
class TransporteLocal {
  constructor() { this.conns = new Set(); }
  abrir(id) {
    this.id = id || 'c' + Math.random().toString(36).slice(2, 8);
    this.bc = new BroadcastChannel('obt12b-local');
    this.bc.onmessage = ({ data: d }) => {
      if (d.dst !== this.id) return;
      if (d.t === 'hola-transporte') { this.conns.add(d.src); this.bc.postMessage({ t: 'ok-transporte', src: this.id, dst: d.src }); this.onConexion?.(d.src); return; }
      if (d.t === 'ok-transporte') { this.conns.add(d.src); this.onConexion?.(d.src); return; }
      if (d.t === 'chau-transporte') { this.conns.delete(d.src); this.onDesconexion?.(d.src); return; }
      this.onMensaje?.(d.src, d.m);
    };
    addEventListener('beforeunload', () => { for (const c of this.conns) this.bc.postMessage({ t: 'chau-transporte', src: this.id, dst: c }); });
    return Promise.resolve(this.id);
  }
  conectar(dst) { this.bc.postMessage({ t: 'hola-transporte', src: this.id, dst }); }
  enviar(dst, m) { this.bc.postMessage({ src: this.id, dst, m }); }
  todos(m, salvo) { for (const c of this.conns) if (c !== salvo) this.enviar(c, m); }
  cerrar() { this.bc?.close(); }
}

// ---------- Participante remoto (en el anfitrión: otro jugador; en el invitado: cualquiera que no sea yo) ----------
export class Remoto {
  constructor(juego, cid, colorEquipo) {
    this.j = juego; this.cid = cid;
    this.pos = [0, -50, 0]; this.vel = [0, 0, 0]; this.yaw = 0; this.pitch = 0; this.agachado = false;
    this.vivo = true; this.accion = false; this.quiereReaparecer = false; this.arma = 'fusil';
    this._obj = null; this._objYaw = 0;
    this.soldado = juego.fabrica.soldado(colorEquipo, juego.sombras);
  }
  get alto() { return this.agachado ? 1.15 : 1.75; }
  ojos() { return [this.pos[0], this.pos[1] + (this.agachado ? 0.95 : 1.55), this.pos[2]]; }
  pecho() { return [this.pos[0], this.pos[1] + (this.agachado ? 0.75 : 1.25), this.pos[2]]; }
  frente() { const p = this.pitch; return [-Math.sin(this.yaw) * Math.cos(p), Math.sin(p), -Math.cos(this.yaw) * Math.cos(p)]; }
  // Estado recibido: lo guardamos como objetivo y nos acercamos suave para que no salte.
  recibir(pos, yaw, pitch, vel, ag, vivo) {
    if (!this._obj || dist(this._obj, pos) > 6) this.pos = pos.slice();
    this._obj = pos; this._objYaw = yaw; this.pitch = pitch; this.vel = vel; this.agachado = ag;
    if (vivo !== undefined && vivo !== this.vivo) { if (vivo) this.reaparecer(pos); else this.morir(); }
  }
  reaparecer(pos) { this.vivo = true; this.pos = pos.slice(); this._obj = pos.slice(); this.soldado.revivir(); this.soldado.visible = true; }
  morir() { this.vivo = false; this.soldado.morir(); }
  disparoVisual() { this.soldado.disparoVisual(); }
  actualizar(dt) {
    if (this._obj) {
      const k = Math.min(1, dt * 14);
      for (let i = 0; i < 3; i++) this.pos[i] += (this._obj[i] + this.vel[i] * 0.05 - this.pos[i]) * k;
      let d = this._objYaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * k;
    }
    const s = this.soldado;
    s.raiz.position.set(this.pos[0], this.pos[1], this.pos[2]);
    s.raiz.rotation.y = this.yaw;
    s.velocidad = Math.hypot(this.vel[0], this.vel[2]);
    s.agachado = this.agachado;
    s.inclinacion = this.pitch;
    s.enElAire = this.vel[1] > 1.5;
    s.actualizar(dt);
  }
  dispose() { this.soldado.dispose(); }
}

// ---------- Red ----------
export class Red {
  constructor(juego, rol, codigo) {
    this.j = juego; this.rol = rol; this.codigo = codigo || new URLSearchParams(location.search).get('codigo') || codigoNuevo();
    this.anfitrion = rol === 'anfitrion';
    this.t = new URLSearchParams(location.search).get('red') === 'local' ? new TransporteLocal() : new TransportePeer();
    this.cidDe = new Map(); // peer -> cid (en el anfitrión)
    this.peerDe = new Map(); // cid -> peer
    this.miCid = -1;
    this.estado = '';
    this._envT = 0; this._fotoT = 0;
    this.onEstado = null;
  }

  link() { return `${location.origin}${location.pathname}?sala=${this.codigo}`; }
  _estado(t) { this.estado = t; this.onEstado?.(t); }

  // Anfitrión: abre la sala. Invitado: se conecta y espera la bienvenida (devuelve los datos de la partida).
  async iniciar(nombre) {
    this.t.onMensaje = (src, m) => this._mensaje(src, m);
    this.t.onDesconexion = src => this._seFue(src);
    this.t.onError = e => this._estado(e?.type === 'unavailable-id' ? 'Ese código de sala ya existe. Probá de nuevo.' : e?.type === 'peer-unavailable' ? `No encuentro la sala «${this.codigo}». ¿Sigue abierta la pestaña del anfitrión?` : 'Error de red: ' + (e?.message || e?.type || e));
    this.t.onCorte = () => { if (this.anfitrion) this._estado('Se cortó el servidor de salas: los que ya entraron siguen, nadie nuevo puede entrar.'); };
    if (this.anfitrion) {
      this._estado('Abriendo la sala…');
      await this.t.abrir(PREFIJO + this.codigo);
      this._estado(`Sala «${this.codigo}» abierta. Pasá el link.`);
      return null;
    }
    this._estado(`Buscando la sala «${this.codigo}»…`);
    await this.t.abrir();
    return new Promise((ok, mal) => {
      this._bienvenida = ok;
      this.t.onConexion = dst => { this._host = dst; this.t.enviar(dst, { t: 'hola', nombre }); this._estado(`Conectado a «${this.codigo}».`); };
      this.t.conectar(PREFIJO + this.codigo);
      setTimeout(() => { if (this._bienvenida) mal(new Error(`No encuentro la sala «${this.codigo}».`)); }, 20000);
    });
  }

  get P() { return this.j.partida; }

  // ---------- Mensajes ----------
  _mensaje(src, m) {
    if (this.anfitrion) return this._delInvitado(src, m);
    return this._delAnfitrion(m);
  }

  _delInvitado(src, m) {
    const P = this.P; if (!P) return;
    let c = this.cidDe.get(src);
    if (m.t === 'hola') {
      if (c !== undefined) return;
      const eq = this._equipoParaNuevo();
      const r = new Remoto(this.j, P.sig, eq ? EQUIPOS[eq].color : [0.85, 0.85, 0.85]);
      c = P._agregar('remoto', String(m.nombre || 'Marinero').slice(0, 18), eq, r);
      this.cidDe.set(src, c); this.peerDe.set(c, src);
      P.p.get(c).reaparecerT = 0; P.p.get(c).vivo = false;
      if (P.modo === 'bomba') P.p.get(c).reaparecerT = Infinity;
      this.t.enviar(src, { t: 'bienvenida', cid: c, modo: P.modo, equipo: eq, lista: this._lista(), codigo: this.codigo });
      this.t.todos({ t: 'nuevo', p: this._item(c) }, src);
      P.aviso(`${P.p.get(c).nombre} entró a la sala`);
      if (P.modo !== 'bomba') P._reaparecer(c);
      else this.t.enviar(src, { t: 'muere', r: null, espera: 1 });
      return;
    }
    if (c === undefined || !P.p.has(c)) return;
    const v = P.p.get(c), n = v.nodo;
    switch (m.t) {
      case 'est': n.recibir(m.p, m.y, m.x, m.v, !!m.ag); n.accion = !!m.acc; n.arma = m.a || 'fusil'; break;
      case 'disp': {
        if (!v.vivo) break;
        const datos = ARMAS[m.a] || ARMAS.fusil;
        n.disparoVisual?.();
        this.j.sonido.reproducir('fusil_disparo', m.o, datos.vol, datos.tono);
        const r = P.disparo(c, m.o, m.d, datos);
        const boca = add(m.o, [0, -0.15, 0]);
        this.j.efectos?.trazadora(boca, r.fin);
        this.t.todos({ t: 'traza', c, a: boca.map(r2), b: r.fin.map(r2), m: r.muro && { p: r.muro.p.map(r2), n: r.muro.n } }, src);
        break;
      }
      case 'golpe': if (v.vivo) P.golpe(c); break;
      case 'reap': n.quiereReaparecer = true; break;
    }
  }

  _equipoParaNuevo() {
    const P = this.P;
    if (!['equipos', 'conquista', 'bomba'].includes(P.modo)) return '';
    const n = { puente: 0, proa: 0 };
    for (const v of P.p.values()) if (v.tipo !== 'bot' && v.equipo) n[v.equipo]++;
    return n.puente <= n.proa ? 'puente' : 'proa';
  }

  _item(c) { const v = this.P.p.get(c); return { c, n: v.nombre, e: v.equipo, k: v.tipo === 'bot' ? 'b' : 'j' }; }
  _lista() { return [...this.P.p.keys()].map(c => this._item(c)); }

  _seFue(src) {
    if (!this.anfitrion) { this._estado('Se cortó la conexión con el anfitrión.'); this.P?.onAviso?.('Se cortó la conexión con el anfitrión de la sala.'); return; }
    const c = this.cidDe.get(src); if (c === undefined) return;
    this.cidDe.delete(src); this.peerDe.delete(c);
    const v = this.P.p.get(c);
    if (v) { this.P.aviso(`${v.nombre} se fue de la sala`); v.nodo.dispose(); this.P.p.delete(c); }
    this.t.todos({ t: 'chau', c });
  }

  // ---------- Invitado ----------
  _delAnfitrion(m) {
    if (m.t === 'bienvenida') { this.miCid = m.cid; const ok = this._bienvenida; this._bienvenida = null; ok?.(m); return; }
    const P = this.P; if (!P) { (this._pend ||= []).push(m); return; }
    switch (m.t) {
      case 'nuevo': this._espejo(m.p); break;
      case 'chau': { const v = P.p.get(m.c); if (v) { v.nodo.dispose(); P.p.delete(m.c); } break; }
      case 'foto': this._foto(m); break;
      case 'baja': P.mostrarBaja(m.b); break;
      case 'aviso': P.onAviso?.(m.x); break;
      case 'fin': P.terminada = true; P.ganador = m.q; P.onFin?.(m.q); break;
      case 'traza': {
        this.j.efectos?.trazadora(m.a, m.b);
        if (m.m) this.j.efectos?.marca(m.m.p, m.m.n);
        const v = P.p.get(m.c); v?.nodo.disparoVisual?.();
        this.j.sonido.reproducir('fusil_disparo', m.a, -3, 1);
        break;
      }
      case 'dano': this.j.jugador.herido(m.x, m.d); this.j.hud?.danio(m.d); break;
      case 'impacto': P.onImpacto?.(m.h, m.k); break;
      case 'aparece': { const jug = this.j.jugador; jug.aparecer(m.p, m.y); this.j.arma.reiniciar(); const v = P.p.get(this.miCid); if (v) { v.vivo = true; v.vida = 100; } break; }
      case 'muere': this.j.jugador.morir(); { const v = P.p.get(this.miCid); if (v) { v.vivo = false; v.reaparecerT = m.r === null || m.r === undefined && m.espera ? Infinity : (m.r ?? 4); } } break;
      case 'boom': P.explosion(m.p); this.j.hud?.sacudir?.(Math.max(0, 1 - dist(this.j.jugador.pos, m.p) / 40)); break;
    }
  }

  // Arma la partida espejo del invitado con los participantes que ya están.
  poblar(lista) {
    for (const it of lista) if (it.c !== this.miCid) this._espejo(it);
    for (const m of this._pend || []) this._delAnfitrion(m);
    this._pend = null;
  }

  _espejo(it) {
    const P = this.P;
    if (P.p.has(it.c) || it.c === this.miCid) return;
    const r = new Remoto(this.j, it.c, it.e ? EQUIPOS[it.e].color : [0.85, 0.85, 0.85]);
    P._agregar(it.k === 'b' ? 'espejo-bot' : 'remoto', it.n, it.e, r, it.c);
  }

  _foto(m) {
    const P = this.P;
    for (const e of m.e) {
      const [c, x, y, z, yaw, pitch, vx, vz, vy, ag, vivo, vida, bajas, muertes, puntos] = e;
      const v = P.p.get(c);
      if (!v) continue;
      v.vida = vida; v.bajas = bajas; v.muertes = muertes; v.puntos = puntos;
      if (c === this.miCid) { v.vivo = !!vivo; continue; }
      v.vivo = !!vivo;
      v.nodo.recibir([x, y, z], yaw, pitch, [vx, vy, vz], !!ag, !!vivo);
    }
    P.marcador = m.m; P.tiempo = m.ti;
    if (m.bs) { m.bs.forEach((b, i) => { if (P.bases[i]) { P.bases[i].dueno = b[0]; P.bases[i].prog = b[1]; P.bases[i].quien = b[2]; } }); P.pintarBases(); }
    if (m.bo) {
      const B = P.bomba, n = m.bo;
      const antes = B.plantada;
      Object.assign(B, { activa: n.a, plantada: n.p, pos: n.pos, mecha: n.me, tiempo: n.ti, prog: n.pr, desact: n.de, quien: n.q });
      P.ronda = n.r; P.rondas = n.rs; P.atacantes = n.at;
      if (B.plantada && !antes) P.ponerCarga(B.pos); else if (!B.plantada && antes) P.ponerCarga(null);
    }
  }

  // ---------- Cada cuadro ----------
  tick(dt) {
    const P = this.P; if (!P) return;
    if (this.anfitrion) {
      this._fotoT += dt;
      if (this._fotoT >= 1 / 15 && this.cidDe.size) {
        this._fotoT = 0;
        const e = [];
        for (const [c, v] of P.p) {
          const n = v.nodo;
          e.push([c, r2(n.pos[0]), r2(n.pos[1]), r2(n.pos[2]), r2(n.yaw), r2(n.pitch ?? n.inclinacion ?? 0), r2(n.vel[0]), r2(n.vel[2]), r2(n.vel[1]), n.agachado ? 1 : 0, v.vivo ? 1 : 0, Math.round(v.vida), v.bajas, v.muertes, v.puntos]);
        }
        const m = { t: 'foto', e, m: P.marcador, ti: Math.round(P.tiempo) };
        if (P.modo === 'conquista') m.bs = P.bases.map(b => [b.dueno, r2(b.prog), b.quien]);
        if (P.modo === 'bomba') { const B = P.bomba; m.bo = { a: B.activa, p: B.plantada, pos: B.pos, me: r2(B.mecha), ti: r2(B.tiempo), pr: r2(B.prog), de: r2(B.desact), q: B.quien, r: P.ronda, rs: P.rondas, at: P.atacantes }; }
        this.t.todos(m);
      }
    } else if (this._host) {
      this._envT += dt;
      if (this._envT >= 1 / 20) {
        this._envT = 0;
        const j = this.j.jugador;
        this.t.enviar(this._host, { t: 'est', p: j.pos.map(r2), y: r2(j.yaw), x: r2(j.pitch), v: j.vel.map(r2), ag: j.agachado ? 1 : 0, acc: this.j.accionPresionada ? 1 : 0, a: this.j.arma.tipo });
      }
      if (this.j.quiereReaparecer) { this.j.quiereReaparecer = false; this.t.enviar(this._host, { t: 'reap' }); }
    }
  }

  // ---------- Ganchos que llama la partida ----------
  enviarDisparo(o, d, a) { if (this._host) this.t.enviar(this._host, { t: 'disp', o: o.map(r2), d: d.map(x => Math.round(x * 1e4) / 1e4), a }); }
  enviarGolpe() { if (this._host) this.t.enviar(this._host, { t: 'golpe' }); }
  difundirDisparo(c, a, b, muro) { if (this.anfitrion) this.t.todos({ t: 'traza', c, a: a.map(r2), b: b.map(r2), m: muro && { p: muro.p.map(r2), n: muro.n } }); }
  difundirBaja(b) { if (this.anfitrion) this.t.todos({ t: 'baja', b }); const p = this.peerDe.get(b.cv); if (this.anfitrion && p) this.t.enviar(p, { t: 'muere', r: this.P.p.get(b.cv)?.reaparecerT }); }
  difundirAviso(x) { if (this.anfitrion) this.t.todos({ t: 'aviso', x }); }
  difundirFin(q) { if (this.anfitrion) this.t.todos({ t: 'fin', q }); }
  difundirExplosion(p) { if (this.anfitrion) this.t.todos({ t: 'boom', p }); }
  avisarDano(c, x, d) { const p = this.peerDe.get(c); if (p) this.t.enviar(p, { t: 'dano', x: Math.round(x), d: d.map(r2) }); }
  avisarImpacto(c, h, k) { const p = this.peerDe.get(c); if (p) this.t.enviar(p, { t: 'impacto', h, k }); }
  ordenarAparecer(c, pos) {
    const p = this.peerDe.get(c); if (!p) return;
    const v = this.P.p.get(c); v.nodo.reaparecer(pos);
    this.t.enviar(p, { t: 'aparece', p: pos.map(r2), y: Math.atan2(8 + pos[0], pos[2]) });
  }
  cerrar() { this.t.cerrar(); }
}
