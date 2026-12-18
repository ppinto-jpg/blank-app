// Simulación sin render: bots + partida a 30 Hz para depurar IA.
import fs from 'fs';
import { Mundo } from './src/mundo.js';
import { Nav } from './src/nav.js';
globalThis.performance ??= { now: () => Date.now() };
const T0 = Date.now(); let tsim = 0; performance.now = () => tsim * 1000;
globalThis.setTimeout = (f, ms) => { pend.push([tsim + ms / 1000, f]); }; const pend = [];
const { Partida } = await import('./src/partida.js');
const modo = process.argv[2] || 'bomba', secs = +(process.argv[3] || 120);
const mundo = new Mundo(JSON.parse(fs.readFileSync('datos/colisiones.json')));
import zlib from 'zlib';
if (!process.env.SIN_PAREDES) { const b = zlib.gunzipSync(fs.readFileSync('datos/paredes.bin.gz')); mundo.cargarParedes(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
const nav = new Nav(JSON.parse(fs.readFileSync('datos/navegacion.json')), mundo.escalas);
const falsoSold = () => ({ raiz: { position: { set() {} }, rotation: {}, setEnabled() {} }, actualizar() {}, morir() {}, revivir() {}, disparoVisual() {}, set visible(v) {}, dispose() {} });
const malla = () => ({ position: { set() {} }, material: { emissiveColor: { set() {} } }, setEnabled() {}, dispose() {}, isPickable: false });
const juego = { mundo, nav, sombras: null, fabrica: { soldado: falsoSold }, sonido: { reproducir() {} }, efectos: null, hud: null, arma: { reiniciar() {}, reserva: 120 },
  jugador: { pos: [-66, 11.83, 0], vel: [0, 0, 0], yaw: 0, alto: 1.75, agachado: false, vivo: true, aparecer(p) { this.pos = p.slice(); }, morir() { this.vivo = false; }, herido() {}, pecho() { return [this.pos[0], this.pos[1] + 1.25, this.pos[2]]; }, ojos() { return [this.pos[0], this.pos[1] + 1.6, this.pos[2]]; }, frente() { return [0, 0, -1]; } },
  scene: null };
// stubs de Babylon usados por la partida
const P = Object.create(Partida.prototype);
Partida.prototype._bandera = function () { return { n: {}, tela: malla(), aro: malla(), letra: malla() }; };
Partida.prototype._cartel = function () { return malla(); };
Partida.prototype._mat = function () { return { emissiveColor: { set() {} } }; };
Partida.prototype._armarSitios = function () {
  for (const [id, nombre, p0] of [['A', 'Sala de máquinas', [-57, 6.7, 0]], ['B', 'Bodega 2', [5, 1.5, 0]]]) this.sitios.push({ id, nombre, pos: nav.cercano(p0, 6)?.p || p0 });
};
Partida.prototype.ponerCarga = function (p) { this.bomba.nodo = p ? malla() : null; };
Partida.prototype.explosion = function () {};
Partida.prototype._armarCajas = function () {};
const avisos = []; globalThis.__TELE = [];
const partida = new Partida(juego, { modo, dificultad: 'normal', bots: 10, nombre: 'Yo' });
partida.onAviso = t => avisos.push(`${tsim.toFixed(0)}s ${t}`);
juego.partida = partida;
partida.p.get(juego.jugador.cid).vivo = false; partida.p.get(juego.jugador.cid).reaparecerT = Infinity;
const dt = 1 / 30; const quietos = new Map();
for (let k = 0; k < secs * 30; k++) {
  tsim += dt;
  for (let i = pend.length - 1; i >= 0; i--) if (pend[i][0] <= tsim) { const f = pend[i][1]; pend.splice(i, 1); f(); }
  partida.actualizar(dt);
  if (k % 30 === 0) for (const v of partida.p.values()) if (v.tipo === 'bot' && v.vivo) {
    const b = v.nodo, key = b.nombre, q = quietos.get(key);
    const pos = b.pos.map(x => x.toFixed(0)).join(',');
    if (q && q.pos === pos) q.n++; else quietos.set(key, { pos, n: 0 });
  }
  if (k % 300 === 0 && process.env.TRAZA) console.log(tsim.toFixed(0), [...partida.p.values()].filter(v => v.tipo === 'bot' && v.equipo === partida.atacantes).map(v => v.nodo.pos.map(x => x.toFixed(0)).join(',') + (v.vivo ? '' : 'X') + (v.nodo.trepa ? 'T' : '') + '/' + (v.nodo.camino ? v.nodo.caminoI + '-' + v.nodo.camino.length : 'sin')).join(' '));
  if (partida.terminada) break;
}
console.log('fin', tsim.toFixed(0), 's', partida.terminada ? 'ganó ' + partida.ganador : '', JSON.stringify(partida.marcador), 'ronda', partida.ronda);
console.log(avisos.slice(-12).join('\n'));
console.log('trabados (>8 s en el mismo metro):', [...quietos.entries()].filter(([, q]) => q.n > 8).map(([n, q]) => n + '@' + q.pos + ' ' + q.n + 's').join(' | '));
for (const v of partida.p.values()) if (v.tipo === 'bot') { const q = quietos.get(v.nodo.nombre); if (q && q.n > 8) { const b = v.nodo; console.log('DET', b.nombre, b.pos.map(x => x.toFixed(2)), 'vivo', v.vivo, 'cam', b.camino && b.camino.slice(b.caminoI, b.caminoI + 3).map(p => p.map(x => x.toFixed(1)).join(',')), 'i', b.caminoI, 'tr', b.trepa, 'acc', b.accion, 've', b.ve, 'en', b.enemigo, 'vel', b.vel.map(x => x.toFixed(2)), 'suelo', b.enSuelo, 'obj', b.objetivo.map(x => x.toFixed(1))); } }
console.log('teletransportes por atasco', __TELE.length, [...new Set(__TELE)].slice(0, 12).join(' | '));
console.log('bajas', partida.tabla().map(v => v.nombre.slice(0, 5) + ':' + v.bajas).join(' '));
