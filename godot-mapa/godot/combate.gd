extends CanvasLayer
# Avisos de combate al estilo de los shooters: marca de impacto en la mira (blanca, amarilla en la cabeza,
# roja con X en la baja), cartel de baja con puntos y rachas, nombres sobre los soldados, aire y averías.

var principal: Node3D
var marca: Control
var cartel: Label
var puntos: Label
var racha_lbl: Label
var ayuda: Label
var aire: ProgressBar
var bajo_agua: ColorRect
var _marca_t: = 0.0
var _marca_tipo: = 0          # 0 cuerpo, 1 cabeza, 2 baja
var _racha: = 0
var _ultima_baja: = -10.0
var _multi: = 0
var _ver_t: = 0.0
var direccion: Control
var muerte_lbl: Label
var resumen: Label
var _aciertos: = 0
var _cabezas: = 0
var _racha_max: = 0
var _resumen_hecho: = false
var herida: TextureRect
var _latido_t: = 0.0
var muerte_det: Label
var _matador: Node3D = null
var _muerte_t: = 0.0
var prot_lbl: Label
const MENSAJES_RACHA: = { 3: "RACHA ×3", 5: "RACHA ×5 · IMPARABLE", 7: "RACHA ×7 · DOMINANDO", 10: "RACHA ×10 · LEYENDA DEL BUQUE" }
const MENSAJES_MULTI: = { 2: "DOBLE BAJA", 3: "TRIPLE BAJA", 4: "CUÁDRUPLE BAJA", 5: "BARRIDA TOTAL" }

func _ready() -> void:
	layer = 12
	process_mode = Node.PROCESS_MODE_ALWAYS
	bajo_agua = ColorRect.new()
	bajo_agua.color = Color(0.03, 0.22, 0.3, 0.55)
	bajo_agua.set_anchors_preset(Control.PRESET_FULL_RECT)
	bajo_agua.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bajo_agua.visible = false
	add_child(bajo_agua)
	# borde rojo que late cuando te queda poca vida
	herida = TextureRect.new()
	var gt: = GradientTexture2D.new()
	gt.fill = GradientTexture2D.FILL_RADIAL
	gt.fill_from = Vector2(0.5, 0.5); gt.fill_to = Vector2(1.0, 0.5)
	var gr: = Gradient.new()
	gr.set_color(0, Color(0.6, 0, 0, 0.0)); gr.set_color(1, Color(0.6, 0.0, 0.0, 0.95))
	gr.add_point(0.42, Color(0.6, 0, 0, 0.0))
	gt.gradient = gr
	gt.width = 256; gt.height = 256
	herida.texture = gt
	herida.stretch_mode = TextureRect.STRETCH_SCALE
	herida.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	herida.set_anchors_preset(Control.PRESET_FULL_RECT)
	herida.mouse_filter = Control.MOUSE_FILTER_IGNORE
	herida.modulate.a = 0.0
	add_child(herida)
	direccion = Control.new()
	direccion.set_anchors_preset(Control.PRESET_FULL_RECT)
	direccion.mouse_filter = Control.MOUSE_FILTER_IGNORE
	direccion.draw.connect(_dibujar_direccion)
	add_child(direccion)
	marca = Control.new()
	marca.set_anchors_preset(Control.PRESET_FULL_RECT)
	marca.mouse_filter = Control.MOUSE_FILTER_IGNORE
	marca.draw.connect(_dibujar_marca)
	add_child(marca)
	cartel = _label(30, Color(1, 1, 1))
	cartel.set_anchors_preset(Control.PRESET_CENTER)
	_ubicar(cartel, Vector2(-300, 70), Vector2(600, 44))
	puntos = _label(22, Color(1, 0.86, 0.3))
	puntos.set_anchors_preset(Control.PRESET_CENTER)
	_ubicar(puntos, Vector2(-150, 30), Vector2(300, 30))
	racha_lbl = _label(24, Color(1, 0.55, 0.25))
	racha_lbl.set_anchors_preset(Control.PRESET_CENTER)
	_ubicar(racha_lbl, Vector2(-300, 112), Vector2(600, 34))
	ayuda = _label(19, Color(1, 1, 1))
	ayuda.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	_ubicar(ayuda, Vector2(-320, -150), Vector2(640, 30))
	aire = ProgressBar.new()
	aire.max_value = 14.0
	aire.show_percentage = false
	aire.set_anchors_preset(Control.PRESET_CENTER)
	_ubicar(aire, Vector2(-90, 150), Vector2(180, 10))
	aire.modulate = Color(0.4, 0.8, 1.0)
	aire.visible = false
	add_child(aire)
	prot_lbl = _label(18, Color(0.55, 0.9, 1.0))
	prot_lbl.set_anchors_preset(Control.PRESET_CENTER)
	_ubicar(prot_lbl, Vector2(-200, -90), Vector2(400, 26))
	prot_lbl.text = "PROTEGIDO · se termina al disparar"
	prot_lbl.visible = false
	muerte_lbl = _label(28, Color(1, 0.4, 0.32))
	muerte_lbl.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	_ubicar(muerte_lbl, Vector2(-360, -172), Vector2(720, 38))
	muerte_det = _label(18, Color(1, 1, 1, 0.9))
	muerte_det.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	_ubicar(muerte_det, Vector2(-360, -136), Vector2(720, 28))
	muerte_lbl.visible = false; muerte_det.visible = false
	resumen = _label(19, Color(1, 1, 1))
	resumen.set_anchors_preset(Control.PRESET_CENTER)
	_ubicar(resumen, Vector2(-320, 100), Vector2(640, 200))
	resumen.visible = false
	var fondo: = StyleBoxFlat.new()
	fondo.bg_color = Color(0.03, 0.06, 0.1, 0.72)
	fondo.set_corner_radius_all(8)
	fondo.content_margin_top = 10; fondo.content_margin_bottom = 10
	resumen.add_theme_stylebox_override("normal", fondo)
	for l in [cartel, puntos, racha_lbl]: l.modulate.a = 0.0
	var pt: Partida = principal.get("partida")
	if pt:
		pt.impacto.connect(_al_impacto)
		pt.baja.connect(_al_baja)

