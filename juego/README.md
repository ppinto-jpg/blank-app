# OBT 12.000, a bordo (Three.js + WebGPU)

Shooter en el buque AG-01 y recorrido 3D del proyecto, en una sola app web. Usa WebGPU cuando el navegador lo tiene y WebGL 2 cuando no. No necesita compilación: son módulos de JavaScript y archivos estáticos.

## Cómo abrirlo

Hace falta un servidor web (con doble clic en `index.html` no carga):

```
python3 -m http.server 8000 -d juego
```

Después, abrí `http://localhost:8000`. Para publicarlo alcanza con copiar la carpeta `juego/` a cualquier hosting estático.

## Qué incluye

- **Combate:** todos contra todos, equipos, conquista de bases, buscar y destruir, y cacería. En cada modo se elige cómo termina la partida: por bajas, por tiempo, por puntos o por rondas. Tiene bots, 4 clases que cada uno arma a su gusto, ventajas, granadas y habilidades.
- **Cacería** (de a uno): revólver silenciado y cuchillo contra la tripulación. Hay que poner cuatro cargas en el casco y aguantar hasta que el buque se hunda. Los marineros ven, oyen, encuentran cuerpos y dan la alarma. Buscan en el lugar donde te vieron u oyeron, que se marca en el minimapa. Van caminando hasta ahí desde donde estén. Los caídos vuelven de a uno, desde la casilla y nunca durante una alarma. Romper la radio y el tablero de bombas es optativo y ayuda.
- **Armería:** cada clase (Asalto, Médico, Ingeniero, Explorador) guarda su arma principal (23), secundaria, granada, táctica, habilidad, tres ventajas y aspecto (32, a elección). Se abre desde el menú o durante la partida con `B`. Todo queda guardado en el navegador.
- **Números de cada arma:** al elegir se ve daño, tiros por segundo, en cuántos tiros derriba, alcance, precisión, retroceso, cargador y recarga, comparados con el arma que llevás. Salen de la misma tabla con que dispara el juego (`js/estadisticas.js`).
- **Duelo con hojas de luz:** aguante, guardia que devuelve los tiros hacia donde mirás, parada justa, combo de cuatro golpes, esquive, doble salto y tres poderes por hoja, con cámara al hombro.
- **Daño del buque:** vidrios (por la ventana rota se pasa con el salto), puertas, boquetes en mamparos, incendios, vías de agua, inundación y escora.
- **Online:** salas con código o link. La partida corre en el navegador del que la crea. Los navegadores se encuentran a través del servidor público de PeerJS.
- **Recorrido 3D:** caminata libre, vista exterior, corte por crujía y por cubierta, ficha de cada pieza, carta con 14 sectores, bitácora y guardia de inspección.
- **Ajustes** en el menú y en la pausa: volumen, sensibilidad (también al apuntar), campo de visión, calidad, eje vertical invertido y apuntar con un clic. Sin otros jugadores conectados, la pausa frena el juego.
- Teclado y mouse, joystick o pantalla táctil. En el celular se puede instalar desde «Agregar a la pantalla de inicio».
- La primera partida trae una guía corta, que se cierra con `N` o tocándola.

La forma del buque es la del juego, simplificada. Las fichas muestran los datos y medidas del modelo CAD AG-01 REV10: cada pieza se asocia por clase y cercanía, así que algunas posiciones difieren unos metros del plano.

## Controles de la hoja de luz

| Tecla | Acción |
|---|---|
| Clic izquierdo | Combo de cuatro tajos; el último es el más fuerte |
| Clic derecho | Guardia. Si la levantás justo antes del golpe es una parada: no gasta aguante y deja aturdido al rival |
| `C` | Esquivar |
| `Espacio` dos veces | Doble salto |
| `F` `X` `Z` | Poderes. Faro: Empuje, Embestida, Onda. Niebla: Rayos, Ahogo, Hoja lanzada |
| `T` | Cámara al hombro o primera persona, con cualquier arma |

Cada tajo, esquive y golpe parado gasta aguante. Si llega a cero parando, se quiebra la guardia. Por la espalda no se puede parar y duele un 50 % más.

## Aspectos

Los del juego están en `js/skins.js` y los agregados en `js/skins_extra.js`. Un bloque nuevo en cualquiera de los dos aparece solo en la armería. Para jugar en red, todos tienen que usar la misma versión.

## Parámetros útiles en la dirección

| Parámetro | Efecto |
|---|---|
| `?recorrido=1` | Entra directo al recorrido |
| `?gl` | Fuerza WebGL 2 |
| `?calidad=alta`, `media` o `baja` | Fija la calidad gráfica |

## Cómo se arma la luz

La luz del buque está precalculada. Con `herramientas/` se regenera en este orden: `mapa.mjs` (la geometría, con `GODOT=1`), `colisiones.mjs` (`datos/colisiones.json`), `caminos.mjs` (por dónde andan los bots, `datos/navegacion_teselas.json`), `cielo.py`, `texturas.py`, `preparar.mjs`, `hornear.cpp`, `empaquetar.mjs`. `fichas.mjs` arma `datos/plano.json` a partir de `cad.json`.

Las cabezas de los personajes (`modelos/cabezas.glb`) salen de `cabezas.py`, a partir de los datos de MakeHuman del paquete npm `ara3d-data`.

## Créditos

- [three.js](https://threejs.org), licencia MIT (`lib/three/LICENSE`).
- Tipografías Barlow y Barlow Condensed, SIL Open Font License (`lib/fuentes/LICENSE`).
- Texturas y cielo de [Poly Haven](https://polyhaven.com), CC0.
- Cabezas: malla y texturas de [MakeHuman](http://www.makehumancommunity.org), CC0.
- Modelos, sonidos y reglas: de la versión original en Godot.
