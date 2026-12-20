extends SkeletonModifier3D
# Achica a casi nada los huesos arrancados (y con ellos todo lo que cuelga de ellos) después de la animación.
var huesos: Array = []

func _process_modification() -> void:
	var sk: = get_skeleton()
	if sk == null: return
	for b in huesos:
		var t: = sk.get_bone_pose(b)
		sk.set_bone_pose(b, Transform3D(t.basis.orthonormalized().scaled(Vector3.ONE * 0.001), t.origin))
