extends Node3D
const BUQUE: = "res://assets/buque/buque_ag04.glb"
const COLISIONES: = "res://data/colisiones.json"
var datos: Dictionary
var jugador: Jugador
var partida: Partida
var hud: CanvasLayer
var red: Red
func _ready() -> void:
	_ambiente()
	_mar()
	_buque()
	datos = _leer_json(COLISIONES)
	var formas: = _construir_mapa()
	_paredes_rotadas()
	_ajustar_escalas()
	jugador = preload("res://scripts/jugador.gd").new()
	jugador.name = "Jugador"
	add_child(jugador)
	jugador.aparecer(_punto_inicial())
	_pose_de_prueba()
	var mapa_nav: = get_world_3d().navigation_map
	NavigationServer3D.map_set_cell_size(mapa_nav, 0.04)
	NavigationServer3D.map_set_cell_height(mapa_nav, 0.02)
	NavigationServer3D.map_set_edge_connection_margin(mapa_nav, 0.3)
	# una región por tesela de Recast: Godot las une por los bordes (edge_connection_margin)
	var teselas: Array = JSON.parse_string(FileAccess.get_file_as_string("res://data/navegacion_teselas.json"))
	for t in teselas:
		var nm: = NavigationMesh.new()
		nm.cell_size = 0.04
		nm.cell_height = 0.02
		nm.agent_height = 1.75
		nm.agent_radius = 0.32
		var vv: Array = t["v"]
		var pv: = PackedVector3Array()
		for i in range(0, vv.size(), 3): pv.append(Vector3(vv[i], vv[i + 1], vv[i + 2]))
		nm.vertices = pv
		for tri in t["p"]: nm.add_polygon(PackedInt32Array([int(tri[0]), int(tri[2]), int(tri[1])]))
		var nav: = NavigationRegion3D.new()
		nav.navigation_mesh = nm
		add_child(nav)
	var mapa: = get_world_3d().navigation_map
	for l in datos.get("ladders", []):
		var link: = NavigationLink3D.new()
		link.bidirectional = true
		link.start_position = Vector3(l["low"][0], l["low"][1], l["low"][2])
		link.end_position = Vector3(l["high"][0], l["high"][1], l["high"][2])
		link.travel_cost = 3.0
		add_child(link)
	partida = Partida.new()
	partida.name = "Partida"
	partida.jugador = jugador
	partida.principal = self
	jugador.partida = partida
	if Juego.red != "":
		red = Red.new()
		red.name = "Red"
		red.partida = partida
		red.jugador = jugador
		red.principal = self
		partida.red = red
		partida.espejo = Juego.red == "invitado"
		if partida.espejo: Juego.bots = 0
		add_child(red)
		partida.aviso.connect(red.enviar_aviso)
		red.iniciar()
	add_child(partida)
	# daño en el buque y avisos de combate (nodos nuevos)
	var dano: Node3D = load("res://scripts/dano.gd").new()
	dano.principal = self
	dano.datos = datos
	dano.formas = formas
	add_child(dano)
	var combate: CanvasLayer = load("res://scripts/combate.gd").new()
	combate.principal = self
	add_child(combate)
	hud = preload("res://scripts/hud.gd").new()
	hud.name = "HUD"
	add_child(hud)
	if DisplayServer.is_touchscreen_available() or "tactil=1" in str(OS.get_cmdline_user_args()):
		add_child(preload("res://scripts/tactil.gd").new())
func _leer_json(ruta: String) -> Dictionary:
	var f: = FileAccess.open(ruta, FileAccess.READ)
	return JSON.parse_string(f.get_as_text()) if f else { }
func _punto_inicial() -> Vector3:
	var spots: Array = datos.get("spots", [])
	if spots.is_empty():
		return Vector3(0, 16, 0)
	var s: Array = spots[randi() % spots.size()]
	return Vector3(s[0], s[1] + 0.1, s[2])
func _ambiente() -> void:
	var env: = Environment.new()
	env.background_mode = Environment.BG_SKY
	var sky: = Sky.new()
	var mat: = ProceduralSkyMaterial.new()
	mat.sky_top_color = Color(0.16, 0.41, 0.72)
	mat.sky_horizon_color = Color(0.71, 0.83, 0.92)
	mat.ground_horizon_color = Color(0.71, 0.83, 0.92)
	mat.ground_bottom_color = Color(0.08, 0.2, 0.3)
	mat.sun_angle_max = 12.0
	sky.sky_material = mat
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 1.4
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 1.0
	env.tonemap_white = 6.0
	env.glow_enabled = true
	env.glow_intensity = 0.35
	env.glow_bloom = 0.04
	env.glow_hdr_threshold = 1.2
	env.adjustment_enabled = true
	env.adjustment_contrast = 1.06
	env.adjustment_saturation = 1.05
	env.fog_enabled = true
	env.fog_light_color = Color(0.71, 0.83, 0.92)
	env.fog_density = 0.0018
	env.fog_sky_affect = 0.15
	var we: = WorldEnvironment.new()
	we.environment = env
	add_child(we)
	var sol: = DirectionalLight3D.new()
	sol.rotation_degrees = Vector3(-52, -35, 0)
	sol.light_energy = 1.9
	sol.light_color = Color(1.0, 0.95, 0.88)
	sol.shadow_enabled = true
	sol.shadow_bias = 0.04
	sol.shadow_normal_bias = 1.2
	sol.shadow_blur = 1.3
	sol.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sol.directional_shadow_max_distance = 70.0
	match Juego.calidad:
		"media":
			sol.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
			sol.directional_shadow_max_distance = 45.0
			get_viewport().scaling_3d_scale = 0.85
		"baja":
			sol.shadow_enabled = false
			get_viewport().scaling_3d_scale = 0.7
	sol.directional_shadow_split_1 = 0.22
	add_child(sol)
func _mar() -> void:
	var m: = MeshInstance3D.new()
	var plano: = PlaneMesh.new()
	plano.size = Vector2(1400, 1400)
	var div: = 48 if Juego.calidad == "baja" else 160
	plano.subdivide_width = div
	plano.subdivide_depth = div
	m.mesh = plano
	var sm: = ShaderMaterial.new()
	sm.shader = preload("res://shaders/mar.gdshader")
	m.material_override = sm
	m.position = Vector3(0, datos_altura_agua(), 0)
	add_child(m)
func datos_altura_agua() -> float:
	return 8.6
func _buque() -> void:
	# Buque armado desde el plano AG-V04 (build_mapa.mjs): color por vértice, UV.x oclusión, UV.y luz de interiores.
	var doc: = GLTFDocument.new()
	var est: = GLTFState.new()
	var bytes: = FileAccess.get_file_as_bytes(BUQUE)
	if doc.append_from_buffer(bytes, "", est) != OK:
		push_error("no se pudo leer " + BUQUE)
		return
	var b: = doc.generate_scene(est)
	b.name = "Buque"
	add_child(b)
	var sm: = ShaderMaterial.new()
	sm.shader = load("res://shaders/buque_ag04.gdshader")
	var v: = StandardMaterial3D.new()
	v.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	v.albedo_color = Color(0.62, 0.82, 0.92, 0.3)
	v.metallic_specular = 0.9
	v.roughness = 0.08
	v.cull_mode = BaseMaterial3D.CULL_DISABLED
	for n in b.find_children("*", "MeshInstance3D", true, false):
		var mi: = n as MeshInstance3D
		if mi.name.begins_with("Vidrio"):
			mi.material_override = v
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		else:
			mi.material_override = sm
func _construir_mapa() -> Dictionary:
	# Colisiones.construir arma pisos, rampas, borda y escalas; las paredes van acá con su material,
	# y las barandas en la capa 8 (frenan al cuerpo pero las balas pasan entre los barrotes).
	var d2: = datos.duplicate()
	d2["walls"] = []
	Colisiones.construir(self, d2)
	var cuerpo: = StaticBody3D.new()
	cuerpo.name = "MapaSolido"
	cuerpo.collision_layer = 1
	add_child(cuerpo)
	var barandas: = StaticBody3D.new()
	barandas.name = "Barandas"
	barandas.collision_layer = 8
	barandas.collision_mask = 0
	add_child(barandas)
	var formas: = { }
	for w in datos.get("walls", []):
		var cs: = _forma_caja(w["b"])
		if cs == null: continue
		cs.set_meta("k", w.get("k", ""))
		if w.has("v"): cs.set_meta("v", int(w["v"])); formas["v%d" % int(w["v"])] = cs
		if w.has("r"): cs.set_meta("r", int(w["r"])); formas["r%d" % int(w["r"])] = cs
		cuerpo.add_child(cs)
	for w in datos.get("railings", []):
		var cs2: = _forma_caja(w["b"])
		if cs2: barandas.add_child(cs2)
	return formas
