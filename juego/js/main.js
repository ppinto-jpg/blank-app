// Arranque, ciclo principal y paso del menú a la partida.
import { THREE, V, G, clamp, azarI, pasoRelojes, limpiarRelojes } from './base.js';
import { Juego } from './ajustes.js';
import { cargarTodo, Datos } from './carga.js';
import { construirMundo } from './fisica.js';
import { Navegacion } from './navegacion.js';
import { cargarTexturas, filtrarCielo, luzEn } from './materiales.js';
import { Barco } from './barco.js';
import { Ambiente } from './ambiente.js';
import { luces, part, calcos, textosVivos } from './efectos.js';
import { Jugador } from './jugador.js';
import { Partida } from './partida.js';
import { Dano } from './dano.js';
import { Red } from './red.js';
import { HUD } from './hud.js';
import { Tactil } from './tactil.js';
import { Sonido } from './sonido.js';
import { Explorador } from './explorador.js';
import { Menu } from './menu.js';
import { pasoMando } from './mando.js';
import { Guia } from './guia.js';
import { iniciarEntrada, Entrada, pulsada, soltada, raton, rueda, capturar, soltar } from './entrada.js';
THREE.Node.captureStackTrace = new URLSearchParams(location.search).has('traza');
const Q = new URLSearchParams(location.search), el = (i) => document.getElementById(i), PASO = 1 / 60; let render, menu, viva = false, calTex = '', escMenu = null, resto = 0, ult = 0, escala = 1, lentos = 0, pasoCal = 0;
G.luzEn = (p) => { const [a, s] = luzEn(p); return clamp((a + s * 5) * 0.22, 0.12, 2.2); };
const tam = () => { const w = innerWidth, h = innerHeight, m = { alta: 1.5, media: 1.15, baja: 0.8 }[Juego.calidad]; render.setPixelRatio(Math.min(devicePixelRatio || 1, m) * escala); render.setSize(w, h); if (G.camara) { G.camara.aspect = w / h; G.camara.updateProjectionMatrix(); } };
async function arrancar() {
  Entrada.libre = Q.has('sinraton');   Entrada.tactil = G.tactil || Q.has('tactil'); G.tactil = Entrada.tactil; Juego.leer(Entrada.tactil); const barra = (u, t) => { el('avance').style.setProperty('--u', u); if (t) el('que').textContent = t; };
  const dbg = (k) => Q.get(k); render = new THREE.WebGPURenderer({ antialias: Juego.calidad === 'baja', powerPreference: 'high-performance', forceWebGL: dbg('gl') !== null }); render.shadowMap.enabled = true; render.shadowMap.type = THREE.PCFShadowMap; el('lienzo').append(render.domElement); await render.init(); G.render = render; iniciarEntrada(render.domElement); addEventListener('resize', tam);
  let a = 0, b = 0; const av = () => barra((a * 6 + b) / 7); await Promise.all([cargarTodo((u) => { a = u; av(); }), cargarTexturas(Juego.calidad).then(() => { b = 1; calTex = Juego.calidad; av(); }), document.fonts.load('600 20px "Barlow Condensed"')]);
  barra(1, 'Preparando el buque'); filtrarCielo(render); menu = new Menu({ jugar, recorrer: () => jugar(true) }); const pend = sessionStorage.getItem('obt.auto'); sessionStorage.removeItem('obt.auto'); if (pend) { const [r, k, w] = JSON.parse(pend); Juego.auto = r || '1'; Juego.sala = k; if (w) Q.set('recorrido', 1); } fondoMenu(); render.setAnimationLoop(cuadro); el('carga').classList.add('listo'); setTimeout(() => el('carga').remove(), 700);
  if (Q.has('recorrido')) jugar(true); else if (Juego.auto) { const m = Juego.auto; Juego.auto = ''; Juego.red = ['anfitrion', 'invitado'].includes(m) ? m : ''; jugar(); } else menu.mostrar();
}
// El buque, el cielo y el mar se arman una sola vez; entre partidas solo cambia lo que se mueve.
let fijos;
function escenario() { G.escena = new THREE.Scene(); G.camara = new THREE.PerspectiveCamera(Juego.campo_vision, innerWidth / innerHeight, 0.04, 2400); G.barco = new Barco(G.escena); G.amb = new Ambiente(render, G.escena, G.camara, Juego.calidad); luces.armar(G.escena, { alta: 8, media: 5, baja: 3 }[Juego.calidad]); part.armar(G.escena); calcos.armar(G.escena); fijos = new Set(G.escena.children); }
function fondoMenu() { if (G.escena) limpiar(); else escenario(); escMenu = true; G.camara.fov = 48; tam(); }
// Lo que salió de la escena se libera también en la placa de video: sin esto cada partida deja decenas de MB ocupados.
function purgar() {
  const L = render._objects?._renderObjects, vivo = (o) => { while (o.parent) o = o.parent; return o === G.escena; }, geos = new Set(), usadas = new Set(); if (!L) return;
  for (const r of [...L]) { if (!r.object || !r.scene || r.scene !== G.escena) continue; if (vivo(r.object)) { usadas.add(r.object.geometry); continue; } geos.add(r.object.geometry); const o = r.object; r.dispose(); if (o.isSkinnedMesh) o.skeleton?.dispose(); if (o.isSprite && o.material.map?.isCanvasTexture) { o.material.map.dispose(); o.material.dispose(); } }
  for (const g of geos) if (g && !usadas.has(g)) g.dispose();
  for (const t of textosVivos) t.dispose(); textosVivos.clear();
}
function limpiar() {
  if (G.red) G.red.cerrar(); if (G.guia) G.guia.cerrar(); if (G.hud) G.hud.cerrar(); if (G.expl) G.expl.cerrar(); G.expl = null; if (G.tact) G.tact.cerrar(); if (G.dano) G.dano.limpiar(); limpiarRelojes(); Sonido.limpiar(); luces.limpiar(); part.limpiar(); calcos.limpiar(); for (const s of [pulsada, soltada, raton, rueda]) s.vaciar(); G.entes.clear(); G.red = G.hud = G.tact = G.dano = G.partida = G.jugador = null;
  G.camara.removeFromParent(); G.camara.clear(); G.camara.rotation.set(0, 0, 0); for (const n of G.escena.children.slice()) if (!fijos.has(n)) n.removeFromParent(); G.barco.reparar(); G.mar.inclinar(0, 0); G.mar.nivel(0); purgar();
}
export async function jugar(paseo = false) { paseo = paseo === true;
  viva = false; menu.ocultar(); el('espera').classList.add('on'); await new Promise((r) => setTimeout(r, 30)); Sonido.iniciar(); if (calTex !== Juego.calidad) { sessionStorage.setItem('obt.auto', JSON.stringify([Juego.red, Juego.sala, paseo])); location.reload(); return; }
  limpiar(); escMenu = null; G.t = 0; resto = 0; lentos = 0; pasoCal = 0; escala = 1; const { mundo, formas } = construirMundo(Datos.colisiones); suaves.clear(); G.mundo = mundo; G.nav = new Navegacion(Datos.teselas, Datos.colisiones.ladders); Juego.fijarVentajas();
  const j = (G.jugador = new Jugador(G.camara)); G.escena.add(j); const sp = Datos.colisiones.spots, s = sp[azarI(sp.length)]; j.position.set(s[0], s[1] + 0.1, s[2]); G.camara.fov = Juego.campo_vision; tam();
  const p = (G.partida = new Partida()); p.jugador = j; j.partida = p; p.espejo = Juego.red === 'invitado'; G.dano = new Dano(mundo, formas, G.barco); G.dano.partida ??= p; if (paseo) Juego.red = ''; const bots = Juego.bots, modo = Juego.modo; if (paseo) { Juego.bots = 0; Juego.modo = p.modo = 'todos'; j.paseo = j.siempre_dios = true; p._armar_cajas = () => {}; j.arma.visible = false; } if (Juego.red) { const r = (G.red = new Red()); p.red = r; r.iniciar(p, j); p.aviso.con((t) => r.enviar_aviso(t)); } G.hud = new HUD({ menu: aMenu, otra: jugar }); if (Entrada.tactil) G.tact = new Tactil({}); p.empezar(); const cz = !!p.caza; G.guia = !paseo && !Juego[cz ? 'guia_caza' : 'guia'] && !Q.has('sinhud') ? new Guia(cz) : null; if (paseo) { Juego.bots = bots; Juego.modo = modo; p.tiempo = 1e9; document.getElementById('hud').classList.add('paseo'); G.expl = new Explorador({ menu: aMenu }); G.hud._aviso_t = 0; j.position.set(-71.5, 11.95, 0); j.mirar_y = -Math.PI / 2; j.arma.visible = false; } parametros(j, p);
  try { visual(0.016); if (!paseo) { j.arma.fog.visible = true; j.arma._dibujar_traza(); } /* el fogonazo y la guía de la granada se compilan acá y no en el primer tiro */ G.amb.dibujar(); j.arma.fog.visible = false; if (j.arma._traza) j.arma._traza.visible = false; } catch (e) { console.warn('compilar', e.message); } ult = performance.now(); viva = true; Entrada.activa = true; el('espera').classList.remove('on'); if (!Entrada.tactil && !Entrada.mando && !Q.has('sinraton')) capturar(); if (Entrada.tactil && !Q.has('auto')) try { await document.documentElement.requestFullscreen(); await screen.orientation.lock('landscape'); } catch { /* no todos los celulares dejan */ }
}
async function aMenu() { viva = false; Sonido.pausar(false); Entrada.activa = false; soltar(); Juego.red = ''; fondoMenu(); menu.mostrar(); }
function parametros(j, p) {
  if (Q.has('dios')) { j.siempre_dios = true; } const n = (k) => Q.get(k).split(',').map(Number); if (Q.has('pos')) { const [x, y, z] = n('pos'); setTimeout(() => { j.position.set(x, y, z); j.vel.set(0, 0, 0); if (Q.has('yaw')) j.mirar_y = +Q.get('yaw') * Math.PI / 180; if (Q.has('pitch')) j.mirar_x = +Q.get('pitch') * Math.PI / 180; }, 60); } if (Q.has('sinhud')) G.hud.oculto = true; if (Q.has('arma')) setTimeout(() => { j.arma.armas = [Q.get('arma'), 'pistola']; j.arma.cambiar(Q.get('arma')); }, 80);
}
function logica(dt) {
  G.t += dt; const P = G.partida, j = G.jugador; pasoRelojes(); if (j.siempre_dios) j.dios = true; if (G.red) G.red.proceso(dt); P.proceso(dt); j.fisica(dt); for (const q of P.p.values()) { const n = q.nodo; if (n !== j && n.fisica) n.fisica(dt); } for (const e of [...G.entes]) e.fisica(dt); G.mundo.pasoBolas(dt);
}
function visual(dt) { const P = G.partida, j = G.jugador; j.proceso?.(dt); for (const q of P.p.values()) if (q.nodo !== j) q.nodo.proceso(dt); G.dano.proceso(dt); G.escena.updateMatrixWorld(); if (!j.paseo) { j.arma.proceso(dt); G.escena.updateMatrixWorld(); } else j.arma.visible = j.arma.brazos.visible = false; if (G.expl) G.expl.proceso(dt); part.proceso(dt); luces.proceso(); Sonido.proceso(dt); G.hud.proceso(dt); if (G.tact) G.tact.proceso(dt); if (G.guia) G.guia.proceso(dt); G.amb.proceso(dt); }
function cuadro(t) {
  const dt = Math.min(0.25, (t - ult) / 1000 || 0); ult = t; if (!G.escena) return; pasoMando(dt);
  if (escMenu) { const a = t / 1000 * 0.025 + 2.3; G.t += dt; const c = G.camara; c.position.set(8 + Math.cos(a) * 88, 27 + Math.sin(a * 1.7) * 9, Math.sin(a) * 62); c.lookAt(6, 14, 0); c.updateMatrixWorld(); menu.proceso(dt); G.amb.proceso(dt); G.amb.dibujar(); return; }
  if (!viva) return; if (Q.has('manual')) return; if (G.hud.detenido) { Sonido.pausar(true); G.hud.proceso(0); G.amb.dibujar(); return; } Sonido.pausar(false); avanzar(dt); G.amb.dibujar(); G.hud.trasDibujar(render.domElement); rendimiento(dt);
}
// La física va a 60 pasos fijos; lo que se dibuja se interpola entre los dos últimos y la mirada se aplica en cada cuadro.
// Así caminar y apuntar se ve parejo en pantallas de cualquier frecuencia.
const suaves = new Map();
function devolver() { for (const [n, s] of suaves) if (s.puso && n.position.equals(s.dib)) n.position.copy(s.real); const j = G.jugador, c = j.cabeza; if (j._hv !== undefined && c.position.y === j._hv) c.position.y = j._hr; j._hv = undefined; }
function recordar() { for (const q of G.partida.p.values()) { const n = q.nodo; let s = suaves.get(n); if (!s) suaves.set(n, (s = { antes: V(), real: V(), dib: V(), puso: false, v: 0 })); s.antes.copy(n.position); s.puso = false; s.v = G.t; } G.jugador._ha = G.jugador.cabeza.position.y; }
function interpolar(u) {
  for (const [n, s] of suaves) { if (G.t - s.v > 1 || !n.parent) { suaves.delete(n); continue; } s.puso = false; const d = s.antes.distanceToSquared(n.position); if (d < 1e-10 || d > 0.6) continue; s.real.copy(n.position); n.position.lerpVectors(s.antes, s.real, u); s.dib.copy(n.position); s.puso = true; }
  const j = G.jugador, c = j.cabeza; if (j._ha !== undefined) { j._hr = c.position.y; c.position.y = j._hv = j._ha + (j._hr - j._ha) * u; } if (j.vivo) { j.rotation.y = j.mirar_y + j.rebote.x; c.rotation.x = j.mirar_x + j.rebote.y; }
}
function avanzar(dt) { resto += Math.min(dt, 0.1); devolver(); let n = 0; while (resto >= PASO - 1e-6 && n++ < 6) { recordar(); logica(PASO); resto -= PASO; } interpolar(clamp(resto / PASO, 0, 1)); visual(dt); }
G.avanzar = avanzar;
// si la máquina no llega, baja la resolución y después las sombras
function rendimiento(dt) { G.fps += (1 / Math.max(dt, 0.001) - G.fps) * 0.03; lentos = G.fps < 26 && document.visibilityState === 'visible' && !Q.has('fijo') ? lentos + dt : 0; if (lentos < 6) return; lentos = 0; pasoCal++; escala = Math.max(0.55, escala - 0.15); if (pasoCal >= 2) { G.camara.far = 900; const s = G.amb.sol; if (s.castShadow && pasoCal === 3) { s.shadow.autoUpdate = true; s.shadow.mapSize.setScalar(1024); s.shadow.map?.dispose?.(); s.shadow.map = null; } } tam(); }
// pestaña escondida: el anfitrión tiene que seguir para los demás
const reloj = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' }))); reloj.onmessage = () => { if (document.hidden && viva && G.red) { const t = performance.now(), dt = Math.min(0.25, (t - ult) / 1000); ult = t; resto += dt; while (resto >= PASO) { logica(PASO); resto -= PASO; } } };
G.simular = (s, dibujar = true) => { for (let i = 0, n = Math.round(s * 60); i < n; i++) { logica(PASO); if (i % 2) visual(PASO * 2); } if (dibujar) { G.amb.dibujar(); G.hud.trasDibujar(render.domElement); } }; G.jugar = jugar; G.aMenu = aMenu; G.Juego = Juego; G.menu = () => menu; G.V = V; G.lista = () => viva; window.G = G;
arrancar().catch((e) => { console.error(e); const g = /webgl|webgpu|context|adapter/i.test(e.message); el('avance').hidden = true; el('que').textContent = g ? 'Este navegador no pudo abrir los gráficos 3D. Activá la aceleración por hardware o probá con Chrome, Edge, Firefox o Safari actualizados.' : navigator.onLine === false ? 'Se cortó la conexión mientras cargaba. Revisala y volvé a intentar.' : 'No se pudo iniciar: ' + e.message; const b = document.createElement('button'); b.textContent = 'Volver a intentar'; b.onclick = () => location.reload(); el('que').after(b); });
addEventListener('pagehide', () => { if (G.red) G.red.cerrar(); }); // al cerrar la pestaña, los demás se enteran enseguida
