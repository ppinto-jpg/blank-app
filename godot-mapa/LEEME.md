# Mapa del buque desde el plano AG-V04 (versión Godot)

El buque del juego Godot (`/godot/`) es ahora el que se arma desde el arreglo general **AG-V04** (Pedro Pinto):
Loa 138,88 m, manga 20 m, puntal 11,83 m, doble fondo 1,33 m, plataforma de máquinas 6,70 m, cubiertas
A 14,63 · B 17,43 · C 20,23 · botes 23,03 · puente 25,83 · techo 28,83 · castillo 14,73.

Todo es geometría de cajas: lo que se ve es lo que choca. Se recorre entero por adentro:

- **Casillaje**: pasillo central con camarotes a los dos lados en las cubiertas principal, A, B, C y botes;
  escalera interior en zigzag desde la cubierta principal hasta el puente; puertas a popa, a proa y a las bandas.
- **Escaleras exteriores de popa** (babor y estribor), de la cubierta principal a la de botes.
- **Sala de máquinas**: tronco de escalera del casillaje a la plataforma y al fondo, escalera abierta por babor,
  motor, generadores, cuarto de control, separadoras y taller; puerta estanca a la bodega 2.
- **Bodegas 1 y 2 y cofferdam**: contenedores con calles, dos troncos de escalera en el cofferdam hasta la cubierta,
  tronco de proa hasta el pañol del castillo; dos paneles de escotilla abiertos con escala.
- **Castillo**: escaleras desde la cubierta principal, pañol, molinetes y cofa.

Se probó con la física de Godot: recorridas por la navegación (cubierta → puente, camarotes, escaleras de popa,
máquinas por el tronco ida y vuelta, máquinas → bodegas → cofferdam → cubierta) y 150 destinos al azar.

## Qué se cambió en el export

El repo no tiene el proyecto fuente de Godot, así que el paquete `godot/index.pck` se rearmó a partir del export
anterior con el `PCKPacker` de Godot 4.8 (`empaquetar.gd`, lista de archivos en `armar_pck.py`):

| Archivo en el juego | Cambio |
|---|---|
| `scripts/main.gd` | carga `assets/buque/buque_ag04.glb` en tiempo de ejecución con su shader; arma las paredes rotadas (`walls_rot`); una región de navegación por tesela (`data/navegacion_teselas.json`, celda 0,04); zonas de escala más largas donde hace falta; pruebas `?ir=`, `?explorar=`, `?camino=` |
| `scripts/jugador.gd` | parado arriba de una escala y empujando hacia adelante, camina en vez de trepar (no te engancha al pasar por la salida) |
| `shaders/mar.gdshader` | el mar no se dibuja adentro del casco (tapaba los techos de máquinas y bodegas) |
| `shaders/buque_ag04.gdshader` | color por vértice, oclusión (UV.x) y luz propia de los interiores (UV.y) |
| `scripts/dano.gd` (nuevo) | daño en el buque: marcas según el material (chapa, contenedor, madera, sacos), vidrios que se rajan y revientan, cajones y sacos que se rompen, vías de agua bajo la flotación con inundación por compartimento, bomba de achique y tablones (E), nado y aire, escora, sangre y charcos; se sincroniza en red con RPC propias |
| `scripts/combate.gd` (nuevo) | resumen de fin de partida (MVP, bajas, muertes, mejor racha, cabezas, precisión) con experiencia y nivel guardados en `user://progreso.cfg`; borde rojo que late y latido con poca vida; pantalla de muerte (quién te bajó, con qué arma, a cuántos metros, cuánta vida le quedó, tiro a la cabeza) y la cámara gira hacia él; dirección del daño (arcos rojos alrededor de la mira), aviso de protección al reaparecer (2,5 s, se corta al disparar), marca de impacto en la mira (blanca, amarilla en la cabeza, roja en la baja), cartel de baja con puntos, dobles/triples y rachas, nombres sobre los soldados (enemigos en rojo solo si se ven), aire y ayuda de averías |
| `scripts/tactil.gd` | sin ayuda de puntería ni disparo automático (sacados a pedido); dos tarjetas de arma abajo al centro (principal y secundaria, se toca para cambiar); botones más arriba para que no queden fuera de pantalla en el celular apaisado; botón de sensibilidad táctil (×0,6 a ×1,8, guardado); botones al estilo de los shooters de celular: palanca flotante con carrera trabada, disparo grande y disparo izquierdo, apuntar, saltar, agacharse, recargar, cuchillo, habilidad, granadas, tarjeta del arma y disparo automático (AUTO) |
| `scripts/dano.gd` (agregados) | explosiones de granadas, semtex y cohetes: hollín, rompen vidrios y cajones y abren vías grandes en el casco; miembros que vuelan (explosión o tiro fuerte a la cabeza); foto del estado del buque para quien entra a una partida empezada; los bots del anfitrión prenden la bomba, buscan tablones y tapan vías, y no van a compartimentos inundados; sonidos propios (vidrio, grieta, chorro, casco, madera, martillo, bomba, latido, pasos sobre chapa y en agua); los pasos suenan según el piso (chapa en máquinas, bodegas, contenedores y escaleras; chapoteo con agua) y hay eco en espacios cerrados; en espacios cerrados una luz de relleno sin sombras acompaña al jugador (más fuerte y amplia en máquinas y bodegas); cerca de una explosión se tapan los oídos, suena un pitido y la cámara se sacude; menos marcas y partículas en calidad baja |
| `scripts/dano.gd` (incendios) | las explosiones en máquinas (70 %) y bodegas (30 %) prenden fuego 25 s: llamas, humo, luz y sonido; quema a quien se meta (10 de vida por segundo) y se apaga si el agua lo cubre; se sincroniza en red |
| `scripts/dano.gd` (rendimiento) | si los cuadros por segundo quedan por debajo de 26 durante 6 s, baja sola la resolución 3D, saca las sombras y recorta efectos (dos escalones); en calidad baja la cámara ve hasta 300 m y el mar tiene menos polígonos (`main.gd`) |
| `scripts/desmembrar.gd` (nuevo) | modificador del esqueleto que achica los huesos arrancados |
| `scripts/granada.gd`, `scripts/proyectil.gd` | avisan la explosión a `dano.gd`; la granada rebota en las barandas |
| `scripts/hud.gd` | pulso en el minimapa de quien dispara |
| `assets/sonidos_extra/*.wav` | sonidos sintetizados (`sonidos_extra/generar.py`), se cargan con `AudioStreamWAV.load_from_file` |
| `scripts/arma.gd` | granada: se mantiene G (o el botón de granada) para ver la trayectoria punteada, el punto de caída y el radio de la explosión, y se suelta para tirar; los tiros del jugador avisan a `dano.gd` (marcas, roturas, vías y sangre) |
| `scripts/bot.gd`, `scripts/jugador.gd` | los bots se cubren al recargar o con poca vida (buscan un punto cercano que los tape del enemigo y se agachan) y tiran granadas al medio de grupos de enemigos; reaparición segura (si el punto queda a la vista de un enemigo a menos de 45 m o en un compartimento inundado, `dano.gd` busca otro); protección al reaparecer; el jugador trepa una escala solo si la mira de frente (pasar al lado ya no te sube); chocan también con la capa 8 (barandas: frenan al cuerpo, las balas pasan entre los barrotes); el jugador nada y puede trabar la carrera |
| `data/colisiones.json` | el del mapa nuevo (mismo formato de siempre + `walls_rot`) |
| se sacan | `data/paredes.res`, `data/navegacion.res` y el `buque.glb` viejo |

