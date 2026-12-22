// Ajustes, modos y equipos (juego.gd).
import { C } from './base.js';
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
const CLAVES = ['nombre', 'modo', 'dificultad', 'bots', 'sensibilidad', 'calidad', 'campo_vision', 'clase', 'ventajas'];
export const Juego = {
  nombre: 'Marinero', modo: 'equipos', dificultad: 'normal', bots: 11, sensibilidad: 1, calidad: 'alta', campo_vision: 78,
  red: '', sala: '', auto: '', clase: 'asalto', ventajas: ['maratonista', 'manos', 'sombra'], activas: [], probar_red: false,
  fijarVentajas() { this.activas = this.ventajas.slice(); },
  tiene(v) { return this.activas.includes(v); },
  conEquipos() { return MODOS[this.modo].equipos; },
  leer(tactil) {
    if (tactil) { this.calidad = 'media'; this.bots = 7; }
    try {
      const g = JSON.parse(localStorage.getItem('obt.ajustes') || '{}');
      for (const k of CLAVES) if (k in g) this[k] = g[k];
      if (!Array.isArray(this.ventajas) || this.ventajas.length !== 3) this.ventajas = ['maratonista', 'manos', 'sombra'];
    } catch { /* ajustes rotos: valores de fábrica */ }
    const q = new URLSearchParams(location.search);
    for (const k of ['modo', 'nombre', 'clase', 'auto', 'calidad']) if (q.get(k)) this[k] = q.get(k);
    if (q.get('sala')) this.sala = q.get('sala').toLowerCase();
    if (q.get('bots')) this.bots = parseInt(q.get('bots'), 10) || 0;
    if (q.get('ventajas')) this.ventajas = q.get('ventajas').split(',');
    if (q.has('probar')) this.probar_red = true;
    if (!MODOS[this.modo]) this.modo = 'equipos';
  },
  guardar() { try { localStorage.setItem('obt.ajustes', JSON.stringify(Object.fromEntries(CLAVES.map((k) => [k, this[k]])))); } catch { /* sin almacenamiento */ } },
};
