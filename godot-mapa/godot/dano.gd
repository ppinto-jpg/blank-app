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

func _ready() -> void:
	name = "Dano"
	_materiales()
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
		comp.append({ "n": c["n"], "mn": mn, "mx": mx, "bomba": bomba, "tablones": tabla, "nivel": 0.0, "vias": [], "achique": false, "agua": agua })
	for n in principal.find_children("*", "MeshInstance3D", true, false):
		var mi: = n as MeshInstance3D
		if mi.mesh is PlaneMesh and (mi.mesh as PlaneMesh).size.x > 1000.0: _mar = mi
		var nom: String = mi.name
		if nom.begins_with("Vidrio_"): vidrios[int(nom.substr(7))] = { "nodo": mi, "golpes": 0, "roto": false }
		elif nom.begins_with("Rompible_"):
			var k: = int(nom.substr(9))
			var info: Dictionary = datos.get("rompibles", [])[k] if k < datos.get("rompibles", []).size() else { "tipo": "madera", "vida": 60 }
			rompibles[k] = { "nodo": mi, "resto": float(info.get("vida", 60)), "vida": float(info.get("vida", 60)), "tipo": info.get("tipo", "madera"), "roto": false }
	var pt: Node = principal.get("partida")
	if pt and pt.has_signal("baja"): pt.baja.connect(_al_baja)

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
	var colores: = { "chispa": Color(1, 0.8, 0.4), "astilla": Color(0.7, 0.5, 0.3), "vidrio": Color(0.75, 0.9, 1, 0.7), "sangre": Color(0.45, 0.03, 0.03), "polvo": Color(0.75, 0.68, 0.55), "gota": Color(0.7, 0.88, 0.95, 0.7) }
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
	if marcas.size() > 220:
		var v: Dictionary = marcas.pop_front()
		if is_instance_valid(v["n"]): v["n"].queue_free()
	return m

func _parts(tipo: String, p: Vector3, n: Vector3, cuantas: int, vel: float, tam: = 0.025, vida: = 0.5) -> void:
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
		parts.append({ "n": m, "v": v, "t": vida * randf_range(0.6, 1.3), "g": 6.0 if tipo == "chispa" else 9.8 })
	while parts.size() > 300:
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
		_:
			calca("chapa", p, n, 0.085); _parts("chispa", p, n, 5, 4.0)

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
	if k == "casco" and p.y < CALADO - 0.15:
		var ic: = comp_en(p + n * 0.5)
		if ic >= 0: _nueva_via(ic, p, n, true)

func _golpe_vidrio(i: int, p: Vector3, n: Vector3, avisar: bool) -> void:
	if not vidrios.has(i) or vidrios[i]["roto"]: return
	vidrios[i]["golpes"] += 1
	if vidrios[i]["golpes"] == 1:
		calca("grieta", p, n, 0.9)
		Sonido.reproducir("impacto_chapa", p, -10.0, 1.8)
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
	Sonido.reproducir("impacto_chapa", c, -2.0, 2.4)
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
	var saco: bool = rompibles[i]["tipo"] == "saco"
	_parts("polvo" if saco else "astilla", c, Vector3.UP * 0.5, 30, 3.0, 0.08 if saco else 0.07, 1.4)
	Sonido.reproducir("impacto_chapa", c, -3.0, 0.6)
	if avisar: _difundir({ "e": "rr", "i": i })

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
	_aviso("🌊 Vía de agua en %s" % c["n"])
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

func _process(dt: float) -> void:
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
		chorros.append(m)
	for k in chorros.size():
		var m: MeshInstance3D = chorros[k]
		m.visible = k < vias.size()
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
					Sonido.reproducir("impacto_chapa", v["p"], -4.0, 0.8)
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
		_aviso(("💧 Bomba de achique prendida · %s" if c["achique"] else "Bomba de achique apagada · %s") % c["n"])
	elif m["a"] == "tabla":
		for v in c["vias"]:
			if v["id"] == m["id"]:
				v["tablas"] = int(v["tablas"]) + 1
				if int(v["tablas"]) >= 3:
					_aviso("🔨 Vía sellada en %s" % c["n"])
					if v.has("marca") and is_instance_valid(v["marca"]): (v["marca"] as Node3D).scale *= 0.6
	if multiplayer.has_multiplayer_peer(): _difundir({ "e": "niv", "l": _niveles() })

func _aviso(t: String) -> void:
	var pt: Node = principal.get("partida")
	if pt and pt.has_signal("aviso"): pt.aviso.emit(t)

func _difundir(e: Dictionary) -> void:
	if multiplayer.has_multiplayer_peer() and multiplayer.get_peers().size() > 0:
		_evento.rpc(e)

@rpc("any_peer", "call_remote", "reliable")
func _evento(e: Dictionary) -> void:
	match e["e"]:
		"vg":
			if vidrios.has(int(e["i"])) and not vidrios[int(e["i"])]["roto"]:
				vidrios[int(e["i"])]["golpes"] = 1
				calca("grieta", e["p"], e["n"], 0.9)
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
		"sangre": _sangre_local(e["p"], e["d"], e["f"])

# ---------- daño brutal ----------
func sangre(p: Vector3, dir: Vector3, fuerte: bool) -> void:
	_sangre_local(p, dir, fuerte)
	_difundir({ "e": "sangre", "p": p, "d": dir, "f": fuerte })

func _sangre_local(p: Vector3, dir: Vector3, fuerte: bool) -> void:
	_parts("sangre", p, - dir * 0.3, 16 if fuerte else 8, 3.5 if fuerte else 2.2, 0.035, 0.6)
	var q: = PhysicsRayQueryParameters3D.create(p, p + dir * 2.2, 1)
	var h: = get_world_3d().direct_space_state.intersect_ray(q)
	if h: calca("sangre", h.position, h.normal, 0.7 if fuerte else 0.4, 25.0)

func _al_baja(_asesino: String, victima: String, cabeza: bool, _ca: Color, _cv: Color) -> void:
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