func _forma_caja(b: Array) -> CollisionShape3D:
	var mn: = Vector3(b[0], b[2], b[4])
	var mx: = Vector3(b[1], b[3], b[5])
	var t: = mx - mn
	if t.x <= 0.0005 or t.y <= 0.0005 or t.z <= 0.0005: return null
	var cs: = CollisionShape3D.new()
	var bx: = BoxShape3D.new()
	bx.size = t
	cs.shape = bx
	cs.position = (mn + mx) * 0.5
	return cs
func _paredes_rotadas() -> void:
	var cuerpo: = StaticBody3D.new()
	cuerpo.name = "ParedesRotadas"
	cuerpo.collision_layer = 1
	add_child(cuerpo)
	for w in datos.get("walls_rot", []):
		var o: Dictionary = w["obb"]
		var cs: = CollisionShape3D.new()
		var bx: = BoxShape3D.new()
		bx.size = Vector3(o["h"][0], o["h"][1], o["h"][2]) * 2.0
		cs.shape = bx
		var ax: = Vector3(o["ax"][0], o["ax"][1], o["ax"][2])
		var ay: = Vector3(o["ay"][0], o["ay"][1], o["ay"][2])
		var az: = Vector3(o["az"][0], o["az"][1], o["az"][2])
		cs.transform = Transform3D(Basis(ax, ay, az), Vector3(o["c"][0], o["c"][1], o["c"][2]))
		cs.set_meta("k", w.get("k", ""))
		cuerpo.add_child(cs)
func _esperar_nav() -> void:
	var mapa: = get_world_3d().navigation_map
	var n: = 0
	while n < 900 and (NavigationServer3D.map_get_iteration_id(mapa) == 0 or NavigationServer3D.map_get_random_point(mapa, 1, false) == Vector3.ZERO):
		await get_tree().physics_frame
		n += 1
	await get_tree().create_timer(0.8).timeout

func _ajustar_escalas() -> void:
	# las escalas que salen de la bodega por encima de la brazola tienen una zona más larga
	var esc: = get_node_or_null("Escalas")
	if esc == null: return
	var lista: Array = datos.get("ladders", [])
	var k: = 0
	for a in esc.get_children():
		if k >= lista.size(): break
		var l: Dictionary = lista[k]
		k += 1
		if not l.has("ext"): continue
		var cs: = a.get_child(0) as CollisionShape3D
		var bx: = (cs.shape as BoxShape3D).duplicate() as BoxShape3D
		bx.size.x = float(l["ext"][0]) * 2.0
		bx.size.z = float(l["ext"][1]) * 2.0
		cs.shape = bx