func _ubicar(c: Control, desde: Vector2, tam: Vector2) -> void:
	# desplazamiento respecto del ancla (position absoluta lo mandaba a la esquina)
	c.offset_left = desde.x; c.offset_top = desde.y
	c.offset_right = desde.x + tam.x; c.offset_bottom = desde.y + tam.y

func _label(tam: int, col: Color) -> Label:
	var l: = Label.new()
	l.add_theme_font_size_override("font_size", tam)
	l.add_theme_color_override("font_color", col)
	l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.85))
	l.add_theme_constant_override("outline_size", 6)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(l)
	return l

func _yo() -> String:
	var pt: Partida = principal.get("partida")
	if pt and pt.p.has(pt.jugador.cid): return pt.p[pt.jugador.cid]["nombre"]
	return ""

# ---------- marca de impacto ----------
func _al_impacto(cabeza: bool, mato: bool) -> void:
	_aciertos += 1
	_marca_tipo = 2 if mato else (1 if cabeza else 0)
	_marca_t = 0.45 if mato else 0.22
	marca.queue_redraw()
	Sonido.reproducir("bip", principal.get("jugador").global_position, -16.0 if not mato else -8.0, 2.6 if cabeza else 2.0)

func _dibujar_marca() -> void:
	if _marca_t <= 0.0: return
	marca.draw_set_transform(marca.size * 0.5)
	var a: = clampf(_marca_t * 5.0, 0.0, 1.0)
	var colores: Array[Color] = [Color(1, 1, 1, a), Color(1, 0.85, 0.2, a), Color(1, 0.22, 0.15, a)]
	var c: Color = colores[_marca_tipo]
	var r0: = 8.0 if _marca_tipo < 2 else 9.0
	var r1: = 17.0 if _marca_tipo < 2 else 24.0
	var g: = 3.0 if _marca_tipo < 2 else 4.5
	for d: Vector2 in [Vector2(1, 1), Vector2(-1, 1), Vector2(1, -1), Vector2(-1, -1)]:
		var u: Vector2 = d.normalized()
		marca.draw_line(u * r0, u * r1, Color(0, 0, 0, a * 0.6), g + 2.5)
		marca.draw_line(u * r0, u * r1, c, g)
	if _marca_tipo == 2:
		marca.draw_arc(Vector2.ZERO, 30.0, 0, TAU, 32, Color(1, 0.22, 0.15, a * 0.7), 2.0)

