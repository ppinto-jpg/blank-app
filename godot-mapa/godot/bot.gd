class_name Bot
extends CharacterBody3D
const VEL_TROTE: = 4.4
const VEL_CAMINA: = 1.8
const GRAVEDAD: = 18.0
const CARGADOR: = 30
var cid: = -1
var partida: Partida
var equipo: = ""
var nombre: = ""
var soldado: Soldado
var agente: NavigationAgent3D
var dif: Dictionary
var vivo: = false
var objetivo: = Vector3.ZERO
var _objetivo_t: = 0.0
var enemigo: = -1
var _vio_en: = Vector3.INF
var _ve: = false
var _percibir_t: = 0.0
var _reaccion: = 0.0
var _cadencia: = 0.0
var _rafaga: = 0
var balas: = CARGADOR
var _recarga: = 0.0
var _costado: = 0.0
var _costado_t: = 0.0
var _agachado_t: = 0.0
var _atascado_t: = 0.0
var _ultima_pos: = Vector3.ZERO
var _trabado: = 0
var _trepa: = Vector3.INF
var _paso: = 0.0
var disparos: = 0
var aciertos: = 0
var t_viendo: = 0.0
var accion: = ""
var accion_t: = 0.0
var clase: = "asalto"
var arma: = "fusil"
var granadas: = 2
var _granada_t: = 3.0
var _habilidad_t: = 12.0
var granadas_t: = { }
var _ciego: = 0.0
var _aturdido: = 0.0
var _sin_control: = 0.0
var _empuje: = Vector3.ZERO
var _guardia: = 0.0
var _golpe_t: = 0.0
var _poder_t: = 6.0
var _rayos_t: = 0.0
var _rayos_tick: = 0.0
static var _perfiles: = { }
static func perfil(a: String) -> Dictionary:
	if _perfiles.has(a): return _perfiles[a]
	var d: = Armas.d(a)
	var auto: bool = d["auto"]
	var perd: = int(d.get("perdigones", 1))
	var dano: float = d["dano"] * ( perd * 0.6 if perd > 1 else 1.0)
	var base: = 0.5 if auto else 0.6
	if perd > 1: base = 0.78
	if d.get("telescopica", false): base = 0.62
	var caida: = 0.009
	if perd > 1: caida = 0.035
	elif d.get("telescopica", false): caida = 0.003
	elif auto: caida = clampf(float(d["abre_cadera"]) * 0.45, 0.008, 0.025)
	var pf: = { "mag": int(d["cargador"]), "cad": d["cadencia"], "recarga": d["recarga"],
		"rafaga": [ 3, 7] if auto else([3, 3] if d.has("rafaga") else[1, 1]),
		"pausa": [ 0.25, 0.7] if auto else[float(d["cadencia"]) * 0.7, float(d["cadencia"]) * 1.4],
		"dano": [ dano * 0.85, dano * 1.1], "cabeza": d["cabeza"], "pcab": 0.2 if d.get("telescopica", false) else 0.1,
		"base": base, "caida": caida, "tono": d["tono"], "vol": d["vol"], "sonido": d["sonido"] }
	if d.has("rafaga"): pf["cad"] = d.get("entre_rafaga", 0.065)
	if d.has("alcance"): pf["alcance"] = d["alcance"]
	_perfiles[a] = pf
	return pf
func _ready() -> void:
	collision_layer = 2
	collision_mask = 1 | 8
	floor_max_angle = deg_to_rad(50)
	floor_snap_length = 0.4
	var cs: = CollisionShape3D.new()
	var cap: = CapsuleShape3D.new()
	cap.radius = 0.32
	cap.height = 1.78
	cs.shape = cap
	cs.position.y = 0.89
	add_child(cs)
	set_meta("cid", cid)
	agente = NavigationAgent3D.new()
	agente.path_desired_distance = 0.7
	agente.target_desired_distance = 1.0
	agente.radius = 0.4
	agente.height = 1.7
	agente.path_max_distance = 3.0
	add_child(agente)
	_vestir()
