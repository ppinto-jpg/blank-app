class_name Jugador
extends CharacterBody3D
const VEL_CAMINAR: = 5.2
const VEL_CORRER: = 7.8
const VEL_AGACHADO: = 2.6
const SALTO: = 5.4
const GRAVEDAD: = 18.0
const ALTURA: = 1.75
const OJOS: = 1.62
var cabeza: Node3D
var camara: Camera3D
var arma: Arma
var forma: CollisionShape3D
var sensibilidad: = 0.0024
var mirar_y: = 0.0
var mirar_x: = 0.0
var entrada_mover: = Vector2.ZERO
var tactil_saltar: = false
var tactil_agachar: = false
var tactil_correr: = false
var agua: = NAN
var agachado: = false
var en_escala: Area3D = null
var paso_t: = 0.0
var vida: = 100.0
var rebote: = Vector2.ZERO
var clase: = "asalto"
var adrenalina: = 0.0
var carrera: = 0.0
var habilidad_espera: = 0.0
var marcados: = { }
var _sacudida: = 0.0
var _aturdido: = 0.0
var _empuje: = Vector3.ZERO
var _salto_pared: = 0.0
var _rayos_t: = 0.0
var _rayos_tick: = 0.0
var _salto_antes: = false
var _sin_control: = 0.0
signal cegado(k: float)
func aturdir(s: float) -> void:
	_aturdido = maxf(_aturdido, s)
	sacudir(minf(1.0, s * 0.3))
func aturdido() -> bool:
	return _aturdido > 0.0
func empujar(v: Vector3) -> void:
	_empuje += v
func cegar(k: float) -> void:
	if k <= 0.02: return
	cegado.emit(k)
	Sonido.ensordecer(2.0 + 5.0 * k)
	Sonido.oido("pitido", -14.0 + 8.0 * k)
func _ready() -> void:
	collision_layer = 2
	collision_mask = 1 | 8
	floor_max_angle = deg_to_rad(52)
	floor_snap_length = 0.45
	forma = CollisionShape3D.new()
	var cap: = CapsuleShape3D.new()
	cap.radius = 0.34
	cap.height = ALTURA
	forma.shape = cap
	forma.position.y = ALTURA * 0.5
	add_child(forma)
	cabeza = Node3D.new()
	cabeza.position.y = OJOS
	add_child(cabeza)
	camara = Camera3D.new()
	camara.fov = 78
	camara.near = 0.04
	camara.far = 900
	cabeza.add_child(camara)
	camara.make_current()
	arma = preload("res://scripts/arma.gd").new()
	camara.add_child(arma)
	arma.jugador = self
	var sensor: = Area3D.new()
	sensor.collision_layer = 0
	sensor.collision_mask = 4
	var scs: = CollisionShape3D.new()
	var sc: = CapsuleShape3D.new()
	sc.radius = 0.4
	sc.height = 1.6
	scs.shape = sc
	scs.position.y = 0.9
	sensor.add_child(scs)
	add_child(sensor)
	sensor.area_entered.connect(func(a): en_escala = a)
	sensor.area_exited.connect(func(a): if a == en_escala: en_escala = null)
var cid: = 0
var partida: Partida
var vivo: = true
var dolor: = 0.0
var accion_presionada: = false
var tactil_accion: = false
var _muerto_t: = 0.0
var matador: Node3D = null   # mientras estás caído la cámara gira hacia quien te bajó
func herido(cuanto: float, desde: Vector3) -> void:
	dolor = clampf(dolor + cuanto / 40.0, 0.0, 1.0)
	golpes.append([desde, Time.get_ticks_msec() / 1000.0, cuanto])
	if golpes.size() > 6: golpes.pop_front()
	var lado: = signf((desde - global_position).dot(global_basis.x))
	mirar_y += lado * 0.012
	mirar_x += 0.008
