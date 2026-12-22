extends Control
var modo_btns: = { }
var desc: Label
var nombre: LineEdit
var dif: OptionButton
var bots_s: HSlider
var bots_l: Label
var sens: HSlider
var fov: HSlider
var sens_l: Label
var fov_l: Label
var calidad: OptionButton
var codigo: LineEdit
var estado: Label
var clase_btns: = { }
var clase_desc: Label
func _elegir_clase(k: String) -> void:
	Juego.clase = k
	for c in clase_btns: ( clase_btns[c] as Button).button_pressed = c == k
	clase_desc.text = "%s · %s" % [ Clases.dato(k)["nombre"], Clases.dato(k)["desc"]]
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
	# Embarcar también arriba: en el celu se entra a jugar sin bajar hasta el fondo
	var cab: = HBoxContainer.new()
	titulo.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cab.add_child(titulo)
	var ya: = Button.new()
	ya.text = "Embarcar"
	ya.custom_minimum_size = Vector2(200, 58)
	ya.add_theme_font_size_override("font_size", 24)
	ya.pressed.connect(_jugar)
	cab.add_child(ya)
	vb.add_child(cab)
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
	vb.add_child(_l("Clase", 18, Color(0.85, 0.9, 1)))
	var fc: = GridContainer.new()
	fc.columns = 7
	fc.add_theme_constant_override("h_separation", 6)
	fc.add_theme_constant_override("v_separation", 6)
	for k in Clases.LISTA:
		var b: = Button.new()
		b.text = Clases.DATOS[k]["nombre"]
		b.toggle_mode = true
		b.button_pressed = k == Juego.clase
		b.custom_minimum_size = Vector2(104, 36)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.add_theme_font_size_override("font_size", 14)
		b.pressed.connect(_elegir_clase.bind(k))
		fc.add_child(b)
		clase_btns[k] = b
	vb.add_child(fc)
	clase_desc = _l(Clases.dato(Juego.clase)["desc"], 15, Color(0.85, 0.9, 0.95))
	clase_desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	clase_desc.custom_minimum_size = Vector2(600, 40)
	vb.add_child(clase_desc)
	vb.add_child(_l("Ventajas (una por fila)", 18, Color(0.85, 0.9, 1)))
	vb.add_child(preload("res://scripts/ventajas_ui.gd").new())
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
	f4.columns = 3
	f4.add_theme_constant_override("h_separation", 14)
	f4.add_child(_l("Sensibilidad", 16, Color(0.85, 0.9, 1)))
	sens = HSlider.new() ; sens.min_value = 0.3 ; sens.max_value = 3.0 ; sens.step = 0.05 ; sens.value = Juego.sensibilidad ; sens.custom_minimum_size = Vector2(260, 28)
	f4.add_child(sens)
	sens_l = _l("", 16, Color(1, 0.86, 0.4)) ; sens_l.custom_minimum_size = Vector2(60, 0)
	f4.add_child(sens_l)
	f4.add_child(_l("Campo de visión", 16, Color(0.85, 0.9, 1)))
	fov = HSlider.new() ; fov.min_value = 65 ; fov.max_value = 100 ; fov.step = 1 ; fov.value = Juego.campo_vision ; fov.custom_minimum_size = Vector2(260, 28)
	f4.add_child(fov)
	fov_l = _l("", 16, Color(1, 0.86, 0.4))
	f4.add_child(fov_l)
	f4.add_child(_l("Calidad", 16, Color(0.85, 0.9, 1)))
	calidad = OptionButton.new()
	for c in["Alta", "Media", "Baja (celulares viejos)"]: calidad.add_item(c)
	calidad.selected = [ "alta", "media", "baja"].find(Juego.calidad)
	f4.add_child(calidad)
	# cada opción muestra su valor y se guarda en el momento, sin esperar a "Embarcar"
	for d in [bots_s, sens, fov]:
		var ds: HSlider = d
		ds.scrollable = false
		ds.custom_minimum_size.y = 40
		ds.value_changed.connect(func(_v): _cambio())
	calidad.item_selected.connect(func(_i): _cambio())
	dif.item_selected.connect(func(_i): _cambio())
	_cambio()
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
func _cambio() -> void:
	sens_l.text = "×%.2f" % sens.value
	fov_l.text = "%d°" % int(fov.value)
	_tomar()
	Juego.guardar()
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
# En pantallas táctiles la lista que se desplaza se quedaba con el arrastre y los sliders no se movían:
# se manejan acá. Arrastre horizontal = slider; vertical = desplazar la lista; un toque salta al valor.
var _sl: HSlider = null
var _sl_ini: = Vector2.ZERO
var _sl_activo: = false
func _poner_slider(x: float) -> void:
	var rr: = _sl.get_global_rect()
	_sl.value = lerpf(_sl.min_value, _sl.max_value, clampf((x - rr.position.x - 8.0) / maxf(1.0, rr.size.x - 16.0), 0.0, 1.0))
func _input(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed:
			_sl = null
			_sl_activo = false
			for d in [bots_s, sens, fov]:
				if d != null and (d as HSlider).get_global_rect().grow(6.0).has_point(e.position): _sl = d
			_sl_ini = e.position
		elif _sl != null:
			if not _sl_activo and e.position.distance_to(_sl_ini) < 10.0: _poner_slider(e.position.x)
			_sl = null
	elif e is InputEventScreenDrag and _sl != null:
		var d2: Vector2 = e.position - _sl_ini
		if not _sl_activo:
			if absf(d2.y) > 10.0 and absf(d2.y) > absf(d2.x): _sl = null; return
			if absf(d2.x) > 5.0: _sl_activo = true
		if _sl_activo:
			_poner_slider(e.position.x)
			get_viewport().set_input_as_handled()
