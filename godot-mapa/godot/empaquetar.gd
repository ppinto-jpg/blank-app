extends SceneTree
# godot --headless -s empaquetar.gd -- lista.txt salida.pck
func _init() -> void:
	var a: = OS.get_cmdline_user_args()
	var f: = FileAccess.open(a[0], FileAccess.READ)
	var pk: = PCKPacker.new()
	pk.pck_start(a[1])
	var n: = 0
	while not f.eof_reached():
		var l: = f.get_line()
		if l == "": continue
		var p: = l.split("\t")
		if pk.add_file(p[0], p[1]) != OK: print("fallo ", p[0])
		n += 1
	pk.flush()
	print("empaquetados ", n)
	quit()
