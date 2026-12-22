extends Node3D
# Daño en el buque: marcas según el material, vidrios y cajones que se rompen, vías de agua bajo la
# flotación con inundación por compartimento (bomba de achique y tablones), nado y aire, y sangre.
# Las roturas las avisa el que las causa; la inundación la calcula el anfitrión (o la partida sola).

const CALADO: = 8.6
const MAX_VIAS: = 5
var principal: Node3D
var datos: Dictionary
var formas: Dictionary = { }      # "v3"/"r7" -> CollisionShape3D
var vidrios: Dictionary = { }     # índice -> {nodo, golpes, roto}
var rompibles: Dictionary = { }   # índice -> {nodo, resto, tipo, roto}
var comp: Array = []
var mats: Dictionary = { }
var marcas: Array = []
var parts: Array = []
var chorros: Array = []
var tablones: = 0
var aire: = 14.0
var bajo_agua: = false
var ayuda: = ""
var _martillo: = 0.0
var _golpes: = 0
var _e_antes: = false
var _env_t: = 0.0
var _ahogo_t: = 0.0
var _escora: = 0.0
var _asiento: = 0.0
var _mar: MeshInstance3D
var _sig_via: = 0
var _lim_marcas: = 220
var _ultimo_atacante: = -1
var _eco: AudioEffectReverb
var _eco_i: = -1
var _eco_t: = 0.0
var _eco_meta: = 0.0
var _luz: OmniLight3D           # luz de relleno que acompaña al jugador en espacios cerrados
var _luz_meta: = 0.0
var armas_suelo: Array = []     # {id, tipo, mun, nodo, t}
var _sig_suelo: = 0
var puertas: Array = []         # {piv, hoja, forma, eje, c, ang, meta, vida, rota, madera}
var _puertas_t: = 0.0
var _golpes_pared: Array = []   # puntos recientes de impacto para abollar o agujerear
var fuegos: Array = []          # {p, t, atacante, luz, son, id}
var _sig_fuego: = 0
var _lim_parts: = 300
var _factor_parts: = 1.0
var _explos: Array = []
var _tiros_cabeza: Array = []
var _chorros_sangre: Array = []
var _trozos: Array = []
const DESMEMBRAR: = preload("res://scripts/desmembrar.gd")

func _sonidos() -> void:
	for n in ["vidrio_1", "vidrio_2", "vidrio_3", "grieta", "chorro", "casco", "madera", "martillo", "bomba", "latido", "paso_metal_1", "paso_metal_2", "paso_metal_3", "paso_metal_4", "paso_agua_1", "paso_agua_2", "paso_agua_3", "fuego"]:
		var st: = AudioStreamWAV.load_from_file("res://assets/sonidos_extra/%s.wav" % n)
		if st == null: continue
		if n == "chorro" or n == "bomba" or n == "fuego":
			st.loop_mode = AudioStreamWAV.LOOP_FORWARD
			st.loop_begin = 0
			st.loop_end = int(st.get_length() * st.mix_rate)
		Sonido.cache[n] = st
	Sonido.variantes.erase("vidrio"); Sonido.variantes.erase("paso_metal"); Sonido.variantes.erase("paso_agua")
	# eco para espacios cerrados (máquinas, bodegas, interiores): segundo efecto del bus Mundo
	var bus: = AudioServer.get_bus_index("Mundo")
	if bus >= 0 and AudioServer.get_bus_effect_count(bus) < 2:
		_eco = AudioEffectReverb.new()
		_eco.room_size = 0.55; _eco.damping = 0.35; _eco.wet = 0.0; _eco.dry = 1.0; _eco.spread = 0.8
		AudioServer.add_bus_effect(bus, _eco)
		_eco_i = AudioServer.get_bus_effect_count(bus) - 1
	elif bus >= 0:
		for i in AudioServer.get_bus_effect_count(bus):
			if AudioServer.get_bus_effect(bus, i) is AudioEffectReverb: _eco = AudioServer.get_bus_effect(bus, i); _eco_i = i

func _ready() -> void:
	name = "Dano"
	var cal: String = str(Juego.calidad) if "calidad" in Juego else "alta"
	if cal == "baja": _lim_marcas = 80; _lim_parts = 110; _factor_parts = 0.45
	elif cal == "media": _lim_marcas = 150; _lim_parts = 200; _factor_parts = 0.7
	_materiales()
	_sonidos()
	for c in datos.get("compartimentos", []):
		var mn: = Vector3(c["mn"][0], c["mn"][1], c["mn"][2])
		var mx: = Vector3(c["mx"][0], c["mx"][1], c["mx"][2])
		var agua: = MeshInstance3D.new()
		var pm: = PlaneMesh.new()
		pm.size = Vector2(mx.x - mn.x, mx.z - mn.z)
		agua.mesh = pm
		agua.material_override = mats["agua"]
		agua.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		agua.visible = false
		add_child(agua)
		agua.global_position = Vector3((mn.x + mx.x) * 0.5, mn.y, (mn.z + mx.z) * 0.5)
		var bomba: = Vector3(c["bomba"][0], c["bomba"][1], c["bomba"][2])
		var tabla: = Vector3(c["tablones"][0], c["tablones"][1], c["tablones"][2])
		_puesto(bomba, Color(0.25, 0.55, 0.85), "BOMBA DE ACHIQUE")
		_puesto(tabla, Color(0.62, 0.43, 0.22), "TABLONES")
		var motor: = Node3D.new()
		add_child(motor)
		motor.global_position = bomba
		var son_b: AudioStreamPlayer3D = Sonido.bucle("bomba", motor, -10.0)
		if son_b: son_b.stop()
		comp.append({ "n": c["n"], "mn": mn, "mx": mx, "bomba": bomba, "tablones": tabla, "nivel": 0.0, "vias": [], "achique": false, "agua": agua, "son_bomba": son_b })
	for n in principal.find_children("*", "MeshInstance3D", true, false):
		var mi: = n as MeshInstance3D
		if mi.mesh is PlaneMesh and (mi.mesh as PlaneMesh).size.x > 1000.0: _mar = mi
		var nom: String = mi.name
		if nom.begins_with("Vidrio_"): vidrios[int(nom.substr(7))] = { "nodo": mi, "golpes": 0, "roto": false }
		elif nom.begins_with("Rompible_"):
			var k: = int(nom.substr(9))
			var info: Dictionary = datos.get("rompibles", [])[k] if k < datos.get("rompibles", []).size() else { "tipo": "madera", "vida": 60 }
			rompibles[k] = { "nodo": mi, "resto": float(info.get("vida", 60)), "vida": float(info.get("vida", 60)), "tipo": info.get("tipo", "madera"), "roto": false }
	_crear_puertas()
	Juego.fijar_ventajas()
	anunciar_ventajas.call_deferred()
	var pt: Node = principal.get("partida")
	if pt and pt.has_signal("baja"): pt.baja.connect(_al_baja)
	# quien entra a una partida empezada le pide al anfitrión cómo está el buque
	if multiplayer.has_multiplayer_peer() and not multiplayer.is_server():
		if 1 in multiplayer.get_peers(): get_tree().create_timer(0.5).timeout.connect(func(): _pedir_estado.rpc_id(1))
		else: multiplayer.peer_connected.connect(func(id: int): if id == 1: get_tree().create_timer(0.5).timeout.connect(func(): _pedir_estado.rpc_id(1)), CONNECT_ONE_SHOT)

func _puesto(p: Vector3, col: Color, texto: String) -> void:
	var m: = MeshInstance3D.new()
	var b: = BoxMesh.new()
	b.size = Vector3(0.6, 0.9, 0.6)
	m.mesh = b
	var mt: = StandardMaterial3D.new()
	mt.albedo_color = col
	mt.emission_enabled = true
	mt.emission = col * 0.4
	m.material_override = mt
	add_child(m)
	m.global_position = p + Vector3(0, 0.45, 0)
	var l: = Label3D.new()
	l.text = texto
	l.font_size = 30
	l.pixel_size = 0.004
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	l.modulate = Color(1, 1, 1, 0.9)
	l.outline_size = 8
	l.position = Vector3(0, 0.85, 0)
	m.add_child(l)

func _tex(n: int, dibujar: Callable) -> ImageTexture:
	var img: = Image.create(n, n, false, Image.FORMAT_RGBA8)
	img.fill(Color(0, 0, 0, 0))
	dibujar.call(img, n)
	return ImageTexture.create_from_image(img)

func _mat_calca(t: ImageTexture) -> StandardMaterial3D:
	var m: = StandardMaterial3D.new()
	m.albedo_texture = t
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.no_depth_test = false
	m.render_priority = 1
	return m

func _materiales() -> void:
	mats["chapa"] = _mat_calca(_tex(32, func(img: Image, n: int):
		for y in n:
			for x in n:
				var r: = Vector2(x - n * 0.5, y - n * 0.5).length() / (n * 0.5)
				if r < 0.28: img.set_pixel(x, y, Color(0.03, 0.03, 0.03, 1))
				elif r < 0.5: img.set_pixel(x, y, Color(0.7, 0.71, 0.7, 0.95 * (1.0 - (r - 0.28) / 0.3)))
				elif r < 0.95 and randf() < 0.12: img.set_pixel(x, y, Color(0.85, 0.82, 0.75, 0.6))))
	mats["abolladura"] = _mat_calca(_tex(32, func(img: Image, n: int):
		for y in n:
			for x in n:
				var r: = Vector2(x - n * 0.45, y - n * 0.45).length() / (n * 0.5)
				if r < 1.0: img.set_pixel(x, y, Color(0, 0, 0, 0.5 * (1.0 - r)) if r < 0.7 else Color(1, 1, 1, 0.18 * (1.0 - r) / 0.3))
				if r < 0.12: img.set_pixel(x, y, Color(0.05, 0.05, 0.05, 0.9))))
	mats["astilla"] = _mat_calca(_tex(32, func(img: Image, n: int):
		for k in 10:
			var a: = randf() * TAU
			var l: = randf_range(0.3, 0.95) * n * 0.5
			for s in int(l):
				var p: = Vector2(n * 0.5, n * 0.5) + Vector2(cos(a), sin(a)) * s
				img.set_pixel(clampi(int(p.x), 0, n - 1), clampi(int(p.y), 0, n - 1), Color(0.9, 0.78, 0.58, 0.95))
		for y in n:
			for x in n:
				if Vector2(x - n * 0.5, y - n * 0.5).length() < n * 0.12: img.set_pixel(x, y, Color(0.16, 0.1, 0.05, 1))))
	mats["sangre"] = _mat_calca(_tex(64, func(img: Image, n: int):
		var gotas: = [[Vector2(n * 0.5, n * 0.5), n * 0.18]]
		for k in 16:
			var a: = randf() * TAU
			gotas.append([Vector2(n * 0.5, n * 0.5) + Vector2(cos(a), sin(a)) * randf_range(0.2, 0.46) * n, randf_range(1.5, 5.0)])
		for y in n:
			for x in n:
				for g in gotas:
					if Vector2(x, y).distance_to(g[0]) < g[1]: img.set_pixel(x, y, Color(0.42, 0.03, 0.02, 0.92)); break))
	mats["grieta"] = _mat_calca(_tex(128, func(img: Image, n: int):
		for k in 12:
			var p: = Vector2(n * 0.5, n * 0.5)
			var a: = k / 12.0 * TAU + randf_range(-0.2, 0.2)
			for s in 4:
				var q: = p + Vector2(cos(a + randf_range(-0.4, 0.4)), sin(a + randf_range(-0.4, 0.4))) * n * 0.12
				for t in 20:
					var r: = p.lerp(q, t / 20.0)
					img.set_pixel(clampi(int(r.x), 0, n - 1), clampi(int(r.y), 0, n - 1), Color(1, 1, 1, 0.9))
				p = q))
	mats["hollin"] = _mat_calca(_tex(64, func(img: Image, n: int):
		for y in n:
			for x in n:
				var r: = Vector2(x - n * 0.5, y - n * 0.5).length() / (n * 0.5)
				if r < 1.0: img.set_pixel(x, y, Color(0.02, 0.02, 0.02, 0.75 * (1.0 - r) * randf_range(0.7, 1.0)))))
	var a: = StandardMaterial3D.new()
	a.albedo_color = Color(0.07, 0.25, 0.31, 0.72)
	a.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	a.emission_enabled = true
	a.emission = Color(0.03, 0.12, 0.16)
	a.cull_mode = BaseMaterial3D.CULL_DISABLED
	a.roughness = 0.1
	mats["agua"] = a
	var colores: = { "escombro": Color(0.45, 0.45, 0.42), "llama": Color(1.0, 0.55, 0.12), "humo": Color(0.12, 0.12, 0.12, 0.6), "chispa": Color(1, 0.8, 0.4), "astilla": Color(0.7, 0.5, 0.3), "vidrio": Color(0.75, 0.9, 1, 0.7), "sangre": Color(0.45, 0.03, 0.03), "polvo": Color(0.75, 0.68, 0.55), "gota": Color(0.7, 0.88, 0.95, 0.7) }
	for k in colores:
		var m: = StandardMaterial3D.new()
		var cc: Color = colores[k]
		m.albedo_color = cc
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		if cc.a < 1.0: m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		mats["p_" + k] = m
	mats["cubo"] = BoxMesh.new()
	(mats["cubo"] as BoxMesh).size = Vector3.ONE
	mats["plano"] = QuadMesh.new()
	(mats["plano"] as QuadMesh).size = Vector2.ONE