func _vestir() -> void:
	if soldado: soldado.queue_free()
	soldado = Soldado.new()
	soldado.color_equipo = partida.color_de(cid)
	add_child(soldado)
	soldado.variante(arma)
func reponer() -> void:
	balas = int(perfil(arma)["mag"])
	granadas = mini(granadas + 1, 6)
	granadas_t["frag"] = int(granadas_t.get("frag", 0)) + 1
func cegar(s: float) -> void:
	_ciego = maxf(_ciego, s)
	_ve = false
func aturdir(s: float) -> void:
	_aturdido = maxf(_aturdido, s)
func empujar(v: Vector3) -> void:
	_empuje += v
func factor_bloqueo(desde: Vector3) -> float:
	var esp: String = Armas.d(arma)["especial"]
	if not esp in["sable", "guantes", "escudo"]: return 1.0
	var a: = desde - global_position ; a.y = 0.0
	var fr: = - global_basis.z ; fr.y = 0.0
	if a.length() < 0.01: return 1.0
	var dot: = fr.normalized().dot(a.normalized())
	if esp == "escudo":
		if _guardia > 0.0 and dot > 0.05: return 0.05
		return 0.4 if dot > 0.3 else 1.0
	if _guardia > 0.0 and dot > 0.25: return 0.2 if esp == "sable" else 0.5
	return 1.0
func ojos() -> Vector3:
	return global_position + Vector3(0, 0.95 if soldado.agachado else 1.55, 0)
func pecho() -> Vector3:
	return global_position + Vector3(0, 0.75 if soldado.agachado else 1.25, 0)
func desproteger() -> void:
	if has_meta("prot"): remove_meta("prot"); remove_meta("dios")
func reaparecer(p: Vector3) -> void:
	var dn_s: Node = get_tree().current_scene.get_node_or_null("Dano")
	if dn_s and partida: p = dn_s.punto_seguro(cid, p)
	global_position = p
	velocity = Vector3.ZERO
	vivo = true
	set_meta("dios", true); set_meta("prot", true)
	get_tree().create_timer(2.5).timeout.connect(desproteger)
	clase = partida.clase_de(cid)
	arma = Clases.dato(clase)["primaria"]
	if soldado and not soldado.muerto: soldado.variante(arma)   # si murió, _vestir lo arma de nuevo
	granadas_t = ( Clases.dato(clase)["granadas"] as Dictionary).duplicate()
	granadas = 0
	for g in granadas_t: granadas += int(granadas_t[g])
	_ciego = 0.0 ; _aturdido = 0.0 ; _empuje = Vector3.ZERO ; _guardia = 0.0 ; _rayos_t = 0.0
	_poder_t = randf_range(3.0, 7.0)
	_granada_t = randf_range(6.0, 14.0)
	balas = int(perfil(arma)["mag"])
	_recarga = 0.0
	enemigo = -1
	_ve = false
	_vio_en = Vector3.INF
	accion = ""
	visible = true
	collision_layer = 2
	_vestir()
	_objetivo_t = 0.0
func morir() -> void:
	vivo = false
	collision_layer = 0
	velocity = Vector3.ZERO
	accion = ""
	soldado.morir()
func alertar(de_cid: int, donde: Vector3) -> void:
	if not vivo or de_cid == cid: return
	if enemigo == -1 or not _ve:
		enemigo = de_cid
		_vio_en = donde
		_reaccion = minf(_reaccion, 0.3)