# marcas rojas alrededor de la mira que apuntan hacia quien te pegó
func _dibujar_direccion() -> void:
	var j: Node3D = principal.get("jugador")
	if j == null or not ("golpes" in j): return
	var ahora: = Time.get_ticks_msec() / 1000.0
	direccion.draw_set_transform(direccion.size * 0.5)
	var radio: = minf(direccion.size.y * 0.16, 120.0)
	for g in j.golpes:
		var hace: float = ahora - float(g[1])
		if hace > 1.6: continue
		var a: = 1.0 - hace / 1.6
		var hacia: Vector3 = (g[0] as Vector3) - j.global_position
		var local: = j.global_basis.inverse() * hacia
		var ang: = atan2(local.x, -local.z)   # 0 = adelante, positivo = derecha
		var ancho: = 0.32 + clampf(float(g[2]) / 100.0, 0.0, 0.4)
		var cen: = ang - PI * 0.5
		direccion.draw_arc(Vector2.ZERO, radio, cen - ancho, cen + ancho, 18, Color(0, 0, 0, a * 0.5), 9.0)
		direccion.draw_arc(Vector2.ZERO, radio, cen - ancho, cen + ancho, 18, Color(1, 0.12, 0.08, a * 0.9), 5.0)
		var punta: = Vector2(cos(cen), sin(cen))
		direccion.draw_colored_polygon(PackedVector2Array([punta * (radio + 16.0), punta * (radio + 4.0) + punta.orthogonal() * 9.0, punta * (radio + 4.0) - punta.orthogonal() * 9.0]), Color(1, 0.12, 0.08, a))

# ---------- pantalla de muerte: quién, con qué, de dónde; la cámara gira hacia él ----------
func _pantalla_muerte(asesino: String, cabeza: bool) -> void:
	var pt: Partida = principal.get("partida")
	var j: Node3D = principal.get("jugador")
	_matador = null
	var det: = []
	if pt:
		for c in pt.p:
			if pt.p[c]["nombre"] == asesino and pt.p[c]["nodo"] != j:
				_matador = pt.p[c]["nodo"]
				var arma_m = _matador.get("arma")
				if arma_m is String and Armas.D.has(arma_m): det.append("con " + str(Armas.d(arma_m)["nombre"]))
				if j: det.append("a %d m" % int(round((_matador as Node3D).global_position.distance_to(j.global_position))))
				var vm: float = pt.p[c].get("vida", 0.0)
				var vx: float = pt.p[c].get("vida_max", 100.0)
				if pt.p[c]["vivo"]: det.append("le quedó %d de %d de vida" % [int(ceil(vm)), int(vx)])
	if cabeza: det.append("tiro a la cabeza")
	muerte_lbl.text = "TE BAJÓ %s" % asesino if asesino != "el mar" else "TE LLEVÓ EL MAR"
	muerte_det.text = "  ·  ".join(det)
	muerte_lbl.visible = true; muerte_det.visible = true
	_muerte_t = 0.0
	if j and _matador: j.set("matador", _matador)

func _al_reaparecer_ocultar() -> void:
	muerte_lbl.visible = false; muerte_det.visible = false
	_matador = null

