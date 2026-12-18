class_name Partida
extends Node3D
signal baja(asesino: String, victima: String, cabeza: bool, color_a: Color, color_v: Color)
signal aviso(texto: String)
signal impacto(cabeza: bool, mato: bool)
var modo: = "equipos"
var jugador: Jugador
var principal: Node3D
var p: = { }
var _sig: = 0
var tiempo: = 360.0
var terminada: = false
var ganador: = ""
var marcador: = { "puente": 0, "proa": 0 }
var meta: = 30
var bases: Array = []
var sitios: Array = []
var bomba: = { }
var ronda: = 0
var rondas: = { "puente": 0, "proa": 0 }
var atacantes: = "proa"
var cajas: Array = []
var _ruido: Array = []
var _marcas: Array = []
var mat_marca: StandardMaterial3D
var nav_listo: = false
var red: Red
var espejo: = false
var _puntos_t: = 0.0
const NOMBRES_BOT: = [ "Contramaestre", "Timonel", "Gaviero", "Fogonero", "Cocinero", "Marconi", "Calderero", "Tercer oficial",
"Pañolero", "Aceitero", "Grumete", "Electricista", "Mecánico", "Vigía", "Práctico", "Botero"]
func _ready() -> void:
modo = Juego.modo
mat_marca = StandardMaterial3D.new()
mat_marca.albedo_color = Color(0.04, 0.04, 0.04)
mat_marca.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
var mapa: = get_world_3d().navigation_map
var espera: = 0
while espera < 300 and(NavigationServer3D.map_get_iteration_id(mapa) == 0 or NavigationServer3D.map_get_random_point(mapa, 1, false) == Vector3.ZERO):
await get_tree().physics_frame
espera += 1
print("[nav] lista tras ", espera, " cuadros; regiones ", NavigationServer3D.map_get_regions(mapa).size(), " punto ", NavigationServer3D.map_get_closest_point(mapa, Vector3(0, 12, 0)))
await get_tree().physics_frame
nav_listo = true
if espejo: return
_empezar()
func _empezar() -> void:
var eq_j: = "puente" if Juego.con_equipos() else ""
_agregar("jugador", Juego.nombre, eq_j, jugador)
jugador.cid = 0
var n: int = Juego.bots
for i in n:
var eq: = ""
if Juego.con_equipos():
eq = "puente" if i < n / 2 else "proa"
var b: = Bot.new()
b.partida = self
b.dif = Juego.DIFICULTAD[Juego.dificultad]
b.equipo = eq
b.nombre = NOMBRES_BOT[i % NOMBRES_BOT.size()]
b.cid = _agregar("bot", b.nombre, eq, b)
principal.add_child(b)
match modo:
"todos": meta = 30 ; tiempo = 360.0
"equipos": meta = 30 ; tiempo = 480.0
"conquista": meta = 200 ; tiempo = 600.0 ; _armar_bases()
"bomba": meta = 4 ; _armar_sitios() ; _ronda_bomba(true) ; return
_armar_cajas()
for c in p: _reaparecer(c)
aviso.emit(Juego.MODOS[modo]["nombre"] + ( "" if eq_j == "" else " · jugás en el equipo Puente"))
func _agregar(tipo: String, nombre: String, equipo: String, nodo: Node) -> int:
var c: = _sig
_sig += 1
p[c] = { "id": c, "nombre": nombre, "equipo": equipo, "nodo": nodo, "vivo": false, "vida": 100.0,
"bajas": 0, "muertes": 0, "puntos": 0, "reaparece": 0.0, "ultimo_dano": 0.0, "tipo": tipo }
return c
func color_de(c: int) -> Color:
var eq: String = p[c]["equipo"]
if eq != "": return Juego.EQUIPOS[eq]["color"]
return Color.from_hsv(fmod(c * 0.137, 1.0), 0.6, 0.85)
func es_enemigo(a: int, b: int) -> bool:
if a == b: return false
var ea: String = p[a]["equipo"]
return ea == "" or ea != p[b]["equipo"]
func enemigos_de(c: int) -> Array:
var r: = []
for k in p:
if p[k]["vivo"] and es_enemigo(c, k) and not(p[k]["nodo"] as Node).has_meta("dios"): r.append(k)
return r
func pecho_de(c: int) -> Vector3:
var n: Node3D = p[c]["nodo"]
if n is Bot: return(n as Bot).pecho()
if n is Jugador: return(n as Jugador).global_position + Vector3(0, 0.8 if(n as Jugador).agachado else 1.3, 0)
if n.has_method("pecho"): return n.pecho()
return n.global_position + Vector3(0, 1.3, 0)
func velocidad_de(c: int) -> float:
if not p.has(c): return 0.0
var n: Node3D = p[c]["nodo"]
if n is CharacterBody3D: return Vector2((n as CharacterBody3D).velocity.x, ( n as CharacterBody3D).velocity.z).length()
return 0.0
func danar(victima: int, cuanto: float, atacante: int, donde: Vector3, cabeza: bool) -> void:
if espejo:
if atacante == jugador.cid and p.has(victima) and p[victima]["vivo"]:
red.pedir_dano.rpc_id(1, victima, cuanto, cabeza)
impacto.emit(cabeza, false)
return
if terminada or not p.has(victima): return
var v: Dictionary = p[victima]
if not v["vivo"]: return
if(v["nodo"] as Node).has_meta("dios"): return
if atacante != -1 and p.has(atacante) and not es_enemigo(atacante, victima): return
v["vida"] -= cuanto
v["ultimo_dano"] = Time.get_ticks_msec() / 1000.0
var n: Node = v["nodo"]
if n is Bot and atacante != -1:
(n as Bot).alertar(atacante, pecho_de(atacante))
if n is Jugador and atacante != -1:
(n as Jugador).herido(cuanto, pecho_de(atacante))
var mato: bool = v["vida"] <= 0.0
if atacante == jugador.cid: impacto.emit(cabeza, mato)
if v["tipo"] == "remoto" and red and atacante != -1:
red.avisar_dano(victima, cuanto, pecho_de(atacante))
if mato:
_matar(victima, atacante, cabeza)
func _matar(victima: int, atacante: int, cabeza: bool) -> void:
var v: Dictionary = p[victima]
v["vivo"] = false
v["vida"] = 0.0
v["muertes"] += 1
v["reaparece"] = 4.0 if modo != "bomba" else 1000000000.0
var n: Node = v["nodo"]
if n is Bot: ( n as Bot).morir()
elif n is Jugador: ( n as Jugador).morir()
elif n is Remoto:
(n as Remoto).morir()
if red: red.avisar_muerte(victima)
var nom_a: = "el mar"
var col_a: = Color(0.7, 0.8, 0.9)
if atacante != -1 and p.has(atacante):
var a: Dictionary = p[atacante]
a["bajas"] += 1
a["puntos"] += 100 + ( 25 if cabeza else 0)
nom_a = a["nombre"]
col_a = color_de(atacante)
if a["equipo"] != "" and modo == "equipos": marcador[a["equipo"]] += 1
baja.emit(nom_a, v["nombre"], cabeza, col_a, color_de(victima))
if red: red.enviar_baja(nom_a, v["nombre"], cabeza, col_a, color_de(victima))
print("[baja] %.1f %s -> %s%s | %s" % [ Time.get_ticks_msec() / 1000.0, nom_a, v["nombre"], " (cabeza)" if cabeza else "", texto_marcador()])
if n is Bot and bomba.get("cargador", -2) == victima:
bomba["cargador"] = -1
bomba["suelta"] = ( n as Bot).global_position
_revisar_fin()
func ruido_disparo(c: int, pos: Vector3) -> void:
if p.has(c): p[c]["disparo"] = Time.get_ticks_msec() / 1000.0
for k in p:
var n: Node = p[k]["nodo"]
if n is Bot and p[k]["vivo"] and es_enemigo(k, c) and(n as Bot).global_position.distance_to(pos) < 40.0:
if(n as Bot).enemigo == -1:
	(n as Bot).alertar(c, pos)
