extends CanvasLayer
var mira: Control
var balas: Label
var vida: Label
var cartel: Label
var marcador: Label
var reloj: Label
var bajas_box: VBoxContainer
var avisos: Label
var _aviso_t: = 0.0
var marca: Control
var _marca_t: = 0.0
var _marca_cabeza: = false
var _marca_mato: = false
var barra: ProgressBar
var barra_txt: Label
var tabla: PanelContainer
var tabla_txt: RichTextLabel
var muerte: Label
var final: PanelContainer
var final_txt: Label
var minimapa: Control
var _mapa_tex: ImageTexture
var borde_rojo: TextureRect
var mostrar_tabla: = false
var sala: Label
var copiar: Button
var salir_btn: Button
var equipo_lbl: Label
var visor: Control
var punto: Control
var _punto_k: = -1.0
var clases_panel: PanelContainer
var clases_btns: = { }
var clases_desc: Label
const MAPA_ESC: = 1.6
func _ready() -> void:
	layer = 10
	_borde()
	mira = Control.new()
	mira.set_anchors_preset(Control.PRESET_CENTER)
	mira.mouse_filter = Control.MOUSE_FILTER_IGNORE
	mira.draw.connect(_dibujar_mira)
	add_child(mira)
	var caja: = _panel()
	caja.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	caja.position = Vector2(18, -78)
	var hb: = HBoxContainer.new()
	hb.add_theme_constant_override("separation", 22)
	vida = _etiqueta("100", 28, Color(0.45, 0.95, 0.6))
	balas = _etiqueta("30 / 120", 28, Color(1, 1, 1))
	hb.add_child(vida)
	hb.add_child(balas)
	var vcaja: = VBoxContainer.new()
	equipo_lbl = _etiqueta("", 16, Color(0.85, 0.92, 1.0))
	vcaja.add_child(equipo_lbl)
	vcaja.add_child(hb)
	caja.add_child(vcaja)
	caja.position = Vector2(18, -108)
	add_child(caja)
	punto = Control.new()
	punto.set_anchors_preset(Control.PRESET_FULL_RECT)
	punto.mouse_filter = Control.MOUSE_FILTER_IGNORE
	punto.draw.connect(_dibujar_punto)
	punto.visible = false
	add_child(punto)
	visor = Control.new()
	visor.set_anchors_preset(Control.PRESET_FULL_RECT)
	visor.mouse_filter = Control.MOUSE_FILTER_IGNORE
	visor.draw.connect(_dibujar_visor)
	visor.visible = false
	add_child(visor)
	move_child(visor, 1)
	_armar_clases()
	var arriba: = VBoxContainer.new()
	arriba.set_anchors_preset(Control.PRESET_CENTER_TOP)
	arriba.position = Vector2(-300, 8)
	arriba.custom_minimum_size = Vector2(600, 0)
	arriba.mouse_filter = Control.MOUSE_FILTER_IGNORE
	marcador = _etiqueta("", 22, Color(1, 1, 1))
	marcador.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	reloj = _etiqueta("", 20, Color(1, 0.92, 0.7))
	reloj.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	arriba.add_child(marcador)
	arriba.add_child(reloj)
	add_child(arriba)
	cartel = _etiqueta("Hacé clic para jugar · WASD mover · Shift correr · Ctrl agacharse · Espacio saltar · Clic derecho apuntar · R recargar · G granada · H tipo de granada · F habilidad · E acción · 1/2 armas · V cuerpo a cuerpo · B clases · Tab tabla", 15, Color(1, 1, 1, 0.9))
	cartel.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	cartel.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	cartel.position = Vector2(-560, -40)
	cartel.custom_minimum_size = Vector2(1120, 0)
	add_child(cartel)
	bajas_box = VBoxContainer.new()
	bajas_box.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	bajas_box.position = Vector2(-420, 12)
	bajas_box.custom_minimum_size = Vector2(400, 0)
	bajas_box.alignment = BoxContainer.ALIGNMENT_BEGIN
	add_child(bajas_box)
	avisos = _etiqueta("", 24, Color(1, 0.95, 0.8))
	avisos.set_anchors_preset(Control.PRESET_CENTER)
	avisos.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	avisos.position = Vector2(-450, -170)
	avisos.custom_minimum_size = Vector2(900, 0)
	avisos.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(avisos)
	marca = Control.new()
	marca.set_anchors_preset(Control.PRESET_CENTER)
	marca.mouse_filter = Control.MOUSE_FILTER_IGNORE
	marca.draw.connect(_dibujar_marca)
	add_child(marca)
	barra = ProgressBar.new()
	barra.set_anchors_preset(Control.PRESET_CENTER)
	barra.position = Vector2(-160, 70)
	barra.custom_minimum_size = Vector2(320, 14)
	barra.show_percentage = false
	barra.visible = false
	add_child(barra)
	barra_txt = _etiqueta("", 18, Color(1, 1, 1))
	barra_txt.set_anchors_preset(Control.PRESET_CENTER)
	barra_txt.position = Vector2(-160, 88)
	barra_txt.custom_minimum_size = Vector2(320, 0)
	barra_txt.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	add_child(barra_txt)
	minimapa = Control.new()
	minimapa.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	minimapa.custom_minimum_size = Vector2(160 * MAPA_ESC, 32 * MAPA_ESC)
	minimapa.size = minimapa.custom_minimum_size
	minimapa.position = Vector2(-160 * MAPA_ESC - 14, -32 * MAPA_ESC - 14)
	minimapa.mouse_filter = Control.MOUSE_FILTER_IGNORE
	minimapa.draw.connect(_dibujar_minimapa)
	add_child(minimapa)
	if DisplayServer.is_touchscreen_available():
		minimapa.set_anchors_preset(Control.PRESET_TOP_LEFT)
		minimapa.position = Vector2(96, 12)
	tabla = _panel()
	tabla.set_anchors_preset(Control.PRESET_CENTER)
	tabla.position = Vector2(-330, -230)
	tabla.custom_minimum_size = Vector2(660, 460)
	tabla_txt = RichTextLabel.new()
	tabla_txt.bbcode_enabled = true
	tabla_txt.fit_content = true
	tabla_txt.custom_minimum_size = Vector2(640, 440)
	tabla_txt.add_theme_font_size_override("normal_font_size", 18)
	tabla_txt.add_theme_font_size_override("bold_font_size", 18)
	tabla.add_child(tabla_txt)
	tabla.visible = false
	add_child(tabla)
	muerte = _etiqueta("", 22, Color(1, 0.6, 0.55))
	muerte.set_anchors_preset(Control.PRESET_CENTER)
	muerte.position = Vector2(-300, 256)
	muerte.custom_minimum_size = Vector2(600, 0)
	muerte.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	add_child(muerte)
	final = _panel()
	final.set_anchors_preset(Control.PRESET_CENTER)
	final.position = Vector2(-260, -90)
	final.custom_minimum_size = Vector2(520, 180)
	var vb: = VBoxContainer.new()
	vb.add_theme_constant_override("separation", 16)
	final_txt = _etiqueta("", 30, Color(1, 1, 1))
	final_txt.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	vb.add_child(final_txt)
	var hb2: = HBoxContainer.new()
	hb2.alignment = BoxContainer.ALIGNMENT_CENTER
	hb2.add_theme_constant_override("separation", 16)
	var b1: = _boton("Otra partida")
	b1.pressed.connect(func(): Juego.jugar())
	var b2: = _boton("Menú")
	b2.pressed.connect(func(): Juego.menu())
	hb2.add_child(b1) ; hb2.add_child(b2)
	vb.add_child(hb2)
	final.add_child(vb)
	final.visible = false
	add_child(final)
	var col: = VBoxContainer.new()
	col.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	col.position = Vector2(18, -170)
	sala = _etiqueta("", 16, Color(0.8, 0.95, 1))
	sala.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	sala.custom_minimum_size = Vector2(380, 0)
	col.add_child(sala)
	copiar = _boton("Copiar link de la sala")
	copiar.custom_minimum_size = Vector2(230, 38)
	copiar.add_theme_font_size_override("font_size", 16)
	copiar.pressed.connect(_copiar_link)
	copiar.visible = false
	col.add_child(copiar)
	salir_btn = _boton("Volver al menú")
	salir_btn.custom_minimum_size = Vector2(230, 38)
	salir_btn.add_theme_font_size_override("font_size", 16)
	salir_btn.pressed.connect(func(): Juego.menu())
	salir_btn.visible = false
	col.add_child(salir_btn)
	add_child(col)
	_mapa_base()
	await get_tree().process_frame
	var pt: = _partida()
	if pt:
		pt.baja.connect(_al_baja)
		pt.aviso.connect(_al_aviso)
		pt.impacto.connect(_al_impacto)
