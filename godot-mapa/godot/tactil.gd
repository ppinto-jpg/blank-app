extends CanvasLayer
# Controles táctiles al estilo de los shooters de celular (CoD Mobile / PUBG Mobile):
# palanca flotante a la izquierda (empujando arriba se traba la carrera), disparo grande a la derecha y otro
# disparo para el pulgar izquierdo, apuntar, saltar, agacharse, recargar, cuchillo, habilidad y granadas
# alrededor del disparo, la tarjeta del arma abajo al centro y disparo automático opcional.
# Desde cualquier botón se puede arrastrar para mirar.
var palanca_id: = -1
var palanca_origen: = Vector2.ZERO
var mira_id: = -1
var botones: = { }
var _ultima: = { }
var base: Control
var autodisparo: = false   # sacado a pedido: sin disparo automático
const SENS: = [0.6, 0.8, 1.0, 1.25, 1.5, 1.8]
var _friccion: = 0.0          # ayuda de puntería: frena la mira sobre un enemigo
var _imantado: = -1
var _arrastre_t: = 0.0
var _auto_on: = false
var correr_trabado: = false

var _ver_toque: = false
func _ready() -> void:
	layer = 11
	if OS.has_feature("web"): _ver_toque = "vertoque" in str(JavaScriptBridge.eval("location.search", true))
	base = Control.new()
	base.set_anchors_preset(Control.PRESET_FULL_RECT)
	base.mouse_filter = Control.MOUSE_FILTER_IGNORE
	base.draw.connect(_dibujar)
	add_child(base)
	var c: = ConfigFile.new()
	if c.load("user://tactil.cfg") == OK:
		autodisparo = false
		# antes había dos sensibilidades que se multiplicaban: ahora hay una sola, la del menú
		var vieja: = float(c.get_value("t", "sens", 1.0))
		if vieja != 1.0:
			Juego.sensibilidad = clampf(Juego.sensibilidad * vieja, 0.3, 3.0)
			Juego.guardar()
			c.set_value("t", "sens", 1.0)
			c.save("user://tactil.cfg")

func _j() -> Jugador:
	return get_tree().current_scene.get_node_or_null("Jugador")

func _r() -> float:
	var s: = base.get_viewport_rect().size
	# en pantallas poco apaisadas (tablets, 4:3) los botones se achican para no pisar la palanca
	return minf(s.x, s.y) * 0.085 * clampf((s.x / maxf(s.y, 1.0)) / 1.78, 0.72, 1.0)

func _zonas() -> Dictionary:
	var s: = base.get_viewport_rect().size
	var r: = _r()
	var m: = maxf(r * 0.55, 16.0)
	# margen inferior más grande: en el celular apaisado la barra del navegador y el borde redondeado tapan
	var mb: = maxf(r * 0.8, 22.0) + s.y * 0.05
	var c: = Vector2(s.x - m - s.x * 0.015, s.y - mb)
	var z: = {
		# el disparo queda en la esquina y el resto lo rodea: a la izquierda queda libre para mirar
		"disparar": [c + Vector2(-2.5, -2.3) * r, r * 1.15],
		"apuntar": [c + Vector2(-0.8, -4.5) * r, r * 0.82],
		"saltar": [c + Vector2(-0.25, -2.6) * r, r * 0.7],
		"agachar": [c + Vector2(-0.45, -0.6) * r, r * 0.68],
		"recargar": [c + Vector2(-4.5, -0.8) * r, r * 0.58],
		"golpe": [c + Vector2(-4.9, -2.4) * r, r * 0.55],
		"habil": [c + Vector2(-4.4, -4.0) * r, r * 0.55],
		"accion": [c + Vector2(-6.2, -1.2) * r, r * 0.62],
		"fuego2": [Vector2(18 + s.y * 0.56 + r * 0.75, 8 + r * 3.3), r * 0.75],
		"arma": [Vector2(s.x * 0.5, s.y - mb - r * 0.2), r * 0.62],
		"menu": [Vector2(18 + s.y * 0.56 + r * 0.6, 8 + r * 0.55), r * 0.5],
		"clases": [Vector2(18 + s.y * 0.56 + r * 0.6, 8 + r * 1.85), r * 0.5],
		"tabla": [Vector2(s.x * 0.5 + r * 4.4, m + r * 0.55), r * 0.5],
		"sens": [Vector2(s.x * 0.5 + r * 3.1, m + r * 0.55), r * 0.5],
	}
	var lugares: = [Vector2(-2.7, -4.7), Vector2(-1.3, -6.1), Vector2(-3.0, -6.2), Vector2(-4.5, -5.6)]
	var j: = _j()
	var i: = 0
	if j and j.arma:
		for g in Clases.GRANADAS:
			if j.arma.granadas.has(g) and i < lugares.size():
				z["gr_" + g] = [c + lugares[i] * r, r * 0.55]
				i += 1
	return z