func marca_bala(pos: Vector3, nor: Vector3) -> void:
var m: = MeshInstance3D.new()
var q: = QuadMesh.new()
q.size = Vector2(0.05, 0.05)
m.mesh = q
m.material_override = mat_marca
principal.add_child(m)
m.global_position = pos + nor * 0.004
m.look_at(pos - nor, Vector3.UP if absf(nor.y) < 0.95 else Vector3.FORWARD)
_marcas.append(m)
if _marcas.size() > 80: _marcas.pop_front().queue_free()
func _punto_nav(zona: Dictionary = { }) -> Vector3:
var mapa: = get_world_3d().navigation_map
for i in 60:
var q: = NavigationServer3D.map_get_random_point(mapa, 1, false)
if q.y < 11.0 and not zona.get("bajo", false): continue
if zona.has("x0") and(q.x < zona["x0"] or q.x > zona["x1"]): continue
if zona.has("cerca") and q.distance_to(zona["cerca"]) > zona.get("radio", 10.0): continue
if q.y > ( 18.6 if zona.get("spawn", false) else 26.0): continue
if not _conectado(q): continue
return q
return NavigationServer3D.map_get_random_point(mapa, 1, false)
func _conectado(q: Vector3) -> bool:
var mapa: = get_world_3d().navigation_map
var centro: = Vector3(-8.0, 11.83, 0.0)
var camino: = NavigationServer3D.map_get_path(mapa, q, centro, true)
return camino.size() > 0 and camino[camino.size() - 1].distance_to(centro) < 2.5 and camino[0].distance_to(q) < 1.0
func _lado(eq: String) -> Dictionary:
if modo == "bomba":
return { "x0": 22.0, "x1": 55.0 } if eq == atacantes else { "x0": -45.0, "x1": -10.0 }
return { "x0": -75.0, "x1": -25.0 } if eq == "puente" else { "x0": 20.0, "x1": 66.0 }
func punto_aparicion(c: int) -> Vector3:
var eq: String = p[c]["equipo"]
if modo == "conquista":
var mias: = bases.filter(func(b): return b["dueno"] == eq)
if not mias.is_empty():
var b: Dictionary = mias[randi() % mias.size()]
return _punto_nav({ "cerca": b["pos"], "radio": 9.0 })
if eq != "":
var z: = _lado(eq) ; z["spawn"] = true
return _punto_nav(z)
var mejor: = Vector3.ZERO
var mejor_d: = -1.0
for i in 10:
var q: = _punto_nav({ "spawn": true })
var dmin: = 1000000000.0
for k in enemigos_de(c):
dmin = minf(dmin, q.distance_to(pecho_de(k)))
if dmin > mejor_d:
mejor_d = dmin ; mejor = q
return mejor
func _reaparecer(c: int) -> void:
var v: Dictionary = p[c]
v["vivo"] = true
v["vida"] = 100.0
var pos: = punto_aparicion(c) + Vector3(0, 0.1, 0)
var n: Node = v["nodo"]
if n is Bot: ( n as Bot).reaparecer(pos)
elif n is Jugador: ( n as Jugador).reaparecer_en(pos)
elif n is Remoto:
(n as Remoto).reaparecer(pos)
if red: red.avisar_reaparicion(c, pos)
func objetivo_de(b: Bot) -> Vector3:
match modo:
"conquista":
var mejor: = Vector3.ZERO
var md: = 1000000000.0
for base in bases:
	if base["dueno"] == b.equipo and base["quien"] != "disputa": continue
	var d: float = b.global_position.distance_to(base["pos"]) + randf() * 25.0
	if d < md: md = d ; mejor = base["pos"]
