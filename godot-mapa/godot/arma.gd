class_name Arma
extends Node3D
var jugador: Jugador
var brazos: Soldado
var soporte: Node3D
var fogonazo: MeshInstance3D
var luz_fogonazo: OmniLight3D
var apuntando: = false
var bloqueando: = false
var balanceo: = Vector2.ZERO
var cadencia: = 0.1
var espera: = 0.0
var cargador: = 30
var reserva: = 120
var recargando: = 0.0
var patada: = Vector3.ZERO
var _patada_v: = Vector3.ZERO
var _apuntar: = 0.0
var marcas: Array[MeshInstance3D] = []
var mat_marca: StandardMaterial3D
var _mano_izq_base: = Vector3.ZERO
var _cargador_base: = Vector3.ZERO
var tipo: = "fusil"
var disparos_hechos: = 0
var armas: Array = [ "fusil", "pistola"]
var municion: = { }
var primaria: = "fusil"
var granadas: = { "frag": 2 }
var tipo_granada: = "frag"
var telescopica: = false
var _granada_t: = 0.0
var _recarga_total: = 2.0
var _cambio: = 0.0
var _gatillo_antes: = false
var _derecho_antes: = false
var _golpe: = 0.0
var _golpe_hecho: = false
var _corte: = 0.0
var _corte_hecho: = false
var _guardia_v: = 0.0
var _combo: = 0
var _rafaga: = 0
var _temblor: = 0.0
var _tambor: = 0.0
var _zumbido: AudioStreamPlayer3D
var POS_CADERA: = Vector3(0.15, -0.205, -0.32)
var POS_MIRA: = Vector3(0.0, -0.125, -0.2)
var RECARGA: = 2.0
func dw() -> Dictionary:
	return Armas.d(tipo)
func _ready() -> void:
	var cam: = get_parent() as Camera3D
	brazos = Soldado.new()
	brazos.primera_persona = true
	cam.add_child.call_deferred(brazos)
	await brazos.ready
	brazos.position = Soldado.EN_CAMARA
	brazos.rotation.y = Soldado.GIRO_CAMARA
	soporte = brazos.soporte
	_mano_izq_base = brazos.obj_izq.position
	_cargador_base = brazos.cargador.position
	_aplicar_modelo()
	_mira_transparente()
	mat_marca = StandardMaterial3D.new()
	mat_marca.albedo_color = Color(0.04, 0.04, 0.04)
	mat_marca.albedo_texture = _textura_marca()
	mat_marca.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat_marca.roughness = 0.9
# El visor del modelo es un tubo grueso y largo: el agujero era la mitad del ancho. Se afina el aro y se acorta el tubo
# (solo en la copia de primera persona) para que se vea el blanco y no el visor.
static var _malla_fina: ArrayMesh
static func _afinar_visor(orig: Mesh) -> Mesh:
	if _malla_fina: return _malla_fina
	var nueva: = ArrayMesh.new()
	for i in orig.get_surface_count():
		var ar: Array = orig.surface_get_arrays(i)
		if i in [0, 5]:
			var vs: PackedVector3Array = ar[Mesh.ARRAY_VERTEX]
			for k in vs.size():
				var v: = vs[k]
				if v.z < -0.0625 or v.z > 0.003: continue
				var q: = Vector2(v.x, v.y - 0.125)
				var r: = q.length()
				if r > 0.0245 or r < 0.001: continue
				q *= (r * 1.34 if r < 0.0157 else remap(r, 0.0157, 0.0245, 0.0210, 0.0245)) / r
				vs[k] = Vector3(q.x, q.y + 0.125, -0.03 + (v.z + 0.03) * 0.4)
			ar[Mesh.ARRAY_VERTEX] = vs
		nueva.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, ar)
		nueva.surface_set_material(i, orig.surface_get_material(i))
	_malla_fina = nueva
	return nueva
func _mira_transparente() -> void:
	var m: MeshInstance3D = brazos.fusil.find_child("Fusil", true, false)
	if m == null or m.mesh.get_surface_count() < 7: return
	m.mesh = _afinar_visor(m.mesh)
	var vidrio: = StandardMaterial3D.new()
	vidrio.albedo_color = Color(0.55, 0.75, 0.7, 0.08)
	vidrio.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	vidrio.metallic = 0.0
	vidrio.roughness = 0.05
	vidrio.specular_mode = BaseMaterial3D.SPECULAR_SCHLICK_GGX
	vidrio.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.set_surface_override_material(5, vidrio)
	var nada: = StandardMaterial3D.new()
	nada.albedo_color = Color(0, 0, 0, 0)
	nada.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.set_surface_override_material(6, nada)
func _aplicar_modelo() -> void:
	var d: = dw()
	cadencia = d["cadencia"] ; POS_CADERA = d["cadera"] ; POS_MIRA = d["mira"] ; RECARGA = d["recarga"]
	brazos.usar("uzis" if tipo == "uzis" else (d["agarre"] if d["agarre"] in["fusil", "sable"] else "pistola"))
	brazos.variante(tipo)
	_mano_izq_base = brazos.obj_izq.position
	_cargador_base = brazos.cargador.position
	_poner_fogonazo(brazos.boca())
	if _zumbido:
		_zumbido.queue_free() ; _zumbido = null
	for e in get_parent().get_children():
		if e is Node3D and e.name == "Escudo": ( e as Node3D).visible = tipo == "escudo"
	if d["especial"] == "sable":
		_zumbido = Sonido.bucle("sable_zumbido", self, -16.0)
