class_name Colisiones
extends RefCounted
static func construir(padre: Node3D, d: Dictionary) -> void:
var cuerpo: = StaticBody3D.new()
cuerpo.name = "ColisionesBuque"
cuerpo.collision_layer = 1
padre.add_child(cuerpo)
for w in d.get("walls", []):
var b: Array = w["b"]
_caja(cuerpo, Vector3(b[0], b[2], b[4]), Vector3(b[1], b[3], b[5]))
for f in d.get("floors", []):
var b: Array = f["b"]
var y: float = f["y"]
var t: float = max(0.08, float(f.get("t", 0.12)))
_caja(cuerpo, Vector3(b[0], y - t, b[2]), Vector3(b[1], y, b[3]))
for r in d.get("ramps", []):
_rampa(cuerpo, Vector3(r["a"][0], r["a"][1], r["a"][2]), Vector3(r["b"][0], r["b"][1], r["b"][2]), float(r["w"]))
var escalas: = Node3D.new()
escalas.name = "Escalas"
padre.add_child(escalas)
for l in d.get("ladders", []):
_escala(escalas, l)
static func _caja(cuerpo: StaticBody3D, mn: Vector3, mx: Vector3) -> void:
var s: = mx - mn
if s.x <= 0.0005 or s.y <= 0.0005 or s.z <= 0.0005:
return
var cs: = CollisionShape3D.new()
var bx: = BoxShape3D.new()
bx.size = s
cs.shape = bx
cs.position = ( mn + mx) * 0.5
cuerpo.add_child(cs)
static func _rampa(cuerpo: StaticBody3D, a: Vector3, b: Vector3, media_ancho: float) -> void:
var dir: = b - a
var largo: = dir.length()
if largo < 0.1:
return
var cs: = CollisionShape3D.new()
var bx: = BoxShape3D.new()
bx.size = Vector3(media_ancho * 2.0, 0.12, largo)
cs.shape = bx
var f: = dir.normalized()
var lado: = f.cross(Vector3.UP).normalized()
var arriba: = lado.cross(f).normalized()
cs.basis = Basis(lado, arriba, - f)
cs.position = ( a + b) * 0.5 - arriba * 0.06
cuerpo.add_child(cs)
static func _escala(padre: Node3D, l: Dictionary) -> void:
var low: Array = l["low"]
var high: Array = l["high"]
var c: Array = l["c"] if l["c"] != null else low
var area: = Area3D.new()
area.name = "Escala"
area.collision_layer = 4
area.collision_mask = 0
area.monitorable = true
area.set_meta("arriba", Vector3(high[0], high[1], high[2]))
area.set_meta("abajo", Vector3(low[0], low[1], low[2]))
area.set_meta("titulo", l.get("t", ""))
var cs: = CollisionShape3D.new()
var bx: = BoxShape3D.new()
var y0: float = min(low[1], high[1])
var y1: float = max(low[1], high[1])
bx.size = Vector3(1.0, y1 - y0 + 1.6, 1.0)
cs.shape = bx
area.position = Vector3(c[0], ( y0 + y1) * 0.5 + 0.6, c[2])
area.add_child(cs)
padre.add_child(area)