if md < 1000000000.0: return _punto_nav({ "cerca": mejor, "radio": 4.0 })
"bomba":
if bomba.get("activa", false):
	var plantada: bool = bomba.get("plantada", false)
	if b.equipo == atacantes:
	if plantada: return _punto_nav({ "cerca": bomba["pos"], "radio": 6.0, "bajo": true })
	var s: Dictionary = sitios[bomba["sitio_ataque"]]
	return s["pos"]
	else:
	if plantada: return bomba["pos"]
	var s2: Dictionary = sitios[b.cid % sitios.size()]
	return _punto_nav({ "cerca": s2["pos"], "radio": 7.0, "bajo": true })
"equipos":
var otro: = "proa" if b.equipo == "puente" else "puente"
var r: = randf()
if r < 0.35: return _punto_nav({ "x0": -35.0, "x1": 25.0 })
if r < 0.6: return _punto_nav(_lado(otro))
var tiro: = _tiro_reciente(b)
if tiro != Vector3.INF: return _punto_nav({ "cerca": tiro, "radio": 8.0 })
"todos":
var tiro2: = _tiro_reciente(b)
if tiro2 != Vector3.INF and randf() < 0.7: return _punto_nav({ "cerca": tiro2, "radio": 8.0 })
return _punto_nav()
func _tiro_reciente(b: Bot) -> Vector3:
var ahora: = Time.get_ticks_msec() / 1000.0
var mejor: = Vector3.INF
var md: = 1000000000.0
for c in p:
if not p[c]["vivo"] or not es_enemigo(b.cid, c): continue
if ahora - p[c].get("disparo", -100.0) > 10.0: continue
var d: = b.global_position.distance_to(pecho_de(c))
if d < md: md = d ; mejor = pecho_de(c)
return mejor
func _process(dt: float) -> void:
if not nav_listo or terminada or espejo: return
if modo != "bomba":
tiempo -= dt
if tiempo <= 0.0:
tiempo = 0.0
_terminar_por_tiempo()
return
for c in p:
var v: Dictionary = p[c]
if not v["vivo"] and v["reaparece"] < 100000000.0:
v["reaparece"] -= dt
if v["reaparece"] <= 0.0:
	_reaparecer(c)
