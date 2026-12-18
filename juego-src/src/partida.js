// Partida: equipos, aparición, daño, bajas y los cuatro modos de partida.gd
// (todos contra todos, equipos, conquista de bases, buscar y destruir) + cajas de munición.
import { Bot } from './bots.js';
import { add, sub, scale, dist, dot, norm } from './mundo.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { PointLight } from '@babylonjs/core/Lights/pointLight.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';

export const MODOS = {
  todos: { nombre: 'Todos contra todos', desc: 'Cada uno por su cuenta. Gana el primero en 30 bajas o el que más tiene a los 6 minutos.', equipos: false },
  equipos: { nombre: 'Equipos', desc: 'Puente contra Proa. Gana el primero en 30 bajas (8 minutos).', equipos: true },
  conquista: { nombre: 'Conquista de bases', desc: 'Cinco bases de popa a proa. Quedate cerca para tomarlas; cada base propia suma. Gana el primero en 200.', equipos: true },
  bomba: { nombre: 'Buscar y destruir', desc: 'Sin reaparecer. Los atacantes plantan la carga en A (sala de máquinas) o B (bodega 2), manteniendo E; los defensores la desactivan. Gana el primero en 4 rondas.', equipos: true },
};
export const EQUIPOS = { puente: { nombre: 'Puente', color: [0.36, 0.78, 1.0] }, proa: { nombre: 'Proa', color: [1.0, 0.35, 0.29] } };
export const DIFICULTAD = {
  facil: { nombre: 'Fácil', punteria: 0.6, reaccion: 1.4, dano: 0.7 },
  normal: { nombre: 'Normal', punteria: 1.0, reaccion: 1.0, dano: 1.0 },
  dificil: { nombre: 'Difícil', punteria: 1.35, reaccion: 0.7, dano: 1.2 },
};
const NOMBRES = ['Contramaestre', 'Timonel', 'Gaviero', 'Fogonero', 'Cocinero', 'Marconi', 'Calderero', 'Tercer oficial', 'Engrasador', 'Pañolero', 'Electricista', 'Bombero', 'Mozo', 'Práctico', 'Primer oficial'];
const SITIOS = [['A', 'Sala de máquinas', [-57, 6.7, 0]], ['B', 'Bodega 2', [5, 1.5, 0]]];

export class Partida {
  constructor(juego, opciones) {
    this.j = juego;
    this.modo = MODOS[opciones.modo] ? opciones.modo : 'equipos';
    this.dif = DIFICULTAD[opciones.dificultad] || DIFICULTAD.normal;
    this.p = new Map();
    this.sig = 0;
    this.terminada = false; this.ganador = '';
    this.marcador = { puente: 0, proa: 0 };
    this.ruidos = [];
    this.bases = []; this.sitios = []; this.bomba = {}; this.ronda = 0; this.rondas = { puente: 0, proa: 0 }; this.atacantes = 'proa';
    this.cajas = []; this._puntosT = 0;
    this.onBaja = null; this.onImpacto = null; this.onFin = null; this.onAviso = null;
    this.espejo = !!opciones.espejo;
    const conEq = MODOS[this.modo].equipos;
    const j = juego.jugador;
    j.cid = this._agregar('jugador', opciones.nombre || 'Marinero', conEq ? (opciones.equipo || 'puente') : '', j, opciones.cid);
    const n = this.espejo ? 0 : opciones.bots;
    for (let i = 0; i < n; i++) {
      const eq = conEq ? (i < Math.floor(n / 2) ? 'puente' : 'proa') : '';
      const b = new Bot(juego, this.sig, NOMBRES[i % NOMBRES.length], eq);
      this._agregar('bot', b.nombre, eq, b);
    }
    const t = { todos: [30, 360], equipos: [30, 480], conquista: [200, 600], bomba: [4, 0] }[this.modo];
    this.meta = t[0]; this.tiempo = t[1];
    for (const v of this.p.values()) if (v.tipo === 'bot') v.nodo.vestir(this);
    if (this.modo === 'conquista') this._armarBases();
    if (this.modo === 'bomba') { this._armarSitios(); if (!this.espejo) this._rondaBomba(true); }
    else { this._armarCajas(); if (!this.espejo) for (const c of this.p.keys()) this._reaparecer(c); }
    if (!this.espejo) setTimeout(() => this.aviso(MODOS[this.modo].nombre + (conEq ? ` · jugás en ${EQUIPOS[this.p.get(j.cid).equipo].nombre}` : '')), 300);
  }