# ---------- marcas y partículas ----------
func calca(tipo: String, p: Vector3, n: Vector3, tam: float, dura: = 0.0) -> MeshInstance3D:
	var m: = MeshInstance3D.new()
	m.mesh = mats["plano"]
	m.material_override = mats[tipo]
	m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(m)
	m.global_position = p + n * 0.006
	var arriba: = Vector3.UP if absf(n.y) < 0.95 else Vector3.FORWARD
	m.look_at(p + n, arriba)
	m.rotate_object_local(Vector3.FORWARD, randf() * TAU)
	m.scale = Vector3.ONE * tam * randf_range(0.85, 1.15)
	marcas.append({ "n": m, "t": dura })
	if marcas.size() > _lim_marcas:
		var v: Dictionary = marcas.pop_front()
		if is_instance_valid(v["n"]): v["n"].queue_free()
	return m

func _parts(tipo: String, p: Vector3, n: Vector3, cuantas: int, vel: float, tam: = 0.025, vida: = 0.5) -> void:
	cuantas = maxi(1, int(round(cuantas * _factor_parts)))
	for i in cuantas:
		var m: = MeshInstance3D.new()
		m.mesh = mats["cubo"]
		m.material_override = mats["p_" + tipo]
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(m)
		m.global_position = p + n * 0.03
		var s: = tam * randf_range(0.6, 1.4)
		m.scale = Vector3(s, s * randf_range(0.5, 1.5), s)
		var v: = n * vel + Vector3(randf_range(-1, 1), randf_range(0, 1.2), randf_range(-1, 1)) * vel * 0.6
		parts.append({ "n": m, "v": v, "t": vida * randf_range(0.6, 1.3), "g": {"chispa": 6.0, "llama": -2.5, "humo": -1.2}.get(tipo, 9.8) })
	while parts.size() > _lim_parts:
		var q: Dictionary = parts.pop_front()
		if is_instance_valid(q["n"]): q["n"].queue_free()

func marca_visual(p: Vector3, n: Vector3, k: String) -> void:
	match k:
		"contenedor":
			calca("abolladura", p, n, 0.22); _parts("chispa", p, n, 4, 3.0)
		"madera", "mueble":
			calca("astilla", p, n, 0.13); _parts("astilla", p, n, 7, 2.5)
		"saco":
			_parts("polvo", p, n, 9, 1.5)
		"vidrio":
			pass
		"puerta_madera":
			calca("astilla", p, n, 0.14); _parts("astilla", p, n, 8, 2.8)
		"":
			# tabique interior: agujero con revoque que salta
			calca("chapa", p, n, 0.1); _parts("polvo", p, n, 6, 1.6, 0.05, 0.9); _parts("escombro", p, n, 4, 2.5, 0.04, 1.2)
		_:
			calca("chapa", p, n, 0.11); _parts("chispa", p, n, 7, 4.5); _parts("escombro", p, n, 3, 2.0, 0.03, 1.0)

# ---------- impactos (disparos del jugador local) ----------
func _forma_de(hit: Dictionary) -> CollisionShape3D:
	var col: Object = hit.get("collider")
	if not (col is CollisionObject3D): return null
	var co: = col as CollisionObject3D
	var dueno: = co.shape_find_owner(int(hit.get("shape", 0)))
	if dueno < 0: return null
	return co.shape_owner_get_owner(dueno) as CollisionShape3D

func impacto(hit: Dictionary, dano: float, dir: Vector3, con_marca: = true) -> void:
	var p: Vector3 = hit.position
	var n: Vector3 = hit.normal
	var f: = _forma_de(hit)
	var k: String = f.get_meta("k", "") if f else ""
	if con_marca: marca_visual(p, n, k)
	if f and f.has_meta("v"): _golpe_vidrio(int(f.get_meta("v")), p, n, true)
	elif f and f.has_meta("r"): _golpe_rompible(int(f.get_meta("r")), dano, true)
	elif f and f.has_meta("puerta"): golpe_puerta(int(f.get_meta("puerta")), dano, true)
	elif f:
		if con_marca: _acumular(p, n, k)
		_gastar_pared(f, p, n, dano)
	if k == "casco" and p.y < CALADO - 0.15:
		var ic: = comp_en(p + n * 0.5)
		if ic >= 0: _nueva_via(ic, p, n, true)

func _golpe_vidrio(i: int, p: Vector3, n: Vector3, avisar: bool) -> void:
	if not vidrios.has(i) or vidrios[i]["roto"]: return
	vidrios[i]["golpes"] += 1
	if vidrios[i]["golpes"] == 1:
		calca("grieta", p, n, 0.9)
		Sonido.reproducir("grieta", p, -6.0)
		if avisar: _difundir({ "e": "vg", "i": i, "p": p, "n": n })
	else:
		romper_vidrio(i, avisar)

func romper_vidrio(i: int, avisar: bool) -> void:
	if not vidrios.has(i) or vidrios[i]["roto"]: return
	vidrios[i]["roto"] = true
	var nodo: MeshInstance3D = vidrios[i]["nodo"]
	var c: = nodo.global_transform * nodo.get_aabb().get_center()
	nodo.visible = false
	var f: CollisionShape3D = formas.get("v%d" % i)
	if f: f.set_deferred("disabled", true)
	for k in range(marcas.size() - 1, -1, -1):
		var m: MeshInstance3D = marcas[k]["n"]
		if is_instance_valid(m) and m.global_position.distance_to(c) < 1.0 and m.material_override == mats["grieta"]:
			m.queue_free(); marcas.remove_at(k)
	_parts("vidrio", c, Vector3.UP * 0.3, 26, 2.2, 0.05, 1.1)
	Sonido.reproducir("vidrio", c, 0.0)
	if avisar: _difundir({ "e": "vr", "i": i })

func _golpe_rompible(i: int, dano: float, avisar: bool) -> void:
	if not rompibles.has(i) or rompibles[i]["roto"]: return
	rompibles[i]["resto"] -= dano
	if rompibles[i]["resto"] <= 0.0: romper_rompible(i, avisar)

func romper_rompible(i: int, avisar: bool) -> void:
	if not rompibles.has(i) or rompibles[i]["roto"]: return
	rompibles[i]["roto"] = true
	var nodo: MeshInstance3D = rompibles[i]["nodo"]
	var c: = nodo.global_transform * nodo.get_aabb().get_center()
	nodo.visible = false
	var f: CollisionShape3D = formas.get("r%d" % i)
	if f: f.set_deferred("disabled", true)
	if rompibles[i]["tipo"] == "tambor":
		_parts("chispa", c, Vector3.UP, 20, 6.0)
		if avisar or _autoridad():
			var pt_t: Partida = principal.get("partida")
			Granada.efecto(get_tree().current_scene, c, "tambor")
			explosion(c, 6.0, 110.0, _autoridad(), _ultimo_atacante)
			if pt_t and _autoridad(): pt_t.explosion(c, _ultimo_atacante if _ultimo_atacante >= 0 else 0, 6.0, 110.0)
			if _autoridad():
				_sig_fuego += 1
				var idt: = "t%d" % _sig_fuego
				encender(c - Vector3(0, 0.4, 0), 30.0, _ultimo_atacante, idt)
				_difundir({ "e": "fuego", "p": c - Vector3(0, 0.4, 0), "t": 30.0, "id": idt })
		if avisar: _difundir({ "e": "rr", "i": i })
		return
	var saco: bool = rompibles[i]["tipo"] == "saco"
	_parts("polvo" if saco else "astilla", c, Vector3.UP * 0.5, 30, 3.0, 0.08 if saco else 0.07, 1.4)
	if saco: Sonido.reproducir("impacto_chapa", c, -6.0, 0.45)
	else: Sonido.reproducir("madera", c, -1.0)
	if avisar: _difundir({ "e": "rr", "i": i })

# ---------- explosiones (granadas, semtex y cohetes) ----------
func _se_ve(desde: Vector3, hasta: Vector3, forma: CollisionShape3D) -> bool:
	var q: = PhysicsRayQueryParameters3D.create(desde, hasta, 1)
	var h: = get_world_3d().direct_space_state.intersect_ray(q)
	if h.is_empty(): return true
	if forma and _forma_de(h) == forma: return true
	return (h.position as Vector3).distance_to(hasta) < 0.45

func explosion(pos: Vector3, radio: float, dano: float, autoritativa: bool, atacante: = -1, rompe: = 2.6) -> void:
	var espacio: = get_world_3d().direct_space_state
	_explos.append({ "p": pos, "r": radio, "t": Time.get_ticks_msec() })
	if _explos.size() > 8: _explos.pop_front()
	# hollín en lo que tenga más cerca (piso, mamparo o techo) y una corona de esquirlas en el resto
	var cerca: Array = []
	for d in [Vector3.DOWN, Vector3.UP, Vector3.LEFT, Vector3.RIGHT, Vector3.FORWARD, Vector3.BACK]:
		var h: = espacio.intersect_ray(PhysicsRayQueryParameters3D.create(pos, pos + d * 2.2, 1))
		if not h.is_empty(): cerca.append(h)
	cerca.sort_custom(func(a, b): return (a.position as Vector3).distance_to(pos) < (b.position as Vector3).distance_to(pos))
	for j in cerca.size():
		var h: Dictionary = cerca[j]
		var dist: = (h.position as Vector3).distance_to(pos)
		var tam: = clampf(radio * 0.42 - dist * 0.6, 0.6, 3.0)
		if j == 0 or dist < 1.0: calca("hollin", h.position, h.normal, tam)
		for k in 5:
			var r: = Vector3(randf_range(-1, 1), randf_range(-1, 1), randf_range(-1, 1)) * tam * 0.6
			var p2: Vector3 = h.position + r - h.normal * r.dot(h.normal)
			calca("chapa", p2, h.normal, 0.06)
	# cerca de la explosión: oídos tapados y pitido
	var yo: Node3D = principal.get("jugador")
	if yo and yo.get("vivo"):
		var dj: = yo.global_position.distance_to(pos)
		if dj < radio * 1.4:
			var k: = 1.0 - dj / (radio * 1.4)
			Sonido.ensordecer(0.5 + 2.5 * k)
			if k > 0.35: Sonido.oido("pitido", -22.0 + 12.0 * k, 1.0)
			if yo.has_method("sacudir"): yo.sacudir(clampf(k * 1.2, 0.0, 1.0))
	_parts("chispa", pos, Vector3.UP, 18, 7.0, 0.03, 0.6)
	_parts("polvo", pos, Vector3.UP, 14, 3.0, 0.12, 1.3)
	if not autoritativa: return
	_boquetes_por_explosion(pos, rompe)
	# vidrios: revientan dentro del radio si la onda les llega
	for i in vidrios.keys():
		if vidrios[i]["roto"]: continue
		var nodo: MeshInstance3D = vidrios[i]["nodo"]
		var c: = nodo.global_transform * nodo.get_aabb().get_center()
		if c.distance_to(pos) < radio * 1.1 and _se_ve(pos, c, formas.get("v%d" % i)): romper_vidrio(i, true)
	_ultimo_atacante = atacante
	for ip in puertas.size():
		var pu: Dictionary = puertas[ip]
		if pu["rota"]: continue
		var dp: = (pu["c"] as Vector3).distance_to(pos)
		if dp < radio and _se_ve(pos, pu["c"], pu["forma"]): golpe_puerta(ip, dano * 2.2 * (1.0 - dp / radio) + 20.0, true)
	# cajones, muebles y sacos: daño según la distancia
	for i in rompibles.keys():
		if rompibles[i]["roto"]: continue
		var nodo: MeshInstance3D = rompibles[i]["nodo"]
		var c: = nodo.global_transform * nodo.get_aabb().get_center()
		var d: = c.distance_to(pos)
		if d < radio and _se_ve(pos, c, formas.get("r%d" % i)):
			_golpe_rompible(i, dano * 1.6 * (1.0 - d / radio) + 15.0, true)
	# incendio: en máquinas casi siempre, en bodegas a veces
	var icf: = comp_en(pos)
	var prob: = 0.12
	if icf >= 0: prob = 0.7 if str(comp[icf]["n"]).contains("máquinas") else 0.3
	elif _hay_madera_cerca(pos, 3.5): prob = 0.6
	if true:
		if randf() < prob:
			var hp_: = espacio.intersect_ray(PhysicsRayQueryParameters3D.create(pos + Vector3.UP * 0.3, pos + Vector3.DOWN * 3.0, 1))
			if not hp_.is_empty():
				_sig_fuego += 1
				var idf: = "%d-%d" % [multiplayer.get_unique_id() if multiplayer.has_multiplayer_peer() else 1, _sig_fuego]
				encender(hp_.position, 25.0, atacante, idf)
				_difundir({ "e": "fuego", "p": hp_.position, "t": 25.0, "id": idf })
	# casco: bajo la flotación, una explosión pegada al forro abre una vía grande
	if pos.y < CALADO + 0.5:
		var mejor: Dictionary = { }
		for k in 16:
			var a: = TAU * k / 16.0
			for inc in [0.0, -0.45]:
				var d: = Vector3(cos(a), inc, sin(a)).normalized()
				var h: = espacio.intersect_ray(PhysicsRayQueryParameters3D.create(pos, pos + d * 2.0, 1))
				if h.is_empty() or (h.position as Vector3).y > CALADO - 0.15: continue
				var f: = _forma_de(h)
				if f == null or f.get_meta("k", "") != "casco": continue
				if mejor.is_empty() or (h.position as Vector3).distance_to(pos) < (mejor.position as Vector3).distance_to(pos): mejor = h
		if not mejor.is_empty():
			var ic: = comp_en(mejor.position + (mejor.normal as Vector3) * 0.5)
			if ic >= 0:
				var veces: = 2 if (mejor.position as Vector3).distance_to(pos) > 1.0 else 3
				for k in veces: _nueva_via(ic, mejor.position, mejor.normal, true)
				calca("hollin", mejor.position, mejor.normal, 1.6)