match modo:
"conquista": _paso_bases(dt)
"bomba": _paso_bomba(dt)
_paso_cajas(dt)
func _revisar_fin() -> void:
match modo:
"todos":
for c in p:
	if p[c]["bajas"] >= meta: _fin(p[c]["nombre"])
"equipos":
for eq in marcador:
	if marcador[eq] >= meta: _fin(eq)
"bomba":
_revisar_ronda()
func _terminar_por_tiempo() -> void:
if modo == "todos":
var mejor: = -1
for c in p:
if mejor == -1 or p[c]["bajas"] > p[mejor]["bajas"]: mejor = c
_fin(p[mejor]["nombre"])
else:
_fin("puente" if marcador["puente"] >= marcador["proa"] else "proa")
func _fin(quien: String) -> void:
if terminada: return
terminada = true
ganador = Juego.EQUIPOS[quien]["nombre"] if Juego.EQUIPOS.has(quien) else quien
var mio: String = p[jugador.cid]["equipo"] if p.has(jugador.cid) else ""
var gane: bool = ( quien == mio) if mio != "" else(p.has(jugador.cid) and quien == p[jugador.cid]["nombre"])
if red: red.avisar_fin(ganador)
print("[fin] gana ", ganador)
aviso.emit(("¡Ganaste! " if gane else "Perdiste. ") + "Gana " + ganador)
func tabla() -> Array:
var r: = p.values()
r.sort_custom(func(a, b): return a["puntos"] > b["puntos"] if a["puntos"] != b["puntos"] else a["bajas"] > b["bajas"])
return r
func texto_marcador() -> String:
if espejo: return red.marcador_txt if red else ""
match modo:
"todos":
if p.is_empty(): return ""
var lider: Dictionary = tabla()[0]
return "Vos %d · Líder %s %d / %d" % [ p[jugador.cid]["bajas"] if p.has(jugador.cid) else 0, lider["nombre"], lider["bajas"], meta]
"equipos": return "Puente %d · Proa %d  (a %d)" % [ marcador["puente"], marcador["proa"], meta]
"conquista": return "Puente %d · Proa %d  (a %d)" % [ marcador["puente"], marcador["proa"], meta]
"bomba": return "Ronda %d · Puente %d · Proa %d  (a %d)" % [ ronda, rondas["puente"], rondas["proa"], meta]
return ""
func texto_tiempo() -> String:
if espejo: return red.tiempo_txt if red else ""
var t: float = tiempo if modo != "bomba" else float(bomba.get("tiempo", 0.0))
return "%d:%02d" % [ int(t) / 60, int(t) % 60]
func _armar_bases() -> void:
var f: = FileAccess.open("res://data/colisiones.json", FileAccess.READ)
var d: Dictionary = JSON.parse_string(f.get_as_text())
var mapa: = get_world_3d().navigation_map
for b in d.get("bases", []):
var pos: = Vector3(b["p"][0], b["p"][1], b["p"][2])
pos = NavigationServer3D.map_get_closest_point(mapa, pos)
var dueno: = "puente" if pos.x < -30 else("proa" if pos.x > 40 else "")
var nodo: = _bandera(pos, b["id"])
bases.append({ "id": b["id"], "nombre": b["name"], "pos": pos, "dueno": dueno, "prog": 1.0 if dueno != "" else 0.0, "quien": "", "nodo": nodo })
func _bandera(pos: Vector3, letra: String) -> Node3D:
var n: = Node3D.new()
principal.add_child(n)
n.global_position = pos
var mastil: = MeshInstance3D.new()
var cil: = CylinderMesh.new() ; cil.top_radius = 0.03 ; cil.bottom_radius = 0.03 ; cil.height = 3.0
mastil.mesh = cil ; mastil.position.y = 1.5
var mm: = StandardMaterial3D.new() ; mm.albedo_color = Color(0.7, 0.7, 0.7) ; mm.metallic = 0.7 ; mm.roughness = 0.4
mastil.material_override = mm
n.add_child(mastil)
var tela: = MeshInstance3D.new()
var bx: = BoxMesh.new() ; bx.size = Vector3(0.9, 0.55, 0.02)
tela.mesh = bx ; tela.position = Vector3(0.47, 2.65, 0) ; tela.name = "Tela"
var tm: = StandardMaterial3D.new() ; tm.albedo_color = Color(0.85, 0.85, 0.85) ; tm.roughness = 0.9
tela.material_override = tm
n.add_child(tela)
var aro: = MeshInstance3D.new()
var t: = TorusMesh.new() ; t.inner_radius = 5.8 ; t.outer_radius = 6.0
aro.mesh = t ; aro.position.y = 0.05 ; aro.name = "Aro"
var am: = StandardMaterial3D.new() ; am.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED ; am.albedo_color = Color(1, 1, 1, 0.5)
am.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
aro.material_override = am
n.add_child(aro)
var l: = Label3D.new() ; l.text = letra ; l.font_size = 96 ; l.position.y = 3.4 ; l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
l.no_depth_test = true ; l.outline_size = 18 ; l.name = "Letra"
n.add_child(l)
return n
func _paso_bases(dt: float) -> void:
for b in bases:
var cuenta: = { "puente": 0, "proa": 0 }
for c in p:
if not p[c]["vivo"]: continue
var pos: = pecho_de(c)
if Vector2(pos.x - b["pos"].x, pos.z - b["pos"].z).length() < 6.0 and absf(pos.y - b["pos"].y) < 3.0:
	cuenta[p[c]["equipo"]] += 1