# ---------- bajas y rachas ----------
func _al_baja(asesino: String, victima: String, cabeza: bool, _ca: Color, _cv: Color) -> void:
	var yo: = _yo()
	if victima == yo and yo != "":
		_racha = 0
		_pantalla_muerte(asesino, cabeza)
		return
	if asesino != yo or yo == "": return
	var ahora: = Time.get_ticks_msec() / 1000.0
	_multi = _multi + 1 if ahora - _ultima_baja < 4.0 else 1
	_ultima_baja = ahora
	_racha += 1
	_racha_max = maxi(_racha_max, _racha)
	var jv: Node = principal.get("jugador")
	if jv and jv.get("vivo"):
		if Juego.tiene("rebusque") and not Armas.es_mano(jv.arma.tipo):
			jv.arma.reserva += int(jv.arma.dw()["cargador"])
			for g in ["frag", "semtex"]:
				if jv.arma.granadas.has(g): jv.arma.granadas[g] = mini(int(jv.arma.granadas[g]) + 1, 6); break
		if Juego.tiene("aire"):
			var dv: Node = principal.get_node_or_null("Dano")
			if dv: dv.pedir_cura(35.0)
	if cabeza: _cabezas += 1
	_mostrar(cartel, ("TIRO A LA CABEZA · %s" if cabeza else "BAJA · %s") % victima, Color(1, 1, 1), 2.2)
	_mostrar(puntos, "+%d" % (150 if cabeza else 100), Color(1, 0.86, 0.3), 1.4, true)
	var extra: = ""
	if MENSAJES_MULTI.has(mini(_multi, 5)) and _multi >= 2: extra = MENSAJES_MULTI[mini(_multi, 5)]
	if MENSAJES_RACHA.has(_racha): extra = (extra + "  ·  " if extra != "" else "") + MENSAJES_RACHA[_racha]
	if extra != "":
		_mostrar(racha_lbl, extra, Color(1, 0.55, 0.25), 2.6)
		Sonido.reproducir("bip", principal.get("jugador").global_position, -6.0, 1.4)

func _mostrar(l: Label, texto: String, col: Color, dura: float, sube: = false) -> void:
	l.text = texto
	l.add_theme_color_override("font_color", col)
	l.modulate.a = 1.0
	l.scale = Vector2(1.35, 1.35)
	l.pivot_offset = l.size * 0.5
	var y0: = l.position.y
	var tw: = create_tween()
	tw.tween_property(l, "scale", Vector2.ONE, 0.18).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_interval(dura)
	tw.tween_property(l, "modulate:a", 0.0, 0.4)
	if sube:
		var tw2: = create_tween()
		tw2.tween_property(l, "position:y", y0 - 26.0, dura + 0.5)
		tw2.tween_callback(func(): l.position.y = y0)

# ---------- nombres sobre los soldados ----------
func _etiquetas(dt: float) -> void:
	_ver_t -= dt
	var revisar: = _ver_t <= 0.0
	if revisar: _ver_t = 0.15
	var pt: Partida = principal.get("partida")
	var j: Jugador = principal.get("jugador")
	if pt == null or j == null or not pt.p.has(j.cid): return
	var cam: = j.camara.global_position
	var espacio: = principal.get_world_3d().direct_space_state
	for c in pt.p:
		var v: Dictionary = pt.p[c]
		var n: Node3D = v["nodo"]
		if not (n is Bot): continue
		var et: Label3D = n.get_node_or_null("Etiqueta")
		if et == null:
			et = Label3D.new()
			et.name = "Etiqueta"
			et.font_size = 40
			et.pixel_size = 0.006
			et.outline_size = 10
			et.billboard = BaseMaterial3D.BILLBOARD_ENABLED
			et.fixed_size = false
			et.position = Vector3(0, 2.15, 0)
			n.add_child(et)
		var enemigo: = pt.es_enemigo(j.cid, c)
		et.text = v["nombre"]
		et.modulate = Color(1, 0.32, 0.26) if enemigo else pt.color_de(c)
		et.no_depth_test = not enemigo
		if not v["vivo"]:
			et.visible = false
			continue
		if not enemigo:
			et.visible = true
			continue
		if revisar:
			var pecho: = n.global_position + Vector3(0, 1.3, 0)
			var d: = cam.distance_to(pecho)
			var ve: = d < 60.0
			if ve:
				var q: = PhysicsRayQueryParameters3D.create(cam, pecho, 1)
				ve = espacio.intersect_ray(q).is_empty()
			et.visible = ve

func _process(dt: float) -> void:
	direccion.queue_redraw()
	var jj: Node = principal.get("jugador")
	prot_lbl.visible = jj != null and jj.has_meta("prot") and jj.get("vivo")
	if muerte_lbl.visible and jj and jj.get("vivo"): _al_reaparecer_ocultar()
	_vida_baja(jj, dt)
	var ptf: Partida = principal.get("partida")
	if ptf and ptf.terminada and not _resumen_hecho: _resumen_final(ptf)
	if _marca_t > 0.0:
		_marca_t -= dt
		marca.queue_redraw()
	_etiquetas(dt)
	var dn: Node = principal.get_node_or_null("Dano")
	if dn:
		ayuda.text = dn.ayuda
		bajo_agua.visible = dn.bajo_agua
		aire.visible = dn.bajo_agua or dn.aire < 13.9
		aire.value = dn.aire


