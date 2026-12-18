// OBT 12.000 · Shooter a bordo — versión Babylon.js
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression.js';
import '@babylonjs/loaders/glTF/2.0/index.js';
import '@babylonjs/core/Animations/animatable.js';
import '@babylonjs/core/Rendering/depthRendererSceneComponent.js';
import '@babylonjs/core/Shaders/default.fragment.js';
import '@babylonjs/core/Shaders/default.vertex.js';
import '@babylonjs/core/Engines/Extensions/engine.rawTexture.js';
import '@babylonjs/core/Meshes/instancedMesh.js';
import { crearMotor, materialBuque } from './motor.js';
import { Mundo, sub, norm, dot, len } from './mundo.js';
import { Nav } from './nav.js';
import { Entrada } from './entrada.js';
import { Jugador } from './jugador.js';
import { Arma } from './arma.js';
import { Fabrica } from './personajes.js';
import { Partida, MODOS, DIFICULTAD } from './partida.js';
import { Hud } from './hud.js';
import { Sonido } from './sonido.js';
import { Efectos } from './efectos.js';
import { Red } from './red.js';

const VERSION = '2.0.0';
const BASE = './assets/';
MeshoptCompression.Configuration = { decoder: { url: './lib/meshopt_decoder.js' } };

const PRED = {
  nombre: 'Marinero', modo: 'equipos', dificultad: 'normal', bots: 11, sensPC: 1.0, sensTactil: 1.0, sensApuntar: 1.0,
  asistencia: true, invertirY: false, calidad: 'alta', fov: 78, verFps: false,
};

function leerAjustes() {
  let a = { ...PRED };
  try { a = { ...a, ...JSON.parse(localStorage.getItem('obt12000') || '{}') }; } catch {}
  const tactil = matchMedia('(pointer: coarse)').matches;
  if (!localStorage.getItem('obt12000') && tactil) { a.calidad = 'media'; a.bots = 7; }
  const q = new URLSearchParams(location.search);
  for (const k of ['modo', 'dificultad', 'calidad']) if (q.get(k)) a[k] = q.get(k);
  if (q.get('bots')) a.bots = +q.get('bots');
  if (q.get('nombre')) a.nombre = q.get('nombre');
  return a;
}
function guardarAjustes(a) { try { localStorage.setItem('obt12000', JSON.stringify(a)); } catch {} }

class Juego {
  constructor() {
    this.ajustes = leerAjustes();
    this.canvas = document.getElementById('lienzo');
    this.q = new URLSearchParams(location.search);
  }

  async cargar(progreso) {
    const a = this.ajustes;
    const { engine, scene, camara, sol, sombras, mar } = crearMotor(this.canvas, a.calidad);
    Object.assign(this, { engine, scene, camara, sol, sombras, mar });
    scene.setRenderingAutoClearDepthStencil(1, true, true, false);
    camara.fov = a.fov * Math.PI / 180;
    this.fovActual = camara.fov;
    progreso(0.05, 'Datos del buque');
    const [col, navd] = await Promise.all([
      fetch('./datos/colisiones.json').then(r => r.json()),
      fetch('./datos/navegacion.json').then(r => r.json()),
    ]);
    this.mundo = new Mundo(col);
    progreso(0.12, 'Paredes del buque');
    try {
      const r = await fetch('./datos/paredes.bin.gz');
      const crudo = 'DecompressionStream' in window ? await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : null;
      if (crudo) this.mundo.cargarParedes(crudo);
    } catch (err) { console.warn('sin paredes del modelo', err); }
    this.nav = new Nav(navd, this.mundo.escalas);
    progreso(0.25, 'Modelo del buque (5 MB)');
    const buque = await LoadAssetContainerAsync(BASE + 'buque.glb', scene, {
      pluginOptions: { gltf: { onProgress: undefined } },
      onProgress: ev => { if (ev.lengthComputable) progreso(0.25 + 0.55 * ev.loaded / ev.total, 'Modelo del buque'); },
    });
    buque.addAllToScene();
    const mat = materialBuque(scene);
    if (this.q.get('cull') === '0') mat.backFaceCulling = false;
    for (const m of buque.meshes) {
      if (!m.getTotalVertices || !m.getTotalVertices()) continue;
      m.isPickable = false;
      m.doNotSyncBoundingInfo = true;
      if (m.name.startsWith('Buque')) {
        m.material = mat;
        if (this.q.get('cull') === 'cw') m.sideOrientation = 0;
        m.receiveShadows = true;
        sombras?.addShadowCaster(m, false);
      } else if (m.name.startsWith('Vidrios')) {
        m.material.alpha = 0.35; m.hasVertexAlpha = false;
      }
      m.freezeWorldMatrix();
    }
    progreso(0.85, 'Tripulación');
    this.fabrica = new Fabrica();
    await this.fabrica.cargar(scene, BASE);
    progreso(0.95, 'Sonidos');
    this.sonido = new Sonido(BASE + 'snd/');
    this.efectos = new Efectos(scene);
    progreso(1, 'Listo');
  }

