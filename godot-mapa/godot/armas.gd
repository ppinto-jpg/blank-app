class_name Armas
const CADERA_F: = Vector3(0.15, -0.205, -0.32)
const MIRA_F: = Vector3(0.0, -0.125, -0.13)
const CADERA_P: = Vector3(0.13, -0.165, -0.3)
const MIRA_P: = Vector3(0.0, -0.084, -0.26)
const SABLE_POS: = Vector3(0.12, -0.22, -0.4)
const SABLE_ROT: = Vector3(1.0, 0.22, -0.3)
static var D: Dictionary = _armar()
static func _a(nombre: String, agarre: String, dano: float, cadencia: float, cargador: int, reserva: int, recarga: float,
		extra: Dictionary = { }) -> Dictionary:
	var d: = {
		"nombre": nombre, "agarre": agarre, "dano": dano, "cabeza": dano * 2.0, "piernas": dano * 0.75,
		"cadencia": cadencia, "cargador": cargador, "reserva": reserva, "recarga": recarga, "auto": false,
		"abre_cadera": 0.012, "abre": 0.0, "alcance_caida": 60.0, "patada": Vector3(9, 6, 5), "subida": 0.008,
		"fov": 55.0 if agarre == "fusil" else 64.0, "sonido": "fusil_disparo", "tono": 1.0, "vol": -2.0, "ruido": 1,
		"cadera": CADERA_F if agarre == "fusil" else CADERA_P, "mira": MIRA_F if agarre == "fusil" else MIRA_P,
		"proyectil": "", "especial": "", "golpe": 0.0, "alcance_golpe": 0.0,
	}
	d.merge(extra, true)
	if extra.has("cabeza_x"): d["cabeza"] = dano * float(extra["cabeza_x"])
	return d