var ataca: = ""
if cuenta["puente"] > cuenta["proa"]: ataca = "puente"
elif cuenta["proa"] > cuenta["puente"]: ataca = "proa"
b["quien"] = "disputa" if cuenta["puente"] > 0 and cuenta["proa"] > 0 else ataca
if ataca != "" and ataca != b["dueno"]:
b["prog"] -= dt / 6.0 * minf(3.0, absf(cuenta["puente"] - cuenta["proa"]))
if b["prog"] <= 0.0:
	b["prog"] = 0.0
	b["dueno"] = ataca if b["dueno"] == "" else ""
	if b["dueno"] != "": aviso.emit("🚩 %s tomó la base %s (%s)" % [ Juego.EQUIPOS[ataca]["nombre"], b["id"], b["nombre"]])
elif ataca != "" and ataca == b["dueno"]:
b["prog"] = minf(1.0, b["prog"] + dt / 6.0)
var col: Color = Juego.EQUIPOS[b["dueno"]]["color"] if b["dueno"] != "" else Color(0.85, 0.85, 0.85)
var n: Node3D = b["nodo"]
(n.get_node("Tela") as MeshInstance3D).material_override.albedo_color = col
(n.get_node("Aro") as MeshInstance3D).material_override.albedo_color = Color(col.r, col.g, col.b, 0.55)
(n.get_node("Letra") as Label3D).modulate = col
_puntos_t += dt
if _puntos_t >= 4.0:
_puntos_t = 0.0
for b in bases:
if b["dueno"] != "": marcador[b["dueno"]] += 1
for eq in marcador:
if marcador[eq] >= meta: _fin(eq)
func _armar_sitios() -> void:
var mapa: = get_world_3d().navigation_map
for s in[["A", "Sala de máquinas", Vector3(-57, 6.7, 0)], [ "B", "Bodega 2", Vector3(5, 1.5, 0)]]:
var pos: = NavigationServer3D.map_get_closest_point(mapa, s[2])
if not _conectado(pos):
var mejor: = pos
var md: = 1000000000.0
for i in 400:
	var q: = NavigationServer3D.map_get_random_point(mapa, 1, false)
	if absf(q.y - pos.y) > 1.5: continue
	var d: = q.distance_to(s[2])
	if d < md and _conectado(q): md = d ; mejor = q
