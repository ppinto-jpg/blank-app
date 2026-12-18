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
func _ready() -> void:
collision_layer = 2
collision_mask = 1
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
func ojos() -> Vector3:
return global_position + Vector3(0, 0.95 if soldado.agachado else 1.55, 0)
func pecho() -> Vector3:
return global_position + Vector3(0, 0.75 if soldado.agachado else 1.25, 0)
func reaparecer(p: Vector3) -> void:
global_position = p
velocity = Vector3.ZERO
vivo = true
balas = CARGADOR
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
if not vivo or partida == null or partida.terminada:
if not is_on_floor():
velocity.y -= GRAVEDAD * dt
move_and_slide()
return
_percibir_t -= dt
if _percibir_t <= 0.0:
_percibir_t = 0.18 + randf() * 0.06
_percibir()
var deseo: = Vector3.ZERO
var rapido: = true
var mirar_a: = Vector3.INF
if _recarga > 0.0:
_recarga -= dt
if _recarga <= 0.0: balas = CARGADOR
if enemigo != -1 and _ve:
var t: Vector3 = partida.pecho_de(enemigo)
mirar_a = t
_vio_en = t
_combatir(dt, t)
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
else:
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
collision_mask = 1
else:
collision_mask = 0
velocity = a.normalized() * 2.6
global_position += velocity * dt
soldado.velocidad = 0.0
return
deseo.y = 0.0
var vel: = VEL_TROTE if rapido else VEL_CAMINA
if soldado.agachado: vel = 1.2
var obj: = deseo.normalized() * vel if deseo.length() > 0.15 else Vector3.ZERO
velocity.x = move_toward(velocity.x, obj.x, 18.0 * dt)
velocity.z = move_toward(velocity.z, obj.z, 18.0 * dt)
if not is_on_floor(): velocity.y -= GRAVEDAD * dt
else: velocity.y = minf(velocity.y, 0.0)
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
Sonido.reproducir("paso", global_position, -10.0 if h > 3.0 else -14.0, 0.92)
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
func _combatir(dt: float, t: Vector3) -> void:
if _reaccion > 0.0:
_reaccion -= dt
return
if _recarga > 0.0: return
if balas <= 0:
_recarga = 2.3
return
_cadencia -= dt
if _cadencia > 0.0: return
if _rafaga <= 0:
_rafaga = randi_range(3, 7)
_cadencia = randf_range(0.25, 0.7)
return
_rafaga -= 1
balas -= 1
disparos += 1
_cadencia = 0.11
soldado.disparo_visual()
var o: = ojos()
Sonido.reproducir("fusil_disparo", o, -3.0, 0.98)
partida.ruido_disparo(cid, o)
var dist: = o.distance_to(t)
var vel_e: float = partida.velocidad_de(enemigo)
var mov: = Vector2(velocity.x, velocity.z).length()
var p: float = ( 0.5 - dist * 0.009 - vel_e * 0.025 - mov * 0.03) * dif["punteria"]
p = clampf(p, 0.05, 0.7)
if randf() < p:
aciertos += 1
var cabeza: bool = randf() < 0.1 * float(dif["punteria"])
var dano: float = ( 95.0 if cabeza else randf_range(20.0, 30.0)) * dif["dano"]
if dist > 40.0: dano *= 0.8
partida.danar(enemigo, dano, cid, t, cabeza)
else:
var err: = t + Vector3(randf_range(-1, 1), randf_range(-0.5, 0.9), randf_range(-1, 1))
var q: = PhysicsRayQueryParameters3D.create(o, o + ( err - o).normalized() * 70.0, 1)
var h: = get_world_3d().direct_space_state.intersect_ray(q)
if h:
partida.marca_bala(h.position, h.normal)
if(h.position as Vector3).distance_to(t) < 4.0:
	Sonido.reproducir("impacto_chapa", h.position, -7.0)
