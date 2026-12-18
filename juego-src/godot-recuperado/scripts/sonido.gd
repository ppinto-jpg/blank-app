extends Node
var cache: = { }
func _cargar(nombre: String) -> AudioStream:
if cache.has(nombre):
return cache[nombre]
var s: AudioStream = null
for ext in[".ogg", ".wav", ".mp3"]:
var ruta: String = "res://assets/sonidos/" + nombre + ext
if ResourceLoader.exists(ruta):
s = load(ruta)
break
cache[nombre] = s
return s
var variantes: = { }
func _elegir(nombre: String) -> AudioStream:
if not variantes.has(nombre):
var lista: Array[AudioStream] = []
var i: = 1
while true:
var v: = _cargar("%s_%d" % [ nombre, i])
if v == null: break
lista.append(v)
i += 1
variantes[nombre] = lista
var l: Array = variantes[nombre]
if not l.is_empty():
return l[randi() % l.size()]
return _cargar(nombre)
func reproducir(nombre: String, pos: Vector3, vol_db: = 0.0, tono: = 1.0) -> void:
var s: = _elegir(nombre)
if s == null:
return
var p: = AudioStreamPlayer3D.new()
p.stream = s
p.volume_db = vol_db
p.pitch_scale = tono * randf_range(0.96, 1.04)
p.unit_size = 8.0 if vol_db > -10.0 else 3.0
p.max_distance = 160.0
p.attenuation_filter_cutoff_hz = 6000.0
get_tree().current_scene.add_child(p)
p.global_position = pos
p.play()
p.finished.connect(p.queue_free)
func disparo(pos: Vector3) -> void:
reproducir("fusil_disparo", pos, -2.0)