func morir() -> void:
	vivo = false
	_muerto_t = 0.0
	arma.visible = false
	arma.set_meta("disparo_tactil", false)
	arma.set_meta("apuntar_tactil", false)
	arma.preparando = ""
	arma._rafaga = 0
	velocity = Vector3.ZERO
var golpes: Array = []   # [desde, momento] para la marca de dirección del daño
func desproteger(n: Node = self) -> void:
	if is_instance_valid(n) and n.has_meta("prot"): n.remove_meta("prot"); n.remove_meta("dios")
func reaparecer_en(pos: Vector3) -> void:
	matador = null
	var dn_s: Node = get_tree().current_scene.get_node_or_null("Dano")
	if dn_s and partida: pos = dn_s.punto_seguro(cid, pos)
	global_position = pos
	velocity = Vector3.ZERO
	vivo = true
	_pasa = { }
	set_meta("dios", true); set_meta("prot", true)
	get_tree().create_timer(2.5).timeout.connect(func(): desproteger())
	arma.visible = true
	clase = Juego.clase
	Juego.fijar_ventajas()
	arma.equipar(clase)
	var dn_v: Node = get_tree().current_scene.get_node_or_null("Dano")
	if dn_v: dn_v.anunciar_ventajas()
	adrenalina = 0.0 ; carrera = 0.0 ; habilidad_espera = 0.0
	_aturdido = 0.0 ; _empuje = Vector3.ZERO ; _rayos_t = 0.0
	marcados.clear()
	cabeza.rotation.z = 0.0
	mirar_y = atan2(pos.x, 0.0) if absf(pos.x) > 5.0 else mirar_y
	dolor = 0.0
func reponer() -> void:
	arma.reponer()
	if partida: partida.aviso.emit("Munición repuesta")
func sacudir(k: float) -> void:
	_sacudida = maxf(_sacudida, k)
	dolor = maxf(dolor, k * 0.3)
func usar_habilidad() -> void:
	if not vivo or habilidad_espera > 0.0 or partida == null: return
	var dc: = Clases.dato(clase)
	if dc["habilidad"] == "": return
	match clase:
		"asalto":
			adrenalina = dc["dura"]
		"explorador":
			carrera = dc["dura"]
		"medico", "ingeniero":
			if not is_on_floor(): return
			partida.crear_paquete("botiquin" if clase == "medico" else "caja", global_position - global_basis.z * 0.8, cid)
		"jedi":
			partida.empuje_fuerza(cid, camara.global_position, - camara.global_basis.z)
		"sith":
			_rayos_t = dc["dura"]
			_rayos_tick = 0.0
		"tirador":
			var espacio: = get_world_3d().direct_space_state
			var frente: = - camara.global_basis.z
			var n: = 0
			for c in partida.enemigos_de(cid):
				var t: Vector3 = partida.pecho_de(c)
				var d: = t - camara.global_position
				if d.length() > 90.0 or frente.dot(d.normalized()) < 0.5: continue
				var q: = PhysicsRayQueryParameters3D.create(camara.global_position, t, 1)
				if espacio.intersect_ray(q).is_empty():
					marcados[c] = dc["dura"] ; n += 1
			partida.aviso.emit("%d enemigo%s marcado%s" % [ n, "" if n == 1 else "s", "" if n == 1 else "s"])
	habilidad_espera = dc["espera"]
	Sonido.reproducir("recarga", global_position, -8.0, 0.6)
func aparecer(p: Vector3) -> void:
	global_position = p
	velocity = Vector3.ZERO
func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED and not DisplayServer.is_touchscreen_available():
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
		return
	if e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		mirar(e.relative * sensibilidad * Juego.sensibilidad * ( 0.55 if arma.apuntando else 1.0))
	if e is InputEventKey and e.pressed and e.keycode == KEY_ESCAPE:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	if e is InputEventKey and e.pressed and not e.echo and e.physical_keycode == KEY_F:
		usar_habilidad()