func _copiar_link() -> void:
	var r: Red = get_tree().current_scene.get_node_or_null("Red")
	if r == null: return
	var l: = r.link()
	DisplayServer.clipboard_set(l)
	if OS.has_feature("web"):
		JavaScriptBridge.eval("navigator.clipboard && navigator.clipboard.writeText(%s)" % JSON.stringify(l))
	_al_aviso("Link copiado: " + l)
func _partida() -> Partida:
	return get_tree().current_scene.get_node_or_null("Partida") as Partida
func _panel() -> PanelContainer:
	var c: = PanelContainer.new()
	var sb: = StyleBoxFlat.new()
	sb.bg_color = Color(0.04, 0.07, 0.12, 0.78)
	sb.set_corner_radius_all(10)
	sb.content_margin_left = 14 ; sb.content_margin_right = 14 ; sb.content_margin_top = 8 ; sb.content_margin_bottom = 8
	c.add_theme_stylebox_override("panel", sb)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c
func _boton(t: String) -> Button:
	var b: = Button.new()
	b.text = t
	b.custom_minimum_size = Vector2(180, 48)
	b.add_theme_font_size_override("font_size", 20)
	return b
func _etiqueta(t: String, tam: int, c: Color) -> Label:
	var l: = Label.new()
	l.text = t
	l.add_theme_font_size_override("font_size", tam)
	l.add_theme_color_override("font_color", c)
	l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.7))
	l.add_theme_constant_override("outline_size", 5)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l
