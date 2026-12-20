class_name Granada
extends RigidBody3D
const MECHA: = 2.6
const RADIO: = 7.0
const DANO: = 125.0
var atacante: = -1
var tipo: = "frag"
var _pegada: = false
var _bip: = 0.0
var autoritativa: = true
var partida: Partida
var _t: = 0.0
var _rebote_t: = 0.0
func _ready() -> void:
	collision_layer = 0
	collision_mask = 1 | 8
	mass = 0.4
	continuous_cd = true
	contact_monitor = true
	max_contacts_reported = 2
	var pm: = PhysicsMaterial.new()
	pm.bounce = 0.35
	pm.friction = 0.8
	physics_material_override = pm
	linear_damp = 0.15
	angular_damp = 1.5
	var cs: = CollisionShape3D.new()
	var sp: = SphereShape3D.new() ; sp.radius = 0.055
	cs.shape = sp
	add_child(cs)
	var cuerpo: = MeshInstance3D.new()
	var m: = SphereMesh.new() ; m.radius = 0.055 ; m.height = 0.12 ; m.radial_segments = 12 ; m.rings = 6
	cuerpo.mesh = m
	var colores: = { "frag": Color(0.22, 0.27, 0.16), "flash": Color(0.55, 0.57, 0.6), "concusion": Color(0.2, 0.3, 0.45), "semtex": Color(0.75, 0.68, 0.45) }
	var mat: = StandardMaterial3D.new() ; mat.albedo_color = colores.get(tipo, colores["frag"]) ; mat.roughness = 0.7 ; mat.metallic = 0.3
	if tipo == "flash" or tipo == "concusion":
		var cm: = CylinderMesh.new() ; cm.top_radius = 0.035 ; cm.bottom_radius = 0.035 ; cm.height = 0.13
		m.radius = 0.035
		cuerpo.mesh = cm
	cuerpo.material_override = mat
	add_child(cuerpo)
	var espoleta: = MeshInstance3D.new()
	var c: = CylinderMesh.new() ; c.top_radius = 0.015 ; c.bottom_radius = 0.018 ; c.height = 0.05
	espoleta.mesh = c
	var mat2: = StandardMaterial3D.new() ; mat2.albedo_color = Color(0.55, 0.55, 0.5) ; mat2.metallic = 0.8 ; mat2.roughness = 0.4
	espoleta.material_override = mat2
	espoleta.position.y = 0.06
	add_child(espoleta)
	body_entered.connect(func(_b):
		if tipo == "semtex" and not _pegada:
			_pegada = true
			set_deferred("freeze", true)
			Sonido.reproducir("bip", global_position, -4.0)
			return
		if _rebote_t <= 0.0 and linear_velocity.length() > 1.5:
			_rebote_t = 0.15
			Sonido.reproducir("impacto_chapa", global_position, -10.0, 1.7))
func _physics_process(dt: float) -> void:
	_t += dt
	_rebote_t -= dt
	if tipo == "semtex":
		_bip -= dt
		if _bip <= 0.0:
			_bip = maxf(0.12, 0.5 - _t * 0.15)
			Sonido.reproducir("bip", global_position, -10.0, 1.0 + _t * 0.1)
	var mecha: = { "frag": MECHA, "flash": 1.6, "concusion": 1.6, "semtex": 2.4 }
	if _t >= float(mecha.get(tipo, MECHA)):
		explotar()
	elif global_position.y < -5.0:
		queue_free()
func explotar() -> void:
	set_physics_process(false)
	var pos: = global_position + Vector3(0, 0.1, 0)
	match tipo:
		"flash":
			Granada.destello(get_tree().current_scene, pos)
			if partida: partida.flash(pos, atacante, autoritativa)
		"concusion":
			Granada.onda(get_tree().current_scene, pos)
			if partida: partida.concusion(pos, atacante, autoritativa)
		_:
			Granada.efecto(get_tree().current_scene, pos)
			var dn: Node = get_tree().current_scene.get_node_or_null("Dano")
			if dn: dn.explosion(pos, 6.0 if tipo == "semtex" else RADIO, 140.0 if tipo == "semtex" else DANO, autoritativa, atacante)
			if autoritativa and partida: partida.explosion(pos, atacante, 6.0 if tipo == "semtex" else RADIO, 140.0 if tipo == "semtex" else DANO)
	queue_free()
