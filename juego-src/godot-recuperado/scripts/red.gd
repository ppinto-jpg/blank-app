class_name Red
extends Node
signal estado_cambio(texto: String)
const PREFIJO: = "obt12g-"
const SENAL: = "wss://0.peerjs.com/peerjs?key=peerjs"
var ws: = WebSocketPeer.new()
var mp: = WebRTCMultiplayerPeer.new()
var anfitrion: = false
var codigo: = ""
var mi_id: = ""
var gid: = 1
var conexiones: = { }
var _latido: = 0.0
var _abierto: = false
var _foto_t: = 0.0
var _estado_t: = 0.0
var partida: Partida
var jugador: Jugador
var principal: Node3D
var cid_de_peer: = { }
var mi_cid: = -1
var remotos: = { }
var marcador_txt: = ""
var tiempo_txt: = ""
var texto_estado: = ""
var _vio_foto: = false
var _vio_estado: = false
func iniciar() -> void:
anfitrion = Juego.red == "anfitrion"
if anfitrion:
codigo = _codigo_nuevo()
mi_id = PREFIJO + codigo
mp.create_server()
else:
codigo = Juego.sala
gid = randi_range(2, 1 << 30)
mi_id = PREFIJO + "c" + str(gid)
mp.create_client(gid)
multiplayer.multiplayer_peer = mp
multiplayer.peer_connected.connect(_par_conectado)
multiplayer.peer_disconnected.connect(_par_desconectado)
var url: = _url_senal() + "&id=" + mi_id + "&token=" + str(randi()) + "&version=1.5.4"
ws.connect_to_url(url)
_estado("Conectando al servidor de salas…")
func _url_senal() -> String:
if OS.has_feature("web"):
var q: String = str(JavaScriptBridge.eval("new URLSearchParams(location.search).get('senal') || ''", true))
if q != "": return q
return SENAL
func _codigo_nuevo() -> String:
var letras: = "abcdefghjkmnpqrstuvwxyz23456789"
var c: = ""
for i in 5: c += letras[randi() % letras.length()]
return c
func _estado(t: String) -> void:
texto_estado = t
estado_cambio.emit(t)
print("[red] ", t)
func link() -> String:
if not OS.has_feature("web"): return codigo
var base: String = str(JavaScriptBridge.eval("location.origin + location.pathname", true))
return base + "?sala=" + codigo
func _enviar(m: Dictionary) -> void:
if ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
ws.send_text(JSON.stringify(m))
func _process(dt: float) -> void:
ws.poll()
var st: = ws.get_ready_state()
if st == WebSocketPeer.STATE_OPEN:
while ws.get_available_packet_count() > 0:
var m: Variant = JSON.parse_string(ws.get_packet().get_string_from_utf8())
if m is Dictionary: _senal(m)
_latido += dt
if _latido > 5.0:
_latido = 0.0
_enviar({ "type": "HEARTBEAT" })
elif st == WebSocketPeer.STATE_CLOSED and _abierto:
_abierto = false
if anfitrion: _estado("Se cortó el servidor de salas: los que ya entraron siguen, nadie nuevo puede entrar.")
_red_juego(dt)
func _senal(m: Dictionary) -> void:
var t: String = m.get("type", "")
var src: String = m.get("src", "")
var pl: Dictionary = m.get("payload", { }) if m.get("payload") is Dictionary else { }
match t:
"OPEN":
_abierto = true
if anfitrion:
	_estado("Sala «%s» abierta. Compartí el código o el link." % codigo)
else:
	_estado("Buscando la sala «%s»…" % codigo)
	var c: = _conexion(PREFIJO + codigo, 1)
	c.create_offer()
"ID-TAKEN":
_estado("Ese código de sala ya existe. Volvé al menú y probá de nuevo.")
"ERROR", "INVALID-KEY":
_estado("Error del servidor de salas: " + str(pl.get("msg", "")))
"EXPIRE":
_estado("No encuentro la sala «%s». ¿Está abierta la partida del anfitrión?" % codigo)
"OFFER":
if anfitrion:
	var c2: = _conexion(src, int(pl.get("gid", 0)))
	c2.set_remote_description("offer", pl["sdp"]["sdp"])