func _borde() -> void:
	var n: = 128
	var img: = Image.create(n, n, false, Image.FORMAT_RGBA8)
	for y in n:
		for x in n:
			var q: = Vector2(x, y) / ( n - 1.0) * 2.0 - Vector2.ONE
			var a: = clampf((maxf(absf(q.x), absf(q.y)) - 0.55) / 0.45, 0.0, 1.0)
			img.set_pixel(x, y, Color(0.75, 0.0, 0.0, a * a * 0.85))
	borde_rojo = TextureRect.new()
	borde_rojo.texture = ImageTexture.create_from_image(img)
	borde_rojo.stretch_mode = TextureRect.STRETCH_SCALE
	borde_rojo.set_anchors_preset(Control.PRESET_FULL_RECT)
	borde_rojo.mouse_filter = Control.MOUSE_FILTER_IGNORE
	borde_rojo.modulate.a = 0.0
	add_child(borde_rojo)
# ---------- minimapa: plano de la cubierta en la que estás, centrado en vos y girado hacia donde mirás ----------
# Un toque (o la M) lo agranda y muestra la cubierta entera.
const NIVELES: = [[1.33, "Doble fondo"], [6.7, "Plataforma SM"], [11.83, "Cub. principal"], [14.93, "Cubierta A"], [18.03, "Cubierta B"], [21.13, "Cubierta C"], [24.23, "Cub. de botes"], [27.33, "Puente"], [30.43, "Techo"]]
const PXM: = 8.0               # píxeles por metro del plano dibujado
const LARGO_M: = 164.0
const ANCHO_M: = 31.0
var _planos: = { }
var _dcol: Dictionary = { }
var mapa_grande: = false
var _m_antes: = false
func _mapa_base() -> void:
	var f: = FileAccess.open("res://data/colisiones.json", FileAccess.READ)
	if f: _dcol = JSON.parse_string(f.get_as_text())
func _nivel_de(y: float) -> int:
	var n: = 0
	for i in NIVELES.size():
		if y >= float(NIVELES[i][0]) - 0.9: n = i
	return n
func _plano(n: int) -> ImageTexture:
	if _planos.has(n): return _planos[n]
	var y: float = NIVELES[n][0]
	var img: = Image.create(int(LARGO_M * PXM), int(ANCHO_M * PXM), false, Image.FORMAT_RGBA8)
	var caja: = func(x0: float, x1: float, z0: float, z1: float, c: Color) -> void:
		img.fill_rect(Rect2i(int((x0 + LARGO_M * 0.5) * PXM), int((z0 + ANCHO_M * 0.5) * PXM), maxi(1, int(ceil((x1 - x0) * PXM))), maxi(1, int(ceil((z1 - z0) * PXM)))), c)
	for fl in _dcol.get("floors", []):
		var b: Array = fl["b"]
		var dy: float = float(fl["y"]) - y
		if absf(dy) < 0.6: caja.call(b[0], b[1], b[2], b[3], Color(0.2, 0.3, 0.38, 0.95))
		elif dy < 0.0 and dy > -6.0: caja.call(b[0], b[1], b[2], b[3], Color(0.1, 0.16, 0.21, 0.8))
	for fl in _dcol.get("floors", []):
		if absf(float(fl["y"]) - y) < 0.6: caja.call(fl["b"][0], fl["b"][1], fl["b"][2], fl["b"][3], Color(0.2, 0.3, 0.38, 0.95))
	for r in _dcol.get("ramps", []):
		var lo: float = minf(r["a"][1], r["b"][1])
		if lo > y + 1.5 or lo < y - 3.2: continue
		var w: float = r["w"]
		var enx: bool = absf(r["a"][0] - r["b"][0]) > absf(r["a"][2] - r["b"][2])
		var x0: float = minf(r["a"][0], r["b"][0]) ; var x1: float = maxf(r["a"][0], r["b"][0])
		var z0: float = minf(r["a"][2], r["b"][2]) ; var z1: float = maxf(r["a"][2], r["b"][2])
		if enx: z0 -= w ; z1 += w
		else: x0 -= w ; x1 += w
		var t: = 0.0
		while t < (x1 - x0 if enx else z1 - z0):
			if enx: caja.call(x0 + t, x0 + t + 0.22, z0, z1, Color(1.0, 0.8, 0.3, 0.9))
			else: caja.call(x0, x1, z0 + t, z0 + t + 0.22, Color(1.0, 0.8, 0.3, 0.9))
			t += 0.45
	for wl in _dcol.get("walls", []):
		var b: Array = wl["b"]
		if b[3] < y + 0.5 or b[2] > y + 1.2: continue
		var k: String = wl.get("k", "")
		var c: = Color(0.88, 0.93, 0.98, 1.0)
		if k == "contenedor": c = Color(0.36, 0.5, 0.62, 1.0)
		elif k in ["mueble", "maquina", "tanque", "madera", "saco", "grua"]: c = Color(0.46, 0.56, 0.64, 1.0)
		elif k == "vidrio": c = Color(0.5, 0.85, 1.0, 1.0)
		elif k == "tambor": c = Color(0.9, 0.3, 0.25, 1.0)
		caja.call(b[0], b[1], b[4], b[5], c)
	for pu in _dcol.get("puertas", []):
		if absf(float(pu["y"]) - y) > 0.8: continue
		if pu["eje"] == "x": caja.call(pu["a"], pu["b"], pu["f"] - 0.1, pu["f"] + 0.1, Color(0.45, 0.9, 0.5, 1.0))
		else: caja.call(pu["f"] - 0.1, pu["f"] + 0.1, pu["a"], pu["b"], Color(0.45, 0.9, 0.5, 1.0))
	_planos[n] = ImageTexture.create_from_image(img)
	return _planos[n]