# ---------- pasos según el piso y eco en espacios cerrados ----------
func paso(p: Vector3, vol: float, tono: float) -> String:
	var sup: = superficie(p)
	if not is_nan(sup) and sup > p.y + 0.05:
		Sonido.reproducir("paso_agua", p, vol + 2.0, tono); return "agua"
	var h: = get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(p + Vector3.UP * 0.3, p + Vector3.DOWN * 0.6, 1))
	var k: = ""
	if h:
		var f: = _forma_de(h)
		if f: k = f.get_meta("k", "")
	var metal: bool = k in ["contenedor", "casco", "maquina", "tapa"] or comp_en(p) >= 0 or (not h.is_empty() and h.collider and str(h.collider.name) == "ColisionesBuque" and _escalera(p))
	if metal:
		Sonido.reproducir("paso_metal", p, vol - 1.0, tono * randf_range(0.95, 1.05)); return "metal"
	Sonido.reproducir("paso", p, vol, tono)
	return "cubierta"

func _escalera(p: Vector3) -> bool:
	# entre cubiertas (ni piso de cubierta ni de puente): escaleras y rampas de chapa
	for y in [1.33, 6.70, 11.83, 14.93, 18.03, 21.13, 24.23, 27.33, 14.73]:
		if absf(p.y - y) < 0.12: return false
	return true

func _actualizar_eco(dt: float) -> void:
	if _eco == null: return
	_eco_t -= dt
	if _eco_t <= 0.0:
		_eco_t = 0.5
		var yo: Node3D = principal.get("jugador")
		_eco_meta = 0.0
		_luz_meta = 0.0
		if yo:
			var p: = yo.global_position + Vector3.UP * 1.5
			var esp: = get_world_3d().direct_space_state
			var techo: = esp.intersect_ray(PhysicsRayQueryParameters3D.create(p, p + Vector3.UP * 12.0, 1))
			if not techo.is_empty():
				var paredes: = 0
				var lejos: = 0.0
				for d in [Vector3.LEFT, Vector3.RIGHT, Vector3.FORWARD, Vector3.BACK]:
					var hh: = esp.intersect_ray(PhysicsRayQueryParameters3D.create(p, p + d * 25.0, 1))
					if not hh.is_empty():
						paredes += 1
						lejos = maxf(lejos, (hh.position as Vector3).distance_to(p))
				if paredes >= 3 or (paredes >= 2 and comp_en(yo.global_position) >= 0):
					var grande: = comp_en(yo.global_position) >= 0 or lejos > 9.0
					_eco_meta = 0.32 if grande else 0.14
					_eco.room_size = 0.8 if grande else 0.35
					var en_bodega: = comp_en(yo.global_position) >= 0
					_luz_meta = 2.2 if en_bodega else 0.7
					if _luz: _luz.omni_range = 18.0 if en_bodega else 9.0
	_eco.wet = move_toward(_eco.wet, _eco_meta, dt * 0.6)
	var yo2: Node3D = principal.get("jugador")
	if yo2 and yo2.get("camara"):
		if _luz == null or not is_instance_valid(_luz):
			_luz = OmniLight3D.new()
			_luz.light_color = Color(1.0, 0.95, 0.85)
			_luz.omni_range = 11.0
			_luz.omni_attenuation = 0.7
			_luz.shadow_enabled = false
			_luz.light_specular = 0.2
			_luz.light_energy = 0.0
			(yo2.get("camara") as Node3D).add_child(_luz)
			_luz.position = Vector3(0, 0.3, 0.2)
		_luz.light_energy = move_toward(_luz.light_energy, _luz_meta, dt * 1.5)
		_luz.visible = _luz.light_energy > 0.02
	AudioServer.set_bus_effect_enabled(AudioServer.get_bus_index("Mundo"), _eco_i, _eco.wet > 0.01)

# ---------- reaparición segura: no aparecer a la vista de un enemigo cercano ----------
func _valor_aparicion(pt: Partida, c: int, q: Vector3) -> float:
	var esp: = get_world_3d().direct_space_state
	var dmin: = 1e9
	var castigo: = 0.0
	var ojo: = q + Vector3(0, 1.5, 0)
	for k in pt.enemigos_de(c):
		if not pt.p[k]["vivo"]: continue
		var e: Vector3 = pt.pecho_de(k)
		var d: = e.distance_to(ojo)
		dmin = minf(dmin, d)
		if d < 45.0 and esp.intersect_ray(PhysicsRayQueryParameters3D.create(ojo, e, 1)).is_empty():
			castigo += 200.0 - d * 2.0
	if comp_en(q) >= 0 and comp[comp_en(q)]["nivel"] > 1.0: castigo += 300.0
	return minf(dmin, 60.0) - castigo

func punto_seguro(c: int, pos: Vector3) -> Vector3:
	var pt: Partida = principal.get("partida")
	if pt == null or not pt.p.has(c): return pos
	var mejor: = pos
	var mejor_v: = _valor_aparicion(pt, c, pos)
	if mejor_v >= 25.0:
		if OS.get_cmdline_user_args().has("--depurar"): print("[aparicion] %s: valor %.0f ok" % [pt.p[c]["nombre"], mejor_v])
		return pos
	for i in 8:
		var q: Vector3 = pt.punto_aparicion(c) + Vector3(0, 0.1, 0)
		var v: = _valor_aparicion(pt, c, q)
		if v > mejor_v: mejor_v = v; mejor = q
		if mejor_v >= 25.0: break
	if OS.get_cmdline_user_args().has("--depurar"): print("[aparicion] %s: valor %.0f -> %.0f" % [pt.p[c]["nombre"], _valor_aparicion(pt, c, pos), mejor_v])
	return mejor

# ---------- incendios ----------
func encender(p: Vector3, dura: float, atacante: int, id: String) -> void:
	for f in fuegos:
		if f["id"] == id or (f["p"] as Vector3).distance_to(p) < 1.2:
			f["t"] = maxf(float(f["t"]), dura); return
	var raiz: = Node3D.new()
	add_child(raiz)
	raiz.global_position = p
	var luz: = OmniLight3D.new()
	luz.light_color = Color(1.0, 0.55, 0.2)
	luz.omni_range = 7.0
	luz.light_energy = 2.0
	luz.shadow_enabled = false
	raiz.add_child(luz)
	luz.position = Vector3(0, 0.8, 0)
	var lenguas: Array = []
	var mf: = StandardMaterial3D.new()
	mf.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mf.albedo_color = Color(1.0, 0.5, 0.1, 0.85)
	mf.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mf.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	for k in 5:
		var cono: = MeshInstance3D.new()
		var cm: = CylinderMesh.new()
		cm.top_radius = 0.0; cm.bottom_radius = 0.28; cm.height = 1.0; cm.radial_segments = 6; cm.rings = 1
		cono.mesh = cm
		cono.material_override = mf
		cono.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		raiz.add_child(cono)
		cono.position = Vector3(randf_range(-0.5, 0.5), 0.5, randf_range(-0.5, 0.5))
		lenguas.append(cono)
	var son: AudioStreamPlayer3D = Sonido.bucle("fuego", raiz, -4.0)
	calca("hollin", p, Vector3.UP, 2.2)
	fuegos.append({ "p": p, "t": dura, "atacante": atacante, "raiz": raiz, "luz": luz, "id": id, "tick": 0.0, "lenguas": lenguas })
	_aviso("Incendio a bordo")

func _fuegos(dt: float) -> void:
	var pt: Partida = principal.get("partida")
	for i in range(fuegos.size() - 1, -1, -1):
		var f: Dictionary = fuegos[i]
		f["t"] -= dt
		var p: Vector3 = f["p"]
		var sup: = superficie(p)
		var ahogado: = not is_nan(sup) and sup > p.y + 0.3
		if f["t"] <= 0.0 or ahogado:
			if ahogado: _parts("polvo", p + Vector3.UP * 0.3, Vector3.UP, 20, 2.0, 0.14, 1.6)
			if is_instance_valid(f["raiz"]): f["raiz"].queue_free()
			fuegos.remove_at(i)
			continue
		var fuerza: = clampf(float(f["t"]) / 6.0, 0.25, 1.0)
		(f["luz"] as OmniLight3D).light_energy = (1.6 + randf() * 1.0) * fuerza
		var tt: = Time.get_ticks_msec() / 1000.0
		for k in f["lenguas"].size():
			var cono: MeshInstance3D = f["lenguas"][k]
			var alto: = (0.7 + 0.5 * sin(tt * (7.0 + k) + k * 1.7) + randf() * 0.25) * fuerza
			cono.scale = Vector3(0.8 + 0.3 * sin(tt * 5.0 + k), alto * 1.6, 0.8 + 0.3 * cos(tt * 6.0 + k))
			cono.position.y = alto * 0.8
		if randf() < dt * 40.0 * fuerza:
			var q: = p + Vector3(randf_range(-0.7, 0.7), 0.05, randf_range(-0.7, 0.7))
			_parts("llama", q, Vector3.UP, 2, 1.8, 0.16, 0.6)
		if randf() < dt * 10.0 * fuerza:
			_parts("humo", p + Vector3(randf_range(-0.5, 0.5), 1.2, randf_range(-0.5, 0.5)), Vector3.UP, 1, 0.9, 0.35, 2.4)
		# se propaga: quema muebles y puertas de madera cercanos y, a veces, salta a ellos
		if _autoridad():
			f["prop"] = float(f.get("prop", 3.0)) - dt
			if f["prop"] <= 0.0:
				f["prop"] = 3.0
				for ir in rompibles:
					var ro: Dictionary = rompibles[ir]
					if ro["roto"] or not (ro["tipo"] in ["madera", "tambor"]): continue
					var nodo_r: MeshInstance3D = ro["nodo"]
					var cr: = nodo_r.global_transform * nodo_r.get_aabb().get_center()
					if cr.distance_to(p) < 2.6:
						_golpe_rompible(ir, 30.0, true)
						if ro["roto"] and ro["tipo"] == "madera" and fuegos.size() < 14 and randf() < 0.5:
							_sig_fuego += 1
							var idp: = "p%d" % _sig_fuego
							var pf: = Vector3(cr.x, nodo_r.global_transform.origin.y + nodo_r.get_aabb().position.y, cr.z)
							encender(pf, 18.0, int(f["atacante"]), idp)
							_difundir({ "e": "fuego", "p": pf, "t": 18.0, "id": idp })
				for ip in puertas.size():
					var pu: Dictionary = puertas[ip]
					if not pu["rota"] and pu["madera"] and (pu["c"] as Vector3).distance_to(p) < 2.4: golpe_puerta(ip, 25.0, true)
		# quema a quien esté adentro (el anfitrión decide)
		if _autoridad() and pt:
			f["tick"] -= dt
			if f["tick"] <= 0.0:
				f["tick"] = 0.5
				for c in pt.p:
					if not pt.p[c]["vivo"]: continue
					var n: Node3D = pt.p[c]["nodo"]
					var d: = Vector2(n.global_position.x - p.x, n.global_position.z - p.z).length()
					if d < 1.6 and absf(n.global_position.y - p.y) < 1.5:
						var quien: int = f["atacante"]
						if quien == c or not pt.p.has(quien) or not pt.es_enemigo(quien, c): quien = -1
						if quien == -1:
							pt.p[c]["vida"] -= 5.0
							if n is Jugador: (n as Jugador).herido(5.0, p)
							if pt.p[c]["vida"] <= 0.0: pt._matar(c, -1, false)
						else:
							pt.danar(c, 5.0, quien, n.global_position, false)

