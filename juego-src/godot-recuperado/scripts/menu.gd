extends Control
var modo_btns: = { }
var desc: Label
var nombre: LineEdit
var dif: OptionButton
var bots_s: HSlider
var bots_l: Label
var sens: HSlider
var fov: HSlider
var calidad: OptionButton
var codigo: LineEdit
var estado: Label
func _ready() -> void:
set_anchors_preset(Control.PRESET_FULL_RECT)
Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
var fondo: = TextureRect.new()
fondo.texture = load("res://assets/menu_fondo.jpg")
fondo.set_anchors_preset(Control.PRESET_FULL_RECT)
fondo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
fondo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
add_child(fondo)
var velo: = ColorRect.new()
velo.color = Color(0.02, 0.04, 0.08, 0.45)
velo.set_anchors_preset(Control.PRESET_FULL_RECT)
add_child(velo)
var scroll: = ScrollContainer.new()
scroll.set_anchors_preset(Control.PRESET_FULL_RECT)
scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
add_child(scroll)
var centro: = CenterContainer.new()
centro.size_flags_horizontal = Control.SIZE_EXPAND_FILL
centro.size_flags_vertical = Control.SIZE_EXPAND_FILL
scroll.add_child(centro)
var panel: = PanelContainer.new()
var sb: = StyleBoxFlat.new()
sb.bg_color = Color(0.04, 0.07, 0.12, 0.86)
sb.set_corner_radius_all(16)
sb.content_margin_left = 28 ; sb.content_margin_right = 28 ; sb.content_margin_top = 22 ; sb.content_margin_bottom = 22
panel.add_theme_stylebox_override("panel", sb)
panel.custom_minimum_size = Vector2(minf(760, get_viewport_rect().size.x - 20), 0)
centro.add_child(panel)
var vb: = VBoxContainer.new()
vb.add_theme_constant_override("separation", 12)
panel.add_child(vb)
var titulo: = _l("OBT 12.000 · A bordo", 40, Color(1, 1, 1))
vb.add_child(titulo)
vb.add_child(_l("Shooter en el buque portacontenedores AG-01", 17, Color(0.7, 0.82, 0.95)))
var fila: = HBoxContainer.new()
fila.add_child(_l("Nombre", 18, Color(0.85, 0.9, 1)))
nombre = LineEdit.new() ; nombre.text = Juego.nombre ; nombre.max_length = 16 ; nombre.custom_minimum_size = Vector2(240, 40)
nombre.add_theme_font_size_override("font_size", 18)
fila.add_child(nombre)
vb.add_child(fila)
var grilla: = GridContainer.new()
grilla.columns = 2
grilla.add_theme_constant_override("h_separation", 10)
grilla.add_theme_constant_override("v_separation", 10)
for m in Juego.MODOS:
var b: = Button.new()
b.text = Juego.MODOS[m]["nombre"]
b.toggle_mode = true
b.custom_minimum_size = Vector2(330, 56)
b.add_theme_font_size_override("font_size", 20)
b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
b.pressed.connect(_elegir.bind(m))
grilla.add_child(b)
modo_btns[m] = b
vb.add_child(grilla)
desc = _l("", 16, Color(0.85, 0.9, 0.95))
desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
desc.custom_minimum_size = Vector2(600, 44)
vb.add_child(desc)
var f2: = HBoxContainer.new()
f2.add_theme_constant_override("separation", 14)
f2.add_child(_l("Dificultad", 18, Color(0.85, 0.9, 1)))
dif = OptionButton.new()
for k in Juego.DIFICULTAD: dif.add_item(Juego.DIFICULTAD[k]["nombre"])
dif.selected = Juego.DIFICULTAD.keys().find(Juego.dificultad)
dif.add_theme_font_size_override("font_size", 18)
f2.add_child(dif)
bots_l = _l("", 18, Color(0.85, 0.9, 1))
f2.add_child(bots_l)
bots_s = HSlider.new() ; bots_s.min_value = 1 ; bots_s.max_value = 15 ; bots_s.step = 1 ; bots_s.value = Juego.bots
bots_s.custom_minimum_size = Vector2(180, 30)
bots_s.value_changed.connect(func(_v): bots_l.text = "Bots: %d" % int(bots_s.value))
bots_l.text = "Bots: %d" % Juego.bots
f2.add_child(bots_s)
vb.add_child(f2)
var jugar: = Button.new()
jugar.text = "Embarcar"
jugar.custom_minimum_size = Vector2(0, 64)
jugar.add_theme_font_size_override("font_size", 26)
jugar.pressed.connect(_jugar)
vb.add_child(jugar)
vb.add_child(HSeparator.new())
vb.add_child(_l("Online por internet (con amigos)", 20, Color(1, 1, 1)))
var f3: = HBoxContainer.new()
f3.add_theme_constant_override("separation", 10)
var crear: = Button.new() ; crear.text = "Crear sala" ; crear.custom_minimum_size = Vector2(150, 46)
crear.add_theme_font_size_override("font_size", 18)
crear.pressed.connect(_crear_sala)
f3.add_child(crear)
codigo = LineEdit.new() ; codigo.placeholder_text = "código" ; codigo.text = Juego.sala ; codigo.custom_minimum_size = Vector2(140, 46) ; codigo.max_length = 12
codigo.add_theme_font_size_override("font_size", 18)
f3.add_child(codigo)
var unir: = Button.new() ; unir.text = "Unirme" ; unir.custom_minimum_size = Vector2(120, 46)
unir.add_theme_font_size_override("font_size", 18)
unir.pressed.connect(_unirse)
f3.add_child(unir)
vb.add_child(f3)
estado = _l("El que crea la sala elige el modo (Todos contra todos o Equipos) y tiene que dejar su juego abierto. Los demás entran con el código o con el link.", 14, Color(0.75, 0.82, 0.9))
estado.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
estado.custom_minimum_size = Vector2(600, 0)
vb.add_child(estado)
vb.add_child(HSeparator.new())
var f4: = GridContainer.new()
f4.columns = 2
f4.add_theme_constant_override("h_separation", 14)
f4.add_child(_l("Sensibilidad", 16, Color(0.85, 0.9, 1)))
sens = HSlider.new() ; sens.min_value = 0.3 ; sens.max_value = 3.0 ; sens.step = 0.05 ; sens.value = Juego.sensibilidad ; sens.custom_minimum_size = Vector2(260, 28)
f4.add_child(sens)
f4.add_child(_l("Campo de visión", 16, Color(0.85, 0.9, 1)))
fov = HSlider.new() ; fov.min_value = 65 ; fov.max_value = 100 ; fov.step = 1 ; fov.value = Juego.campo_vision ; fov.custom_minimum_size = Vector2(260, 28)
f4.add_child(fov)
f4.add_child(_l("Calidad", 16, Color(0.85, 0.9, 1)))
calidad = OptionButton.new()
for c in["Alta", "Media", "Baja (celulares viejos)"]: calidad.add_item(c)
calidad.selected = [ "alta", "media", "baja"].find(Juego.calidad)
f4.add_child(calidad)
vb.add_child(f4)
_elegir(Juego.modo)
if Juego.auto != "":
var a: = Juego.auto
Juego.auto = ""
await get_tree().process_frame
match a:
"anfitrion": Juego.red = "anfitrion" ; Juego.jugar()
"invitado": Juego.red = "invitado" ; Juego.jugar()
_: Juego.red = "" ; Juego.jugar()
return
if Juego.sala != "":
estado.text = "Te invitaron a la sala «%s». Poné tu nombre y tocá Unirme." % Juego.sala
func _l(t: String, tam: int, c: Color) -> Label:
var l: = Label.new()
l.text = t
l.add_theme_font_size_override("font_size", tam)
l.add_theme_color_override("font_color", c)
return l
func _elegir(m: String) -> void:
Juego.modo = m
for k in modo_btns: modo_btns[k].button_pressed = k == m
desc.text = Juego.MODOS[m]["desc"]
func _tomar() -> void:
Juego.nombre = nombre.text.strip_edges() if nombre.text.strip_edges() != "" else "Marinero"
Juego.dificultad = Juego.DIFICULTAD.keys()[dif.selected]
Juego.bots = int(bots_s.value)
Juego.sensibilidad = sens.value
Juego.campo_vision = fov.value
Juego.calidad = [ "alta", "media", "baja"][calidad.selected]
func _jugar() -> void:
_tomar()
Juego.red = ""
Juego.jugar()
func _crear_sala() -> void:
_tomar()
if Juego.modo not in["todos", "equipos"]:
_elegir("todos")
if not OS.has_feature("web"):
estado.text = "El online por salas funciona en la versión web (navegador)."
return
Juego.red = "anfitrion"
Juego.sala = ""
Juego.jugar()
func _unirse() -> void:
_tomar()
var c: = codigo.text.strip_edges().to_lower()
if c == "":
estado.text = "Poné el código de la sala."
return
if not OS.has_feature("web"):
estado.text = "El online por salas funciona en la versión web (navegador)."
return
Juego.red = "invitado"
Juego.sala = c
Juego.jugar()
