// Ajustes, modos y equipos (juego.gd).
import { C } from './base.js';
import * as Clases from './clases.js';
import { RANURAS } from './ventajas_ui.js';
export const MODOS = {
  todos: { nombre: 'Todos contra todos', desc: 'Cada uno por su cuenta contra bots. Gana el primero en 30 bajas o el que más tiene a los 6 minutos.', equipos: false },
  equipos: { nombre: 'Equipos', desc: 'Puente contra Proa, 6 por lado. Gana el primero en 30 bajas.', equipos: true },
  conquista: { nombre: 'Conquista de bases', desc: 'Cinco bases de popa a proa. Quedate cerca para tomarlas; cada base suma puntos. Gana el primero en 200.', equipos: true },
  bomba: { nombre: 'Buscar y destruir', desc: 'Sin reaparecer. Atacantes plantan la carga en A (sala de máquinas) o B (bodega 2); defensores la desactivan. Gana el primero en 4 rondas.', equipos: true },
};
export const EQUIPOS = { puente: { nombre: 'Puente', color: C(0.36, 0.78, 1) }, proa: { nombre: 'Proa', color: C(1, 0.35, 0.29) } };
export const DIFICULTAD = {
  facil: { nombre: 'Fácil', punteria: 0.6, reaccion: 1.4, dano: 0.7 },
  normal: { nombre: 'Normal', punteria: 1, reaccion: 1, dano: 1 },
  dificil: { nombre: 'Difícil', punteria: 1.35, reaccion: 0.7, dano: 1.2 },
};
const CLAVES = ['nombre', 'modo', 'dificultad', 'bots', 'sensibilidad', 'calidad', 'campo_vision', 'elegida', 'equipo', 'volumen', 'invertir', 'alternar', 'sens_mira', 'vibrar', 'guia'];
const VENT = ['maratonista', 'manos', 'sombra'], EQUIPO = () => Object.fromEntries(Clases.LISTA.map((k) => [k, { ...Clases.partes(k), ventajas: [...VENT] }])), ventOk = (v) => (Array.isArray(v) ? RANURAS.map((r, i) => (r[2].includes(v[i]) ? v[i] : VENT[i])) : [...VENT]);
export const Juego = {
  nombre: 'Marinero', modo: 'equipos', dificultad: 'normal', bots: 11, sensibilidad: 1, calidad: 'alta', campo_vision: 78, volumen: 0.8, invertir: false, alternar: false, sens_mira: 0.55, vibrar: true, guia: false,
  red: '', sala: '', auto: '', elegida: 'asalto', equipo: null, activas: [], probar_red: false, _fija: '',
  // la clase con su equipo, como texto (ver clases.js)
  get clase() { return this._fija || Clases.codigo(this.equipo[this.elegida]); },
  get mio() { return this.equipo[this.elegida]; }, get ventajas() { return this.mio.ventajas; },
  elegir(k) { this._fija = ''; if (Clases.BASES[k]) this.elegida = k; },
  poner(que, v) { this._fija = ''; const e = this.mio; e[que] = v; if (que === 'principal' && e.secundaria === v) e.secundaria = v === 'pistola' ? 'cuchillo' : 'pistola'; Object.assign(e, Clases.partes(Clases.codigo(e))); },
  fijarVentajas() { this.activas = this.ventajas.slice(); },
  tiene(v) { return this.activas.includes(v); },
  conEquipos() { return MODOS[this.modo].equipos; },
  leer(tactil) {
    if (tactil) { this.calidad = 'media'; this.bots = 7; }
    try {
      const g = JSON.parse(localStorage.getItem('obt.ajustes') || '{}');
      for (const k of CLAVES) if (k in g) this[k] = g[k];
      if (!g.equipo && typeof g.clase === 'string') { const e = Clases.partes(g.clase); this.elegida = e.base; this.equipo = EQUIPO(); for (const k in this.equipo) this.equipo[k].ventajas = ventOk(g.ventajas); Object.assign(this.equipo[e.base], e); } // guardado del formato anterior
    } catch { /* ajustes rotos: valores de fábrica */ }
    const l = this.equipo || {}; this.equipo = EQUIPO(); for (const k in this.equipo) if (l[k]) this.equipo[k] = { ...Clases.partes(Clases.codigo({ ...l[k], base: k })), ventajas: ventOk(l[k].ventajas) }; if (!Clases.BASES[this.elegida]) this.elegida = 'asalto';
    const q = new URLSearchParams(location.search);
    for (const k of ['modo', 'nombre', 'auto', 'calidad']) if (q.get(k)) this[k] = q.get(k);
    if (q.get('sala')) this.sala = q.get('sala').toLowerCase();
    if (q.get('bots')) this.bots = parseInt(q.get('bots'), 10) || 0;
    if (q.get('clase')) this._fija = Clases.normal(q.get('clase')); if (q.get('ventajas')) for (const k in this.equipo) this.equipo[k].ventajas = q.get('ventajas').split(',');
    if (q.has('probar')) this.probar_red = true;
    if (!MODOS[this.modo]) this.modo = 'equipos';
  },
  guardar() { try { localStorage.setItem('obt.ajustes', JSON.stringify(Object.fromEntries(CLAVES.map((k) => [k, this[k]])))); } catch { /* sin almacenamiento */ } },
};
