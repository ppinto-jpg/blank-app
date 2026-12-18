class_name Remoto
extends CharacterBody3D
var cid: = -1
var nombre: = ""
var color: = Color.WHITE
var soldado: Soldado
var vivo: = true
var _pos: = Vector3.ZERO
var _yaw: = 0.0
var _pitch: = 0.0
var _vel: = 0.0
var _agachado: = false
var _primera: = true
var disparos: = 0
var cartel: Label3D
func _ready() -> void:
collision_layer = 2
collision_mask = 0
var cs: = CollisionShape3D.new()
var cap: = CapsuleShape3D.new()
cap.radius = 0.32
cap.height = 1.78
cs.shape = cap
cs.position.y = 0.89
add_child(cs)
set_meta("cid", cid)
_vestir()
cartel = Label3D.new()
cartel.text = nombre
cartel.font_size = 40
cartel.position.y = 2.15
cartel.billboard = BaseMaterial3D.BILLBOARD_ENABLED
cartel.modulate = color
cartel.outline_size = 8
add_child(cartel)
func _vestir() -> void:
if soldado: soldado.queue_free()
soldado = Soldado.new()
soldado.color_equipo = color
add_child(soldado)
func pecho() -> Vector3:
return global_position + Vector3(0, 0.75 if _agachado else 1.25, 0)
func recibir_estado(pos: Vector3, yaw: float, pitch: float, vel: float, agach: bool) -> void:
if _primera or pos.distance_to(global_position) > 6.0:
global_position = pos
_primera = false
_pos = pos ; _yaw = yaw ; _pitch = pitch ; _vel = vel ; _agachado = agach
func _process(dt: float) -> void:
if not vivo: return
var antes: = global_position
global_position = global_position.lerp(_pos, minf(1.0, dt * 12.0))
rotation.y = lerp_angle(rotation.y, _yaw, minf(1.0, dt * 14.0))
velocity = ( global_position - antes) / maxf(dt, 0.001)
soldado.velocidad = _vel
soldado.agachado = _agachado
soldado.inclinacion = _pitch
func disparo() -> void:
if not vivo: return
soldado.disparo_visual()
Sonido.reproducir("fusil_disparo", pecho(), -3.0, 0.98)
func morir() -> void:
vivo = false
collision_layer = 0
cartel.visible = false
soldado.morir()
func reaparecer(pos: Vector3) -> void:
vivo = true
collision_layer = 2
cartel.visible = true
_vestir()
_primera = true
recibir_estado(pos, _yaw, 0.0, 0.0, false)