  aviso(t) { this.onAviso?.(t); this.j.red?.difundirAviso?.(t); }

  _agregar(tipo, nombre, equipo, nodo, cid) {
    const c = cid ?? this.sig++;
    if (cid !== undefined) this.sig = Math.max(this.sig, cid + 1);
    this.p.set(c, { tipo, nombre, equipo, nodo, vida: 100, vivo: true, bajas: 0, muertes: 0, puntos: 0, ultimoDano: 0, reaparecerT: 0 });
    return c;
  }
  colorDe(c) { const eq = this.p.get(c)?.equipo; return eq ? EQUIPOS[eq].color : [0.85, 0.85, 0.85]; }
  esEnemigo(a, b) {
    if (a === b) return false;
    const ea = this.p.get(a)?.equipo, eb = this.p.get(b)?.equipo;
    return !ea || ea !== eb;
  }
  enemigosDe(c) { const r = []; for (const [k, v] of this.p) if (v.vivo && this.esEnemigo(c, k)) r.push(k); return r; }
  pechoDe(c) { return this.p.get(c).nodo.pecho(); }
  velocidadDe(c) { const n = this.p.get(c)?.nodo; return n ? Math.hypot(n.vel[0], n.vel[2]) : 0; }

  _lado(eq) {
    let r;
    if (this.modo === 'bomba') r = eq === this.atacantes ? [22, 55] : [-45, -10];
    else if (eq === 'puente') r = [-75, -25];
    else if (eq === 'proa') r = [20, 66];
    else return null;
    return p => p[0] > r[0] && p[0] < r[1];
  }

  puntoAparicion(c) {
    const v = this.p.get(c), nav = this.j.nav;
    if (this.modo === 'conquista') {
      const mias = this.bases.filter(b => b.dueno === v.equipo);
      if (mias.length) return nav.cercaDe(mias[Math.floor(Math.random() * mias.length)].pos, 9);
    }
    const filtroEq = this._lado(v.equipo);
    let mejor = null, mejorD = -1;
    for (let k = 0; k < 10; k++) {
      const q = nav.aleatorio(p => p[1] > 10 && (!filtroEq || filtroEq(p)));
      let dmin = 1e9;
      for (const e of this.enemigosDe(c)) dmin = Math.min(dmin, dist(q, this.p.get(e).nodo.pos));
      if (dmin > mejorD) { mejorD = dmin; mejor = q; }
    }
    return mejor;
  }

  _reaparecer(c) {
    const v = this.p.get(c);
    const pos = this.puntoAparicion(c);
    v.vida = 100; v.vivo = true;
    if (v.tipo === 'jugador') {
      const centro = [-8 - pos[0], 0, -pos[2]];
      v.nodo.aparecer(pos, Math.atan2(-centro[0], -centro[2]));
      this.j.arma.reiniciar();
    } else if (v.tipo === 'bot') v.nodo.reaparecer(pos);
    else this.j.red?.ordenarAparecer(c, pos);
  }

  objetivoDe(b) {
    const nav = this.j.nav;
    if (this.modo === 'conquista') {
      let mejor = null, md = 1e9;
      for (const base of this.bases) {
        if (base.dueno === b.equipo && base.quien !== 'disputa') continue;
        const d = dist(b.pos, base.pos) + Math.random() * 25;
        if (d < md) { md = d; mejor = base.pos; }
      }
      if (mejor) return nav.cercaDe(mejor, 4);
    }
    if (this.modo === 'bomba' && this.bomba.activa) {
      const plantada = this.bomba.plantada;
      if (b.equipo === this.atacantes) return plantada ? nav.cercaDe(this.bomba.pos, 6) : this.sitios[this.bomba.sitioAtaque].pos;
      if (plantada) return this.bomba.pos;
      return nav.cercaDe(this.sitios[b.cid % this.sitios.length].pos, 7);
    }
    if (this.modo === 'equipos') {
      const otro = b.equipo === 'puente' ? 'proa' : 'puente';
      const r = Math.random();
      if (r < 0.35) return nav.aleatorio(p => p[0] > -35 && p[0] < 25);
      if (r < 0.6) return nav.aleatorio(this._lado(otro));
    }
    const tiro = this._tiroReciente(b);
    if (tiro && (this.modo !== 'todos' || Math.random() < 0.7)) return nav.cercaDe(tiro, 8);
    return nav.aleatorio();
  }

