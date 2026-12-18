extends CanvasLayer
var mira: Control
var balas: Label
var vida: Label
var cartel: Label
var marcador: Label
var reloj: Label
var bajas_box: VBoxContainer
var avisos: Label
var _aviso_t: = 0.0
var marca: Control
var _marca_t: = 0.0
var _marca_cabeza: = false
var _marca_mato: = false
var barra: ProgressBar
var barra_txt: Label
var tabla: PanelContainer
var tabla_txt: RichTextLabel
var muerte: Label
var final: PanelContainer
var final_txt: Label
var minimapa: Control
var _mapa_tex: ImageTexture
var borde_rojo: TextureRect
var mostrar_tabla: = false
var sala: Label
var copiar: Button
var salir_btn: Button
const MAPA_X0: = -80.0
const MAPA_Z0: = -16.0
const MAPA_ESC: = 1.6
func _ready() -> void:
layer = 10
_borde()
mira = Control.new()
mira.set_anchors_preset(Control.PRESET_CENTER)
mira.mouse_filter = Control.MOUSE_FILTER_IGNORE
mira.draw.connect(_dibujar_mira)
add_child(mira)
var caja: = _panel()
caja.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
caja.position = Vector2(18, -78)
var hb: = HBoxContainer.new()
hb.add_theme_constant_override("separation", 22)
vida = _etiqueta("100", 28, Color(0.45, 0.95, 0.6))
balas = _etiqueta("30 / 120", 28, Color(1, 1, 1))
hb.add_child(vida)
hb.add_child(balas)
caja.add_child(hb)
add_child(caja)
var arriba: = VBoxContainer.new()
arriba.set_anchors_preset(Control.PRESET_CENTER_TOP)
arriba.position = Vector2(-300, 8)
arriba.custom_minimum_size = Vector2(600, 0)
arriba.mouse_filter = Control.MOUSE_FILTER_IGNORE
marcador = _etiqueta("", 22, Color(1, 1, 1))
marcador.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
reloj = _etiqueta("", 20, Color(1, 0.92, 0.7))
reloj.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
arriba.add_child(marcador)
arriba.add_child(reloj)
add_child(arriba)
cartel = _etiqueta("Hacé clic para jugar · WASD mover · Shift correr · Ctrl agacharse · Espacio saltar · Clic derecho apuntar · R recargar · E acción · 1/2 armas · V cuerpo a cuerpo · Tab tabla", 15, Color(1, 1, 1, 0.9))
cartel.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
cartel.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
cartel.position = Vector2(-560, -40)
cartel.custom_minimum_size = Vector2(1120, 0)
add_child(cartel)
bajas_box = VBoxContainer.new()
bajas_box.set_anchors_preset(Control.PRESET_TOP_RIGHT)
bajas_box.position = Vector2(-420, 12)
bajas_box.custom_minimum_size = Vector2(400, 0)
bajas_box.alignment = BoxContainer.ALIGNMENT_BEGIN
add_child(bajas_box)
avisos = _etiqueta("", 24, Color(1, 0.95, 0.8))
avisos.set_anchors_preset(Control.PRESET_CENTER)
avisos.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
avisos.position = Vector2(-450, -170)
avisos.custom_minimum_size = Vector2(900, 0)
avisos.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
add_child(avisos)
marca = Control.new()
marca.set_anchors_preset(Control.PRESET_CENTER)
marca.mouse_filter = Control.MOUSE_FILTER_IGNORE
marca.draw.connect(_dibujar_marca)
add_child(marca)
barra = ProgressBar.new()
barra.set_anchors_preset(Control.PRESET_CENTER)
barra.position = Vector2(-160, 70)
barra.custom_minimum_size = Vector2(320, 14)
barra.show_percentage = false
barra.visible = false
add_child(barra)
barra_txt = _etiqueta("", 18, Color(1, 1, 1))
barra_txt.set_anchors_preset(Control.PRESET_CENTER)
barra_txt.position = Vector2(-160, 88)
barra_txt.custom_minimum_size = Vector2(320, 0)
barra_txt.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
add_child(barra_txt)
minimapa = Control.new()
minimapa.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
minimapa.custom_minimum_size = Vector2(160 * MAPA_ESC, 32 * MAPA_ESC)
minimapa.size = minimapa.custom_minimum_size
minimapa.position = Vector2(-160 * MAPA_ESC - 14, -32 * MAPA_ESC - 14)
minimapa.mouse_filter = Control.MOUSE_FILTER_IGNORE
minimapa.draw.connect(_dibujar_minimapa)
add_child(minimapa)
if DisplayServer.is_touchscreen_available():
minimapa.set_anchors_preset(Control.PRESET_TOP_LEFT)
minimapa.position = Vector2(96, 12)
tabla = _panel()
tabla.set_anchors_preset(Control.PRESET_CENTER)
tabla.position = Vector2(-330, -230)
tabla.custom_minimum_size = Vector2(660, 460)
tabla_txt = RichTextLabel.new()
tabla_txt.bbcode_enabled = true
tabla_txt.fit_content = true
tabla_txt.custom_minimum_size = Vector2(640, 440)
tabla_txt.add_theme_font_size_override("normal_font_size", 18)
tabla_txt.add_theme_font_size_override("bold_font_size", 18)
tabla.add_child(tabla_txt)
tabla.visible = false
add_child(tabla)
muerte = _etiqueta("", 30, Color(1, 0.6, 0.55))
muerte.set_anchors_preset(Control.PRESET_CENTER)
muerte.position = Vector2(-300, 40)
muerte.custom_minimum_size = Vector2(600, 0)
muerte.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
add_child(muerte)
final = _panel()
final.set_anchors_preset(Control.PRESET_CENTER)
final.position = Vector2(-260, -90)
final.custom_minimum_size = Vector2(520, 180)
var vb: = VBoxContainer.new()
vb.add_theme_constant_override("separation", 16)
final_txt = _etiqueta("", 30, Color(1, 1, 1))
final_txt.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
vb.add_child(final_txt)
var hb2: = HBoxContainer.new()
hb2.alignment = BoxContainer.ALIGNMENT_CENTER
hb2.add_theme_constant_override("separation", 16)
var b1: = _boton("Otra partida")
b1.pressed.connect(func(): Juego.jugar())
var b2: = _boton("Menú")
b2.pressed.connect(func(): Juego.menu())
hb2.add_child(b1) ; hb2.add_child(b2)
vb.add_child(hb2)
final.add_child(vb)
final.visible = false
add_child(final)
var col: = VBoxContainer.new()
col.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
col.position = Vector2(18, -170)
sala = _etiqueta("", 16, Color(0.8, 0.95, 1))
sala.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
sala.custom_minimum_size = Vector2(380, 0)
col.add_child(sala)
copiar = _boton("Copiar link de la sala")
copiar.custom_minimum_size = Vector2(230, 38)
copiar.add_theme_font_size_override("font_size", 16)
copiar.pressed.connect(_copiar_link)
copiar.visible = false
col.add_child(copiar)
salir_btn = _boton("Volver al menú")
salir_btn.custom_minimum_size = Vector2(230, 38)
salir_btn.add_theme_font_size_override("font_size", 16)
salir_btn.pressed.connect(func(): Juego.menu())
salir_btn.visible = false
col.add_child(salir_btn)
add_child(col)
_mapa_base()
await get_tree().process_frame
var pt: = _partida()
if pt:
pt.baja.connect(_al_baja)
pt.aviso.connect(_al_aviso)
pt.impacto.connect(_al_impacto)
func _copiar_link() -> void:
var r: Red = get_tree().current_scene.get_node_or_null("Red")
if r == null: return
var l: = r.link()
DisplayServer.clipboard_set(l)
if OS.has_feature("web"):
JavaScriptBridge.eval("navigator.clipboard && navigator.clipboard.writeText(%s)" % JSON.stringify(l))
_al_aviso("Link copiado: " + l)
func _partida() -> Partida:
return get_tree().current_scene.get_node_or_null("Partida") as Partida
func _panel() -> PanelContainer:
var c: = PanelContainer.new()
var sb: = StyleBoxFlat.new()
sb.bg_color = Color(0.04, 0.07, 0.12, 0.78)
sb.set_corner_radius_all(10)
sb.content_margin_left = 14 ; sb.content_margin_right = 14 ; sb.content_margin_top = 8 ; sb.content_margin_bottom = 8
c.add_theme_stylebox_override("panel", sb)
c.mouse_filter = Control.MOUSE_FILTER_IGNORE
return c
func _boton(t: String) -> Button:
var b: = Button.new()
b.text = t
b.custom_minimum_size = Vector2(180, 48)
b.add_theme_font_size_override("font_size", 20)
return b
func _etiqueta(t: String, tam: int, c: Color) -> Label:
var l: = Label.new()
l.text = t
l.add_theme_font_size_override("font_size", tam)
l.add_theme_color_override("font_color", c)
l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.7))
l.add_theme_constant_override("outline_size", 5)
l.mouse_filter = Control.MOUSE_FILTER_IGNORE
return l
func _borde() -> void:
var n: = 128
var img: = Image.create(n, n, false, Image.FORMAT_RGBA8)
for y in n:
for x in n:
var q: = Vector2(x, y) / ( n - 1.0) * 2.0 - Vector2.ONE
var a: = clampf((maxf(absf(q.x), absf(q.y)) - 0.55) / 0.45, 0.0, 1.0)
img.set_pixel(x, y, Color(0.75, 0.0, 0.0, a * a * 0.85))
borde_rojo = TextureRect.new()
borde_rojo.texture = ImageTexture.create_from_image(img)
borde_rojo.stretch_mode = TextureRect.STRETCH_SCALE
borde_rojo.set_anchors_preset(Control.PRESET_FULL_RECT)
borde_rojo.mouse_filter = Control.MOUSE_FILTER_IGNORE
borde_rojo.modulate.a = 0.0
add_child(borde_rojo)
func _mapa_base() -> void:
var f: = FileAccess.open("res://data/colisiones.json", FileAccess.READ)
if f == null: return
var d: Dictionary = JSON.parse_string(f.get_as_text())
var w: = int(160 * MAPA_ESC * 2) ; var h: = int(32 * MAPA_ESC * 2)
var img: = Image.create(w, h, false, Image.FORMAT_RGBA8)
img.fill(Color(0.05, 0.1, 0.16, 0.0))
var k: = MAPA_ESC * 2.0
for fl in d.get("floors", []):
var b: Array = fl["b"]
if float(fl["y"]) < 11.0: continue
img.fill_rect(Rect2i(int((b[0] - MAPA_X0) * k), int((b[2] - MAPA_Z0) * k), int((b[1] - b[0]) * k) + 1, int((b[3] - b[2]) * k) + 1), Color(0.16, 0.24, 0.32, 0.8))
for wl in d.get("walls", []):
var b: Array = wl["b"]
if b[3] < 11.5 or b[2] > 22.0: continue
img.fill_rect(Rect2i(int((b[0] - MAPA_X0) * k), int((b[4] - MAPA_Z0) * k), maxi(1, int((b[1] - b[0]) * k)), maxi(1, int((b[5] - b[4]) * k))), Color(0.75, 0.82, 0.9, 0.9))
_mapa_tex = ImageTexture.create_from_image(img)
func _a_mapa(p: Vector3) -> Vector2:
return Vector2((p.x - MAPA_X0) * MAPA_ESC, ( p.z - MAPA_Z0) * MAPA_ESC)
func _dibujar_minimapa() -> void:
var r: = Rect2(Vector2.ZERO, minimapa.size)
minimapa.draw_rect(r, Color(0.02, 0.05, 0.09, 0.55))
if _mapa_tex: minimapa.draw_texture_rect(_mapa_tex, r, false)
var pt: = _partida()
if pt == null or not pt.p.has(pt.jugador.cid): return
var yo: Dictionary = pt.p[pt.jugador.cid]
for b in pt.bases:
var col: Color = Juego.EQUIPOS[b["dueno"]]["color"] if b["dueno"] != "" else Color(0.9, 0.9, 0.9)
minimapa.draw_circle(_a_mapa(b["pos"]), 5.0, col)
for s in pt.sitios:
minimapa.draw_string(ThemeDB.fallback_font, _a_mapa(s["pos"]) + Vector2(-5, 5), s["id"], HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color(1, 0.45, 0.35))
var ahora: = Time.get_ticks_msec() / 1000.0
for c in pt.p:
var v: Dictionary = pt.p[c]
if c == pt.jugador.cid or not v["vivo"]: continue
var aliado: bool = yo["equipo"] != "" and v["equipo"] == yo["equipo"]
if not aliado and ahora - v.get("disparo", -10.0) > 1.2: continue
minimapa.draw_circle(_a_mapa(pt.pecho_de(c)), 3.0, pt.color_de(c) if aliado else Color(1, 0.25, 0.2))
var j: = pt.jugador
var pj: = _a_mapa(j.global_position)
var fr: = - j.global_basis.z
var a: = Vector2(fr.x, fr.z).normalized()
var pts: = PackedVector2Array([pj + a * 8.0, pj + a.rotated(2.5) * 5.0, pj + a.rotated(-2.5) * 5.0])
minimapa.draw_colored_polygon(pts, Color(1, 1, 0.4))
func _dibujar_mira() -> void:
var c: = Color(1, 1, 1, 0.92)
for d in[Vector2(1, 0), Vector2(-1, 0), Vector2(0, 1), Vector2(0, -1)]:
mira.draw_line(d * 6, d * 14, Color(0, 0, 0, 0.5), 4)
mira.draw_line(d * 6, d * 14, c, 2)
func _dibujar_marca() -> void:
if _marca_t <= 0.0: return
var c: = Color(1, 0.2, 0.15) if _marca_mato else(Color(1, 0.85, 0.2) if _marca_cabeza else Color(1, 1, 1))
c.a = clampf(_marca_t * 4.0, 0.0, 1.0)
for d in[Vector2(1, 1), Vector2(-1, 1), Vector2(1, -1), Vector2(-1, -1)]:
marca.draw_line(d * 7, d * 16, c, 3 if _marca_mato else 2)
func _al_impacto(cabeza: bool, mato: bool) -> void:
_marca_t = 0.3 if mato else 0.18
_marca_cabeza = cabeza
_marca_mato = mato
Sonido.reproducir("impacto_chapa", _partida().jugador.global_position, -22.0 if not mato else -14.0, 2.2 if cabeza else 1.6)
func _al_baja(asesino: String, victima: String, cabeza: bool, ca: Color, cv: Color) -> void:
var l: = RichTextLabel.new()
l.bbcode_enabled = true
l.fit_content = true
l.scroll_active = false
l.custom_minimum_size = Vector2(400, 0)
l.add_theme_font_size_override("normal_font_size", 17)
l.text = "[right][color=#%s]%s[/color] %s [color=#%s]%s[/color][/right]" % [ ca.to_html(false), asesino, "⦿" if cabeza else "▸", cv.to_html(false), victima]
l.mouse_filter = Control.MOUSE_FILTER_IGNORE
bajas_box.add_child(l)
if bajas_box.get_child_count() > 5: bajas_box.get_child(0).queue_free()
get_tree().create_timer(6.0).timeout.connect(func(): if is_instance_valid(l): l.queue_free())
func _al_aviso(t: String) -> void:
avisos.text = t
_aviso_t = 4.0
func _process(dt: float) -> void:
var pt: = _partida()
var j: Jugador = get_tree().current_scene.get_node_or_null("Jugador")
if j == null: return
j.dolor = maxf(0.0, j.dolor - dt * 1.2)
borde_rojo.modulate.a = j.dolor
balas.text = "%d / %d" % [ j.arma.cargador, j.arma.reserva] if j.arma.recargando <= 0.0 else "Recargando…"
vida.text = "+ %d" % int(ceil(j.vida))
vida.add_theme_color_override("font_color", Color(0.45, 0.95, 0.6) if j.vida > 50 else(Color(1, 0.8, 0.3) if j.vida > 25 else Color(1, 0.35, 0.3)))
cartel.visible = Input.mouse_mode != Input.MOUSE_MODE_CAPTURED and not DisplayServer.is_touchscreen_available() and not(pt and pt.terminada)
salir_btn.visible = cartel.visible
mira.visible = not j.arma.apuntando and j.vivo
_marca_t = maxf(0.0, _marca_t - dt)
marca.queue_redraw()
minimapa.queue_redraw()
_aviso_t -= dt
avisos.modulate.a = clampf(_aviso_t, 0.0, 1.0)
if pt == null: return
var r: Red = get_tree().current_scene.get_node_or_null("Red")
if r:
sala.text = "Sala «%s» · %s" % [ r.codigo, r.texto_estado] if r.texto_estado != "" else "Sala «%s»" % r.codigo
copiar.visible = r.anfitrion and Input.mouse_mode != Input.MOUSE_MODE_CAPTURED
marcador.text = pt.texto_marcador()
reloj.text = pt.texto_tiempo()
if pt.p.has(pt.jugador.cid) and not pt.p[pt.jugador.cid]["vivo"] and not pt.terminada:
var rr: float = pt.p[pt.jugador.cid]["reaparece"]
muerte.text = "Caíste · reaparecés en %d" % int(ceil(rr)) if rr < 100.0 else("Caíste · reaparecés en un momento" if pt.espejo else "Caíste · esperá la próxima ronda")
else:
muerte.text = ""
barra.visible = false
barra_txt.text = ""
if pt.modo == "bomba" and pt.bomba.get("activa", false):
if not pt.bomba["plantada"] and pt.bomba.get("prog", 0.0) > 0.0 and pt.bomba.get("quien", -1) == pt.jugador.cid:
barra.visible = true ; barra.value = pt.bomba["prog"] * 100.0 ; barra_txt.text = "Plantando…"
elif pt.bomba["plantada"]:
barra_txt.text = "💣 Carga plantada · %d s" % int(pt.bomba["mecha"])
if pt.bomba.get("desact", 0.0) > 0.0:
	barra.visible = true ; barra.value = pt.bomba["desact"] * 100.0 ; barra_txt.text += " · desactivando…"