func cambiar(nuevo: String) -> void:
	if nuevo == tipo or not nuevo in armas or _cambio > 0.0 or recargando > 0.0 or soporte == null: return
	municion[tipo] = [ cargador, reserva]
	_cambio = 0.26 if Juego.tiene("manos") else 0.5
	await get_tree().create_timer(_cambio * 0.44).timeout
	tipo = nuevo
	cargador = municion[tipo][0] ; reserva = municion[tipo][1]
	_aplicar_modelo()
	Sonido.reproducir("sable_golpe" if dw()["especial"] == "sable" else "recarga", global_position, -12.0, 1.6)
func equipar(clase: String) -> void:
	var dc: = Clases.dato(clase)
	armas = ( dc["armas"] as Array).duplicate()
	primaria = armas[0]
	granadas = ( dc["granadas"] as Dictionary).duplicate()
	tipo_granada = _primer_granada()
	municion = { }
	for a in armas:
		var d: = Armas.d(a)
		municion[a] = [ int(d["cargador"]), int(int(d["reserva"]) * (1.5 if Juego.tiene("bolsa") else 1.0))]
	if Juego.tiene("bolsa"):
		for g in granadas: granadas[g] += 1
	recargando = 0.0
	_cambio = 0.0
	_corte = 0.0
	_rafaga = 0
	if soporte == null:
		await brazos.ready
		await get_tree().process_frame
	tipo = primaria
	cargador = municion[tipo][0] ; reserva = municion[tipo][1]
	_aplicar_modelo()
func _primer_granada() -> String:
	for g in Clases.GRANADAS:
		if int(granadas.get(g, 0)) > 0: return g
	return "frag"
func total_granadas() -> int:
	var n: = 0
	for g in granadas: n += int(granadas[g])
	return n
func ciclar_granada() -> void:
	var l: Array = Clases.GRANADAS
	var i: = l.find(tipo_granada)
	for k in range(1, l.size() + 1):
		var g: String = l[(i + k) % l.size()]
		if int(granadas.get(g, 0)) > 0:
			tipo_granada = g
			return
func reponer() -> void:
	municion[tipo] = [ cargador, reserva]
	for a in municion:
		municion[a][1] = maxi(municion[a][1], int(Armas.d(a)["reserva"]))
	reserva = municion[tipo][1]
	var g: = "frag" if granadas.has("frag") else tipo_granada
	granadas[g] = mini(int(granadas.get(g, 0)) + 1, 8)
func otra_arma() -> String:
	if armas.size() < 2: return tipo
	return armas[1] if tipo == armas[0] else armas[0]
# ---------- granada con trayectoria: se mantiene apretado para apuntar y se suelta para tirar ----------
var preparando: = ""
var _g_antes: = false
var _traza: MeshInstance3D
var _im: ImmediateMesh
var cae_prevista: = Vector3.INF

func preparar_granada(g: = "") -> void:
	if preparando != "" or _granada_t > 0.0 or soporte == null or not jugador.vivo: return
	if g != "": tipo_granada = g
	if int(granadas.get(tipo_granada, 0)) <= 0: tipo_granada = _primer_granada()
	if int(granadas.get(tipo_granada, 0)) <= 0: return
	preparando = tipo_granada

func soltar_granada() -> void:
	if preparando == "": return
	tipo_granada = preparando
	preparando = ""
	if _traza: _traza.visible = false
	lanzar_granada()

func _tiro_granada() -> Array:
	var cam: = get_parent() as Camera3D
	var frente: = - cam.global_basis.z
	var origen: = cam.global_position + frente * 0.45 - cam.global_basis.y * 0.12 + cam.global_basis.x * 0.12
	return [origen, frente * 15.0 + Vector3.UP * 3.2 + jugador.velocity * 0.6]

func _dibujar_traza() -> void:
	if _traza == null:
		_im = ImmediateMesh.new()
		_traza = MeshInstance3D.new()
		_traza.mesh = _im
		_traza.top_level = true
		_traza.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var m: = StandardMaterial3D.new()
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.vertex_color_use_as_albedo = true
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		m.no_depth_test = true
		_traza.material_override = m
		get_tree().current_scene.add_child(_traza)
	_traza.visible = true
	_traza.global_transform = Transform3D.IDENTITY
	var tv: = _tiro_granada()
	var p: Vector3 = tv[0]
	var v: Vector3 = tv[1]
	var espacio: = get_world_3d().direct_space_state
	var g: = float(ProjectSettings.get_setting("physics/3d/default_gravity", 9.8))
	var pts: = PackedVector3Array([p])
	var cae: = Vector3.INF
	var normal: = Vector3.UP
	var paso: = 1.0 / 30.0
	for i in 90:
		var nv: = (v + Vector3.DOWN * g * paso) * (1.0 - 0.25 * paso)
		var np: = p + (v + nv) * 0.5 * paso
		var h: = espacio.intersect_ray(PhysicsRayQueryParameters3D.create(p, np, 1 | 8))
		if h:
			cae = h.position; normal = h.normal; pts.append(cae); break
		p = np; v = nv
		pts.append(p)
	_im.clear_surfaces()
	_im.surface_begin(Mesh.PRIMITIVE_LINES)
	for i in range(0, pts.size() - 1):
		if i % 2 == 1: continue
		var a: = clampf(1.0 - float(i) / float(pts.size()) * 0.5, 0.4, 1.0)
		_im.surface_set_color(Color(1, 1, 1, a * 0.9)); _im.surface_add_vertex(pts[i])
		_im.surface_set_color(Color(1, 1, 1, a * 0.9)); _im.surface_add_vertex(pts[i + 1])
	cae_prevista = cae
	if cae != Vector3.INF:
		var u: = normal.cross(Vector3.FORWARD if absf(normal.y) > 0.9 else Vector3.UP).normalized()
		var w: = normal.cross(u)
		var radio_exp: = {"frag": 7.0, "semtex": 6.0, "flash": 6.0, "concusion": 6.0}.get(preparando, 7.0) as float
		for anillo in [[0.35, Color(1, 0.85, 0.3, 0.95)], [radio_exp, Color(1, 0.3, 0.2, 0.35)]]:
			var rr: float = anillo[0]
			var col: Color = anillo[1]
			for k in 32:
				var a1: = TAU * k / 32.0
				var a2: = TAU * (k + 1) / 32.0
				_im.surface_set_color(col); _im.surface_add_vertex(cae + normal * 0.03 + (u * cos(a1) + w * sin(a1)) * rr)
				_im.surface_set_color(col); _im.surface_add_vertex(cae + normal * 0.03 + (u * cos(a2) + w * sin(a2)) * rr)
	_im.surface_end()