  empezar(extra = {}) {
    const a = this.ajustes;
    const capaTactil = document.getElementById('tactil');
    this.entrada ??= new Entrada(this.canvas, a, capaTactil);
    this.entrada.onMenu = () => this.salir();
    this.jugador = new Jugador(this);
    this.arma ??= new Arma(this);
    this.partida = new Partida(this, { modo: a.modo, dificultad: a.dificultad, bots: a.bots, nombre: a.nombre, ...extra });
    this.hud = new Hud(this, document.getElementById('hud'), this.entrada.esTactil ? capaTactil : null);
    this.partida.onImpacto = (c, m) => this.hud.impacto(c, m);
    this.partida.onBaja = b => this.hud.baja(b);
    this.partida.onFin = q => this.hud.fin(q);
    this.partida.onAviso = t => this.hud.aviso(t);
    document.body.classList.add('jugando');
    document.body.classList.toggle('tactil', this.entrada.esTactil);
    this.sonido.iniciar();
    if (!this.entrada.esTactil) this.entrada.pedirBloqueo();
    this.entrada.onBloqueo = b => document.getElementById('pausa').hidden = b || this.partida.terminada || this.entrada.esTactil;
    if (!this._bucle) {
      this._bucle = true;
      this.engine.runRenderLoop(() => { if (!this._fondo) this.cuadro(); });
      this._seguirEnSegundoPlano();
      addEventListener('resize', () => this.engine.resize());
    }
  }

  cuadro() {
    const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
    if (this.partida) this.logica(dt);
    this.scene.render();
  }

  logica(dt) {
    {
      const e = this.entrada.leer(dt);
      if (e.cambiar) this.arma.cambiar(e.cambiar === 'Digit1' ? 'fusil' : e.cambiar === 'Digit2' ? 'pistola' : (this.arma.tipo === 'fusil' ? 'pistola' : 'fusil'));
      if (e.recargar) this.arma.recargar();
      if (e.golpe && this.jugador.vivo) this.arma.golpear();
      this.accionPresionada = e.accion && this.jugador.vivo;
      this.jugador.actualizar(dt, e);
      this.arma.actualizar(dt, e, this.jugador);
      this.partida.actualizar(dt);
      this.red?.tick(dt);
      const k = this.arma.factorFov || 0;
      this.fovActual = (this.ajustes.fov + (this.arma.datos.fov - this.ajustes.fov) * k) * Math.PI / 180;
      this.camara.fov = this.fovActual;
      this.jugador.aplicarCamara(this.camara);
      const cq = this.q.get('camara');
      if (cq) { const k = cq.split(',').map(Number); this.camara.position.set(k[0], k[1], k[2]); this.camara.setTarget(new Vector3(k[3], k[4], k[5])); this.arma.soporte.setEnabled(false); this.arma.brazos.raiz.setEnabled(false); }
      if (this.q.has('verbot')) {
        const b = [...this.partida.p.values()].filter(v => v.tipo === 'bot')[+this.q.get('verbot') || 0]?.nodo;
        if (b) { const f = [-Math.sin(b.yaw), 0, -Math.cos(b.yaw)], r = [Math.cos(b.yaw), 0, -Math.sin(b.yaw)];
          this.camara.position.set(b.pos[0] + f[0] * 2.6 + r[0] * 0.9, b.pos[1] + 1.55, b.pos[2] + f[2] * 2.6 + r[2] * 0.9);
          this.camara.setTarget(new Vector3(b.pos[0], b.pos[1] + 1.15, b.pos[2])); this.arma.soporte.setEnabled(false); this.arma.brazos.raiz.setEnabled(false); }
      }
      if (this.q.get('pos') && !this._posHecha) { this._posHecha = true; const k = this.q.get('pos').split(',').map(Number); this.jugador.aparecer(k, (+(this.q.get('yaw') || 0)) * Math.PI / 180); }
      this.sonido.escuchar(this.jugador.ojos(), this.jugador.frente());
      if (this.sombras?._seguir) {
        const p = this.jugador.pos;
        this.sol.position = new Vector3(p[0], p[1], p[2]).subtract(this.sol.direction.scale(40));
      }
      this.hud.actualizar(dt, e);
    }
  }