**Para pasarlo al proyecto Godot**: copiar estos archivos con las mismas rutas (`main.gd`, `jugador.gd`, `bot.gd`, `arma.gd`, `tactil.gd`, `dano.gd`, `combate.gd`, `desmembrar.gd`, `granada.gd`, `proyectil.gd`, `hud.gd`, `assets/sonidos_extra/`,
`mar.gdshader`, `buque_ag04.gdshader`, `colisiones.json`, `navegacion_teselas.json`, `buque_ag04.glb` en
`assets/buque/`). Si se vuelve a exportar desde el proyecto sin estos archivos, el mapa nuevo se pierde.

## Regenerar el mapa

En `generador/`: `node build_mapa.mjs` (con `GODOT=1` genera la variante con un nodo por vidrio y por objeto
rompible) y `node build_nav.mjs` (Recast; prueba varios tamaños de tesela hasta que los 45 tramos de escalera
queden con malla). Necesitan `src/mundo.js` del juego Babylon y `@recast-navigation`.


## Puertas, muebles, tambores y daño en paredes (20/12)

- **Generador** (`generador/build_mapa.mjs`): cada abertura de puerta de los mamparos queda en `colisiones.json` → `puertas` (eje, posición, ancho, alto, acero o madera). Camarotes con cama, colchón, almohada, alfombra, lámpara, lavabo, escritorio y silla (rompibles), sillones; comedor con mesas y sillas rompibles y mostrador; cocina con fogones y heladera; sillas en el puente; extintores y cuadros en los pasillos; tambores de combustible (rompibles tipo `tambor`) en máquinas y cubierta. Los armarios quedan del lado contrario a la puerta para no tapar la entrada.
- **`dano.gd`**: puertas con bisagra que se abren solas al acercarse alguien (para el lado contrario) y se cierran; cerradas frenan balas y cuerpos; se rompen a tiros, explosiones y fuego (madera 70, acero 260; la de acero sale volando). Los tambores explotan e incendian. El fuego puede empezar en cualquier lugar (más donde hay madera), se propaga a muebles y puertas de madera cercanas. Varios tiros en el mismo lugar abollan la chapa o abren un boquete en los tabiques.
- **`arma.gd`**: las balas atraviesan tabiques finos, puertas de madera y muebles (con 55 % del daño en cada pasada).
- **`bot.gd`**: los tiros errados de los bots también rompen vidrios, muebles y puertas.
- **`index.html`**: avisa a Godot cuando cambia el alto visible del navegador en el celular.