func lanzar_granada() -> void:
	if _granada_t > 0.0 or _cambio > 0.0 or recargando > 0.0 or soporte == null or not jugador.vivo: return
	if int(granadas.get(tipo_granada, 0)) <= 0:
		tipo_granada = _primer_granada()
		if int(granadas.get(tipo_granada, 0)) <= 0: return
	granadas[tipo_granada] -= 1
	var g: = tipo_granada
	if granadas[g] <= 0: tipo_granada = _primer_granada()
	_granada_t = 0.9
	_cambio = 0.5
	var tv: = _tiro_granada()
	var origen: Vector3 = tv[0]
	var vel: Vector3 = tv[1]
	var pt: = jugador.partida
	if pt == null: return
	if pt.espejo:
		pt.lanzar_granada(origen, vel, jugador.cid, false, g)
		if pt.red: pt.red.pedir_granada.rpc_id(1, origen, vel, g)
	else:
		pt.lanzar_granada(origen, vel, jugador.cid, true, g)
func golpear() -> void:
	if _golpe > 0.0 or _cambio > 0.0 or soporte == null or Armas.es_mano(tipo): return
	_golpe = 0.55
	_golpe_hecho = false
func factor_bloqueo(desde: Vector3) -> float:
	var esp: String = dw()["especial"]
	var cam: = get_parent() as Camera3D
	var a: = desde - cam.global_position
	a.y = 0.0
	if a.length() < 0.01: return 1.0
	var fr: = - cam.global_basis.z
	fr.y = 0.0
	var dot: = fr.normalized().dot(a.normalized())
	if esp == "escudo":
		if bloqueando and dot > 0.05: return 0.05
		if dot > 0.3: return 0.4
	elif bloqueando and dot > 0.25:
		if esp == "sable": return 0.2
		if esp == "guantes": return 0.5
	return 1.0
