// Tabla de armas, con los mismos números que el original.
import { V, C } from './base.js';
const CADERA_F = V(0.15, -0.205, -0.32);
const MIRA_F = V(0.0, -0.125, -0.13);
const CADERA_P = V(0.13, -0.165, -0.3);
const MIRA_P = V(0.0, -0.084, -0.26);
const SABLE_POS = V(0.12, -0.22, -0.4);
const SABLE_ROT = V(1.0, 0.22, -0.3);

function _a(nombre, agarre, dano, cadencia, cargador, reserva, recarga, extra = {}) {
  const f = agarre === 'fusil';
  const d = {
    nombre, agarre, dano, cabeza: dano * 2, piernas: dano * 0.75, cadencia, cargador, reserva, recarga, auto: false,
    abre_cadera: 0.012, abre: 0, alcance_caida: 60, patada: V(9, 6, 5), subida: 0.008,
    fov: f ? 55 : 64, sonido: 'fusil_disparo', tono: 1, vol: -2, ruido: 1,
    cadera: f ? CADERA_F : CADERA_P, mira: f ? MIRA_F : MIRA_P,
    proyectil: '', especial: '', golpe: 0, alcance_golpe: 0, rot_base: V(0, 0, 0), ...extra,
  };
  if ('cabeza_x' in extra) d.cabeza = dano * extra.cabeza_x;
  return d;
}
const a = {};
a["fusil"] = _a("Fusil de asalto", "fusil", 26, 0.1, 30, 180, 1.9, { "auto": true, "cabeza_x": 3.5, "alcance_caida": 90.0 })
a["francotirador"] = _a("Rifle de francotirador", "fusil", 500, 0.95, 3, 30, 2.2, { "cabeza_x": 2.0, "penetra": 4, "abre_cadera": 0.09,
    "telescopica": true, "fov": 16.0, "patada": V(22, 24, 4), "subida": 0.04, "tono": 0.75, "vol": 4.0, "ruido": 2,
    "alcance_caida": 400.0, "mira": V(0, -0.17, -0.12) })
a["subfusil"] = _a("Subfusil", "fusil", 18, 0.07, 24, 200, 1.5, { "auto": true, "abre_cadera": 0.03, "cabeza_x": 1.4,
    "alcance_caida": 35.0, "patada": V(6, 4, 4), "tono": 1.25, "vol": -4.0 })
a["ametralladora"] = _a("Ametralladora", "fusil", 20, 0.085, 60, 300, 3.4, { "auto": true, "abre_cadera": 0.035, "cabeza_x": 1.4,
    "patada": V(8, 6, 6), "tono": 0.92, "fov": 58.0 })
a["escopeta"] = _a("Escopeta", "fusil", 13, 0.55, 6, 40, 0.5, { "perdigones": 10, "abre": 0.05, "cabeza_x": 1.6,
    "alcance": 12.0, "patada": V(20, 17, 6), "subida": 0.03, "tono": 0.6, "vol": 1.5, "ruido": 2, "por_cartucho": true, "fov": 66.0 })
a["semi"] = _a("Fusil semiautomático", "fusil", 38, 0.22, 8, 64, 1.6, { "visor": true, "cabeza_x": 2.0, "fov": 34.0, "abre_cadera": 0.02,
    "patada": V(14, 12, 4), "subida": 0.02, "tono": 0.88, "alcance_caida": 140.0 })
a["cohete"] = _a("Lanzacohetes", "fusil", 260, 1.0, 1, 20, 1.6, { "proyectil": "cohete", "vel_proy": 38.0, "radio": 8.0, "mira": V(0.135, -0.17, -0.2),
    "abre_cadera": 0.01, "patada": V(26, 14, 4), "subida": 0.05, "sonido": "cohete", "tono": 1.0, "vol": 2.0, "ruido": 2, "fov": 50.0 })
a["uzis"] = _a("Uzis dobles", "pistola", 15, 0.05, 40, 240, 1.4, { "auto": true, "abre_cadera": 0.05, "abre": 0.01, "cabeza_x": 1.3,
    "alcance_caida": 30.0, "mira": V(0, -0.112, -0.26), "patada": V(5, 4, 6), "tono": 1.5, "vol": -5.0, "fov": 62.0 })
a["famas"] = _a("FAMAS de ráfaga", "fusil", 26, 0.42, 30, 180, 1.6, { "rafaga": 3, "entre_rafaga": 0.065, "cabeza_x": 1.5,
    "patada": V(7, 5, 3), "tono": 1.1, "fov": 48.0, "alcance_caida": 110.0 })
a["ballesta"] = _a("Ballesta explosiva", "fusil", 150, 0.9, 1, 25, 1.2, { "proyectil": "virote", "vel_proy": 70.0, "abre_cadera": 0.02,
    "fov": 36.0, "patada": V(6, 4, 2), "sonido": "ballesta", "vol": -2.0, "ruido": 0 })
a["blaster"] = _a("Bláster", "fusil", 34, 0.24, 12, 96, 1.5, { "proyectil": "plasma", "vel_proy": 60.0, "cabeza_x": 1.6,
    "sonido": "blaster", "vol": -3.0, "patada": V(6, 6, 3), "fov": 48.0 })