static func efecto(escena: Node, pos: Vector3) -> void:
	var raiz: = Node3D.new()
	escena.add_child(raiz)
	raiz.global_position = pos
	var luz: = OmniLight3D.new()
	luz.light_color = Color(1.0, 0.7, 0.35)
	luz.omni_range = 11.0
	luz.light_energy = 9.0
	raiz.add_child(luz)
	var bola: = MeshInstance3D.new()
	var sm: = QuadMesh.new() ; sm.size = Vector2(2.6, 2.6)
	bola.mesh = sm
	var bm: = StandardMaterial3D.new()
	bm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	bm.albedo_color = Color(1.0, 0.75, 0.35, 0.9)
	bm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	bm.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	bm.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	bm.albedo_texture = _textura_humo()
	bola.material_override = bm
	bola.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	bola.scale = Vector3.ONE * 0.3
	raiz.add_child(bola)
	var ch: = CPUParticles3D.new()
	ch.amount = 48
	ch.lifetime = 0.7
	ch.one_shot = true
	ch.explosiveness = 1.0
	ch.direction = Vector3.UP
	ch.spread = 180.0
	ch.initial_velocity_min = 6.0
	ch.initial_velocity_max = 14.0
	ch.gravity = Vector3(0, -12, 0)
	ch.scale_amount_min = 0.4
	ch.scale_amount_max = 1.0
	var qm: = QuadMesh.new() ; qm.size = Vector2(0.09, 0.09)
	var cm: = StandardMaterial3D.new()
	cm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	cm.albedo_color = Color(1.0, 0.8, 0.4)
	cm.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	cm.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	cm.albedo_texture = _textura_humo()
	cm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	qm.material = cm
	ch.mesh = qm
	raiz.add_child(ch)
	ch.emitting = true
	var hu: = CPUParticles3D.new()
	hu.amount = 28
	hu.lifetime = 2.6
	hu.one_shot = true
	hu.explosiveness = 0.9
	hu.direction = Vector3.UP
	hu.spread = 70.0
	hu.initial_velocity_min = 0.8
	hu.initial_velocity_max = 2.6
	hu.gravity = Vector3(0, 0.6, 0)
	hu.damping_min = 1.0
	hu.damping_max = 2.0
	hu.scale_amount_min = 2.0
	hu.scale_amount_max = 3.6
	var curva: = Curve.new() ; curva.add_point(Vector2(0, 0.4)) ; curva.add_point(Vector2(1, 1.0))
	hu.scale_amount_curve = curva
	var grad: = Gradient.new()
	grad.set_color(0, Color(0.3, 0.28, 0.26, 0.9))
	grad.set_color(1, Color(0.35, 0.35, 0.35, 0.0))
	hu.color_ramp = grad
	var qh: = QuadMesh.new() ; qh.size = Vector2(1, 1)
	var hm: = StandardMaterial3D.new()
	hm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	hm.vertex_color_use_as_albedo = true
	hm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	hm.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	hm.albedo_texture = _textura_humo()
	qh.material = hm
	hu.mesh = qh
	raiz.add_child(hu)
	hu.emitting = true
	Sonido.reproducir("explosion", pos, 6.0, randf_range(0.9, 1.05))
	var tw: = raiz.create_tween()
	tw.set_parallel(true)
	tw.tween_property(bola, "scale", Vector3.ONE * 2.4, 0.18).set_ease(Tween.EASE_OUT)
	tw.tween_property(bm, "albedo_color:a", 0.0, 0.25)
	tw.tween_property(luz, "light_energy", 0.0, 0.35)
	raiz.get_tree().create_timer(3.0).timeout.connect(raiz.queue_free)
	var j: = escena.get_node_or_null("Jugador")
	if j and j.has_method("sacudir"):
		var d: float = ( j as Node3D).global_position.distance_to(pos)
		if d < 25.0: j.sacudir(clampf(1.0 - d / 25.0, 0.0, 1.0))
static func destello(escena: Node, pos: Vector3) -> void:
	var luz: = OmniLight3D.new()
	luz.light_color = Color(1, 1, 1)
	luz.omni_range = 22.0
	luz.light_energy = 16.0
	escena.add_child(luz)
	luz.global_position = pos
	var tw: = luz.create_tween()
	tw.tween_property(luz, "light_energy", 0.0, 0.5).set_ease(Tween.EASE_IN)
	tw.tween_callback(luz.queue_free)
	Sonido.reproducir("flash", pos, 10.0)
static func onda(escena: Node, pos: Vector3) -> void:
	var anillo: = MeshInstance3D.new()
	var t: = TorusMesh.new() ; t.inner_radius = 0.9 ; t.outer_radius = 1.0 ; t.rings = 24 ; t.ring_segments = 8
	anillo.mesh = t
	var m: = StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = Color(0.6, 0.8, 1.0, 0.7)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	anillo.material_override = m
	escena.add_child(anillo)
	anillo.global_position = pos
	var tw: = anillo.create_tween().set_parallel(true)
	tw.tween_property(anillo, "scale", Vector3(7, 3, 7), 0.45).set_ease(Tween.EASE_OUT)
	tw.tween_property(m, "albedo_color:a", 0.0, 0.45)
	tw.chain().tween_callback(anillo.queue_free)
	Sonido.reproducir("concusion", pos, 8.0)
	var j: = escena.get_node_or_null("Jugador")
	if j and j.has_method("sacudir"):
		var d: float = ( j as Node3D).global_position.distance_to(pos)
		if d < 20.0: j.sacudir(clampf(1.0 - d / 20.0, 0.0, 1.0))
static var _humo: ImageTexture
static func _textura_humo() -> ImageTexture:
	if _humo: return _humo
	var n: = 64
	var img: = Image.create(n, n, false, Image.FORMAT_RGBA8)
	for y in n:
		for x in n:
			var r: = Vector2(x - n / 2.0, y - n / 2.0).length() / ( n / 2.0)
			img.set_pixel(x, y, Color(1, 1, 1, clampf(1.0 - r, 0.0, 1.0) * clampf(1.0 - r, 0.0, 1.0)))
	_humo = ImageTexture.create_from_image(img)
	return _humo
