extends Node
const MODOS: = {
	"todos": { "nombre": "Todos contra todos", "desc": "Cada uno por su cuenta contra bots. Gana el primero en 30 bajas o el que más tiene a los 6 minutos.", "equipos": false },
	"equipos": { "nombre": "Equipos", "desc": "Puente contra Proa, 6 por lado. Gana el primero en 30 bajas.", "equipos": true },
	"conquista": { "nombre": "Conquista de bases", "desc": "Cinco bases de popa a proa. Quedate cerca para tomarlas; cada base suma puntos. Gana el primero en 200.", "equipos": true },
	"bomba": { "nombre": "Buscar y destruir", "desc": "Sin reaparecer. Atacantes plantan la carga en A (sala de máquinas) o B (bodega 2); defensores la desactivan. Gana el primero en 4 rondas.", "equipos": true },
}
const EQUIPOS: = { "puente": { "nombre": "Puente", "color": Color(0.36, 0.78, 1.0) }, "proa": { "nombre": "Proa", "color": Color(1.0, 0.35, 0.29) } }
const DIFICULTAD: = {
	"facil": { "nombre": "Fácil", "punteria": 0.6, "reaccion": 1.4, "dano": 0.7 },
	"normal": { "nombre": "Normal", "punteria": 1.0, "reaccion": 1.0, "dano": 1.0 },
	"dificil": { "nombre": "Difícil", "punteria": 1.35, "reaccion": 0.7, "dano": 1.2 },
}
var nombre: = "Marinero"
var modo: = "equipos"
var dificultad: = "normal"
var bots: = 11
var sensibilidad: = 1.0
var calidad: = "alta"
var campo_vision: = 78.0
var red: = ""
var sala: = ""
var auto: = ""
var clase: = "asalto"
# ventajas elegidas (una por ranura). Las de la vida actual quedan fijas hasta reaparecer.
var ventajas: Array = ["maratonista", "manos", "sombra"]
var _activas: Array = []
func fijar_ventajas() -> void:
	_activas = ventajas.duplicate()
func tiene(v: String) -> bool:
	return v in _activas
var probar_red: = false
func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--modo="): modo = a.substr(7)
		elif a.begins_with("--bots="): bots = int(a.substr(7))
		elif a.begins_with("--clase="): clase = a.substr(8)
		elif a.begins_with("--ventajas="): ventajas = Array(a.substr(11).split(","))
	if OS.get_cmdline_user_args().size() > 0: return
	var c: = ConfigFile.new()
	if DisplayServer.is_touchscreen_available():
		calidad = "media"
		bots = 7
	if c.load("user://ajustes.cfg") == OK:
		nombre = c.get_value("j", "nombre", nombre)
		modo = c.get_value("j", "modo", modo)
		dificultad = c.get_value("j", "dificultad", dificultad)
		bots = c.get_value("j", "bots", bots)
		sensibilidad = c.get_value("j", "sensibilidad", sensibilidad)
		calidad = c.get_value("j", "calidad", calidad)
		campo_vision = c.get_value("j", "campo_vision", campo_vision)
		clase = c.get_value("j", "clase", clase)
		var vg: Array = c.get_value("j", "ventajas", ventajas)
		if vg.size() == 3: ventajas = vg
	if OS.has_feature("web"):
		var q: String = str(JavaScriptBridge.eval("location.search", true))
		for par in q.trim_prefix("?").split("&"):
			var kv: = par.split("=")
			if kv.size() == 2 and kv[0] == "sala" and kv[1] != "":
				sala = kv[1].to_lower()
			if kv.size() == 2 and kv[0] == "auto": auto = kv[1]
			if kv.size() == 2 and kv[0] == "modo": modo = kv[1]
			if kv.size() == 2 and kv[0] == "bots": bots = int(kv[1])
			if kv.size() == 2 and kv[0] == "nombre": nombre = kv[1].uri_decode()
			if kv.size() == 2 and kv[0] == "clase": clase = kv[1]
			if kv.size() == 2 and kv[0] == "probar": probar_red = true
func guardar() -> void:
	var c: = ConfigFile.new()
	for k in["nombre", "modo", "dificultad", "bots", "sensibilidad", "calidad", "campo_vision", "clase", "ventajas"]:
		c.set_value("j", k, get(k))
	c.save("user://ajustes.cfg")
func con_equipos() -> bool:
	return MODOS[modo]["equipos"]
func jugar() -> void:
	guardar()
	get_tree().change_scene_to_file("res://scenes/main.tscn")
func menu() -> void:
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	red = ""
	get_tree().change_scene_to_file("res://scenes/menu.tscn")