  _tiroReciente(b) {
    const ahora = performance.now() / 1000;
    let mejor = null, md = 1e9;
    for (const r of this.ruidos) {
      if (ahora - r.t > 10 || r.c === b.cid || !this.esEnemigo(b.cid, r.c)) continue;
      const d = dist(r.p, b.pos);
      if (d < 70 && d < md) { md = d; mejor = r.p; }
    }
    return mejor;
  }

  ruidoDisparo(c, pos) {
    this.ruidos.push({ c, p: pos, t: performance.now() / 1000 });
    if (this.ruidos.length > 40) this.ruidos.shift();
    for (const [k, v] of this.p) if (v.tipo === 'bot' && v.vivo && this.esEnemigo(k, c) && dist(v.nodo.pos, pos) < 35) {
      if (Math.random() < 0.6) v.nodo.alertar(c, pos);
    }
  }

  danar(victima, cuanto, atacante, donde, cabeza) {
    if (this.terminada || !this.p.has(victima) || this.espejo) return;
    const v = this.p.get(victima);
    if (!v.vivo) return;
    if (atacante !== -1 && this.p.has(atacante) && !this.esEnemigo(atacante, victima)) return;
    v.vida -= cuanto;
    v.ultimoDano = performance.now() / 1000;
    if (v.tipo === 'bot' && atacante !== -1) v.nodo.alertar(atacante, this.pechoDe(atacante));
    if (v.tipo === 'jugador' && atacante !== -1) { v.nodo.herido(cuanto, this.pechoDe(atacante)); this.j.hud?.danio(this.pechoDe(atacante)); }
    if (v.tipo === 'remoto') this.j.red?.avisarDano(victima, cuanto, atacante !== -1 ? this.pechoDe(atacante) : donde);
    const mato = v.vida <= 0;
    if (atacante === this.j.jugador.cid) this.onImpacto?.(cabeza, mato);
    else if (this.p.get(atacante)?.tipo === 'remoto') this.j.red?.avisarImpacto(atacante, cabeza, mato);
    if (mato) this._matar(victima, atacante, cabeza);
  }

  _matar(victima, atacante, cabeza) {
    const v = this.p.get(victima);
    v.vivo = false; v.muertes++; v.reaparecerT = this.modo === 'bomba' ? Infinity : 4;
    v.nodo.morir();
    let nomA = 'el mar', colA = [0.7, 0.8, 0.9];
    if (atacante !== -1 && this.p.has(atacante)) {
      const a = this.p.get(atacante);
      a.bajas++; a.puntos += 100 + (cabeza ? 25 : 0);
      nomA = a.nombre; colA = this.colorDe(atacante);
      if (a.equipo && this.modo === 'equipos') this.marcador[a.equipo]++;
    }
    const b = { asesino: nomA, colA, victima: v.nombre, colV: this.colorDe(victima), cabeza, cv: victima, ca: atacante };
    this.mostrarBaja(b);
    this.j.red?.difundirBaja(b);
    this._revisarFin();
  }

  mostrarBaja(b) {
    const yo = this.j.jugador.cid;
    this.onBaja?.({ ...b, mia: b.ca === yo, yo: b.cv === yo });
  }

  _revisarFin() {
    if (this.terminada) return;
    if (this.modo === 'todos') { for (const v of this.p.values()) if (v.bajas >= this.meta) return this._fin(v.nombre); }
    else if (this.modo === 'equipos') { for (const eq of ['puente', 'proa']) if (this.marcador[eq] >= this.meta) return this._fin(EQUIPOS[eq].nombre); }
    else if (this.modo === 'bomba') this._revisarRonda();
  }

  _fin(quien) { if (this.terminada) return; this.terminada = true; this.ganador = quien; this.onFin?.(quien); this.j.red?.difundirFin(quien); }

