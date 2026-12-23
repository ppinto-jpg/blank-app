// Cuatro clases. Cada una lleva un equipo que arma el jugador; el conjunto viaja como un texto corto:
// clase.principal.secundaria.letal.táctica.habilidad.aspecto  (por ejemplo «asalto.fusil.pistola.frag.flash.adrenalina.obrero»)
import * as Armas from './armas.js';
import { SKINS, LISTA_SKINS } from './skins.js';
export const BASES = {
  asalto: { nombre: 'Asalto', vida: 100, vel: 1, blindaje: 50, pared: false, desc: 'Blindaje parejo y paso normal. Sirve para todo.' },
  medico: { nombre: 'Médico', vida: 100, vel: 1, blindaje: 25, pared: false, aura: true, desc: 'Cura de a poco a los compañeros que tiene cerca.' },
  ingeniero: { nombre: 'Ingeniero', vida: 100, vel: 0.95, blindaje: 75, pared: false, desc: 'El más blindado, un poco más lento.' },
  explorador: { nombre: 'Explorador', vida: 85, vel: 1.12, blindaje: 0, pared: true, desc: 'El más rápido y salta paredes, pero sin blindaje.' },
};
export const LISTA = Object.keys(BASES);
export const HABILIDADES = {
  adrenalina: { nombre: 'Adrenalina', espera: 30, dura: 6, desc: '6 s más rápido y recargando al doble.' }, botiquin: { nombre: 'Botiquín', espera: 25, dura: 20, desc: 'Deja un botiquín que cura del todo al que lo toca.' },
  caja: { nombre: 'Caja de munición', espera: 30, dura: 30, desc: 'Balas y una granada para el equipo.' }, carrera: { nombre: 'Carrera', espera: 18, dura: 4, desc: '4 s a fondo y sin hacer ruido.' }, marcar: { nombre: 'Marcar', espera: 22, dura: 8, desc: 'Los enemigos a la vista aparecen en el mapa.' },
};
// los tres poderes de cada hoja (la lógica está en hojas.js)
export const PODERES = {
  hoja_faro: [{ id: 'empuje', tecla: 'F', nombre: 'Empuje', espera: 9, desc: 'Voltea y aleja a los que tenés enfrente, y devuelve granadas.' }, { id: 'embestida', tecla: 'X', nombre: 'Embestida', espera: 11, desc: 'Avanzás de golpe y cortás a todos los que cruzás.' }, { id: 'onda', tecla: 'Z', nombre: 'Onda', espera: 16, desc: 'Estallido alrededor tuyo que tira al piso a los cercanos.' }],
  hoja_niebla: [{ id: 'rayos', tecla: 'F', nombre: 'Rayos', espera: 9, desc: 'Descargas seguidas a los de enfrente.' }, { id: 'ahogo', tecla: 'X', nombre: 'Ahogo', espera: 13, desc: 'Levanta en el aire a un enemigo y lo deja indefenso.' }, { id: 'lanzar', tecla: 'Z', nombre: 'Hoja lanzada', espera: 10, desc: 'La hoja vuela girando, corta a la ida y a la vuelta.' }],
};
// lo que cada arma principal le cambia al que la lleva
export const PORTE = {
  ametralladora: { vida: 70, vel: 0.82 }, pesada: { vida: 100, vel: 0.78 }, francotirador: { vida: -40 }, cerrojo: { vida: -20, t: 2 }, semi: { vida: -10 }, cohete: { vida: 30, vel: 0.9 }, uzis: { vel: 1.18, pared: true }, subfusil: { vel: 1.18, pared: true }, silenciado: { vida: 10, vel: 1.1, pared: true, l: 1 }, cuchillo: { vel: 1.28, regen: 2, pared: true }, guantes: { vida: 50, vel: 1.12 }, revolver: { vel: 1.05 },
  tommy: { vida: 30, vel: 0.95, l: 1 }, recortada: { vida: 40, vel: 0.95, l: 2 }, escudo: { vida: 60, vel: 0.95, l: 1, t: 4 }, bayoneta: { vida: 20, vel: 0.95 }, blaster: { vida: 10, vel: 1.05, pared: true }, hoja_faro: { vida: 40, vel: 1.08, pared: true }, hoja_niebla: { vida: 45, vel: 1.04 },
};
export const PRINCIPALES = ['fusil', 'famas', 'semi', 'subfusil', 'silenciado', 'uzis', 'tommy', 'ametralladora', 'pesada', 'escopeta', 'recortada', 'francotirador', 'cerrojo', 'bayoneta', 'ballesta', 'blaster', 'cohete', 'revolver', 'hoja_faro', 'hoja_niebla', 'escudo', 'guantes', 'cuchillo'];
export const ESPECIALES = ['revolver_sil', 'pistola']; // válidas pero no se eligen en la armería: son del modo Cacería
export const SECUNDARIAS = ['pistola', 'revolver', 'recortada', 'uzis', 'cuchillo', 'guantes'], LETALES = ['frag', 'semtex'], TACTICAS = ['flash', 'concusion'];
export const NOMBRE_GRANADA = { frag: 'Granada', flash: 'Flash', concusion: 'Concusión', semtex: 'Semtex' }, GRANADAS = ['frag', 'flash', 'concusion', 'semtex'];
export const DESC_GRANADA = { frag: 'Rebota y explota a los pocos segundos.', semtex: 'Se pega donde cae.', flash: 'Enceguece y aturde el oído.', concusion: 'Marea y frena.' };
// equipos ya armados: las clases del juego anterior, repartidas en las cuatro nuevas. Los usan los bots.
const PRE = {
  asalto: 'asalto.fusil.pistola.frag.flash.adrenalina', medico: 'medico.fusil.pistola.frag.flash.botiquin', ingeniero: 'ingeniero.escopeta.pistola.frag.flash.caja', explorador: 'explorador.escopeta.pistola.semtex.flash.carrera', triggerman: 'asalto.fusil.pistola.frag.flash.adrenalina', hunter: 'explorador.francotirador.pistola.semtex.flash.marcar', runngun: 'explorador.subfusil.cuchillo.semtex.flash.carrera',
  spraynpray: 'ingeniero.ametralladora.pistola.frag.flash.caja', vince: 'medico.escopeta.pistola.frag.flash.botiquin', detective: 'explorador.revolver.cuchillo.semtex.flash.marcar', marksman: 'medico.semi.pistola.semtex.flash.botiquin', rocketeer: 'ingeniero.cohete.pistola.frag.flash.caja', agent: 'explorador.uzis.cuchillo.semtex.flash.carrera', runner: 'explorador.cuchillo.pistola.semtex.flash.carrera', bowman: 'explorador.ballesta.pistola.semtex.flash.marcar',
  commando: 'asalto.famas.pistola.frag.flash.adrenalina', trooper: 'asalto.blaster.pistola.semtex.flash.adrenalina', boxeador: 'ingeniero.guantes.cuchillo.frag.flash.adrenalina', jedi: 'asalto.hoja_faro.pistola.semtex.flash.adrenalina.guardian', sith: 'asalto.hoja_niebla.pistola.frag.flash.adrenalina.inquisidor', mosquetero: 'ingeniero.bayoneta.revolver.frag.flash.caja', gangster: 'medico.tommy.pistola.frag.flash.botiquin', granadero: 'asalto.recortada.pistola.frag.flash.adrenalina',
  zapador: 'explorador.silenciado.cuchillo.semtex.flash.carrera', tirador: 'explorador.cerrojo.pistola.semtex.flash.marcar', ametrallador: 'ingeniero.pesada.pistola.frag.flash.caja', legionario: 'ingeniero.escudo.cuchillo.frag.flash.caja',
};
export const PREARMADAS = Object.keys(PRE);
const de = (l, x, alt) => (l.includes(x) ? x : alt);
// deja cualquier texto (también el que llega por red) en un equipo válido
export function partes(c) {
  c = String(c || ''); const [b, p, s, l, t, h, k] = (PRE[c] || c).slice(0, 120).split('.'), base = de(LISTA, b, 'asalto'), principal = PRINCIPALES.includes(p) || ESPECIALES.includes(p) ? p : 'fusil', sec = de(SECUNDARIAS, s, 'pistola');
  return { base, principal, secundaria: sec === principal ? (sec === 'pistola' ? 'cuchillo' : 'pistola') : sec, letal: de(LETALES, l, 'frag'), tactica: de(TACTICAS, t, 'flash'), hab: h in HABILIDADES ? h : 'adrenalina', skin: SKINS[k] ? k : 'tripulante' };
}
export const codigo = (e) => [e.base, e.principal, e.secundaria, e.letal, e.tactica, e.hab, e.skin].join('.');
export const normal = (c) => codigo(partes(c));
const memo = new Map();
export function dato(c) {
  let d = memo.get(c); if (d) return d; if (memo.size > 400) memo.clear(); const e = partes(c), b = BASES[e.base], q = PORTE[e.principal] || {}, h = HABILIDADES[e.hab], sable = Armas.d(e.principal).especial === 'sable';
  d = { ...e, nombre: b.nombre, desc: b.desc, armas: [e.principal, e.secundaria], primaria: e.principal, vida: Math.max(40, b.vida + (q.vida || 0)), vel: Math.round(b.vel * (q.vel || 1) * 100) / 100, blindaje: b.blindaje, regen: q.regen || 0, pared: b.pared || !!q.pared, aura: !!b.aura, granadas: { [e.letal]: 3 + (q.l || 0), [e.tactica]: 2 + (q.t || 0) }, sable, habilidad: h.nombre, espera: h.espera, dura: h.dura };
  memo.set(c, d); return d;
}
export const paraBot = (i) => { const e = partes(PREARMADAS[(i * 7 + 3) % PREARMADAS.length]); if (e.skin === 'tripulante' ? Math.random() < 0.6 : Math.random() < 0.3) e.skin = LISTA_SKINS[Math.floor(Math.random() * LISTA_SKINS.length)]; return codigo(e); };
