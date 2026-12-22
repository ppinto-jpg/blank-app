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
var paquetes: = { }
var _paquete_sig: = 0
var _aura_t: = 0.0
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
	p[0]["clase"] = Juego.clase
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
		b.clase = Clases.para_bot(i + randi() % 3)
		b.cid = _agregar("bot", b.nombre, eq, b)
		p[b.cid]["clase"] = b.clase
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
		"bajas": 0, "muertes": 0, "puntos": 0, "reaparece": 0.0, "ultimo_dano": 0.0, "tipo": tipo,
		"clase": "asalto", "vida_max": 100.0, "blindaje": 0.0 }
	return c
func clase_de(c: int) -> String:
	return p[c].get("clase", "asalto") if p.has(c) else "asalto"
func elegir_clase(c: int, clase: String) -> void:
	if not p.has(c) or not Clases.DATOS.has(clase): return
	p[c]["clase"] = clase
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
	if atacante != -1 and p.has(atacante) and not _devuelto:
		var desde: = pecho_de(atacante)
		var f: = factor_bloqueo(victima, desde)
		if f < 1.0:
			cuanto *= f
			Sonido.reproducir("sable_choque" if _especial_de(victima) == "sable" else "escudo", donde, -4.0, randf_range(0.9, 1.2))
			if _especial_de(victima) == "sable" and desde.distance_to(pecho_de(victima)) > 3.5 and p[atacante]["vivo"]:
				_devolver.call_deferred(atacante, cuanto * 1.2, victima, desde)
	var bl: float = v.get("blindaje", 0.0)
	if bl > 0.0 and not cabeza:
		var absorbe: = minf(bl, cuanto * 0.6)
		v["blindaje"] = bl - absorbe
		cuanto -= absorbe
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
	var oye: = 40.0
	if p.has(c) and "sombra" in p[c].get("ventajas", []):
		p[c]["disparo"] = -100.0   # no aparece en el minimapa y los bots lo oyen de más cerca
		oye = 14.0
	for k in p:
		var n: Node = p[k]["nodo"]
		if n is Bot and p[k]["vivo"] and es_enemigo(k, c) and(n as Bot).global_position.distance_to(pos) < oye:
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
	var dc: = Clases.dato(v.get("clase", "asalto"))
	v["vida_max"] = dc["vida"]
	v["vida"] = dc["vida"]
	v["blindaje"] = dc["blindaje"]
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
	_paso_salud(dt)
	_paso_paquetes(dt)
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
func _paso_salud(dt: float) -> void:
	var ahora: = Time.get_ticks_msec() / 1000.0
	for c in p:
		var v: Dictionary = p[c]
		if v["vivo"] and v["vida"] < v.get("vida_max", 100.0) and ahora - v["ultimo_dano"] > 6.0:
			v["vida"] = minf(v.get("vida_max", 100.0), v["vida"] + 15.0 * dt)
		var rg: float = Clases.dato(v.get("clase", "asalto"))["regen"]
		if rg > 0.0 and v["vivo"]: v["vida"] = minf(v.get("vida_max", 100.0), v["vida"] + rg * dt)
	_aura_t -= dt
	if _aura_t > 0.0: return
	_aura_t = 0.5
	for m in p:
		if not p[m]["vivo"] or p[m].get("clase", "") != "medico": continue
		var pm: = pecho_de(m)
		for c in p:
			if c == m or not p[c]["vivo"] or es_enemigo(m, c): continue
			var v: Dictionary = p[c]
			if v["vida"] < v.get("vida_max", 100.0) and pecho_de(c).distance_to(pm) < 5.0:
				v["vida"] = minf(v.get("vida_max", 100.0), v["vida"] + 3.0)
				if not v.get("curado_aviso", false) and c == jugador.cid:
					v["curado_aviso"] = true
					aviso.emit("El médico %s te está curando" % p[m]["nombre"])