  actualizar(dt) {
    if (this.espejo) {
      for (const v of this.p.values()) if (v.tipo !== 'jugador') v.nodo.actualizar?.(dt);
      if (this.modo !== 'bomba') this._pasoCajas(dt);
      return;
    }
    if (!this.terminada && this.modo !== 'bomba') {
      this.tiempo -= dt;
      if (this.tiempo <= 0) {
        this.tiempo = 0;
        if (this.modo === 'todos') this._fin([...this.p.values()].sort((a, b) => b.bajas - a.bajas)[0].nombre);
        else this._fin(this.marcador.puente === this.marcador.proa ? 'Empate' : EQUIPOS[this.marcador.puente > this.marcador.proa ? 'puente' : 'proa'].nombre);
      }
    }
    const ahora = performance.now() / 1000;
    for (const [c, v] of this.p) {
      if (v.vivo && v.vida < 100 && ahora - v.ultimoDano > 5) v.vida = Math.min(100, v.vida + 22 * dt);
      if (!v.vivo && !this.terminada && v.reaparecerT < 1e8) {
        v.reaparecerT -= dt;
        const ya = (v.tipo === 'jugador' && this.j.quiereReaparecer || v.tipo === 'remoto' && v.nodo.quiereReaparecer) && v.reaparecerT < 2.8;
        if (v.reaparecerT <= 0 || ya) {
          if (v.tipo === 'jugador') this.j.quiereReaparecer = false;
          if (v.tipo === 'remoto') v.nodo.quiereReaparecer = false;
          this._reaparecer(c);
        }
      }
      if (v.tipo !== 'jugador') v.nodo.actualizar(dt);
      if (v.tipo === 'remoto' && v.vivo && v.nodo.pos[1] < 0.5 && v.nodo.pos[1] > -20) this.danar(c, 1000, -1, v.nodo.pos, false);
    }
    if (this.terminada) return;
    if (this.modo === 'conquista') this._pasoBases(dt);
    if (this.modo === 'bomba') this._pasoBomba(dt);
    this._pasoCajas(dt);
  }

  // ---------- Conquista ----------
  _armarBases() {
    for (const b of this.j.mundo.datos.bases || []) {
      const pos = this.j.nav.cercano(b.p, 6)?.p || b.p;
      const dueno = pos[0] < -30 ? 'puente' : (pos[0] > 40 ? 'proa' : '');
      this.bases.push({ id: b.id, nombre: b.name, pos, dueno, prog: dueno ? 1 : 0, quien: '', nodo: this._bandera(pos, b.id) });
    }
    this.pintarBases();
  }

  _pasoBases(dt) {
    for (const b of this.bases) {
      const cuenta = { puente: 0, proa: 0 };
      for (const [c, v] of this.p) {
        if (!v.vivo || !v.equipo) continue;
        const p = this.pechoDe(c);
        if (Math.hypot(p[0] - b.pos[0], p[2] - b.pos[2]) < 6 && Math.abs(p[1] - b.pos[1]) < 3) cuenta[v.equipo]++;
      }
      const ataca = cuenta.puente > cuenta.proa ? 'puente' : (cuenta.proa > cuenta.puente ? 'proa' : '');
      b.quien = cuenta.puente > 0 && cuenta.proa > 0 ? 'disputa' : ataca;
      if (ataca && ataca !== b.dueno) {
        b.prog -= dt / 6 * Math.min(3, Math.abs(cuenta.puente - cuenta.proa));
        if (b.prog <= 0) {
          b.prog = 0;
          b.dueno = b.dueno === '' ? ataca : '';
          if (b.dueno) this.aviso(`🚩 ${EQUIPOS[ataca].nombre} tomó la base ${b.id} (${b.nombre})`);
          this.pintarBases();
        }
      } else if (ataca && ataca === b.dueno) b.prog = Math.min(1, b.prog + dt / 6);
    }
    this._puntosT += dt;
    if (this._puntosT >= 4) {
      this._puntosT = 0;
      for (const b of this.bases) if (b.dueno) this.marcador[b.dueno] += 1;
      for (const eq of ['puente', 'proa']) if (this.marcador[eq] >= this.meta) return this._fin(EQUIPOS[eq].nombre);
    }
  }

  pintarBases() {
    for (const b of this.bases) {
      const c = b.dueno ? EQUIPOS[b.dueno].color : [0.85, 0.85, 0.85];
      if (b._pintado === b.dueno) continue;
      b._pintado = b.dueno;
      b.nodo.tela.material.diffuseColor = new Color3(...c);
      b.nodo.aro.material.emissiveColor = new Color3(...c);
      b.nodo.letra.material.emissiveColor = new Color3(...c);
    }
  }

