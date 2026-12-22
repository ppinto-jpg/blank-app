# OBT 12.000, a bordo (Three.js + WebGPU)

Shooter en el buque AG-01 y recorrido 3D del proyecto, en una sola app web. Usa WebGPU cuando el navegador lo tiene y WebGL 2 cuando no. No necesita compilación: son módulos de JavaScript y archivos estáticos.

## Cómo abrirlo

Hace falta un servidor web (con doble clic en `index.html` no carga):

```
python3 -m http.server 8000 -d juego
```

Después, abrí `http://localhost:8000`. Para publicarlo alcanza con copiar la carpeta `juego/` a cualquier hosting estático.

## Qué incluye

- **Combate:** todos contra todos, equipos, conquista de bases, y buscar y destruir. Tiene bots, 27 clases, ventajas, granadas y habilidades.
- **Daño del buque:** vidrios, puertas, boquetes en mamparos, incendios, vías de agua, inundación y escora.
- **Online:** salas con código o link. La partida corre en el navegador del que la crea. Los navegadores se encuentran a través del servidor público de PeerJS.
- **Recorrido 3D:** caminata libre, vista exterior, corte por crujía y por cubierta, ficha de cada pieza, carta con 14 sectores, bitácora y guardia de inspección.
- Teclado y mouse, o pantalla táctil.

La forma del buque es la del juego, simplificada. Las fichas muestran los datos y medidas del modelo CAD AG-01 REV10: cada pieza se asocia por clase y cercanía, así que algunas posiciones difieren unos metros del plano.

## Parámetros útiles en la dirección

| Parámetro | Efecto |
|---|---|
| `?recorrido=1` | Entra directo al recorrido |
| `?gl` | Fuerza WebGL 2 |
| `?calidad=alta`, `media` o `baja` | Fija la calidad gráfica |

## Cómo se arma la luz

La luz del buque está precalculada. Con `herramientas/` se regenera en este orden: `cielo.py`, `texturas.py`, `preparar.mjs`, `hornear.cpp`, `empaquetar.mjs`. `fichas.mjs` arma `datos/plano.json` a partir de `cad.json`.

## Créditos

- [three.js](https://threejs.org), licencia MIT (`lib/three/LICENSE`).
- Tipografías Barlow y Barlow Condensed, SIL Open Font License (`lib/fuentes/LICENSE`).
- Texturas y cielo de [Poly Haven](https://polyhaven.com), CC0.
- Modelos, sonidos y reglas: de la versión original en Godot.