func _process(dt: float) -> void:
	if soporte == null: return
	var d: = dw()
	var esp: String = d["especial"]
	var mano: = Armas.es_mano(tipo)
	espera = max(0.0, espera - dt)
	var derecho: = ( Input.is_mouse_button_pressed(MOUSE_BUTTON_RIGHT) or(get_meta("apuntar_tactil", false) as bool)) and jugador.vivo
	bloqueando = derecho and mano and esp in["sable", "guantes", "escudo"] and _corte <= 0.0
	apuntando = derecho and not mano and recargando <= 0.0 and _golpe <= 0.0
	_derecho_antes = derecho
	_apuntar = move_toward(_apuntar, 1.0 if apuntando else 0.0, dt * 6.0)
	var k: = _apuntar * _apuntar * ( 3.0 - 2.0 * _apuntar)
	var cam: = get_parent() as Camera3D
	cam.fov = lerp(Juego.campo_vision, float(d["fov"]), k)
	_granada_t = maxf(0.0, _granada_t - dt)
	if preparando != "" and jugador.vivo: _dibujar_traza()
	else:
		preparando = ""
		if _traza: _traza.visible = false
	telescopica = (d.get("telescopica", false) or d.get("visor", false)) and k > 0.85 and _cambio <= 0.0
	brazos.visible = not telescopica
	if telescopica and d.get("telescopica", false) and not Input.is_physical_key_pressed(KEY_SHIFT):
		var tt: = Time.get_ticks_msec() / 1000.0
		jugador.rebote += Vector2(sin(tt * 0.9) * 0.0009, sin(tt * 1.3) * 0.0007) * dt * 60.0
	_patada_v += ( - patada * 180.0 - _patada_v * 18.0) * dt
	patada += _patada_v * dt
	var base: = POS_CADERA.lerp(POS_MIRA, k)
	var pos: = base + Vector3(balanceo.x, balanceo.y, 0.0) * ( 1.0 - k * 0.92) + Vector3(0, patada.y * 0.01, patada.x * 0.05)
	var rot: = Vector3(patada.y * 0.05, 0.0, patada.z * 0.04) + ( d.get("rot_base", Vector3.ZERO) as Vector3)
	var t: = Time.get_ticks_msec() / 1000.0
	pos.y += sin(t * 1.6) * 0.0025 * ( 1.0 - k * 0.7)
	pos.x += sin(t * 0.8) * 0.0015 * ( 1.0 - k * 0.7)
	if mano:
		# la guardia entra y sale suave: baja rápido para golpear y vuelve sola al terminar
		_guardia_v = move_toward(_guardia_v, 1.0 if derecho and _corte <= 0.0 else 0.0, dt * (14.0 if _corte > 0.0 else 7.0))
		var guardia: = smoothstep(0.0, 1.0, _guardia_v)
		match esp:
			"sable": pos += Vector3(-0.13, 0.16, 0.04) * guardia ; rot += Vector3(-0.8, 1.2, 0.3) * guardia
			"guantes": pos += Vector3(-0.08, 0.12, 0.08) * guardia ; rot += Vector3(0.5, 0, 0) * guardia
			"escudo":
				if brazos.escudo_nodo:
					var e: = brazos.escudo_nodo
					if e.get_parent() != cam:
						e.get_parent().remove_child(e)
						cam.add_child(e)
						e.scale = Vector3.ONE * 0.85
					var lev: = clampf(float(e.get_meta("lev", 0.0)) + ( dt * 6.0 if bloqueando else - dt * 6.0), 0.0, 1.0)
					e.set_meta("lev", lev)
					var gol: = sin(clampf(1.0 - _corte / maxf(0.2, cadencia), 0.0, 1.0) * PI) if _corte > 0.0 else 0.0
					e.position = Vector3(-0.42, -0.5, -0.62).lerp(Vector3(-0.06, -0.33, -0.58), lev) + Vector3(0.1, 0.05, -0.3) * gol
					e.rotation = Vector3(0.0, 0.55, 0.1).lerp(Vector3(0.0, 0.05, 0.0), lev)
		if _corte > 0.0:
			_corte -= dt
			var dur: float = maxf(0.2, cadencia)
			var u: = 1.0 - _corte / dur
			var lado: = 1.0 if _combo % 2 == 0 else -1.0
			var ida: = sin(clampf(u, 0.0, 1.0) * PI)
			match esp:
				"sable":
					var barrido: = lerpf(-1.0, 1.0, _tramo(u, 0.1, 0.6)) * lado
					pos += Vector3(-0.1 * barrido, 0.06 * ida, -0.14 * ida)
					rot += Vector3(-1.3 * ida, 0.75 * barrido, 0.45 * barrido)
				"cuchillo":
					var barrido: = lerpf(-1.0, 1.0, _tramo(u, 0.1, 0.6)) * lado
					pos += Vector3(-0.12 * barrido, 0.04 * ida, -0.12 * ida)
					rot += Vector3(-0.5 * ida, 0.9 * barrido, 0.9 * barrido + 0.6 * ida)
				"guantes":
					pos += Vector3(-0.05 * lado - ( 0.12 if lado < 0 else 0.0), 0.06, -0.32) * ida
				"escudo":
					pos += Vector3(0.1, 0.0, -0.35) * ida
			if u > 0.4 and not _corte_hecho:
				_corte_hecho = true
				_impacto_mano(cam)
	elif recargando > 0.0 and d.get("por_cartucho", false):
		recargando -= dt
		var u: = 1.0 - recargando / _recarga_total
		var a: = sin(clampf(u, 0.0, 1.0) * PI)
		pos += Vector3(-0.02, 0.03, 0.02) * a
		rot += Vector3(0.18, 0.1, 0.45) * a
		if recargando <= 0.0:
			recargando = 0.0
			if reserva > 0 and cargador < int(d["cargador"]):
				cargador += 1 ; reserva -= 1
				Sonido.reproducir("recarga", global_position, -10.0, 1.9)
			if reserva > 0 and cargador < int(d["cargador"]) and not Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT):
				recargando = _recarga_total
	elif recargando > 0.0:
		recargando -= dt
		var u: = 1.0 - recargando / _recarga_total
		if esp == "bayoneta":
			var a: = _tramo(u, 0.0, 0.15) - _tramo(u, 0.85, 1.0)
			pos += Vector3(-0.1, 0.05, 0.1) * a
			rot += Vector3(1.1, 0.2, 0.3) * a + Vector3(0.05 * sin(u * TAU * 3.0), 0, 0) * a
		elif tipo in["cohete", "ballesta", "revolver", "tommy"]:
			var a: = _tramo(u, 0.0, 0.2) - _tramo(u, 0.8, 1.0)
			pos += Vector3(0.0, -0.08, 0.05) * a
			rot += Vector3(-0.4, 0.3, 0.4) * a
			if tipo == "revolver": _tambor += dt * 4.0
		else:
			var r: = _recarga(u)
			pos += r[0]
			rot += r[1]
		if recargando <= 0.0:
			var n: int = min(int(d["cargador"]) - cargador, reserva)
			cargador += n
			reserva -= n
			brazos.cargador.position = _cargador_base
			brazos.cargador.visible = not tipo in["escopeta", "recortada", "bayoneta", "tommy", "uzis"] and not Armas.es_mano(tipo)
			brazos.obj_izq.position = _mano_izq_base
	if _cambio > 0.0:
		_cambio -= dt
		var c: = sin(clampf(_cambio / 0.5, 0.0, 1.0) * PI)
		pos += Vector3(0.0, -0.22, 0.05) * c
		rot += Vector3(-0.6, 0.0, 0.3) * c
	if _golpe > 0.0:
		_golpe -= dt
		var g: = 1.0 - _golpe / 0.55
		var ida: = sin(clampf(g / 0.45, 0.0, 1.0) * PI * 0.5) if g < 0.45 else 1.0 - ( g - 0.45) / 0.55
		if esp == "bayoneta":
			pos += Vector3(-0.08, 0.04, -0.45) * ida
		else:
			pos += Vector3(-0.12, 0.05, -0.2) * ida
			rot += Vector3(0.2, 0.9, 0.5) * ida
		if g > 0.3 and not _golpe_hecho:
			_golpe_hecho = true
			_impacto_golpe(cam)
	if _temblor > 0.0:
		_temblor -= dt
		var tk: = _temblor * _temblor
		pos += Vector3(randf_range(-1, 1), randf_range(-1, 1), randf_range(-1, 1)) * 0.012 * tk
		rot += Vector3(randf_range(-1, 1), randf_range(-1, 1), randf_range(-1, 1)) * 0.03 * tk
	if tipo in["cerrojo", "francotirador"] and espera > 0.25 and not telescopica:
		var b: = sin(clampf((cadencia - espera) / ( cadencia - 0.25), 0.0, 1.0) * PI)
		pos += Vector3(0.0, -0.03, 0.03) * b
		rot += Vector3(0.0, 0.0, 0.35) * b
	if tipo == "pistola":
		var cor: Node3D = brazos.pistola.find_child("Corredera", true, false)
		if cor: cor.position.z = clampf((espera - cadencia + 0.07) / 0.07, 0.0, 1.0) * 0.022
	if tipo == "revolver":
		var tb: Node3D = brazos.find_child("Tambor", true, false)
		if tb: tb.rotation.y = lerp_angle(tb.rotation.y, _tambor, minf(1.0, dt * 14.0))
	var tr: = cam.global_transform.translated_local(pos)
	tr.basis = tr.basis * Basis.from_euler(rot)
	soporte.global_transform = tr
	if brazos.hoja: brazos.hoja.scale.x = 1.0 + sin(t * 40.0) * 0.08
	var gatillo: = Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT) and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED and jugador.vivo
	# caído (y durante la cámara de la baja) no se dispara, ni con el botón táctil apretado
	gatillo = ( gatillo or(get_meta("disparo_tactil", false) as bool)) and not jugador.aturdido() and jugador.vivo
	var semi_ok: bool = d["auto"] or not _gatillo_antes
	_gatillo_antes = gatillo
	if jugador.vivo:
		if Input.is_physical_key_pressed(KEY_1): cambiar(armas[0])
		if Input.is_physical_key_pressed(KEY_2) and armas.size() > 1: cambiar(armas[1])
		var g_ahora: = Input.is_physical_key_pressed(KEY_G) or Input.is_physical_key_pressed(KEY_4)
		if g_ahora and not _g_antes: preparar_granada()
		elif not g_ahora and _g_antes: soltar_granada()
		_g_antes = g_ahora
		if Input.is_physical_key_pressed(KEY_V) or Input.is_mouse_button_pressed(MOUSE_BUTTON_MIDDLE): golpear()
	if not jugador.vivo:
		_rafaga = 0
	elif mano:
		# con el sable (y los guantes) se golpea desde la guardia: al terminar el golpe, si seguís bloqueando, vuelve solo a la guardia
		if gatillo and(semi_ok or esp == "guantes" or esp == "sable") and espera <= 0.0 and _cambio <= 0.0 and (not bloqueando or esp in ["sable", "guantes"]):
			_golpe_mano()
	else:
		if gatillo and recargando > 0.0 and cargador > 0 and d.get("por_cartucho", false):
			recargando = 0.0
		if _rafaga > 0 and espera <= 0.0 and cargador > 0:
			_rafaga -= 1
			_disparar()
			if _rafaga > 0: espera = float(d.get("entre_rafaga", 0.065))
		elif gatillo and semi_ok and espera <= 0.0 and recargando <= 0.0 and _cambio <= 0.0 and _golpe <= 0.0:
			if cargador > 0:
				if d.has("rafaga"):
					_rafaga = int(d["rafaga"]) - 1
					_disparar()
					espera = float(d.get("entre_rafaga", 0.065))
				else:
					_disparar()
			else:
				recargar()
		if Input.is_physical_key_pressed(KEY_R):
			recargar()
	var f: bool = espera > cadencia - 0.035 and not mano and d["proyectil"] != "plasma"
	fogonazo.visible = f
	luz_fogonazo.light_energy = 2.5 if f else 0.0
	if f:
		fogonazo.rotation.z = randf() * TAU
		fogonazo.scale = Vector3.ONE * randf_range(0.8, 1.25) * ( 2.2 if esp == "bayoneta" else 1.0)