  _bandera(pos, letra) {
    const sc = this.j.scene;
    const n = new TransformNode('base' + letra, sc); n.position.set(...pos);
    const mastil = MeshBuilder.CreateCylinder('mastil', { height: 3, diameter: 0.06, tessellation: 8 }, sc);
    mastil.parent = n; mastil.position.y = 1.5; mastil.material = this._mat([0.7, 0.7, 0.7]);
    const tela = MeshBuilder.CreateBox('tela', { width: 0.9, height: 0.55, depth: 0.02 }, sc);
    tela.parent = n; tela.position.set(0.47, 2.65, 0); tela.material = this._mat([0.85, 0.85, 0.85]);
    const aro = MeshBuilder.CreateTorus('aro', { diameter: 11.8, thickness: 0.2, tessellation: 48 }, sc);
    aro.parent = n; aro.position.y = 0.06;
    const am = new StandardMaterial('aroM', sc); am.disableLighting = true; am.alpha = 0.55; am.emissiveColor = new Color3(1, 1, 1); aro.material = am;
    const l = this._cartel(letra, 1.1); l.parent = n; l.position.y = 3.5;
    for (const m of [mastil, tela, aro]) m.isPickable = false;
    return { n, tela, aro, letra: l };
  }

  _mat(c) {
    const m = new StandardMaterial('pm', this.j.scene); m.diffuseColor = new Color3(...c); m.specularColor = new Color3(0.1, 0.1, 0.1);
    m.emissiveColor = new Color3(c[0] * 0.3, c[1] * 0.3, c[2] * 0.3);
    return m;
  }

  _cartel(texto, tam, color = [1, 1, 1]) {
    const sc = this.j.scene;
    const tex = new DynamicTexture('cartel', { width: 128, height: 128 }, sc, true);
    tex.hasAlpha = true;
    const cx = tex.getContext(); cx.clearRect(0, 0, 128, 128);
    cx.font = 'bold 96px system-ui, sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.lineWidth = 12; cx.strokeStyle = 'rgba(0,0,0,0.75)'; cx.strokeText(texto, 64, 68);
    cx.fillStyle = '#fff'; cx.fillText(texto, 64, 68); tex.update();
    const m = new StandardMaterial('cartelM', sc); m.diffuseTexture = tex; m.useAlphaFromDiffuseTexture = true; m.disableLighting = true;
    m.emissiveColor = new Color3(...color); m.backFaceCulling = false;
    const p = MeshBuilder.CreatePlane('cartel', { size: tam }, sc);
    p.material = m; p.billboardMode = 7; p.renderingGroupId = 1; p.isPickable = false;
    return p;
  }

  // ---------- Buscar y destruir ----------
  _armarSitios() {
    const sc = this.j.scene, nav = this.j.nav;
    for (const [id, nombre, p0] of SITIOS) {
      let pos = nav.cercano(p0, 6)?.p || p0;
      if (!nav.conectado(pos)) {
        let mejor = pos, md = 1e9;
        for (let i = 0; i < 400; i++) { const q = nav.aleatorio(); if (Math.abs(q[1] - pos[1]) > 1.5) continue; const d = dist(q, p0); if (d < md) { md = d; mejor = q; } }
        pos = mejor;
      }
      const pad = MeshBuilder.CreateCylinder('sitio' + id, { height: 0.04, diameter: 2.8, tessellation: 32 }, sc);
      pad.position.set(pos[0], pos[1] + 0.03, pos[2]); pad.material = this._mat([0.5, 0.1, 0.08]); pad.isPickable = false;
      const l = this._cartel(id, 1.3, [1, 0.5, 0.4]); l.position.set(pos[0], pos[1] + 2.4, pos[2]);
      this.sitios.push({ id, nombre, pos });
    }
  }

  _rondaBomba(primera) {
    if (!primera) this.atacantes = this.atacantes === 'proa' ? 'puente' : 'proa';
    this.ronda++;
    this.bomba = { activa: true, plantada: false, pos: [0, 0, 0], mecha: 40, tiempo: 150, sitioAtaque: Math.floor(Math.random() * 2), prog: 0, desact: 0, nodo: null, quien: -1 };
    for (const [c, v] of this.p) { v.reaparecerT = Infinity; this._reaparecer(c); }
    const yo = this.p.get(this.j.jugador.cid).equipo === this.atacantes;
    this.onAviso?.(`💣 Ronda ${this.ronda}: ${yo ? 'atacás. Plantá la carga en A o B (mantené E).' : 'defendés A y B.'}`);
    this.j.red?.difundirAviso?.(`💣 Ronda ${this.ronda}: ataca ${EQUIPOS[this.atacantes].nombre}.`);
  }

