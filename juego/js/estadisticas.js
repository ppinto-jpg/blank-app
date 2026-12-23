// Números de cada arma para la armería. Salen de la misma tabla con que dispara el juego.
import * as Armas from './armas.js';
import { COMBO, esHoja } from './hojas.js';
const VIDA = 100, BLIN = 50, tope = (x) => Math.max(0.03, Math.min(1, x)), n1 = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
// golpes para bajar a alguien con 100 de vida y 50 de blindaje (el blindaje se come el 60 % de cada impacto)
export function golpes(dano, b = BLIN) { let v = VIDA, n = 0; while (v > 0 && n < 99) { const q = Math.min(b, dano * 0.6); b -= q; v -= dano - q; n++; } return n; }
const EXPLOTA = { cohete: 'Explota: 8 m', virote: 'Se clava y explota' };
export function datos(a) {
  const d = Armas.d(a);
  if (Armas.esMano(a)) { const hj = esHoja(a), da = d.golpe, n = golpes(da), g = hj ? COMBO.reduce((s, c) => s + c.dura, 0) / COMBO.length : d.cadencia; return { mano: true, dano: da, cab: 0, cad: 1 / g, n, ttk: (n - 1) * g, alcance: d.alcance_golpe }; }
  const da = d.proyectil === 'virote' ? 45 + 170 : d.dano * (d.perdigones || 1), r = d.rafaga || 1, entre = d.entre_rafaga ?? 0.065, cad = r > 1 ? r / (d.cadencia + (r - 1) * entre) : 1 / d.cadencia, n = golpes(da);
  let t = 0; for (let i = 1; i < n; i++) t += i % d.cargador === 0 ? d.recarga : r > 1 ? (i % r ? entre : d.cadencia) : d.cadencia;
  return { dano: da, cab: d.perdigones || ['cohete', 'virote'].includes(d.proyectil) ? 0 : d.cabeza, cad, n, ttk: t, alcance: d.alcance ?? (d.proyectil ? 0 : d.alcance_caida), prec: 1 - (d.abre + d.abre_cadera * 0.7) / 0.08, golpe: (d.patada.x + d.patada.y) / 2 * (0.4 + Math.min(1.6, 0.25 / d.cadencia)), cargador: d.cargador, reserva: d.reserva, recarga: d.recarga, cartucho: !!d.por_cartucho };
}
export function etiquetas(a) {
  const d = Armas.d(a), l = []; if (Armas.esMano(a)) { l.push('Sin munición'); if (d.especial === 'cuchillo') l.push('150 por la espalda'); if (d.especial === 'escudo') l.push('Frena los tiros'); if (esHoja(a)) l.push('Devuelve los tiros hacia donde mirás', 'Tres poderes'); return l; }
  l.push(d.auto ? 'Automática' : d.rafaga ? `Ráfaga de ${d.rafaga}` : d.cargador === 1 ? 'Un solo tiro' : 'Tiro a tiro'); if (d.perdigones) l.push(`${d.perdigones} perdigones`); if (d.telescopica) l.push('Mira telescópica'); else if (d.visor) l.push('Con visor'); if (d.penetra) l.push('Atraviesa'); if (EXPLOTA[d.proyectil]) l.push(EXPLOTA[d.proyectil]); if (d.ruido === 0) l.push('Silenciosa'); if (d.especial === 'bayoneta') l.push('Bayoneta'); return l;
}
// filas: [nombre, valor para comparar, texto, barra 0..1, si más es mejor]
export function filas(a) {
  const s = datos(a), F = [['Daño', s.dano, s.cab ? `${Math.round(s.dano)} <small>cabeza ${Math.round(s.cab)}</small>` : n1(s.dano), tope((s.dano / 500) ** 0.5), 1], [s.mano ? 'Golpes/s' : 'Tiros/s', s.cad, n1(s.cad), tope((s.cad / 20) ** 0.7), 1], ['Derriba en', s.ttk + s.n * 1e-4, `${s.n === 1 ? '1 golpe' : `${s.n} golpes`}${s.n > 1 ? ` <small>${n1(s.ttk)} s</small>` : ''}`, tope(1 - s.ttk / 2), 0], ['Alcance', s.alcance || 200, s.alcance ? `${n1(s.alcance)} m` : 'Proyectil', tope(((s.alcance || 200) / 500) ** 0.45), 1]];
  if (s.mano) return F; F.forEach((f) => { f[2] = f[2].replace('golpes', 'tiros').replace('1 golpe', '1 tiro'); });
  return F.concat([['Sin apuntar', Math.round(s.prec * 100), `${Math.max(0, Math.round(s.prec * 100))} %`, tope(s.prec), 1], ['Retroceso', s.golpe, s.golpe < 10 ? 'Bajo' : s.golpe < 18 ? 'Medio' : 'Alto', tope(s.golpe / 40), 0], ['Cargador', s.cargador, `${s.cargador} <small>+${s.reserva}</small>`, tope((s.cargador / 120) ** 0.5), 1], ['Recarga', s.recarga * (s.cartucho ? s.cargador : 1), `${n1(s.recarga)} s${s.cartucho ? ' <small>c/bala</small>' : ''}`, tope(1 - s.recarga / 6), 0]]);
}
export const corto = (a) => { const s = datos(a); return s.mano ? `${s.dano} de daño, ${n1(s.cad)} golpes/s` : `${Math.round(s.dano)} de daño, ${n1(s.cad)} tiros/s, ${s.cargador} ${s.cargador === 1 ? 'bala' : 'balas'}`; };