func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		if e.button_index in[MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN]:
			cambiar(otra_arma())
	if e is InputEventKey and e.pressed and not e.echo:
		if e.physical_keycode == KEY_Q: cambiar(otra_arma())
		if e.physical_keycode == KEY_H: ciclar_granada()
func _golpe_mano() -> void:
	espera = cadencia
	_corte = maxf(0.2, cadencia)
	_corte_hecho = false
	_combo += 1
	var esp: String = dw()["especial"]
	match esp:
		"sable": Sonido.reproducir("sable_golpe", global_position, -4.0, randf_range(0.9, 1.15))
		"escudo": Sonido.reproducir("escudo", global_position, -8.0, 0.8)
		_: Sonido.reproducir("punetazo", global_position, -14.0, 1.3)
func _estocada() -> void:
	if _golpe > 0.0 or _cambio > 0.0 or recargando > 0.0: return
	_golpe = 0.55
	_golpe_hecho = false
func _impacto_mano(cam: Camera3D) -> void:
	var pt: = jugador.partida
	if pt == null: return
	var d: = dw()
	var esp: String = d["especial"]
	var origen: = cam.global_position
	var frente: = - cam.global_basis.z
	var alcance: float = d["alcance_golpe"]
	var mejor: = -1
	var mejor_d: = 1000000000.0
	for c in pt.enemigos_de(jugador.cid):
		var tp: Vector3 = pt.pecho_de(c)
		var a: = tp - origen
		if a.length() > alcance or frente.dot(a.normalized()) < ( 0.35 if esp == "sable" else 0.55): continue
		var q: = PhysicsRayQueryParameters3D.create(origen, tp, 1)
		if not get_world_3d().direct_space_state.intersect_ray(q).is_empty(): continue
		if a.length() < mejor_d:
			mejor_d = a.length() ; mejor = c
	if mejor == -1:
		var q2: = PhysicsRayQueryParameters3D.create(origen, origen + frente * alcance, 1)
		var h: = get_world_3d().direct_space_state.intersect_ray(q2)
		if h:
			if esp == "sable": Sonido.reproducir("sable_choque", h.position, -8.0, 1.3)
			else: Sonido.reproducir("impacto_chapa", h.position, -4.0, 0.7)
		return
	var tp2: Vector3 = pt.pecho_de(mejor)
	var n: Node3D = pt.p[mejor]["nodo"]
	var espalda: = ( - n.global_basis.z).dot((tp2 - origen).normalized()) > 0.3
	var dano: float = d["golpe"]
	if esp == "cuchillo" and espalda: dano = 150.0
	if esp == "guantes" and _combo % 4 == 0: dano *= 1.8
	pt.danar(mejor, dano, jugador.cid, tp2, false)
	if esp == "escudo":
		pt.aturdir(mejor, 1.8)
		pt.empujar(mejor, frente * 7.0 + Vector3.UP * 2.0)
		Sonido.reproducir("escudo", tp2, 2.0, 0.9)
	elif esp == "sable":
		Sonido.reproducir("sable_choque", tp2, -2.0, 0.8)
	else:
		Sonido.reproducir("punetazo" if esp == "guantes" else "impacto_cuerpo", tp2, 0.0, 0.9)