func _hay_madera_cerca(p: Vector3, r: float) -> bool:
	for ir in rompibles:
		var ro: Dictionary = rompibles[ir]
		if ro["roto"] or ro["tipo"] != "madera": continue
		var nodo_r: MeshInstance3D = ro["nodo"]
		if (nodo_r.global_transform * nodo_r.get_aabb().get_center()).distance_to(p) < r: return true
	return false

# ---------- daño acumulado en paredes: varios tiros en el mismo lugar abollan o abren un boquete ----------
func _acumular(p: Vector3, n: Vector3, k: String) -> void:
	var cerca: = 0
	for q in _golpes_pared:
		if (q as Vector3).distance_to(p) < 0.35: cerca += 1
	_golpes_pared.append(p)
	if _golpes_pared.size() > 240: _golpes_pared.pop_front()
	if cerca == 5:
		if k == "":
			calca("hollin", p, n, 0.55); calca("chapa", p, n, 0.32)
			_parts("escombro", p, n, 14, 3.0, 0.06, 1.4); _parts("polvo", p, n, 12, 1.5, 0.12, 1.4)
		elif k == "contenedor":
			calca("abolladura", p, n, 0.6)
		else:
			calca("abolladura", p, n, 0.45); calca("chapa", p, n, 0.22); _parts("chispa", p, n, 12, 5.0)

# ¿la bala sigue de largo? tabiques interiores finos, puertas de madera y muebles
func atraviesa(hit: Dictionary, grosor: = 0.15) -> bool:
	var f: = _forma_de(hit)
	if f == null: return false
	if f.has_meta("puerta"): return puertas[int(f.get_meta("puerta"))]["madera"]
	var k: String = f.get_meta("k", "")
	if f.has_meta("r"): return k == "madera"
	if not (k == "" or (k == "mamparo" and grosor > 0.2)) or not (f.shape is BoxShape3D): return false
	var t: = (f.shape as BoxShape3D).size
	return minf(t.x, minf(t.y, t.z)) <= grosor

# los tiros errados de los bots también rompen vidrios, muebles y puertas (sin marcas: esas las pone la partida)
func golpe_bot(hit: Dictionary, dano: float) -> void:
	if not _autoridad(): return
	var f: = _forma_de(hit)
	if f == null: return
	if f.has_meta("v"): _golpe_vidrio(int(f.get_meta("v")), hit.position, hit.normal, true)
	elif f.has_meta("r"): _golpe_rompible(int(f.get_meta("r")), dano, true)
	elif f.has_meta("puerta"): golpe_puerta(int(f.get_meta("puerta")), dano, true)
	else: _gastar_pared(f, hit.position, hit.normal, dano)

# ---------- virote explosivo de la ballesta ----------
var _virotes: Array = []
func clavar_virote(pos: Vector3, tr: Transform3D, dir: Vector3, n: Vector3, c: int, atacante: int, aut: bool) -> void:
	var v: = MeshInstance3D.new()
	var cm: = CylinderMesh.new(); cm.top_radius = 0.007; cm.bottom_radius = 0.007; cm.height = 0.5
	v.mesh = cm
	var mm: = StandardMaterial3D.new(); mm.albedo_color = Color(0.5, 0.35, 0.2)
	v.material_override = mm
	add_child(v)
	v.global_transform = tr
	v.global_position = pos - dir * 0.18
	v.rotate_object_local(Vector3.RIGHT, - PI / 2)
	var luz: = OmniLight3D.new(); luz.light_color = Color(1, 0.15, 0.05); luz.omni_range = 2.5; luz.light_energy = 0.0
	v.add_child(luz)
	var pt: Partida = principal.get("partida")
	var rel: = Vector3.ZERO
	if c != -1 and pt and pt.p.has(c): rel = v.global_position - (pt.p[c]["nodo"] as Node3D).global_position
	_virotes.append({ "n": v, "luz": luz, "t": 0.9, "bip": 0.0, "c": c, "rel": rel, "nor": n, "at": atacante, "aut": aut })

func _virotes_tick(dt: float) -> void:
	var pt: Partida = principal.get("partida")
	for i in range(_virotes.size() - 1, -1, -1):
		var q: Dictionary = _virotes[i]
		var v: Node3D = q["n"]
		q["t"] -= dt; q["bip"] -= dt
		if int(q["c"]) != -1 and pt and pt.p.has(q["c"]) and is_instance_valid(pt.p[q["c"]]["nodo"]) and pt.p[q["c"]]["vivo"]:
			v.global_position = (pt.p[q["c"]]["nodo"] as Node3D).global_position + (q["rel"] as Vector3)
		if q["bip"] <= 0.0:
			q["bip"] = maxf(0.09, float(q["t"]) * 0.3)
			Sonido.reproducir("bip", v.global_position, -6.0, 1.5)
		(q["luz"] as OmniLight3D).light_energy = 3.0 if fmod(float(q["bip"]), 0.16) > 0.08 else 0.3
		if q["t"] > 0.0: continue
		var p: Vector3 = v.global_position + (q["nor"] as Vector3) * 0.25
		_virotes.remove_at(i)
		v.queue_free()
		Granada.efecto(get_tree().current_scene, p, "virote")
		explosion(p, 4.5, 150.0, q["aut"], q["at"], 2.0)
		if q["aut"] and pt: pt.explosion(p, q["at"], 4.5, 170.0)

# ---------- ventajas: el anfitrión tiene que saber cuáles lleva cada uno ----------
func anunciar_ventajas() -> void:
	var pt: Partida = principal.get("partida")
	if pt and pt.p.has(pt.jugador.cid):
		pt.p[pt.jugador.cid]["ventajas"] = Juego.ventajas.duplicate()
		_difundir({ "e": "vent", "n": pt.p[pt.jugador.cid]["nombre"], "v": Juego.ventajas })

func pedir_cura(cuanto: float) -> void:
	var pt: Partida = principal.get("partida")
	if pt == null or not pt.p.has(pt.jugador.cid): return
	if _autoridad(): _curar(pt.p[pt.jugador.cid]["nombre"], cuanto)
	else: _difundir({ "e": "cura", "n": pt.p[pt.jugador.cid]["nombre"], "x": cuanto })

func _curar(nombre_j: String, cuanto: float) -> void:
	var pt: Partida = principal.get("partida")
	if pt == null or not _autoridad(): return
	for c in pt.p:
		if pt.p[c]["nombre"] == nombre_j and pt.p[c]["vivo"]: pt.p[c]["vida"] = minf(float(pt.p[c]["vida"]) + minf(cuanto, 35.0), float(pt.p[c].get("vida_max", 100.0)))

# ---------- boquetes: la pared se abre de verdad (se ve, pasan las balas y, si es grande, se pasa caminando) ----------
const MAX_BOQUETES: = 40
var boquetes: Array = []        # {c: centro, s: medios, x: la pared mira a lo largo de X}
var _gasto: Array = []          # {p, x, d} daño de bala acumulado por zona
var _mat_roto: ShaderMaterial

func _eje_pared(f: CollisionShape3D) -> int:
	# 1 = pared fina en X, 0 = fina en Z, -1 = no se puede abrir (casco, tanques, contenedores, brazolas...)
	if f == null or not (f.shape is BoxShape3D) or f.has_meta("r") or f.has_meta("v") or f.has_meta("puerta"): return -1
	if not (f.get_meta("k", "") in ["", "mamparo"]): return -1
	var t: = (f.shape as BoxShape3D).size
	if t.x <= 0.31 and t.x < t.z: return 1
	if t.z <= 0.31: return 0
	return -1

func _piso_en(p: Vector3) -> float:
	var h: = get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(p, p + Vector3.DOWN * 3.5, 1))
	return (h.position as Vector3).y if not h.is_empty() else p.y - 1.0

func _gastar_pared(f: CollisionShape3D, p: Vector3, n: Vector3, dano: float) -> void:
	var eje: = _eje_pared(f)
	if eje < 0: return
	var aguanta: = 150.0 if f.get_meta("k", "") == "" else 420.0
	var z: Dictionary = {}
	for q in _gasto:
		if q["x"] == eje and (q["p"] as Vector3).distance_to(p) < 0.42: z = q; break
	if z.is_empty():
		z = { "p": p, "x": eje, "d": 0.0 }
		_gasto.append(z)
		if _gasto.size() > 60: _gasto.pop_front()
	z["d"] += minf(dano, 90.0)
	if z["d"] < aguanta: return
	_gasto.erase(z)
	var c: Vector3 = z["p"]
	# se alinea con otro boquete vecino, así varios juntos forman un paso
	for b in boquetes:
		var bc: Vector3 = b["c"]
		if b["x"] == eje and absf(bc.x - c.x if eje == 1 else bc.z - c.z) < 0.3 and absf(bc.z - c.z if eje == 1 else bc.x - c.x) < 0.4 and absf(bc.y - c.y) < 1.8:
			if eje == 1: c.z = bc.z
			else: c.x = bc.x
	var alto: = 0.36
	var piso: = _piso_en(c + n * 0.4)
	var y0: = c.y - alto
	if y0 - piso < 0.35: y0 = piso + 0.01
	var y1: = c.y + alto
	var fc: = f.global_position
	var g: = 0.22
	c = Vector3(fc.x, (y0 + y1) * 0.5, c.z) if eje == 1 else Vector3(c.x, (y0 + y1) * 0.5, fc.z)
	abrir_boquete(c, Vector3(g, (y1 - y0) * 0.5, 0.36) if eje == 1 else Vector3(0.36, (y1 - y0) * 0.5, g), eje, true)

func _boquetes_por_explosion(pos: Vector3, alcance: float) -> void:
	var sol: Node = principal.get_node_or_null("MapaSolido")
	if sol == null: return
	var cand: Array = []
	for cs in sol.get_children():
		var f: = cs as CollisionShape3D
		if f == null or f.disabled: continue
		var eje: = _eje_pared(f)
		if eje < 0: continue
		var h: = (f.shape as BoxShape3D).size * 0.5
		var q: = pos.clamp(f.global_position - h, f.global_position + h)
		var d: = q.distance_to(pos)
		if d > alcance or not _se_ve(pos, q, f): continue
		cand.append([d, f, q, eje])
	cand.sort_custom(func(a, b): return a[0] < b[0])
	var hechos: = 0
	for c in cand:
		if hechos >= 3: break
		var f: CollisionShape3D = c[1]
		if not is_instance_valid(f) or f.is_queued_for_deletion(): continue
		var q: Vector3 = c[2]
		var eje: int = c[3]
		if boquetes.any(func(b): return b["x"] == eje and (b["s"] as Vector3).y > 0.8 and (b["c"] as Vector3).distance_to(Vector3(q.x, (b["c"] as Vector3).y, q.z)) < 0.5 and absf((b["c"] as Vector3).y - q.y) < 1.4): continue
		var fuerza: float = 1.0 - float(c[0]) / alcance
		var ancho: = lerpf(0.42, 1.05, fuerza) * (0.8 if f.get_meta("k", "") == "mamparo" else 1.0)
		var piso: = _piso_en(pos + Vector3(0, 0.05, 0))
		var y0: = q.y - ancho
		var y1: = q.y + ancho
		if y0 - piso < 0.6: y0 = piso + 0.01; y1 = maxf(y1, piso + lerpf(1.3, 2.15, clampf(fuerza * 1.8, 0.0, 1.0)))
		var fc: = f.global_position
		var cen: = Vector3(fc.x, (y0 + y1) * 0.5, q.z) if eje == 1 else Vector3(q.x, (y0 + y1) * 0.5, fc.z)
		abrir_boquete(cen, Vector3(0.22, (y1 - y0) * 0.5, ancho) if eje == 1 else Vector3(ancho, (y1 - y0) * 0.5, 0.22), eje, true)
		hechos += 1

