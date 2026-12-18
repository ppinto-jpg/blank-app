extends Node3D
const BUQUE: = "res://assets/buque/buque.glb"
const COLISIONES: = "res://data/colisiones.json"
var datos: Dictionary
var jugador: Jugador
var partida: Partida
var hud: CanvasLayer
var red: Red
func _ready() -> void:
_ambiente()
_mar()
_buque()
datos = _leer_json(COLISIONES)
Colisiones.construir(self, datos)
jugador = preload("res://scripts/jugador.gd").new()
jugador.name = "Jugador"
add_child(jugador)
jugador.aparecer(_punto_inicial())
_pose_de_prueba()
var nav: = NavigationRegion3D.new()
nav.navigation_mesh = load("res://data/navegacion.res")
add_child(nav)
var mapa: = get_world_3d().navigation_map
for l in datos.get("ladders", []):
var link: = NavigationLink3D.new()
link.bidirectional = true
link.start_position = Vector3(l["low"][0], l["low"][1], l["low"][2])
link.end_position = Vector3(l["high"][0], l["high"][1], l["high"][2])
link.travel_cost = 3.0
add_child(link)
partida = Partida.new()
partida.name = "Partida"
partida.jugador = jugador
partida.principal = self
jugador.partida = partida
if Juego.red != "":
red = Red.new()
red.name = "Red"
red.partida = partida
red.jugador = jugador
red.principal = self
partida.red = red
partida.espejo = Juego.red == "invitado"
if partida.espejo: Juego.bots = 0
add_child(red)
partida.aviso.connect(red.enviar_aviso)
red.iniciar()
add_child(partida)
hud = preload("res://scripts/hud.gd").new()
hud.name = "HUD"
add_child(hud)
if DisplayServer.is_touchscreen_available():
add_child(preload("res://scripts/tactil.gd").new())
func _leer_json(ruta: String) -> Dictionary:
var f: = FileAccess.open(ruta, FileAccess.READ)
return JSON.parse_string(f.get_as_text()) if f else { }
func _punto_inicial() -> Vector3:
var spots: Array = datos.get("spots", [])
if spots.is_empty():
return Vector3(0, 16, 0)
var s: Array = spots[randi() % spots.size()]
return Vector3(s[0], s[1] + 0.1, s[2])
func _ambiente() -> void:
var env: = Environment.new()
env.background_mode = Environment.BG_SKY
var sky: = Sky.new()
var mat: = ProceduralSkyMaterial.new()
mat.sky_top_color = Color(0.16, 0.41, 0.72)
mat.sky_horizon_color = Color(0.71, 0.83, 0.92)
mat.ground_horizon_color = Color(0.71, 0.83, 0.92)
mat.ground_bottom_color = Color(0.08, 0.2, 0.3)
mat.sun_angle_max = 12.0
sky.sky_material = mat
env.sky = sky
env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
env.ambient_light_energy = 1.4
env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
env.tonemap_mode = Environment.TONE_MAPPER_ACES
env.tonemap_exposure = 1.0
env.tonemap_white = 6.0
env.glow_enabled = true
env.glow_intensity = 0.35
env.glow_bloom = 0.04
env.glow_hdr_threshold = 1.2
env.adjustment_enabled = true
env.adjustment_contrast = 1.06
env.adjustment_saturation = 1.05
env.fog_enabled = true
env.fog_light_color = Color(0.71, 0.83, 0.92)
env.fog_density = 0.0018
env.fog_sky_affect = 0.15
var we: = WorldEnvironment.new()
we.environment = env
add_child(we)
var sol: = DirectionalLight3D.new()
sol.rotation_degrees = Vector3(-52, -35, 0)
sol.light_energy = 1.9
sol.light_color = Color(1.0, 0.95, 0.88)
sol.shadow_enabled = true
sol.shadow_bias = 0.04
sol.shadow_normal_bias = 1.2
sol.shadow_blur = 1.3
sol.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
sol.directional_shadow_max_distance = 70.0
match Juego.calidad:
"media":
sol.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
sol.directional_shadow_max_distance = 45.0
get_viewport().scaling_3d_scale = 0.85
"baja":
sol.shadow_enabled = false
get_viewport().scaling_3d_scale = 0.7
sol.directional_shadow_split_1 = 0.22
add_child(sol)
func _mar() -> void:
var m: = MeshInstance3D.new()
var plano: = PlaneMesh.new()
plano.size = Vector2(1400, 1400)
plano.subdivide_width = 160
plano.subdivide_depth = 160
m.mesh = plano
var sm: = ShaderMaterial.new()
sm.shader = preload("res://shaders/mar.gdshader")
m.material_override = sm
m.position = Vector3(0, datos_altura_agua(), 0)
add_child(m)
func datos_altura_agua() -> float:
return 8.6
func _buque() -> void:
var escena: PackedScene = load(BUQUE)
var b: = escena.instantiate()
add_child(b)
var sm: = ShaderMaterial.new()
sm.shader = preload("res://shaders/buque.gdshader")
sm.set_shader_parameter("detalle_cr", load("res://assets/buque/detalle_cr.png"))
sm.set_shader_parameter("detalle_n", load("res://assets/buque/detalle_n.png"))
for n in b.find_children("*", "MeshInstance3D", true, false):
var mi: = n as MeshInstance3D
if mi.name.begins_with("Buque"):
mi.material_override = sm
elif mi.name.begins_with("Vidrios"):
var v: = StandardMaterial3D.new()
v.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
v.albedo_color = Color(0.55, 0.75, 0.9, 0.35)
v.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
mi.material_override = v
elif mi.name.begins_with("Luces"):
var l: = StandardMaterial3D.new()
l.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
l.vertex_color_use_as_albedo = true
mi.material_override = l
func _pose_de_prueba() -> void:
var q: = ""
if OS.has_feature("web"):
q = str(JavaScriptBridge.eval("location.search", true))
else:
var a: = OS.get_cmdline_user_args()
if a.size() > 0: q = a[0]
if q.find("=") == -1:
return
var params: = { }
for par in q.trim_prefix("?").split("&"):
var kv: = par.split("=")
if kv.size() == 2:
params[kv[0]] = kv[1]
if params.has("dios"):
jugador.set_meta("dios", true)
if params.has("pos"):
await get_tree().create_timer(0.6).timeout
var p: = ( params["pos"] as String).split(",")
jugador.aparecer(Vector3(float(p[0]), float(p[1]), float(p[2])))
jugador.mirar_y = deg_to_rad(float(params.get("yaw", "0")))
jugador.mirar_x = deg_to_rad(float(params.get("pitch", "0")))
if params.has("recarga"):
await get_tree().create_timer(1.0).timeout
jugador.arma.cargador = 10
jugador.arma.recargar()
jugador.arma.recargando = jugador.arma.RECARGA * ( 1.0 - float(params["recarga"]))
if params.has("depurar"):
for n in find_children("*", "MeshInstance3D", true, false):
var mm: Material = ( n as MeshInstance3D).material_override
if mm is ShaderMaterial and(mm as ShaderMaterial).shader.resource_path.ends_with("buque.gdshader"):
	(mm as ShaderMaterial).set_shader_parameter("depurar", int(params["depurar"]))