func _vida_baja(jj: Node, dt: float) -> void:
	var pt: Partida = principal.get("partida")
	var f: = 0.0
	if jj and jj.get("vivo") and pt and pt.p.has(jj.get("cid")):
		var v: Dictionary = pt.p[jj.get("cid")]
		var q: float = float(v["vida"]) / maxf(1.0, float(v.get("vida_max", 100.0)))
		if q < 0.5: f = 1.0 - q / 0.5
	if f <= 0.0:
		herida.modulate.a = move_toward(herida.modulate.a, 0.0, dt * 2.0)
		return
	_latido_t -= dt
	var periodo: = lerpf(1.1, 0.55, f)
	if _latido_t <= 0.0:
		_latido_t = periodo
		Sonido.oido("latido", -16.0 + 8.0 * f, 1.0)
	var pulso: = 0.5 + 0.5 * cos(_latido_t / periodo * TAU)
	herida.modulate.a = f * (0.4 + 0.3 * pulso)


# ---------- fin de partida: resumen, MVP y experiencia guardada ----------
static func nivel_de(xp: int) -> Array:
	# devuelve [nivel, xp dentro del nivel, xp que pide el nivel]
	var n: = 1
	var resto: = xp
	var pide: = 1000
	while resto >= pide:
		resto -= pide; n += 1; pide = 1000 + 250 * (n - 1)
	return [n, resto, pide]

func _resumen_final(pt: Partida) -> void:
	_resumen_hecho = true
	var j: Node = principal.get("jugador")
	if j == null or not pt.p.has(j.get("cid")): return
	var yo: Dictionary = pt.p[j.get("cid")]
	var mvp: = ""
	var mvp_pts: = -1
	for c in pt.p:
		if int(pt.p[c]["puntos"]) > mvp_pts: mvp_pts = int(pt.p[c]["puntos"]); mvp = pt.p[c]["nombre"]
	var disparos: int = j.arma.disparos_hechos if j.get("arma") else 0
	var precision: = 100.0 * float(_aciertos) / maxf(1.0, float(disparos))
	var gane: bool = pt.ganador == yo["nombre"] or (yo["equipo"] != "" and Juego.EQUIPOS.has(yo["equipo"]) and pt.ganador == Juego.EQUIPOS[yo["equipo"]]["nombre"])
	var xp: = 100 + int(yo["bajas"]) * 100 + _cabezas * 50 + _racha_max * 50 + (500 if gane else 0)
	var cfg: = ConfigFile.new()
	cfg.load("user://progreso.cfg")
	var antes: int = int(cfg.get_value("p", "xp", 0))
	var ahora: = antes + xp
	cfg.set_value("p", "xp", ahora)
	cfg.set_value("p", "partidas", int(cfg.get_value("p", "partidas", 0)) + 1)
	cfg.set_value("p", "mejor_racha", maxi(int(cfg.get_value("p", "mejor_racha", 0)), _racha_max))
	cfg.save("user://progreso.cfg")
	var na: Array = nivel_de(antes)
	var nb: Array = nivel_de(ahora)
	var lineas: = []
	lineas.append("MVP: %s (%d puntos)" % [mvp, mvp_pts])
	lineas.append("Vos: %d bajas · %d muertes · mejor racha %d · %d a la cabeza · precisión %d %%" % [int(yo["bajas"]), int(yo["muertes"]), _racha_max, _cabezas, int(round(precision))])
	lineas.append("+%d de experiencia%s" % [xp, " (incluye 500 por ganar)" if gane else ""])
	if int(nb[0]) > int(na[0]): lineas.append("¡SUBISTE AL NIVEL %d!" % int(nb[0]))
	else: lineas.append("Nivel %d · %d / %d para el siguiente" % [int(nb[0]), int(nb[1]), int(nb[2])])
	resumen.text = "\n".join(lineas)
	resumen.visible = true
	print("[resumen] " + " | ".join(lineas))