func explosion(pos: Vector3, atacante: int, radio: float, dano: float, propio: = 0.5) -> void:
	if espejo: return
	print("[granada] %.1f explota de %s en %s" % [ Time.get_ticks_msec() / 1000.0, p[atacante]["nombre"] if p.has(atacante) else "?", pos.snapped(Vector3.ONE * 0.1)])
	var espacio: = get_world_3d().direct_space_state
	for c in p.keys():
		if not p.has(c) or not p[c]["vivo"]: continue
		if c != atacante and atacante != -1 and p.has(atacante) and not es_enemigo(atacante, c): continue
		var t: = pecho_de(c)
		var d: = t.distance_to(pos)
		if d > radio: continue
		var q: = PhysicsRayQueryParameters3D.create(pos, t, 1)
		if not espacio.intersect_ray(q).is_empty():
			var q2: = PhysicsRayQueryParameters3D.create(pos + Vector3(0, 0.6, 0), t + Vector3(0, 0.45, 0), 1)
			if not espacio.intersect_ray(q2).is_empty(): continue
		var k: = pow(1.0 - d / radio, 1.3)
		var cuanto: = dano * k
		if c == atacante: cuanto *= propio
		if "chaleco" in p[c].get("ventajas", []): cuanto *= 0.45
		if cuanto < 3.0: continue
		var n: Node = p[c]["nodo"]
		if c == atacante:
			p[c]["vida"] -= cuanto
			p[c]["ultimo_dano"] = Time.get_ticks_msec() / 1000.0
			if n is Jugador: ( n as Jugador).herido(cuanto, pos)
			if p[c]["tipo"] == "remoto" and red: red.avisar_dano(c, cuanto, pos)
			if p[c]["vida"] <= 0.0: _matar(c, -1, false)
		else:
			danar(c, cuanto, atacante, t, false)
		if n is Bot and p[c]["vivo"]: ( n as Bot).alertar(atacante if atacante != -1 else c, pos)
func lanzar_granada(origen: Vector3, vel: Vector3, atacante: int, autoritativa: bool, tipo: = "frag") -> Granada:
	var g: = Granada.new()
	g.tipo = tipo
	g.atacante = atacante
	g.autoritativa = autoritativa and not espejo
	g.partida = self
	principal.add_child(g)
	g.global_position = origen
	g.linear_velocity = vel
	g.angular_velocity = Vector3(randf_range(-8, 8), randf_range(-8, 8), randf_range(-8, 8))
	Sonido.reproducir("recarga", origen, -14.0, 2.2)
	if autoritativa and red and not espejo: red.enviar_granada(origen, vel, atacante, tipo)
	return g
func crear_paquete(tipo: String, pos: Vector3, dueno: int) -> void:
	if espejo:
		if red: red.pedir_paquete.rpc_id(1, tipo, pos)
		return
	if not p.has(dueno): return
	for id in paquetes.keys():
		if paquetes[id]["dueno"] == dueno and paquetes[id]["tipo"] == tipo: quitar_paquete(id)
	var id: = _paquete_sig
	_paquete_sig += 1
	var dur: float = Clases.dato("medico" if tipo == "botiquin" else "ingeniero")["dura"]
	paquetes[id] = { "tipo": tipo, "pos": pos, "dueno": dueno, "equipo": p[dueno]["equipo"], "vence": dur,
		"usos": 4 if tipo == "botiquin" else 99, "usado": { }, "nodo": nodo_paquete(tipo, pos) }
	if red: red.enviar_paquete(id, tipo, pos)
	print("[paquete] %s de %s" % [ tipo, p[dueno]["nombre"]])
func quitar_paquete(id: int) -> void:
	if not paquetes.has(id): return
	var n: Node = paquetes[id]["nodo"]
	if is_instance_valid(n): n.queue_free()
	paquetes.erase(id)
	if red and not espejo: red.enviar_fin_paquete(id)