func _physics_process(dt: float) -> void:
	# red de seguridad: nadie se cae del mapa
	if global_position.y < 0.4:
		var seg: = NavigationServer3D.map_get_closest_point(get_world_3d().navigation_map, Vector3(global_position.x, maxf(global_position.y, 1.4), global_position.z))
		if seg != Vector3.ZERO: global_position = seg + Vector3(0, 0.15, 0); velocity = Vector3.ZERO
	if not vivo or partida == null or partida.terminada:
		if not is_on_floor():
			velocity.y -= GRAVEDAD * dt
			move_and_slide()
		return
	_ciego = maxf(0.0, _ciego - dt)
	_aturdido = maxf(0.0, _aturdido - dt)
	_guardia = maxf(0.0, _guardia - dt)
	_golpe_t = maxf(0.0, _golpe_t - dt)
	_sin_control = maxf(0.0, _sin_control - dt)
	_percibir_t -= dt
	if _percibir_t <= 0.0:
		_percibir_t = 0.18 + randf() * 0.06
		if _ciego <= 0.0: _percibir()
		else: _ve = false
	var deseo: = Vector3.ZERO
	var rapido: = true
	var mirar_a: = Vector3.INF
	if _recarga > 0.0:
		_recarga -= dt
		if _recarga <= 0.0: balas = int(perfil(arma)["mag"])
	_habilidad_t -= dt
	if _habilidad_t <= 0.0:
		_habilidad_t = randf_range(4.0, 8.0)
		if(clase == "medico" or clase == "ingeniero") and is_on_floor() and not _ve:
			var cerca: = 0
			for c in partida.p:
				if c != cid and partida.p[c]["vivo"] and not partida.es_enemigo(cid, c) and partida.pecho_de(c).distance_to(pecho()) < 9.0:
					cerca += 1
			if cerca > 0 or randf() < 0.15:
				partida.crear_paquete("botiquin" if clase == "medico" else "caja", global_position, cid)
				_habilidad_t = Clases.dato(clase)["espera"] + randf_range(0.0, 10.0)
	_granada_t -= dt
	if granadas > 0 and _granada_t <= 0.0:
		var grupo: = _grupo_enemigo()
		if grupo != Vector3.INF and randf() < 0.6:
			_tirar_granada(grupo)
			if OS.get_cmdline_user_args().has("--depurar"): print("[bots] %s granada al grupo" % nombre)
			_granada_t = randf_range(9.0, 16.0)
	if granadas > 0 and _granada_t <= 0.0 and enemigo != -1 and _vio_en != Vector3.INF:
		var dg: = global_position.distance_to(_vio_en)
		if dg > 7.0 and dg < 24.0 and randf() < ( 0.22 if not _ve else 0.1):
			_tirar_granada(_vio_en)
			_granada_t = randf_range(8.0, 15.0)
		else:
			_granada_t = randf_range(2.0, 4.0)
	_poderes(dt)
	if enemigo != -1 and _ve:
		var t: Vector3 = partida.pecho_de(enemigo)
		mirar_a = t
		_vio_en = t
		if _aturdido <= 0.0: _combatir(dt, t)
		t_viendo += dt
		_costado_t -= dt
		if _costado_t <= 0.0:
			_costado_t = randf_range(0.6, 1.6)
			_costado = [ -1.0, 0.0, 1.0][randi() % 3]
			soldado.agachado = randf() < 0.25 and global_position.distance_to(t) > 12.0
		var hacia: = ( t - global_position) ; hacia.y = 0
		var lado: = hacia.normalized().cross(Vector3.UP)
		var p: = NavigationServer3D.map_get_closest_point(get_world_3d().navigation_map, global_position + lado * _costado * 2.0)
		if _costado != 0.0 and p.distance_to(global_position) > 0.4 and not soldado.agachado:
			deseo = ( p - global_position)
		rapido = false
		var dist_e: = global_position.distance_to(t)
		var cuerpo_a_cuerpo: = Armas.es_mano(arma)
		if cuerpo_a_cuerpo or(arma == "bayoneta" and balas <= 0):
			if agente.target_position.distance_to(t) > 1.0: agente.target_position = t
			deseo = ( agente.get_next_path_position() - global_position) if not agente.is_navigation_finished() else(t - global_position)
			if dist_e < 1.6: deseo = Vector3.ZERO
			rapido = true
			soldado.agachado = false
		elif(perfil(arma).has("alcance") or arma in["uzis", "subfusil"]) and dist_e > 9.0:
			if agente.target_position.distance_to(t) > 1.5: agente.target_position = t
			if not agente.is_navigation_finished():
				deseo = agente.get_next_path_position() - global_position
				rapido = dist_e > 16.0
				soldado.agachado = false
		elif Armas.d(arma).get("telescopica", false):
			deseo = Vector3.ZERO
			soldado.agachado = dist_e > 15.0
		# a cubierto: recargando o con poca vida, busca algo que lo tape del enemigo
		if not cuerpo_a_cuerpo:
			var vq: float = float(partida.p[cid]["vida"]) / maxf(1.0, float(partida.p[cid].get("vida_max", 100.0)))
			if _recarga > 0.0 or vq < 0.45:
				var cub: = _cobertura(t, dt)
				if cub != Vector3.INF:
					if agente.target_position.distance_to(cub) > 0.5: agente.target_position = cub
					if global_position.distance_to(cub) > 0.6 and not agente.is_navigation_finished():
						deseo = agente.get_next_path_position() - global_position
						rapido = true
						soldado.agachado = false
					else:
						deseo = Vector3.ZERO
						soldado.agachado = true
			else:
				_cub = Vector3.INF
	else:
		_cub = Vector3.INF
		soldado.agachado = false
		var destino: = objetivo
		if enemigo != -1 and _vio_en != Vector3.INF:
			destino = _vio_en
			if global_position.distance_to(_vio_en) < 2.0:
				enemigo = -1 ; _vio_en = Vector3.INF
		else:
			_objetivo_t -= dt
			if _objetivo_t <= 0.0 or global_position.distance_to(objetivo) < 1.5:
				_objetivo_t = randf_range(6.0, 12.0)
				objetivo = partida.objetivo_de(self)
				destino = objetivo
		if accion != "":
			deseo = Vector3.ZERO
		else:
			if agente.target_position.distance_to(destino) > 1.0:
				agente.target_position = destino
			if agente.is_navigation_finished() and global_position.distance_to(destino) > 3.0:
				_objetivo_t = 0.0
				if destino == _vio_en: enemigo = -1 ; _vio_en = Vector3.INF
			elif not agente.is_navigation_finished():
				var sig: = agente.get_next_path_position()
				deseo = sig - global_position
				deseo.y = 0
				mirar_a = global_position + deseo.normalized() * 5.0 + Vector3(0, 1.5, 0)
	if _trepa == Vector3.INF and accion == "" and not agente.is_navigation_finished():
		var sig2: = agente.get_next_path_position()
		var dy: = sig2.y - global_position.y
		if absf(dy) > 1.2 and Vector2(sig2.x - global_position.x, sig2.z - global_position.z).length() < 2.0:
			_trepa = sig2
	if _trepa != Vector3.INF:
		var a: = _trepa + Vector3(0, 0.05, 0) - global_position
		if a.length() < 0.2 or _ve:
			_trepa = Vector3.INF
			collision_mask = 1 | 8
		else:
			collision_mask = 0
			velocity = a.normalized() * 2.6
			global_position += velocity * dt
			soldado.velocidad = 0.0
			return
	deseo.y = 0.0
	var vel: = ( VEL_TROTE if rapido else VEL_CAMINA) * float(Clases.dato(clase)["vel"])
	if soldado.agachado: vel = 1.2
	if _aturdido > 0.0: vel *= 0.4
	if _ciego > 0.0: vel *= 0.3
	var obj: = deseo.normalized() * vel if deseo.length() > 0.15 else Vector3.ZERO
	var acel: = 1.0 if _sin_control > 0.0 else 18.0
	velocity.x = move_toward(velocity.x, obj.x, acel * dt)
	velocity.z = move_toward(velocity.z, obj.z, acel * dt)
	if not is_on_floor(): velocity.y -= GRAVEDAD * dt
	else: velocity.y = minf(velocity.y, 0.0)
	if _empuje != Vector3.ZERO:
		velocity += _empuje
		if velocity.y > 0.5: global_position.y += 0.05
		_sin_control = 0.5
		_empuje = Vector3.ZERO
	move_and_slide()
	_atascado_t += dt
	if _atascado_t > 2.0:
		if obj.length() > 0.5 and global_position.distance_to(_ultima_pos) < 0.6:
			_trabado += 1
			if _trabado >= 2 and not agente.is_navigation_finished():
				global_position = agente.get_next_path_position() + Vector3(0, 0.15, 0)
				velocity = Vector3.ZERO
			objetivo = partida.objetivo_de(self)
			agente.target_position = objetivo
			_costado = - _costado
		else:
			_trabado = 0
		_ultima_pos = global_position
		_atascado_t = 0.0
	if global_position.y < 0.5:
		print("[cae] ", nombre, " ", global_position)
		partida.danar(cid, 1000.0, -1, global_position, false)
	var h: = Vector2(velocity.x, velocity.z).length()
	soldado.velocidad = h
	soldado.en_el_aire = not is_on_floor() and velocity.y > 1.0
	if mirar_a != Vector3.INF:
		var a: = mirar_a - ojos()
		var ang: = atan2(- a.x, - a.z)
		rotation.y = lerp_angle(rotation.y, ang, minf(1.0, dt * ( 10.0 if _ve else 6.0)))
		soldado.inclinacion = lerpf(soldado.inclinacion, asin(clampf(a.normalized().y, -0.9, 0.9)) if _ve else 0.0, minf(1.0, dt * 8.0))
	if h > 0.6 and is_on_floor():
		_paso += dt * ( h * 0.55 + 0.9)
		if _paso >= 1.0:
			_paso = 0.0
			_pisada(global_position, -10.0 if h > 3.0 else -14.0, 0.92)