func _boton_en(p: Vector2) -> String:
	# gana el botón más cercano y vale exactamente el círculo dibujado, nada más
	var z: = _zonas()
	var mejor: = ""
	var mejor_d: = 1e9
	for k in z:
		var rr: float = z[k][1]
		if k == "arma":
			# las dos tarjetas de arma: tocar cualquiera cambia a la otra
			var d: = p - (z[k][0] as Vector2)
			if absf(d.x) < rr * 5.2 and absf(d.y) < rr * 1.25: return k
			continue
		var dist: = p.distance_to(z[k][0])
		if dist <= rr and dist < mejor_d: mejor = k; mejor_d = dist
	return mejor

# dispara solo mientras haya un dedo que empezó dentro del botón y sigue dentro
func _hay_dedo_en_fuego() -> bool:
	for i in botones:
		if botones[i] == "disparar" or botones[i] == "fuego2": return true
	return false

func _panel_abierto(j: Jugador) -> bool:
	var h: = get_tree().current_scene.get_node_or_null("HUD")
	return not j.vivo or (h != null and h._clases_abierto)

func _soltar_todo() -> void:
	var j: = _j()
	if j == null: return
	for i in botones.keys(): _soltar_indice(i, j)
	_ultima.clear()
	mira_id = -1
	if palanca_id != -1: _soltar_palanca(j)
	base.queue_redraw()

func _notification(q: int) -> void:
	# al cambiar de aplicación o girar el teléfono el navegador puede no avisar que se levantó el dedo
	if (q == NOTIFICATION_APPLICATION_FOCUS_OUT or q == NOTIFICATION_WM_WINDOW_FOCUS_OUT or q == NOTIFICATION_APPLICATION_PAUSED) and is_inside_tree(): _soltar_todo()

func _input(e: InputEvent) -> void:
	var j: = _j()
	if j == null:
		return
	var s: = base.get_viewport_rect().size
	if e is InputEventScreenTouch:
		if e.pressed:
			_soltar_indice(e.index, j)
			_ultima[e.index] = e.position
			var b: = _boton_en(e.position)
			# con el selector de clases abierto (o caído) los toques son del panel, no de los botones de abajo
			var hm: = get_tree().current_scene.get_node_or_null("HUD")
			if b == "" and hm and (hm.minimapa as Control).get_global_rect().has_point(e.position):
				hm.alternar_mapa()
				return
			if _panel_abierto(j) and not (b in ["menu", "clases", "tabla"]): return
			if b != "":
				botones[e.index] = b
				_apretar(b, true)
			elif e.position.x < s.x * 0.45 and e.position.y > s.y * 0.22:
				palanca_id = e.index
				# que el aro de la palanca quede siempre entero dentro de la pantalla
				var rr: = _r()
				palanca_origen = Vector2(clampf(e.position.x, rr * 1.4, s.x * 0.45), clampf(e.position.y, s.y * 0.22, s.y - rr * 1.5 - s.y * 0.04))
				j.entrada_mover = Vector2.ZERO
			else:
				mira_id = e.index
		else:
			_ultima.erase(e.index)
			if botones.has(e.index):
				_apretar(botones[e.index], false)
				botones.erase(e.index)
			if e.index == palanca_id:
				_soltar_palanca(j)
			if e.index == mira_id:
				mira_id = -1
		base.queue_redraw()
	elif e is InputEventScreenDrag:
		if e.index == palanca_id:
			_ultima[e.index] = e.position
			var rr: = _r() * 1.45
			var d: Vector2 = (e.position - palanca_origen) / rr
			# arrastrar bien arriba traba la carrera (como en los shooters de celular)
			if d.y < -1.55 and absf(d.x) < 0.8: correr_trabado = true
			elif d.y > -0.4: correr_trabado = false
			if d.length() > 1.3:
				palanca_origen = e.position - d.normalized() * rr * 1.3
				d = d.normalized() * 1.3
			j.entrada_mover = Vector2(0, -1) if correr_trabado else d.limit_length(1.0)
			j.tactil_correr = correr_trabado
			base.queue_redraw()
		elif e.index == mira_id or botones.has(e.index):
			var antes: Vector2 = _ultima.get(e.index, e.position)
			_ultima[e.index] = e.position
			var dd: Vector2 = (e as InputEventScreenDrag).position - antes
			# si el dedo se va del botón de disparo deja de tirar y pasa a ser solo cámara
			var bt: String = botones.get(e.index, "")
			if bt == "disparar" or bt == "fuego2":
				var zb: Array = _zonas()[bt]
				if e.position.distance_to(zb[0]) > float(zb[1]):
					botones.erase(e.index)
					_apretar(bt, false)
					mira_id = e.index
					base.queue_redraw()
			if dd.length() > s.x * 0.2: return
			var k: = 3.2 / maxf(1.0, s.x)
			_arrastre_t = 0.15
			j.mirar(dd * k * Juego.sensibilidad * (0.5 if j.arma.apuntando else 1.0) * (1.0 - _friccion))

