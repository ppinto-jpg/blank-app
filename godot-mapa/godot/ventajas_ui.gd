extends VBoxContainer
# Ventajas: tres ranuras, se elige una por fila. Nombres, reglas e íconos propios del juego (dibujados acá).
const RANURAS: = [
	["Cuerpo", Color(0.25, 0.55, 0.95), ["maratonista", "pies", "chaleco", "trepador"]],
	["Arma", Color(0.9, 0.3, 0.22), ["manos", "bolsa", "acero", "pulso"]],
	["Táctica", Color(0.25, 0.72, 0.4), ["sombra", "rebusque", "oido", "aire"]],
]
const D: = {
	"maratonista": ["Maratonista", "Te movés 9 % más rápido, siempre."],
	"pies": ["Pies de gato", "Tus pasos casi no se oyen y agachado vas 50 % más rápido."],
	"chaleco": ["Antiesquirla", "Las explosiones te sacan menos de la mitad."],
	"trepador": ["Gaviero", "Saltás apoyándote en las paredes con cualquier clase."],
	"manos": ["Manos rápidas", "Recargás en un 35 % menos de tiempo y cambiás de arma el doble de rápido."],
	"bolsa": ["Pañolero", "50 % más de munición y una granada extra de cada tipo."],
	"acero": ["Punta de acero", "Tus balas atraviesan mamparos y enemigos."],
	"pulso": ["Pulso firme", "Casi la mitad de retroceso y menos dispersión."],
	"sombra": ["Polizón", "Tus disparos no te marcan en el minimapa y los bots te oyen de más cerca."],
	"rebusque": ["Rebusque", "Cada baja te da un cargador y una granada."],
	"oido": ["Oído de sonar", "Ves en el minimapa a los enemigos a menos de 18 m."],
	"aire": ["Segundo aire", "Cada baja te cura 35 de vida."],
}
var columnas: = 4
var compacto: = false
var _desc: Label
var _botones: = { }

static func color_de(id: String) -> Color:
	for r in RANURAS:
		if id in r[2]: return r[1]
	return Color.GRAY

# insignia: chapa hexagonal del color de la ranura con el dibujo en blanco
static func icono(c: CanvasItem, cen: Vector2, r: float, id: String, viva: = true) -> void:
	var col: = color_de(id)
	if not viva: col = col.lerp(Color(0.25, 0.28, 0.32), 0.7)
	var hex: = PackedVector2Array()
	for k in 6: hex.append(cen + Vector2.from_angle(PI / 6 + TAU * k / 6.0) * r)
	c.draw_colored_polygon(hex, col.darkened(0.45))
	var borde: = hex.duplicate(); borde.append(hex[0])
	c.draw_polyline(borde, col.lightened(0.25), maxf(1.5, r * 0.09), true)
	var b: = Color(1, 1, 1, 0.96 if viva else 0.6)
	var g: = maxf(1.5, r * 0.13)
	var L: = func(a: Vector2, z: Vector2) -> void: c.draw_line(cen + a * r, cen + z * r, b, g, true)
	var P: = func(pts: Array) -> void:
		var q: = PackedVector2Array()
		for v in pts: q.append(cen + (v as Vector2) * r)
		c.draw_colored_polygon(q, b)
	match id:
		"maratonista":   # tres galones hacia adelante
			for k in 3:
				var x: = -0.42 + k * 0.32
				L.call(Vector2(x, -0.36), Vector2(x + 0.26, 0)); L.call(Vector2(x + 0.26, 0), Vector2(x, 0.36))
		"pies":          # huella
			P.call([Vector2(-0.24, 0.02), Vector2(0.24, 0.02), Vector2(0.32, 0.32), Vector2(0.12, 0.46), Vector2(-0.12, 0.46), Vector2(-0.32, 0.32)])
			for q in [Vector2(-0.38, -0.12), Vector2(-0.14, -0.34), Vector2(0.14, -0.34), Vector2(0.38, -0.12)]: c.draw_circle(cen + q * r, r * 0.13, b)
		"chaleco":       # escudo con esquirla
			P.call([Vector2(-0.38, -0.42), Vector2(0.38, -0.42), Vector2(0.38, 0.08), Vector2(0, 0.52), Vector2(-0.38, 0.08)])
			c.draw_line(cen + Vector2(-0.2, -0.2) * r, cen + Vector2(0.18, 0.18) * r, col.darkened(0.45), g)
			c.draw_line(cen + Vector2(0.2, -0.2) * r, cen + Vector2(-0.18, 0.18) * r, col.darkened(0.45), g)
		"trepador":      # pared y flecha que rebota
			L.call(Vector2(0.4, -0.5), Vector2(0.4, 0.5)); L.call(Vector2(-0.4, 0.42), Vector2(0.26, 0.05)); L.call(Vector2(0.26, 0.05), Vector2(-0.24, -0.4))
			P.call([Vector2(-0.42, -0.5), Vector2(-0.08, -0.44), Vector2(-0.34, -0.14)])
		"manos":         # flecha circular y cargador
			c.draw_arc(cen, r * 0.44, -0.4, PI * 1.45, 24, b, g, true)
			P.call([Vector2(0.24, -0.42), Vector2(0.6, -0.2), Vector2(0.26, 0.04)])
			P.call([Vector2(-0.1, -0.2), Vector2(0.1, -0.2), Vector2(0.1, 0.22), Vector2(-0.1, 0.22)])
		"bolsa":         # tres cartuchos
			for x in [-0.32, 0.0, 0.32]: P.call([Vector2(x - 0.11, 0.42), Vector2(x - 0.11, -0.16), Vector2(x, -0.44), Vector2(x + 0.11, -0.16), Vector2(x + 0.11, 0.42)])
		"acero":         # bala que cruza un mamparo
			L.call(Vector2(0.02, -0.5), Vector2(0.02, -0.16)); L.call(Vector2(0.02, 0.16), Vector2(0.02, 0.5)); L.call(Vector2(-0.55, 0), Vector2(0.3, 0))
			P.call([Vector2(0.26, -0.17), Vector2(0.6, 0), Vector2(0.26, 0.17)])
		"pulso":         # mira
			c.draw_arc(cen, r * 0.36, 0, TAU, 28, b, g, true); c.draw_circle(cen, r * 0.09, b)
			for d in [Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT]: L.call(d * 0.3, d * 0.6)
		"sombra":        # ojo tachado
			P.call([Vector2(-0.55, 0), Vector2(-0.2, -0.26), Vector2(0.2, -0.26), Vector2(0.55, 0), Vector2(0.2, 0.26), Vector2(-0.2, 0.26)])
			c.draw_circle(cen, r * 0.15, col.darkened(0.45)); L.call(Vector2(-0.42, 0.46), Vector2(0.42, -0.46))
		"rebusque":      # caja abierta con flecha
			L.call(Vector2(-0.42, 0.02), Vector2(-0.42, 0.44)); L.call(Vector2(-0.42, 0.44), Vector2(0.42, 0.44)); L.call(Vector2(0.42, 0.44), Vector2(0.42, 0.02)); L.call(Vector2(0, -0.5), Vector2(0, 0.0))
			P.call([Vector2(-0.22, -0.06), Vector2(0.22, -0.06), Vector2(0, 0.24)])
		"oido":          # ondas de sonar
			c.draw_circle(cen + Vector2(-0.36, 0.3) * r, r * 0.13, b)
			for k in 3: c.draw_arc(cen + Vector2(-0.36, 0.3) * r, r * (0.32 + k * 0.24), -PI * 0.5, 0.0, 16, b, g, true)
		"aire":          # cruz y pulso
			P.call([Vector2(-0.13, -0.48), Vector2(0.13, -0.48), Vector2(0.13, 0.48), Vector2(-0.13, 0.48)]); P.call([Vector2(-0.48, -0.13), Vector2(0.48, -0.13), Vector2(0.48, 0.13), Vector2(-0.48, 0.13)])