func _impacto_golpe(cam: Camera3D) -> void:
	if jugador.partida == null: return
	var esp: String = dw()["especial"]
	var origen: = cam.global_position
	var frente: = - cam.global_basis.z
	var alcance: float = float(dw()["alcance_golpe"]) if esp == "bayoneta" else 2.3
	for c in jugador.partida.enemigos_de(jugador.cid):
		var tp: Vector3 = jugador.partida.pecho_de(c)
		var a: = tp - origen
		if a.length() > alcance or frente.dot(a.normalized()) < 0.55: continue
		var n: Node3D = jugador.partida.p[c]["nodo"]
		var espalda: = ( - n.global_basis.z).dot(a.normalized()) > 0.3
		var dano: = 500.0 if esp == "bayoneta" else 55.0   # estocada letal
		jugador.partida.danar(c, maxf(dano, 150.0) if espalda else dano, jugador.cid, tp, false)
		Sonido.reproducir("impacto_cuerpo", tp, 0.0, 0.8)
		return
	var q: = PhysicsRayQueryParameters3D.create(origen, origen + frente * 1.8, 1)
	var h: = get_world_3d().direct_space_state.intersect_ray(q)
	if h: Sonido.reproducir("impacto_chapa", h.position, -4.0, 0.7)
func recargar() -> void:
	var d: = dw()
	if Armas.es_mano(tipo) or recargando > 0.0 or cargador >= int(d["cargador"]) or reserva <= 0 or _cambio > 0.0:
		return
	_recarga_total = RECARGA * ( 0.5 if jugador.adrenalina > 0.0 else 1.0) * (0.65 if Juego.tiene("manos") else 1.0)
	recargando = _recarga_total
	Sonido.reproducir("recarga", global_position, -4.0, 0.7 if tipo in["bayoneta", "tommy"] else 1.0)