func _percibir() -> void:
	var espacio: = get_world_3d().direct_space_state
	var mejor: = -1
	var mejor_d: = 1000000000.0
	var frente: = - global_basis.z
	for c in partida.enemigos_de(cid):
		var t: Vector3 = partida.pecho_de(c)
		var d: = ojos().distance_to(t)
		if d > 60.0: continue
		var dir: = ( t - ojos()) / d
		var actual: bool = c == enemigo
		if not actual and frente.dot(dir) < -0.15 and d > 5.0: continue
		var q: = PhysicsRayQueryParameters3D.create(ojos(), t, 1)
		if not espacio.intersect_ray(q).is_empty(): continue
		var peso: = d * ( 0.6 if actual else 1.0)
		if peso < mejor_d:
			mejor_d = peso ; mejor = c
	var veia: = _ve
	_ve = mejor != -1
	if _ve:
		if mejor != enemigo or not veia:
			_reaccion = randf_range(0.35, 0.75) * dif["reaccion"]
		enemigo = mejor
var _cub: = Vector3.INF
var _cub_t: = 0.0
func _cobertura(t: Vector3, dt: float) -> Vector3:
	_cub_t -= dt
	if _cub != Vector3.INF and _cub_t > 0.0: return _cub
	_cub_t = 1.2
	var mapa: = get_world_3d().navigation_map
	var esp: = get_world_3d().direct_space_state
	var mejor: = Vector3.INF
	var mejor_d: = 1e9
	for i in 14:
		var a: = TAU * i / 14.0 + randf() * 0.3
		var r: = randf_range(2.5, 7.5)
		var q: = NavigationServer3D.map_get_closest_point(mapa, global_position + Vector3(cos(a), 0, sin(a)) * r)
		if absf(q.y - global_position.y) > 1.0: continue
		if q.distance_to(t) < global_position.distance_to(t) - 2.0: continue   # no ir hacia el enemigo
		var h: = esp.intersect_ray(PhysicsRayQueryParameters3D.create(t, q + Vector3(0, 1.0, 0), 1))
		if h.is_empty(): continue
		var d: = q.distance_to(global_position)
		if d < mejor_d: mejor_d = d; mejor = q
	_cub = mejor
	if OS.get_cmdline_user_args().has("--depurar") and mejor != Vector3.INF: print("[bots] %s se cubre a %.1f m" % [nombre, mejor_d])
	return _cub