func abrir_boquete(c: Vector3, s: Vector3, eje: int, avisar: bool) -> void:
	if boquetes.size() >= MAX_BOQUETES: return
	var sol: Node = principal.get_node_or_null("MapaSolido")
	if sol == null: return
	var mn: = c - s
	var mx: = c + s
	for cs in sol.get_children():
		var f: = cs as CollisionShape3D
		if f == null or f.is_queued_for_deletion() or _eje_pared(f) != eje: continue
		var h: = (f.shape as BoxShape3D).size * 0.5
		var a: = f.position - h
		var b: = f.position + h
		if a.x >= mx.x or b.x <= mn.x or a.y >= mx.y or b.y <= mn.y or a.z >= mx.z or b.z <= mn.z: continue
		var k: String = f.get_meta("k", "")
		var i0: = 2 if eje == 1 else 0      # eje a lo largo de la pared
		var partes: Array = []
		if mn[i0] - a[i0] > 0.05: var q1: = b; q1[i0] = mn[i0]; partes.append([a, q1])
		if b[i0] - mx[i0] > 0.05: var q2: = a; q2[i0] = mx[i0]; partes.append([q2, b])
		var la: = a; la[i0] = maxf(a[i0], mn[i0])
		var lb: = b; lb[i0] = minf(b[i0], mx[i0])
		if mn.y - a.y > 0.05: partes.append([la, Vector3(lb.x, mn.y, lb.z)])
		if b.y - mx.y > 0.05: partes.append([Vector3(la.x, mx.y, la.z), lb])
		for q in partes:
			var n: = CollisionShape3D.new()
			var bx: = BoxShape3D.new(); bx.size = (q[1] as Vector3) - (q[0] as Vector3)
			n.shape = bx
			n.position = ((q[0] as Vector3) + (q[1] as Vector3)) * 0.5
			n.set_meta("k", k)
			sol.add_child(n)
		f.disabled = true
		f.queue_free()
	boquetes.append({ "c": c, "s": s, "x": eje })
	_pintar_boquetes()
	var nrm: = Vector3(1, 0, 0) if eje == 1 else Vector3(0, 0, 1)
	var area: = s.y * (s.z if eje == 1 else s.x)
	for lado in [-1.0, 1.0]:
		_parts("escombro", c, nrm * lado, int(10 + 16 * area), 3.5, 0.09, 1.6)
		_parts("polvo", c, nrm * lado, int(8 + 8 * area), 1.6, 0.16, 1.8)
	# planchas arrancadas
	for k in mini(5, 1 + int(area * 5.0)):
		var rb: = RigidBody3D.new()
		rb.collision_layer = 0; rb.collision_mask = 1; rb.mass = 6.0
		var t: = Vector3(randf_range(0.15, 0.4), randf_range(0.15, 0.45), 0.03)
		var csh: = CollisionShape3D.new(); var bs: = BoxShape3D.new(); bs.size = t; csh.shape = bs; rb.add_child(csh)
		var mi: = MeshInstance3D.new(); var bm: = BoxMesh.new(); bm.size = t; mi.mesh = bm
		mi.material_override = mats["p_escombro"]; rb.add_child(mi)
		add_child(rb)
		rb.global_position = c + Vector3(randf_range(-s.x, s.x) * 0.7, randf_range(-s.y, s.y) * 0.7, randf_range(-s.z, s.z) * 0.7)
		rb.linear_velocity = nrm * randf_range(-5.0, 5.0) + Vector3.UP * randf_range(1.0, 3.5)
		rb.angular_velocity = Vector3(randf_range(-8, 8), randf_range(-8, 8), randf_range(-8, 8))
		_trozos.append({ "n": rb, "t": 14.0, "g": 99.0, "charco": true })
	Sonido.reproducir("casco", c, -2.0, 1.3)
	for i in vidrios:
		if vidrios[i]["roto"]: continue
		var nv: MeshInstance3D = vidrios[i]["nodo"]
		if AABB(mn, s * 2.0).grow(0.05).intersects(nv.global_transform * nv.get_aabb()): romper_vidrio(i, false)
	for i in puertas.size():
		if not puertas[i]["rota"] and AABB(mn, s * 2.0).has_point(puertas[i]["c"]): romper_puerta(i, false)
	# si entra una persona, los bots también lo pueden usar
	var ancho: = (s.z if eje == 1 else s.x) * 2.0
	if ancho >= 0.8 and s.y * 2.0 >= 1.7:
		var mapa: = get_world_3d().navigation_map
		var pie: = Vector3(c.x, c.y - s.y + 0.05, c.z)
		var p1: = NavigationServer3D.map_get_closest_point(mapa, pie + nrm * 0.8)
		var p2: = NavigationServer3D.map_get_closest_point(mapa, pie - nrm * 0.8)
		if p1.distance_to(pie + nrm * 0.8) < 0.6 and p2.distance_to(pie - nrm * 0.8) < 0.6:
			var ln: = NavigationLink3D.new()
			add_child(ln)
			ln.set_global_start_position(p1)
			ln.set_global_end_position(p2)
	if avisar: _difundir({ "e": "bq", "c": c, "s": s, "x": eje })

func _pintar_boquetes() -> void:
	if _mat_roto == null:
		_mat_roto = ShaderMaterial.new()
		_mat_roto.shader = load("res://shaders/buque_ag04_roto.gdshader")
		var bq: Node = principal.get_node_or_null("Buque")
		if bq:
			for n in bq.find_children("*", "MeshInstance3D", true, false):
				if not n.name.begins_with("Vidrio") and not n.name.begins_with("Rompible"): (n as MeshInstance3D).material_override = _mat_roto
	var cs: = PackedVector4Array()
	var ss: = PackedVector4Array()
	for b in boquetes:
		cs.append(Vector4(b["c"].x, b["c"].y, b["c"].z, 0)); ss.append(Vector4(b["s"].x, b["s"].y, b["s"].z, 0))
	cs.resize(MAX_BOQUETES); ss.resize(MAX_BOQUETES)
	_mat_roto.set_shader_parameter("hc", cs)
	_mat_roto.set_shader_parameter("hs", ss)
	_mat_roto.set_shader_parameter("n_huecos", boquetes.size())

# ---------- puertas: se abren al acercarse, se rompen a tiros, explosiones y fuego ----------
func _crear_puertas() -> void:
	var mat_acero: = StandardMaterial3D.new()
	mat_acero.albedo_color = Color(0.42, 0.5, 0.47); mat_acero.roughness = 0.6; mat_acero.metallic = 0.3
	var mat_madera: = StandardMaterial3D.new()
	mat_madera.albedo_color = Color(0.55, 0.38, 0.24); mat_madera.roughness = 0.8
	var mat_manija: = StandardMaterial3D.new()
	mat_manija.albedo_color = Color(0.85, 0.8, 0.6); mat_manija.metallic = 0.7
	var cuerpo: = StaticBody3D.new()
	cuerpo.name = "Puertas"
	cuerpo.collision_layer = 1
	cuerpo.collision_mask = 0
	add_child(cuerpo)
	for d in datos.get("puertas", []):
		var eje: String = d["eje"]
		var a: float = d["a"]; var b: float = d["b"]; var y: float = d["y"]; var h: float = d["h"]; var fijo: float = d["f"]
		var ancho: = b - a - 0.04
		if ancho < 0.5 or h < 1.5: continue
		var esp: = 0.06 if d.get("acero", false) else 0.045
		var madera: bool = not d.get("acero", false)
		var bisagra: = Vector3(a + 0.02, y, fijo) if eje == "x" else Vector3(fijo, y, a + 0.02)
		var largo: = Vector3(1, 0, 0) if eje == "x" else Vector3(0, 0, 1)
		var piv: = Node3D.new()
		add_child(piv)
		piv.global_position = bisagra
		var hoja: = MeshInstance3D.new()
		var bm: = BoxMesh.new()
		bm.size = Vector3(ancho, h, esp) if eje == "x" else Vector3(esp, h, ancho)
		hoja.mesh = bm
		hoja.material_override = mat_madera if madera else mat_acero
		piv.add_child(hoja)
		hoja.position = largo * ancho * 0.5 + Vector3(0, h * 0.5, 0)
		for lado in [-1.0, 1.0]:
			var man: = MeshInstance3D.new()
			var mm: = BoxMesh.new()
			mm.size = Vector3(0.12, 0.04, 0.05)
			man.mesh = mm
			man.material_override = mat_manija
			hoja.add_child(man)
			var nrm: = Vector3(0, 0, 1) if eje == "x" else Vector3(1, 0, 0)
			man.position = largo * (ancho * 0.5 - 0.12) + Vector3(0, -h * 0.5 + 1.0, 0) + nrm * lado * (esp * 0.5 + 0.025)
		var forma: = CollisionShape3D.new()
		var bs: = BoxShape3D.new()
		bs.size = bm.size
		forma.shape = bs
		forma.set_meta("puerta", puertas.size())
		forma.set_meta("k", "puerta_madera" if madera else "puerta_acero")
		cuerpo.add_child(forma)
		forma.global_position = bisagra + largo * ancho * 0.5 + Vector3(0, h * 0.5, 0)
		var normal: = Vector3(0, 0, 1) if eje == "x" else Vector3(1, 0, 0)
		puertas.append({ "piv": piv, "hoja": hoja, "forma": forma, "eje": eje, "c": forma.global_position, "n": normal, "ang": 0.0, "meta": 0.0, "vida": 70.0 if madera else 260.0, "rota": false, "madera": madera })

func _mover_puertas(dt: float) -> void:
	_puertas_t -= dt
	if _puertas_t <= 0.0:
		_puertas_t = 0.1
		var pt: Partida = principal.get("partida")
		var gente: Array = []
		if pt:
			for c in pt.p:
				if pt.p[c]["vivo"] and is_instance_valid(pt.p[c]["nodo"]): gente.append((pt.p[c]["nodo"] as Node3D).global_position)
		for pu in puertas:
			if pu["rota"]: continue
			var cen: Vector3 = pu["c"]
			var meta: = 0.0
			for g in gente:
				var dv: Vector3 = g - cen
				if absf(dv.y + 1.0) < 1.6 and Vector2(dv.x, dv.z).length() < 1.9:
					# abre hacia el lado contrario a quien llega
					meta = -1.75 if dv.dot(pu["n"]) > 0.0 else 1.75
					if pu["eje"] == "z": meta = -meta
					break
			if meta != 0.0 and pu["meta"] == 0.0: Sonido.reproducir("impacto_chapa" if not pu["madera"] else "paso", cen, -16.0, 0.55)
			if meta != 0.0 and pu["meta"] != 0.0: meta = pu["meta"]   # sigue para el mismo lado
			pu["meta"] = meta
			(pu["forma"] as CollisionShape3D).disabled = meta != 0.0 or absf(float(pu["ang"])) > 0.12
	for pu in puertas:
		if pu["rota"]: continue
		var ang: float = move_toward(float(pu["ang"]), float(pu["meta"]), dt * 4.5)
		if ang != pu["ang"]:
			pu["ang"] = ang
			(pu["piv"] as Node3D).rotation.y = ang

func golpe_puerta(i: int, dano: float, avisar: bool) -> void:
	if i < 0 or i >= puertas.size() or puertas[i]["rota"]: return
	var pu: Dictionary = puertas[i]
	pu["vida"] -= dano
	if pu["madera"]: _parts("astilla", pu["c"], pu["n"], 4, 2.0)
	if pu["vida"] <= 0.0: romper_puerta(i, avisar)

func romper_puerta(i: int, avisar: bool) -> void:
	if i < 0 or i >= puertas.size() or puertas[i]["rota"]: return
	var pu: Dictionary = puertas[i]
	pu["rota"] = true
	(pu["piv"] as Node3D).visible = false
	(pu["forma"] as CollisionShape3D).set_deferred("disabled", true)
	var c: Vector3 = pu["c"]
	if pu["madera"]:
		_parts("astilla", c, pu["n"], 40, 4.0, 0.09, 1.6)
		Sonido.reproducir("madera", c, 0.0)
	else:
		_parts("chispa", c, pu["n"], 24, 6.0); _parts("escombro", c, pu["n"], 16, 4.0, 0.08, 1.6)
		Sonido.reproducir("casco", c, -4.0, 1.4)
		# la hoja de acero sale volando
		var rb: = RigidBody3D.new()
		rb.collision_layer = 0; rb.collision_mask = 1
		var cs: = CollisionShape3D.new(); cs.shape = (pu["forma"] as CollisionShape3D).shape; rb.add_child(cs)
		var mi: = MeshInstance3D.new(); mi.mesh = (pu["hoja"] as MeshInstance3D).mesh; mi.material_override = (pu["hoja"] as MeshInstance3D).material_override; rb.add_child(mi)
		add_child(rb)
		rb.global_position = c
		rb.linear_velocity = (pu["n"] as Vector3) * (4.0 if randf() < 0.5 else -4.0) + Vector3.UP * 2.0
		rb.angular_velocity = Vector3(randf_range(-3, 3), randf_range(-3, 3), randf_range(-3, 3))
		_trozos.append({ "n": rb, "t": 20.0, "g": 99.0, "charco": true })
	if avisar: _difundir({ "e": "pr", "i": i })