func _disparar() -> void:
	if not jugador.vivo: return
	if jugador and jugador.has_method("desproteger"): jugador.desproteger()
	var dwp: = dw()
	espera = cadencia
	cargador -= 1
	if tipo == "uzis":   # tiran una y una
		brazos.uzi_izq = not brazos.uzi_izq
		fogonazo.position.x = -0.28 if brazos.uzi_izq else 0.0
		luz_fogonazo.position.x = fogonazo.position.x
	disparos_hechos += 1
	var k: = (0.45 if apuntando else 1.0) * (0.55 if Juego.tiene("pulso") else 1.0)
	var pd: Vector3 = dwp["patada"]
	_patada_v += Vector3(pd.x, pd.y, randf_range(- pd.z, pd.z)) * k
	jugador.mirar_x = min(jugador.mirar_x + float(dwp["subida"]) * ( 0.6 if apuntando else 1.0), deg_to_rad(88))
	jugador.mirar_y += randf_range(-0.003, 0.003)
	var cam: = get_parent() as Camera3D
	var origen: = cam.global_position
	var mov: = Vector2(jugador.velocity.x, jugador.velocity.z).length()
	var abre_base: = 0.0 if apuntando else float(dwp.get("abre_cadera", 0.012))
	abre_base += mov * ( 0.002 if apuntando else 0.004) * ( 2.5 if dwp.get("telescopica", false) else 1.0)
	if Juego.tiene("pulso"): abre_base *= 0.6
	var pt: = jugador.partida
	var esp: String = dwp["especial"]
	Sonido.reproducir(dwp["sonido"], origen, dwp["vol"], dwp["tono"])
	if int(dwp["ruido"]) > 0 and pt: pt.ruido_disparo(jugador.cid, origen)
	if int(dwp["ruido"]) >= 3:
		jugador.sacudir(0.5)
		if pt: pt.estampido(origen, jugador.cid)
	if esp == "bayoneta":
		_temblor = 1.0
		Humo.nube(get_tree().current_scene, brazos.boca().global_position, - cam.global_basis.z, 1.0)
	if tipo == "revolver": _tambor += PI / 3.0
	if dwp["proyectil"] != "":
		var dirp: = ( - cam.global_basis.z + cam.global_basis.x * randf_range(- abre_base, abre_base) + cam.global_basis.y * randf_range(- abre_base, abre_base)).normalized()
		var salida: = brazos.boca().global_position if dwp["proyectil"] != "cohete" else cam.global_position + dirp * 0.6
		var q0: = PhysicsRayQueryParameters3D.create(origen, origen + dirp * 200.0, 1 | 2)
		q0.exclude = [ jugador.get_rid()]
		var h0: = get_world_3d().direct_space_state.intersect_ray(q0)
		var destino: Vector3 = h0.position if h0 else origen + dirp * 200.0
		if salida.distance_to(destino) > 1.0: dirp = ( destino - salida).normalized()
		if pt: pt.disparar_proyectil(dwp["proyectil"], salida, dirp, jugador.cid, tipo)
		return
	var golpes: = { }
	var dano_mapa: Node = get_tree().current_scene.get_node_or_null("Dano")
	for i in int(dwp.get("perdigones", 1)):
		var abre: float = abre_base + float(dwp.get("abre", 0.0)) * ( 0.75 if apuntando else 1.0)
		var dir: = ( - cam.global_basis.z + cam.global_basis.x * randf_range(- abre, abre) + cam.global_basis.y * randf_range(- abre, abre)).normalized()
		var desde: = origen
		var factor: = 1.0
		var penetra: = maxi(int(dwp.get("penetra", 0)), 4 if Juego.tiene("acero") else 0)
		var ya: Array[RID] = [jugador.get_rid()]
		for pase in (penetra if penetra > 0 else 3):
			var q: = PhysicsRayQueryParameters3D.create(desde, desde + dir * 300.0, 1 | 2)
			q.exclude = ya
			var hit: = get_world_3d().direct_space_state.intersect_ray(q)
			if not hit: break
			var col: Object = hit.collider
			if col and col.has_meta("cid") and pt:
				var c: int = col.get_meta("cid")
				var alto: float = hit.position.y - ( col as Node3D).global_position.y
				var agach: bool = ( col is Bot and(col as Bot).soldado.agachado) or(col is Remoto and(col as Remoto)._agachado)
				var cabeza: = alto > ( 1.05 if agach else 1.47)
				var piernas: = alto < ( 0.45 if agach else 0.85)
				var dano: float = (dwp["cabeza"] if cabeza else(dwp["piernas"] if piernas else dwp["dano"])) * factor
				var dist: = origen.distance_to(hit.position)
				if dwp.has("alcance"):
					dano *= clampf(1.0 - ( dist - float(dwp["alcance"])) / 16.0, 0.12, 1.0)
				else:
					var ac: float = dwp["alcance_caida"]
					if dist > ac: dano *= clampf(1.0 - ( dist - ac) / ( ac * 2.0), 0.6, 1.0)
				if not golpes.has(c): golpes[c] = [ 0.0, hit.position, false]
				golpes[c][0] += dano
				golpes[c][2] = golpes[c][2] or cabeza
				if dano_mapa and i < 3: dano_mapa.sangre(hit.position, dir, cabeza, float(dwp["dano"]) * (2.0 if cabeza else 1.0))
				if penetra == 0: break
				# bala pesada: sigue y le pega también al que está atrás
				ya.append((col as CollisionObject3D).get_rid())
				desde = hit.position
				factor *= 0.8
			elif dano_mapa:
				dano_mapa.impacto(hit, float(dwp["dano"]) * factor, dir, i < 4)
				if i == 0 and pase == 0: Sonido.reproducir("impacto_chapa", hit.position, -6.0)
				# los tabiques finos, las puertas de madera y los muebles se atraviesan con menos daño
				if not dano_mapa.atraviesa(hit, 0.37 if penetra > 0 else 0.17): break
				desde = (hit.position as Vector3) + dir * 0.25
				factor *= 0.8 if penetra > 0 else 0.55
			else:
				if i < 4:
					_marca(hit.position, hit.normal)
					if i == 0: Sonido.reproducir("impacto_chapa", hit.position, -6.0)
				break
	for c in golpes:
		pt.danar(c, golpes[c][0], jugador.cid, golpes[c][1], golpes[c][2])
		Sonido.reproducir("impacto_cuerpo", golpes[c][1], -2.0)