func _ubicar_minimapa() -> void:
	var s: = get_viewport().get_visible_rect().size
	var tactil: = DisplayServer.is_touchscreen_available()
	minimapa.set_anchors_preset(Control.PRESET_TOP_LEFT)
	minimapa.clip_contents = true
	if mapa_grande:
		var w: = minf(s.x * 0.92, (s.y * 0.7) * LARGO_M / 37.0)
		minimapa.size = Vector2(w, w * 37.0 / LARGO_M)
		minimapa.position = Vector2((s.x - w) * 0.5, s.y * 0.16)
	elif tactil:
		minimapa.size = Vector2(s.y * 0.56, s.y * 0.39)
		minimapa.position = Vector2(10, 8)
	else:
		minimapa.size = Vector2(s.y * 0.54, s.y * 0.38)
		minimapa.position = s - minimapa.size - Vector2(14, 14)
func _ubicar_ventajas() -> void:
	if vent_hud == null: return
	var tactil: = DisplayServer.is_touchscreen_available()
	var lado: = maxf(22.0, minimapa.size.y * 0.17) if not mapa_grande else 26.0
	vent_hud.lado = lado
	vent_hud.position = minimapa.position + (Vector2(0, minimapa.size.y + 5) if tactil else Vector2(minimapa.size.x - lado * 3.4, - lado - 6))
	vent_hud.queue_redraw()
func alternar_mapa() -> void:
	mapa_grande = not mapa_grande