func _soltar_palanca(j: Jugador) -> void:
	palanca_id = -1
	correr_trabado = false
	j.tactil_correr = false
	j.entrada_mover = Vector2.ZERO

func _soltar_indice(i: int, j: Jugador) -> void:
	if botones.has(i):
		_apretar(botones[i], false)
		botones.erase(i)
	if i == palanca_id:
		_soltar_palanca(j)
	if i == mira_id:
		mira_id = -1

func _apretar(b: String, on: bool) -> void:
	var j: = _j()
	match b:
		"disparar", "fuego2":
			j.arma.set_meta("disparo_tactil", on or _hay_dedo_en_fuego())
		"apuntar":
			if on: j.arma.set_meta("apuntar_tactil", not (j.arma.get_meta("apuntar_tactil", false) as bool))
		"saltar": if on: j.tactil_saltar = true
		"agachar": if on: j.tactil_agachar = not j.tactil_agachar
		"recargar": if on: j.arma.recargar()
		"arma": if on: j.arma.cambiar(j.arma.otra_arma())
		"gr_frag", "gr_flash", "gr_concusion", "gr_semtex":
			# mantener para ver la trayectoria, soltar para tirar
			if on and int(j.arma.granadas.get(b.substr(3), 0)) > 0: j.arma.preparar_granada(b.substr(3))
			elif not on: j.arma.soltar_granada()
		"clases": if on: get_tree().current_scene.get_node("HUD")._clases_abierto = not get_tree().current_scene.get_node("HUD")._clases_abierto
		"habil": if on: j.usar_habilidad()
		"golpe": if on: j.arma.golpear()
		"accion": j.tactil_accion = on
		"tabla":
			var h: = get_tree().current_scene.get_node_or_null("HUD")
			if h: h.mostrar_tabla = on
		"menu": if on: Juego.menu()
		"auto":
			if on:
				autodisparo = not autodisparo
				_guardar()
		"sens":
			if on:
				var sig: float = SENS[0]
				for v in SENS:
					if v > Juego.sensibilidad + 0.01: sig = v; break
				Juego.sensibilidad = sig
				Juego.guardar()

func _guardar() -> void:
	var c: = ConfigFile.new()
	c.set_value("t", "auto", autodisparo)
	c.save("user://tactil.cfg")

# Disparo automático: si la mira está sobre un enemigo visible, dispara solo.
func _physics_process(_dt: float) -> void:
	var j: = _j()
	if j == null or j.arma == null: return
	_friccion = 0.0   # sin ayuda de puntería
	if OS.has_feature("web") and Engine.get_physics_frames() % 20 == 0 and _ver_toque: print("[toque] botones=%s disparos=%d mirar_y=%.2f zona=%s" % [botones.values(), j.arma.disparos_hechos, j.mirar_y, _zonas()["disparar"]])
	var quiere: = false
	if autodisparo and j.vivo and not Armas.es_mano(j.arma.tipo):
		var cam: = j.camara
		var o: = cam.global_position
		var q: = PhysicsRayQueryParameters3D.create(o, o - cam.global_basis.z * 70.0, 1 | 2)
		q.exclude = [j.get_rid()]
		var h: = j.get_world_3d().direct_space_state.intersect_ray(q)
		if h and h.collider and h.collider.has_meta("cid"):
			var pt: Partida = get_tree().current_scene.get("partida")
			var c: int = h.collider.get_meta("cid")
			quiere = pt != null and pt.p.has(c) and pt.p[c]["vivo"] and pt.es_enemigo(j.cid, c)
	if quiere != _auto_on:
		_auto_on = quiere
		base.queue_redraw()
	j.arma.set_meta("disparo_tactil", _hay_dedo_en_fuego() or _auto_on)

