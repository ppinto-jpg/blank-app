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
var agachado: = false
var en_escala: Area3D = null
var paso_t: = 0.0
var vida: = 100.0
var rebote: = Vector2.ZERO
func _ready() -> void:
collision_layer = 2
collision_mask = 1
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
func herido(cuanto: float, desde: Vector3) -> void:
dolor = clampf(dolor + cuanto / 40.0, 0.0, 1.0)
var lado: = signf((desde - global_position).dot(global_basis.x))
mirar_y += lado * 0.012
mirar_x += 0.008
func morir() -> void:
vivo = false
_muerto_t = 0.0
arma.visible = false
velocity = Vector3.ZERO
func reaparecer_en(pos: Vector3) -> void:
global_position = pos
velocity = Vector3.ZERO
vivo = true
arma.visible = true
arma.municion = { "fusil": [ 30, maxi(120, arma.municion["fusil"][1])], "pistola": [ 15, maxi(60, arma.municion["pistola"][1])] }
arma.cargador = arma.municion[arma.tipo][0]
arma.reserva = arma.municion[arma.tipo][1]
cabeza.rotation.z = 0.0
mirar_y = atan2(pos.x, 0.0) if absf(pos.x) > 5.0 else mirar_y
dolor = 0.0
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
func mirar(d: Vector2) -> void:
mirar_y -= d.x
mirar_x = clamp(mirar_x - d.y, deg_to_rad(-88), deg_to_rad(88))
func _physics_process(dt: float) -> void:
if partida and partida.p.has(cid):
vida = partida.p[cid]["vida"]
var d: Dictionary = partida.p[cid]
if vivo and d["vida"] < 100.0 and Time.get_ticks_msec() / 1000.0 - d["ultimo_dano"] > 5.0:
d["vida"] = minf(100.0, d["vida"] + 22.0 * dt)
if not vivo:
_muerto_t += dt
cabeza.position.y = lerpf(cabeza.position.y, 0.35, minf(1.0, dt * 4.0))
cabeza.rotation.z = lerpf(cabeza.rotation.z, 0.6, minf(1.0, dt * 3.0))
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
var corre: = Input.is_physical_key_pressed(KEY_SHIFT) and not Input.is_physical_key_pressed(KEY_CTRL) and mv.y < -0.5
quiere_agachar = Input.is_physical_key_pressed(KEY_CTRL) or Input.is_physical_key_pressed(KEY_C) or tactil_agachar
_agachar(quiere_agachar, dt)
var vel: = VEL_AGACHADO if agachado else(VEL_CORRER if corre and not arma.apuntando else VEL_CAMINAR)
if arma.apuntando:
vel *= 0.65
rotation.y = mirar_y + rebote.x
cabeza.rotation.x = mirar_x + rebote.y
rebote = rebote.lerp(Vector2.ZERO, min(1.0, dt * 9.0))
var dir: = ( transform.basis * Vector3(mv.x, 0, mv.y))
dir.y = 0
if en_escala and(mv.y < -0.3 or mv.y > 0.3):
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
velocity.x = move_toward(velocity.x, objetivo.x, acel * vel * dt)
velocity.z = move_toward(velocity.z, objetivo.z, acel * vel * dt)
if not is_on_floor():
velocity.y -= GRAVEDAD * dt
elif Input.is_physical_key_pressed(KEY_SPACE) or tactil_saltar:
velocity.y = SALTO
tactil_saltar = false
move_and_slide()
var h: = Vector2(velocity.x, velocity.z).length()
if is_on_floor() and h > 0.5:
var antes: = floori(paso_t / PI)
paso_t += dt * h * 1.6
if floori(paso_t / PI) != antes:
Sonido.reproducir("paso", global_position, -14.0 if agachado else(-6.0 if h > VEL_CAMINAR + 0.5 else -10.0), 0.95)
var bob: float = sin(paso_t * 2.0) * 0.025 * clampf(h / VEL_CAMINAR, 0.0, 1.4)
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