## Granadas, cámara de la baja, armas del piso y cofa (21/12)

- **`scripts/clases.gd`** (nuevo en el parche): todas las clases llevan al menos 3 granadas letales (frag o semtex), además de las tácticas.
- **`arma.gd` / `jugador.gd`**: caído (y durante la cámara que gira hacia el que te bajó) no se dispara, aunque quede apretado el botón táctil.
- **`dano.gd`**: al caer un soldado su arma queda en el piso, girando y con el nombre; con E se levanta y se cambia por la que tenés en la mano (la tuya queda en el piso); si ya tenés esa arma, te llevás la munición. Se sincroniza en red.
- **Generador**: la cofa de proa tiene boca de lobo para subir por la escala; las sillas del puente ya no tapan la llegada de la escalera interior. Recorridos verificados: se llega a las cinco bodegas, a todos los camarotes, al puente y a la cofa.

## Toque, boquetes, miras y minimapa (22/12)

- **`tactil.gd`**: el disparo vale solo dentro del círculo dibujado; si el dedo sale del botón deja de tirar y sigue como cámara; con el selector de clases abierto los toques no llegan a los botones de abajo. Una sola sensibilidad (la del menú).
- **`menu.gd`** (nuevo en el parche): los sliders no respondían al toque (la lista desplazable se quedaba con el arrastre); ahora muestran su valor y se guardan al instante.
- **`dano.gd` + `buque_ag04_roto.gdshader`**: boquetes reales en tabiques y mamparos (no en casco, tanques ni contenedores): recorte visual en el sombreador y colisión partida en cajas; los abren explosiones y tiros repetidos; se sincronizan (evento `bq` y foto del estado); si entra una persona se crea un `NavigationLink3D` para los bots. Máximo 40.
- **`armas.gd`, `arma.gd`, `soldado.gd`, `partida.gd`** (nuevos en el parche salvo `arma.gd`): francotirador, cerrojo y mosquete matan de un tiro y atraviesan (`penetra`); estocada letal con el botón de cuchillo o V; el mosquete apunta con alza y guion; miras despejadas; pistola a dos manos; cohete con 8 m de radio.
- **`granada.gd`**: explosiones por tipo (frag, semtex, cohete, tambor).
- **`hud.gd`**: minimapa por cubierta, centrado y girado; M o un toque lo agranda.
- **Generador**: piso del pie del tronco de proa (faltaba), consola del puente corrida, generadores corridos, comedor y cocina accesibles, muebles contra la pared. `ranuras.py` busca lugares que traban y `agujeros.py` lugares sin piso.
- **`jugador.gd` / `bot.gd`**: destrabe automático y red de seguridad bajo el buque.

## Buque más grande, ventajas, ballesta explosiva y barandas (22/12, madrugada)

- **Generador**: habitabilidad ampliada (3,10 m entre cubiertas, casas más anchas y largas), tronco de escaleras de tramos más anchos y tendidos con ojo abierto, cocina real. Al final, `KP = 1.10` escala todo el buque en eslora y manga (alturas iguales): si se cambia, ajustar `LARGO_M`/`ANCHO_M` en `hud.gd` y la escala de `ir.py`.
- **`ventajas_ui.gd` + `juego.gd`** (nuevos en el parche): 12 ventajas, una por ranura (Cuerpo, Arma, Táctica), con nombres e íconos propios dibujados por código. Se eligen solo en el menú, antes de la partida, y se guardan en `ajustes.cfg`; `Juego.tiene("id")`. En red se anuncian con el evento `vent` (el anfitrión aplica Antiesquirla y Polizón) y la cura de Segundo aire con `cura`.
- **`proyectil.gd` / `dano.gd`**: el virote se clava (en pared o en un enemigo), pita 0,9 s y explota (4,5 m).
- **`jugador.gd`**: `_pasar_baranda`: saltar frente a una baranda la pasa por encima si del otro lado hay cubierta. Prueba: `?probarbaranda=1`.
- **`arma.gd`**: sable y guantes golpean desde la guardia y vuelven solos; semiautomático con mira telescópica; visor de punto con aro fino.
- **`soldado.gd`**: uzis, una en cada mano. **`hud.gd`/`tactil.gd`**: minimapa más grande; con el panel de clases abierto se ocultan los botones que no sirven.
- Pruebas: `?probarnuevo=1` (sable, ballesta y ventajas), `?vermiras=1`.
- **`index.html`** (22/12, 11:30): el lienzo sigue al área visible (`visualViewport`), se anula el corrimiento de la página al girar el celular y `object-fit: fill` en pantalla completa, para que el toque coincida con lo dibujado. `?vertoque=1` informa en consola qué botón registra cada toque.