"ANSWER":
if conexiones.has(src):
	(conexiones[src] as WebRTCPeerConnection).set_remote_description("answer", pl["sdp"]["sdp"])
"CANDIDATE":
if conexiones.has(src):
	var cd: Dictionary = pl["candidate"]
	(conexiones[src] as WebRTCPeerConnection).add_ice_candidate(cd["sdpMid"], int(cd["sdpMLineIndex"]), cd["candidate"])
func _conexion(dst: String, id_godot: int) -> WebRTCPeerConnection:
var c: = WebRTCPeerConnection.new()
c.initialize({ "iceServers": [ { "urls": [ "stun:stun.l.google.com:19302", "stun:global.stun.twilio.com:3478"] }] })
c.session_description_created.connect(func(tipo: String, sdp: String):
c.set_local_description(tipo, sdp)
_enviar({ "type": "OFFER" if tipo == "offer" else "ANSWER", "dst": dst,
"payload": { "sdp": { "type": tipo, "sdp": sdp }, "gid": gid, "type": "data", "connectionId": "dc_" + mi_id } }))
c.ice_candidate_created.connect(func(mid: String, idx: int, cand: String):
_enviar({ "type": "CANDIDATE", "dst": dst,
"payload": { "candidate": { "candidate": cand, "sdpMid": mid, "sdpMLineIndex": idx }, "type": "data", "connectionId": "dc_" + mi_id } }))
mp.add_peer(c, id_godot)
conexiones[dst] = c
return c
func _par_conectado(id: int) -> void:
if not anfitrion and id == 1:
_estado("Conectado a la sala «%s»." % codigo)
hola.rpc_id(1, Juego.nombre)
func _par_desconectado(id: int) -> void:
if anfitrion and cid_de_peer.has(id):
var c: int = cid_de_peer[id]
cid_de_peer.erase(id)
if partida.p.has(c):
var n: Node = partida.p[c]["nodo"]
partida.aviso.emit("%s se fue de la sala" % partida.p[c]["nombre"])
partida.p.erase(c)
n.queue_free()
chau.rpc(c)
elif not anfitrion and id == 1:
_estado("Se cortó la conexión con el anfitrión.")
partida.aviso.emit("Se cortó la conexión con el anfitrión de la sala.")
@rpc("any_peer", "reliable")
func hola(nombre: String) -> void:
if not anfitrion: return
var id: = multiplayer.get_remote_sender_id()
var eq: = ""
if Juego.con_equipos():
var cuenta: = { "puente": 0, "proa": 0 }
for k in partida.p:
if partida.p[k]["tipo"] != "bot": cuenta[partida.p[k]["equipo"]] += 1
eq = "proa" if cuenta["proa"] < cuenta["puente"] else "puente"
var r: = Remoto.new()
r.nombre = nombre.substr(0, 16)
var c: = partida._agregar("remoto", r.nombre, eq, r)
r.cid = c
r.color = partida.color_de(c)
principal.add_child(r)
r.set_meta("peer", id)
cid_de_peer[id] = c
partida.p[c]["vivo"] = true
var lista: = []
for k in partida.p:
var v: Dictionary = partida.p[k]
lista.append([k, v["nombre"], v["equipo"]])
bienvenida.rpc_id(id, c, Juego.modo, lista)
alta.rpc(c, r.nombre, eq)
partida.aviso.emit("%s entró a la sala" % r.nombre)
partida._reaparecer(c)
@rpc("authority", "reliable")
func bienvenida(cid: int, modo: String, lista: Array) -> void:
mi_cid = cid
Juego.modo = modo
partida.modo = modo
partida.p.clear()
for e in lista:
_alta_local(e[0], e[1], e[2])
jugador.cid = cid
partida.aviso.emit("Entraste a la sala «%s» · %s" % [ codigo, Juego.MODOS[modo]["nombre"]])
@rpc("authority", "reliable")
func alta(cid: int, nombre: String, equipo: String) -> void:
if not partida.p.has(cid): _alta_local(cid, nombre, equipo)
@rpc("authority", "reliable")
func chau(cid: int) -> void:
if partida.p.has(cid):
var n: Node = partida.p[cid]["nodo"]
partida.p.erase(cid)
if n is Remoto: n.queue_free()
remotos.erase(cid)
func _alta_local(cid: int, nombre: String, equipo: String) -> void:
if cid == mi_cid:
partida.p[cid] = { "id": cid, "nombre": nombre, "equipo": equipo, "nodo": jugador, "vivo": true, "vida": 100.0,
"bajas": 0, "muertes": 0, "puntos": 0, "reaparece": 1000000000.0, "ultimo_dano": 0.0, "tipo": "jugador" }
return
var r: = Remoto.new()
r.cid = cid
r.nombre = nombre
partida.p[cid] = { "id": cid, "nombre": nombre, "equipo": equipo, "nodo": r, "vivo": true, "vida": 100.0,
"bajas": 0, "muertes": 0, "puntos": 0, "reaparece": 1000000000.0, "ultimo_dano": 0.0, "tipo": "remoto" }
r.color = partida.color_de(cid)
principal.add_child(r)
remotos[cid] = r
func _red_juego(dt: float) -> void:
if partida == null or multiplayer.multiplayer_peer == null: return
if mp.get_connection_status() != MultiplayerPeer.CONNECTION_CONNECTED: return
if anfitrion:
_foto_t += dt
if _foto_t >= 1.0 / 15.0 and not cid_de_peer.is_empty():
_foto_t = 0.0
foto.rpc(_armar_foto(), partida.texto_marcador(), partida.texto_tiempo())
elif mi_cid >= 0:
_estado_t += dt
if _estado_t >= 0.05:
_estado_t = 0.0
var h: = Vector2(jugador.velocity.x, jugador.velocity.z).length()
mi_estado.rpc_id(1, jugador.global_position, jugador.rotation.y, jugador.mirar_x, h, jugador.agachado, jugador.arma.disparos_hechos)
func _armar_foto() -> PackedFloat32Array:
var f: = PackedFloat32Array()
for c in partida.p:
var v: Dictionary = partida.p[c]
var n: Node3D = v["nodo"]
var yaw: = n.rotation.y
var pitch: = 0.0
var vel: = partida.velocidad_de(c)
var agach: = false
var disp: = 0
if n is Bot:
pitch = ( n as Bot).soldado.inclinacion ; agach = ( n as Bot).soldado.agachado ; disp = ( n as Bot).disparos
elif n is Jugador:
pitch = ( n as Jugador).mirar_x ; agach = ( n as Jugador).agachado ; disp = ( n as Jugador).arma.disparos_hechos
elif n is Remoto:
pitch = ( n as Remoto)._pitch ; agach = ( n as Remoto)._agachado ; disp = ( n as Remoto).disparos
f.append_array([c, n.global_position.x, n.global_position.y, n.global_position.z, yaw, pitch, vel,
1.0 if agach else 0.0, 1.0 if v["vivo"] else 0.0, v["vida"], v["bajas"], v["muertes"], v["puntos"], disp])
return f
@rpc("authority", "unreliable_ordered")
func foto(f: PackedFloat32Array, marcador: String, tiempo: String) -> void:
marcador_txt = marcador
tiempo_txt = tiempo
if not _vio_foto:
_vio_foto = true
print("[red] primera foto: ", f.size() / 14, " participantes; remotos ", remotos.size())
var i: = 0
while i + 13 < f.size():
var c: = int(f[i])
if partida.p.has(c):
var v: Dictionary = partida.p[c]
v["vida"] = f[i + 9] ; v["bajas"] = int(f[i + 10]) ; v["muertes"] = int(f[i + 11]) ; v["puntos"] = int(f[i + 12])
var vivo: = f[i + 8] > 0.5
if c != mi_cid and remotos.has(c):
	var r: Remoto = remotos[c]
	if vivo and not r.vivo: r.reaparecer(Vector3(f[i + 1], f[i + 2], f[i + 3]))
	elif not vivo and r.vivo: r.morir()
	r.recibir_estado(Vector3(f[i + 1], f[i + 2], f[i + 3]), f[i + 4], f[i + 5], f[i + 6], f[i + 7] > 0.5)
	var disp: = int(f[i + 13])
	if disp > r.disparos:
	if r.disparos > 0: r.disparo()
	r.disparos = disp