func nodo_paquete(tipo: String, pos: Vector3) -> Node3D:
	var n: = MeshInstance3D.new()
	var b: = BoxMesh.new()
	var m: = StandardMaterial3D.new()
	m.roughness = 0.6
	if tipo == "botiquin":
		b.size = Vector3(0.42, 0.22, 0.3) ; m.albedo_color = Color(0.92, 0.92, 0.9)
	else:
		b.size = Vector3(0.6, 0.34, 0.38) ; m.albedo_color = Color(0.3, 0.34, 0.18)
	n.mesh = b
	n.material_override = m
	principal.add_child(n)
	n.global_position = pos + Vector3(0, b.size.y * 0.5, 0)
	var l: = Label3D.new()
	l.text = "+" if tipo == "botiquin" else "MUNICIÓN"
	l.font_size = 90 if tipo == "botiquin" else 28
	l.modulate = Color(0.9, 0.15, 0.15) if tipo == "botiquin" else Color(0.95, 0.85, 0.3)
	l.position = Vector3(0, b.size.y * 0.5 + 0.01, 0)
	l.rotation.x = - PI / 2
	n.add_child(l)
	var luz: = OmniLight3D.new()
	luz.light_color = Color(1, 0.3, 0.3) if tipo == "botiquin" else Color(1, 0.85, 0.4)
	luz.omni_range = 2.0 ; luz.light_energy = 0.8
	luz.position.y = 0.4
	n.add_child(luz)
	return n
func _paso_paquetes(dt: float) -> void:
	var ahora: = Time.get_ticks_msec() / 1000.0
	for id in paquetes.keys():
		var k: Dictionary = paquetes[id]
		k["vence"] -= dt
		if k["vence"] <= 0.0 or k["usos"] <= 0 or not p.has(k["dueno"]):
			quitar_paquete(id)
			continue
		for c in p:
			var v: Dictionary = p[c]
			if not v["vivo"]: continue
			if c != k["dueno"] and es_enemigo(k["dueno"], c): continue
			var n: Node3D = v["nodo"]
			if n.global_position.distance_to(k["pos"]) > 1.4: continue
			if ahora - float(k["usado"].get(c, -100.0)) < 12.0: continue
			if k["tipo"] == "botiquin":
				if v["vida"] >= v.get("vida_max", 100.0) - 1.0: continue
				v["vida"] = v.get("vida_max", 100.0)
				v["blindaje"] = maxf(v.get("blindaje", 0.0), Clases.dato(v.get("clase", "asalto"))["blindaje"] * 0.5)
				Sonido.reproducir("recarga", k["pos"], -6.0, 0.7)
				if c == jugador.cid: aviso.emit("Botiquín: vida al máximo")
			else:
				_reponer(c)
				Sonido.reproducir("recarga", k["pos"], -6.0, 1.3)
			k["usado"][c] = ahora
			k["usos"] -= 1
			if c != k["dueno"] and p.has(k["dueno"]): p[k["dueno"]]["puntos"] += 25
func _reponer(c: int) -> void:
	var n: Node = p[c]["nodo"]
	if n is Jugador: ( n as Jugador).reponer()
	elif n is Bot: ( n as Bot).reponer()
	elif n is Remoto and red: red.avisar_reponer(c)
var _devuelto: = false
func _devolver(c: int, cuanto: float, de: int, donde: Vector3) -> void:
	_devuelto = true
	danar(c, cuanto, de, donde, false)
	_devuelto = false
func _especial_de(c: int) -> String:
	var n: Node = p[c]["nodo"]
	if n is Jugador: return(n as Jugador).arma.dw()["especial"]
	if n is Bot: return Armas.d((n as Bot).arma)["especial"]
	if n is Remoto: return Armas.d((n as Remoto).arma)["especial"]
	return ""
func factor_bloqueo(c: int, desde: Vector3) -> float:
	if not p.has(c): return 1.0
	var n: Node = p[c]["nodo"]
	if n is Jugador: return(n as Jugador).arma.factor_bloqueo(desde)
	if n.has_method("factor_bloqueo"): return n.factor_bloqueo(desde)
	return 1.0
func bloqueo_sable(c: int, desde: Vector3) -> bool:
	return _especial_de(c) == "sable" and factor_bloqueo(c, desde) < 0.5