# ---------- dibujo ----------
const BLANCO: = Color(1, 1, 1, 0.92)

func _dibujar() -> void:
	var z: = _zonas()
	var jj: = _j()
	var r0: = _r()
	# base fija de la palanca cuando no se toca (para que se sepa dónde va el pulgar)
	var s: = base.get_viewport_rect().size
	var panel: bool = jj != null and _panel_abierto(jj)   # con el panel de clases abierto solo quedan los botones que sirven
	if palanca_id == -1 and not panel:
		var pb: = Vector2(maxf(r0 * 0.55, 16.0) + r0 * 2.6, s.y - maxf(r0 * 0.55, 16.0) - r0 * 3.6)
		base.draw_circle(pb, r0 * 1.45, Color(1, 1, 1, 0.06))
		base.draw_arc(pb, r0 * 1.45, 0, TAU, 48, Color(1, 1, 1, 0.22), 2.0)
		base.draw_circle(pb, r0 * 0.55, Color(1, 1, 1, 0.18))
	for k in z:
		if panel and not (k in ["menu", "clases", "tabla"]): continue
		var p: Vector2 = z[k][0]
		var r: float = z[k][1]
		var on: bool = k in botones.values() or (k == "disparar" and _auto_on) or (k == "auto" and autodisparo)
		if k == "arma":
			_tarjeta_arma(p, r, jj)
			continue
		var fondo: = Color(0.05, 0.08, 0.12, 0.42 if not on else 0.75)
		if k == "disparar" or k == "fuego2": fondo = Color(0.55, 0.1, 0.08, 0.38 if not on else 0.7)
		base.draw_circle(p, r, fondo)
		base.draw_arc(p, r, 0, TAU, 48, Color(1, 1, 1, 0.45 if not on else 0.9), 2.0 if k != "disparar" else 3.0)
		if k.begins_with("gr_"):
			_icono_granada(k.substr(3), p, r, int(jj.arma.granadas.get(k.substr(3), 0)) if jj else 0)
			continue
		_icono(k, p, r, jj)
	if palanca_id != -1 and jj:
		var rr: = r0 * 1.45
		base.draw_circle(palanca_origen, rr, Color(1, 1, 1, 0.1))
		base.draw_arc(palanca_origen, rr, 0, TAU, 48, Color(1, 1, 1, 0.35), 2.0)
		base.draw_circle(palanca_origen + jj.entrada_mover * rr, rr * 0.4, Color(1, 1, 1, 0.45))
		var pc: = palanca_origen + Vector2(0, -rr * 1.75)
		base.draw_circle(pc, r0 * 0.42, Color(1, 0.75, 0.2, 0.85 if correr_trabado else 0.25))
		_flecha(pc, r0 * 0.25, Vector2.UP, Color(1, 1, 1, 0.95))

func _flecha(p: Vector2, t: float, d: Vector2, c: Color) -> void:
	var n: = Vector2(-d.y, d.x)
	base.draw_polyline(PackedVector2Array([p - d * t * 0.2 + n * t, p + d * t * 0.8, p - d * t * 0.2 - n * t]), c, maxf(2.0, t * 0.35))

func _texto(p: Vector2, t: String, tam: int, c: Color = BLANCO) -> void:
	var w: = ThemeDB.fallback_font.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, tam).x
	base.draw_string(ThemeDB.fallback_font, p + Vector2(-w * 0.5, tam * 0.35), t, HORIZONTAL_ALIGNMENT_LEFT, -1, tam, c)