  _sitioEn(pos) {
    for (let i = 0; i < this.sitios.length; i++) { const s = this.sitios[i].pos; if (Math.hypot(pos[0] - s[0], pos[2] - s[2]) < 2.2 && Math.abs(pos[1] - s[1]) < 2.2) return i; }
    return -1;
  }

  _quiereAccion(v) {
    if (v.tipo === 'jugador') return this.j.accionPresionada;
    if (v.tipo === 'remoto') return !!v.nodo.accion;
    return false;
  }

  _pasoBomba(dt) {
    const B = this.bomba;
    if (!B.activa) return;
    B.tiempo = Math.max(0, B.tiempo - dt);
    const defensores = this.atacantes === 'proa' ? 'puente' : 'proa';
    if (!B.plantada) {
      if (B.tiempo <= 0) return this._finRonda(defensores, 'se acabó el tiempo');
      let alguien = false;
      for (const [c, v] of this.p) {
        if (!v.vivo || v.equipo !== this.atacantes) continue;
        const en = this._sitioEn(this.pechoDe(c));
        const quiere = v.tipo === 'bot' ? (en !== -1 && !v.nodo.ve) : this._quiereAccion(v);
        if (v.tipo === 'bot') v.nodo.accion = en !== -1 && quiere ? 'plantar' : '';
        if (en !== -1 && quiere) {
          alguien = true;
          B.prog += dt / 4; B.quien = c;
          if (B.prog >= 1) return this._plantar(en, c);
          break;
        }
      }
      if (!alguien) B.prog = Math.max(0, B.prog - dt);
    } else {
      B.mecha -= dt;
      if (B.nodo) B.nodo.material.emissiveColor.set(Math.sin(performance.now() / (60 + B.mecha * 12)) > 0 ? 1 : 0.1, 0, 0);
      if (B.mecha <= 0) return this._explotar();
      let alguien = false;
      for (const [c, v] of this.p) {
        if (!v.vivo || v.equipo === this.atacantes) continue;
        if (dist(this.pechoDe(c), add(B.pos, [0, 1, 0])) > 2.2) { if (v.tipo === 'bot') v.nodo.accion = ''; continue; }
        const quiere = v.tipo === 'bot' ? !v.nodo.ve : this._quiereAccion(v);
        if (v.tipo === 'bot') v.nodo.accion = quiere ? 'desactivar' : '';
        if (quiere) {
          alguien = true;
          B.desact += dt / 6; B.quien = c;
          if (B.desact >= 1) { this.aviso('✅ Carga desactivada'); return this._finRonda(defensores, 'desactivaron la carga'); }
          break;
        }
      }
      if (!alguien) B.desact = Math.max(0, B.desact - dt * 0.5);
    }
  }

  _plantar(i, c) {
    const B = this.bomba;
    B.plantada = true; B.pos = this.sitios[i].pos; B.sitioAtaque = i; B.prog = 0;
    for (const v of this.p.values()) if (v.tipo === 'bot') { v.nodo.accion = ''; v.nodo.objetivoT = 0; }
    this.ponerCarga(B.pos);
    this.j.sonido.reproducir('recarga', B.pos, -2, 0.7);
    this.aviso(`💣 ${this.p.get(c).nombre} plantó la carga en ${this.sitios[i].id} · 40 s`);
  }

  ponerCarga(pos) {
    const B = this.bomba;
    B.nodo?.dispose();
    if (!pos) { B.nodo = null; return; }
    const caja = MeshBuilder.CreateBox('carga', { width: 0.35, height: 0.18, depth: 0.25 }, this.j.scene);
    caja.position.set(pos[0], pos[1] + 0.1, pos[2]);
    caja.material = this._mat([0.25, 0.22, 0.15]); caja.isPickable = false;
    B.nodo = caja;
  }