func aturdir(c: int, s: float) -> void:
	if not p.has(c): return
	var n: Node = p[c]["nodo"]
	if n is Jugador: ( n as Jugador).aturdir(s)
	elif n is Bot: ( n as Bot).aturdir(s)
	elif n is Remoto and red and not espejo: red.avisar_efecto(c, "aturdir", s, Vector3.ZERO)
func empujar(c: int, vel: Vector3) -> void:
	if not p.has(c): return
	var n: Node = p[c]["nodo"]
	if n is Jugador: ( n as Jugador).empujar(vel)
	elif n is Bot: ( n as Bot).empujar(vel)
	elif n is Remoto and red and not espejo: red.avisar_efecto(c, "empujar", 0.0, vel)
func estampido(pos: Vector3, c: int) -> void:
	if jugador.cid != c and jugador.vivo and jugador.global_position.distance_to(pos) < 14.0:
		var k: = 1.0 - jugador.global_position.distance_to(pos) / 14.0
		Sonido.ensordecer(1.2 * k + 0.4)
		Sonido.oido("pitido", -22.0 + 8.0 * k)
	elif jugador.cid == c:
		Sonido.ensordecer(0.5)
func flash(pos: Vector3, atacante: int, autoritativa: bool) -> void:
	var espacio: = get_world_3d().direct_space_state
	if jugador.vivo:
		var ojo: Vector3 = jugador.camara.global_position
		var d: = ojo.distance_to(pos)
		var q: = PhysicsRayQueryParameters3D.create(pos, ojo, 1)
		if d < 30.0 and espacio.intersect_ray(q).is_empty():
			var mira: = ( - jugador.camara.global_basis.z).dot((pos - ojo).normalized())
			var k: = clampf(1.0 - d / 30.0, 0.0, 1.0) * ( 0.35 + 0.65 * clampf((mira + 0.3) / 1.3, 0.0, 1.0))
			if d < 5.0: k = maxf(k, 0.85)
			jugador.cegar(k)
	if not autoritativa or espejo: return
	for c in p:
		var n: Node = p[c]["nodo"]
		if not n is Bot or not p[c]["vivo"]: continue
		var o: = ( n as Bot).ojos()
		var q2: = PhysicsRayQueryParameters3D.create(pos, o, 1)
		if o.distance_to(pos) < 25.0 and espacio.intersect_ray(q2).is_empty():
			(n as Bot).cegar(lerpf(5.0, 1.5, o.distance_to(pos) / 25.0))
	if atacante != -1 and red: pass
func concusion(pos: Vector3, atacante: int, autoritativa: bool) -> void:
	if jugador.vivo and jugador.global_position.distance_to(pos) < 9.0:
		var f: = jugador.arma.factor_bloqueo(pos)
		var k: = ( 1.0 - jugador.global_position.distance_to(pos) / 9.0) * f
		if k > 0.05:
			jugador.aturdir(3.5 * k + 0.8)
			Sonido.ensordecer(2.5 * k)
			Sonido.oido("pitido", -18.0)
	if not autoritativa or espejo: return
	for c in p.keys():
		if not p[c]["vivo"]: continue
		var t: = pecho_de(c)
		var d: = t.distance_to(pos)
		if d > 9.0: continue
		var n: Node = p[c]["nodo"]
		if n is Bot:
			(n as Bot).aturdir(3.5 * ( 1.0 - d / 9.0) + 0.8)
			(n as Bot).empujar((t - pos).normalized() * 6.0 + Vector3.UP * 2.0)
		if c != atacante and(atacante == -1 or not p.has(atacante) or es_enemigo(atacante, c)):
			danar(c, 12.0 * ( 1.0 - d / 9.0) * factor_bloqueo(c, pos), atacante, t, false)
		if n is Remoto and red: red.avisar_efecto(c, "aturdir", 3.5 * ( 1.0 - d / 9.0) + 0.8, Vector3.ZERO)