func _dibujar_minimapa() -> void:
	_ubicar_minimapa()
	_ubicar_ventajas()
	var tam: = minimapa.size
	var cen: = tam * 0.5
	minimapa.draw_rect(Rect2(Vector2.ZERO, tam), Color(0.02, 0.05, 0.09, 0.82 if mapa_grande else 0.66))
	var pt: = _partida()
	if pt == null or not pt.p.has(pt.jugador.cid) or _dcol.is_empty(): return
	var yo: Dictionary = pt.p[pt.jugador.cid]
	var j: = pt.jugador
	var n: = _nivel_de(j.global_position.y)
	var fr: = - j.global_basis.z
	var rumbo: = atan2(fr.x, - fr.z)
	var esc: float = tam.x / LARGO_M if mapa_grande else tam.x / 42.0
	var t: = Transform2D(0.0, cen) if mapa_grande else Transform2D(- rumbo, cen)
	var foco: = Vector2.ZERO if mapa_grande else Vector2(j.global_position.x, j.global_position.z)
	var a_mapa: = func(p: Vector3) -> Vector2: return t * ((Vector2(p.x, p.z) - foco) * esc)
	# plano
	minimapa.draw_set_transform_matrix(t * Transform2D(0.0, Vector2(esc, esc), 0.0, - foco * esc))
	minimapa.draw_texture_rect(_plano(n), Rect2(- LARGO_M * 0.5, - ANCHO_M * 0.5, LARGO_M, ANCHO_M), false)
	var dn: Node = get_tree().current_scene.get_node_or_null("Dano")
	if dn:
		for b in dn.boquetes:
			if absf((b["c"] as Vector3).y - float(NIVELES[n][0]) - 1.0) < 1.6: minimapa.draw_rect(Rect2(b["c"].x - b["s"].x, b["c"].z - b["s"].z, b["s"].x * 2.0, b["s"].z * 2.0), Color(1.0, 0.55, 0.15))
	minimapa.draw_set_transform_matrix(Transform2D.IDENTITY)
	var borde: = func(q: Vector2) -> Vector2: return q.clamp(Vector2(8, 8), tam - Vector2(8, 8))
	for b in pt.bases:
		var col: Color = Juego.EQUIPOS[b["dueno"]]["color"] if b["dueno"] != "" else Color(0.9, 0.9, 0.9)
		minimapa.draw_circle(borde.call(a_mapa.call(b["pos"])), 6.0, col)
	for s in pt.sitios:
		minimapa.draw_string(ThemeDB.fallback_font, (borde.call(a_mapa.call(s["pos"])) as Vector2) + Vector2(-5, 5), s["id"], HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color(1, 0.45, 0.35))
	var ahora: = Time.get_ticks_msec() / 1000.0
	for c in pt.p:
		var v: Dictionary = pt.p[c]
		if c == j.cid or not v["vivo"]: continue
		var aliado: bool = yo["equipo"] != "" and v["equipo"] == yo["equipo"]
		var hace: float = ahora - v.get("disparo", -10.0)
		var oido: bool = Juego.tiene("oido") and (pt.pecho_de(c) as Vector3).distance_to(j.global_position) < 18.0 and not ("sombra" in v.get("ventajas", []))
		if not aliado and hace > 1.2 and not j.marcados.has(c) and not oido: continue
		var pp: Vector3 = pt.pecho_de(c)
		var pm: Vector2 = a_mapa.call(pp)
		var col: Color = pt.color_de(c) if aliado else Color(1, 0.25, 0.2)
		if not Rect2(Vector2.ZERO, tam).has_point(pm):
			if aliado: continue
			pm = borde.call(pm)
		var dn2: = _nivel_de(pp.y - 1.2) - n
		if dn2 == 0:
			minimapa.draw_circle(pm, 5.5, Color(0, 0, 0, 0.6))
			minimapa.draw_circle(pm, 4.2, col)
		else:
			# en otra cubierta: flecha hacia arriba o hacia abajo
			var h: = -6.0 if dn2 > 0 else 6.0
			minimapa.draw_colored_polygon(PackedVector2Array([pm + Vector2(0, h), pm + Vector2(-5, - h * 0.5), pm + Vector2(5, - h * 0.5)]), col)
		if hace < 0.8:
			var colp: = col
			colp.a = 1.0 - hace / 0.8
			minimapa.draw_arc(pm, 6.0 + hace * 18.0, 0.0, TAU, 20, colp, 2.0)
	var pj: Vector2 = a_mapa.call(j.global_position)
	var ad: = Vector2(fr.x, fr.z).normalized() if mapa_grande else Vector2.UP
	# cono de visión y flecha
	minimapa.draw_colored_polygon(PackedVector2Array([pj, pj + ad.rotated(-0.6) * tam.y * 0.42, pj + ad.rotated(0.6) * tam.y * 0.42]), Color(1, 1, 0.6, 0.12))
	minimapa.draw_colored_polygon(PackedVector2Array([pj + ad * 11.0, pj + ad.rotated(2.5) * 9.0, pj + ad.rotated(-2.5) * 9.0]), Color(0, 0, 0, 0.7))
	minimapa.draw_colored_polygon(PackedVector2Array([pj + ad * 9.0, pj + ad.rotated(2.5) * 6.5, pj + ad.rotated(-2.5) * 6.5]), Color(1, 1, 0.4))
	# nombre de la cubierta y rumbo a proa
	var letra: = int(clampf(tam.y * 0.11, 11.0, 18.0))
	minimapa.draw_rect(Rect2(0, tam.y - letra - 7, tam.x, letra + 7), Color(0, 0, 0, 0.5))
	minimapa.draw_string(ThemeDB.fallback_font, Vector2(6, tam.y - 6), NIVELES[n][1], HORIZONTAL_ALIGNMENT_LEFT, -1, letra, Color(1, 1, 1, 0.95))
	if not mapa_grande:
		var pr: Vector2 = Vector2.RIGHT.rotated(- rumbo)
		var bp: = cen + pr * (minf(tam.x, tam.y) * 0.5 - 12.0)
		minimapa.draw_string(ThemeDB.fallback_font, bp + Vector2(-5, 5), "P", HORIZONTAL_ALIGNMENT_LEFT, -1, letra, Color(1, 0.86, 0.4))
	minimapa.draw_rect(Rect2(Vector2.ONE, tam - Vector2(2, 2)), Color(0.7, 0.85, 1.0, 0.5), false, 1.5)
func _dibujar_mira() -> void:
	var c: = Color(1, 1, 1, 0.92)
	for d in[Vector2(1, 0), Vector2(-1, 0), Vector2(0, 1), Vector2(0, -1)]:
		mira.draw_line(d * 6, d * 14, Color(0, 0, 0, 0.5), 4)
		mira.draw_line(d * 6, d * 14, c, 2)
func _dibujar_marca() -> void:
	if _marca_t <= 0.0: return
	var c: = Color(1, 0.2, 0.15) if _marca_mato else(Color(1, 0.85, 0.2) if _marca_cabeza else Color(1, 1, 1))
	c.a = clampf(_marca_t * 4.0, 0.0, 1.0)
	for d in[Vector2(1, 1), Vector2(-1, 1), Vector2(1, -1), Vector2(-1, -1)]:
		marca.draw_line(d * 7, d * 16, c, 3 if _marca_mato else 2)
