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
			Granada.efecto(get_tree().current_scene, pos, tipo)
			var dn: Node = get_tree().current_scene.get_node_or_null("Dano")
			if dn: dn.explosion(pos, 6.0 if tipo == "semtex" else RADIO, 140.0 if tipo == "semtex" else DANO, autoritativa, atacante, 2.9 if tipo == "semtex" else 2.4)
			if autoritativa and partida: partida.explosion(pos, atacante, 6.0 if tipo == "semtex" else RADIO, 140.0 if tipo == "semtex" else DANO)
	queue_free()
static func _mat_fx(col: Color, suma: bool, particula: = true) -> StandardMaterial3D:
	var m: = StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = col
	m.vertex_color_use_as_albedo = true
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	if suma: m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES if particula else BaseMaterial3D.BILLBOARD_ENABLED
	m.billboard_keep_scale = true
	m.albedo_texture = _textura_humo()
	return m
static func _chorro(raiz: Node3D, cant: int, vida: float, vmin: float, vmax: float, grav: float, malla: Mesh, colores: Array, esc: Vector2, crece: Vector2, abre: = 180.0, explosivo: = 1.0) -> CPUParticles3D:
	var c: = CPUParticles3D.new()
	c.amount = maxi(4, cant)
	c.lifetime = vida
	c.one_shot = true
	c.explosiveness = explosivo
	c.direction = Vector3.UP
	c.spread = abre
	c.initial_velocity_min = vmin
	c.initial_velocity_max = vmax
	c.gravity = Vector3(0, grav, 0)
	c.damping_min = vmax * 0.35 if grav > -2.0 else 0.0
	c.damping_max = c.damping_min * 1.6
	c.scale_amount_min = esc.x
	c.scale_amount_max = esc.y
	c.angular_velocity_min = -90.0
	c.angular_velocity_max = 90.0
	var cu: = Curve.new() ; cu.max_value = 4.0 ; cu.add_point(Vector2(0, crece.x)) ; cu.add_point(Vector2(1, crece.y))
	c.scale_amount_curve = cu
	c.draw_order = CPUParticles3D.DRAW_ORDER_LIFETIME
	var g: = Gradient.new()
	g.set_color(0, colores[0]) ; g.set_color(1, colores[-1])
	for k in range(1, colores.size() - 1): g.add_point(float(k) / (colores.size() - 1), colores[k])
	c.color_ramp = g
	c.mesh = malla
	raiz.add_child(c)
	c.emitting = true
	return c