a["pistola"] = _a("Pistola", "pistola", 22, 0.15, 12, 72, 1.2, { "cabeza_x": 3.0, "patada": V(11, 10, 4), "subida": 0.012, "tono": 1.4, "vol": -7.0 })
a["revolver"] = _a("Revólver .357", "pistola", 55, 0.12, 6, 36, 2.4, { "cad_bot": 0.45, "mira": V(0, -0.102, -0.26), "cabeza_x": 2.4, "patada": V(30, 34, 8), "subida": 0.05,
    "sonido": "revolver", "tono": 1.0, "vol": 10.0, "ruido": 3, "alcance_caida": 80.0 })
a["tommy"] = _a("Thompson Tommy Gun", "fusil", 17, 0.075, 120, 960, 10.0, { "auto": true, "abre_cadera": 0.04, "cabeza_x": 1.5,
    "patada": V(7, 5, 7), "tono": 0.85, "alcance_caida": 45.0 })
a["bayoneta"] = _a("Mosquete con bayoneta", "fusil", 500, 0.6, 1, 40, 4.0, { "cabeza_x": 2.2, "abre_cadera": 0.035, "penetra": 9, "mira": V(0, -0.108, -0.2),
    "patada": V(34, 30, 10), "subida": 0.06, "sonido": "mosquete", "vol": 8.0, "ruido": 3, "especial": "bayoneta",
    "golpe": 500.0, "alcance_golpe": 3.1, "fov": 46.0, "alcance_caida": 200.0 })
a["recortada"] = _a("Escopeta recortada", "fusil", 16, 0.28, 2, 36, 1.7, { "perdigones": 11, "abre": 0.075, "alcance": 9.0,
    "patada": V(28, 22, 8), "subida": 0.04, "tono": 0.55, "vol": 3.0, "ruido": 2, "fov": 66.0 })
a["cerrojo"] = _a("Rifle de cerrojo", "fusil", 500, 1.25, 5, 35, 2.4, { "cabeza_x": 2.0, "penetra": 4, "abre_cadera": 0.1, "telescopica": true,
    "fov": 14.0, "patada": V(26, 28, 4), "subida": 0.045, "tono": 0.72, "vol": 5.0, "ruido": 2, "alcance_caida": 500.0,
    "mira": V(0, -0.17, -0.12) })
a["pesada"] = _a("Ametralladora pesada", "fusil", 30, 0.1, 100, 300, 4.6, { "auto": true, "abre_cadera": 0.055, "cabeza_x": 1.4,
    "patada": V(12, 8, 8), "tono": 0.7, "vol": 2.0, "ruido": 2, "fov": 60.0 })
a["silenciado"] = _a("Subfusil con silenciador", "fusil", 19, 0.065, 32, 224, 1.3, { "auto": true, "abre_cadera": 0.032,
    "cabeza_x": 1.45, "alcance_caida": 40.0, "patada": V(5, 4, 3), "tono": 2.2, "vol": -16.0, "ruido": 0 })
a["cuchillo"] = _a("Cuchillo", "mano", 0, 0.35, 0, 0, 0.0, { "golpe": 55.0, "alcance_golpe": 2.5, "especial": "cuchillo" })
a["hoja_faro"] = _a("Hoja de faro", "sable", 0, 0.38, 0, 0, 0.0, { "golpe": 60.0, "alcance_golpe": 2.9, "especial": "sable",
    "color": C(1.0, 0.72, 0.22), "cadera": SABLE_POS, "mira": SABLE_POS, "rot_base": SABLE_ROT })
a["hoja_niebla"] = _a("Hoja de niebla", "sable", 0, 0.38, 0, 0, 0.0, { "golpe": 60.0, "alcance_golpe": 2.9, "especial": "sable",
    "color": C(0.62, 0.2, 1.0), "cadera": SABLE_POS, "mira": SABLE_POS, "rot_base": SABLE_ROT })
a["guantes"] = _a("Guantes de boxeo", "mano", 0, 0.22, 0, 0, 0.0, { "golpe": 34.0, "alcance_golpe": 2.2, "especial": "guantes" })
a["escudo"] = _a("Escudo romano", "mano", 0, 0.75, 0, 0, 0.0, { "golpe": 20.0, "alcance_golpe": 2.8, "especial": "escudo" })
a["tirador"] = a["cerrojo"]
a["revolver_sil"] = _a("Revólver silenciado", "pistola", 55, 0.12, 6, 36, 2.2, { "cad_bot": 0.45, "mira": V(0, -0.102, -0.26), "cabeza_x": 2.4, "abre_cadera": 0.01, "patada": V(18, 20, 5), "subida": 0.03,
    "sonido": "fusil_disparo", "tono": 2.1, "vol": -15.0, "ruido": 0, "alcance_caida": 45.0 })

export const D = a;
export const d = (t) => D[t] || D.fusil;
export const esMano = (t) => ['mano', 'sable'].includes(d(t).agarre);
export const LISTA = Object.keys(D);
export const indice = (t) => Math.max(0, LISTA.indexOf(t));
