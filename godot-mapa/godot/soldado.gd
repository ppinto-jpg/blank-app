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
static var AGARRE: = {
	"fusil": { "der": Vector3(0.035, -0.07, 0.115), "izq": Vector3(-0.03, -0.045, -0.27),
		"R": [ Vector3(-0.28, 0.24, -0.93), Vector3(-1.0, 0.0, 0.1)], "L": [ Vector3(0.45, 0.12, -0.88), Vector3(0.25, 0.97, 0.0)] },
	# a dos manos: la derecha empuña y la izquierda la abraza por delante y por abajo, con el pulgar del lado izquierdo
	"pistola": { "der": Vector3(0.03, -0.07, 0.1), "izq": Vector3(-0.05, -0.115, 0.052),
		"R": [ Vector3(-0.2, 0.25, -0.95), Vector3(-1.0, 0.0, 0.1)], "L": [ Vector3(0.35, 0.25, -0.9), Vector3(0.7, 0.7, 0.3)] },
	# una en cada mano
	"uzis": { "der": Vector3(0.03, -0.07, 0.1), "izq": Vector3(-0.31, -0.07, 0.1),
		"R": [ Vector3(-0.2, 0.25, -0.95), Vector3(-1.0, 0.0, 0.1)], "L": [ Vector3(0.2, 0.25, -0.95), Vector3(1.0, 0.0, 0.1)] },
	"sable": { "der": Vector3(0.02, 0.035, 0.085), "izq": Vector3(-0.02, 0.035, -0.035),
		"R": [ Vector3(-0.28, -0.93, -0.24), Vector3(-1.0, 0.1, 0.0)], "L": [ Vector3(0.28, -0.93, -0.24), Vector3(1.0, 0.1, 0.0)] },
}
func usar(tipo: String) -> void:
	if tipo == arma_actual or(pistola == null and tipo == "pistola"): return
	arma_actual = tipo
	var corta: bool = pistola != null and tipo in ["pistola", "uzis"]
	var nueva: Node3D = pistola if corta else fusil
	fusil.visible = not corta
	if pistola: pistola.visible = corta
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
var variante_actual: = "fusil"
var _partes: = { }
var _boca_extra: = { }
var hoja: MeshInstance3D
var escudo_nodo: Node3D
func _padre_de(v: String) -> Node3D:
	var ag: String = Armas.d(v)["agarre"]
	if primera_persona and pistola and ag in["pistola", "mano"]: return pistola
	return fusil
func variante(v: String) -> void:
	variante_actual = v
	if not primera_persona: usar("sable" if Armas.d(v)["agarre"] == "sable" else ("uzis" if v == "uzis" else "fusil"))
	var padre: = _padre_de(v)
	for k in _partes.keys():
		if not is_instance_valid(_partes[k]): _partes.erase(k); _boca_extra.erase(k)
	if not _partes.has(v):
		var r: = Node3D.new()
		padre.add_child(r)
		_construir(v, r)
		_partes[v] = r
	for k in _partes: ( _partes[k] as Node3D).visible = k == v
	var ocultar_base: bool = Armas.es_mano(v) or Armas.d(v)["agarre"] == "sable" or v in["cohete", "ballesta", "bayoneta", "uzis"]
	for base in[fusil, pistola]:
		if base == null: continue
		for m in base.get_children():
			if m is MeshInstance3D: ( m as MeshInstance3D).visible = not ocultar_base
	var c: Node3D = fusil.find_child("Cargador", true, false)
	if c and not ocultar_base: c.visible = not v in["escopeta", "recortada", "bayoneta", "tommy"]
	var en: Node3D = _partes[v].get_node_or_null("Escudo")
	if en: escudo_nodo = en
	hoja = _partes[v].get_node_or_null("Hoja")
var uzi_izq: = false
func boca() -> Node3D:
	if uzi_izq and variante_actual == "uzis": return _partes["uzis"].get_node("BocaIzq")
	if _boca_extra.has(variante_actual): return _boca_extra[variante_actual]
	var padre: = _padre_de(variante_actual)
	return padre.find_child("Boca", true, false)