func _poner_fogonazo(boca: Node3D) -> void:
	if fogonazo: fogonazo.queue_free()
	if luz_fogonazo: luz_fogonazo.queue_free()
	fogonazo = MeshInstance3D.new()
	var q: = QuadMesh.new()
	q.size = Vector2(0.16, 0.16)
	fogonazo.mesh = q
	var fm: = StandardMaterial3D.new()
	fm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	fm.albedo_color = Color(1.0, 0.8, 0.45)
	fm.albedo_texture = _textura_fogonazo()
	fm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	fm.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	fm.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	fogonazo.material_override = fm
	fogonazo.visible = false
	boca.add_child(fogonazo)
	fogonazo.position = Vector3(0, 0, -0.06)
	luz_fogonazo = OmniLight3D.new()
	luz_fogonazo.light_color = Color(1.0, 0.75, 0.4)
	luz_fogonazo.omni_range = 4.0
	luz_fogonazo.light_energy = 0.0
	boca.add_child(luz_fogonazo)
func _textura_fogonazo() -> ImageTexture:
	var n: = 64
	var img: = Image.create(n, n, false, Image.FORMAT_RGBA8)
	for y in n:
		for x in n:
			var p: = Vector2(x - n / 2.0, y - n / 2.0) / ( n / 2.0)
			var r: = p.length()
			var rayos: float = pow(max(0.0, 1.0 - abs(p.x * p.y) * 12.0), 3.0) * max(0.0, 1.0 - r)
			var a: float = clampf(maxf(rayos, 1.0 - r * 2.2), 0.0, 1.0)
			img.set_pixel(x, y, Color(1, 1, 1, a))
	return ImageTexture.create_from_image(img)
func _textura_marca() -> ImageTexture:
	var n: = 32
	var img: = Image.create(n, n, false, Image.FORMAT_RGBA8)
	for y in n:
		for x in n:
			var r: = Vector2(x - n / 2.0, y - n / 2.0).length() / ( n / 2.0)
			var a: = clampf(1.3 - r * 1.3, 0.0, 1.0) * ( 0.75 + randf() * 0.25)
			img.set_pixel(x, y, Color(1, 1, 1, a if r < 1.0 else 0.0))
	return ImageTexture.create_from_image(img)
func _recarga(u: float) -> Array:
	var c: = brazos.cargador
	var mano: = brazos.obj_izq
	var abajo: = Vector3(0, -0.12, 0.02)
	var fuera: = Vector3(0, -0.32, 0.06)
	var inclina: = _tramo(u, 0.0, 0.15) - _tramo(u, 0.82, 1.0)
	var off: = Vector3(-0.03, 0.035, 0.02) * inclina
	var rot: = Vector3(0.12, 0.08, 0.55) * inclina
	if u < 0.18:
		var a: = _tramo(u, 0.05, 0.18)
		mano.position = _mano_izq_base.lerp(_cargador_base + abajo, a)
	elif u < 0.36:
		var a: = _tramo(u, 0.2, 0.36)
		c.position = _cargador_base.lerp(_cargador_base + fuera, a)
		mano.position = c.position + abajo
	elif u < 0.52:
		var a: = _tramo(u, 0.36, 0.44) - _tramo(u, 0.44, 0.52)
		c.visible = u > 0.44
		mano.position = _cargador_base + fuera + abajo + Vector3(-0.1, -0.25, 0.1) * a
		c.position = _cargador_base + fuera
	elif u < 0.68:
		c.visible = true
		var a: = _tramo(u, 0.52, 0.66)
		c.position = ( _cargador_base + fuera).lerp(_cargador_base, a)
		mano.position = c.position + abajo
	elif u < 0.74:
		var a: = _tramo(u, 0.68, 0.71) - _tramo(u, 0.71, 0.74)
		c.position = _cargador_base
		mano.position = _cargador_base + abajo + Vector3(0, -0.03 * ( 1.0 - a), 0)
		rot.x += a * 0.05
	else:
		var a: = _tramo(u, 0.74, 0.9)
		mano.position = ( _cargador_base + abajo).lerp(_mano_izq_base, a)
	return[off, rot]
func _tramo(u: float, a: float, b: float) -> float:
	var x: = clampf((u - a) / ( b - a), 0.0, 1.0)
	return x * x * ( 3.0 - 2.0 * x)
func _marca(p: Vector3, n: Vector3) -> void:
	var m: = MeshInstance3D.new()
	var q: = QuadMesh.new()
	q.size = Vector2(0.05, 0.05) * randf_range(0.8, 1.2)
	m.mesh = q
	m.material_override = mat_marca
	get_tree().current_scene.add_child(m)
	m.global_position = p + n * 0.004
	var arriba: = Vector3.UP if abs(n.y) < 0.95 else Vector3.FORWARD
	m.look_at(p - n, arriba)
	m.rotate_object_local(Vector3.FORWARD, randf() * TAU)
	marcas.append(m)
	if marcas.size() > 120:
		marcas.pop_front().queue_free()