if params.has("salir"):
await get_tree().create_timer(float(params["salir"])).timeout
for v in partida.tabla():
var n: Node3D = v["nodo"]
var extra: = ""
if n is Bot: extra = " disp=%d acier=%d viendo=%.0f pos=%s obj=%s enem=%d ve=%s fin=%s" % [ ( n as Bot).disparos, ( n as Bot).aciertos, ( n as Bot).t_viendo, str(n.global_position.snapped(Vector3.ONE * 0.1)), str((n as Bot).objetivo.snapped(Vector3.ONE)), ( n as Bot).enemigo, ( n as Bot)._ve, ( n as Bot).agente.is_navigation_finished()]
print("[tabla] %s %s bajas=%d muertes=%d puntos=%d%s" % [ v["nombre"], v["equipo"], v["bajas"], v["muertes"], v["puntos"], extra])
print("[marcador] ", partida.texto_marcador(), " tiempo ", partida.texto_tiempo(), " terminada=", partida.terminada)
get_tree().quit()
return
if params.has("sinhud"):
await get_tree().process_frame
hud.visible = false
jugador.arma.visible = false
if params.has("arma"):
await get_tree().create_timer(0.3).timeout
jugador.arma.cambiar(params["arma"])
if params.has("golpe"):
await get_tree().create_timer(1.2).timeout
jugador.arma.golpear()
if params.has("apuntar"):
jugador.arma.set_meta("apuntar_tactil", true)
if params.has("foto"):
await get_tree().create_timer(float(params.get("espera", "4"))).timeout
if params.has("camara"):
var k: = ( params["camara"] as String).split(",")
var cc: = Camera3D.new()
add_child(cc)
cc.global_position = Vector3(float(k[0]), float(k[1]), float(k[2]))
cc.look_at(Vector3(float(k[3]), float(k[4]), float(k[5])))
cc.fov = float(params.get("fov", "55"))
cc.make_current()
await get_tree().process_frame
await get_tree().process_frame
if params.has("verbot"):
var bots: = find_children("*", "Bot", true, false)
if not bots.is_empty():
	var s: Node3D = bots[int(params["verbot"]) % bots.size()]
	var c: = Camera3D.new()
	add_child(c)
	var fr: = - s.global_basis.z
	c.global_position = s.global_position + fr * 2.6 + s.global_basis.x * 0.9 + Vector3(0, 1.55, 0)
	c.look_at(s.global_position + Vector3(0, 1.15, 0))
	c.fov = 50
	c.make_current()
	jugador.visible = false
	await get_tree().process_frame
	await get_tree().process_frame
get_viewport().get_texture().get_image().save_png(params["foto"])
get_tree().quit()