# granada al grupo: si hay dos o más enemigos juntos a la vista, apunta al medio
func _grupo_enemigo() -> Vector3:
	var vistos: Array = []
	var esp: = get_world_3d().direct_space_state
	for c in partida.p:
		if not partida.p[c]["vivo"] or not partida.es_enemigo(cid, c): continue
		var e: Vector3 = partida.pecho_de(c)
		var d: = e.distance_to(ojos())
		if d < 8.0 or d > 26.0: continue
		if not esp.intersect_ray(PhysicsRayQueryParameters3D.create(ojos(), e, 1)).is_empty(): continue
		vistos.append(e)
	for a in vistos:
		var cerca: Array = vistos.filter(func(b): return (b as Vector3).distance_to(a) < 4.5)
		if cerca.size() >= 2:
			var m: = Vector3.ZERO
			for b in cerca: m += b
			return m / cerca.size()
	return Vector3.INF

func _tirar_granada(destino: Vector3) -> void:
	var tipo: = "frag"
	for g in["frag", "semtex", "concusion", "flash"]:
		if int(granadas_t.get(g, 0)) > 0:
			tipo = g
			if randf() < 0.6: break
	if int(granadas_t.get(tipo, 0)) <= 0: return
	granadas_t[tipo] -= 1
	granadas -= 1
	var o: = ojos() + Vector3(0, 0.2, 0)
	var d: = destino + Vector3(randf_range(-1.5, 1.5), -1.0, randf_range(-1.5, 1.5)) / maxf(0.6, float(dif["punteria"]))
	var tiempo: = clampf(Vector2(d.x - o.x, d.z - o.z).length() / 13.0, 0.6, 1.8)
	var g: float = ProjectSettings.get_setting("physics/3d/default_gravity", 9.8)
	var v: = ( d - o) / tiempo + Vector3.UP * 0.5 * g * tiempo
	partida.lanzar_granada(o, v, cid, true, tipo)