func _pose_de_prueba() -> void:
	var q: = ""
	if OS.has_feature("web"):
		q = str(JavaScriptBridge.eval("location.search", true))
	else:
		var a: = OS.get_cmdline_user_args()
		if a.size() > 0: q = a[0]
	if q.find("=") == -1:
		return
	var params: = { }
	for par in q.trim_prefix("?").split("&"):
		var kv: = par.split("=")
		if kv.size() == 2:
			params[kv[0]] = kv[1]
	if params.has("dios"):
		jugador.set_meta("dios", true)
	if params.has("pos"):
		await get_tree().create_timer(0.6).timeout
		var p: = ( params["pos"] as String).split(",")
		jugador.aparecer(Vector3(float(p[0]), float(p[1]), float(p[2])))
		jugador.mirar_y = deg_to_rad(float(params.get("yaw", "0")))
		jugador.mirar_x = deg_to_rad(float(params.get("pitch", "0")))
	if params.has("recarga"):
		await get_tree().create_timer(1.0).timeout
		jugador.arma.cargador = 10
		jugador.arma.recargar()
		jugador.arma.recargando = jugador.arma.RECARGA * ( 1.0 - float(params["recarga"]))
	if params.has("depurar"):
		for n in find_children("*", "MeshInstance3D", true, false):
			var mm: Material = ( n as MeshInstance3D).material_override
			if mm is ShaderMaterial and(mm as ShaderMaterial).shader.resource_path.ends_with("buque.gdshader"):
				(mm as ShaderMaterial).set_shader_parameter("depurar", int(params["depurar"]))
	if params.has("salir"):
		await get_tree().create_timer(float(params["salir"])).timeout
		for v in partida.tabla():
			var n: Node3D = v["nodo"]
			var extra: = ""
			if n is Bot: extra = " disp=%d acier=%d viendo=%.0f pos=%s obj=%s enem=%d ve=%s fin=%s" % [ ( n as Bot).disparos, ( n as Bot).aciertos, ( n as Bot).t_viendo, str(n.global_position.snapped(Vector3.ONE * 0.1)), str((n as Bot).objetivo.snapped(Vector3.ONE)), ( n as Bot).enemigo, ( n as Bot)._ve, ( n as Bot).agente.is_navigation_finished()]
			print("[tabla] %s %s bajas=%d muertes=%d puntos=%d%s" % [ v["nombre"], v["equipo"], v["bajas"], v["muertes"], v["puntos"], extra])
		print("[marcador] ", partida.texto_marcador(), " tiempo ", partida.texto_tiempo(), " terminada=", partida.terminada)
		get_tree().quit()
		return
	if params.has("sinhud"):
		await get_tree().process_frame
		hud.visible = false
		jugador.arma.visible = false
	if params.has("arma"):
		await get_tree().create_timer(0.3).timeout
		jugador.arma.cambiar(params["arma"])
	if params.has("golpe"):
		await get_tree().create_timer(1.2).timeout
		jugador.arma.golpear()
	if params.has("fuego"):
		get_tree().create_timer(float(params["fuego"])).timeout.connect(func():
			if Armas.es_mano(jugador.arma.tipo): jugador.arma._golpe_mano()
			else: jugador.arma._disparar())
	if params.has("tipogr"):
		get_tree().create_timer(0.5).timeout.connect(func(): jugador.arma.tipo_granada = params["tipogr"])
	if params.has("granada"):
		get_tree().create_timer(float(params["granada"])).timeout.connect(func(): jugador.arma.lanzar_granada())
	if params.has("habil"):
		get_tree().create_timer(float(params["habil"])).timeout.connect(func(): jugador.usar_habilidad())
	if params.has("caminar"):
		jugador.entrada_mover = Vector2(0, -1)
		for i in 8:
			get_tree().create_timer(0.5 * ( i + 1)).timeout.connect(func():
				print("[prueba] %.1f s pos=%s vel=%.2f fps=%d apunta=%s" % [ 0.5 * ( i + 1), jugador.global_position.snapped(Vector3.ONE * 0.01), Vector2(jugador.velocity.x, jugador.velocity.z).length(), Engine.get_frames_per_second(), jugador.arma.apuntando]))
	if params.has("ruta"):
		await _esperar_nav()
		var pts: Array = []
		for t in (params["ruta"] as String).split(";"):
			var c: = t.split(",")
			pts.append(Vector3(float(c[0]), float(c[1]), float(c[2])))
		jugador.aparecer(pts[0])
		await get_tree().create_timer(0.4).timeout
		var i: = 1
		var t0: = Time.get_ticks_msec()
		var ult: = jugador.global_position
		var quieto: = 0.0
		while i < pts.size():
			await get_tree().physics_frame
			var qq: Vector3 = pts[i]
			var d: = qq - jugador.global_position
			var dh: = Vector2(d.x, d.z)
			if dh.length() < 0.35 and absf(d.y) < 0.7:
				print("[ruta] punto %d ok %s" % [i, str(jugador.global_position.snapped(Vector3.ONE * 0.01))])
				i += 1
				continue
			var yaw: = atan2(-dh.x, -dh.y)
			jugador.mirar_y = yaw
			jugador.mirar_x = 0.0
			jugador.entrada_mover = Vector2(0, -1)
			quieto += get_physics_process_delta_time()
			if quieto > 1.0:
				if jugador.global_position.distance_to(ult) < 0.25:
					print("[ruta] TRABADO yendo al punto %d en %s" % [i, str(jugador.global_position.snapped(Vector3.ONE * 0.01))])
					break
				ult = jugador.global_position
				quieto = 0.0
			if Time.get_ticks_msec() - t0 > 60000: break
		jugador.entrada_mover = Vector2.ZERO
		print("[ruta] fin en %s (%d de %d puntos)" % [str(jugador.global_position.snapped(Vector3.ONE * 0.01)), i - 1, pts.size() - 1])
		get_tree().quit()
		return
	if params.has("camino"):
		await _esperar_nav()
		var c2: = (params["camino"] as String).split(";")
		var a1: = c2[0].split(","); var b1: = c2[1].split(",")
		var mp: = get_world_3d().navigation_map
		var cam: = NavigationServer3D.map_get_path(mp, Vector3(float(a1[0]), float(a1[1]), float(a1[2])), Vector3(float(b1[0]), float(b1[1]), float(b1[2])), true)
		for q3 in cam: print("[camino] ", q3.snapped(Vector3.ONE * 0.01))
		get_tree().quit()
		return
	if params.has("explorar"):
		# exploración: N destinos al azar sobre la navegación, caminando con la física del jugador
		await get_tree().create_timer(1.5).timeout
		seed(int(params.get("semilla", "7")))
		var mp: = get_world_3d().navigation_map
		for w in 600:
			if NavigationServer3D.map_get_random_point(mp, 1, false) != Vector3.ZERO: break
			await get_tree().physics_frame
		var esc: Array = []
		for l in datos.get("ladders", []):
			esc.append([Vector3(l["low"][0], l["low"][1], l["low"][2]), Vector3(l["high"][0], l["high"][1], l["high"][2])])
		var n_ok: = 0
		var fallas: Array = []
		jugador.aparecer(Vector3(-55, 11.9, 0))
		await get_tree().create_timer(0.3).timeout
		for it in int(params["explorar"]):
			var meta: = NavigationServer3D.map_get_random_point(mp, 1, false)
			var cam: = NavigationServer3D.map_get_path(mp, jugador.global_position, meta, true)
			if it < 3: print("[explorar] meta ", meta, " camino ", cam.size(), " desde ", jugador.global_position)
			if cam.size() < 2: continue
			var k: = 1
			var ult: = jugador.global_position
			var quieto: = 0.0
			var t0: = 0.0
			var ok: = true
			while k < cam.size():
				await get_tree().physics_frame
				var dt: = get_physics_process_delta_time()
				t0 += dt
				var q4: Vector3 = cam[k]
				var d4: = q4 - jugador.global_position
				if Vector2(d4.x, d4.z).length() < 0.3 and absf(d4.y) < 1.0:
					k += 1; continue
				# tramo de escala: se teletransporta (el jugador real trepa)
				var es_escala: = false
				for e in esc:
					if q4.distance_to(e[0]) < 1.2 or q4.distance_to(e[1]) < 1.2: es_escala = true
				if es_escala:
					jugador.global_position = q4 + Vector3(0, 0.1, 0); k += 1; continue
				jugador.mirar_y = atan2(-d4.x, -d4.z)
				jugador.entrada_mover = Vector2(0, -1)
				quieto += dt
				if quieto > 1.2:
					if jugador.global_position.distance_to(ult) < 0.25:
						ok = false; break
					ult = jugador.global_position; quieto = 0.0
				if t0 > 60.0: ok = false; break
			jugador.entrada_mover = Vector2.ZERO
			if ok: n_ok += 1
			else:
				fallas.append(jugador.global_position.snapped(Vector3.ONE * 0.1))
				print("[explorar] TRABADO en %s yendo a %s" % [str(jugador.global_position.snapped(Vector3.ONE * 0.01)), str(meta.snapped(Vector3.ONE * 0.1))])
				jugador.aparecer(meta + Vector3(0, 0.1, 0))
				await get_tree().create_timer(0.2).timeout
		print("[explorar] %d llegadas, %d trabados" % [n_ok, fallas.size()])
		get_tree().quit()
		return
	if params.has("probarlevantar"):
		while partida == null or not partida.p.has(jugador.cid): await get_tree().create_timer(0.2).timeout
		var pl: Partida = partida
		var bl: Bot = null
		for k in 60:
			for c in pl.p:
				if pl.p[c]["nodo"] is Bot and pl.p[c]["vivo"]: bl = pl.p[c]["nodo"]
			if bl: break
			await get_tree().create_timer(0.25).timeout
		await get_tree().create_timer(2.5).timeout
		var dl: Node = get_node("Dano")
		bl.set_physics_process(false)
		bl.global_position = Vector3(-30, 11.9, 9.46)
		bl.arma = "escopeta"
		jugador.aparecer(Vector3(-33, 11.9, 9.46))
		jugador.desproteger()
		await get_tree().create_timer(0.3).timeout
		pl.danar(bl.cid, 999.0, jugador.cid, bl.global_position + Vector3(0, 1.2, 0), false)
		await get_tree().create_timer(0.3).timeout
		print("[levantar] en el piso: ", dl.armas_suelo.map(func(x): return x["tipo"]), " · yo tengo ", jugador.arma.armas, " en mano ", jugador.arma.tipo)
		jugador.aparecer(Vector3(-30, 11.9, 9.46))
		await get_tree().create_timer(0.5).timeout
		print("[levantar] ayuda: '%s'" % dl.ayuda)
		jugador.tactil_accion = true
		await get_tree().create_timer(0.2).timeout
		jugador.tactil_accion = false
		await get_tree().create_timer(0.3).timeout
		print("[levantar] después: ", jugador.arma.armas, " en mano ", jugador.arma.tipo, " %d/%d" % [jugador.arma.cargador, jugador.arma.reserva], " · en el piso: ", dl.armas_suelo.map(func(x): return x["tipo"]))
		get_tree().quit()
		return
	if params.has("granadasclases"):
		await get_tree().create_timer(1.0).timeout
		var sin: Array = []
		for k in Clases.DATOS:
			var g: Dictionary = Clases.dato(k)["granadas"]
			if int(g.get("frag", 0)) + int(g.get("semtex", 0)) < 3: sin.append(k)
		print("[granadas] clases sin 3 letales: ", sin, " · jugador: ", jugador.arma.granadas)
		get_tree().quit()
		return
	if params.has("vermanos"):
		while partida == null or not partida.p.has(jugador.cid): await get_tree().create_timer(0.2).timeout
		await get_tree().create_timer(0.5).timeout
		jugador.aparecer(Vector3(-20, 11.95, 9.9)); jugador.mirar_y = -PI * 0.5; jugador.mirar_x = 0.0
		var am2 = jugador.arma
		for h in get_children():
			if h is CanvasLayer: h.visible = false
		var cc2: = Camera3D.new(); cc2.fov = 40; cc2.near = 0.02; add_child(cc2)
		var lz: = OmniLight3D.new(); lz.light_energy = 2.0; lz.omni_range = 3.0; cc2.add_child(lz)
		var pruebas: Array = JSON.parse_string(FileAccess.get_file_as_string("/tmp/manos.json"))
		for pr in pruebas:
			var t: String = pr["arma"]
			am2.armas = [t, "fusil" if t != "fusil" else "pistola"]; am2.tipo = t; am2.cargador = 5; am2.recargando = 0.0
			for k in pr.get("ag", {}):
				var vv: Array = pr["ag"][k]
				var g: String = pr["grupo"]
				if k in ["der", "izq"]: Soldado.AGARRE[g][k] = Vector3(vv[0], vv[1], vv[2])
				else: Soldado.AGARRE[g][k] = [Vector3(vv[0], vv[1], vv[2]), Vector3(vv[3], vv[4], vv[5])]
			am2.brazos.arma_actual = ""
			am2._aplicar_modelo()
			await get_tree().create_timer(0.5).timeout
			var nodo: Node3D = am2.brazos.arma_nodo()
			var foco: Vector3 = nodo.global_transform * Vector3(pr.get("foco", [0, -0.03, 0.03])[0], pr.get("foco", [0, -0.03, 0.03])[1], pr.get("foco", [0, -0.03, 0.03])[2])
			var dd: float = pr.get("dist", 0.5)
			cc2.make_current()
			var vistas: = { "atras": Vector3(0, 0.35, 1), "izq": Vector3(-1, 0.1, 0.1), "der": Vector3(1, 0.1, 0.1), "frente": Vector3(-0.3, 0.1, -1) }
			for v in vistas:
				cc2.look_at_from_position(foco + nodo.global_basis * ((vistas[v] as Vector3).normalized() * dd), foco)
				await RenderingServer.frame_post_draw
				await RenderingServer.frame_post_draw
				get_viewport().get_texture().get_image().save_png("/tmp/manos/%s_%s.png" % [pr["n"], v])
			jugador.camara.make_current()
		get_tree().quit()
		return
	if params.has("probarboquete"):
		while partida == null or not partida.p.has(jugador.cid): await get_tree().create_timer(0.2).timeout
		await _esperar_nav()
		var db: Node = get_node("Dano")
		var pw: = Vector3(-66.0, 15.95, -2.4)
		var esb: = get_world_3d().direct_space_state
		var hb: = esb.intersect_ray(PhysicsRayQueryParameters3D.create(pw, pw + Vector3(4, 0, 0), 1))
		if not hb: hb = esb.intersect_ray(PhysicsRayQueryParameters3D.create(pw, pw + Vector3(-4, 0, 0), 1))
		print("[boq] pared en ", hb.get("position"), " n ", hb.get("normal"), " k '", db._forma_de(hb).get_meta("k", ""), "'")
		var nb: Vector3 = hb.normal
		var antes: Vector3 = (hb.position as Vector3) + nb * 1.0 - Vector3(0, 0.9, 0)
		var tiros: = 0
		while db.boquetes.is_empty() and tiros < 60:
			var hh: = esb.intersect_ray(PhysicsRayQueryParameters3D.create(hb.position + nb, hb.position - nb, 1))
			db.impacto(hh, 26.0, -nb, true); tiros += 1
		print("[boq] tiros de fusil hasta el primer boquete: %d, medida %s" % [tiros, db.boquetes[0]["s"] * 2.0 if db.boquetes.size() else null])
		db.explosion(hb.position + nb * 0.5 - Vector3(0, 1.0, 0), 7.0, 125.0, true, -1, 2.4)
		await get_tree().create_timer(0.3).timeout
		print("[boq] tras granada: ", db.boquetes.map(func(q): return [q["c"].snapped(Vector3.ONE * 0.1), (q["s"] * 2.0).snapped(Vector3.ONE * 0.1)]))
		jugador.aparecer(antes); jugador.mirar_y = atan2(nb.x, nb.z)
		if params.has("ver"):
			jugador.aparecer(antes + nb * 1.6)
			await get_tree().create_timer(2.5).timeout
			await RenderingServer.frame_post_draw
			get_viewport().get_texture().get_image().save_png("/tmp/boq.png")
		await get_tree().create_timer(0.3).timeout
		jugador.entrada_mover = Vector2(0, -1)
		await get_tree().create_timer(1.6).timeout
		jugador.entrada_mover = Vector2.ZERO
		var pas: float = (jugador.global_position - (hb.position as Vector3)).dot(-nb)
		print("[boq] el jugador quedó %.2f m del otro lado de la pared (positivo = pasó)" % pas)
		var fo: Dictionary = db.foto()
		print("[boq] en la foto para quien entra tarde: ", fo["bq"].size())
		get_tree().quit()
		return
	if params.has("probarbaranda"):
		await get_tree().create_timer(6.0).timeout
		var br: Array = datos["railings"]
		var ok8: = 0; var mar8: = 0; var no8: = 0
		var malos: Array = []
		var mapa8: = get_world_3d().navigation_map
		for w8 in br:
			var b8b: Array = w8["b"]
			var lx: = float(b8b[1]) - float(b8b[0]); var lz: = float(b8b[5]) - float(b8b[4])
			if maxf(lx, lz) < 0.9: continue
			var cen: = Vector3((b8b[0] + b8b[1]) * 0.5, b8b[2], (b8b[4] + b8b[5]) * 0.5)
			for sg in [-1.0, 1.0]:
				var nn: = Vector3(sg, 0, 0) if lx < lz else Vector3(0, 0, sg)
				var desde: = cen - nn * 0.6 + Vector3(0, 0.03, 0)
				var cerca: = NavigationServer3D.map_get_closest_point(mapa8, desde)
				if Vector2(cerca.x - desde.x, cerca.z - desde.z).length() > 0.35 or absf(cerca.y - desde.y) > 0.4: continue
				jugador.global_position = Vector3(desde.x, cerca.y + 0.03, desde.z); jugador.velocity = Vector3.ZERO; jugador._pasa = { }
				jugador.mirar_y = atan2(-nn.x, -nn.z); jugador._salto_antes = false
				await get_tree().physics_frame
				jugador.entrada_mover = Vector2(0, -1); jugador.tactil_saltar = true
				for f8 in 45: await get_tree().physics_frame
				jugador.tactil_saltar = false; jugador.entrada_mover = Vector2.ZERO
				for f8 in 90: await get_tree().physics_frame
				var pasó: = (jugador.global_position - cen).dot(nn) > 0.15
				var qb: = PhysicsRayQueryParameters3D.create(cen + nn * 0.65 + Vector3(0, 0.6, 0), Vector3(cen.x + nn.x * 0.65, 0.3, cen.z + nn.z * 0.65), 1)
				var pb8: = get_world_3d().direct_space_state.intersect_ray(qb)
				var afuera: bool = pb8.is_empty() or pb8["position"].y < 1.0
				if afuera and pasó: malos.append(["AL MAR", cen, nn, jugador.global_position])
				elif afuera: mar8 += 1
				elif pasó and jugador.vivo and jugador.global_position.y > 1.0: ok8 += 1
				else: no8 += 1; malos.append(["no pasa", cen, nn, jugador.global_position])
		print("[baranda] pasan=%d, afuera bloqueadas=%d, interiores que no pasan=%d" % [ok8, mar8, no8])
		for x8 in malos: print("[baranda] ", x8)
		get_tree().quit()
		return
	if params.has("vermalla"):
		await get_tree().create_timer(1.0).timeout
		var mf: MeshInstance3D = jugador.arma.brazos.fusil.find_child("Fusil", true, false)
		for su in mf.mesh.get_surface_count():
			var vs8: PackedVector3Array = mf.mesh.surface_get_arrays(su)[0]
			var bx: = AABB(vs8[0], Vector3.ZERO)
			for v8 in vs8: bx = bx.expand(v8)
			print("[malla] %d n=%d pos=%s tam=%s mat=%s" % [su, vs8.size(), bx.position, bx.size, mf.mesh.surface_get_material(su).resource_name])
			var alto: = { }
			for v8 in vs8:
				if v8.y > 0.1: alto["%.3f %.3f" % [Vector2(v8.x, v8.y - 0.168).length(), v8.z]] = int(alto.get("%.3f %.3f" % [Vector2(v8.x, v8.y - 0.168).length(), v8.z], 0)) + 1
			print("   ", alto)
		get_tree().quit()
		return
	if params.has("probarnuevo"):
		while partida == null or not partida.p.has(jugador.cid): await get_tree().create_timer(0.2).timeout
		await get_tree().create_timer(3.0).timeout
		var pn: Partida = partida
		var bn: Array = []
		for c in pn.p:
			if pn.p[c]["nodo"] is Bot: bn.append(pn.p[c]["nodo"])
		for b9 in bn: (b9 as Bot).set_physics_process(false); (b9 as Bot).global_position = Vector3(-60, 40, 0)
		var an = jugador.arma
		var poner: = func(t: String) -> void:
			an.armas = [t, "pistola"]; an.tipo = t; an.municion[t] = [5, 20]; an.cargador = 5; an.reserva = 20; an.espera = 0.0; an._cambio = 0.0; an.recargando = 0.0; an._corte = 0.0; an._aplicar_modelo()
		var blanco: = func(k: int, donde: Vector3, vida: float) -> Bot:
			var b8: Bot = bn[k]
			if not pn.p[b8.cid]["vivo"]: b8.reaparecer(Vector3.ZERO); pn.p[b8.cid]["vivo"] = true
			pn.p[b8.cid]["vida"] = vida; pn.p[b8.cid]["blindaje"] = 0.0
			b8.set_physics_process(false); b8.desproteger(); b8.global_position = donde
			return b8
		jugador.aparecer(Vector3(-42, 11.9, 9.9)); jugador.mirar_y = -PI * 0.5; jugador.mirar_x = -0.02
		await get_tree().create_timer(0.5).timeout
		# 1) sable: golpear en guardia y volver
		for sb in ["sable_jedi", "sable_sith"]:
			poner.call(sb)
			var b7: Bot = blanco.call(0, Vector3(-40.2, 11.9, 9.9), 500.0)
			an.set_meta("apuntar_tactil", true)
			await get_tree().create_timer(0.5).timeout
			var g0: bool = an.bloqueando
			an.set_meta("disparo_tactil", true)
			await get_tree().create_timer(0.1).timeout
			an.set_meta("disparo_tactil", false)
			var g1: bool = an.bloqueando
			await get_tree().create_timer(0.9).timeout
			print("[nuevo] %s guardia antes=%s durante=%s después=%s daño=%.0f" % [sb, g0, g1, an.bloqueando, 500.0 - float(pn.p[b7.cid]["vida"])])
			an.set_meta("apuntar_tactil", false)
		# 2) ballesta: directo al cuerpo y al piso cerca de otro
		poner.call("ballesta")
		var b1: Bot = blanco.call(0, Vector3(-27, 11.9, 9.9), 150.0)
		var b2: Bot = blanco.call(1, Vector3(-27, 11.9, 8.3), 100.0)
		an.set_meta("apuntar_tactil", true)
		await get_tree().create_timer(0.5).timeout
		an._disparar()
		await get_tree().create_timer(0.6).timeout
		print("[nuevo] ballesta clavada: vida=%.0f virotes=%d" % [pn.p[b1.cid]["vida"], get_node("Dano")._virotes.size()])
		await get_tree().create_timer(1.0).timeout
		print("[nuevo] ballesta explotó: directo vivo=%s vecino vivo=%s vida=%.0f" % [pn.p[b1.cid]["vivo"], pn.p[b2.cid]["vivo"], pn.p[b2.cid]["vida"]])
		an.set_meta("apuntar_tactil", false)
		# 3) ventajas: con y sin
		for vs in [["ninguna", "ninguna", "ninguna"], ["maratonista", "manos", "sombra"], ["chaleco", "bolsa", "rebusque"], ["pies", "acero", "aire"], ["trepador", "pulso", "oido"]]:
			Juego.ventajas = vs
			Juego.clase = "asalto"
			jugador.reaparecer_en(Vector3(-42, 11.9, 9.9)); jugador.aparecer(Vector3(-42, 11.9, 9.9))
			await get_tree().create_timer(0.6).timeout
			pn.p[jugador.cid]["vida"] = 100.0; pn.p[jugador.cid]["blindaje"] = 0.0; pn.p[jugador.cid]["proteccion"] = 0.0; jugador.desproteger()
			var res0: int = an.reserva
			var gr0: String = str(an.granadas)
			an.cargador = 1; an.recargar()
			var rec: float = an.recargando
			an.recargando = 0.0
			pn.ruido_disparo(jugador.cid, jugador.global_position)
			var visto: bool = float(pn.p[jugador.cid].get("disparo", -100.0)) > 0.0
			pn.p[jugador.cid]["vida"] = 40.0
			var b6: Bot = blanco.call(0, Vector3(-27, 11.9, 9.9), 10.0)
			pn.danar(b6.cid, 50.0, jugador.cid, b6.global_position, false)
			await get_tree().create_timer(0.3).timeout
			var cura: float = pn.p[jugador.cid]["vida"]
			var res1: int = an.reserva
			pn.p[jugador.cid]["vida"] = 1000.0
			pn.explosion(jugador.global_position + Vector3(2.5, 1.0, 0), b6.cid, 6.0, 120.0)
			print("[nuevo] %s reserva=%d granadas=%s recarga=%.2f visto=%s vida40→%.0f reserva tras baja=%d explosión saca=%.0f" % [vs, res0, gr0, rec, visto, cura, res1, 1000.0 - float(pn.p[jugador.cid]["vida"])])
		get_tree().quit()
		return
	if params.has("probarletal"):
		while partida == null or not partida.p.has(jugador.cid): await get_tree().create_timer(0.2).timeout
		await get_tree().create_timer(3.0).timeout
		var ps: Partida = partida
		var bs2: Array = []
		for c in ps.p:
			if ps.p[c]["nodo"] is Bot: bs2.append(ps.p[c]["nodo"])
		for cs3 in [["francotirador", "bala", 40.0], ["cerrojo", "bala", 40.0], ["bayoneta", "bala", 30.0], ["bayoneta", "estocada", 2.2], ["cohete", "bala", 22.0]]:
			for k in 2:
				var bb2: Bot = bs2[k]
				if not ps.p[bb2.cid]["vivo"]: bb2.reaparecer(Vector3.ZERO); ps.p[bb2.cid]["vivo"] = true
				ps.p[bb2.cid]["vida"] = 150.0; ps.p[bb2.cid]["blindaje"] = 0.0
				bb2.set_physics_process(false); bb2.desproteger()
				bb2.global_position = Vector3(-42.0 + float(cs3[2]) + k * 1.3, 11.9, 9.9)
			jugador.aparecer(Vector3(-42, 11.9, 9.9)); jugador.mirar_y = -PI * 0.5; jugador.mirar_x = -0.025 if cs3[0] != "cohete" else -0.03
			var a3 = jugador.arma
			a3.armas = [cs3[0], "pistola"]; a3.tipo = cs3[0]; a3.cargador = 1; a3.espera = 0.0; a3._cambio = 0.0; a3.recargando = 0.0; a3._aplicar_modelo()
			a3.set_meta("apuntar_tactil", cs3[1] == "bala")
			await get_tree().create_timer(0.6).timeout
			if cs3[1] == "bala": a3._disparar()
			else: a3.golpear()
			await get_tree().create_timer(1.2).timeout
			print("[letal] %s %s a %.0f m: primero vivo=%s, el de atrás vivo=%s" % [cs3[0], cs3[1], cs3[2], ps.p[bs2[0].cid]["vivo"], ps.p[bs2[1].cid]["vivo"]])
			a3.set_meta("apuntar_tactil", false)
			await get_tree().create_timer(0.3).timeout
		get_tree().quit()
		return
	if params.has("verexplo"):
		while partida == null or not partida.p.has(jugador.cid): await get_tree().create_timer(0.2).timeout
		await get_tree().create_timer(1.0).timeout
		jugador.aparecer(Vector3(-20, 11.95, 9.9)); jugador.mirar_y = -PI * 0.5; jugador.mirar_x = 0.02
		await get_tree().create_timer(1.0).timeout
		for t in ["frag", "semtex", "cohete"]:
			Granada.efecto(self, Vector3(-9, 12.1, 9.9), t)
			for m in 3:
				await get_tree().create_timer([0.05, 0.16, 0.7][m]).timeout
				await RenderingServer.frame_post_draw
				get_viewport().get_texture().get_image().save_png("/tmp/miras/%s_%d.png" % [t, m])
			await get_tree().create_timer(5.0).timeout
		get_tree().quit()
		return
	if params.has("vermiras"):
		while partida == null or not partida.p.has(jugador.cid): await get_tree().create_timer(0.2).timeout
		await get_tree().create_timer(1.0).timeout
		jugador.aparecer(Vector3(-20, 11.95, 9.9)); jugador.mirar_y = -PI * 0.5; jugador.mirar_x = 0.0
		var am = jugador.arma
		for t in (str(params["vermiras"]).split(",") if str(params["vermiras"]) != "1" else PackedStringArray(Armas.LISTA)):
			if Armas.es_mano(t): continue
			am.armas = [t, "pistola"]; am.tipo = t; am.cargador = 5; am.recargando = 0.0; am._cambio = 0.0
			am._aplicar_modelo()
			am.set_meta("apuntar_tactil", params.get("cadera", "") == "")
			await get_tree().create_timer(0.6).timeout
			await RenderingServer.frame_post_draw
			get_viewport().get_texture().get_image().save_png("/tmp/miras/%s.png" % t)
		get_tree().quit()
		return
	if params.has("navcerca"):
		await _esperar_nav()
		for t in str(params["navcerca"]).split(";"):
			var c: PackedStringArray = t.split(",")
			var p0: = Vector3(float(c[0]), float(c[1]), float(c[2]))
			print("[navcerca] ", p0, " -> ", NavigationServer3D.map_get_closest_point(get_world_3d().navigation_map, p0))
		get_tree().quit()
		return
	if params.has("probarpuertas"):
		while partida == null or not partida.p.has(jugador.cid): await get_tree().create_timer(0.2).timeout
		await get_tree().create_timer(2.0).timeout
		var dq: Node = get_node("Dano")
		print("[puertas] hay %d (%d de madera), rompibles %d, tambores %d" % [dq.puertas.size(), dq.puertas.filter(func(x): return x["madera"]).size(), dq.rompibles.size(), dq.rompibles.values().filter(func(r): return r["tipo"] == "tambor").size()])
		var pu0: Dictionary = dq.puertas[0]
		for k in dq.puertas.size():
			if dq.puertas[k]["madera"]: pu0 = dq.puertas[k]; break
		var ip0: int = dq.puertas.find(pu0)
		jugador.aparecer((pu0["c"] as Vector3) + (pu0["n"] as Vector3) * 1.2 - Vector3(0, 1.0, 0))
		await get_tree().create_timer(1.0).timeout
		print("[puertas] con el jugador cerca: ángulo %.2f, colisión apagada=%s" % [pu0["ang"], pu0["forma"].disabled])
		jugador.aparecer((pu0["c"] as Vector3) + (pu0["n"] as Vector3) * 5.0 - Vector3(0, 1.0, 0))
		await get_tree().create_timer(1.2).timeout
		print("[puertas] lejos: ángulo %.2f, colisión apagada=%s" % [pu0["ang"], pu0["forma"].disabled])
		var eq: = get_world_3d().direct_space_state
		var hq: = eq.intersect_ray(PhysicsRayQueryParameters3D.create((pu0["c"] as Vector3) + (pu0["n"] as Vector3) * 3.0, (pu0["c"] as Vector3) - (pu0["n"] as Vector3) * 3.0, 1))
		print("[puertas] la bala pega en la puerta=%s y la atraviesa=%s" % [hq and dq._forma_de(hq) == pu0["forma"], dq.atraviesa(hq) if hq else false])
		for k in 4: dq.impacto(hq, 22.0, -(pu0["n"] as Vector3), true)
		print("[puertas] tras 4 tiros: rota=%s vida=%.0f" % [pu0["rota"], pu0["vida"]])
		var it: int = -1
		for k in dq.rompibles:
			if dq.rompibles[k]["tipo"] == "tambor": it = k; break
		var nt: MeshInstance3D = dq.rompibles[it]["nodo"]
		dq._golpe_rompible(it, 50.0, true)
		await get_tree().create_timer(0.5).timeout
		print("[puertas] tambor roto=%s, fuegos=%d" % [dq.rompibles[it]["roto"], dq.fuegos.size()])
		get_tree().quit()
		return
	if params.has("probarfin"):
		while partida == null or not partida.p.has(jugador.cid): await get_tree().create_timer(0.2).timeout
		await get_tree().create_timer(2.0).timeout
		partida.p[jugador.cid]["bajas"] = 7
		partida.p[jugador.cid]["puntos"] = 750
		partida.terminada = true
		partida.ganador = partida.p[jugador.cid]["nombre"]
		await get_tree().create_timer(0.5).timeout
		if not params.has("ver"): get_tree().quit()
		return
	if params.has("probarfuego"):
		while partida == null or not partida.p.has(jugador.cid): await get_tree().create_timer(0.2).timeout
		await get_tree().create_timer(2.0).timeout
		var df: Node = get_node("Dano")
		jugador.desproteger()
		jugador.aparecer(Vector3(-56.1, 6.8, -5.5))
		await get_tree().create_timer(0.5).timeout
		var vida0: float = partida.p[jugador.cid]["vida"]
		var tiros: = 0
		while df.fuegos.is_empty() and tiros < 20:
			df.explosion(Vector3(-56.6, 7.0, -6.0), 7.0, 0.0, true, -1)
			tiros += 1
		print("[fuego] explosiones hasta encender: %d, fuegos=%d en %s" % [tiros, df.fuegos.size(), df.fuegos[0]["p"] if df.fuegos.size() else null])
		for k in 4:
			await get_tree().create_timer(0.5).timeout
			print("[fuego] t=%.1f vida=%.0f pos=%s fuego t=%.1f tick=%.2f" % [k * 0.5, partida.p[jugador.cid]["vida"], jugador.global_position.snapped(Vector3.ONE * 0.1), df.fuegos[0]["t"], df.fuegos[0]["tick"]])
		print("[fuego] vida %.0f -> %.0f" % [vida0, partida.p[jugador.cid]["vida"]])
		jugador.aparecer(Vector3(-49.5, 6.8, -5.5))
		if params.has("ver"):
			jugador.mirar_y = PI * 0.5
			jugador.mirar_x = -0.15
			print("[fuego] listo para ver")
			return
		df.comp[0]["nivel"] = 7.5
		await get_tree().create_timer(1.0).timeout
		print("[fuego] con agua: fuegos=%d" % df.fuegos.size())
		if not params.has("ver"): get_tree().quit()
		return
	if params.has("rayos"):
		while partida == null: await get_tree().create_timer(0.2).timeout
		await get_tree().create_timer(2.0).timeout
		var c: PackedStringArray = str(params["rayos"]).split(",")
		var p0: = Vector3(float(c[0]), float(c[1]), float(c[2]))
		var es: = get_world_3d().direct_space_state
		for d in [Vector3.UP, Vector3.LEFT, Vector3.RIGHT, Vector3.FORWARD, Vector3.BACK]:
			var h: = es.intersect_ray(PhysicsRayQueryParameters3D.create(p0, p0 + d * 25.0, 1))
			print("[rayos] ", d, " -> ", h.get("position"), " ", h.collider.name if h else "")
		get_tree().quit()
		return
	if params.has("probarpasos"):
		while partida == null: await get_tree().create_timer(0.2).timeout
		await get_tree().create_timer(2.0).timeout
		var dp: Node = get_node("Dano")
		for qp in [["cubierta ppal", Vector3(-30, 11.83, 9.46)], ["máquinas plataforma", Vector3(-51, 6.70, -5.0)], ["fondo bodega", Vector3(-15, 1.38, 0)], ["camarote", Vector3(-56.5, 14.93, -3.5)], ["puente", Vector3(-53.5, 27.33, -7.5)], ["bodega 1 cerrada", Vector3(5, 1.45, 0)]]:
			jugador.aparecer(qp[1] + Vector3(0, 0.1, 0))
			await get_tree().create_timer(1.6).timeout
			print("[pasos] %s: piso=%s eco=%.2f sala=%.2f luz=%.2f comp=%d pos=%s" % [qp[0], dp.paso(jugador.global_position, -40.0, 1.0), dp._eco_meta, dp._eco.room_size if dp._eco else -1.0, dp._luz.light_energy if dp._luz else -1.0, dp.comp_en(jugador.global_position), jugador.global_position.snapped(Vector3.ONE * 0.1)])
		get_tree().quit()
		return
	if params.has("probarvida"):
		while partida == null: await get_tree().create_timer(0.2).timeout
		await get_tree().create_timer(3.0).timeout
		jugador.desproteger()
		partida.p[jugador.cid]["vida"] = 18.0
		get_node("Dano").explosion(jugador.global_position + Vector3(2.5, 0.3, 0), 7.0, 125.0, false)
		await get_tree().create_timer(1.2).timeout
		var cbv: Node = get_children().filter(func(n): return n is CanvasLayer and n.get_script() and str(n.get_script().resource_path).ends_with("combate.gd"))[0]
		print("[vida] borde=%.2f sordo=%.2f" % [cbv.herida.modulate.a, Sonido._sordo])
		if not params.has("ver"): get_tree().quit()
		jugador.mirar_y += PI
		while params.has("ver"):
			partida.p[jugador.cid]["vida"] = 15.0
			await get_tree().physics_frame
		return
	if params.has("probarmuerte"):
		while partida == null: await get_tree().create_timer(0.2).timeout
		var pm: Partida = partida
		var bm: Bot = null
		for k in 60:
			for c in pm.p:
				if pm.p[c]["nodo"] is Bot and pm.p[c]["vivo"]: bm = pm.p[c]["nodo"]
			if bm: break
			await get_tree().create_timer(0.25).timeout
		await get_tree().create_timer(3.0).timeout
		bm.set_physics_process(false)
		bm.global_position = Vector3(-30, 11.9, 9.46)
		jugador.aparecer(Vector3(-44, 11.9, 8.2))
		jugador.desproteger()
		await get_tree().create_timer(0.3).timeout
		jugador.arma.set_meta("disparo_tactil", true)
		await get_tree().create_timer(0.3).timeout
		pm.danar(jugador.cid, 500.0, bm.cid, jugador.global_position + Vector3(0, 1.6, 0), true)
		var tiros0: int = jugador.arma.disparos_hechos
		for kk in 20:
			jugador.arma.set_meta("disparo_tactil", true)
			await get_tree().create_timer(0.1).timeout
		print("[muerte] tiros mientras estaba caído: %d, vida del matador %.0f" % [jugador.arma.disparos_hechos - tiros0, pm.p[bm.cid]["vida"]])
		var cbm: Node = get_children().filter(func(n): return n is CanvasLayer and n.get_script() and str(n.get_script().resource_path).ends_with("combate.gd"))[0]
		var dm: Vector3 = bm.global_position + Vector3(0, 1.3, 0) - jugador.camara.global_position
		print("[muerte] '%s' | '%s' | error cámara %.1f°" % [cbm.muerte_lbl.text, cbm.muerte_det.text, rad_to_deg((-jugador.camara.global_basis.z).angle_to(dm))])
		if not params.has("ver"): get_tree().quit()
		return
	if params.has("probartraza"):
		while partida == null: await get_tree().create_timer(0.2).timeout
		await get_tree().create_timer(1.0).timeout
		jugador.aparecer(Vector3(-50, 11.9, 8.2))
		await get_tree().create_timer(0.4).timeout
		jugador.mirar_y = -PI * 0.5
		jugador.mirar_x = deg_to_rad(float(params.get("cab", "10")))
		await get_tree().create_timer(0.3).timeout
		var ar = jugador.arma
		ar.preparar_granada("frag")
		await get_tree().create_timer(0.4).timeout
		var prev: Vector3 = ar.cae_prevista
		print("[traza] visible=%s prevista=%s" % [ar._traza.visible if ar._traza else false, prev])
		if params.has("ver"): return
		ar.soltar_granada()
		await get_tree().physics_frame
		var gs: Array = get_children().filter(func(n): return n is Granada)
		var g: Granada = gs[0]
		var mind: = 999.0
		var v0: = g.linear_velocity
		var primero: = Vector3.INF
		for k in 120:
			await get_tree().physics_frame
			if not is_instance_valid(g): break
			mind = minf(mind, g.global_position.distance_to(prev))
			if primero == Vector3.INF and g.linear_velocity.dot(v0) < v0.length_squared() * 0.5 and g.linear_velocity.length() < v0.length() * 0.8 and g.global_position.y < 12.5: primero = g.global_position
			v0 = g.linear_velocity
		print("[traza] distancia mínima a la prevista %.2f m, primer toque %s, traza oculta=%s" % [mind, primero, not ar._traza.visible])
		get_tree().quit()
		return
	if params.has("probarayuda"):
		while partida == null: await get_tree().create_timer(0.2).timeout
		var pa: Partida = partida
		var ba: Bot = null
		for k in 60:
			for c in pa.p:
				if pa.p[c]["nodo"] is Bot and pa.p[c]["vivo"]: ba = pa.p[c]["nodo"]
			if ba: break
			await get_tree().create_timer(0.25).timeout
		await get_tree().create_timer(1.0).timeout
		ba.set_physics_process(false)
		ba.global_position = Vector3(-30, 11.9, 9.46)
		jugador.aparecer(Vector3(-42, 11.9, 8.2))
		await get_tree().create_timer(0.3).timeout
		jugador.mirar_x = 0.0
		var mejor_y: = 0.0
		var mejor_e: = 999.0
		for k in 360:
			jugador.mirar_y = deg_to_rad(k)
			jugador.rotation.y = jugador.mirar_y
			jugador.cabeza.rotation.x = 0.0
			var dd: Vector3 = pa.pecho_de(ba.cid) - jugador.camara.global_position
			var e: = (-jugador.camara.global_basis.z).angle_to(dd)
			if e < mejor_e: mejor_e = e; mejor_y = jugador.mirar_y
		jugador.mirar_y = mejor_y + deg_to_rad(float(params.get("desvio", "4")))
		print("[ayuda] mejor error escaneo %.2f° en %.3f" % [rad_to_deg(mejor_e), mejor_y])
		var tc: Array = get_children().filter(func(n): return n is CanvasLayer and n.get_script() and str(n.get_script().resource_path).ends_with("tactil.gd"))
		print("[ayuda] táctil ", tc.size())
		jugador.entrada_mover = Vector2(0.3, 0.0)
		for k in 6:
			await get_tree().create_timer(0.25).timeout
			var d: Vector3 = pa.pecho_de(ba.cid) - jugador.camara.global_position
			print("[ayuda] my=%.3f pos=%s bot=%s pecho=%s vivo=%s" % [jugador.mirar_y, jugador.global_position.snapped(Vector3.ONE*0.01), ba.global_position.snapped(Vector3.ONE*0.01), pa.pecho_de(ba.cid).snapped(Vector3.ONE*0.01), pa.p[ba.cid]["vivo"]])
			print("[ayuda] t=%.2f error=%.2f° fricción=%.2f imán=%d" % [k * 0.25, rad_to_deg((-jugador.camara.global_basis.z).angle_to(d)), tc[0]._friccion if tc.size() else -1.0, tc[0]._imantado if tc.size() else -9])
		get_tree().quit()
		return
	if params.has("probarhud"):
		await get_tree().create_timer(2.0).timeout
		jugador.herido(30.0, jugador.global_position + jugador.global_basis.x * 5.0)
		jugador.herido(60.0, jugador.global_position - jugador.global_basis.z * -5.0)
		partida.impacto.emit(true, true)
		partida.baja.emit(partida.p[jugador.cid]["nombre"], "Cocinero", true, Color.WHITE, Color.RED)
		for cb in get_children():
			if cb is CanvasLayer and cb.get_script() and str(cb.get_script().resource_path).ends_with("combate.gd"):
				print("[hud] combate capa=%d visible=%s marca=%s %s dir=%s vp=%s" % [cb.layer, cb.visible, cb.marca.get_global_rect(), cb.marca.is_visible_in_tree(), cb.direccion.get_global_rect(), cb.marca.get_viewport_rect()])
		print("[hud] golpes ", jugador.golpes.size(), " protegido ", jugador.has_meta("prot"))
		await get_tree().create_timer(1.0).timeout
		if not params.has("ver"): get_tree().quit()
		while params.has("ver"):
			jugador.herido(10.0, jugador.global_position + jugador.global_basis.x * 5.0)
			jugador.herido(10.0, jugador.global_position + jugador.global_basis.z * 5.0)
			partida.impacto.emit(true, false)
			await get_tree().create_timer(0.3).timeout
		return
	if params.has("probarbots"):
		await get_tree().create_timer(2.0).timeout
		var db: Node = get_node("Dano")
		var eb: = get_world_3d().direct_space_state
		for i in 3:
			var hd: = eb.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(-15, 3.0, 4.0), Vector3(-15, 3.0, 20.0), 1))
			if hd: db.impacto(hd, 32.0, Vector3(0, 0, 1), true)
			await get_tree().physics_frame
		for k in 12:
			await get_tree().create_timer(5.0).timeout
			var ts: Array = []
			for c in partida.p:
				var nn: Node = partida.p[c]["nodo"]
				if nn is Bot and nn.has_meta("tarea"): ts.append([partida.p[c]["nombre"], nn.get_meta("tarea")["a"], snappedf((nn as Node3D).global_position.distance_to(nn.get_meta("tarea")["p"]), 0.1)])
			print("[bots] t=%d tareas=%s vías=%s achique=%s nivel=%.2f" % [k * 5, ts, db.comp[1]["vias"].map(func(v): return [v["tam"], v["tablas"]]), db.comp[1]["achique"], db.comp[1]["nivel"]])
		get_tree().quit()
		return
	if params.has("probargibs"):
		await get_tree().create_timer(2.0).timeout
		var dgb: Node = get_node("Dano")
		var pgb: Partida = partida
		var bb: Bot = null
		for k in 40:
			for c in pgb.p:
				if pgb.p[c]["nodo"] is Bot and pgb.p[c]["vivo"]: bb = pgb.p[c]["nodo"]
			if bb: break
			await get_tree().create_timer(0.25).timeout
		if params.has("ver"):
			bb.set_physics_process(false)
			jugador.aparecer(bb.global_position + Vector3(-5.0, 0.2, 0))
			jugador.mirar_y = -PI * 0.5
			jugador.mirar_x = -0.1
			await get_tree().create_timer(0.6).timeout
		var pb0: = bb.global_position + Vector3(0.6, 0.3, 0)
		dgb.explosion(pb0, 7.0, 125.0, true)
		pgb.explosion(pb0, jugador.cid, 7.0, 400.0)
		await get_tree().create_timer(0.4).timeout
		var mods: Array = bb.soldado.find_children("*", "SkeletonModifier3D", true, false).filter(func(m): return m.get_script() != null)
		print("[gibs] vivo=%s modificadores=%d huesos=%s trozos=%d" % [bb.vivo, mods.size(), str(mods.map(func(m): return m.huesos)), dgb._trozos.size()])
		await get_tree().create_timer(2.0).timeout
		print("[gibs] trozos en ", dgb._trozos.map(func(q): return (q["n"].global_position as Vector3).snapped(Vector3.ONE * 0.1)))
		if not params.has("ver"): get_tree().quit()
		return
	if params.has("huesos"):
		await get_tree().create_timer(1.0).timeout
		var sk: Skeleton3D = find_children("*", "Skeleton3D", true, false)[0]
		var nn: Array = []
		for i in sk.get_bone_count(): nn.append("%d:%s<%d" % [i, sk.get_bone_name(i), sk.get_bone_parent(i)])
		print("[huesos] ", sk.get_path(), " ", nn)
		var ms: Array = sk.get_parent().find_children("*", "MeshInstance3D", true, false).map(func(m): return m.name)
		print("[huesos] mallas ", ms)
		get_tree().quit()
		return
	if params.has("probargranada"):
		await get_tree().create_timer(1.5).timeout
		var dg: Node = get_node("Dano")
		var eg: = get_world_3d().direct_space_state
		var pg: Partida = partida
		var iv: int = int(params.get("vidrio", "5"))
		var vg: MeshInstance3D = dg.vidrios[iv]["nodo"]
		var cvg: = vg.global_transform * vg.get_aabb().get_center()
		var ng: = Vector3(1, 0, 0) if vg.get_aabb().size.x < 0.1 else Vector3(0, 0, 1)
		var hq: = eg.intersect_ray(PhysicsRayQueryParameters3D.create(cvg + ng * 2.5, cvg + ng * 2.5 + Vector3.DOWN * 6.0, 1))
		var hq2: = eg.intersect_ray(PhysicsRayQueryParameters3D.create(cvg - ng * 2.5, cvg - ng * 2.5 + Vector3.DOWN * 6.0, 1))
		var ya: float = hq.position.y if not hq.is_empty() else -99.0
		var yb: float = hq2.position.y if not hq2.is_empty() else -99.0
		var lado: Vector3 = ng if ya > yb else -ng
		pg.lanzar_granada(cvg + lado * 2.5, Vector3.ZERO, jugador.cid, true)
		var rg: MeshInstance3D = dg.rompibles[3]["nodo"]
		var crg: = rg.global_transform * rg.get_aabb().get_center()
		pg.lanzar_granada(crg + Vector3(0, 1.2, -1.4), Vector3.ZERO, jugador.cid, true)
		var hc: = eg.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(-15, 3.0, 4), Vector3(-15, 3.0, 20), 1))
		print("[granada] rompible en ", crg, " casco en ", hc.get("position"))
		pg.lanzar_granada((hc.position as Vector3) + Vector3(0, 0, -0.5), Vector3.ZERO, jugador.cid, true)
		var gs: Array = get_children().filter(func(n): return n is Granada)
		for t in 9:
			await get_tree().create_timer(0.3).timeout
			print("[granada] t=%.1f " % (t * 0.3), gs.map(func(g): return (g.global_position as Vector3).snapped(Vector3.ONE * 0.01) if is_instance_valid(g) else null), " sleeping ", gs.map(func(g): return g.sleeping if is_instance_valid(g) else null))
		await get_tree().create_timer(0.8).timeout
		print("[granada] vidrio %d roto=%s, rompible 3 resto=%.0f roto=%s" % [iv, dg.vidrios[iv]["roto"], dg.rompibles[3]["resto"], dg.rompibles[3]["roto"]])
		print("[granada] vías ", dg.comp.map(func(c): return [c["n"], c["vias"].map(func(v): return v["tam"])]))
		var fo: Dictionary = dg.foto()
		dg._estado(fo)
		print("[granada] foto ", fo["vr"], " ", fo["rr"], " ", fo["c"].map(func(c): return c["vias"].size()))
		print("[sonido] ", ["vidrio_1", "chorro", "casco", "bomba"].map(func(n): return Sonido.cache.get(n) != null), " largo chorro ", Sonido.cache["chorro"].get_length() if Sonido.cache.get("chorro") else 0)
		print("[granada] vidrios rotos ", dg.vidrios.keys().filter(func(k): return dg.vidrios[k]["roto"]).size(), " rompibles rotos ", dg.rompibles.keys().filter(func(k): return dg.rompibles[k]["roto"]).size())
		get_tree().quit()
		return
	if params.has("probardano"):
		await get_tree().create_timer(1.5).timeout
		var dn: Node = get_node("Dano")
		var esp: = get_world_3d().direct_space_state
		var tiro: = func(o: Vector3, d: Vector3) -> void:
			var qd: = PhysicsRayQueryParameters3D.create(o, o + d * 40.0, 1 | 2)
			var hd: = esp.intersect_ray(qd)
			if hd: dn.impacto(hd, 32.0, d, true)
			await get_tree().physics_frame
		# vidrio: el primero de la lista
		var v0: MeshInstance3D = dn.vidrios[0]["nodo"]
		var cv: = v0.global_transform * v0.get_aabb().get_center()
		var nrm: = Vector3(1, 0, 0) if v0.get_aabb().size.x < 0.1 else Vector3(0, 0, 1)
		await tiro.call(cv + nrm * 3.0, -nrm)
		await tiro.call(cv + nrm * 3.0, -nrm)
		await get_tree().create_timer(0.2).timeout
		await tiro.call(cv + nrm * 3.0, -nrm)
		print("[dano] vidrio 0 golpes=%d roto=%s" % [dn.vidrios[0]["golpes"], dn.vidrios[0]["roto"]])
		var r0: MeshInstance3D = dn.rompibles[0]["nodo"]
		var cr: = r0.global_transform * r0.get_aabb().get_center()
		for i in 3: await tiro.call(cr + Vector3(0, 0, -1.6), Vector3(0, 0, 1))
		print("[dano] rompible 0 resto=%.0f roto=%s" % [dn.rompibles[0]["resto"], dn.rompibles[0]["roto"]])
		for i in 3: await tiro.call(Vector3(-15, 3.0, 4.0), Vector3(0, 0, 1))
		print("[dano] vías ", dn.comp.map(func(c): return [c["n"], c["vias"].size()]))
		await get_tree().create_timer(10.0).timeout
		print("[dano] niveles ", dn.comp.map(func(c): return snappedf(c["nivel"], 0.01)))
		var pt2: Partida = partida
		var yo: String = pt2.p[jugador.cid]["nombre"]
		pt2.impacto.emit(false, false); await get_tree().create_timer(0.3).timeout
		pt2.impacto.emit(true, true); pt2.baja.emit(yo, "Grumete", true, Color.WHITE, Color.RED)
		await get_tree().create_timer(0.5).timeout
		pt2.baja.emit(yo, "Cocinero", false, Color.WHITE, Color.RED)
		await get_tree().create_timer(0.5).timeout
		pt2.baja.emit(yo, "Timonel", false, Color.WHITE, Color.RED)
		await get_tree().create_timer(0.3).timeout
		var cb: Node = get_children().filter(func(n): return n.get_script() and str(n.get_script().resource_path).ends_with("combate.gd"))[0]
		print("[combate] cartel='%s' racha='%s' puntos='%s'" % [cb.cartel.text, cb.racha_lbl.text, cb.puntos.text])
		get_tree().quit()
		return
	if params.has("ir"):
		# prueba de recorrido: el jugador va a cada destino siguiendo el camino de la navegación
		await _esperar_nav()
		var metas: Array = []
		for t in (params["ir"] as String).split(";"):
			var c: = t.split(",")
			metas.append(Vector3(float(c[0]), float(c[1]), float(c[2])))
		jugador.aparecer(metas[0])
		await get_tree().create_timer(0.5).timeout
		var mapa: = get_world_3d().navigation_map
		for m in range(1, metas.size()):
			var camino: = NavigationServer3D.map_get_path(mapa, jugador.global_position, metas[m], true)
			if camino.size() == 0:
				print("[ir] SIN CAMINO a ", metas[m]); continue
			var k: = 1
			var ult: = jugador.global_position
			var quieto: = 0.0
			var t0: = Time.get_ticks_msec()
			var ok: = true
			while k < camino.size():
				await get_tree().physics_frame
				var q2: Vector3 = camino[k]
				var d2: = q2 - jugador.global_position
				if Vector2(d2.x, d2.z).length() < 0.3 and absf(d2.y) < 1.0:
					k += 1; continue
				if absf(d2.y) > 2.5 and Vector2(d2.x, d2.z).length() < 1.0:
					print("[ir] usa escala hacia ", q2.snapped(Vector3.ONE * 0.1)); jugador.global_position = q2 + Vector3(0, 0.1, 0); k += 1; continue
				jugador.mirar_y = atan2(-d2.x, -d2.z)
				jugador.entrada_mover = Vector2(0, -1)
				quieto += get_physics_process_delta_time()
				if quieto > 1.2:
					if jugador.global_position.distance_to(ult) < 0.25:
						print("[ir] TRABADO yendo a %s en %s (punto %d de %d)" % [str(metas[m]), str(jugador.global_position.snapped(Vector3.ONE * 0.01)), k, camino.size()])
						ok = false; break
					ult = jugador.global_position; quieto = 0.0
				if Time.get_ticks_msec() - t0 > 45000: ok = false; print("[ir] tiempo"); break
			jugador.entrada_mover = Vector2.ZERO
			print("[ir] meta %d %s %s → %s" % [m, "OK" if ok else "FALLA", str(metas[m]), str(jugador.global_position.snapped(Vector3.ONE * 0.01))])
			if not ok: break
		get_tree().quit()
		return
	if params.has("apuntar"):
		jugador.arma.set_meta("apuntar_tactil", true)
	if params.has("foto"):
		await get_tree().create_timer(float(params.get("espera", "4"))).timeout
		if params.has("camara"):
			var k: = ( params["camara"] as String).split(",")
			var cc: = Camera3D.new()
			add_child(cc)
			cc.global_position = Vector3(float(k[0]), float(k[1]), float(k[2]))
			cc.look_at(Vector3(float(k[3]), float(k[4]), float(k[5])))
			cc.fov = float(params.get("fov", "55"))
			cc.make_current()
			await get_tree().process_frame
			await get_tree().process_frame
		if params.has("verbot"):
			var bots: = find_children("*", "Bot", true, false)
			if not bots.is_empty():
				var s: Node3D = bots[int(params["verbot"]) % bots.size()]
				for b in bots:
					if params.has("verclase") and(b as Bot).clase == params["verclase"]: s = b
				var c: = Camera3D.new()
				add_child(c)
				var fr: = - s.global_basis.z
				c.global_position = s.global_position + fr * 2.6 + s.global_basis.x * 0.9 + Vector3(0, 1.55, 0)
				c.look_at(s.global_position + Vector3(0, 1.15, 0))
				c.fov = 50
				c.make_current()
				jugador.visible = false
				await get_tree().process_frame
				await get_tree().process_frame
		get_viewport().get_texture().get_image().save_png(params["foto"])
		get_tree().quit()