  explosion(pos) {
    const luz = new PointLight('boom', new Vector3(pos[0], pos[1] + 1.5, pos[2]), this.j.scene);
    luz.diffuse = new Color3(1, 0.6, 0.3); luz.range = 25; luz.intensity = 12;
    const t0 = performance.now();
    const obs = this.j.scene.onBeforeRenderObservable.add(() => { const k = (performance.now() - t0) / 1200; luz.intensity = Math.max(0, 12 * (1 - k)); if (k >= 1) { luz.dispose(); this.j.scene.onBeforeRenderObservable.remove(obs); } });
    this.j.sonido.reproducir('fusil_disparo', pos, 10, 0.35);
  }

  _explotar() {
    const pos = this.bomba.pos;
    for (const [c, v] of this.p) if (v.vivo && dist(this.pechoDe(c), pos) < 14) this.danar(c, 300, -1, pos, false);
    this.explosion(pos);
    this.j.red?.difundirExplosion(pos);
    this._finRonda(this.atacantes, 'explotó la carga');
  }

  _revisarRonda() {
    const B = this.bomba;
    if (!B.activa) return;
    const vivos = { puente: 0, proa: 0 };
    for (const v of this.p.values()) if (v.vivo && v.equipo) vivos[v.equipo]++;
    const def = this.atacantes === 'proa' ? 'puente' : 'proa';
    if (vivos[this.atacantes] === 0 && !B.plantada) this._finRonda(def, 'eliminaron a los atacantes');
    else if (vivos[def] === 0) this._finRonda(this.atacantes, 'eliminaron a los defensores');
  }

  _finRonda(eq, por) {
    const B = this.bomba;
    if (!B.activa) return;
    B.activa = false;
    this.rondas[eq]++;
    this.marcador = { ...this.rondas };
    this.ponerCarga(null);
    for (const v of this.p.values()) if (v.tipo === 'bot') v.nodo.accion = '';
    this.aviso(`Ronda para ${EQUIPOS[eq].nombre}: ${por}`);
    if (this.rondas[eq] >= this.meta) return this._fin(EQUIPOS[eq].nombre);
    setTimeout(() => { if (!this.terminada) this._rondaBomba(false); }, 4000);
  }

  // ---------- Cajas de munición ----------
  _armarCajas() {
    const m = this._mat([0.22, 0.26, 0.16]);
    for (let i = 0; i < 10; i++) {
      const pos = this.j.nav.aleatorio();
      const n = MeshBuilder.CreateBox('caja', { width: 0.6, height: 0.32, depth: 0.36 }, this.j.scene);
      n.position.set(pos[0], pos[1] + 0.16, pos[2]); n.material = m; n.isPickable = false;
      this.cajas.push({ n, pos, espera: 0 });
    }
  }

  _pasoCajas(dt) {
    const j = this.j.jugador;
    for (const c of this.cajas) {
      if (c.espera > 0) { c.espera -= dt; c.n.setEnabled(c.espera <= 0); continue; }
      if (this.p.get(j.cid)?.vivo && dist(j.pos, c.pos) < 1.3 && this.j.arma.reserva < 240) {
        this.j.arma.reserva = Math.min(240, this.j.arma.reserva + 90);
        c.espera = 25; c.n.setEnabled(false);
        this.j.sonido.reproducir('recarga', c.pos, -6, 1.3);
        this.onAviso?.('+90 balas');
      }
    }
  }

  // ---------- Disparos ----------
  impactoPersonaje(o, dir, maxT, excluir) {
    let mejor = null;
    for (const [c, v] of this.p) {
      if (c === excluir || !v.vivo) continue;
      const n = v.nodo;
      const t = rayoCapsula(o, dir, n.pos, 0.36, n.alto);
      if (t !== null && t < maxT && (!mejor || t < mejor.t)) mejor = { t, c };
    }
    return mejor;
  }