# ---------- armas en el piso ----------
func _soltar_arma_de(victima: String) -> void:
	var pt: Partida = principal.get("partida")
	if pt == null: return
	for c in pt.p:
		if pt.p[c]["nombre"] != victima: continue
		var n: Node3D = pt.p[c]["nodo"]
		if not is_instance_valid(n): return
		var tipo: = ""
		var mun: Array = []
		if n is Jugador and (n as Jugador).arma:
			var ar = (n as Jugador).arma
			tipo = ar.tipo; mun = [int(ar.cargador), int(ar.reserva)]
		elif n.get("arma") is String:
			tipo = n.get("arma")
		if tipo == "" or not Armas.D.has(tipo) or Armas.es_mano(tipo) or tipo == "escudo": return
		if mun.is_empty():
			var d: = Armas.d(tipo)
			mun = [int(d["cargador"]), int(int(d["reserva"]) * 0.5)]
		_sig_suelo += 1
		_crear_arma_suelo("%s-%d" % [victima, _sig_suelo], tipo, mun, n.global_position)
		return

func _crear_arma_suelo(id: String, tipo: String, mun: Array, p: Vector3) -> void:
	var h: = get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(p + Vector3.UP * 0.8, p + Vector3.DOWN * 3.0, 1))
	var base: Vector3 = (h.position as Vector3) if not h.is_empty() else p
	var raiz: = Node3D.new()
	add_child(raiz)
	raiz.global_position = base + Vector3(0, 0.22, 0)
	var mo: = StandardMaterial3D.new(); mo.albedo_color = Color(0.12, 0.13, 0.14); mo.metallic = 0.5; mo.roughness = 0.5
	var mm: = StandardMaterial3D.new(); mm.albedo_color = Color(0.32, 0.24, 0.16); mm.roughness = 0.8
	var largo: = 0.75 if not (tipo in ["pistola", "revolver"]) else 0.3
	for q in [[Vector3(largo, 0.09, 0.06), Vector3(0, 0, 0), mo], [Vector3(largo * 0.45, 0.025, 0.025), Vector3(largo * 0.62, 0.02, 0), mo], [Vector3(0.06, 0.16, 0.05), Vector3(-largo * 0.05, -0.11, 0), mo], [Vector3(0.2, 0.11, 0.05), Vector3(-largo * 0.55, -0.02, 0), mm]]:
		var mi: = MeshInstance3D.new()
		var bm: = BoxMesh.new(); bm.size = q[0]
		mi.mesh = bm; mi.material_override = q[2]; mi.position = q[1]
		raiz.add_child(mi)
	var et: = Label3D.new()
	et.text = str(Armas.d(tipo).get("nombre", tipo))
	et.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	et.no_depth_test = false
	et.pixel_size = 0.004
	et.font_size = 40
	et.outline_size = 8
	et.modulate = Color(1, 0.86, 0.4)
	et.position = Vector3(0, 0.45, 0)
	raiz.add_child(et)
	armas_suelo.append({ "id": id, "tipo": tipo, "mun": mun, "nodo": raiz, "et": et, "t": 45.0 })
	while armas_suelo.size() > 14: _quitar_arma_suelo(0)

func _quitar_arma_suelo(k: int) -> void:
	var su: Dictionary = armas_suelo[k]
	if is_instance_valid(su["nodo"]): su["nodo"].queue_free()
	armas_suelo.remove_at(k)

func _armas_suelo(dt: float) -> void:
	var yo: Node3D = principal.get("jugador")
	var tt: = Time.get_ticks_msec() / 1000.0
	for k in range(armas_suelo.size() - 1, -1, -1):
		var su: Dictionary = armas_suelo[k]
		su["t"] -= dt
		if su["t"] <= 0.0: _quitar_arma_suelo(k); continue
		var n: Node3D = su["nodo"]
		n.rotation.y += dt * 1.4
		(su["et"] as Label3D).visible = yo != null and yo.global_position.distance_to(n.global_position) < 9.0

func _recoger(j: Jugador, k: int) -> void:
	var su: Dictionary = armas_suelo[k]
	var ar = j.arma
	var nuevo: String = su["tipo"]
	var mun: Array = su["mun"]
	if nuevo in ar.armas:
		# misma arma: suma la munición
		var m: Array = ar.municion.get(nuevo, [0, 0])
		if ar.tipo == nuevo: ar.reserva = int(ar.reserva) + int(mun[0]) + int(mun[1])
		else: ar.municion[nuevo] = [int(m[0]), int(m[1]) + int(mun[0]) + int(mun[1])]
	else:
		var viejo: String = ar.tipo
		var idx: int = ar.armas.find(viejo)
		if idx < 0: idx = 0
		if not Armas.es_mano(viejo):
			_sig_suelo += 1
			var idv: = "%s-%d" % [str(j.cid), _sig_suelo]
			var mv: = [int(ar.cargador), int(ar.reserva)]
			_crear_arma_suelo(idv, viejo, mv, j.global_position + (-j.global_basis.z) * 0.6)
			_difundir({ "e": "suelta", "id": idv, "tipo": viejo, "mun": mv, "p": j.global_position + (-j.global_basis.z) * 0.6 })
		ar.municion.erase(viejo)
		ar.armas[idx] = nuevo
		ar.municion[nuevo] = [int(mun[0]), int(mun[1])]
		ar.tipo = nuevo
		ar.cargador = int(mun[0]); ar.reserva = int(mun[1])
		ar.recargando = 0.0
		ar._aplicar_modelo()
	Sonido.reproducir("recarga", j.global_position, -6.0, 1.2)
	_difundir({ "e": "recogida", "id": su["id"] })
	_quitar_arma_suelo(k)

# ---------- inundación ----------
func comp_en(p: Vector3) -> int:
	for i in comp.size():
		var c: Dictionary = comp[i]
		if p.x > c["mn"].x and p.x < c["mx"].x and p.y > c["mn"].y - 0.5 and p.y < c["mx"].y + 0.3 and p.z > c["mn"].z and p.z < c["mx"].z: return i
	return -1

func superficie(p: Vector3) -> float:
	var i: = comp_en(p)
	if i < 0: return NAN
	var c: Dictionary = comp[i]
	return c["mn"].y + c["nivel"] if c["nivel"] > 0.02 else NAN

func _nueva_via(ic: int, p: Vector3, n: Vector3, avisar: bool) -> void:
	var c: Dictionary = comp[ic]
	for v in c["vias"]:
		if (v["p"] as Vector3).distance_to(p) < 1.3:
			v["tam"] = mini(3, int(v["tam"]) + 1)
			v["tablas"] = maxi(0, int(v["tablas"]) - 1)
			if avisar: _difundir({ "e": "via", "ic": ic, "v": _via_dic(v) })
			return
	if c["vias"].size() >= MAX_VIAS: return
	_sig_via += 1
	var id: = "%d-%d" % [multiplayer.get_unique_id() if multiplayer.has_multiplayer_peer() else 1, _sig_via]
	var v2: = { "id": id, "p": p, "n": n, "tam": 1, "tablas": 0 }
	c["vias"].append(v2)
	v2["marca"] = calca("chapa", p, n, 0.35)
	Sonido.reproducir("casco", p, 2.0)
	_aviso("Vía de agua en %s" % c["n"])
	if avisar: _difundir({ "e": "via", "ic": ic, "v": _via_dic(v2) })

func _via_dic(v: Dictionary) -> Dictionary:
	return { "id": v["id"], "p": v["p"], "n": v["n"], "tam": v["tam"], "tablas": v["tablas"] }

func _caudal(c: Dictionary) -> float:
	var q: = 0.0
	for v in c["vias"]:
		var prof: = maxf(0.0, CALADO - maxf((v["p"] as Vector3).y, c["mn"].y + c["nivel"]))
		q += 0.05 * float(v["tam"]) * (1.0 - float(v["tablas"]) / 3.0) * sqrt(prof)
	return q

func _autoridad() -> bool:
	return not multiplayer.has_multiplayer_peer() or multiplayer.is_server()

# rendimiento: en calidad baja la cámara ve menos lejos; si los cuadros por segundo caen mucho
# un rato, se bajan solas la resolución 3D y las sombras (una vez por escalón)
var _fps_t: = 0.0
var _fps_mal: = 0.0
var _escalon: = 0
func _rendimiento(dt: float) -> void:
	_fps_t += dt
	if _fps_t < 1.0: return
	_fps_t = 0.0
	var yo: Node = principal.get("jugador")
	if yo and yo.get("camara"):
		var far: = 300.0 if Juego.calidad == "baja" or _escalon >= 2 else 900.0
		if absf((yo.get("camara") as Camera3D).far - far) > 1.0: (yo.get("camara") as Camera3D).far = far
	if DisplayServer.get_name() == "headless": return
	var fps: = Engine.get_frames_per_second()
	_fps_mal = _fps_mal + 1.0 if fps < 26.0 else maxf(0.0, _fps_mal - 1.0)
	if _fps_mal >= 6.0 and _escalon < 2:
		_fps_mal = 0.0
		_escalon += 1
		var vp: = get_viewport()
		vp.scaling_3d_scale = maxf(0.55, vp.scaling_3d_scale - 0.15)
		for l in principal.find_children("*", "DirectionalLight3D", true, false): (l as DirectionalLight3D).shadow_enabled = false
		if _escalon >= 2: _lim_marcas = mini(_lim_marcas, 80); _lim_parts = mini(_lim_parts, 110); _factor_parts = minf(_factor_parts, 0.45)
		print("[rendimiento] %d cuadros/s: bajo la calidad (escalón %d, resolución %.2f)" % [int(fps), _escalon, vp.scaling_3d_scale])

func _process(dt: float) -> void:
	_rendimiento(dt)
	_sangre_trozos(dt)
	_actualizar_eco(dt)
	_fuegos(dt)
	_mover_puertas(dt)
	_virotes_tick(dt)
	_armas_suelo(dt)
	if _autoridad():
		for c in comp:
			var maximo: float = minf(CALADO - c["mn"].y - 0.1, c["mx"].y - c["mn"].y - 0.2)
			var sale: = 0.11 if c["achique"] else 0.012
			c["nivel"] = clampf(c["nivel"] + (_caudal(c) - sale) * dt * 0.2, 0.0, maximo)
			for v in c["vias"].duplicate():
				if int(v["tablas"]) >= 3:
					if v.has("marca") and is_instance_valid(v["marca"]): pass
					c["vias"].erase(v)
		_env_t += dt
		if _env_t > 0.5 and multiplayer.has_multiplayer_peer():
			_env_t = 0.0
			if comp.any(func(c): return c["nivel"] > 0.0 or not c["vias"].is_empty() or c["achique"]):
				_difundir({ "e": "niv", "l": _niveles() })
	_visual(dt)
	_jugador(dt)
	if _autoridad(): _bots(dt)
	_escorar(dt)

func _niveles() -> Array:
	var l: = []
	for c in comp: l.append([c["nivel"], c["achique"], c["vias"].map(func(v): return [v["id"], v["tam"], v["tablas"]])])
	return l

func _visual(dt: float) -> void:
	for i in range(parts.size() - 1, -1, -1):
		var q: Dictionary = parts[i]
		q["t"] -= dt
		if q["t"] <= 0.0 or not is_instance_valid(q["n"]):
			if is_instance_valid(q["n"]): q["n"].queue_free()
			parts.remove_at(i); continue
		var vv: Vector3 = q["v"]
		vv.y -= float(q["g"]) * dt
		q["v"] = vv
		(q["n"] as Node3D).global_position += vv * dt
	for i in range(marcas.size() - 1, -1, -1):
		var m: Dictionary = marcas[i]
		if m["t"] > 0.0:
			m["t"] -= dt
			if m["t"] <= 0.0:
				if is_instance_valid(m["n"]): m["n"].queue_free()
				marcas.remove_at(i)
	var t: = Time.get_ticks_msec() / 1000.0
	var vias: = []
	for c in comp:
		var sb: AudioStreamPlayer3D = c.get("son_bomba")
		if sb:
			if c["achique"] and not sb.playing: sb.play()
			elif not c["achique"] and sb.playing: sb.stop()
		var w: MeshInstance3D = c["agua"]
		w.visible = c["nivel"] > 0.02
		w.global_position.y = c["mn"].y + c["nivel"] + sin(t * 1.4) * 0.015
		for v in c["vias"]:
			if int(v["tablas"]) < 3: vias.append([v, c])
	while chorros.size() < vias.size():
		var m: = MeshInstance3D.new()
		var cil: = CylinderMesh.new()
		cil.top_radius = 0.03; cil.bottom_radius = 0.15; cil.height = 1.0
		m.mesh = cil
		var mt: = StandardMaterial3D.new()
		mt.albedo_color = Color(0.7, 0.88, 0.95, 0.55)
		mt.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		mt.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.material_override = mt
		add_child(m)
		m.set_meta("son", Sonido.bucle("chorro", m, -6.0))
		chorros.append(m)
	for k in chorros.size():
		var m: MeshInstance3D = chorros[k]
		m.visible = k < vias.size()
		var son: AudioStreamPlayer3D = m.get_meta("son", null)
		if son:
			if not m.visible: son.stop()
			elif not son.playing: son.play()
		if not m.visible: continue
		var v: Dictionary = vias[k][0]
		var c: Dictionary = vias[k][1]
		var f: = (1.0 - float(v["tablas"]) / 3.0) * float(v["tam"])
		var p: Vector3 = v["p"]
		var sumergida: bool = c["mn"].y + c["nivel"] > p.y
		var largo: = 0.2 if sumergida else 0.6 + f * 0.6
		var d: = ((v["n"] as Vector3) + Vector3(0, -0.35, 0)).normalized()
		m.global_position = p + d * largo * 0.5
		var eje: = Vector3.UP.cross(d)
		m.global_basis = Basis(eje.normalized(), Vector3.UP.angle_to(d)).scaled(Vector3(0.6 + f * 0.4, largo, 0.6 + f * 0.4)) if eje.length() > 0.001 else Basis().scaled(Vector3(1, largo, 1))
		if son: son.volume_db = -16.0 if sumergida else -9.0 + f * 2.5
		if not sumergida and randf() < dt * 30.0: _parts("gota", p + d * largo, d, 2, 2.5, 0.03, 0.4)