print("[sitio] ", s[0], " no conectado; uso ", mejor)
pos = mejor
print("[sitio] ", s[0], " ", pos)
var n: = Node3D.new()
principal.add_child(n)
n.global_position = pos
var pad: = MeshInstance3D.new()
var c: = CylinderMesh.new() ; c.top_radius = 1.4 ; c.bottom_radius = 1.4 ; c.height = 0.04
pad.mesh = c ; pad.position.y = 0.03
var m: = StandardMaterial3D.new() ; m.albedo_color = Color(0.5, 0.1, 0.08) ; m.roughness = 0.7
pad.material_override = m
n.add_child(pad)
var l: = Label3D.new() ; l.text = s[0] ; l.font_size = 110 ; l.position.y = 2.4 ; l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
l.no_depth_test = true ; l.outline_size = 20 ; l.modulate = Color(1, 0.5, 0.4)
n.add_child(l)
sitios.append({ "id": s[0], "nombre": s[1], "pos": pos })
func _ronda_bomba(primera: bool) -> void:
if not primera: atacantes = "puente" if atacantes == "proa" else "proa"
ronda += 1
bomba = { "activa": true, "plantada": false, "pos": Vector3.ZERO, "mecha": 40.0, "tiempo": 150.0, "sitio_ataque": randi() % 2,
"prog": 0.0, "desact": 0.0, "fin": false, "nodo": null }
for c in p:
p[c]["reaparece"] = 1000000000.0
_reaparecer(c)
var yo_ataco: bool = p[jugador.cid]["equipo"] == atacantes
aviso.emit("💣 Ronda %d: %s" % [ ronda, "atacás. Plantá la carga en A o B (mantené E)." if yo_ataco else "defendés A y B."])
func _paso_bomba(dt: float) -> void:
if not bomba.get("activa", false): return
bomba["tiempo"] = maxf(0.0, bomba["tiempo"] - dt)
if not bomba["plantada"]:
if bomba["tiempo"] <= 0.0:
_fin_ronda("puente" if atacantes == "proa" else "proa", "se acabó el tiempo")
return
for c in p:
var v: Dictionary = p[c]
if not v["vivo"] or v["equipo"] != atacantes: continue
var en: = _sitio_en(pecho_de(c))
var quiere: = false
var n: Node = v["nodo"]
if n is Jugador: quiere = ( n as Jugador).accion_presionada
elif n is Bot: quiere = en != -1 and not(n as Bot)._ve
if en != -1 and quiere:
	if n is Bot: ( n as Bot).accion = "plantar"
	bomba["prog"] += dt / 4.0
	bomba["quien"] = c
	if bomba["prog"] >= 1.0:
	_plantar(en, c)
	return
	return
elif n is Bot: ( n as Bot).accion = ""
bomba["prog"] = maxf(0.0, bomba["prog"] - dt)
else:
bomba["mecha"] -= dt
if bomba["mecha"] <= 0.0:
_explotar()
return
for c in p:
var v: Dictionary = p[c]
if not v["vivo"] or v["equipo"] == atacantes: continue
if pecho_de(c).distance_to(bomba["pos"] + Vector3(0, 1, 0)) > 2.2: continue
var n: Node = v["nodo"]
var quiere: = false
if n is Jugador: quiere = ( n as Jugador).accion_presionada
elif n is Bot: quiere = not(n as Bot)._ve
if quiere:
	if n is Bot: ( n as Bot).accion = "desactivar"
	bomba["desact"] += dt / 6.0
	if bomba["desact"] >= 1.0:
	aviso.emit("✅ Carga desactivada")
	_fin_ronda("puente" if atacantes == "proa" else "proa", "desactivaron la carga")
	return