func _al_impacto(cabeza: bool, mato: bool) -> void:
	_marca_t = 0.3 if mato else 0.18
	_marca_cabeza = cabeza
	_marca_mato = mato
	Sonido.reproducir("impacto_chapa", _partida().jugador.global_position, -22.0 if not mato else -14.0, 2.2 if cabeza else 1.6)
func _al_baja(asesino: String, victima: String, cabeza: bool, ca: Color, cv: Color) -> void:
	var l: = RichTextLabel.new()
	l.bbcode_enabled = true
	l.fit_content = true
	l.scroll_active = false
	l.custom_minimum_size = Vector2(400, 0)
	l.add_theme_font_size_override("normal_font_size", 17)
	l.text = "[right][color=#%s]%s[/color] %s [color=#%s]%s[/color][/right]" % [ ca.to_html(false), asesino, "» cabeza »" if cabeza else "»", cv.to_html(false), victima]
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bajas_box.add_child(l)
	if bajas_box.get_child_count() > 5: bajas_box.get_child(0).queue_free()
	get_tree().create_timer(6.0).timeout.connect(func(): if is_instance_valid(l): l.queue_free())
func _al_aviso(t: String) -> void:
	avisos.text = t
	_aviso_t = 4.0
func _process(dt: float) -> void:
	var pt: = _partida()
	var j: Jugador = get_tree().current_scene.get_node_or_null("Jugador")
	if j and not j.cegado.is_connected(cegar): j.cegado.connect(cegar)
	if j == null: return
	j.dolor = maxf(0.0, j.dolor - dt * 1.2)
	borde_rojo.modulate.a = j.dolor
	balas.text = "%d / %d" % [ j.arma.cargador, j.arma.reserva] if j.arma.recargando <= 0.0 else "Recargando…"
	if Armas.es_mano(j.arma.tipo): balas.text = "∞"
	vida.text = "+ %d" % int(ceil(j.vida))
	if pt and pt.p.has(pt.jugador.cid) and pt.p[pt.jugador.cid].get("blindaje", 0.0) > 0.5:
		vida.text += " ESC %d" % int(pt.p[pt.jugador.cid]["blindaje"])
	vida.add_theme_color_override("font_color", Color(0.45, 0.95, 0.6) if j.vida > 50 else(Color(1, 0.8, 0.3) if j.vida > 25 else Color(1, 0.35, 0.3)))
	cartel.visible = Input.mouse_mode != Input.MOUSE_MODE_CAPTURED and not DisplayServer.is_touchscreen_available() and not(pt and pt.terminada)
	salir_btn.visible = cartel.visible
	mira.visible = not j.arma.apuntando and j.vivo
	var punto_k: float = j.arma._apuntar if(j.arma.apuntando and not j.arma.telescopica and not Armas.es_mano(j.arma.tipo)) else 0.0
	if punto_k != _punto_k:
		_punto_k = punto_k
		punto.queue_redraw()
	punto.visible = punto_k > 0.6 and j.vivo
	visor.visible = j.arma.telescopica and j.vivo
	if visor.visible: visor.queue_redraw()
	var dc: = Clases.dato(j.clase)
	var bl: float = 0.0
	if pt and pt.p.has(pt.jugador.cid): bl = pt.p[pt.jugador.cid].get("blindaje", 0.0)
	var hab: = "[F] %s %s" % [ dc["habilidad"], "lista" if j.habilidad_espera <= 0.0 else "%d s" % int(ceil(j.habilidad_espera))]
	if j.adrenalina > 0.0 or j.carrera > 0.0: hab = "[F] %s ACTIVA" % dc["habilidad"]
	if dc["habilidad"] == "": hab = ""
	if j.clase == "sith" and j._rayos_t > 0.0: hab = "[F] RAYOS"
	var gr: = "· %d %s [H]" % [ int(j.arma.granadas.get(j.arma.tipo_granada, 0)), Clases.NOMBRE_GRANADA.get(j.arma.tipo_granada, "")] if j.arma.total_granadas() > 0 else ""
	var guardia: = " ▣ GUARDIA" if j.arma.bloqueando else ""
	equipo_lbl.text = "%s · %s  ESC %d  %s  %s%s" % [ dc["nombre"], j.arma.dw()["nombre"], int(bl), gr, hab, guardia]
	_marca_t = maxf(0.0, _marca_t - dt)
	marca.queue_redraw()
	var m_ahora: = Input.is_physical_key_pressed(KEY_M)
	if m_ahora and not _m_antes: alternar_mapa()
	_m_antes = m_ahora
	minimapa.queue_redraw()
	_aviso_t -= dt
	avisos.modulate.a = clampf(_aviso_t, 0.0, 1.0)
	if pt == null: return
	var r: Red = get_tree().current_scene.get_node_or_null("Red")
	if r:
		sala.text = "Sala «%s» · %s" % [ r.codigo, r.texto_estado] if r.texto_estado != "" else "Sala «%s»" % r.codigo
		copiar.visible = r.anfitrion and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED
	marcador.text = pt.texto_marcador()
	reloj.text = pt.texto_tiempo()
	if pt.p.has(pt.jugador.cid) and not pt.p[pt.jugador.cid]["vivo"] and not pt.terminada:
		var rr: float = pt.p[pt.jugador.cid]["reaparece"]
		muerte.text = "Caíste · reaparecés en %d" % int(ceil(rr)) if rr < 100.0 else("Caíste · reaparecés en un momento" if pt.espejo else "Caíste · esperá la próxima ronda")
	else:
		muerte.text = ""
	var ver_clases: = ( muerte.text != "" or _clases_abierto) and not pt.terminada
	if ver_clases and not clases_panel.visible:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	elif not ver_clases and clases_panel.visible and j.vivo:
		_clases_abierto = false
		if not DisplayServer.is_touchscreen_available(): Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	clases_panel.visible = ver_clases
	minimapa.visible = not ver_clases or not DisplayServer.is_touchscreen_available()
	vent_hud.visible = minimapa.visible and not mapa_grande
	if clases_panel.visible:
		if muerte.text != "": muerte.text += " · elegí clase y ventajas"
		for k in clases_btns: ( clases_btns[k] as Button).button_pressed = k == Juego.clase
		clases_desc.text = Clases.dato(Juego.clase)["desc"]
	_paso_flash(get_process_delta_time())
	barra.visible = false
	barra_txt.text = ""
	if pt.modo == "bomba" and pt.bomba.get("activa", false):
		if not pt.bomba["plantada"] and pt.bomba.get("prog", 0.0) > 0.0 and pt.bomba.get("quien", -1) == pt.jugador.cid:
			barra.visible = true ; barra.value = pt.bomba["prog"] * 100.0 ; barra_txt.text = "Plantando…"
		elif pt.bomba["plantada"]:
			barra_txt.text = "💣 Carga plantada · %d s" % int(pt.bomba["mecha"])
			if pt.bomba.get("desact", 0.0) > 0.0:
				barra.visible = true ; barra.value = pt.bomba["desact"] * 100.0 ; barra_txt.text += " · desactivando…"
		elif pt.p.has(pt.jugador.cid) and pt.p[pt.jugador.cid]["equipo"] == pt.atacantes and pt._sitio_en(pt.pecho_de(pt.jugador.cid)) != -1:
			barra_txt.text = "Mantené E para plantar"
	tabla.visible = ( Input.is_physical_key_pressed(KEY_TAB) or mostrar_tabla) and not pt.terminada
	if tabla.visible: tabla_txt.text = _texto_tabla(pt)
	if pt.terminada and not final.visible:
		final.visible = true
		final_txt.text = "Gana " + pt.ganador
		tabla.visible = true
		tabla.position.y = -330
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	if final.visible: tabla_txt.text = _texto_tabla(pt)
func _texto_tabla(pt: Partida) -> String:
	var s: = "[b]%s[/b]  %s\n\n" % [ Juego.MODOS[pt.modo]["nombre"], pt.texto_marcador()]
	s += "[b]%-18s %6s %6s %7s[/b]\n" % [ "Nombre", "Bajas", "Muert.", "Puntos"]
	for v in pt.tabla():
		var col: Color = pt.color_de(v["id"])
		var nom: String = v["nombre"] + ( " (vos)" if v["id"] == pt.jugador.cid else "")
		s += "[color=#%s]%-18s[/color] %6d %6d %7d\n" % [ col.to_html(false), nom.substr(0, 18), v["bajas"], v["muertes"], v["puntos"]]
	return s
