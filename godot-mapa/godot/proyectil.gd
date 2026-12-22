class_name Proyectil
extends Node3D
var tipo: = "cohete"
var dir: = Vector3.FORWARD
var vel: = 34.0
var atacante: = -1
var arma: = ""
var autoritativa: = true
var partida: Partida
var _v: = Vector3.ZERO
var _t: = 0.0
var _excluir: Array[RID] = []
var _estela: CPUParticles3D
func _ready() -> void:
	_v = dir * vel
	var cuerpo: = MeshInstance3D.new()
	var m: = StandardMaterial3D.new()
	match tipo:
		"cohete":
			var c: = CylinderMesh.new() ; c.top_radius = 0.0 ; c.bottom_radius = 0.055 ; c.height = 0.5 ; c.radial_segments = 10
			cuerpo.mesh = c
			m.albedo_color = Color(0.35, 0.37, 0.3) ; m.metallic = 0.5 ; m.roughness = 0.5
			var luz: = OmniLight3D.new() ; luz.light_color = Color(1, 0.6, 0.25) ; luz.omni_range = 5.0 ; luz.light_energy = 3.0
			luz.position = Vector3(0, 0, 0.35)
			add_child(luz)
			_estela = _humo_estela()
			add_child(_estela)
		"virote":
			var c: = CylinderMesh.new() ; c.top_radius = 0.006 ; c.bottom_radius = 0.006 ; c.height = 0.5 ; c.radial_segments = 6
			cuerpo.mesh = c
			m.albedo_color = Color(0.5, 0.35, 0.2) ; m.roughness = 0.6
			add_child(punta_roja(-0.24))
		_:
			var c: = CapsuleMesh.new() ; c.radius = 0.025 ; c.height = 0.6 ; c.radial_segments = 8
			cuerpo.mesh = c
			m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			m.albedo_color = Color(1.0, 0.25, 0.15)
			var luz: = OmniLight3D.new() ; luz.light_color = Color(1, 0.2, 0.1) ; luz.omni_range = 3.0 ; luz.light_energy = 2.0
			add_child(luz)
	cuerpo.rotation.x = - PI / 2
	cuerpo.material_override = m
	add_child(cuerpo)
	_mirar()
	if partida and partida.p.has(atacante):
		var n: Object = partida.p[atacante]["nodo"]
		if n is CollisionObject3D: _excluir.append((n as CollisionObject3D).get_rid())
func _mirar() -> void:
	if _v.length() > 0.01:
		look_at(global_position + _v, Vector3.UP if absf(_v.normalized().y) < 0.98 else Vector3.RIGHT)
func _physics_process(dt: float) -> void:
	_t += dt
	if _t > 6.0:
		queue_free()
		return
	if tipo == "virote": _v.y -= 4.9 * dt
	var a: = global_position
	var b: = a + _v * dt
	var q: = PhysicsRayQueryParameters3D.create(a, b, 1 | 2)
	q.exclude = _excluir
	var h: = get_world_3d().direct_space_state.intersect_ray(q)
	if h:
		_impacto(h)
		return
	global_position = b
	_mirar()
func _impacto(h: Dictionary) -> void:
	var pos: Vector3 = h.position
	var col: Object = h.collider
	var c: = -1
	if col and col.has_meta("cid"): c = col.get_meta("cid")
	if c != -1 and partida and partida.p.has(c) and partida.bloqueo_sable(c, global_position - _v.normalized()):
		Sonido.reproducir("sable_choque", pos, 0.0, 1.2)
		var n: Object = partida.p[c]["nodo"]
		_excluir.clear()
		if n is CollisionObject3D: _excluir.append((n as CollisionObject3D).get_rid())
		var hacia: = - _v.normalized()
		if partida.p.has(atacante): hacia = ( partida.pecho_de(atacante) - pos).normalized()
		_v = hacia * _v.length()
		atacante = c
		global_position = pos + hacia * 0.3
		return
	match tipo:
		"cohete":
			pos += (h.normal as Vector3) * 0.2
			Granada.efecto(get_tree().current_scene, pos, "cohete")
			var dn: Node = get_tree().current_scene.get_node_or_null("Dano")
			if dn: dn.explosion(pos, 8.0, 260.0, autoritativa, atacante, 3.4)
			if partida: partida.explosion_cohete(pos, atacante, autoritativa)
		"virote":
			# punta explosiva: se clava (también en un enemigo), pita y explota
			if c != -1:
				if autoritativa and partida: partida.danar(c, 45.0, atacante, pos, false)
				Sonido.reproducir("impacto_cuerpo", pos, -2.0)
			else: Sonido.reproducir("impacto_chapa", pos, -6.0, 1.4)
			var dnv: Node = get_tree().current_scene.get_node_or_null("Dano")
			if dnv: dnv.clavar_virote(pos, global_transform, _v.normalized(), h.normal, c, atacante, autoritativa)
		_:
			if c != -1:
				if autoritativa and partida:
					var alto: float = pos.y - ( col as Node3D).global_position.y
					partida.danar(c, 55.0 if alto > 1.47 else 34.0, atacante, pos, alto > 1.47)
				Sonido.reproducir("impacto_cuerpo", pos, -4.0)
			else:
				Sonido.reproducir("impacto_chapa", pos, -8.0, 1.6)
	if _estela:
		var e: = _estela
		var tr: = e.global_transform
		remove_child(e)
		get_tree().current_scene.add_child(e)
		e.global_transform = tr
		e.emitting = false
		e.get_tree().create_timer(2.5).timeout.connect(e.queue_free)
	queue_free()
func _humo_estela() -> CPUParticles3D:
	var hu: = CPUParticles3D.new()
	hu.amount = 60
	hu.lifetime = 1.6
	hu.local_coords = false
	hu.direction = Vector3(0, 0, 1)
	hu.spread = 12.0
	hu.initial_velocity_min = 0.5
	hu.initial_velocity_max = 1.5
	hu.gravity = Vector3(0, 0.4, 0)
	hu.scale_amount_min = 0.3
	hu.scale_amount_max = 0.7
	var curva: = Curve.new() ; curva.add_point(Vector2(0, 0.3)) ; curva.add_point(Vector2(1, 1.6))
	hu.scale_amount_curve = curva
	var grad: = Gradient.new()
	grad.set_color(0, Color(1.0, 0.75, 0.4, 0.9))
	grad.add_point(0.15, Color(0.7, 0.7, 0.7, 0.6))
	grad.set_color(grad.get_point_count() - 1, Color(0.6, 0.6, 0.6, 0.0))
	hu.color_ramp = grad
	var q: = QuadMesh.new() ; q.size = Vector2(0.6, 0.6)
	var m: = StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.albedo_texture = Granada._textura_humo()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	q.material = m
	hu.mesh = q
	hu.emitting = true
	return hu

static func punta_roja(z: float) -> Node3D:
	var n: = MeshInstance3D.new()
	var c: = CylinderMesh.new() ; c.top_radius = 0.004 ; c.bottom_radius = 0.018 ; c.height = 0.09 ; c.radial_segments = 8
	n.mesh = c
	var m: = StandardMaterial3D.new() ; m.albedo_color = Color(0.9, 0.12, 0.08) ; m.emission_enabled = true ; m.emission = Color(1, 0.15, 0.05) ; m.emission_energy_multiplier = 2.5
	n.material_override = m
	n.rotation.x = - PI / 2
	n.position = Vector3(0, 0, z)
	return n