static func _armar() -> Dictionary:
	var a: = { }
	a["fusil"] = _a("Fusil de asalto", "fusil", 26, 0.1, 30, 180, 1.9, { "auto": true, "cabeza_x": 3.5, "alcance_caida": 90.0 })
	a["francotirador"] = _a("Rifle de francotirador", "fusil", 500, 0.95, 3, 30, 2.2, { "cabeza_x": 2.0, "penetra": 4, "abre_cadera": 0.09,
		"telescopica": true, "fov": 16.0, "patada": Vector3(22, 24, 4), "subida": 0.04, "tono": 0.75, "vol": 4.0, "ruido": 2,
		"alcance_caida": 400.0, "mira": Vector3(0, -0.17, -0.12) })
	a["subfusil"] = _a("Subfusil", "fusil", 18, 0.07, 24, 200, 1.5, { "auto": true, "abre_cadera": 0.03, "cabeza_x": 1.4,
		"alcance_caida": 35.0, "patada": Vector3(6, 4, 4), "tono": 1.25, "vol": -4.0 })
	a["ametralladora"] = _a("Ametralladora", "fusil", 20, 0.085, 60, 300, 3.4, { "auto": true, "abre_cadera": 0.035, "cabeza_x": 1.4,
		"patada": Vector3(8, 6, 6), "tono": 0.92, "fov": 58.0 })
	a["escopeta"] = _a("Escopeta", "fusil", 13, 0.55, 6, 40, 0.5, { "perdigones": 10, "abre": 0.05, "cabeza_x": 1.6,
		"alcance": 12.0, "patada": Vector3(20, 17, 6), "subida": 0.03, "tono": 0.6, "vol": 1.5, "ruido": 2, "por_cartucho": true, "fov": 66.0 })
	a["semi"] = _a("Fusil semiautomático", "fusil", 38, 0.22, 8, 64, 1.6, { "visor": true, "cabeza_x": 2.0, "fov": 34.0, "abre_cadera": 0.02,
		"patada": Vector3(14, 12, 4), "subida": 0.02, "tono": 0.88, "alcance_caida": 140.0 })
	a["cohete"] = _a("Lanzacohetes", "fusil", 260, 1.0, 1, 20, 1.6, { "proyectil": "cohete", "vel_proy": 38.0, "radio": 8.0, "mira": Vector3(0.135, -0.17, -0.2),
		"abre_cadera": 0.01, "patada": Vector3(26, 14, 4), "subida": 0.05, "sonido": "cohete", "tono": 1.0, "vol": 2.0, "ruido": 2, "fov": 50.0 })
	a["uzis"] = _a("Uzis dobles", "pistola", 15, 0.05, 40, 240, 1.4, { "auto": true, "abre_cadera": 0.05, "abre": 0.01, "cabeza_x": 1.3,
		"alcance_caida": 30.0, "mira": Vector3(0, -0.112, -0.26), "patada": Vector3(5, 4, 6), "tono": 1.5, "vol": -5.0, "fov": 62.0 })
	a["famas"] = _a("FAMAS de ráfaga", "fusil", 26, 0.42, 30, 180, 1.6, { "rafaga": 3, "entre_rafaga": 0.065, "cabeza_x": 1.5,
		"patada": Vector3(7, 5, 3), "tono": 1.1, "fov": 48.0, "alcance_caida": 110.0 })
	a["ballesta"] = _a("Ballesta explosiva", "fusil", 150, 0.9, 1, 25, 1.2, { "proyectil": "virote", "vel_proy": 70.0, "abre_cadera": 0.02,
		"fov": 36.0, "patada": Vector3(6, 4, 2), "sonido": "ballesta", "vol": -2.0, "ruido": 0 })
	a["blaster"] = _a("Bláster", "fusil", 34, 0.24, 12, 96, 1.5, { "proyectil": "plasma", "vel_proy": 60.0, "cabeza_x": 1.6,
		"sonido": "blaster", "vol": -3.0, "patada": Vector3(6, 6, 3), "fov": 48.0 })
	a["pistola"] = _a("Pistola", "pistola", 22, 0.15, 12, 72, 1.2, { "cabeza_x": 3.0, "patada": Vector3(11, 10, 4), "subida": 0.012, "tono": 1.4, "vol": -7.0 })
	a["revolver"] = _a("Revólver .357", "pistola", 55, 0.45, 6, 36, 2.4, { "mira": Vector3(0, -0.102, -0.26), "cabeza_x": 2.4, "patada": Vector3(30, 34, 8), "subida": 0.05,
		"sonido": "revolver", "tono": 1.0, "vol": 10.0, "ruido": 3, "alcance_caida": 80.0 })
	a["tommy"] = _a("Thompson Tommy Gun", "fusil", 17, 0.075, 120, 960, 10.0, { "auto": true, "abre_cadera": 0.04, "cabeza_x": 1.5,
		"patada": Vector3(7, 5, 7), "tono": 0.85, "alcance_caida": 45.0 })
	a["bayoneta"] = _a("Mosquete con bayoneta", "fusil", 500, 0.6, 1, 40, 4.0, { "cabeza_x": 2.2, "abre_cadera": 0.035, "penetra": 9, "mira": Vector3(0, -0.108, -0.2),
		"patada": Vector3(34, 30, 10), "subida": 0.06, "sonido": "mosquete", "vol": 8.0, "ruido": 3, "especial": "bayoneta",
		"golpe": 500.0, "alcance_golpe": 3.1, "fov": 46.0, "alcance_caida": 200.0 })
	a["recortada"] = _a("Escopeta recortada", "fusil", 16, 0.28, 2, 36, 1.7, { "perdigones": 11, "abre": 0.075, "alcance": 9.0,
		"patada": Vector3(28, 22, 8), "subida": 0.04, "tono": 0.55, "vol": 3.0, "ruido": 2, "fov": 66.0 })
	a["cerrojo"] = _a("Rifle de cerrojo", "fusil", 500, 1.25, 5, 35, 2.4, { "cabeza_x": 2.0, "penetra": 4, "abre_cadera": 0.1, "telescopica": true,
		"fov": 14.0, "patada": Vector3(26, 28, 4), "subida": 0.045, "tono": 0.72, "vol": 5.0, "ruido": 2, "alcance_caida": 500.0,
		"mira": Vector3(0, -0.17, -0.12) })
	a["pesada"] = _a("Ametralladora pesada", "fusil", 30, 0.1, 100, 300, 4.6, { "auto": true, "abre_cadera": 0.055, "cabeza_x": 1.4,
		"patada": Vector3(12, 8, 8), "tono": 0.7, "vol": 2.0, "ruido": 2, "fov": 60.0 })
	a["silenciado"] = _a("Subfusil con silenciador", "fusil", 19, 0.065, 32, 224, 1.3, { "auto": true, "abre_cadera": 0.032,
		"cabeza_x": 1.45, "alcance_caida": 40.0, "patada": Vector3(5, 4, 3), "tono": 2.2, "vol": -16.0, "ruido": 0 })
	a["cuchillo"] = _a("Cuchillo", "mano", 0, 0.35, 0, 0, 0.0, { "golpe": 55.0, "alcance_golpe": 2.5, "especial": "cuchillo" })
	a["sable_jedi"] = _a("Sable de luz (azul)", "sable", 0, 0.32, 0, 0, 0.0, { "golpe": 70.0, "alcance_golpe": 2.9, "especial": "sable",
		"color": Color(0.35, 0.65, 1.0), "cadera": SABLE_POS, "mira": SABLE_POS, "rot_base": SABLE_ROT })
	a["sable_sith"] = _a("Sable de luz (rojo)", "sable", 0, 0.32, 0, 0, 0.0, { "golpe": 75.0, "alcance_golpe": 2.9, "especial": "sable",
		"color": Color(1.0, 0.12, 0.1), "cadera": SABLE_POS, "mira": SABLE_POS, "rot_base": SABLE_ROT })
	a["guantes"] = _a("Guantes de boxeo", "mano", 0, 0.22, 0, 0, 0.0, { "golpe": 34.0, "alcance_golpe": 2.2, "especial": "guantes" })
	a["escudo"] = _a("Escudo romano", "mano", 0, 0.75, 0, 0, 0.0, { "golpe": 20.0, "alcance_golpe": 2.8, "especial": "escudo" })
	a["tirador"] = a["cerrojo"]
	return a
static func d(tipo: String) -> Dictionary:
	return D.get(tipo, D["fusil"])
static func es_mano(tipo: String) -> bool:
	return d(tipo)["agarre"] in["mano", "sable"]
static var LISTA: Array = D.keys()
static func indice(tipo: String) -> int:
	return maxi(0, LISTA.find(tipo))