  // Disparo de cualquier participante (jugador local o remoto, resuelto en el anfitrión).
  disparo(cid, o, dir, datos) {
    const muro = this.j.mundo.rayo(o, dir, 250);
    const maxT = muro ? muro.t : 250;
    const per = this.impactoPersonaje(o, dir, maxT, cid);
    const fin = per ? add(o, scale(dir, per.t)) : (muro ? muro.p : add(o, scale(dir, 250)));
    if (per) {
      const n = this.p.get(per.c).nodo;
      const alto = fin[1] - n.pos[1], ag = n.agachado;
      const cabeza = alto > (ag ? 1.05 : 1.47), piernas = alto < (ag ? 0.45 : 0.85);
      let dano = cabeza ? datos.cabeza : (piernas ? datos.piernas : datos.dano);
      if (per.t > 35) dano *= Math.max(0.7, Math.min(1, 1 - (per.t - 35) / 120));
      if (this.esEnemigo(cid, per.c)) this.danar(per.c, dano, cid, fin, cabeza);
      this.j.sonido.reproducir('impacto_cuerpo', fin, -2);
      this.j.efectos?.sangre(fin);
    } else if (muro) {
      this.j.efectos?.marca(muro.p, muro.n);
      this.j.sonido.reproducir('impacto_chapa', muro.p, -6);
    }
    this.ruidoDisparo(cid, o);
    return { fin, muro: !per && muro ? { p: muro.p, n: muro.n } : null };
  }

  disparoJugador(o, dir, datos) {
    const j = this.j.jugador;
    const boca = add(o, add(scale(j.derecha(), 0.12), [0, -0.1, 0]));
    if (this.espejo) { // invitado: el anfitrión decide el daño; acá sólo efectos
      const muro = this.j.mundo.rayo(o, dir, 250);
      const per = this.impactoPersonaje(o, dir, muro ? muro.t : 250, j.cid);
      const fin = per ? add(o, scale(dir, per.t)) : (muro ? muro.p : add(o, scale(dir, 250)));
      this.j.efectos?.trazadora(boca, fin, true);
      if (!per && muro) this.j.efectos?.marca(muro.p, muro.n);
      this.j.red?.enviarDisparo(o, dir, this.j.arma.tipo);
      return;
    }
    const r = this.disparo(j.cid, o, dir, datos);
    this.j.efectos?.trazadora(boca, r.fin, true);
    this.j.red?.difundirDisparo(j.cid, boca, r.fin, r.muro);
  }

  golpe(cid) {
    const n = this.p.get(cid).nodo, o = n.ojos(), f = n.frente();
    for (const c of this.enemigosDe(cid)) {
      const t = this.pechoDe(c), a = sub(t, o), d = Math.hypot(...a);
      if (d > 2.3 || dot(f, norm(a)) < 0.55) continue;
      const m = this.p.get(c).nodo;
      const espalda = (-Math.sin(m.yaw) * a[0] - Math.cos(m.yaw) * a[2]) / d > 0.3;
      this.danar(c, espalda ? 150 : 55, cid, t, false);
      this.j.sonido.reproducir('impacto_cuerpo', t, 0, 0.8);
      return;
    }
    const h = this.j.mundo.rayo(o, f, 1.8);
    if (h) this.j.sonido.reproducir('impacto_chapa', h.p, -4, 0.7);
  }

  golpeJugador() {
    if (this.espejo) { this.j.red?.enviarGolpe(); return; }
    this.golpe(this.j.jugador.cid);
  }

  tabla() {
    return [...this.p.entries()].map(([c, v]) => ({ c, ...v })).sort((a, b) => b.puntos - a.puntos || b.bajas - a.bajas);
  }
}

// Rayo contra cápsula vertical (pies en base, radio r, alto h). Devuelve t o null.
export function rayoCapsula(o, d, base, r, h) {
  const a = [base[0], base[1] + r, base[2]], b = [base[0], base[1] + h - r, base[2]];
  let mejor = null;
  const ox = o[0] - a[0], oz = o[2] - a[2];
  const A = d[0] * d[0] + d[2] * d[2], B = 2 * (ox * d[0] + oz * d[2]), C = ox * ox + oz * oz - r * r;
  if (A > 1e-9) {
    const disc = B * B - 4 * A * C;
    if (disc >= 0) {
      const t = (-B - Math.sqrt(disc)) / (2 * A);
      if (t > 0) { const y = o[1] + d[1] * t; if (y >= a[1] && y <= b[1]) mejor = t; }
    }
  }
  for (const c of [a, b]) {
    const oc = sub(o, c), bb = dot(oc, d), cc = dot(oc, oc) - r * r, disc = bb * bb - cc;
    if (disc >= 0) { const t = -bb - Math.sqrt(disc); if (t > 0 && (mejor === null || t < mejor)) mejor = t; }
  }
  return mejor;
}
