// Ajustes, modos y equipos (juego.gd).
import { C } from './base.js';
import * as Clases from './clases.js';
import { RANURAS } from './ventajas_ui.js';
const TIEMPOS = [6, [3, 6, 10, 15, 20]];
// cortes: por qué termina la partida, con el valor de fábrica y los que se ofrecen
export const CORTES = { bajas: { nombre: 'Bajas', texto: (n) => `Gana el primero en llegar a ${n} bajas.` }, tiempo: { nombre: 'Tiempo', texto: (n) => `Gana el que va adelante a los ${n} minutos. Si hay empate, define la próxima baja o punto.` }, puntos: { nombre: 'Puntos', texto: (n) => `Gana el primero en llegar a ${n.toLocaleString('es-AR')} puntos.` }, rondas: { nombre: 'Rondas', texto: (n) => (n === 1 ? 'Se juega una sola ronda.' : `Gana el primero en ganar ${n} rondas.`) } };
export const MODOS = {
  todos: { nombre: 'Todos contra todos', desc: 'Cada uno por su cuenta contra bots.', equipos: false, cortes: { bajas: [30, [10, 20, 30, 50, 75]], tiempo: TIEMPOS, puntos: [3000, [1000, 2000, 3000, 5000, 7500]] } },
  equipos: { nombre: 'Equipos', desc: 'Puente contra Proa. Cuentan las bajas de todo el equipo.', equipos: true, cortes: { bajas: [30, [15, 30, 50, 75, 100]], tiempo: TIEMPOS, puntos: [3000, [1500, 3000, 5000, 7500, 10000]] } },
  conquista: { nombre: 'Conquista de bases', desc: 'Cinco bases de popa a proa. Quedate cerca para tomarlas; cada base suma puntos.', equipos: true, cortes: { puntos: [200, [50, 100, 200, 300, 500]], tiempo: TIEMPOS } },
  bomba: { nombre: 'Buscar y destruir', desc: 'Sin reaparecer. Atacantes plantan la carga en A (sala de máquinas) o B (bodega 2); defensores la desactivan.', equipos: true, cortes: { rondas: [4, [1, 2, 3, 4, 6]] } },
  caceria: { nombre: 'Cacería', desc: 'Vos solo, con el revólver con silenciador y el cuchillo. Bajá marineros sin que te vean, saboteá el casco en cuatro puntos y hundí el buque. Si te descubren suena la alarma y van al lugar donde te vieron u oyeron. Los que bajás vuelven de a uno, muy despacio. De tu clase quedan el personaje y las ventajas.', equipos: false, solo: true },
};
export const EQUIPOS = { puente: { nombre: 'Puente', color: C(0.36, 0.78, 1) }, proa: { nombre: 'Proa', color: C(1, 0.35, 0.29) }, saboteador: { nombre: 'el saboteador', color: C(1, 0.8, 0.3) }, marineros: { nombre: 'la tripulación', color: C(1, 0.35, 0.29) } };
export const DIFICULTAD = {
  facil: { nombre: 'Fácil', punteria: 0.6, reaccion: 1.4, dano: 0.7 },
  normal: { nombre: 'Normal', punteria: 1, reaccion: 1, dano: 1 },
  dificil: { nombre: 'Difícil', punteria: 1.35, reaccion: 0.7, dano: 1.2 },
};
const CLAVES = ['nombre', 'modo', 'dificultad', 'bots', 'marineros', 'm10', 'sensibilidad', 'calidad', 'campo_vision', 'elegida', 'equipo', 'volumen', 'invertir', 'alternar', 'sens_mira', 'vibrar', 'guia', 'guia_caza', 'cortes'];
const VENT = ['maratonista', 'manos', 'sombra'], EQUIPO = () => Object.fromEntries(Clases.LISTA.map((k) => [k, { ...Clases.partes(k), ventajas: [...VENT] }])), ventOk = (v) => (Array.isArray(v) ? RANURAS.map((r, i) => (r[2].includes(v[i]) ? v[i] : VENT[i])) : [...VENT]);
export const Juego = {
  nombre: 'Marinero', modo: 'equipos', dificultad: 'normal', bots: 11, marineros: 10, m10: true, sensibilidad: 1, calidad: 'alta', campo_vision: 78, volumen: 0.8, invertir: false, alternar: false, sens_mira: 0.55, vibrar: true, guia: false, guia_caza: false, cortes: {}, en_caza: false,
  red: '', sala: '', auto: '', elegida: 'asalto', equipo: null, activas: [], probar_red: false, _fija: '',
  // la clase con su equipo, como texto (ver clases.js)
  get clase() { return this.en_caza ? `asalto.revolver_sil.cuchillo.frag.flash.marcar.${this.mio.skin}` : this._fija || Clases.codigo(this.equipo[this.elegida]); },
  // cómo termina la partida en un modo: { tipo, valor }
  corte(m = this.modo) { const l = MODOS[m].cortes; if (!l) return null; const g = this.cortes[m] || {}, tipo = l[g.tipo] ? g.tipo : Object.keys(l)[0], v = +g[tipo]; return { tipo, valor: v > 0 && v <= 99999 ? Math.round(v) : l[tipo][0] }; },
  poner_corte(m, tipo, valor) { const g = (this.cortes[m] = { ...this.cortes[m], tipo }); if (valor) g[tipo] = valor; },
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
      if (!g.m10) delete g.marineros; // antes el valor de fábrica era 20
      for (const k of CLAVES) if (k in g) this[k] = g[k];
      if (!g.equipo && typeof g.clase === 'string') { const e = Clases.partes(g.clase); this.elegida = e.base; this.equipo = EQUIPO(); for (const k in this.equipo) this.equipo[k].ventajas = ventOk(g.ventajas); Object.assign(this.equipo[e.base], e); } // guardado del formato anterior
    } catch { /* ajustes rotos: valores de fábrica */ }
    const l = this.equipo || {}; this.equipo = EQUIPO(); for (const k in this.equipo) if (l[k]) this.equipo[k] = { ...Clases.partes(Clases.codigo({ ...l[k], base: k })), ventajas: ventOk(l[k].ventajas) }; if (!Clases.BASES[this.elegida]) this.elegida = 'asalto';
    const q = new URLSearchParams(location.search);
    for (const k of ['modo', 'nombre', 'auto', 'calidad']) if (q.get(k)) this[k] = q.get(k);
    if (q.get('sala')) this.sala = q.get('sala').toLowerCase();
    if (q.get('bots')) this.bots = this.marineros = parseInt(q.get('bots'), 10) || 0;
    if (q.get('clase')) this._fija = Clases.normal(q.get('clase')); if (q.get('ventajas')) for (const k in this.equipo) this.equipo[k].ventajas = q.get('ventajas').split(',');
    if (q.has('probar')) this.probar_red = true;
    if (!MODOS[this.modo]) this.modo = 'equipos'; if (!this.cortes || typeof this.cortes !== 'object') this.cortes = {}; if (q.get('corte') && MODOS[this.modo].cortes) { const [t, v] = q.get('corte').split(':'); this.poner_corte(this.modo, t, +v); }
  },
  guardar() { try { localStorage.setItem('obt.ajustes', JSON.stringify(Object.fromEntries(CLAVES.map((k) => [k, this[k]])))); } catch { /* sin almacenamiento */ } },
};
