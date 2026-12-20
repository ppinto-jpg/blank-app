# probar.sh "<parámetros>" [segundos] → empaqueta y corre el juego sin pantalla
set -e
cd /home/claude/godot_mod && python3 armar_pck.py lista.txt >/dev/null
cd /home/claude/godot_bin && ./godot --headless -s /home/claude/godot_mod/empaquetar.gd -- /home/claude/godot_mod/lista.txt /home/claude/godot_mod/index.pck >/dev/null 2>&1
timeout ${2:-90} ./godot --headless --fixed-fps 60 --main-pack /home/claude/godot_mod/index.pck res://scenes/main.tscn -- "$1" ${3:---modo=todos --bots=0} > /tmp/g.log 2>&1 || true
grep -v "^$" /tmp/g.log | grep -v "Godot Engine" | head -${4:-40}