class Insignia extends Control:
	var id: = ""
	var viva: = true
	func _draw() -> void:
		load("res://scripts/ventajas_ui.gd").icono(self, size * 0.5, minf(size.x, size.y) * 0.48, id, viva)

# las tres de esta vida, chiquitas, al lado del minimapa
class Fila extends Control:
	var lado: = 24.0
	func _ready() -> void: mouse_filter = Control.MOUSE_FILTER_IGNORE
	func _draw() -> void:
		for k in Juego._activas.size():
			load("res://scripts/ventajas_ui.gd").icono(self, Vector2(lado * (0.5 + k * 1.12), lado * 0.5), lado * 0.48, Juego._activas[k])

func _ready() -> void:
	add_theme_constant_override("separation", 4)
	for i in RANURAS.size():
		var g: = GridContainer.new()
		g.columns = columnas
		g.add_theme_constant_override("h_separation", 6)
		for id in RANURAS[i][2]:
			var b: = Button.new()
			b.toggle_mode = true
			b.focus_mode = Control.FOCUS_NONE
			b.custom_minimum_size = Vector2(0, 40 if compacto else 54)
			b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			b.text = "             " + str(D[id][0])
			b.alignment = HORIZONTAL_ALIGNMENT_LEFT
			b.add_theme_font_size_override("font_size", 15)
			var ins: = Insignia.new()
			ins.id = id
			ins.mouse_filter = Control.MOUSE_FILTER_IGNORE
			ins.size = Vector2(36, 36) if compacto else Vector2(48, 48)
			ins.position = Vector2(4, 2 if compacto else 3)
			b.add_child(ins)
			b.pressed.connect(_elegir.bind(i, id))
			b.mouse_entered.connect(func(): _desc.text = "%s · %s" % D[id])
			g.add_child(b)
			_botones[id] = [b, ins]
		add_child(g)
	_desc = Label.new()
	_desc.add_theme_font_size_override("font_size", 15)
	_desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_desc.custom_minimum_size = Vector2(600, 24)
	add_child(_desc)
	_pintar()
	_desc.text = "Tocá una para elegirla. Quedan fijas durante toda la partida."

func _elegir(i: int, id: String) -> void:
	Juego.ventajas[i] = id
	Juego.guardar()
	_desc.text = "%s · %s" % D[id]
	_pintar()

func _pintar() -> void:
	for id in _botones:
		var on: bool = id in Juego.ventajas
		(_botones[id][0] as Button).button_pressed = on
		(_botones[id][1] as Insignia).viva = on
		(_botones[id][1] as Insignia).queue_redraw()