func explosion_cohete(pos: Vector3, atacante: int, autoritativa: bool) -> void:
	var radio: = 8.0
	if jugador.vivo:
		var d: = jugador.global_position.distance_to(pos)
		if d < radio:
			var dir: = ( jugador.global_position + Vector3.UP * 0.9 - pos).normalized()
			jugador.empujar(dir * 14.0 * ( 1.0 - d / radio) + Vector3.UP * 4.0)
	if not autoritativa or espejo: return
	explosion(pos, atacante, radio, 260.0, 0.18)   # propio al 18 %: se puede seguir saltando con el cohete
	for c in p:
		var n: Node = p[c]["nodo"]
		if n is Bot and p[c]["vivo"]:
			var d2: = ( n as Node3D).global_position.distance_to(pos)
			if d2 < radio: ( n as Bot).empujar(((n as Node3D).global_position - pos).normalized() * 10.0 * ( 1.0 - d2 / radio) + Vector3.UP * 3.0)
func disparar_proyectil(tipo: String, origen: Vector3, dir: Vector3, atacante: int, arma: String) -> void:
	var autoritativa: = not espejo
	_crear_proyectil(tipo, origen, dir, atacante, arma, autoritativa)
	if espejo:
		if red and atacante == jugador.cid: red.pedir_proyectil.rpc_id(1, tipo, origen, dir, arma)
	elif red:
		red.enviar_proyectil(tipo, origen, dir, atacante, arma)
func _crear_proyectil(tipo: String, origen: Vector3, dir: Vector3, atacante: int, arma: String, autoritativa: bool) -> Proyectil:
	var pr: = Proyectil.new()
	pr.tipo = tipo
	pr.dir = dir.normalized()
	pr.vel = float(Armas.d(arma).get("vel_proy", 40.0))
	pr.atacante = atacante
	pr.arma = arma
	pr.autoritativa = autoritativa
	pr.partida = self
	principal.add_child(pr)
	pr.global_position = origen
	return pr
func empuje_fuerza(c: int, origen: Vector3, dir: Vector3) -> void:
	Rayos.empuje_visual(principal, origen, dir)
	if espejo:
		if c == jugador.cid and red: red.pedir_poder.rpc_id(1, "empuje", origen, dir)
		return
	if red: red.enviar_poder(c, "empuje", origen, dir)
	for e in enemigos_de(c):
		var t: = pecho_de(e)
		var a: = t - origen
		if a.length() > 10.0 or dir.dot(a.normalized()) < 0.45: continue
		var k: = 1.0 - a.length() / 10.0
		danar(e, 20.0 + 25.0 * k, c, t, false)
		empujar(e, ( a.normalized() * ( 10.0 + 14.0 * k)) + Vector3.UP * ( 4.0 + 3.0 * k))
		aturdir(e, 1.2)
	for g in principal.get_children():
		if(g is Granada or g is Proyectil) and(g as Node3D).global_position.distance_to(origen) < 10.0:
			var a2: = ( g as Node3D).global_position - origen
			if dir.dot(a2.normalized()) < 0.3: continue
			if g is Granada: ( g as Granada).linear_velocity = a2.normalized() * 18.0 + Vector3.UP * 3.0
			else: ( g as Proyectil)._v = a2.normalized() * ( g as Proyectil)._v.length()
func rayos(c: int, origen: Vector3, dir: Vector3) -> void:
	var blancos: Array[Vector3] = []
	var espacio: = get_world_3d().direct_space_state
	for e in enemigos_de(c):
		var t: = pecho_de(e)
		var a: = t - origen
		if a.length() > 13.0 or dir.dot(a.normalized()) < 0.55: continue
		var q: = PhysicsRayQueryParameters3D.create(origen, t, 1)
		if not espacio.intersect_ray(q).is_empty(): continue
		blancos.append(t)
		if not espejo:
			danar(e, 11.0, c, t, false)
			aturdir(e, 0.35)
	Rayos.dibujar(principal, origen, blancos, dir)
	if espejo:
		if c == jugador.cid and red: red.pedir_poder.rpc_id(1, "rayos", origen, dir)
	elif red:
		red.enviar_poder(c, "rayos", origen, dir)