func _mat(c: Color, metal: float, rugoso: float, brillo: = 0.0) -> StandardMaterial3D:
	var m: = StandardMaterial3D.new() ; m.albedo_color = c ; m.metallic = metal ; m.roughness = rugoso
	if brillo > 0.0:
		m.emission_enabled = true ; m.emission = c ; m.emission_energy_multiplier = brillo
	return m
func _pieza(padre: Node3D, malla: Mesh, mat: Material, pos: Vector3, rot: = Vector3.ZERO, nombre: = "") -> MeshInstance3D:
	var n: = MeshInstance3D.new()
	n.mesh = malla ; n.material_override = mat ; n.position = pos ; n.rotation = rot
	if nombre != "": n.name = nombre
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if primera_persona else GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	padre.add_child(n)
	return n
func _caja(r: Node3D, t: Vector3, mat: Material, pos: Vector3, rot: = Vector3.ZERO, nombre: = "") -> MeshInstance3D:
	var b: = BoxMesh.new() ; b.size = t
	return _pieza(r, b, mat, pos, rot, nombre)
func _tubo(r: Node3D, radio: float, largo: float, mat: Material, centro: Vector3, radio2: = -1.0, rot: = Vector3(PI / 2, 0, 0), nombre: = "") -> MeshInstance3D:
	var c: = CylinderMesh.new() ; c.top_radius = radio ; c.bottom_radius = radio if radio2 < 0.0 else radio2 ; c.height = largo ; c.radial_segments = 12
	return _pieza(r, c, mat, centro, rot, nombre)
func _boca_en(v: String, r: Node3D, pos: Vector3) -> void:
	var b: = Node3D.new() ; b.name = "Boca2" ; b.position = pos
	r.add_child(b)
	_boca_extra[v] = b