func _icono(k: String, p: Vector2, r: float, jj: Jugador) -> void:
	var u: = r * 0.42
	match k:
		"disparar", "fuego2":
			if jj and Armas.es_mano(jj.arma.tipo):
				_texto(p, "GOLPE", int(r * 0.34)); return
			# bala
			base.draw_rect(Rect2(p + Vector2(-u * 0.35, -u * 0.35), Vector2(u * 0.7, u * 1.3)), BLANCO)
			base.draw_colored_polygon(PackedVector2Array([p + Vector2(-u * 0.35, -u * 0.35), p + Vector2(u * 0.35, -u * 0.35), p + Vector2(0, -u * 1.1)]), BLANCO)
			base.draw_rect(Rect2(p + Vector2(-u * 0.45, u * 0.95), Vector2(u * 0.9, u * 0.25)), BLANCO)
		"apuntar":
			var esp: String = jj.arma.dw()["especial"] if jj else ""
			if esp in ["sable", "guantes", "escudo"]: _texto(p, "BLOQ", int(r * 0.4)); return
			if esp == "bayoneta": _texto(p, "ESTOC", int(r * 0.36)); return
			base.draw_arc(p, u * 1.1, 0, TAU, 32, BLANCO, 2.5)
			for d in [Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT]:
				base.draw_line(p + d * u * 0.35, p + d * u * 1.45, BLANCO, 2.0)
		"saltar":
			_flecha(p + Vector2(0, u * 0.2), u, Vector2.UP, BLANCO)
			_flecha(p + Vector2(0, -u * 0.5), u * 0.7, Vector2.UP, Color(1, 1, 1, 0.6))
		"agachar":
			_flecha(p + Vector2(0, -u * 0.2), u, Vector2.DOWN, BLANCO if not (jj and jj.tactil_agachar) else Color(1, 0.8, 0.3))
			base.draw_line(p + Vector2(-u, u * 0.9), p + Vector2(u, u * 0.9), BLANCO, 2.5)
		"recargar":
			base.draw_arc(p, u, -2.4, 2.0, 24, BLANCO, 2.5)
			var q: = p + Vector2(cos(2.0), sin(2.0)) * u
			base.draw_colored_polygon(PackedVector2Array([q + Vector2(-u * 0.45, 0), q + Vector2(u * 0.35, -u * 0.1), q + Vector2(0, -u * 0.5)]), BLANCO)
		"golpe":
			base.draw_line(p + Vector2(-u, u), p + Vector2(u * 0.7, -u * 0.7), BLANCO, 4.0)
			base.draw_line(p + Vector2(-u * 0.7, u * 0.2), p + Vector2(-u * 0.2, u * 0.7), BLANCO, 3.0)
		"habil":
			var pts: = PackedVector2Array()
			for i in 10:
				var a: = -PI / 2 + i * TAU / 10.0
				pts.append(p + Vector2(cos(a), sin(a)) * (u * 1.05 if i % 2 == 0 else u * 0.45))
			base.draw_colored_polygon(pts, BLANCO if not (jj and jj.habilidad_espera > 0.0) else Color(1, 1, 1, 0.3))
		"accion": _texto(p, "E", int(r * 0.7))
		"menu":
			for yy in [-0.5, 0.0, 0.5]: base.draw_line(p + Vector2(-u, yy * u * 1.4), p + Vector2(u, yy * u * 1.4), BLANCO, 2.5)
		"tabla":
			for yy in [-0.55, 0.0, 0.55]:
				base.draw_circle(p + Vector2(-u * 0.8, yy * u * 1.4), 2.5, BLANCO)
				base.draw_line(p + Vector2(-u * 0.45, yy * u * 1.4), p + Vector2(u, yy * u * 1.4), BLANCO, 2.0)
		"clases": _texto(p, "CLASE", int(r * 0.34))
		"sens": _texto(p, "×%s" % str(snappedf(Juego.sensibilidad, 0.01)), int(r * 0.34))