func _poderes(dt: float) -> void:
	_poder_t -= dt
	if _rayos_t > 0.0:
		_rayos_t -= dt
		_rayos_tick -= dt
		if _rayos_tick <= 0.0:
			_rayos_tick = 0.2
			partida.rayos(cid, ojos() - Vector3(0, 0.3, 0) - global_basis.z * 0.4, - global_basis.z)
	if enemigo == -1 or not _ve or _aturdido > 0.0: return
	var t: Vector3 = partida.pecho_de(enemigo)
	var d: = global_position.distance_to(t)
	if _poder_t <= 0.0:
		if clase == "jedi" and d < 8.0:
			partida.empuje_fuerza(cid, ojos(), ( t - ojos()).normalized())
			_poder_t = Clases.dato(clase)["espera"] + randf_range(1.0, 4.0)
		elif clase == "sith" and d < 11.0:
			_rayos_t = Clases.dato(clase)["dura"]
			_rayos_tick = 0.0
			_poder_t = Clases.dato(clase)["espera"] + randf_range(1.0, 3.0)
	if Armas.d(arma)["especial"] in["sable", "escudo", "guantes"] and d > 3.0 and _guardia <= 0.0 and randf() < dt * 2.5 * float(dif["punteria"]):
		_guardia = randf_range(0.6, 1.6)