func _escorar(dt: float) -> void:
	var esc: = 0.0
	var asi: = 0.0
	for c in comp:
		if c["nivel"] <= 0.0: continue
		var f: float = c["nivel"] / 7.0
		var lado: = 0.0
		for v in c["vias"]: lado += signf((v["p"] as Vector3).z) * float(v["tam"])
		esc += f * (1.0 if lado >= 0.0 else -1.0) * 0.07 * (1.0 if not c["vias"].is_empty() else 0.4)
		asi += f * ((c["mn"].x + c["mx"].x) * 0.5) / 70.0 * 0.035
	_escora = lerpf(_escora, esc, minf(1.0, dt * 0.4))
	_asiento = lerpf(_asiento, asi, minf(1.0, dt * 0.4))
	if _mar: _mar.rotation = Vector3(_escora, 0.0, -_asiento)

func _jugador(dt: float) -> void:
	var j: Jugador = principal.get("jugador")
	if j == null: return
	var sup: = superficie(j.global_position) if j.vivo else NAN
	j.agua = sup
	bajo_agua = not is_nan(sup) and j.global_position.y + 1.6 < sup
	if bajo_agua:
		aire -= dt
		if aire < 0.0:
			_ahogo_t += dt
			if _ahogo_t > 1.0:
				_ahogo_t = 0.0
				var pt: Partida = principal.get("partida")
				if pt and not pt.espejo: pt.danar(j.cid, 10.0, -1, j.global_position, false)
	else:
		aire = minf(14.0, aire + dt * 3.0)
	ayuda = ""
	if not j.vivo: return
	var e: bool = j.accion_presionada
	var sube: = e and not _e_antes
	_e_antes = e
	var p: = j.global_position
	# arma de un caído: E para levantarla (se cambia por la que tenés en la mano)
	var cerca_i: = -1
	var cerca_d: = 1.6
	for k in armas_suelo.size():
		var dq: = (armas_suelo[k]["nodo"] as Node3D).global_position.distance_to(p + Vector3(0, 0.3, 0))
		if dq < cerca_d: cerca_d = dq; cerca_i = k
	if cerca_i >= 0:
		var su: Dictionary = armas_suelo[cerca_i]
		var nom_n: String = str(Armas.d(su["tipo"]).get("nombre", su["tipo"]))
		if su["tipo"] in j.arma.armas: ayuda = "E: levantar %s (te llevás su munición)" % nom_n
		else: ayuda = "E: levantar %s (dejás %s)" % [nom_n, str(Armas.d(j.arma.tipo).get("nombre", j.arma.tipo))]
		if sube: _recoger(j, cerca_i)
		return
	for ic in comp.size():
		var c: Dictionary = comp[ic]
		if p.distance_to(c["bomba"]) < 1.8:
			ayuda = "E: %s la bomba de achique (%s)" % ["apagar" if c["achique"] else "prender", c["n"]]
			if sube: accion({ "a": "bomba", "ic": ic })
			return
		if p.distance_to(c["tablones"]) < 1.8:
			ayuda = "Ya llevás 3 tablones" if tablones >= 3 else "E: agarrar tablón (%d/3)" % tablones
			if sube and tablones < 3:
				tablones += 1
				Sonido.reproducir("impacto_chapa", c["tablones"], -12.0, 0.5)
			return
		for v in c["vias"]:
			if (p + Vector3(0, 1, 0)).distance_to(v["p"]) > 2.0: continue
			if tablones <= 0:
				ayuda = "Traé tablones para tapar la vía"; return
			ayuda = "Mantené E para clavar el tablón (%d/3)" % int(v["tablas"])
			if e:
				_martillo += dt
				if _martillo > 0.6:
					_martillo = 0.0
					_golpes += 1
					Sonido.reproducir("martillo", v["p"], -4.0)
				if _golpes >= 3:
					_golpes = 0
					tablones -= 1
					accion({ "a": "tabla", "ic": ic, "id": v["id"] })
			else:
				_martillo = 0.0
			return

func _bots(dt: float) -> void:
	var pt: Partida = principal.get("partida")
	if pt == null: return
	for c in pt.p:
		var v: Dictionary = pt.p[c]
		if v["tipo"] != "bot" or not v["vivo"]: continue
		var n: Node3D = v["nodo"]
		var sup: = superficie(n.global_position)
		var a: float = n.get_meta("aire", 10.0)
		if not is_nan(sup) and n.global_position.y + 1.55 < sup:
			a -= dt
			if a < 0.0:
				a += 1.0
				pt.danar(c, 10.0, -1, n.global_position, false)
		else:
			a = minf(10.0, a + dt * 3.0)
		n.set_meta("aire", a)
	if _autoridad(): _bots_averias(dt, pt)

# Los bots del anfitrión atienden las averías: prenden la bomba, buscan tablones y tapan las vías.
# Además no eligen como destino un compartimento con el agua por la cintura.
var _tareas_t: = 0.0
func _bots_averias(dt: float, pt: Partida) -> void:
	_tareas_t -= dt
	var bots: Array = []
	for c in pt.p:
		if pt.p[c]["tipo"] == "bot" and pt.p[c]["vivo"]: bots.append(pt.p[c]["nodo"])
	for b in bots:
		var bot: Bot = b
		var ob: = comp_en(bot.objetivo)
		if not bot.has_meta("tarea") and ob >= 0 and comp[ob]["nivel"] > 1.0:
			for k in 3:
				bot.objetivo = pt.objetivo_de(bot)
				var o2: = comp_en(bot.objetivo)
				if o2 < 0 or comp[o2]["nivel"] < 1.0: break
		if bot.has_meta("tarea"): _hacer_tarea(bot, dt)
	if _tareas_t > 0.0: return
	_tareas_t = 1.5
	for ic in comp.size():
		var c: Dictionary = comp[ic]
		var abiertas: Array = c["vias"].filter(func(v): return int(v["tablas"]) < 3)
		if abiertas.is_empty() and c["nivel"] < 0.25: continue
		if c["nivel"] > 2.5: continue
		var ya: = false
		for b in bots:
			if b.has_meta("tarea") and int(b.get_meta("tarea")["ic"]) == ic: ya = true
		if ya: continue
		var t: Dictionary
		if not c["achique"] and (c["nivel"] > 0.25 or abiertas.size() > 0): t = { "ic": ic, "a": "bomba", "p": c["bomba"] }
		elif abiertas.size() > 0: t = { "ic": ic, "a": "tablones", "p": c["tablones"], "via": abiertas[0]["id"] }
		else: continue
		var mejor: Bot = null
		var dm: = 1e9
		for b in bots:
			var bot: Bot = b
			if bot.has_meta("tarea") or bot._ve: continue
			var d: = bot.global_position.distance_to(t["p"])
			if d < dm: dm = d; mejor = bot
		if mejor and dm < 70.0:
			t["t"] = 70.0
			mejor.set_meta("tarea", t)

func _hacer_tarea(bot: Bot, dt: float) -> void:
	var t: Dictionary = bot.get_meta("tarea")
	t["t"] -= dt
	var c: Dictionary = comp[int(t["ic"])]
	var fin: bool = t["t"] <= 0.0
	if t["a"] == "tapar" or t["a"] == "tablones":
		var via = null
		for v in c["vias"]:
			if v["id"] == t["via"]: via = v
		if via == null or int(via["tablas"]) >= 3: fin = true
		elif t["a"] == "tapar": t["p"] = (via["p"] as Vector3) + (via["n"] as Vector3) * 0.7
	elif t["a"] == "bomba" and c["achique"]: fin = true
	if fin:
		bot.remove_meta("tarea"); bot._objetivo_t = 0.0
		return
	var p: Vector3 = t["p"]
	if bot._ve: return
	bot.enemigo = -1; bot._vio_en = Vector3.INF
	bot.objetivo = p
	bot._objetivo_t = 5.0
	var cerca: = Vector2(bot.global_position.x - p.x, bot.global_position.z - p.z).length() < 1.8 and absf(bot.global_position.y - p.y) < 2.5
	if not cerca: return
	t["h"] = float(t.get("h", 0.0)) + dt
	match t["a"]:
		"bomba":
			if t["h"] > 0.8: _aplicar_accion({ "a": "bomba", "ic": t["ic"] }); bot.remove_meta("tarea")
		"tablones":
			if t["h"] > 1.0: t["a"] = "tapar"; t["h"] = 0.0
		"tapar":
			if t["h"] > 1.5:
				t["h"] = 0.0
				Sonido.reproducir("martillo", p, -6.0)
				_aplicar_accion({ "a": "tabla", "ic": t["ic"], "id": t["via"] })

func accion(m: Dictionary) -> void:
	if not _autoridad():
		_pedir_accion.rpc_id(1, m)
		return
	_aplicar_accion(m)

@rpc("any_peer", "call_remote", "reliable")
func _pedir_accion(m: Dictionary) -> void:
	if _autoridad(): _aplicar_accion(m)

func _aplicar_accion(m: Dictionary) -> void:
	var ic: int = int(m.get("ic", -1))
	if ic < 0 or ic >= comp.size(): return
	var c: Dictionary = comp[ic]
	if m["a"] == "bomba":
		c["achique"] = not c["achique"]
		_aviso(("Bomba de achique prendida · %s" if c["achique"] else "Bomba de achique apagada · %s") % c["n"])
	elif m["a"] == "tabla":
		for v in c["vias"]:
			if v["id"] == m["id"]:
				v["tablas"] = int(v["tablas"]) + 1
				if int(v["tablas"]) >= 3:
					_aviso("Vía sellada en %s" % c["n"])
					if v.has("marca") and is_instance_valid(v["marca"]): (v["marca"] as Node3D).scale *= 0.6
	if multiplayer.has_multiplayer_peer(): _difundir({ "e": "niv", "l": _niveles() })

func _aviso(t: String) -> void:
	var pt: Node = principal.get("partida")
	if pt and pt.has_signal("aviso"): pt.aviso.emit(t)

func _difundir(e: Dictionary) -> void:
	if multiplayer.has_multiplayer_peer() and multiplayer.get_peers().size() > 0:
		_evento.rpc(e)

@rpc("any_peer", "call_remote", "reliable")
func _pedir_estado() -> void:
	if not multiplayer.is_server(): return
	_estado.rpc_id(multiplayer.get_remote_sender_id(), foto())

func foto() -> Dictionary:
	var e: = { "vg": [], "vr": [], "rr": [], "rv": { }, "c": [], "pr": [], "bq": boquetes.duplicate(true) }
	for ip in puertas.size():
		if puertas[ip]["rota"]: e["pr"].append(ip)
	for i in vidrios:
		if vidrios[i]["roto"]: e["vr"].append(i)
		elif vidrios[i]["golpes"] > 0: e["vg"].append(i)
	for i in rompibles:
		if rompibles[i]["roto"]: e["rr"].append(i)
		elif rompibles[i]["resto"] < rompibles[i]["vida"]: e["rv"][i] = rompibles[i]["resto"]
	for c in comp:
		e["c"].append({ "nivel": c["nivel"], "achique": c["achique"], "vias": c["vias"].map(func(v): return _via_dic(v)) })
	return e