  // Si el anfitrión cambia de pestaña, el navegador frena requestAnimationFrame:
  // la lógica sigue con un temporizador (sin dibujar) para no congelar la sala.
  _seguirEnSegundoPlano() {
    document.addEventListener('visibilitychange', () => {
      clearInterval(this._fondo); this._fondo = null;
      if (document.hidden && this.red?.anfitrion && this.partida) {
        let t = performance.now();
        this._fondo = setInterval(() => { const a = performance.now(); this.logica(Math.min(0.1, (a - t) / 1000)); t = a; }, 50);
      }
    });
  }

  // Asistencia de mira (sólo táctil): fricción sobre el blanco + seguimiento al moverse.
  asistencia(dt, e, dy, dp) {
    if (!this.entrada.esTactil || !this.ajustes.asistencia || !this.jugador.vivo) return null;
    const j = this.jugador, o = j.ojos(), f = j.frente();
    let mejor = null, mejorA = 0.1; // ~6°
    for (const c of this.partida.enemigosDe(j.cid)) {
      const n = this.partida.p.get(c).nodo;
      const t = [n.pos[0], n.pos[1] + (n.agachado ? 0.8 : 1.3), n.pos[2]];
      const d = sub(t, o), L = len(d);
      if (L > 45) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, dot(norm(d), f))));
      const umbral = Math.max(0.05, Math.min(0.12, 1.4 / L));
      if (ang < umbral && ang < mejorA + 0.02 && this.mundo.visible(o, t)) { mejor = { c, t, L }; mejorA = ang; }
    }
    if (!mejor) { this._asisAnterior = null; return null; }
    // fricción: la mira se vuelve un 35 % más lenta sobre el blanco
    let ry = dy * 0.65, rp = dp * 0.65;
    // seguimiento: si me muevo (o se mueve el blanco), acompañar el 45 % del cambio angular del blanco
    const yawT = Math.atan2(-(mejor.t[0] - o[0]), -(mejor.t[2] - o[2]));
    const pitchT = Math.asin(Math.max(-1, Math.min(1, (mejor.t[1] - o[1]) / mejor.L)));
    const ant = this._asisAnterior;
    if (ant && ant.c === mejor.c && (Math.hypot(...e.mover) > 0.2 || this.partida.velocidadDe(mejor.c) > 0.5)) {
      let dYaw = yawT - ant.yaw; dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
      ry += dYaw * 0.45; rp += (pitchT - ant.pitch) * 0.45;
    }
    this._asisAnterior = { c: mejor.c, yaw: yawT, pitch: pitchT };
    return [ry, rp];
  }

  reiniciar() {
    location.reload();
  }
  salir() {
    document.exitPointerLock?.();
    location.href = location.pathname;
  }
}