func _tarjeta_arma(p: Vector2, r: float, jj: Jugador) -> void:
	# como en los shooters de celular: dos tarjetas, la de la mano resaltada y la otra para tocar y cambiar
	if jj == null or jj.arma == null: return
	var armas_j: Array = jj.arma.armas
	var ancho: = r * 4.6
	var alto: = r * 1.5
	var tam: = int(clampf(r * 0.4, 11.0, 22.0))
	for idx in mini(2, armas_j.size()):
		var nom: String = armas_j[idx]
		var activa: bool = nom == jj.arma.tipo
		var cx: = p.x + (-1.0 if idx == 0 else 1.0) * (ancho * 0.5 + r * 0.12)
		var rect: = Rect2(Vector2(cx - ancho * 0.5, p.y - alto * 0.5), Vector2(ancho, alto))
		base.draw_rect(rect, Color(0.05, 0.08, 0.12, 0.7 if activa else 0.45))
		base.draw_rect(rect, Color(1, 0.86, 0.4, 0.95) if activa else Color(1, 1, 1, 0.4), false, 3.0 if activa else 2.0)
		var titulo: String = str(Armas.d(nom).get("nombre", nom)).to_upper()
		if titulo.length() > 16: titulo = titulo.substr(0, 16)
		_texto(Vector2(cx, p.y - alto * 0.16), titulo, tam, Color(1, 1, 1, 1.0 if activa else 0.7))
		if activa:
			var mun: = "∞" if Armas.es_mano(nom) else "%d / %d" % [jj.arma.cargador, jj.arma.reserva]
			_texto(Vector2(cx, p.y + alto * 0.24), mun, int(tam * 0.9), Color(1, 0.86, 0.4))
		else:
			_texto(Vector2(cx, p.y + alto * 0.24), "TOCÁ PARA CAMBIAR", int(tam * 0.7), Color(0.75, 0.9, 1.0))
	if armas_j.size() >= 2:
		# flechas de cambio dibujadas (la fuente no tiene el símbolo)
		var c: = p
		var w: = r * 0.32
		base.draw_circle(c, r * 0.42, Color(0.05, 0.08, 0.12, 0.9))
		base.draw_line(c + Vector2(-w, -w * 0.35), c + Vector2(w, -w * 0.35), Color.WHITE, 2.5)
		base.draw_colored_polygon(PackedVector2Array([c + Vector2(w + 5, -w * 0.35), c + Vector2(w - 3, -w * 0.35 - 6), c + Vector2(w - 3, -w * 0.35 + 6)]), Color.WHITE)
		base.draw_line(c + Vector2(w, w * 0.35), c + Vector2(-w, w * 0.35), Color.WHITE, 2.5)
		base.draw_colored_polygon(PackedVector2Array([c + Vector2(-w - 5, w * 0.35), c + Vector2(-w + 3, w * 0.35 - 6), c + Vector2(-w + 3, w * 0.35 + 6)]), Color.WHITE)

var _redibujar: = 0.0
func _process(dt: float) -> void:
	_redibujar -= dt
	if _redibujar <= 0.0:
		_redibujar = 0.2
		base.queue_redraw()

func _icono_granada(g: String, p: Vector2, r: float, n: int) -> void:
	var a: = 1.0 if n > 0 else 0.3
	var u: = r / 17.0
	match g:
		"frag":
			var pts: = PackedVector2Array()
			for i in 24:
				var t: = TAU * i / 24.0
				pts.append(p + Vector2(cos(t) * 7.5, sin(t) * 9.0 + 2.0) * u)
			base.draw_colored_polygon(pts, Color(0.35, 0.45, 0.22, a))
			base.draw_rect(Rect2(p + Vector2(-3, -10) * u, Vector2(6, 4) * u), Color(0.6, 0.6, 0.6, a))
		"flash":
			for i in 8:
				var t: = TAU * i / 8.0
				base.draw_line(p + Vector2(cos(t), sin(t)) * 8.0 * u, p + Vector2(cos(t), sin(t)) * 14.0 * u, Color(1.0, 0.9, 0.3, a), 1.8 * u)
			base.draw_rect(Rect2(p + Vector2(-4.5, -8) * u, Vector2(9, 16) * u), Color(0.85, 0.85, 0.88, a))
		"concusion":
			base.draw_circle(p, 6.0 * u, Color(0.3, 0.5, 0.85, a))
			for k in 2:
				base.draw_arc(p, (9.0 + k * 4.0) * u, -0.9, 0.9, 12, Color(0.6, 0.8, 1.0, a * (0.9 - k * 0.3)), 1.6 * u)
				base.draw_arc(p, (9.0 + k * 4.0) * u, PI - 0.9, PI + 0.9, 12, Color(0.6, 0.8, 1.0, a * (0.9 - k * 0.3)), 1.6 * u)
		"semtex":
			base.draw_rect(Rect2(p + Vector2(-9, -6) * u, Vector2(18, 12) * u), Color(0.8, 0.72, 0.5, a))
			base.draw_circle(p + Vector2(5, -3) * u, 2.0 * u, Color(1.0, 0.15, 0.1, a))
	var txt: = str(n)
	var tam: = int(clampf(r * 0.5, 10.0, 22.0))
	var q: = p + Vector2(r * 0.6, r * 0.7)
	base.draw_circle(q, tam * 0.65, Color(0.05, 0.08, 0.12, 0.9))
	_texto(q, txt, tam)