# Explosión por tipo: frag = fogonazo naranja y lluvia de esquirlas; semtex = blanca azulada, seca, con doble onda;
# cohete = bola de fuego grande con hongo de humo; tambor = como el cohete pero más oscura.
static func efecto(escena: Node, pos: Vector3, tipo: = "frag") -> void:
	var esc: float = { "virote": 0.8, "frag": 1.0, "semtex": 1.15, "cohete": 1.7, "tambor": 1.6 }.get(tipo, 1.0)
	var fria: = tipo == "semtex"
	var q: float = { "baja": 0.4, "media": 0.7 }.get(Juego.calidad, 1.0)
	var raiz: = Node3D.new()
	escena.add_child(raiz)
	raiz.global_position = pos
	var luz: = OmniLight3D.new()
	luz.light_color = Color(0.75, 0.88, 1.0) if fria else Color(1.0, 0.7, 0.35)
	luz.omni_range = 15.0 * esc
	luz.light_energy = 16.0 * esc
	raiz.add_child(luz)
	# fogonazo
	var bola: = MeshInstance3D.new()
	var sm: = QuadMesh.new() ; sm.size = Vector2(3.4, 3.4)
	bola.mesh = sm
	var bm: = _mat_fx(Color(0.9, 0.96, 1.0, 1.0) if fria else Color(1.0, 0.88, 0.6, 1.0), true, false)
	bola.material_override = bm
	bola.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	bola.scale = Vector3.ONE * 0.4
	raiz.add_child(bola)
	# onda de choque: anillo que se abre en el piso (y otro parado en el semtex)
	var ondas: Array = []
	for k in (2 if fria else 1):
		var o: = MeshInstance3D.new()
		var t: = TorusMesh.new() ; t.inner_radius = 0.86 ; t.outer_radius = 1.0 ; t.rings = 40 ; t.ring_segments = 4
		o.mesh = t
		var om: = StandardMaterial3D.new()
		om.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		om.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		om.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
		om.albedo_color = Color(0.7, 0.85, 1.0, 0.7) if fria else Color(1.0, 0.75, 0.45, 0.55)
		o.material_override = om
		o.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		o.scale = Vector3(0.3, 0.12, 0.3)
		if k == 1: o.rotation = Vector3(PI / 2, randf() * PI, 0)
		raiz.add_child(o)
		ondas.append([o, om])
	var qm: = QuadMesh.new() ; qm.size = Vector2(1, 1) ; qm.material = _mat_fx(Color.WHITE, true)
	var qh: = QuadMesh.new() ; qh.size = Vector2(1, 1) ; qh.material = _mat_fx(Color.WHITE, false)
	# humo primero (queda por detrás del fuego) y crece cuando el fuego se apaga
	_chorro(raiz, int(30 * esc * q), 3.4, 1.2, 4.2 * esc, 0.7, qh, [Color(0.12, 0.1, 0.09, 0.0), Color(0.14, 0.12, 0.11, 0.85), Color(0.24, 0.23, 0.22, 0.6), Color(0.4, 0.4, 0.4, 0)], Vector2(2.4, 4.4) * esc, Vector2(0.45, 1.5), 90.0, 0.95)
	if esc > 1.4: _chorro(raiz, int(26 * q), 4.2, 3.0, 7.5, 1.4, qh, [Color(0.1, 0.08, 0.07, 0.0), Color(0.09, 0.08, 0.07, 0.95), Color(0.18, 0.17, 0.16, 0.6), Color(0.35, 0.35, 0.35, 0)], Vector2(3.0, 5.0), Vector2(0.4, 1.6), 14.0, 0.6)
	# bola de fuego: cuerpo opaco que pasa de amarillo a rojo y a hollín, y un núcleo que encandila
	var fuego: Array = [Color(0.95, 0.98, 1, 1), Color(0.45, 0.7, 1, 1), Color(0.16, 0.26, 0.6, 0.85), Color(0.08, 0.08, 0.12, 0)] if fria else [Color(1, 0.93, 0.55, 1), Color(1, 0.55, 0.1, 1), Color(0.8, 0.2, 0.03, 0.9), Color(0.12, 0.05, 0.03, 0)]
	_chorro(raiz, int(34 * esc * q), 0.75 * sqrt(esc), 1.0, 6.0 * esc, 2.2, qh, fuego, Vector2(1.7, 3.2) * esc, Vector2(0.4, 1.35))
	_chorro(raiz, int(14 * esc * q), 0.42 * esc, 0.5, 3.0 * esc, 1.0, qm, [Color(1, 1, 1, 1), fuego[1], Color(0, 0, 0, 0)], Vector2(1.6, 2.8) * esc, Vector2(0.6, 1.2))
	# chispas y esquirlas encendidas
	var ch: = BoxMesh.new() ; ch.size = Vector3(0.025, 0.025, 0.025) * (1.0 if fria else 1.4)
	var chm: = StandardMaterial3D.new() ; chm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED ; chm.vertex_color_use_as_albedo = true
	ch.material = chm
	_chorro(raiz, int((120 if tipo == "frag" else 80) * q), 1.1, 9.0, 22.0, -14.0, ch, [Color(1, 1, 0.9), Color(1, 0.75, 0.3), Color(0.5, 0.15, 0.03)] if not fria else [Color(1, 1, 1), Color(0.6, 0.85, 1), Color(0.15, 0.25, 0.5)], Vector2(0.6, 1.6), Vector2(1, 0.2))
	# escombros que caen
	var es: = BoxMesh.new() ; es.size = Vector3(0.09, 0.05, 0.07)
	var esm: = StandardMaterial3D.new() ; esm.albedo_color = Color(0.17, 0.16, 0.15) ; esm.roughness = 1.0
	es.material = esm
	_chorro(raiz, int(30 * esc * q), 1.7, 4.0, 11.0 * esc, -11.0, es, [Color.WHITE, Color.WHITE], Vector2(0.5, 1.8), Vector2(1, 0.8), 75.0)
	Sonido.reproducir("explosion", pos, 7.0 + 3.0 * (esc - 1.0), randf_range(1.15, 1.25) if fria else randf_range(0.9, 1.0) / sqrt(esc))
	if esc > 1.4: Sonido.reproducir("explosion", pos, 2.0, 0.5)
	var tw: = raiz.create_tween()
	tw.set_parallel(true)
	tw.tween_property(bola, "scale", Vector3.ONE * 2.6 * esc, 0.16).set_ease(Tween.EASE_OUT)
	tw.tween_property(bm, "albedo_color:a", 0.0, 0.26)
	tw.tween_property(luz, "light_energy", 0.0, 0.5 * esc)
	for o in ondas:
		tw.tween_property(o[0], "scale", Vector3(6.0 * esc, 0.5, 6.0 * esc), 0.38).set_ease(Tween.EASE_OUT)
		tw.tween_property(o[1], "albedo_color:a", 0.0, 0.38)
	raiz.get_tree().create_timer(4.6).timeout.connect(raiz.queue_free)
	var j: = escena.get_node_or_null("Jugador")
	if j and j.has_method("sacudir"):
		var alcance: = 25.0 * esc
		var d: float = ( j as Node3D).global_position.distance_to(pos)
		if d < alcance: j.sacudir(clampf((1.0 - d / alcance) * esc, 0.0, 1.0))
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