var _clases_abierto: = false
var vent_hud: Control
const VentajasUI: = preload("res://scripts/ventajas_ui.gd")
func _armar_clases() -> void:
	clases_panel = _panel()
	clases_panel.set_anchors_preset(Control.PRESET_CENTER)
	clases_panel.position = Vector2(-430 + (150 if DisplayServer.is_touchscreen_available() else 0), -286)
	clases_panel.custom_minimum_size = Vector2(860, 0)
	var vb: = VBoxContainer.new()
	vb.add_theme_constant_override("separation", 6)
	var tit: = _etiqueta("Clase (B para abrir y cerrar)", 17, Color(0.85, 0.92, 1.0))
	vb.add_child(tit)
	var grilla: = GridContainer.new()
	grilla.columns = 6
	grilla.add_theme_constant_override("h_separation", 6)
	grilla.add_theme_constant_override("v_separation", 6)
	for i in Clases.LISTA.size():
		var k: String = Clases.LISTA[i]
		var b: = _boton(Clases.DATOS[k]["nombre"])
		b.toggle_mode = true
		b.focus_mode = Control.FOCUS_NONE
		b.custom_minimum_size = Vector2(136, 38)
		b.add_theme_font_size_override("font_size", 15)
		b.pressed.connect(_elegir_clase.bind(k))
		b.mouse_entered.connect(func(): clases_desc.text = "%s · %s" % [ Clases.DATOS[k]["nombre"], Clases.DATOS[k]["desc"]])
		grilla.add_child(b)
		clases_btns[k] = b
	vb.add_child(grilla)
	clases_desc = _etiqueta("", 15, Color(0.85, 0.9, 0.95))
	clases_desc.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	clases_desc.custom_minimum_size = Vector2(840, 44)
	vb.add_child(clases_desc)
	var vv: = VentajasUI.new()
	vv.columnas = 4
	vv.compacto = true
	vb.add_child(vv)
	clases_panel.add_child(vb)
	vent_hud = VentajasUI.Fila.new()
	add_child(vent_hud)
	clases_panel.visible = false
	add_child(clases_panel)