func _construir(v: String, r: Node3D) -> void:
	var negro: = _mat(Color(0.06, 0.06, 0.065), 0.65, 0.4)
	var acero: = _mat(Color(0.55, 0.56, 0.58), 0.9, 0.25)
	var madera: = _mat(Color(0.38, 0.2, 0.09), 0.0, 0.55)
	var oliva: = _mat(Color(0.25, 0.29, 0.17), 0.1, 0.7)
	var laton: = _mat(Color(0.75, 0.6, 0.25), 0.9, 0.3)
	var en_pistola: = r.get_parent() == pistola
	var mano: Vector3 = AGARRE["pistola" if en_pistola else "fusil"]["der"]
	match v:
		"escopeta":
			_caja(r, Vector3(0.052, 0.05, 0.17), madera, Vector3(0, 0.012, -0.36))
			_tubo(r, 0.016, 0.36, negro, Vector3(0, 0.022, -0.47))
			_tubo(r, 0.02, 0.2, negro, Vector3(0, 0.062, -0.6))
		"recortada":
			_tubo(r, 0.019, 0.42, negro, Vector3(-0.02, 0.06, -0.42))
			_tubo(r, 0.019, 0.42, negro, Vector3(0.02, 0.06, -0.42))
			_caja(r, Vector3(0.07, 0.05, 0.2), madera, Vector3(0, 0.02, -0.3))
			_boca_en(v, r, Vector3(0, 0.06, -0.64))
		"francotirador", "cerrojo", "tirador", "semi":
			# en primera persona el semiautomático usa el visor abierto del fusil: el tubo macizo tapaba la vista
			if v == "semi" and primera_persona: return
			var largo: = 0.32 if v == "cerrojo" else 0.24
			_tubo(r, 0.024, largo, negro, Vector3(0, 0.168, -0.06))
			_tubo(r, 0.032, 0.06, negro, Vector3(0, 0.168, -0.06 - largo * 0.6), 0.026)
			_caja(r, Vector3(0.02, 0.05, 0.02), negro, Vector3(0, 0.14, -0.12))
			_caja(r, Vector3(0.02, 0.05, 0.02), negro, Vector3(0, 0.14, 0.01))
			if v != "semi":
				_tubo(r, 0.012, 0.3, negro, Vector3(0, 0.062, -0.83), 0.013)
				_tubo(r, 0.018, 0.05, negro, Vector3(0, 0.062, -0.98))
				_caja(r, Vector3(0.05, 0.03, 0.18), madera if v == "cerrojo" else oliva, Vector3(0, 0.07, 0.24))
				_boca_en(v, r, Vector3(0, 0.062, -1.01))
		"subfusil", "silenciado":
			_caja(r, Vector3(0.03, 0.2, 0.035), negro, Vector3(0, -0.12, -0.18))
			if v == "silenciado":
				_tubo(r, 0.026, 0.24, negro, Vector3(0, 0.062, -0.8))
				_boca_en(v, r, Vector3(0, 0.062, -0.93))
		"ametralladora", "pesada":
			var gruesa: = v == "pesada"
			_caja(r, Vector3(0.12, 0.12, 0.14), oliva, Vector3(0.07, -0.06, -0.14))
			_tubo(r, 0.026 if gruesa else 0.02, 0.4, negro, Vector3(0, 0.062, -0.85))
			for s in[-1.0, 1.0]:
				_tubo(r, 0.008, 0.3, negro, Vector3(0.07 * s, -0.08, -0.6), -1.0, Vector3(0.6, 0, 0.35 * s))
			if gruesa: _tubo(r, 0.035, 0.22, negro, Vector3(0, 0.062, -0.55))
			_boca_en(v, r, Vector3(0, 0.062, -1.06))
		"tommy":
			_tubo(r, 0.085, 0.05, negro, Vector3(0, -0.07, -0.22), -1.0, Vector3(0, 0, PI / 2))
			_caja(r, Vector3(0.045, 0.06, 0.16), madera, Vector3(0, 0.0, -0.4))
			_caja(r, Vector3(0.05, 0.05, 0.2), madera, Vector3(0, 0.03, 0.22))
		"famas":
			if primera_persona:
				# asa abierta a los costados, sin tapar el visor
				for s in [-1.0, 1.0]: _caja(r, Vector3(0.008, 0.02, 0.26), negro, Vector3(0.05 * s, 0.085, -0.12))
				return
			_caja(r, Vector3(0.02, 0.04, 0.3), negro, Vector3(0, 0.19, -0.12))
			_caja(r, Vector3(0.025, 0.06, 0.02), negro, Vector3(0, 0.16, -0.26))
		"blaster":
			var blanco: = _mat(Color(0.85, 0.86, 0.88), 0.2, 0.4)
			_caja(r, Vector3(0.075, 0.09, 0.42), blanco, Vector3(0, 0.02, -0.22))
			_tubo(r, 0.022, 0.3, negro, Vector3(0, 0.062, -0.55))
			_tubo(r, 0.012, 0.02, _mat(Color(1, 0.2, 0.15), 0, 0.3, 4.0), Vector3(0, 0.062, -0.71))
			_boca_en(v, r, Vector3(0, 0.062, -0.72))
		"cohete":
			var verde: = _mat(Color(0.28, 0.33, 0.2), 0.2, 0.6)
			_tubo(r, 0.075, 1.15, verde, Vector3(0, 0.12, -0.25))
			_tubo(r, 0.09, 0.14, negro, Vector3(0, 0.12, -0.84), 0.075)
			_tubo(r, 0.085, 0.1, negro, Vector3(0, 0.12, 0.35), 0.075)
			_caja(r, Vector3(0.03, 0.12, 0.05), negro, Vector3(0, -0.02, 0.1))
			_caja(r, Vector3(0.03, 0.12, 0.05), negro, Vector3(0, -0.02, -0.3))
			# visor abierto al costado: marco hueco con retícula, se ve a través
			for s in [-1.0, 1.0]:
				_caja(r, Vector3(0.006, 0.09, 0.03), negro, Vector3(-0.135 + 0.048 * s, 0.17, -0.2))
				_caja(r, Vector3(0.1, 0.006, 0.03), negro, Vector3(-0.135, 0.17 + 0.045 * s, -0.2))
				_caja(r, Vector3(0.018, 0.002, 0.002), laton, Vector3(-0.135 + 0.032 * s, 0.17, -0.2))
			_caja(r, Vector3(0.002, 0.02, 0.002), laton, Vector3(-0.135, 0.138, -0.2))
			_caja(r, Vector3(0.05, 0.02, 0.03), negro, Vector3(-0.09, 0.125, -0.2))
			var oj: = CylinderMesh.new() ; oj.top_radius = 0.0 ; oj.bottom_radius = 0.06 ; oj.height = 0.14
			_pieza(r, oj, _mat(Color(0.35, 0.36, 0.3), 0.4, 0.5), Vector3(0, 0.12, -0.96), Vector3(- PI / 2, 0, 0), "Ojiva")
			_boca_en(v, r, Vector3(0, 0.12, -1.0))
		"ballesta":
			_caja(r, Vector3(0.05, 0.06, 0.7), madera, Vector3(0, 0.02, -0.2))
			for s in[-1.0, 1.0]:
				_caja(r, Vector3(0.32, 0.025, 0.03), negro, Vector3(0.16 * s, 0.05, -0.5), Vector3(0, 0.35 * s, 0))
			var cuerda: = _mat(Color(0.85, 0.85, 0.8), 0, 0.8)
			_caja(r, Vector3(0.56, 0.006, 0.006), cuerda, Vector3(0, 0.055, -0.28))
			_tubo(r, 0.006, 0.45, _mat(Color(0.5, 0.35, 0.2), 0, 0.6), Vector3(0, 0.08, -0.4), -1.0, Vector3(PI / 2, 0, 0), "Virote")
			_tubo(r, 0.004, 0.09, _mat(Color(0.95, 0.12, 0.08), 0, 0.4, 2.0), Vector3(0, 0.08, -0.66), 0.018)
			_caja(r, Vector3(0.05, 0.08, 0.16), madera, Vector3(0, -0.03, 0.18))
			for s in [-1.0, 1.0]: _caja(r, Vector3(0.004, 0.03, 0.006), negro, Vector3(0.012 * s, 0.115, -0.1))
			_caja(r, Vector3(0.026, 0.03, 0.006), negro, Vector3(0, 0.09, -0.1))
			_caja(r, Vector3(0.004, 0.05, 0.006), laton, Vector3(0, 0.1, -0.54))
			_boca_en(v, r, Vector3(0, 0.08, -0.65))
		"bayoneta":
			# mosquete completo (ya no usa el cuerpo del fusil moderno) con alza y guion de metal
			var hierro: = _mat(Color(0.2, 0.2, 0.22), 0.7, 0.4)
			_tubo(r, 0.015, 1.25, hierro, Vector3(0, 0.062, -0.78))
			_caja(r, Vector3(0.046, 0.045, 1.0), madera, Vector3(0, 0.03, -0.62))
			_caja(r, Vector3(0.05, 0.07, 0.26), madera, Vector3(0, 0.02, -0.02))
			_caja(r, Vector3(0.044, 0.1, 0.3), madera, Vector3(0, -0.03, 0.22), Vector3(-0.22, 0, 0))
			_caja(r, Vector3(0.012, 0.05, 0.1), acero, Vector3(0.03, 0.04, -0.06))
			_caja(r, Vector3(0.012, 0.045, 0.016), acero, Vector3(0.036, 0.08, -0.02), Vector3(-0.5, 0, 0))
			for zz in [-0.45, -0.85, -1.08]: _caja(r, Vector3(0.05, 0.052, 0.022), laton, Vector3(0, 0.036, zz))
			for s in [-1.0, 1.0]: _caja(r, Vector3(0.006, 0.02, 0.008), hierro, Vector3(0.0085 * s, 0.1, -0.2))
			_caja(r, Vector3(0.023, 0.014, 0.012), hierro, Vector3(0, 0.083, -0.2))
			_caja(r, Vector3(0.0045, 0.032, 0.01), laton, Vector3(0, 0.091, -1.34))
			_caja(r, Vector3(0.008, 0.03, 0.42), acero, Vector3(0, 0.02, -1.56), Vector3.ZERO, "Hoja_bayoneta")
			_boca_en(v, r, Vector3(0, 0.062, -1.42))
		"revolver":
			_tubo(r, 0.032, 0.05, acero, Vector3(0, 0.035, -0.06), -1.0, Vector3(PI / 2, 0, 0), "Tambor")
			_tubo(r, 0.011, 0.24, acero, Vector3(0, 0.05, -0.22))
			_caja(r, Vector3(0.012, 0.03, 0.2), acero, Vector3(0, 0.068, -0.2))
			_caja(r, Vector3(0.022, 0.08, 0.04), madera, Vector3(0, -0.04, 0.05), Vector3(0.3, 0, 0))
			_caja(r, Vector3(0.004, 0.018, 0.012), laton, Vector3(0, 0.091, -0.29))
			_boca_en(v, r, Vector3(0, 0.05, -0.35))
		"uzis":
			for x in [0.0, -0.28]:
				_caja(r, Vector3(0.042, 0.062, 0.27), negro, Vector3(x, 0.05, -0.05))
				_caja(r, Vector3(0.034, 0.012, 0.2), acero, Vector3(x, 0.086, -0.05))
				_tubo(r, 0.012, 0.07, acero, Vector3(x, 0.052, -0.215))
				_caja(r, Vector3(0.034, 0.12, 0.046), negro, Vector3(x, -0.035, 0.06), Vector3(0.12, 0, 0))
				_caja(r, Vector3(0.022, 0.13, 0.03), acero, Vector3(x, -0.135, 0.073), Vector3(0.12, 0, 0))
				_caja(r, Vector3(0.012, 0.012, 0.07), negro, Vector3(x, -0.004, 0.0))
				_caja(r, Vector3(0.012, 0.045, 0.01), negro, Vector3(x, 0.018, -0.035))
				_caja(r, Vector3(0.004, 0.018, 0.008), laton, Vector3(x, 0.099, -0.16))
				for s in [-1.0, 1.0]: _caja(r, Vector3(0.006, 0.018, 0.008), negro, Vector3(x + 0.011 * s, 0.099, 0.06))
			_boca_en(v, r, Vector3(0, 0.052, -0.25))
			var b2: = Node3D.new(); b2.name = "BocaIzq"; b2.position = Vector3(-0.28, 0.052, -0.25); r.add_child(b2)
		"cuchillo":
			_caja(r, Vector3(0.025, 0.11, 0.03), negro, mano + Vector3(0, 0.0, 0))
			_caja(r, Vector3(0.006, 0.03, 0.2), acero, mano + Vector3(0, 0.03, -0.12), Vector3.ZERO, "Hoja_cuchillo")
		"sable_jedi", "sable_sith":
			var col: Color = Armas.d(v)["color"]
			var mango: = Node3D.new() ; mango.name = "Mango"
			mango.rotation = Vector3(- PI / 2, 0, 0)
			r.add_child(mango)
			var metal: = _mat(Color(0.72, 0.74, 0.77), 0.9, 0.25)
			_tubo(mango, 0.019, 0.3, metal, Vector3(0, 0.0, 0), -1.0, Vector3.ZERO)
			for k in 4:
				_tubo(mango, 0.021, 0.018, negro, Vector3(0, -0.11 + k * 0.05, 0), -1.0, Vector3.ZERO)
			_tubo(mango, 0.024, 0.05, metal, Vector3(0, 0.17, 0), 0.02, Vector3.ZERO)
			_tubo(mango, 0.016, 0.03, negro, Vector3(0, -0.165, 0), -1.0, Vector3.ZERO)
			var hb: = CylinderMesh.new() ; hb.top_radius = 0.012 ; hb.bottom_radius = 0.017 ; hb.height = 1.0 ; hb.radial_segments = 10
			var mh: = StandardMaterial3D.new()
			mh.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			mh.albedo_color = col.lerp(Color.WHITE, 0.55)
			_pieza(mango, hb, mh, Vector3(0, 0.695, 0), Vector3.ZERO, "Hoja")
			var halo: = CylinderMesh.new() ; halo.top_radius = 0.03 ; halo.bottom_radius = 0.035 ; halo.height = 1.04 ; halo.radial_segments = 10
			var mhalo: = StandardMaterial3D.new()
			mhalo.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			mhalo.albedo_color = Color(col.r, col.g, col.b, 0.35)
			mhalo.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			mhalo.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
			_pieza(mango, halo, mhalo, Vector3(0, 0.695, 0))
			var luz: = OmniLight3D.new() ; luz.light_color = col ; luz.omni_range = 3.5 ; luz.light_energy = 1.4
			luz.position = Vector3(0, 0.6, 0) ; luz.shadow_enabled = false
			mango.add_child(luz)
			if v == "sable_sith":
				_pieza(mango, hb, mh, Vector3(0, -0.68, 0), Vector3(PI, 0, 0))
				_pieza(mango, halo, mhalo, Vector3(0, -0.68, 0), Vector3(PI, 0, 0))
		"guantes":
			var rojo: = _mat(Color(0.75, 0.06, 0.05), 0.0, 0.45)
			var g: = SphereMesh.new() ; g.radius = 0.075 ; g.height = 0.15
			_pieza(r, g, rojo, mano + Vector3(0, 0.02, -0.03))
			_pieza(r, g, rojo, AGARRE["pistola" if en_pistola else "fusil"]["izq"] + Vector3(-0.05 if en_pistola else 0.0, 0.02, -0.03))
		"escudo":
			var e: = Node3D.new() ; e.name = "Escudo"
			var izq: Vector3 = AGARRE["pistola" if en_pistola else "fusil"]["izq"]
			e.position = izq + ( Vector3(-0.22, 0.05, -0.3) if en_pistola else Vector3(-0.05, 0.1, 0.0))
			e.rotation = Vector3(0, 0.25 if en_pistola else PI / 2, 0)
			r.add_child(e)
			var rojo: = _mat(Color(0.55, 0.06, 0.05), 0.0, 0.6)
			for k in 5:
				var ang: = ( k - 2) * 0.16
				_caja(e, Vector3(0.14, 1.05, 0.03), rojo, Vector3(sin(ang) * 0.42, 0, -0.42 + cos(ang) * 0.42 - 0.0), Vector3(0, - ang, 0))
			_caja(e, Vector3(0.72, 0.03, 0.06), laton, Vector3(0, 0.51, 0.02))
			_caja(e, Vector3(0.72, 0.03, 0.06), laton, Vector3(0, -0.51, 0.02))
			var um: = SphereMesh.new() ; um.radius = 0.09 ; um.height = 0.09
			_pieza(e, um, laton, Vector3(0, 0, 0.02))
			_caja(e, Vector3(0.02, 0.9, 0.02), laton, Vector3(0.0, 0, 0.0))
func arma_nodo() -> Node3D:
	return pistola if pistola != null and arma_actual in ["pistola", "uzis"] else fusil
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
		var punta: Node3D = boca()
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
		punta.add_child(_fogonazo)
		_fogonazo.position = Vector3(0, 0, -0.08)
	_fogonazo.visible = true
	_fogonazo.rotation.z = randf() * TAU
	_fogonazo_t = 0.04
func recibir(pos: Vector3, dir: Vector3) -> void:
	if has_meta("patrulla"):
		get_meta("patrulla").herir(self, pos, dir)
	elif not muerto:
		morir()
