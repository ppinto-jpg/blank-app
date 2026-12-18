extends CanvasLayer
var palanca_id: = -1
var palanca_origen: = Vector2.ZERO
var mira_id: = -1
var botones: = { }
var base: Control
func _ready() -> void:
layer = 11
base = Control.new()
base.set_anchors_preset(Control.PRESET_FULL_RECT)
base.mouse_filter = Control.MOUSE_FILTER_IGNORE
base.draw.connect(_dibujar)
add_child(base)
func _j() -> Jugador:
return get_tree().current_scene.get_node_or_null("Jugador")
func _zonas() -> Dictionary:
var s: = base.get_viewport_rect().size
var r: float = minf(s.x, s.y) * 0.085
return {
"disparar": [ Vector2(s.x - r * 2.2, s.y - r * 2.6), r * 1.25],
"apuntar": [ Vector2(s.x - r * 4.9, s.y - r * 1.6), r * 0.85],
"saltar": [ Vector2(s.x - r * 1.5, s.y - r * 5.4), r * 0.85],
"agachar": [ Vector2(s.x - r * 4.2, s.y - r * 4.3), r * 0.8],
"recargar": [ Vector2(s.x - r * 6.6, s.y - r * 3.0), r * 0.7],
"arma": [ Vector2(s.x - r * 6.9, s.y - r * 5.2), r * 0.65],
"golpe": [ Vector2(s.x - r * 4.4, s.y - r * 6.4), r * 0.65],
"accion": [ Vector2(s.x - r * 7.6, s.y - r * 1.2), r * 0.65],
"tabla": [ Vector2(s.x - r * 1.0, r * 1.0), r * 0.55],
"menu": [ Vector2(r * 1.0, r * 1.0), r * 0.55],
}
func _boton_en(p: Vector2) -> String:
var z: = _zonas()
for k in z:
if p.distance_to(z[k][0]) < z[k][1]:
return k
return ""
func _input(e: InputEvent) -> void:
var j: = _j()
if j == null:
return
var s: = base.get_viewport_rect().size
if e is InputEventScreenTouch:
if e.pressed:
var b: = _boton_en(e.position)
if b != "":
	botones[e.index] = b
	_apretar(b, true)
elif e.position.x < s.x * 0.42 and palanca_id == -1:
	palanca_id = e.index
	palanca_origen = e.position
elif mira_id == -1:
	mira_id = e.index
else:
if botones.has(e.index):
	_apretar(botones[e.index], false)
	botones.erase(e.index)
if e.index == palanca_id:
	palanca_id = -1
	j.entrada_mover = Vector2.ZERO
if e.index == mira_id:
	mira_id = -1
base.queue_redraw()
elif e is InputEventScreenDrag:
if e.index == palanca_id:
var d: Vector2 = ( e.position - palanca_origen) / ( min(s.x, s.y) * 0.12)
j.entrada_mover = d.limit_length(1.0)
base.queue_redraw()
elif e.index == mira_id or botones.get(e.index, "") == "disparar":
j.mirar(e.relative * 0.0052 * ( 0.5 if j.arma.apuntando else 1.0))
func _apretar(b: String, on: bool) -> void:
var j: = _j()
match b:
"disparar": j.arma.set_meta("disparo_tactil", on)
"apuntar":
if on: j.arma.set_meta("apuntar_tactil", not(j.arma.get_meta("apuntar_tactil", false) as bool))
"saltar": if on: j.tactil_saltar = true
"agachar": if on: j.tactil_agachar = not j.tactil_agachar
"recargar": if on: j.arma.recargar()
"arma": if on: j.arma.cambiar("pistola" if j.arma.tipo == "fusil" else "fusil")
"golpe": if on: j.arma.golpear()
"accion": j.tactil_accion = on
"tabla":
var h: = get_tree().current_scene.get_node_or_null("HUD")
if h: h.mostrar_tabla = on
"menu": if on: Juego.menu()
func _dibujar() -> void:
var z: = _zonas()
var iconos: = { "disparar": "FUEGO", "apuntar": "MIRA", "saltar": "SALTO", "agachar": "AGACH", "recargar": "RECAR", "arma": "ARMA", "golpe": "GOLPE", "accion": "E", "tabla": "TABLA", "menu": "MENÚ" }
for k in z:
var p: Vector2 = z[k][0]
var r: float = z[k][1]
var on: bool = k in botones.values()
base.draw_circle(p, r, Color(0.05, 0.08, 0.12, 0.55 if not on else 0.8))
base.draw_arc(p, r, 0, TAU, 40, Color(1, 1, 1, 0.5), 2.0)
var tam: = int(clampf(r * 0.42, 11.0, 26.0)) if iconos[k].length() > 1 else int(r * 0.8)
var ancho: = ThemeDB.fallback_font.get_string_size(iconos[k], HORIZONTAL_ALIGNMENT_LEFT, -1, tam).x
base.draw_string(ThemeDB.fallback_font, p + Vector2(- ancho * 0.5, tam * 0.35), iconos[k], HORIZONTAL_ALIGNMENT_LEFT, -1, tam, Color(1, 1, 1, 0.92))
if palanca_id != -1:
var j: = _j()
var rr: float = minf(base.get_viewport_rect().size.x, base.get_viewport_rect().size.y) * 0.12
base.draw_circle(palanca_origen, rr, Color(1, 1, 1, 0.12))
base.draw_circle(palanca_origen + j.entrada_mover * rr, rr * 0.4, Color(1, 1, 1, 0.45))