func mirar(d: Vector2) -> void:
	mirar_y -= d.x
	mirar_x = clamp(mirar_x - d.y, deg_to_rad(-88), deg_to_rad(88))
var _traba_t: = 0.0
var _traba_p: = Vector3.INF
var destrabes: = 0
# si queda calzado en el aire entre dos cosas (ni pisa ni cae), lo devuelve al lugar caminable más cercano
func _destrabar(dt: float) -> void:
	if not vivo or is_on_floor() or en_escala or not is_nan(agua) or global_position.distance_to(_traba_p) > 0.04:
		_traba_t = 0.0
		_traba_p = global_position
		return
	_traba_t += dt
	if _traba_t < 0.7: return
	_traba_t = 0.0
	var q: = NavigationServer3D.map_get_closest_point(get_world_3d().navigation_map, global_position)
	if q != Vector3.ZERO and q.distance_to(global_position) < 4.0:
		global_position = q + Vector3(0, 0.1, 0)
		velocity = Vector3.ZERO
		destrabes += 1
# Saltar por encima de una baranda: la del borde de afuera (del otro lado no hay cubierta) no se puede.
var _pasa: = { }
func _pasar_baranda(dir: Vector3) -> bool:
	var h: = Vector3(dir.x, 0, dir.z)
	if h.length() < 0.2: h = - global_basis.z
	h = h.normalized()
	var esp: = get_world_3d().direct_space_state
	var pies: = global_position
	var r: = { }
	for y in [0.35, 0.65, 0.92]:
		var q: = PhysicsRayQueryParameters3D.create(pies + Vector3(0, y, 0), pies + Vector3(0, y, 0) + h * 1.0, 8)
		r = esp.intersect_ray(q)
		if not r.is_empty(): break
	if r.is_empty(): return false
	var n: Vector3 = - Vector3(r["normal"].x, 0, r["normal"].z)
	if n.length() < 0.5: return false
	n = n.normalized()
	if n.dot(h) < 0.35: return false
	var pb: Vector3 = r["position"]
	var q2: = PhysicsRayQueryParameters3D.create(Vector3(pb.x, pies.y + 2.1, pb.z) + n * 0.06, Vector3(pb.x, pies.y + 0.1, pb.z) + n * 0.06, 8)
	var t: = esp.intersect_ray(q2)
	if t.is_empty(): return false
	var alto: float = t["position"].y - pies.y
	if alto > 1.45: return false
	var b: = Vector3(pb.x, 0, pb.z) + n * 0.62
	var paso_y: float = t["position"].y + 0.12
	# nada sólido (ni otra baranda) justo por encima
	var q3: = PhysicsRayQueryParameters3D.create(Vector3(pies.x, paso_y + 0.35, pies.z), Vector3(b.x, paso_y + 0.35, b.z), 9)
	if not esp.intersect_ray(q3).is_empty(): return false
	# del otro lado tiene que haber cubierta, no agua
	var q4: = PhysicsRayQueryParameters3D.create(Vector3(b.x, paso_y + 0.3, b.z), Vector3(b.x, 0.3, b.z), 1)
	var piso: = esp.intersect_ray(q4)
	if piso.is_empty() or piso["position"].y < 1.0 or piso["normal"].y < 0.6: return false
	b.y = maxf(piso["position"].y + 0.04, pies.y - 0.25)
	var ps: = PhysicsShapeQueryParameters3D.new()
	ps.shape = forma.shape
	ps.transform = Transform3D(Basis(), b + forma.position + Vector3(0, 0.06, 0))
	ps.collision_mask = 9
	ps.margin = -0.03
	ps.exclude = [get_rid()]
	if not esp.intersect_shape(ps, 1).is_empty(): return false
	_pasa = { "a": pies, "b": b, "y": maxf(paso_y - 0.55, maxf(pies.y, b.y) + 0.15), "t": 0.0, "n": n }
	velocity = Vector3.ZERO
	tactil_saltar = false
	_pisada(pies, -6.0, 0.8)
	return true