v["vivo"] = vivo
i += 14
@rpc("any_peer", "unreliable_ordered")
func mi_estado(pos: Vector3, yaw: float, pitch: float, vel: float, agach: bool, disparos: int) -> void:
var id: = multiplayer.get_remote_sender_id()
if not cid_de_peer.has(id): return
var c: int = cid_de_peer[id]
var r: Remoto = partida.p[c]["nodo"]
if not _vio_estado:
_vio_estado = true
print("[red] primer estado del invitado: ", pos)
if not partida.p[c]["vivo"]: return
r.recibir_estado(pos, yaw, pitch, vel, agach)
if disparos > r.disparos:
r.disparo()
r.disparos = disparos
partida.ruido_disparo(c, r.pecho())
@rpc("any_peer", "reliable")
func pedir_dano(victima: int, cuanto: float, cabeza: bool) -> void:
var id: = multiplayer.get_remote_sender_id()
if not cid_de_peer.has(id): return
partida.danar(victima, clampf(cuanto, 0.0, 160.0), cid_de_peer[id], partida.pecho_de(victima), cabeza)
func enviar_baja(asesino: String, victima: String, cabeza: bool, ca: Color, cv: Color) -> void:
if anfitrion and not cid_de_peer.is_empty(): evento_baja.rpc(asesino, victima, cabeza, ca, cv)
func enviar_aviso(t: String) -> void:
if anfitrion and not cid_de_peer.is_empty(): evento_aviso.rpc(t)
@rpc("authority", "reliable")
func evento_baja(asesino: String, victima: String, cabeza: bool, ca: Color, cv: Color) -> void:
partida.baja.emit(asesino, victima, cabeza, ca, cv)
@rpc("authority", "reliable")
func evento_aviso(t: String) -> void:
partida.aviso.emit(t)
func avisar_dano(c: int, cuanto: float, desde: Vector3) -> void:
var r: Node = partida.p[c]["nodo"]
if r.has_meta("peer"): te_pegaron.rpc_id(r.get_meta("peer"), cuanto, desde)
func avisar_muerte(c: int) -> void:
var r: Node = partida.p[c]["nodo"]
if r.has_meta("peer"): moriste.rpc_id(r.get_meta("peer"))
func avisar_reaparicion(c: int, pos: Vector3) -> void:
var r: Node = partida.p[c]["nodo"]
if r.has_meta("peer"): reaparece.rpc_id(r.get_meta("peer"), pos)
func avisar_fin(ganador: String) -> void:
if anfitrion and not cid_de_peer.is_empty(): fin.rpc(ganador)
@rpc("authority", "reliable")
func te_pegaron(cuanto: float, desde: Vector3) -> void:
jugador.herido(cuanto, desde)
if partida.p.has(mi_cid): partida.p[mi_cid]["ultimo_dano"] = Time.get_ticks_msec() / 1000.0
@rpc("authority", "reliable")
func moriste() -> void:
if partida.p.has(mi_cid): partida.p[mi_cid]["vivo"] = false
jugador.morir()
@rpc("authority", "reliable")
func reaparece(pos: Vector3) -> void:
if partida.p.has(mi_cid): partida.p[mi_cid]["vivo"] = true
jugador.reaparecer_en(pos)
@rpc("authority", "reliable")
func fin(ganador: String) -> void:
partida.terminada = true
partida.ganador = ganador
