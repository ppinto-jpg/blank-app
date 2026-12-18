class_name Arma
extends Node3D
var jugador: Jugador
var brazos: Soldado
var soporte: Node3D
var fogonazo: MeshInstance3D
var luz_fogonazo: OmniLight3D
var apuntando: = false
var balanceo: = Vector2.ZERO
var cadencia: = 0.1
var espera: = 0.0
var cargador: = 30
var reserva: = 120
var recargando: = 0.0
var patada: = Vector3.ZERO
var _patada_v: = Vector3.ZERO
var _apuntar: = 0.0
var marcas: Array[MeshInstance3D] = []
var mat_marca: StandardMaterial3D
var _mano_izq_base: = Vector3.ZERO
var _cargador_base: = Vector3.ZERO
const ARMAS: = {
"fusil": { "cargador": 30, "cadencia": 0.1, "auto": true, "dano": 32.0, "cabeza": 100.0, "piernas": 24.0,
"patada": Vector3(9.0, 6.0, 5.0), "subida": 0.008, "tono": 1.0, "vol": -2.0, "recarga": 2.0, "fov": 55.0,
"cadera": Vector3(0.15, -0.205, -0.32), "mira": Vector3(0.0, -0.125, -0.2) },
"pistola": { "cargador": 15, "cadencia": 0.16, "auto": false, "dano": 27.0, "cabeza": 85.0, "piernas": 20.0,
"patada": Vector3(11.0, 10.0, 4.0), "subida": 0.012, "tono": 1.4, "vol": -7.0, "recarga": 1.5, "fov": 64.0,
"cadera": Vector3(0.13, -0.165, -0.3), "mira": Vector3(0.0, -0.072, -0.26) },
}
var tipo: = "fusil"
var disparos_hechos: = 0
var municion: = { "fusil": [ 30, 120], "pistola": [ 15, 60] }
var _cambio: = 0.0
var _gatillo_antes: = false
var _golpe: = 0.0
var _golpe_hecho: = false
var POS_CADERA: = Vector3(0.15, -0.205, -0.32)
var POS_MIRA: = Vector3(0.0, -0.125, -0.2)
var RECARGA: = 2.0
func _ready() -> void:
var cam: = get_parent() as Camera3D
brazos = Soldado.new()
brazos.primera_persona = true
cam.add_child.call_deferred(brazos)
await brazos.ready
brazos.position = Soldado.EN_CAMARA
brazos.rotation.y = Soldado.GIRO_CAMARA
soporte = brazos.soporte
_mano_izq_base = brazos.obj_izq.position
_cargador_base = brazos.cargador.position
_poner_fogonazo(brazos.fusil.find_child("Boca", true, false))
mat_marca = StandardMaterial3D.new()
mat_marca.albedo_color = Color(0.04, 0.04, 0.04)
mat_marca.albedo_texture = _textura_marca()
mat_marca.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
mat_marca.roughness = 0.9
func _poner_fogonazo(boca: Node3D) -> void:
if fogonazo: fogonazo.queue_free()
if luz_fogonazo: luz_fogonazo.queue_free()
fogonazo = MeshInstance3D.new()
var q: = QuadMesh.new()
q.size = Vector2(0.16, 0.16)
fogonazo.mesh = q
var fm: = StandardMaterial3D.new()
fm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
fm.albedo_color = Color(1.0, 0.8, 0.45)
fm.albedo_texture = _textura_fogonazo()
fm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
fm.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
fm.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
fogonazo.material_override = fm
fogonazo.visible = false
boca.add_child(fogonazo)
fogonazo.position = Vector3(0, 0, -0.06)
luz_fogonazo = OmniLight3D.new()
luz_fogonazo.light_color = Color(1.0, 0.75, 0.4)
luz_fogonazo.omni_range = 4.0
luz_fogonazo.light_energy = 0.0
boca.add_child(luz_fogonazo)
func cambiar(nuevo: String) -> void:
if nuevo == tipo or _cambio > 0.0 or recargando > 0.0 or soporte == null: return
municion[tipo] = [ cargador, reserva]
_cambio = 0.5
await get_tree().create_timer(0.22).timeout
tipo = nuevo
var d: Dictionary = ARMAS[tipo]
cargador = municion[tipo][0] ; reserva = municion[tipo][1]
cadencia = d["cadencia"] ; POS_CADERA = d["cadera"] ; POS_MIRA = d["mira"] ; RECARGA = d["recarga"]
brazos.usar(tipo)
_mano_izq_base = brazos.obj_izq.position
_cargador_base = brazos.cargador.position
_poner_fogonazo(brazos.arma_nodo().find_child("Boca", true, false))
Sonido.reproducir("recarga", global_position, -16.0, 1.6)
func golpear() -> void:
if _golpe > 0.0 or _cambio > 0.0 or soporte == null: return
_golpe = 0.55
_golpe_hecho = false
func _textura_fogonazo() -> ImageTexture:
var n: = 64
var img: = Image.create(n, n, false, Image.FORMAT_RGBA8)
for y in n:
for x in n:
var p: = Vector2(x - n / 2.0, y - n / 2.0) / ( n / 2.0)
var r: = p.length()
var rayos: float = pow(max(0.0, 1.0 - abs(p.x * p.y) * 12.0), 3.0) * max(0.0, 1.0 - r)
var a: float = clampf(maxf(rayos, 1.0 - r * 2.2), 0.0, 1.0)
img.set_pixel(x, y, Color(1, 1, 1, a))
return ImageTexture.create_from_image(img)
func _textura_marca() -> ImageTexture:
var n: = 32
var img: = Image.create(n, n, false, Image.FORMAT_RGBA8)
for y in n:
for x in n:
var r: = Vector2(x - n / 2.0, y - n / 2.0).length() / ( n / 2.0)
var a: = clampf(1.3 - r * 1.3, 0.0, 1.0) * ( 0.75 + randf() * 0.25)
img.set_pixel(x, y, Color(1, 1, 1, a if r < 1.0 else 0.0))
return ImageTexture.create_from_image(img)
func _process(dt: float) -> void:
if soporte == null: return
espera = max(0.0, espera - dt)
apuntando = ( Input.is_mouse_button_pressed(MOUSE_BUTTON_RIGHT) or(get_meta("apuntar_tactil", false) as bool)) and recargando <= 0.0
_apuntar = move_toward(_apuntar, 1.0 if apuntando else 0.0, dt * 6.0)
var k: = _apuntar * _apuntar * ( 3.0 - 2.0 * _apuntar)
var cam: = get_parent() as Camera3D
cam.fov = lerp(Juego.campo_vision, float(ARMAS[tipo]["fov"]), k)
_patada_v += ( - patada * 180.0 - _patada_v * 18.0) * dt
patada += _patada_v * dt
var base: = POS_CADERA.lerp(POS_MIRA, k)
var pos: = base + Vector3(balanceo.x, balanceo.y, 0.0) * ( 1.0 - k * 0.8) + Vector3(0, patada.y * 0.01, patada.x * 0.05)
var rot: = Vector3(patada.y * 0.05, 0.0, patada.z * 0.04)
var t: = Time.get_ticks_msec() / 1000.0
pos.y += sin(t * 1.6) * 0.0025 * ( 1.0 - k * 0.7)
pos.x += sin(t * 0.8) * 0.0015 * ( 1.0 - k * 0.7)
if recargando > 0.0:
recargando -= dt
var r: = _recarga(1.0 - recargando / RECARGA)
pos += r[0]
rot += r[1]
if recargando <= 0.0:
var n: int = min(int(ARMAS[tipo]["cargador"]) - cargador, reserva)
cargador += n
reserva -= n
brazos.cargador.position = _cargador_base
brazos.cargador.visible = true
brazos.obj_izq.position = _mano_izq_base
if _cambio > 0.0:
_cambio -= dt
var c: = sin(clampf(_cambio / 0.5, 0.0, 1.0) * PI)
pos += Vector3(0.0, -0.22, 0.05) * c
rot += Vector3(-0.6, 0.0, 0.3) * c
if _golpe > 0.0:
_golpe -= dt
var g: = 1.0 - _golpe / 0.55
var ida: = sin(clampf(g / 0.45, 0.0, 1.0) * PI * 0.5) if g < 0.45 else 1.0 - ( g - 0.45) / 0.55
pos += Vector3(-0.12, 0.05, -0.2) * ida
rot += Vector3(0.2, 0.9, 0.5) * ida
if g > 0.3 and not _golpe_hecho:
_golpe_hecho = true
_impacto_golpe(cam)
if tipo == "pistola":
var cor: Node3D = brazos.pistola.find_child("Corredera", true, false)
if cor: cor.position.z = clampf((espera - cadencia + 0.07) / 0.07, 0.0, 1.0) * 0.022
var tr: = cam.global_transform.translated_local(pos)
tr.basis = tr.basis * Basis.from_euler(rot)
soporte.global_transform = tr
var gatillo: = Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT) and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED and jugador.vivo
gatillo = gatillo or(get_meta("disparo_tactil", false) as bool)
var semi_ok: bool = ARMAS[tipo]["auto"] or not _gatillo_antes
_gatillo_antes = gatillo
if Input.is_physical_key_pressed(KEY_1): cambiar("fusil")
if Input.is_physical_key_pressed(KEY_2): cambiar("pistola")
if(Input.is_physical_key_pressed(KEY_V) or Input.is_mouse_button_pressed(MOUSE_BUTTON_MIDDLE)) and jugador.vivo: golpear()
if gatillo and semi_ok and espera <= 0.0 and recargando <= 0.0 and _cambio <= 0.0 and _golpe <= 0.0:
if cargador > 0:
_disparar()
else:
recargar()
if Input.is_physical_key_pressed(KEY_R):
recargar()
var f: = espera > cadencia - 0.035
fogonazo.visible = f
luz_fogonazo.light_energy = 2.5 if f else 0.0
if f:
fogonazo.rotation.z = randf() * TAU
fogonazo.scale = Vector3.ONE * randf_range(0.8, 1.25)
func _recarga(u: float) -> Array:
var c: = brazos.cargador
var mano: = brazos.obj_izq
var abajo: = Vector3(0, -0.12, 0.02)
var fuera: = Vector3(0, -0.32, 0.06)
var inclina: = _tramo(u, 0.0, 0.15) - _tramo(u, 0.82, 1.0)
var off: = Vector3(-0.03, 0.035, 0.02) * inclina
var rot: = Vector3(0.12, 0.08, 0.55) * inclina
if u < 0.18:
var a: = _tramo(u, 0.05, 0.18)
mano.position = _mano_izq_base.lerp(_cargador_base + abajo, a)
elif u < 0.36:
var a: = _tramo(u, 0.2, 0.36)
c.position = _cargador_base.lerp(_cargador_base + fuera, a)
mano.position = c.position + abajo
elif u < 0.52:
var a: = _tramo(u, 0.36, 0.44) - _tramo(u, 0.44, 0.52)
c.visible = u > 0.44
mano.position = _cargador_base + fuera + abajo + Vector3(-0.1, -0.25, 0.1) * a
c.position = _cargador_base + fuera
elif u < 0.68:
c.visible = true
var a: = _tramo(u, 0.52, 0.66)
c.position = ( _cargador_base + fuera).lerp(_cargador_base, a)
mano.position = c.position + abajo
elif u < 0.74:
var a: = _tramo(u, 0.68, 0.71) - _tramo(u, 0.71, 0.74)
c.position = _cargador_base
mano.position = _cargador_base + abajo + Vector3(0, -0.03 * ( 1.0 - a), 0)
rot.x += a * 0.05
else:
var a: = _tramo(u, 0.74, 0.9)
mano.position = ( _cargador_base + abajo).lerp(_mano_izq_base, a)
return[off, rot]
func _tramo(u: float, a: float, b: float) -> float:
var x: = clampf((u - a) / ( b - a), 0.0, 1.0)
return x * x * ( 3.0 - 2.0 * x)
func _unhandled_input(e: InputEvent) -> void:
if e is InputEventMouseButton and e.pressed and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
if e.button_index in[MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN]:
cambiar("pistola" if tipo == "fusil" else "fusil")
if e is InputEventKey and e.pressed and not e.echo and e.physical_keycode == KEY_Q:
cambiar("pistola" if tipo == "fusil" else "fusil")
func _impacto_golpe(cam: Camera3D) -> void:
if jugador.partida == null: return
var origen: = cam.global_position
var frente: = - cam.global_basis.z
for c in jugador.partida.enemigos_de(jugador.cid):
var t: Vector3 = jugador.partida.pecho_de(c)
var a: = t - origen
if a.length() > 2.3 or frente.dot(a.normalized()) < 0.55: continue
var n: Node3D = jugador.partida.p[c]["nodo"]
var espalda: = ( - n.global_basis.z).dot(a.normalized()) > 0.3
jugador.partida.danar(c, 150.0 if espalda else 55.0, jugador.cid, t, false)
Sonido.reproducir("impacto_cuerpo", t, 0.0, 0.8)
return
var q: = PhysicsRayQueryParameters3D.create(origen, origen + frente * 1.8, 1)
var h: = get_world_3d().direct_space_state.intersect_ray(q)
if h: Sonido.reproducir("impacto_chapa", h.position, -4.0, 0.7)
func recargar() -> void:
if recargando > 0.0 or cargador >= ARMAS[tipo]["cargador"] or reserva <= 0 or _cambio > 0.0:
return
recargando = RECARGA
Sonido.reproducir("recarga", global_position, -4.0)
func _disparar() -> void:
espera = cadencia
cargador -= 1
disparos_hechos += 1
var k: = 0.45 if apuntando else 1.0
var pd: Vector3 = ARMAS[tipo]["patada"]
_patada_v += Vector3(pd.x, pd.y, randf_range(- pd.z, pd.z)) * k
jugador.mirar_x = min(jugador.mirar_x + float(ARMAS[tipo]["subida"]) * ( 0.6 if apuntando else 1.0), deg_to_rad(88))
jugador.mirar_y += randf_range(-0.003, 0.003)
var cam: = get_parent() as Camera3D
var origen: = cam.global_position
var abre: = 0.0 if apuntando else 0.012
var dir: = ( - cam.global_basis.z + cam.global_basis.x * randf_range(- abre, abre) + cam.global_basis.y * randf_range(- abre, abre)).normalized()
var q: = PhysicsRayQueryParameters3D.create(origen, origen + dir * 250.0, 1 | 2)
q.exclude = [ jugador.get_rid()]
var hit: = get_world_3d().direct_space_state.intersect_ray(q)
if hit:
var col: Object = hit.collider
if col and col.has_meta("cid") and jugador.partida:
var c: int = col.get_meta("cid")
var alto: float = hit.position.y - ( col as Node3D).global_position.y
var agach: bool = col is Bot and(col as Bot).soldado.agachado
var cabeza: = alto > ( 1.05 if agach else 1.47)
var piernas: = alto < ( 0.45 if agach else 0.85)
var dw: Dictionary = ARMAS[tipo]
var dano: float = dw["cabeza"] if cabeza else(dw["piernas"] if piernas else dw["dano"])
var dist: = origen.distance_to(hit.position)
if dist > 35.0: dano *= clampf(1.0 - ( dist - 35.0) / 120.0, 0.7, 1.0)
jugador.partida.danar(c, dano, jugador.cid, hit.position, cabeza)
Sonido.reproducir("impacto_cuerpo", hit.position, -2.0)
else:
_marca(hit.position, hit.normal)
Sonido.reproducir("impacto_chapa", hit.position, -6.0)
Sonido.reproducir("fusil_disparo", origen, ARMAS[tipo]["vol"], ARMAS[tipo]["tono"])
if jugador.partida: jugador.partida.ruido_disparo(jugador.cid, origen)
func _marca(p: Vector3, n: Vector3) -> void:
var m: = MeshInstance3D.new()
var q: = QuadMesh.new()
q.size = Vector2(0.05, 0.05) * randf_range(0.8, 1.2)
m.mesh = q
m.material_override = mat_marca
get_tree().current_scene.add_child(m)
m.global_position = p + n * 0.004
var arriba: = Vector3.UP if abs(n.y) < 0.95 else Vector3.FORWARD
m.look_at(p - n, arriba)
m.rotate_object_local(Vector3.FORWARD, randf() * TAU)
marcas.append(m)
if marcas.size() > 120:
marcas.pop_front().queue_free()