func _unhandled_key_input(e: InputEvent) -> void:
	if e is InputEventKey and e.pressed and not e.echo and e.physical_keycode == KEY_B:
		_clases_abierto = not _clases_abierto
var _flash_blanco: ColorRect
var _flash_fantasma: TextureRect
var _flash_t: = 0.0
var _flash_dur: = 0.0
func cegar(k: float) -> void:
	if _flash_blanco == null:
		_flash_fantasma = TextureRect.new()
		_flash_fantasma.set_anchors_preset(Control.PRESET_FULL_RECT)
		_flash_fantasma.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		_flash_fantasma.stretch_mode = TextureRect.STRETCH_SCALE
		_flash_fantasma.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(_flash_fantasma)
		_flash_blanco = ColorRect.new()
		_flash_blanco.color = Color(1, 1, 1, 0)
		_flash_blanco.set_anchors_preset(Control.PRESET_FULL_RECT)
		_flash_blanco.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(_flash_blanco)
	var img: = get_viewport().get_texture().get_image()
	if img:
		_flash_fantasma.texture = ImageTexture.create_from_image(img)
	_flash_dur = 1.5 + 6.0 * k
	_flash_t = _flash_dur
	_flash_blanco.color.a = 1.0
func _paso_flash(dt: float) -> void:
	if _flash_blanco == null or _flash_t <= 0.0:
		if _flash_blanco: _flash_blanco.color.a = 0.0 ; _flash_fantasma.modulate.a = 0.0
		return
	_flash_t -= dt
	var u: = 1.0 - _flash_t / _flash_dur
	_flash_blanco.color.a = 1.0 if u < 0.35 else clampf(1.0 - ( u - 0.35) / 0.5, 0.0, 1.0) * ( 0.85 + 0.15 * sin(u * 60.0))
	_flash_fantasma.modulate = Color(1.6, 1.6, 1.5, clampf(1.0 - ( u - 0.2) / 0.8, 0.0, 0.85))
func _elegir_clase(k: String) -> void:
	if k == Juego.clase: return
	Juego.clase = k
	Juego.guardar()
	var pt: = _partida()
	if pt == null: return
	if pt.espejo and pt.red: pt.red.pedir_clase.rpc_id(1, k)
	else: pt.elegir_clase(pt.jugador.cid, k)
	pt.aviso.emit("Clase: %s (al reaparecer)" % Clases.DATOS[k]["nombre"])
func _dibujar_visor() -> void:
	var t: = visor.size
	var c: = t * 0.5
	var r: = minf(t.x, t.y) * 0.42
	var negro: = Color(0, 0, 0, 1)
	var ancho: = t.length()
	visor.draw_arc(c, r + ancho * 0.5, 0, TAU, 128, negro, ancho)
	visor.draw_arc(c, r, 0, TAU, 96, Color(0, 0, 0), 10.0)
	var fino: = Color(0, 0, 0, 0.9)
	visor.draw_line(c - Vector2(r, 0), c + Vector2(r, 0), fino, 1.5)
	visor.draw_line(c - Vector2(0, r), c + Vector2(0, r), fino, 1.5)
	for d in[Vector2(1, 0), Vector2(-1, 0), Vector2(0, 1)]:
		visor.draw_line(c + d * r * 0.45, c + d * r, fino, 5.0)
	for i in range(1, 5):
		visor.draw_line(c + Vector2(-6, r * 0.08 * i), c + Vector2(6, r * 0.08 * i), fino, 1.5)
	visor.draw_circle(c, 2.0, Color(0.9, 0.1, 0.1))
func _dibujar_punto() -> void:
	var c: = punto.size * 0.5
	var u: = minf(punto.size.x, punto.size.y) / 540.0
	var rojo: = Color(1.0, 0.12, 0.08, 0.95)
	var halo: = Color(1.0, 0.25, 0.15, 0.35)
	punto.draw_circle(c, 3.2 * u, halo)
	punto.draw_circle(c, 1.8 * u, rojo)
	punto.draw_arc(c, 26.0 * u, 0, TAU, 64, Color(1.0, 0.2, 0.1, 0.55), 1.4 * u)
	for d in[Vector2(1, 0), Vector2(-1, 0), Vector2(0, 1), Vector2(0, -1)]:
		punto.draw_line(c + d * 8.0 * u, c + d * 18.0 * u, Color(1.0, 0.2, 0.1, 0.8), 1.4 * u)