// ---------- Menú ----------
async function iniciar() {
  const juego = new Juego();
  window.juego = juego;
  const a = juego.ajustes;
  const menu = document.getElementById('menu');
  const f = menu.querySelector('form');
  const opciones = (sel, obj, val) => { sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === val ? 'selected' : ''}>${v.nombre}</option>`).join(''); };
  opciones(f.modo, MODOS, a.modo);
  opciones(f.dificultad, DIFICULTAD, a.dificultad);
  f.nombre.value = a.nombre; f.bots.value = a.bots; f.calidad.value = a.calidad;
  f.sensPC.value = a.sensPC; f.sensTactil.value = a.sensTactil; f.sensApuntar.value = a.sensApuntar;
  f.fov.value = a.fov; f.asistencia.checked = a.asistencia; f.invertirY.checked = a.invertirY; f.verFps.checked = a.verFps;
  const etiquetas = () => {
    menu.querySelector('#vBots').textContent = f.bots.value;
    menu.querySelector('#vPC').textContent = (+f.sensPC.value).toFixed(2);
    menu.querySelector('#vTac').textContent = (+f.sensTactil.value).toFixed(2);
    menu.querySelector('#vAp').textContent = (+f.sensApuntar.value).toFixed(2);
    menu.querySelector('#vFov').textContent = f.fov.value + '°';
    menu.querySelector('#descModo').textContent = MODOS[f.modo.value].desc;
  };
  f.addEventListener('input', etiquetas); etiquetas();
  const carga = document.getElementById('carga');
  const barra = carga.querySelector('i'), texto = carga.querySelector('span');
  let cargado = null;
  const precargar = () => cargado ??= juego.cargar((p, t) => { barra.style.width = `${p * 100}%`; texto.textContent = t; });
  const calidadInicial = a.calidad;
  f.addEventListener('submit', async ev => {
    ev.preventDefault();
    Object.assign(a, {
      nombre: f.nombre.value.trim().slice(0, 18) || 'Marinero', modo: f.modo.value, dificultad: f.dificultad.value, bots: +f.bots.value,
      calidad: f.calidad.value, sensPC: +f.sensPC.value, sensTactil: +f.sensTactil.value, sensApuntar: +f.sensApuntar.value,
      fov: +f.fov.value, asistencia: f.asistencia.checked, invertirY: f.invertirY.checked, verFps: f.verFps.checked,
    });
    guardarAjustes(a);
    if (a.calidad !== calidadInicial && cargado) { location.reload(); return; }
    menu.hidden = true; carga.hidden = false;
    try { await precargar(); } catch (err) { texto.textContent = 'Error al cargar: ' + err.message; console.error(err); return; }
    if (document.fullscreenEnabled && matchMedia('(pointer: coarse)').matches) document.documentElement.requestFullscreen?.().catch(() => {});
    const rol = ev.submitter?.value || 'solo';
    if (rol === 'solo') { carga.hidden = true; juego.empezar(); return; }
    // Multijugador
    const sala = (f.sala.value || '').trim().toLowerCase();
    const red = new Red(juego, rol === 'crear' ? 'anfitrion' : 'invitado', rol === 'crear' ? null : sala);
    red.onEstado = t => { texto.textContent = t; juego.hud?.estadoRed?.(t); };
    barra.style.width = '100%';
    try {
      const b = await red.iniciar(a.nombre);
      juego.red = red;
      carga.hidden = true;
      if (red.anfitrion) { juego.empezar(); juego.hud.sala(red); }
      else { a.modo = b.modo; juego.empezar({ modo: b.modo, espejo: true, cid: b.cid, equipo: b.equipo }); red.poblar(b.lista); juego.hud.sala(red); }
    } catch (err) { texto.textContent = (red.estado && !red.estado.startsWith('Buscando') ? red.estado : 'No se pudo conectar: ' + err.message) + ' — recargá la página para volver al menú.'; console.error(err); }
  });
  document.getElementById('pausa').addEventListener('click', () => juego.entrada.pedirBloqueo());
  document.getElementById('version').textContent = 'v' + VERSION + ' · Babylon.js';
  const salaQ = new URLSearchParams(location.search).get('sala');
  if (salaQ) { f.sala.value = salaQ; menu.querySelector('#multi').open = true; menu.querySelector('#bUnirse').classList.add('destacado'); }
  const qq = new URLSearchParams(location.search);
  if (qq.has('auto')) f.requestSubmit(qq.get('auto') === 'crear' ? menu.querySelector('#bCrear') : qq.get('auto') === 'unirse' ? menu.querySelector('#bUnirse') : undefined);
}

iniciar();