@rpc("authority", "call_remote", "reliable")
func _estado(e: Dictionary) -> void:
	for i in e["vr"]: romper_vidrio(int(i), false)
	for i in e["vg"]:
		var iv: = int(i)
		if vidrios.has(iv) and not vidrios[iv]["roto"]:
			vidrios[iv]["golpes"] = 1
			var nodo: MeshInstance3D = vidrios[iv]["nodo"]
			var c: = nodo.global_transform * nodo.get_aabb().get_center()
			var n: = Vector3(1, 0, 0) if nodo.get_aabb().size.x < 0.1 else Vector3(0, 0, 1)
			calca("grieta", c, n, 0.9)
	for i in e["rr"]: romper_rompible(int(i), false)
	for i in e.get("pr", []): romper_puerta(int(i), false)
	for q in e.get("bq", []): abrir_boquete(q["c"], q["s"], q["x"], false)
	for i in e["rv"]:
		if rompibles.has(int(i)): rompibles[int(i)]["resto"] = float(e["rv"][i])
	for k in mini(e["c"].size(), comp.size()):
		var c: Dictionary = comp[k]
		var q: Dictionary = e["c"][k]
		c["nivel"] = float(q["nivel"]); c["achique"] = bool(q["achique"])
		for v in q["vias"]:
			if c["vias"].any(func(w): return w["id"] == v["id"]): continue
			v["marca"] = calca("chapa", v["p"], v["n"], 0.35)
			c["vias"].append(v)
	print("[dano] estado recibido: %d vidrios rotos, %d rompibles rotos" % [e["vr"].size(), e["rr"].size()])

@rpc("any_peer", "call_remote", "reliable")
func _evento(e: Dictionary) -> void:
	match e["e"]:
		"vg":
			if vidrios.has(int(e["i"])) and not vidrios[int(e["i"])]["roto"]:
				vidrios[int(e["i"])]["golpes"] = 1
				calca("grieta", e["p"], e["n"], 0.9)
		"vent":
			var ptv: Partida = principal.get("partida")
			if ptv:
				for c in ptv.p:
					if ptv.p[c]["nombre"] == str(e["n"]) and c != ptv.jugador.cid: ptv.p[c]["ventajas"] = e["v"]
		"cura": _curar(str(e["n"]), float(e["x"]))
		"bq": abrir_boquete(e["c"], e["s"], e["x"], false)
		"vr": romper_vidrio(int(e["i"]), false)
		"rr": romper_rompible(int(e["i"]), false)
		"via":
			var c: Dictionary = comp[int(e["ic"])]
			var nuevo: Dictionary = e["v"]
			var esta: = false
			for v in c["vias"]:
				if v["id"] == nuevo["id"]:
					v["tam"] = nuevo["tam"]; v["tablas"] = nuevo["tablas"]; esta = true
			if not esta:
				nuevo["marca"] = calca("chapa", nuevo["p"], nuevo["n"], 0.35)
				c["vias"].append(nuevo)
		"niv":
			if _autoridad(): return
			var l: Array = e["l"]
			for i in mini(l.size(), comp.size()):
				var c: Dictionary = comp[i]
				c["nivel"] = float(l[i][0])
				c["achique"] = bool(l[i][1])
				var ids: = (l[i][2] as Array).map(func(q): return q[0])
				for v in c["vias"].duplicate():
					if not (v["id"] in ids): c["vias"].erase(v)
				for q in l[i][2]:
					for v in c["vias"]:
						if v["id"] == q[0]: v["tam"] = q[1]; v["tablas"] = q[2]
		"fuego": encender(e["p"], float(e["t"]), -1, str(e["id"]))
		"pr": romper_puerta(int(e["i"]), false)
		"suelta": _crear_arma_suelo(str(e["id"]), str(e["tipo"]), e["mun"], e["p"])
		"recogida":
			for k in armas_suelo.size():
				if armas_suelo[k]["id"] == str(e["id"]): _quitar_arma_suelo(k); break
		"sangre":
			_sangre_local(e["p"], e["d"], e["f"])
			if e["f"] and float(e.get("x", 0.0)) >= 60.0:
				_tiros_cabeza.append({ "p": e["p"], "d": e["d"], "t": Time.get_ticks_msec() })

# ---------- daño brutal ----------
func sangre(p: Vector3, dir: Vector3, fuerte: bool, dano: = 0.0) -> void:
	_sangre_local(p, dir, fuerte)
	if fuerte and dano >= 60.0:
		_tiros_cabeza.append({ "p": p, "d": dir, "t": Time.get_ticks_msec() })
		if _tiros_cabeza.size() > 6: _tiros_cabeza.pop_front()
	_difundir({ "e": "sangre", "p": p, "d": dir, "f": fuerte, "x": dano })

func _sangre_local(p: Vector3, dir: Vector3, fuerte: bool) -> void:
	_parts("sangre", p, - dir * 0.3, 16 if fuerte else 8, 3.5 if fuerte else 2.2, 0.035, 0.6)
	var q: = PhysicsRayQueryParameters3D.create(p, p + dir * 2.2, 1)
	var h: = get_world_3d().direct_space_state.intersect_ray(q)
	if h: calca("sangre", h.position, h.normal, 0.7 if fuerte else 0.4, 25.0)

func _al_baja(_asesino: String, victima: String, cabeza: bool, _ca: Color, _cv: Color) -> void:
	_desmembrar(victima, cabeza)
	_soltar_arma_de(victima)
	var pt: Partida = principal.get("partida")
	if pt == null: return
	for c in pt.p:
		if pt.p[c]["nombre"] == victima:
			var n: Node3D = pt.p[c]["nodo"]
			var q: = PhysicsRayQueryParameters3D.create(n.global_position + Vector3(0, 0.5, 0), n.global_position + Vector3(0, -3, 0), 1)
			var h: = get_world_3d().direct_space_state.intersect_ray(q)
			if h:
				var m: = calca("sangre", h.position, h.normal, 0.4, 30.0)
				create_tween().tween_property(m, "scale", Vector3.ONE * (1.9 if cabeza else 1.5), 3.5)
			_parts("sangre", n.global_position + Vector3(0, 1.0 if not cabeza else 1.6, 0), Vector3.UP, 22 if cabeza else 12, 3.0, 0.04, 0.9)
			return


# ---------- miembros que vuelan ----------
func _desmembrar(victima: String, cabeza: bool) -> void:
	var pt: Partida = principal.get("partida")
	if pt == null: return
	var nodo: Node3D = null
	for c in pt.p:
		if pt.p[c]["nombre"] == victima: nodo = pt.p[c]["nodo"]
	if nodo == null or not ("soldado" in nodo) or nodo.get("soldado") == null: return
	var sol: Node3D = nodo.get("soldado")
	var sks: Array = sol.find_children("*", "Skeleton3D", true, false)
	if sks.is_empty(): return
	var sk: Skeleton3D = sks[0]
	var centro: = nodo.global_position + Vector3(0, 1.0, 0)
	var ahora: = Time.get_ticks_msec()
	var arrancar: Array = []
	var desde: = Vector3.ZERO
	for x in _explos:
		var d: = (x["p"] as Vector3).distance_to(centro)
		if ahora - int(x["t"]) < 700 and d < float(x["r"]):
			var opciones: = ["DEF-forearm.L", "DEF-forearm.R", "DEF-shin.L", "DEF-shin.R", "DEF-upper_arm.L", "DEF-thigh.R", "DEF-upper_arm.R", "DEF-thigh.L"]
			opciones.shuffle()
			var cuantos: = 3 if d < float(x["r"]) * 0.3 else (2 if d < float(x["r"]) * 0.6 else 1)
			arrancar = opciones.slice(0, cuantos)
			if d < float(x["r"]) * 0.25 and randf() < 0.5: arrancar.append("DEF-head")
			desde = x["p"]
			break
	if arrancar.is_empty() and cabeza:
		for x in _tiros_cabeza:
			if ahora - int(x["t"]) < 500 and (x["p"] as Vector3).distance_to(centro) < 1.6:
				arrancar = ["DEF-head"]
				desde = (x["p"] as Vector3) - (x["d"] as Vector3) * 2.0
				break
	if arrancar.is_empty(): return
	var mod: = DESMEMBRAR.new()
	for n in arrancar:
		var b: = sk.find_bone(n)
		if b < 0: continue
		mod.huesos.append(b)
		var pb: = sk.global_transform * sk.get_bone_global_pose(b).origin
		var hijo: = sk.find_bone(n.replace("forearm", "hand").replace("shin", "foot").replace("upper_arm", "forearm").replace("thigh", "shin"))
		var largo: = 0.28
		if hijo >= 0 and n != "DEF-head": largo = clampf(pb.distance_to(sk.global_transform * sk.get_bone_global_pose(hijo).origin) * 1.6, 0.2, 0.55)
		var huye: = (pb - desde).normalized() if desde != Vector3.ZERO else Vector3.UP
		_trozo(pb, huye, n == "DEF-head", largo, sol.get("color_equipo"))
		_chorros_sangre.append({ "sk": sk, "b": sk.get_bone_parent(b), "t": 1.6 })
	sk.add_child(mod)
	_parts("sangre", centro, Vector3.UP, 30, 4.5, 0.04, 0.8)

func _trozo(p: Vector3, dir: Vector3, es_cabeza: bool, largo: float, col) -> void:
	var rb: = RigidBody3D.new()
	rb.collision_layer = 0
	rb.collision_mask = 1 | 8
	rb.mass = 3.0
	var cs: = CollisionShape3D.new()
	var mi: = MeshInstance3D.new()
	var m: = StandardMaterial3D.new()
	m.roughness = 0.9
	if es_cabeza:
		var sp: = SphereShape3D.new(); sp.radius = 0.12; cs.shape = sp
		var sm: = SphereMesh.new(); sm.radius = 0.12; sm.height = 0.26; mi.mesh = sm
		m.albedo_color = Color(0.2, 0.22, 0.18)
	else:
		var cp: = CapsuleShape3D.new(); cp.radius = 0.06; cp.height = largo; cs.shape = cp
		var cm: = CapsuleMesh.new(); cm.radius = 0.06; cm.height = largo; mi.mesh = cm
		m.albedo_color = Color(0.3, 0.32, 0.25).lerp(col as Color, 0.25) if col is Color else Color(0.3, 0.32, 0.25)
	mi.material_override = m
	var punta: = MeshInstance3D.new()
	var pm: = SphereMesh.new(); pm.radius = 0.055 if not es_cabeza else 0.08; pm.height = pm.radius * 2.0
	punta.mesh = pm
	punta.material_override = mats["p_sangre"]
	punta.position = Vector3(0, -largo * 0.45 if not es_cabeza else -0.09, 0)
	rb.add_child(cs); rb.add_child(mi); rb.add_child(punta)
	add_child(rb)
	rb.global_position = p
	rb.linear_velocity = (dir + Vector3.UP * 0.8).normalized() * randf_range(5.0, 8.0)
	rb.angular_velocity = Vector3(randf_range(-12, 12), randf_range(-12, 12), randf_range(-12, 12))
	_trozos.append({ "n": rb, "t": 12.0, "g": 0.0 })
	while _trozos.size() > (8 if _factor_parts < 0.5 else 16):
		var q: Dictionary = _trozos.pop_front()
		if is_instance_valid(q["n"]): q["n"].queue_free()

func _sangre_trozos(dt: float) -> void:
	for i in range(_chorros_sangre.size() - 1, -1, -1):
		var c: Dictionary = _chorros_sangre[i]
		c["t"] -= dt
		if not is_instance_valid(c["sk"]):
			_chorros_sangre.remove_at(i); continue
		var sk: Skeleton3D = c["sk"]
		if c["t"] <= 0.0 or not is_instance_valid(sk) or int(c["b"]) < 0:
			_chorros_sangre.remove_at(i); continue
		if randf() < 0.5:
			var pb: = sk.global_transform * sk.get_bone_global_pose(int(c["b"])).origin
			_parts("sangre", pb, Vector3.UP * 0.4, 2, 2.5, 0.03, 0.5)
	for i in range(_trozos.size() - 1, -1, -1):
		var q: Dictionary = _trozos[i]
		q["t"] -= dt
		if not is_instance_valid(q["n"]):
			_trozos.remove_at(i); continue
		var rb: RigidBody3D = q["n"]
		if q["t"] <= 0.0:
			if is_instance_valid(rb): rb.queue_free()
			_trozos.remove_at(i); continue
		q["g"] -= dt
		if q["g"] <= 0.0 and rb.linear_velocity.length() > 1.0:
			q["g"] = 0.08
			_parts("sangre", rb.global_position, Vector3.ZERO, 1, 0.5, 0.025, 0.4)
		if q["g"] > -5.0 and rb.linear_velocity.length() < 0.3 and not q.has("charco"):
			q["charco"] = true
			var h: = get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(rb.global_position + Vector3.UP * 0.2, rb.global_position + Vector3.DOWN * 0.8, 1))
			if h: calca("sangre", h.position, h.normal, 0.5, 25.0)