func _combatir(dt: float, t: Vector3) -> void:
	var dmano: = Armas.d(arma)
	if Armas.es_mano(arma):
		_golpe_mano(t, dmano)
		return
	var pf: Dictionary = perfil(arma)
	if _reaccion > 0.0:
		_reaccion -= dt
		return
	if _recarga > 0.0: return
	if balas <= 0:
		_recarga = pf["recarga"]
		return
	_cadencia -= dt
	if _cadencia > 0.0: return
	if _rafaga <= 0:
		_rafaga = randi_range(pf["rafaga"][0], pf["rafaga"][1])
		_cadencia = randf_range(pf["pausa"][0], pf["pausa"][1])
		return
	_rafaga -= 1
	balas -= 1
	disparos += 1
	_cadencia = pf["cad"]
	soldado.disparo_visual(); desproteger()
	var o: = ojos()
	Sonido.reproducir(pf["sonido"], o, pf["vol"], pf["tono"])
	if int(dmano["ruido"]) > 0: partida.ruido_disparo(cid, o)
	if int(dmano["ruido"]) >= 3: partida.estampido(o, cid)
	if dmano["especial"] == "bayoneta": Humo.nube(get_tree().current_scene, soldado.boca().global_position, - global_basis.z, 0.8)
	if dmano["proyectil"] != "":
		var blanco: = t - Vector3(0, 1.0, 0) if dmano["proyectil"] == "cohete" else t
		var err: = ( 1.0 - float(dif["punteria"]) * 0.8) * 0.08
		var dirp: = ( blanco - o).normalized() + Vector3(randf_range(- err, err), randf_range(- err, err), randf_range(- err, err))
		partida.disparar_proyectil(dmano["proyectil"], o - global_basis.z * 0.5, dirp.normalized(), cid, arma)
		return
	var dist: = o.distance_to(t)
	var vel_e: float = partida.velocidad_de(enemigo)
	var mov: = Vector2(velocity.x, velocity.z).length()
	var p: float = ( float(pf["base"]) - dist * float(pf["caida"]) - vel_e * 0.025 - mov * 0.03) * dif["punteria"]
	p = clampf(p, 0.05, 0.8)
	if randf() < p:
		aciertos += 1
		var cabeza: bool = randf() < float(pf["pcab"]) * float(dif["punteria"])
		var dano: float = ( float(pf["cabeza"]) if cabeza else randf_range(pf["dano"][0], pf["dano"][1])) * dif["dano"]
		if pf.has("alcance"): dano *= clampf(1.0 - ( dist - float(pf["alcance"])) / 16.0, 0.12, 1.0)
		elif dist > 40.0 and arma != "tirador": dano *= 0.8
		partida.danar(enemigo, dano, cid, t, cabeza)
	else:
		var err: = t + Vector3(randf_range(-1, 1), randf_range(-0.5, 0.9), randf_range(-1, 1))
		var q: = PhysicsRayQueryParameters3D.create(o, o + ( err - o).normalized() * 70.0, 1)
		var h: = get_world_3d().direct_space_state.intersect_ray(q)
		if h:
			partida.marca_bala(h.position, h.normal)
			var dn_b: Node = get_tree().current_scene.get_node_or_null("Dano")
			if dn_b: dn_b.golpe_bot(h, randf_range(pf["dano"][0], pf["dano"][1]))
			if(h.position as Vector3).distance_to(t) < 4.0:
				Sonido.reproducir("impacto_chapa", h.position, -7.0)
func _golpe_mano(t: Vector3, d: Dictionary) -> void:
	if _golpe_t > 0.0 or _guardia > 0.0: return
	var dist: = pecho().distance_to(t)
	if dist > float(d["alcance_golpe"]) + 0.2: return
	_golpe_t = float(d["cadencia"]) * randf_range(1.3, 2.0)
	soldado.disparo_visual(); desproteger()
	var esp: String = d["especial"]
	Sonido.reproducir("sable_golpe" if esp == "sable" else("escudo" if esp == "escudo" else "punetazo"), pecho(), -4.0)
	if randf() < 0.55 + 0.35 * float(dif["punteria"]):
		var dano: float = float(d["golpe"]) * float(dif["dano"])
		partida.danar(enemigo, dano, cid, t, false)
		if esp == "escudo":
			partida.aturdir(enemigo, 1.5)
			partida.empujar(enemigo, ( t - pecho()).normalized() * 6.0 + Vector3.UP * 2.0)


func _pisada(p: Vector3, vol: float, tono: float) -> void:
	var dn: Node = get_tree().current_scene.get_node_or_null("Dano")
	if dn: dn.paso(p, vol, tono)
	else: Sonido.reproducir("paso", p, vol, tono)
