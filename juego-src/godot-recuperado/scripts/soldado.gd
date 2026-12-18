class_name Soldado
extends Node3D
const MODELO: = preload("res://assets/personajes/soldado.glb")
const FUSIL: = preload("res://assets/armas/fusil.glb")
const PISTOLA: = preload("res://assets/armas/pistola.glb")
const HUESOS_BRAZOS: = [ "DEF-shoulder", "DEF-upper_arm", "DEF-forearm", "DEF-hand", "DEF-f_", "DEF-thumb"]
@export var primera_persona: = false
@export var color_equipo: = Color(0.85, 0.85, 0.85)
var modelo: Node3D
var esqueleto: Skeleton3D
var animador: AnimationPlayer
var arbol: AnimationTree
var fusil: Node3D
var cargador: Node3D
var pistola: Node3D
var arma_actual: = "fusil"
var soporte: Node3D
var obj_der: Node3D
var obj_izq: Node3D
var ik: TwoBoneIK3D
var polos: Array[Node3D] = []
var giro: CopyTransformModifier3D
const MANO: = { "R": [ Vector3(-0.28, 0.24, -0.93), Vector3(-1.0, 0.0, 0.1)], "L": [ Vector3(0.45, 0.12, -0.88), Vector3(0.25, 0.97, 0.0)] }
var _palma_local: = { }
var velocidad: = 0.0
var agachado: = false
var en_el_aire: = false
var muerto: = false
var inclinacion: = 0.0
var _mezcla_agachado: = 0.0
var _pecho: = -1
const EN_CAMARA: = Vector3(0.06, -1.6, -0.02)
const GIRO_CAMARA: = -0.5
const EN_PECHO: = Vector3(0.13, -0.06, 0.3)
func _ready() -> void:
modelo = MODELO.instantiate()
add_child(modelo)
modelo.rotation.y = PI
esqueleto = modelo.find_children("*", "Skeleton3D", true, false)[0]
animador = modelo.find_children("*", "AnimationPlayer", true, false)[0]
_materiales()
_arbol_de_animacion()
_armar_fusil()
_ik()
if primera_persona:
for m in esqueleto.get_children():
if m is MeshInstance3D:
	(m as MeshInstance3D).visible = m.name in["Guantes", "Campera", "Brazalete"]
	(m as MeshInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
func _materiales() -> void:
var cr: Texture = load("res://assets/buque/detalle_cr.png")
var nm: Texture = load("res://assets/buque/detalle_n.png")
var sh: Shader = load("res://shaders/tela.gdshader")
var colores: = {
"Pantalon": [ Color(0.32, 0.3, 0.24), 0.9, 7, 12.0],
"Campera": [ Color(0.27, 0.3, 0.24).lerp(color_equipo, 0.12), 0.88, 7, 12.0],
"Chaleco": [ Color(0.16, 0.17, 0.15), 0.8, 7, 10.0],
"Bolsillo0": [ Color(0.16, 0.17, 0.15), 0.8, 7, 10.0], "Bolsillo1": [ Color(0.16, 0.17, 0.15), 0.8, 7, 10.0],
"Bolsillo2": [ Color(0.16, 0.17, 0.15), 0.8, 7, 10.0], "Bolsillo3": [ Color(0.16, 0.17, 0.15), 0.8, 7, 10.0],
"Pasamontanas": [ Color(0.09, 0.09, 0.1), 0.95, 7, 14.0],
"Guantes": [ Color(0.075, 0.075, 0.075), 0.62, 1, 4.0],
"Botas": [ Color(0.1, 0.09, 0.08), 0.5, 1, 3.0],
"Casco": [ Color(0.3, 0.31, 0.26), 0.72, 4, 2.0],
"Brazalete": [ color_equipo, 0.75, 7, 10.0],
"Cinturon": [ Color(0.06, 0.06, 0.06), 0.8, 7, 10.0], "Radio": [ Color(0.06, 0.06, 0.06), 0.6, 5, 3.0],
"Correa": [ Color(0.05, 0.05, 0.05), 0.8, 7, 10.0], "Hebilla": [ Color(0.3, 0.31, 0.26), 0.5, 5, 3.0],
}
for m in esqueleto.get_children():
if not m is MeshInstance3D: continue
var mi: = m as MeshInstance3D
if mi.name == "Antiparras":
var g: = StandardMaterial3D.new()
g.albedo_color = Color(0.04, 0.05, 0.06)
g.roughness = 0.06
g.metallic = 0.4
mi.material_override = g
continue
var c: Array = colores.get(String(mi.name), [ Color(0.3, 0.3, 0.3), 0.8, 7, 4.0])
var sm: = ShaderMaterial.new()
sm.shader = sh
sm.set_shader_parameter("color", c[0])
sm.set_shader_parameter("rugosidad", c[1])
sm.set_shader_parameter("capa", c[2])
sm.set_shader_parameter("escala", c[3])
sm.set_shader_parameter("detalle_cr", cr)
sm.set_shader_parameter("detalle_n", nm)
mi.material_override = sm
func _arbol_de_animacion() -> void:
arbol = AnimationTree.new()
modelo.add_child(arbol)
arbol.anim_player = arbol.get_path_to(animador)
var bt: = AnimationNodeBlendTree.new()
var pie: = AnimationNodeBlendSpace1D.new()
for par in[["Idle", 0.0], [ "Walk", 1.7], [ "Jog_Fwd", 4.2], [ "Sprint", 7.0]]:
var a: = AnimationNodeAnimation.new() ; a.animation = par[0]
pie.add_blend_point(a, par[1], -1, par[0])
pie.min_space = 0.0 ; pie.max_space = 7.0
var aga: = AnimationNodeBlendSpace1D.new()
for par in[["Crouch_Idle", 0.0], [ "Crouch_Fwd", 2.6]]:
var a: = AnimationNodeAnimation.new() ; a.animation = par[0]
aga.add_blend_point(a, par[1], -1, par[0])
aga.min_space = 0.0 ; aga.max_space = 3.0
bt.add_node("pie", pie)
bt.add_node("aga", aga)
var mezcla: = AnimationNodeBlend2.new()
bt.add_node("agachado", mezcla)
bt.connect_node("agachado", 0, "pie")
bt.connect_node("agachado", 1, "aga")
var aire: = AnimationNodeAnimation.new() ; aire.animation = "Jump"
bt.add_node("salto", aire)
var b_aire: = AnimationNodeBlend2.new()
bt.add_node("aire", b_aire)
bt.connect_node("aire", 0, "agachado")
bt.connect_node("aire", 1, "salto")
var brazos: = AnimationNodeAnimation.new() ; brazos.animation = "Pistol_Idle"
bt.add_node("pose_brazos", brazos)
var arriba: = AnimationNodeBlend2.new()
arriba.filter_enabled = true
for i in esqueleto.get_bone_count():
var n: = esqueleto.get_bone_name(i)
for h in HUESOS_BRAZOS:
if n.begins_with(h):
	arriba.set_filter_path(NodePath("Rig/Skeleton3D:" + n), true)
bt.add_node("brazos", arriba)
bt.connect_node("brazos", 0, "aire")
bt.connect_node("brazos", 1, "pose_brazos")
bt.connect_node("output", 0, "brazos")
arbol.tree_root = bt
arbol.active = true
arbol.set("parameters/brazos/blend_amount", 1.0)
func _armar_fusil() -> void:
fusil = FUSIL.instantiate()
cargador = fusil.find_child("Cargador", true, false)
if primera_persona:
soporte = Node3D.new()
add_child(soporte)
else:
soporte = Node3D.new()
add_child(soporte)
_pecho = esqueleto.find_bone("DEF-spine.003")
soporte.add_child(fusil)
if primera_persona:
pistola = PISTOLA.instantiate()
pistola.visible = false
soporte.add_child(pistola)
obj_der = Node3D.new() ; fusil.add_child(obj_der)
obj_der.position = Vector3(0.035, -0.07, 0.115)
obj_izq = Node3D.new() ; fusil.add_child(obj_izq)
obj_izq.position = Vector3(-0.03, -0.045, -0.27)
const AGARRE: = {
"fusil": { "der": Vector3(0.035, -0.07, 0.115), "izq": Vector3(-0.03, -0.045, -0.27),
"R": [ Vector3(-0.28, 0.24, -0.93), Vector3(-1.0, 0.0, 0.1)], "L": [ Vector3(0.45, 0.12, -0.88), Vector3(0.25, 0.97, 0.0)] },
"pistola": { "der": Vector3(0.018, -0.07, 0.085), "izq": Vector3(-0.05, -0.085, 0.07),
"R": [ Vector3(-0.25, 0.3, -0.92), Vector3(-1.0, 0.0, 0.1)], "L": [ Vector3(0.75, 0.3, -0.58), Vector3(0.95, 0.25, 0.0)] },
}
func usar(tipo: String) -> void:
if pistola == null or tipo == arma_actual: return
arma_actual = tipo
var nueva: Node3D = pistola if tipo == "pistola" else fusil
fusil.visible = tipo == "fusil"
pistola.visible = tipo == "pistola"
for par in[[obj_der, "der"], [ obj_izq, "izq"]]:
var o: Node3D = par[0]
o.get_parent().remove_child(o)
nueva.add_child(o)
o.position = AGARRE[tipo][par[1]]
for pl in polos:
pl.get_parent().remove_child(pl)
nueva.add_child(pl)
polos[0].position = obj_der.position + Vector3(0.3, -0.5, 0.1)
polos[1].position = obj_izq.position + Vector3(-0.4, -0.5, 0.0)
cargador = nueva.find_child("Cargador", true, false)
var objs: = [ obj_der, obj_izq]
for i in 2:
ik.set_target_node(i, ik.get_path_to(objs[i]))
ik.set_pole_node(i, ik.get_path_to(polos[i]))
giro.set_reference_node(i, giro.get_path_to(objs[i]))
func arma_nodo() -> Node3D:
return pistola if arma_actual == "pistola" else fusil
func _ik() -> void:
ik = TwoBoneIK3D.new()
esqueleto.add_child(ik)
ik.setting_count = 2
var lados: = [ [ "R", obj_der, Vector3(0.6, -1.0, 0.2)], [ "L", obj_izq, Vector3(-0.8, -1.0, 0.0)]]
for i in 2:
var l: String = lados[i][0]
ik.set_root_bone_name(i, "DEF-upper_arm." + l)
ik.set_middle_bone_name(i, "DEF-forearm." + l)
ik.set_end_bone_name(i, "DEF-hand." + l)
ik.set_target_node(i, ik.get_path_to(lados[i][1]))
var polo: = Node3D.new()
(lados[i][1] as Node3D).get_parent().add_child(polo)
polo.position = ( lados[i][1] as Node3D).position + ( lados[i][2] as Vector3) * 0.5
ik.set_pole_node(i, ik.get_path_to(polo))
polos.append(polo)
giro = CopyTransformModifier3D.new()
esqueleto.add_child(giro)
giro.set_setting_count(2)
for i in 2:
var l: String = lados[i][0]
giro.set_apply_bone_name(i, "DEF-hand." + l)
giro.set_reference_type(i, BoneConstraint3D.REFERENCE_TYPE_NODE)
giro.set_reference_node(i, giro.get_path_to(lados[i][1]))
giro.set_copy_position(i, false)
giro.set_copy_rotation(i, true)
giro.set_copy_scale(i, false)
giro.set_relative(i, false)
giro.set_additive(i, false)
var rest: = esqueleto.get_bone_global_rest(esqueleto.find_bone("DEF-hand." + l))
_palma_local[l] = ( rest.basis.inverse() * Vector3.DOWN).normalized()
func _orientar_manos() -> void:
for par in[["R", obj_der], [ "L", obj_izq]]:
var l: String = par[0]
var base: = arma_nodo().global_basis
var dedos: Vector3 = base * ( AGARRE[arma_actual][l][0] as Vector3).normalized()
var palma: Vector3 = base * ( AGARRE[arma_actual][l][1] as Vector3).normalized()
palma = ( palma - dedos * palma.dot(dedos)).normalized()
var y_l: = Vector3.UP
var p_l: Vector3 = _palma_local[l]
p_l = ( p_l - y_l * p_l.dot(y_l)).normalized()
var local: = Basis(y_l, p_l, y_l.cross(p_l))
var mundo: = Basis(dedos, palma, dedos.cross(palma))
(par[1] as Node3D).global_basis = mundo * local.inverse()
func _process(dt: float) -> void:
if muerto: return
_orientar_manos()
if _fogonazo and _fogonazo.visible:
_fogonazo_t -= dt
if _fogonazo_t <= 0.0: _fogonazo.visible = false
_mezcla_agachado = move_toward(_mezcla_agachado, 1.0 if agachado else 0.0, dt * 6.0)
arbol.set("parameters/pie/blend_position", velocidad)
arbol.set("parameters/aga/blend_position", velocidad)
arbol.set("parameters/agachado/blend_amount", _mezcla_agachado)
arbol.set("parameters/aire/blend_amount", 1.0 if en_el_aire else 0.0)
if not primera_persona and _pecho >= 0:
var pecho: = modelo.transform * esqueleto.transform * esqueleto.get_bone_global_pose(_pecho).origin
var base: = Basis(Vector3.RIGHT, inclinacion * 0.8)
soporte.position = pecho + Vector3(EN_PECHO.x, EN_PECHO.y, - EN_PECHO.z)
soporte.basis = base
func morir() -> void:
if muerto: return
muerto = true
arbol.active = false
ik.active = false
animador.play("Death01")
var t: = soporte.global_transform
soporte.get_parent().remove_child(soporte)
get_tree().current_scene.add_child(soporte)
soporte.global_transform = t
var tw: = create_tween()
tw.tween_property(soporte, "global_position", soporte.global_position + Vector3(0, -1.2, 0), 0.5).set_ease(Tween.EASE_IN)
var s: = soporte
get_tree().create_timer(8.0).timeout.connect(func(): if is_instance_valid(s): s.queue_free())
var _fogonazo: MeshInstance3D
var _fogonazo_t: = 0.0
func disparo_visual() -> void:
if _fogonazo == null:
var boca: Node3D = fusil.find_child("Boca", true, false)
_fogonazo = MeshInstance3D.new()
var q: = QuadMesh.new() ; q.size = Vector2(0.22, 0.22)
_fogonazo.mesh = q
var fm: = StandardMaterial3D.new()
fm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
fm.albedo_color = Color(1.0, 0.75, 0.35)
fm.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
fm.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
_fogonazo.material_override = fm
_fogonazo.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
boca.add_child(_fogonazo)
_fogonazo.position = Vector3(0, 0, -0.08)
_fogonazo.visible = true
_fogonazo.rotation.z = randf() * TAU
_fogonazo_t = 0.04
func recibir(pos: Vector3, dir: Vector3) -> void:
if has_meta("patrulla"):
get_meta("patrulla").herir(self, pos, dir)
elif not muerto:
morir()