func _physics_process(dt: float) -> void:
	if not _pasa.is_empty():
		_pasa["t"] += dt / 0.36
		var u: = clampf(float(_pasa["t"]), 0.0, 1.0)
		var p1: Vector3 = (_pasa["a"] as Vector3).lerp(_pasa["b"], smoothstep(0.0, 1.0, u))
		var base_y: = lerpf(_pasa["a"].y, _pasa["b"].y, u)
		p1.y = base_y + (float(_pasa["y"]) - (float(_pasa["a"].y) + float(_pasa["b"].y)) * 0.5) * sin(u * PI)
		global_position = p1
		rotation.y = mirar_y
		cabeza.rotation.x = mirar_x
		velocity = Vector3.ZERO
		_salto_antes = true
		if u >= 1.0 or not vivo:
			velocity = (_pasa["n"] as Vector3) * 3.0
			_pasa = { }
		return
	_destrabar(dt)
	# red de seguridad: nadie se cae del mapa
	if global_position.y < 0.4:
		var seg: = NavigationServer3D.map_get_closest_point(get_world_3d().navigation_map, Vector3(global_position.x, maxf(global_position.y, 1.4), global_position.z))
		if seg != Vector3.ZERO: global_position = seg + Vector3(0, 0.15, 0); velocity = Vector3.ZERO
	if partida and partida.p.has(cid):
		vida = partida.p[cid]["vida"]
	adrenalina = maxf(0.0, adrenalina - dt)
	carrera = maxf(0.0, carrera - dt)
	habilidad_espera = maxf(0.0, habilidad_espera - dt)
	for c in marcados.keys():
		marcados[c] -= dt
		if marcados[c] <= 0.0: marcados.erase(c)
	if _sacudida > 0.0:
		_sacudida = maxf(0.0, _sacudida - dt * 1.8)
		rebote += Vector2(randf_range(-1, 1), randf_range(-1, 1)) * _sacudida * 0.02
	_aturdido = maxf(0.0, _aturdido - dt)
	_salto_pared = maxf(0.0, _salto_pared - dt)
	if _aturdido > 0.0:
		var tt: = Time.get_ticks_msec() / 1000.0
		rebote += Vector2(sin(tt * 2.3), sin(tt * 1.7)) * 0.004 * minf(1.0, _aturdido)
	if _rayos_t > 0.0 and vivo:
		_rayos_t -= dt
		_rayos_tick -= dt
		if _rayos_tick <= 0.0:
			_rayos_tick = 0.2
			var mano: = camara.global_position - camara.global_basis.y * 0.25 + camara.global_basis.x * 0.2 - camara.global_basis.z * 0.4
			partida.rayos(cid, mano, - camara.global_basis.z)
	if not vivo:
		_muerto_t += dt
		cabeza.position.y = lerpf(cabeza.position.y, 0.35, minf(1.0, dt * 4.0))
		cabeza.rotation.z = lerpf(cabeza.rotation.z, 0.6, minf(1.0, dt * 3.0))
		if is_instance_valid(matador) and _muerto_t > 0.4:
			var d: = (matador.global_position + Vector3(0, 1.3, 0)) - camara.global_position
			var yaw: = atan2(-d.x, -d.z)
			var pitch: = atan2(d.y, Vector2(d.x, d.z).length())
			mirar_y = lerp_angle(mirar_y, yaw, minf(1.0, dt * 3.0))
			mirar_x = lerpf(mirar_x, pitch, minf(1.0, dt * 3.0))
			rotation.y = mirar_y
			cabeza.rotation.x = mirar_x
			cabeza.rotation.z = lerpf(cabeza.rotation.z, 0.0, minf(1.0, dt * 2.0))
		if not is_on_floor(): velocity.y -= GRAVEDAD * dt
		velocity.x = 0 ; velocity.z = 0
		move_and_slide()
		return
	accion_presionada = Input.is_physical_key_pressed(KEY_E) or tactil_accion
	var mv: = entrada_mover
	if mv == Vector2.ZERO:
		mv = Vector2(
			float(Input.is_physical_key_pressed(KEY_D)) - float(Input.is_physical_key_pressed(KEY_A)),
			float(Input.is_physical_key_pressed(KEY_S)) - float(Input.is_physical_key_pressed(KEY_W)))
	if mv.length() > 1.0:
		mv = mv.normalized()
	var quiere_agachar: = Input.is_physical_key_pressed(KEY_SHIFT) or Input.is_physical_key_pressed(KEY_CTRL) or tactil_agachar
	var corre: = (Input.is_physical_key_pressed(KEY_SHIFT) and not Input.is_physical_key_pressed(KEY_CTRL) or tactil_correr) and mv.y < -0.5
	quiere_agachar = Input.is_physical_key_pressed(KEY_CTRL) or Input.is_physical_key_pressed(KEY_C) or tactil_agachar
	_agachar(quiere_agachar, dt)
	var vel: = VEL_AGACHADO * (1.5 if Juego.tiene("pies") else 1.0) if agachado else(VEL_CORRER if corre and not arma.apuntando else VEL_CAMINAR)
	if arma.apuntando:
		vel *= 0.5 if arma.dw().get("telescopica", false) else 0.75
	vel *= float(Clases.dato(clase)["vel"]) * ( 1.15 if adrenalina > 0.0 else 1.0) * ( 1.45 if carrera > 0.0 else 1.0)
	if Juego.tiene("maratonista"): vel *= 1.09
	if _aturdido > 0.0: vel *= 0.45
	var nadando: = not is_nan(agua) and global_position.y + 0.9 < agua
	if nadando: vel *= 0.55
	if arma.bloqueando and arma.dw()["especial"] == "escudo": vel *= 0.6
	rotation.y = mirar_y + rebote.x
	cabeza.rotation.x = mirar_x + rebote.y
	rebote = rebote.lerp(Vector2.ZERO, min(1.0, dt * 9.0))
	var dir: = ( transform.basis * Vector3(mv.x, 0, mv.y))
	dir.y = 0
	var arriba_esc: Vector3 = en_escala.get_meta("arriba") if en_escala else Vector3.ZERO
	var en_lo_alto: = en_escala != null and is_on_floor() and global_position.y > arriba_esc.y - 0.3
	# al pie de la escala solo se trepa mirándola: pasar al lado ya no te sube
	var de_frente: = true
	if en_escala and is_on_floor() and not en_lo_alto:
		var pie: Vector3 = en_escala.get_meta("abajo")
		var cara: = pie - en_escala.global_position
		cara.y = 0
		var frente: = - transform.basis.z
		frente.y = 0
		var rel: = global_position - en_escala.global_position
		rel.y = 0
		if cara.length() > 0.05:
			var nn: = cara.normalized()
			var lateral: = absf(rel.dot(Vector3(-nn.z, 0, nn.x)))
			de_frente = frente.normalized().dot(-nn) > 0.6 and lateral < 0.4
	if en_escala and de_frente and(mv.y < -0.3 or mv.y > 0.3) and not (en_lo_alto and (mv.y < 0 if mirar_x > -0.6 else mv.y > 0)):
		var sube: = mv.y < 0 if mirar_x > -0.6 else mv.y > 0
		velocity = Vector3(dir.x * 0.6, ( 3.2 if sube else -3.2), dir.z * 0.6)
		var arriba: Vector3 = en_escala.get_meta("arriba")
		if sube and global_position.y > arriba.y - 0.05:
			global_position = arriba + Vector3(0, 0.05, 0)
			velocity = Vector3.ZERO
		move_and_slide()
		return
	var objetivo: = dir * vel
	var acel: = 12.0 if is_on_floor() else 3.0
	_sin_control = maxf(0.0, _sin_control - dt)
	if _sin_control > 0.0: acel = 0.8
	velocity.x = move_toward(velocity.x, objetivo.x, acel * vel * dt)
	velocity.z = move_toward(velocity.z, objetivo.z, acel * vel * dt)
	var salta: = Input.is_physical_key_pressed(KEY_SPACE) or tactil_saltar
	if nadando:
		# nadando: flota con la cabeza afuera; saltar impulsa hacia arriba, agacharse bucea
		var meta_y: = -2.0 if quiere_agachar else clampf((agua - 1.42 - global_position.y) * 1.8, -1.4, 1.4)
		velocity.y = lerpf(velocity.y, meta_y, minf(1.0, dt * 3.0))
		if salta and not _salto_antes: velocity.y = 3.4
	elif salta and not _salto_antes and _aturdido <= 0.0 and _pasar_baranda(dir): return
	elif not is_on_floor():
		velocity.y -= GRAVEDAD * dt
		if salta and not _salto_antes and (Clases.dato(clase)["pared"] or Juego.tiene("trepador")) and is_on_wall() and _salto_pared <= 0.0:
			var n: = get_wall_normal()
			velocity = n * 6.5 + Vector3.UP * SALTO * 1.05 + Vector3(velocity.x, 0, velocity.z) * 0.4
			_salto_pared = 0.35
			tactil_saltar = false
			_pisada(global_position, -4.0, 0.8)
	elif salta and _aturdido <= 0.0:
		velocity.y = SALTO
		tactil_saltar = false
	_salto_antes = salta
	if _empuje != Vector3.ZERO:
		velocity += _empuje
		if Vector2(_empuje.x, _empuje.z).length() > 3.0: _sin_control = 0.45
		_empuje = Vector3.ZERO
		if velocity.y > 0.5: global_position.y += 0.05
	move_and_slide()
	var h: = Vector2(velocity.x, velocity.z).length()
	if is_on_floor() and h > 0.5:
		var antes: = floori(paso_t / PI)
		paso_t += dt * h * 1.6
		if floori(paso_t / PI) != antes and carrera <= 0.0:
			_pisada(global_position, -14.0 if agachado else(-6.0 if h > VEL_CAMINAR + 0.5 else -10.0), 0.95)
	var bob: float = sin(paso_t * 2.0) * 0.025 * clampf(h / VEL_CAMINAR, 0.0, 1.4) * ( 0.25 if arma.apuntando else 1.0)
	cabeza.position.y = lerp(cabeza.position.y, ( OJOS - 0.55 if agachado else OJOS) + bob, min(1.0, dt * 14.0))
	arma.balanceo = Vector2(cos(paso_t) * 0.012, absf(sin(paso_t)) * 0.01) * clampf(h / VEL_CAMINAR, 0.0, 1.4)
	if global_position.y < 0.5 and partida:
		partida.danar(cid, 1000.0, -1, global_position, false)
func _agachar(quiere: bool, dt: float) -> void:
	if quiere == agachado:
		return
	if not quiere:
		var q: = PhysicsShapeQueryParameters3D.new()
		var cap: = CapsuleShape3D.new()
		cap.radius = 0.3
		cap.height = ALTURA
		q.shape = cap
		q.transform = Transform3D(Basis(), global_position + Vector3(0, ALTURA * 0.5 + 0.05, 0))
		q.collision_mask = 1
		if not get_world_3d().direct_space_state.intersect_shape(q, 1).is_empty():
			return
	agachado = quiere
	var cap2: = forma.shape as CapsuleShape3D
	cap2.height = ALTURA * ( 0.62 if agachado else 1.0)
	forma.position.y = cap2.height * 0.5


func _pisada(p: Vector3, vol: float, tono: float) -> void:
	if Juego.tiene("pies"): vol -= 16.0
	var dn: Node = get_tree().current_scene.get_node_or_null("Dano")
	if dn: dn.paso(p, vol, tono)
	else: Sonido.reproducir("paso", p, vol, tono)