elif pt.p.has(pt.jugador.cid) and pt.p[pt.jugador.cid]["equipo"] == pt.atacantes and pt._sitio_en(pt.pecho_de(pt.jugador.cid)) != -1:
barra_txt.text = "Mantené E para plantar"
tabla.visible = ( Input.is_physical_key_pressed(KEY_TAB) or mostrar_tabla) and not pt.terminada
if tabla.visible: tabla_txt.text = _texto_tabla(pt)
if pt.terminada and not final.visible:
final.visible = true
final_txt.text = "Gana " + pt.ganador
tabla.visible = true
tabla.position.y = -330
Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
if final.visible: tabla_txt.text = _texto_tabla(pt)
func _texto_tabla(pt: Partida) -> String:
var s: = "[b]%s[/b]  %s\n\n" % [ Juego.MODOS[pt.modo]["nombre"], pt.texto_marcador()]
s += "[b]%-18s %6s %6s %7s[/b]\n" % [ "Nombre", "Bajas", "Muert.", "Puntos"]
for v in pt.tabla():
var col: Color = pt.color_de(v["id"])
var nom: String = v["nombre"] + ( " (vos)" if v["id"] == pt.jugador.cid else "")
s += "[color=#%s]%-18s[/color] %6d %6d %7d\n" % [ col.to_html(false), nom.substr(0, 18), v["bajas"], v["muertes"], v["puntos"]]
return s
