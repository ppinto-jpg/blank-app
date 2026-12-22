# Arma la lista de archivos del paquete nuevo: el export original + el mapa AG-V04, sin lo que reemplaza.
import os, sys, glob
EXT = '/home/claude/godot_nuevo/ext'
MOD = '/home/claude/godot_mod'
quitar_pref = ['scripts/juego.gd.remap','scripts/juego.gdc', 'scripts/armas.gd.remap','scripts/armas.gdc','scripts/soldado.gd.remap','scripts/soldado.gdc','scripts/partida.gd.remap','scripts/partida.gdc', 'scripts/menu.gd.remap', 'scripts/menu.gdc', 'scripts/clases.gd.remap', 'scripts/clases.gdc', 'scripts/hud.gd.remap', 'scripts/hud.gdc', 'scripts/granada.gd.remap', 'scripts/granada.gdc', 'scripts/proyectil.gd.remap', 'scripts/proyectil.gdc', 'scripts/jugador.gd.remap', 'scripts/jugador.gdc', 'scripts/bot.gd.remap', 'scripts/bot.gdc', 'scripts/arma.gd.remap', 'scripts/arma.gdc', 'scripts/tactil.gd.remap', 'scripts/tactil.gdc', 'data/paredes.res', 'data/navegacion.res', 'scripts/main.gd.remap', 'scripts/main.gdc',
               'assets/buque/buque.glb.import', 'shaders/mar.gdshader', 'assets/buque/buque_luz.png.import', 'data/colisiones.json']
quitar_sub = ['.godot/imported/buque.glb-', '.godot/imported/buque_luz.png-']
lista = []
for raiz, _, archivos in os.walk(EXT):
    for a in archivos:
        ruta = os.path.join(raiz, a); rel = os.path.relpath(ruta, EXT)
        if rel in quitar_pref or any(s in rel for s in quitar_sub): continue
        lista.append(('res://' + rel, ruta))
extra = {'scripts/juego.gd':'juego.gd','scripts/ventajas_ui.gd':'ventajas_ui.gd', 'scripts/armas.gd':'armas.gd','scripts/soldado.gd':'soldado.gd','scripts/partida.gd':'partida.gd','shaders/buque_ag04_roto.gdshader':'buque_ag04_roto.gdshader', 'scripts/menu.gd': 'menu.gd', 'scripts/clases.gd': 'clases.gd', 'scripts/hud.gd': 'hud.gd', 'scripts/granada.gd': 'granada.gd', 'scripts/proyectil.gd': 'proyectil.gd', 'scripts/main.gd': 'main.gd', 'scripts/jugador.gd': 'jugador.gd', 'scripts/bot.gd': 'bot.gd', 'scripts/arma.gd': 'arma.gd', 'scripts/tactil.gd': 'tactil.gd', 'scripts/dano.gd': 'dano.gd', 'scripts/desmembrar.gd': 'desmembrar.gd', 'scripts/combate.gd': 'combate.gd', 'data/colisiones.json': 'colisiones.json', 'data/navegacion_teselas.json': '/home/claude/juego/datos/navegacion_teselas.json',
         'assets/buque/buque_ag04.glb': 'buque_ag04.glb', 'shaders/buque_ag04.gdshader': 'buque_ag04.gdshader', 'shaders/mar.gdshader': 'mar.gdshader'}
for k, v in extra.items(): lista.append(('res://' + k, os.path.join(MOD, v)))
for n in sorted(os.listdir(os.path.join(MOD, 'sonidos_extra'))): lista.append(('res://assets/sonidos_extra/' + n, os.path.join(MOD, 'sonidos_extra', n)))
for k in sys.argv[2:]:   # scripts de prueba extra: destino=origen
    a, b = k.split('='); lista.append(('res://' + a, b))
open(sys.argv[1], 'w').write('\n'.join(f'{a}\t{b}' for a, b in lista))
print(len(lista), 'archivos')