elif n is Bot: ( n as Bot).accion = ""
bomba["desact"] = maxf(0.0, bomba["desact"] - dt * 0.5)
func _sitio_en(pos: Vector3) -> int:
for i in sitios.size():
var s: Vector3 = sitios[i]["pos"]
if Vector2(pos.x - s.x, pos.z - s.z).length() < 2.2 and absf(pos.y - s.y) < 2.2: return i
return -1
func _plantar(i: int, c: int) -> void:
bomba["plantada"] = true
bomba["pos"] = sitios[i]["pos"]
bomba["sitio_ataque"] = i
for k in p:
var n: Node = p[k]["nodo"]
if n is Bot: ( n as Bot).accion = "" ; ( n as Bot)._objetivo_t = 0.0
var caja: = MeshInstance3D.new()
var b: = BoxMesh.new() ; b.size = Vector3(0.35, 0.18, 0.25)
caja.mesh = b
var m: = StandardMaterial3D.new() ; m.albedo_color = Color(0.25, 0.22, 0.15) ; m.emission_enabled = true ; m.emission = Color(1, 0, 0) ; m.emission_energy_multiplier = 0.0
caja.material_override = m
principal.add_child(caja)
caja.global_position = bomba["pos"] + Vector3(0, 0.1, 0)
bomba["nodo"] = caja
Sonido.reproducir("recarga", bomba["pos"], -2.0, 0.7)
aviso.emit("💣 %s plantó la carga en %s · 40 s" % [ p[c]["nombre"], sitios[i]["id"]])
print("[bomba] plantada en ", sitios[i]["id"], " por ", p[c]["nombre"])
func _explotar() -> void:
var pos: Vector3 = bomba["pos"]
for c in p:
if p[c]["vivo"] and pecho_de(c).distance_to(pos) < 14.0:
danar(c, 300.0, -1, pos, false)
var luz: = OmniLight3D.new() ; luz.light_energy = 12.0 ; luz.omni_range = 25.0 ; luz.light_color = Color(1, 0.6, 0.3)
principal.add_child(luz) ; luz.global_position = pos + Vector3(0, 1.5, 0)
create_tween().tween_property(luz, "light_energy", 0.0, 1.2).finished.connect(luz.queue_free)
Sonido.reproducir("fusil_disparo", pos, 10.0, 0.35)
_fin_ronda(atacantes, "explotó la carga")
func _revisar_ronda() -> void:
if not bomba.get("activa", false): return
var vivos: = { "puente": 0, "proa": 0 }
for c in p:
if p[c]["vivo"]: vivos[p[c]["equipo"]] += 1
var defensores: = "puente" if atacantes == "proa" else "proa"
if vivos[atacantes] == 0 and not bomba["plantada"]: _fin_ronda(defensores, "eliminaron a los atacantes")
elif vivos[defensores] == 0: _fin_ronda(atacantes, "eliminaron a los defensores")
func _fin_ronda(eq: String, por: String) -> void:
if not bomba.get("activa", false): return
bomba["activa"] = false
rondas[eq] += 1
marcador = rondas.duplicate()
if bomba.get("nodo") != null: ( bomba["nodo"] as Node).queue_free()
aviso.emit("Ronda para %s: %s" % [ Juego.EQUIPOS[eq]["nombre"], por])
print("[ronda] ", ronda, " para ", eq, ": ", por, " · ", rondas)
if rondas[eq] >= meta:
_fin(eq)
return
await get_tree().create_timer(4.0).timeout
if not terminada: _ronda_bomba(false)
func _armar_cajas() -> void:
var tex_m: = StandardMaterial3D.new() ; tex_m.albedo_color = Color(0.22, 0.26, 0.16) ; tex_m.roughness = 0.8
for i in 10:
var pos: = _punto_nav()
var n: = MeshInstance3D.new()
var b: = BoxMesh.new() ; b.size = Vector3(0.6, 0.32, 0.36)
n.mesh = b
n.material_override = tex_m
principal.add_child(n)
n.global_position = pos + Vector3(0, 0.16, 0)
var l: = Label3D.new() ; l.text = "MUNICIÓN" ; l.font_size = 26 ; l.position = Vector3(0, 0.0, 0.185) ; l.modulate = Color(0.95, 0.85, 0.3)
n.add_child(l)
cajas.append({ "nodo": n, "pos": pos, "espera": 0.0 })
func _paso_cajas(dt: float) -> void:
if jugador == null or not p.has(jugador.cid) or not p[jugador.cid]["vivo"]: return
for c in cajas:
if c["espera"] > 0.0:
c["espera"] -= dt
(c["nodo"] as Node3D).visible = c["espera"] <= 0.0
continue
if jugador.global_position.distance_to(c["pos"]) < 1.3 and jugador.arma.reserva < 240:
jugador.arma.reserva = mini(240, jugador.arma.reserva + 90)
c["espera"] = 25.0
(c["nodo"] as Node3D).visible = false
Sonido.reproducir("recarga", c["pos"], -6.0, 1.3)
aviso.emit("+90 balas")
