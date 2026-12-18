# OBT 12.000 · Shooter a bordo — versión Babylon.js

Código fuente del juego publicado en `/juego/`. Reemplaza de a poco a la versión Godot (`/godot/`).

## Estructura
- `src/` — el juego (JS, módulos ES). Se empaqueta con esbuild en `juego.js`.
  - `entrada.js` — teclado/mouse y **táctil nuevo** (stick flotante, mira por dedo, asistencia opcional).
  - `jugador.js`, `arma.js` — control en primera persona y armas (mismos números que Godot).
  - `mundo.js` — colisiones del buque (cajas de `datos/colisiones.json`), raycast y cápsula.
  - `nav.js` — malla de navegación (la que horneó Godot) con A*, embudo y escalas.
  - `bots.js`, `partida.js` — IA y reglas (port de bot.gd y partida.gd).
  - `personajes.js`, `motor.js`, `efectos.js`, `hud.js`, `sonido.js`.
- `datos/` — colisiones y navegación.
- `herramientas/` — scripts de Python que sacaron todo del export de Godot:
  `gdc.py` (scripts .gdc → texto), `rsrc.py` (recursos binarios), `scn2glb.py` (escenas → GLB),
  `ogg.py` (audio), `pck.py` (paquete .pck).
- `godot-recuperado/` — los scripts y shaders de Godot recuperados del export, como referencia.

## Compilar
```
npm install
./build.sh      # genera dist/ (copiar a gh-pages/juego/)
```
Los modelos (buque.glb, soldado.glb, fusil.glb, pistola.glb), texturas y sonidos ya están en `/juego/assets/`.

## Depuración por URL
`?auto` entra directo · `&bots=6&modo=todos&calidad=media` · `&pos=x,y,z&yaw=grados` · `&camara=x,y,z,tx,ty,tz` · `&verbot=0`
